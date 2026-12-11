// Lo que la pantalla Envíos le pide al programa. Sin imports de Electron, para probarlo con Node.
import { createServer } from 'http'
import { existsSync, readFileSync, statSync } from 'fs'
import { join, normalize, resolve, sep } from 'path'
import type { Api } from '../../shared/api'
import { candidatos, type TipoEnvio } from '../../shared/envios'
import { periodoAnterior } from '../../shared/fechas'
import type { Repositorio } from '../db/repositorio'
import { ErrorUsuaria } from '../errores'
import { registrar } from '../log'
import type { Avance, Cola } from './cola'

const TIPOS: TipoEnvio[] = ['LRE']

const SIN_CORRIDA: Avance = {
  corriendo: false,
  tipo: null,
  periodo: null,
  soloProbar: false,
  envios: []
}

/**
 * Con OFICINA_CONTABLE_PRACTICA=1 el programa usa el sitio de práctica en vez de los reales. Solo
 * si además OFICINA_CONTABLE_DATOS apunta a una carpeta de prueba: nunca contra los datos reales.
 */
export function enModoPractica(env: Record<string, string | undefined> = process.env): boolean {
  return env['OFICINA_CONTABLE_PRACTICA'] === '1' && Boolean(env['OFICINA_CONTABLE_DATOS'])
}

function revisarPeriodo(periodo: unknown): string {
  if (typeof periodo !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo))
    throw new ErrorUsuaria('Ese mes no es válido.')
  return periodo
}

function revisarTipo(tipo: unknown): TipoEnvio {
  if (!TIPOS.includes(tipo as TipoEnvio)) throw new ErrorUsuaria('Ese tipo de envío no existe.')
  return tipo as TipoEnvio
}

/**
 * El repositorio que usa la cola: cada cambio de un envío (y la tarea que marca) se escribe a disco
 * al tiro. Así un corte de luz no borra lo que ya se mandó a la DT.
 *
 * Si guardar falla (por ejemplo, el antivirus tiene tomado el archivo), la corrida sigue igual: el
 * cambio queda en memoria y pendiente, y el próximo guardado lo vuelve a intentar.
 */
export function conGuardado(repo: Repositorio, guardar: () => void): Repositorio {
  const intentarGuardar = (): void => {
    try {
      guardar()
    } catch (e) {
      registrar('error', 'No pude guardar el avance del envío', e)
    }
  }
  const conEscritura: Repositorio = Object.create(repo)
  conEscritura.prepararEnvio = (...a) => {
    const envio = repo.prepararEnvio(...a)
    intentarGuardar()
    return envio
  }
  conEscritura.actualizarEnvio = (...a) => {
    repo.actualizarEnvio(...a)
    intentarGuardar()
  }
  conEscritura.marcarTareaDeObligacion = (...a) => {
    repo.marcarTareaDeObligacion(...a)
    intentarGuardar()
  }
  return conEscritura
}

/** Sirve los archivos de `carpeta` por HTTP, solo para este computador (127.0.0.1). */
export async function servirPractica(
  carpeta: string
): Promise<{ url: string; cerrar(): Promise<void> }> {
  const raiz = resolve(carpeta)
  const servidor = createServer((pedido, respuesta) => {
    let ruta: string
    try {
      const nombre = decodeURIComponent(new URL(pedido.url ?? '/', 'http://x').pathname).slice(1)
      ruta = normalize(join(raiz, nombre))
    } catch {
      respuesta.writeHead(400).end()
      return
    }
    if (!ruta.startsWith(raiz + sep) || !existsSync(ruta) || !statSync(ruta).isFile()) {
      respuesta.writeHead(404).end()
      return
    }
    respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    respuesta.end(readFileSync(ruta))
  })
  await new Promise<void>((listo, mal) => {
    servidor.once('error', mal)
    servidor.listen(0, '127.0.0.1', listo)
  })
  const direccion = servidor.address()
  if (!direccion || typeof direccion === 'string')
    throw new Error('El sitio de práctica no partió.')
  return {
    url: `http://127.0.0.1:${direccion.port}`,
    cerrar: () => new Promise<void>((listo) => servidor.close(() => listo()))
  }
}

export function crearApiEnvios(dep: {
  repo: Repositorio
  /** La única cola del programa. null si no hay recetas: los envíos no están disponibles. */
  cola: Cola | null
  /** Como shell.openPath: devuelve '' si abrió, o el texto del error. */
  abrirRuta(ruta: string): Promise<string>
  /** El día de hoy, "YYYY-MM-DD" (en el programa, hoyLocal de ipc.ts). Se inyecta para las pruebas. */
  hoyDe(): string
}): Partial<Api> {
  const { repo, cola, hoyDe } = dep
  return {
    enviosDisponibles: async () => cola !== null,

    candidatosEnvio: async (tipo, periodo) => {
      const t = revisarTipo(tipo)
      const p = revisarPeriodo(periodo)
      // Solo el mes de trabajo (el mismo que crea Hoy) se completa con sus tareas. Mirar otro mes
      // no puede crear ni borrar tareas: eso cambiaría la lista de pendientes de Hoy.
      if (p === periodoAnterior(hoyDe())) repo.asegurarTareas(p)
      return {
        candidatos: candidatos(repo.listarClientes(), repo.tareasDe(p), t),
        envios: repo.enviosDe(t, p)
      }
    },

    iniciarEnvios: async (op) => {
      if (!cola) throw new ErrorUsuaria('Esta opción no está disponible.')
      const tipo = revisarTipo(op.tipo)
      const periodo = revisarPeriodo(op.periodo)
      const ids = op.clienteIds
      if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => Number.isInteger(id)))
        throw new ErrorUsuaria('Elige al menos una empresa.')
      // Un dato que falta nunca puede terminar en un envío de verdad.
      if (typeof op.soloProbar !== 'boolean')
        throw new ErrorUsuaria('No quedó claro si es una prueba o un envío de verdad.')
      // Un cliente borrado haría caer toda la corrida al prepararla; uno archivado no se envía.
      if (!ids.every((id) => repo.obtenerCliente(id)?.archivado === false))
        throw new ErrorUsuaria(
          'Alguna de las empresas elegidas ya no está en la lista. Vuelve a cargar la pantalla.'
        )
      if (cola.avance().corriendo) throw new ErrorUsuaria('Ya hay un envío en curso.')
      // No se espera: la corrida sigue sola y la pantalla mira el avance.
      cola
        .iniciar({ tipo, periodo, clienteIds: [...ids], soloProbar: op.soloProbar })
        .catch((e) => registrar('error', 'La corrida de envíos se cortó', e))
    },

    avanceEnvios: async () => cola?.avance() ?? { ...SIN_CORRIDA, envios: [] },

    cancelarEnvios: async () => cola?.cancelar(),

    abrirComprobante: async (envioId) => {
      const envio = repo.obtenerEnvio(envioId)
      if (!envio) throw new ErrorUsuaria('Ese envío ya no existe.')
      if (!envio.comprobante) throw new ErrorUsuaria('Este envío no tiene comprobante guardado.')
      const error = await dep.abrirRuta(envio.comprobante)
      if (error) throw new ErrorUsuaria('No pude abrir el comprobante.')
    }
  }
}
