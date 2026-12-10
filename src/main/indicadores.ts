import type { Indicadores } from '../shared/api'
import { registrar } from './log'

/** Convierte la respuesta de mindicador.cl. null si no trae los valores esperados. */
export function parsearIndicadores(datos: unknown): Omit<Indicadores, 'fecha'> | null {
  if (typeof datos !== 'object' || datos === null) return null
  const valor = (clave: string): number | null => {
    const v = (datos as Record<string, { valor?: unknown }>)[clave]?.valor
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  }
  const uf = valor('uf')
  const utm = valor('utm')
  const dolar = valor('dolar')
  const euro = valor('euro')
  if (uf === null || utm === null || dolar === null || euro === null) return null
  return { uf, utm, dolar, euro }
}

/** Fuentes públicas con el mismo formato; se prueba una y, si no responde, la siguiente. */
const FUENTES = ['https://findic.cl/api/', 'https://mindicador.cl/api']

/**
 * Baja UF, UTM, dólar y euro del día (datos públicos del Banco Central y el SII).
 * No envía ningún dato de la oficina. Si no hay internet devuelve null.
 */
export async function bajarIndicadores(): Promise<Omit<Indicadores, 'fecha'> | null> {
  for (const url of FUENTES) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(7000) })
      if (!r.ok) continue
      const datos = parsearIndicadores(await r.json())
      if (datos) return datos
    } catch (e) {
      registrar('info', `No se pudieron bajar los indicadores de ${url}`, e)
    }
  }
  return null
}
