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

export function armarPanel(d: DatosPanel): PanelHoy {
  const feriados = new Set(d.feriados.map((f) => f.fecha))
  const vencimientos = new Map<CodigoObligacion, string>()
  const nombres = new Map<CodigoObligacion, string>()
  for (const r of d.reglas) {
    nombres.set(r.codigo, r.nombre)
    const periodo = r.mes === null ? d.periodo : d.periodoAnual
    if (periodo) vencimientos.set(r.codigo, vencimientoDe(r.codigo, periodo, d.reglas, feriados))
  }

  const tareasPorCliente = new Map<number, Tarea[]>()
  for (const t of d.tareas) {
    if (t.periodo !== d.periodo && t.periodo !== d.periodoAnual) continue
    const lista = tareasPorCliente.get(t.clienteId) ?? []
    lista.push(t)
    tareasPorCliente.set(t.clienteId, lista)
  }

  const filas: FilaPanel[] = []
  for (const c of d.clientes) {
    const tareas = tareasPorCliente.get(c.id)
    if (!c || c.archivado || !tareas || tareas.length === 0) continue
    const proximo = proximoVencimiento(tareas, vencimientos)
    filas.push({
      cliente: { id: c.id, nombre: c.nombre, rut: c.rut },
      estado: estadoCliente(tareas, vencimientos, d.hoy),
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
    resumen: { listos: filas.filter((f) => f.estado === 'listo').length, total: filas.length },
    titular: calcularTitular(filas, vencimientos, nombres, d.hoy)
  }
}

/** Lo más urgente: primero lo vencido sin hacer; si no hay, el próximo vencimiento con clientes pendientes. */
function calcularTitular(
  filas: FilaPanel[],
  vencimientos: Map<CodigoObligacion, string>,
  nombres: Map<CodigoObligacion, string>,
  hoy: string
): PanelHoy['titular'] {
  const clientesPorCodigo = new Map<CodigoObligacion, Set<number>>()
  for (const f of filas)
    for (const t of f.tareas)
      if (!t.hechoEn && t.obligacion && vencimientos.has(t.obligacion)) {
        const set = clientesPorCodigo.get(t.obligacion) ?? new Set<number>()
        set.add(f.cliente.id)
        clientesPorCodigo.set(t.obligacion, set)
      }
  const candidatos = [...clientesPorCodigo.keys()].map((codigo) => ({
    codigo,
    fecha: vencimientos.get(codigo)!
  }))
  if (candidatos.length === 0) return null
  const vencidos = candidatos
    .filter((c) => c.fecha < hoy)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  const elegido = vencidos[0] ?? candidatos.sort((a, b) => a.fecha.localeCompare(b.fecha))[0]
  return {
    codigo: elegido.codigo,
    nombre: nombres.get(elegido.codigo) ?? elegido.codigo,
    fecha: elegido.fecha,
    diasFaltan: diasEntre(hoy, elegido.fecha),
    clientesFaltan: clientesPorCodigo.get(elegido.codigo)!.size
  }
}
