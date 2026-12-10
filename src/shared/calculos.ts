/** Cálculos rápidos de escritorio: IVA y boleta de honorarios. Montos en pesos, sin decimales. */

export const TASA_IVA = 19

export interface Iva {
  neto: number
  iva: number
  total: number
}

export function desdeNeto(neto: number): Iva {
  const iva = Math.round((neto * TASA_IVA) / 100)
  return { neto: Math.round(neto), iva, total: Math.round(neto) + iva }
}

export function desdeTotal(total: number): Iva {
  const neto = Math.round(total / (1 + TASA_IVA / 100))
  return { neto, iva: Math.round(total) - neto, total: Math.round(total) }
}

/** Retención de boletas de honorarios (Ley 21.133): sube cada año hasta llegar a 17% en 2028. */
export function tasaRetencion(anio: number): number {
  const tabla: Record<number, number> = { 2024: 13.75, 2025: 14.5, 2026: 15.25, 2027: 16 }
  if (anio >= 2028) return 17
  return tabla[anio] ?? 13.75
}

export interface Honorarios {
  bruto: number
  retencion: number
  liquido: number
}

export function desdeBruto(bruto: number, tasa: number): Honorarios {
  const retencion = Math.round((bruto * tasa) / 100)
  return { bruto: Math.round(bruto), retencion, liquido: Math.round(bruto) - retencion }
}

export function desdeLiquido(liquido: number, tasa: number): Honorarios {
  const bruto = Math.round(liquido / (1 - tasa / 100))
  return { bruto, retencion: bruto - Math.round(liquido), liquido: Math.round(liquido) }
}
