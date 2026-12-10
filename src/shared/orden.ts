const comparador = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

/** Orden alfabético natural: sin distinguir mayúsculas ni tildes, y "11" antes que "107". */
export function compararNombres(a: string, b: string): number {
  return comparador.compare(a, b)
}
