import type { Vencimiento } from './panel'
import type { Recordatorio } from './tipos'

export interface Aviso {
  titulo: string
  cuerpo: string
}

/** Días de anticipación con que se avisa un vencimiento. */
export const DIAS_AVISO = 3

function cuando(dias: number): string {
  if (dias < 0) return 'atrasado'
  if (dias === 0) return 'vence hoy'
  if (dias === 1) return 'vence mañana'
  return `faltan ${dias} días`
}

/**
 * Texto del aviso de Windows: vencimientos cercanos con clientes pendientes y
 * recordatorios propios de hoy o atrasados. null si no hay nada que avisar.
 */
export function avisoDelDia(
  vencimientos: Vencimiento[],
  recordatorios: Recordatorio[],
  hoy: string
): Aviso | null {
  const lineas = vencimientos
    .filter((v) => v.diasFaltan <= DIAS_AVISO && v.clientesFaltan > 0)
    .map(
      (v) =>
        `${v.nombre}: ${cuando(v.diasFaltan)}, ${
          v.clientesFaltan === 1 ? 'queda 1 cliente' : `quedan ${v.clientesFaltan} clientes`
        }`
    )
  for (const r of recordatorios)
    if (!r.hechoEn && r.fecha && r.fecha <= hoy) lineas.push(`Recordatorio: ${r.texto}`)
  if (lineas.length === 0) return null
  return { titulo: 'Oficina Contable: para tener presente', cuerpo: lineas.join('\n') }
}
