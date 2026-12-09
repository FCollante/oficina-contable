import { diasEntre } from './fechas'
import type { Feriado } from './feriados'
import { estadoCliente, proximoVencimiento, vencimientoDe } from './obligaciones'
import type { Cliente, CodigoObligacion, Estado, Regla, Tarea } from './tipos'

export interface FilaPanel {
  cliente: { id: number; nombre: string; rut: string }
  estado: Estado
  proximo: { codigo: CodigoObligacion; nombre: string; fecha: string } | null
  pendientes: number
  total: number
  tareas: Tarea[]
}

export interface PanelHoy {
  hoy: string
  periodo: string
  periodoAnual: string | null
  filas: FilaPanel[]
  /** Clientes no archivados (tengan o no tareas este período). */
  clientesActivos: number
  resumen: { listos: number; total: number }
  titular: {
    codigo: CodigoObligacion
    nombre: string
    fecha: string
    diasFaltan: number
    clientesFaltan: number
  } | null
}

export interface DatosPanel {
  clientes: Cliente[]
  tareas: Tarea[]
  reglas: Regla[]
  feriados: Feriado[]
  hoy: string
  periodo: string
  periodoAnual: string | null
}

const ORDEN_ESTADO: Record<Estado, number> = { atrasado: 0, pendiente: 1, en_proceso: 1, listo: 2 }

/** De enero a abril se trabaja la Operación Renta del año anterior. */
export function periodoAnualVigente(hoy: string): string | null {
  const [anio, mes] = hoy.split('-').map(Number)
  return mes <= 4 ? String(anio - 1) : null
}

/**
 * Arma la pantalla Hoy. Incluye las tareas del período actual (y del anual, si corre) y además
 * las tareas con vencimiento que quedaron sin hacer de períodos anteriores, para que no desaparezcan.
 */
export function armarPanel(d: DatosPanel): PanelHoy {
  const feriados = new Set(d.feriados.map((f) => f.fecha))
  const nombres = new Map<CodigoObligacion, string>(d.reglas.map((r) => [r.codigo, r.nombre]))
  const cache = new Map<string, string>()
  const fechaDe = (t: Tarea): string | undefined => {
    if (!t.obligacion) return undefined
    const clave = `${t.obligacion}|${t.periodo}`
    if (!cache.has(clave))
      cache.set(clave, vencimientoDe(t.obligacion, t.periodo, d.reglas, feriados))
    return cache.get(clave)
  }

  const tareasPorCliente = new Map<number, Tarea[]>()
  for (const t of d.tareas) {
    const actual = t.periodo === d.periodo || t.periodo === d.periodoAnual
    const arrastrada = !t.hechoEn && t.obligacion !== null
    if (!actual && !arrastrada) continue
    const lista = tareasPorCliente.get(t.clienteId) ?? []
    lista.push(t)
    tareasPorCliente.set(t.clienteId, lista)
  }

  const filas: FilaPanel[] = []
  for (const c of d.clientes) {
    const tareas = tareasPorCliente.get(c.id)
    if (!c || c.archivado || !tareas || tareas.length === 0) continue
    const proximo = proximoVencimiento(tareas, fechaDe)
    filas.push({
      cliente: { id: c.id, nombre: c.nombre, rut: c.rut },
      estado: estadoCliente(tareas, fechaDe, d.hoy),
      proximo: proximo
        ? { ...proximo, nombre: nombres.get(proximo.codigo) ?? proximo.codigo }
        : null,
      pendientes: tareas.filter((t) => !t.hechoEn).length,
      total: tareas.length,
      tareas
    })
  }

  filas.sort(
    (a, b) =>
      ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] ||
      (a.proximo?.fecha ?? '9999').localeCompare(b.proximo?.fecha ?? '9999') ||
      a.cliente.nombre.localeCompare(b.cliente.nombre, 'es')
  )

  return {
    hoy: d.hoy,
    periodo: d.periodo,
    periodoAnual: d.periodoAnual,
    filas,
    clientesActivos: d.clientes.filter((c) => !c.archivado).length,
    resumen: { listos: filas.filter((f) => f.estado === 'listo').length, total: filas.length },
    titular: calcularTitular(filas, fechaDe, nombres, d.hoy)
  }
}

/** Lo más urgente: primero lo vencido sin hacer; si no hay, el próximo vencimiento con clientes pendientes. */
function calcularTitular(
  filas: FilaPanel[],
  fechaDe: (t: Tarea) => string | undefined,
  nombres: Map<CodigoObligacion, string>,
  hoy: string
): PanelHoy['titular'] {
  const grupos = new Map<
    string,
    { codigo: CodigoObligacion; fecha: string; clientes: Set<number> }
  >()
  for (const f of filas)
    for (const t of f.tareas) {
      const fecha = fechaDe(t)
      if (t.hechoEn || !t.obligacion || !fecha) continue
      const clave = `${t.obligacion}|${fecha}`
      const g = grupos.get(clave) ?? { codigo: t.obligacion, fecha, clientes: new Set<number>() }
      g.clientes.add(f.cliente.id)
      grupos.set(clave, g)
    }
  const candidatos = [...grupos.values()].sort((a, b) => a.fecha.localeCompare(b.fecha))
  if (candidatos.length === 0) return null
  const elegido = candidatos.find((c) => c.fecha < hoy) ?? candidatos[0]
  return {
    codigo: elegido.codigo,
    nombre: nombres.get(elegido.codigo) ?? elegido.codigo,
    fecha: elegido.fecha,
    diasFaltan: diasEntre(hoy, elegido.fecha),
    clientesFaltan: elegido.clientes.size
  }
}
