import { vencimientoAnual, vencimientoMensual } from './fechas'
import type { Cliente, CodigoObligacion, Estado, PasoPlantilla, Regla, Tarea } from './tipos'

/** Reglas generales de vencimiento. Se corrigen en Ajustes si el SII o la DT cambian una fecha. */
export const REGLAS_INICIALES: Regla[] = [
  { codigo: 'F29', nombre: 'F29 (facturador electrónico, por internet)', dia: 20, mes: null },
  { codigo: 'F29_PAPEL', nombre: 'F29 (no facturador electrónico)', dia: 12, mes: null },
  { codigo: 'PREVIRED', nombre: 'Cotizaciones en Previred', dia: 13, mes: null },
  { codigo: 'LRE', nombre: 'Libro de Remuneraciones Electrónico', dia: 15, mes: null },
  { codigo: 'DJ', nombre: 'Declaraciones Juradas', dia: 31, mes: 3 },
  { codigo: 'F22', nombre: 'Operación Renta (F22)', dia: 30, mes: 4 },
  { codigo: 'BALANCE', nombre: 'Balance anual terminado', dia: 15, mes: 4 }
]

/** Pasos de cada servicio. Se pueden cambiar en Ajustes. */
export const PASOS_INICIALES: Omit<PasoPlantilla, 'id'>[] = [
  { servicio: 'contabilidad', orden: 1, nombre: 'Documentos recibidos', obligacion: null },
  { servicio: 'contabilidad', orden: 2, nombre: 'Compras y ventas revisadas', obligacion: null },
  { servicio: 'contabilidad', orden: 3, nombre: 'F29 declarado', obligacion: 'F29' },
  { servicio: 'contabilidad', orden: 4, nombre: 'F29 pagado o cliente avisado', obligacion: 'F29' },
  { servicio: 'remuneraciones', orden: 1, nombre: 'Novedades del mes recibidas', obligacion: null },
  { servicio: 'remuneraciones', orden: 2, nombre: 'Liquidaciones hechas', obligacion: null },
  { servicio: 'remuneraciones', orden: 3, nombre: 'Previred pagado', obligacion: 'PREVIRED' },
  {
    servicio: 'remuneraciones',
    orden: 4,
    nombre: 'Libro de Remuneraciones cargado',
    obligacion: 'LRE'
  },
  { servicio: 'renta', orden: 1, nombre: 'Balance terminado', obligacion: 'BALANCE' },
  { servicio: 'renta', orden: 2, nombre: 'Declaraciones Juradas presentadas', obligacion: 'DJ' },
  { servicio: 'renta', orden: 3, nombre: 'F22 presentado', obligacion: 'F22' }
]

/** Empleadores con 5 o más trabajadores deben cargar el LRE. */
export const MINIMO_TRABAJADORES_LRE = 5

export function codigoF29(c: Cliente): 'F29' | 'F29_PAPEL' {
  return c.facturadorElectronico ? 'F29' : 'F29_PAPEL'
}

function aplicaServicio(
  c: Cliente,
  paso: PasoPlantilla,
  tipoPeriodo: 'mensual' | 'anual'
): boolean {
  if (!c.servicios.includes(paso.servicio)) return false
  switch (paso.servicio) {
    case 'contabilidad':
      return tipoPeriodo === 'mensual' && c.tipo !== 'persona_sin_giro'
    case 'remuneraciones':
      return tipoPeriodo === 'mensual' && c.tieneTrabajadores
    case 'renta':
      // El balance es solo para quien lleva contabilidad (empresas y personas con giro).
      if (paso.obligacion === 'BALANCE' && c.tipo === 'persona_sin_giro') return false
      return tipoPeriodo === 'anual'
    default:
      return false
  }
}

export function pasosAplicables(
  c: Cliente,
  plantillas: PasoPlantilla[],
  tipoPeriodo: 'mensual' | 'anual'
): PasoPlantilla[] {
  return plantillas
    .filter((p) => aplicaServicio(c, p, tipoPeriodo))
    .filter((p) => p.obligacion !== 'LRE' || c.nTrabajadores >= MINIMO_TRABAJADORES_LRE)
    .map((p) =>
      p.obligacion === 'F29' || p.obligacion === 'F29_PAPEL'
        ? { ...p, obligacion: codigoF29(c) }
        : p
    )
    .sort((a, b) => a.servicio.localeCompare(b.servicio) || a.orden - b.orden)
}

/** Fecha de vencimiento de una obligación para un período ('YYYY-MM' mensual, 'YYYY' año comercial). */
export function vencimientoDe(
  codigo: CodigoObligacion,
  periodo: string,
  reglas: Regla[],
  feriados: Set<string>
): string {
  const regla = reglas.find((r) => r.codigo === codigo)
  if (!regla) throw new Error(`No hay regla para ${codigo}`)
  if (regla.mes === null) {
    const mensual = periodo.length === 4 ? `${periodo}-12` : periodo
    return vencimientoMensual(mensual, regla.dia, feriados)
  }
  const anio = Number(periodo.slice(0, 4)) + 1
  return vencimientoAnual(anio, regla.mes, regla.dia, feriados)
}

/** Fecha de vencimiento de una tarea: por código (solo el período actual) o calculada por tarea. */
export type Vencimientos = Map<CodigoObligacion, string> | ((t: Tarea) => string | undefined)

function fechaDe(v: Vencimientos, t: Tarea): string | undefined {
  if (!t.obligacion) return undefined
  return typeof v === 'function' ? v(t) : v.get(t.obligacion)
}

export function estadoCliente(tareas: Tarea[], vencimientos: Vencimientos, hoy: string): Estado {
  const pendientes = tareas.filter((t) => !t.hechoEn)
  if (pendientes.length === 0) return 'listo'
  const vencida = pendientes.some((t) => {
    const fecha = fechaDe(vencimientos, t)
    return fecha !== undefined && hoy > fecha
  })
  if (vencida) return 'atrasado'
  return pendientes.length < tareas.length ? 'en_proceso' : 'pendiente'
}

export function proximoVencimiento(
  tareas: Tarea[],
  vencimientos: Vencimientos
): { codigo: CodigoObligacion; fecha: string } | null {
  let mejor: { codigo: CodigoObligacion; fecha: string } | null = null
  for (const t of tareas) {
    if (t.hechoEn || !t.obligacion) continue
    const fecha = fechaDe(vencimientos, t)
    if (fecha && (!mejor || fecha < mejor.fecha)) mejor = { codigo: t.obligacion, fecha }
  }
  return mejor
}
