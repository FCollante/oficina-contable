import { periodoAnterior } from './fechas'
import { vencimientoDe } from './obligaciones'
import type { CodigoObligacion, Regla } from './tipos'

export interface VencimientoCalendario {
  codigo: CodigoObligacion
  nombre: string
  fecha: string
}

/** Vencimientos que caen en un mes ("2026-12"): los mensuales del mes anterior y los anuales que toquen. */
export function vencimientosDelMes(
  mes: string,
  reglas: Regla[],
  feriados: Set<string>
): VencimientoCalendario[] {
  const [anio] = mes.split('-').map(Number)
  const periodoMensual = periodoAnterior(`${mes}-15`)
  const lista: VencimientoCalendario[] = []
  for (const r of reglas) {
    const periodo = r.mes === null ? periodoMensual : String(anio - 1)
    const fecha = vencimientoDe(r.codigo, periodo, reglas, feriados)
    if (fecha.startsWith(mes)) lista.push({ codigo: r.codigo, nombre: r.nombre, fecha })
  }
  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.codigo.localeCompare(b.codigo))
}
