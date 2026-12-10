import { readFileSync, renameSync, writeFileSync } from 'fs'
import type { Api } from '../shared/api'
import { crearBloqueo } from './bloqueo'
import {
  abrirLlave,
  cambiarClave,
  cifrar,
  crearLlave,
  descifrar,
  esCifrado,
  renovarCodigo,
  type Cabecera,
  type Llave
} from './cifrado'
import { abrirBase, NecesitaClave, type Base } from './db/conexion'
import { Repositorio } from './db/repositorio'
import { ErrorUsuaria } from './errores'
import { listarRespaldos } from './respaldo'

/** Lo único que se puede pedir mientras el programa está bloqueado. */
const SIEMPRE: (keyof Api)[] = [
  'estadoBloqueo',
  'desbloquear',
  'ventanaMinimizar',
  'ventanaAgrandar',
  'ventanaCerrar'
]

export const LARGO_MINIMO_CLAVE = 8

export interface Abierta {
  base: Base
  repo: Repositorio
}

export interface Sesion {
  /** Intenta abrir los datos. Si están cifrados, queda esperando la clave. */
  iniciar(): Promise<void>
  estado(): { activo: boolean; bloqueado: boolean }
  /** Acepta la clave o el código de recuperación. */
  desbloquear(
    secreto: string
  ): Promise<{ ok: boolean; conCodigo: boolean; codigoNuevo: string | null }>
  /**
   * Pone, cambia o quita (nueva = null) la clave. Devuelve el código de recuperación cuando se
   * crea uno nuevo; hay que mostrarlo, porque no se guarda en ninguna parte.
   */
  definirClave(actual: string, nueva: string | null): Promise<string | null>
  bloquear(): void
  permite(metodo: keyof Api): boolean
  /** Los datos abiertos, o null mientras falta la clave. */
  abierta(): Abierta | null
}

/** Reescribe los respaldos con otra llave (o sin llave), para que abran con la clave vigente. */
function convertirRespaldos(carpetas: string[], antes: Llave | null, despues: Llave | null): void {
  for (const r of carpetas.flatMap((c) => listarRespaldos(c))) {
    try {
      const bytes = readFileSync(r.ruta)
      const cifrado = esCifrado(bytes)
      if (cifrado && !antes) continue
      const contenido = cifrado ? descifrar(antes!, bytes) : bytes
      const temporal = `${r.ruta}.tmp`
      writeFileSync(temporal, despues ? cifrar(despues, contenido) : contenido)
      renameSync(temporal, r.ruta)
    } catch {
      // Respaldo de otra llave o dañado: se deja como está.
    }
  }
}

/**
 * Maneja la apertura de los datos y la clave del programa.
 *
 * Con clave, el archivo de datos y los respaldos quedan cifrados: mientras no se entregue la clave
 * (o el código de recuperación) los datos ni siquiera se cargan en memoria.
 */
export function crearSesion(op: {
  ruta: string
  /** Carpetas de respaldos. Recibe el repositorio si los datos ya están abiertos. */
  carpetas: (repo: Repositorio | null) => string[]
  alAbrir?: (abierta: Abierta) => void
}): Sesion {
  let abierta: Abierta | null = null
  let pendientes: Cabecera[] | null = null
  let bloqueado = false
  /** Entró con el código de recuperación: puede poner clave nueva sin dar la anterior. */
  let entroConCodigo = false

  const candadoViejo = (): boolean => !!abierta && (abierta.repo.ajuste('bloqueo') ?? '') !== ''
  const activo = (): boolean => !!pendientes || !!abierta?.base.llave || candadoViejo()

  const abrirCon = async (llave: Llave | null): Promise<void> => {
    const base = await abrirBase(op.ruta, op.carpetas(null), llave)
    abierta = { base, repo: new Repositorio(base) }
    pendientes = null
    op.alAbrir?.(abierta)
  }

  const cifrarTodo = (llave: Llave): void => {
    const a = abierta!
    const anterior = a.base.llave
    if (candadoViejo()) a.repo.guardarAjuste('bloqueo', '')
    a.base.ponerLlave(llave)
    convertirRespaldos(op.carpetas(a.repo), anterior, llave)
  }

  return {
    iniciar: async () => {
      try {
        await abrirCon(null)
        bloqueado = candadoViejo()
      } catch (e) {
        if (!(e instanceof NecesitaClave)) throw e
        pendientes = e.cabeceras
        bloqueado = true
      }
    },
    estado: () => ({ activo: activo(), bloqueado }),
    desbloquear: async (secreto) => {
      const mal = { ok: false, conCodigo: false, codigoNuevo: null }
      if (pendientes) {
        for (const cabecera of pendientes) {
          const r = abrirLlave(cabecera, secreto)
          if (!r) continue
          await abrirCon(r.llave)
          bloqueado = false
          entroConCodigo = r.conCodigo
          return { ok: true, conCodigo: r.conCodigo, codigoNuevo: null }
        }
        return mal
      }
      if (!abierta) return mal
      if (abierta.base.llave) {
        const r = abrirLlave(abierta.base.llave.cabecera, secreto)
        if (!r) return mal
        bloqueado = false
        entroConCodigo = r.conCodigo
        return { ok: true, conCodigo: r.conCodigo, codigoNuevo: null }
      }
      if (candadoViejo()) {
        if (!crearBloqueo(abierta.repo).desbloquear(secreto)) return mal
        // La clave antigua solo tapaba la pantalla: desde ahora cifra los datos.
        const { llave, codigo } = crearLlave(secreto)
        cifrarTodo(llave)
        bloqueado = false
        return { ok: true, conCodigo: false, codigoNuevo: codigo }
      }
      bloqueado = false
      return { ok: true, conCodigo: false, codigoNuevo: null }
    },
    definirClave: async (actual, nueva) => {
      if (!abierta || bloqueado) throw new ErrorUsuaria('Primero hay que abrir el programa.')
      const vigente = abierta.base.llave
      if (vigente && !entroConCodigo && !abrirLlave(vigente.cabecera, actual))
        throw new ErrorUsuaria('La clave actual no es correcta.')
      if (nueva === null) {
        if (!vigente) return null
        abierta.base.ponerLlave(null)
        convertirRespaldos(op.carpetas(abierta.repo), vigente, null)
        entroConCodigo = false
        return null
      }
      if (nueva.length < LARGO_MINIMO_CLAVE)
        throw new ErrorUsuaria(
          `La clave tiene que tener al menos ${LARGO_MINIMO_CLAVE} caracteres. Sirve una frase corta que recuerdes bien.`
        )
      if (!vigente) {
        const { llave, codigo } = crearLlave(nueva)
        cifrarTodo(llave)
        return codigo
      }
      let llave = cambiarClave(vigente, nueva)
      let codigo: string | null = null
      if (entroConCodigo) {
        // El código ya se usó: se entrega uno nuevo y el anterior deja de servir.
        const renovada = renovarCodigo(llave)
        llave = renovada.llave
        codigo = renovada.codigo
        entroConCodigo = false
      }
      cifrarTodo(llave)
      return codigo
    },
    bloquear: () => {
      if (activo()) bloqueado = true
    },
    permite: (metodo) => !bloqueado || SIEMPRE.includes(metodo),
    abierta: () => (pendientes ? null : abierta)
  }
}
