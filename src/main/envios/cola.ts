import type { Repositorio } from '../db/repositorio'
import type { Cliente } from '../../shared/tipos'
import {
  sePuedeReintentar,
  type Envio,
  type EstadoSitio,
  type TipoEnvio
} from '../../shared/envios'
import { leerTextoLre, revisarLre } from '../../shared/lre'
import { ErrorUsuaria } from '../errores'
import { registrar } from '../log'
import { ErrorReceta, type Contexto, type RecetaExportar, type RecetaSubir } from './receta'

export interface Avance {
  corriendo: boolean
  tipo: TipoEnvio | null
  periodo: string | null
  soloProbar: boolean
  envios: Envio[]
}

export interface Cola {
  /** Lanza ErrorUsuaria('Ya hay un envío en curso.') si está corriendo. Resuelve al terminar la corrida. */
  iniciar(op: {
    tipo: TipoEnvio
    periodo: string
    clienteIds: number[]
    soloProbar: boolean
  }): Promise<void>
  /** Termina la empresa en curso y no empieza otra. */
  cancelar(): void
  avance(): Avance
}

const MOTIVO_SIN_RUT = 'A este cliente le falta el RUT en su ficha.'
const MOTIVO_ARCHIVADO = 'Este cliente está archivado.'
const MOTIVO_NO_EXISTE = 'Ese cliente ya no existe.'
const MOTIVO_SIN_COMPROBANTE = 'El sitio no entregó comprobante del envío.'
const MOTIVO_CANCELADO = 'Cancelaste el envío.'
const MOTIVO_ESTADO_DESCONOCIDO = 'No pude leer en la DT si este mes ya está cargado.'
const MOTIVO_PRUEBA_APRETO =
  'El modo de prueba llegó a apretar enviar. Revisa en la DT si quedó cargado.'

const ESTADOS_SITIO: readonly EstadoSitio[] = [
  'sin_declarar',
  'en_proceso',
  'declarado',
  'con_observaciones'
]

/** Cómo se nombra en pantalla un mes que el sitio ya tiene cargado. */
const NOMBRE_CARGADO: Record<Exclude<EstadoSitio, 'sin_declarar'>, string> = {
  en_proceso: 'En proceso',
  declarado: 'Declarado',
  con_observaciones: 'Con observaciones'
}

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function crearCola(dep: {
  repo: Repositorio
  recetas: { exportar: RecetaExportar; subir: RecetaSubir }
  /** Abre el navegador una vez por corrida; `cerrar` se llama siempre al final. */
  abrirNavegador(): Promise<{ pagina: unknown; cerrar(): Promise<void> }>
  carpetaDe(cliente: Cliente, periodo: string): string
  leerArchivo(ruta: string): Uint8Array
  quien(): string
  pausa(): Promise<void>
}): Cola {
  const { repo } = dep
  let corriendo = false
  let cancelado = false
  let tipo: TipoEnvio | null = null
  let periodo: string | null = null
  let soloProbar = false
  /** Filas de la corrida actual (o la última), en el orden pedido. */
  let ids: number[] = []

  function detener(id: number, motivo: string): void {
    repo.actualizarEnvio(id, { estado: 'detenido', motivo })
  }

  /** Una empresa. No lanza: cualquier fallo queda escrito en su fila. */
  async function procesarEmpresa(envio: Envio, pagina: unknown): Promise<void> {
    const cliente = repo.obtenerCliente(envio.clienteId)
    if (!cliente) return detener(envio.id, MOTIVO_NO_EXISTE)
    if (!cliente.rut.trim()) return detener(envio.id, MOTIVO_SIN_RUT)
    if (cliente.archivado) return detener(envio.id, MOTIVO_ARCHIVADO)

    // Se llama con la fila ya escrita: si marcar falla, la fila queda como está y el fallo queda
    // en el registro.
    const marcarTarea = (): void => {
      try {
        repo.marcarTareaDeObligacion(cliente.id, envio.periodo, envio.tipo, dep.quien())
      } catch (error) {
        registrar(
          'error',
          `No pude marcar la tarea ${envio.tipo} ${envio.periodo} del envío`,
          error
        )
      }
    }
    // Desde que la receta avisa que va a hacer el clic que envía, ya no se sabe si llegó.
    let yaSePresiono = false

    // Nada de un intento anterior queda a la vista mientras se vuelve a intentar.
    repo.actualizarEnvio(envio.id, {
      estado: 'en_curso',
      archivo: '',
      trabajadores: 0,
      comprobante: '',
      idSitio: '',
      estadoSitio: null
    })
    try {
      const ctx: Contexto = {
        cliente,
        periodo: envio.periodo,
        carpeta: dep.carpetaDe(cliente, envio.periodo),
        soloProbar,
        pagina,
        voyAEnviar: () => {
          yaSePresiono = true
        }
      }

      const estadoSitio = await dep.recetas.subir.estadoDelMes(ctx)
      if (!ESTADOS_SITIO.includes(estadoSitio)) return detener(envio.id, MOTIVO_ESTADO_DESCONOCIDO)
      if (estadoSitio !== 'sin_declarar') {
        // Una prueba no deja registro de que el mes estaba cargado ni marca la tarea.
        if (soloProbar) {
          repo.actualizarEnvio(envio.id, {
            estado: 'probado',
            estadoSitio,
            motivo: `La DT dice que este mes ya está cargado (${NOMBRE_CARGADO[estadoSitio]}).`
          })
          return
        }
        repo.actualizarEnvio(envio.id, { estado: 'ya_estaba', estadoSitio })
        marcarTarea()
        return
      }

      const archivo = await dep.recetas.exportar.exportar(ctx)
      repo.actualizarEnvio(envio.id, { archivo })
      const revision = revisarLre(leerTextoLre(dep.leerArchivo(archivo)))
      if (!revision.ok) return detener(envio.id, revision.errores.slice(0, 3).join(' · '))
      repo.actualizarEnvio(envio.id, { trabajadores: revision.trabajadores })

      const subida = await dep.recetas.subir.subir(ctx, archivo)
      if (subida === null && soloProbar) {
        // Si la receta avisó que iba a apretar enviar, una prueba ya no puede darse por probada.
        repo.actualizarEnvio(
          envio.id,
          yaSePresiono ? { estado: 'revisar', motivo: MOTIVO_PRUEBA_APRETO } : { estado: 'probado' }
        )
        return
      }
      // Sin número de envío y comprobante guardado nunca se da por enviado.
      if (!subida || !subida.idSitio.trim() || !subida.comprobante.trim()) {
        repo.actualizarEnvio(envio.id, {
          estado: 'revisar',
          motivo: MOTIVO_SIN_COMPROBANTE,
          idSitio: subida?.idSitio ?? '',
          comprobante: subida?.comprobante ?? ''
        })
        return
      }
      if (subida.trabajadores !== revision.trabajadores) {
        repo.actualizarEnvio(envio.id, {
          estado: 'revisar',
          motivo: `La DT recibió ${subida.trabajadores} trabajadores y el archivo tiene ${revision.trabajadores}.`,
          idSitio: subida.idSitio,
          comprobante: subida.comprobante
        })
        return
      }
      repo.actualizarEnvio(envio.id, {
        estado: 'enviado',
        estadoSitio: 'en_proceso',
        idSitio: subida.idSitio,
        comprobante: subida.comprobante
      })
      marcarTarea()
    } catch (error) {
      const mensaje = mensajeDe(error)
      if (yaSePresiono && soloProbar)
        repo.actualizarEnvio(envio.id, { estado: 'revisar', motivo: MOTIVO_PRUEBA_APRETO })
      else if (yaSePresiono)
        repo.actualizarEnvio(envio.id, {
          estado: 'revisar',
          motivo: 'No se sabe si el envío llegó: ' + mensaje
        })
      else detener(envio.id, error instanceof ErrorReceta ? mensaje : 'Algo falló: ' + mensaje)
    }
  }

  async function correr(op: {
    tipo: TipoEnvio
    periodo: string
    clienteIds: number[]
  }): Promise<void> {
    const previos = new Map(repo.enviosDe(op.tipo, op.periodo).map((e) => [e.clienteId, e]))
    const pendientes: Envio[] = []
    // Sin repetidos: una empresa repetida en la lista se enviaría dos veces.
    for (const clienteId of new Set(op.clienteIds)) {
      // Se mira antes de prepararEnvio para no tocar una fila en_curso, que prepararEnvio reiniciaría.
      const previo = previos.get(clienteId)
      if (previo && !sePuedeReintentar(previo.estado)) {
        ids.push(previo.id)
        continue
      }
      const envio = repo.prepararEnvio(clienteId, op.tipo, op.periodo)
      ids.push(envio.id)
      if (sePuedeReintentar(envio.estado)) pendientes.push(envio)
    }
    if (pendientes.length === 0) return

    let navegador: { pagina: unknown; cerrar(): Promise<void> }
    try {
      navegador = await dep.abrirNavegador()
    } catch (error) {
      for (const envio of pendientes)
        detener(envio.id, 'No se pudo abrir Edge: ' + mensajeDe(error))
      return
    }

    try {
      let atendidas = 0
      for (const envio of pendientes) {
        if (atendidas > 0 && !cancelado) await dep.pausa()
        if (cancelado) {
          detener(envio.id, MOTIVO_CANCELADO)
          continue
        }
        atendidas++
        await procesarEmpresa(envio, navegador.pagina)
      }
    } finally {
      try {
        await navegador.cerrar()
      } catch {
        // Si el navegador no cierra bien, los resultados ya quedaron guardados.
      }
    }
  }

  return {
    async iniciar(op) {
      if (corriendo) throw new ErrorUsuaria('Ya hay un envío en curso.')
      corriendo = true
      cancelado = false
      tipo = op.tipo
      periodo = op.periodo
      soloProbar = op.soloProbar
      ids = []
      try {
        await correr(op)
      } finally {
        corriendo = false
      }
    },
    cancelar() {
      cancelado = true
    },
    avance() {
      return {
        corriendo,
        tipo,
        periodo,
        soloProbar,
        envios: ids.map((id) => repo.obtenerEnvio(id)).filter((e): e is Envio => e !== null)
      }
    }
  }
}
