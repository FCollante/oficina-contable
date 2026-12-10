import { describe, expect, it } from 'vitest'
import { vencimientosDelMes } from './calendario'
import { REGLAS_INICIALES } from './obligaciones'
import { FERIADOS_INICIALES } from './feriados'

const feriados = new Set(FERIADOS_INICIALES.map((f) => f.fecha))

describe('vencimientosDelMes', () => {
  it('diciembre 2026 trae los mensuales del período noviembre', () => {
    const v = vencimientosDelMes('2026-12', REGLAS_INICIALES, feriados)
    expect(v.map((x) => [x.codigo, x.fecha])).toEqual([
      ['F29_PAPEL', '2026-12-14'],
      ['PREVIRED', '2026-12-14'],
      ['LRE', '2026-12-15'],
      ['F29', '2026-12-21']
    ])
  })
  it('abril 2027 trae además balance y F22 del año 2026', () => {
    const v = vencimientosDelMes('2027-04', REGLAS_INICIALES, feriados)
    expect(v.find((x) => x.codigo === 'F22')?.fecha).toBe('2027-04-30')
    expect(v.find((x) => x.codigo === 'BALANCE')?.fecha).toBe('2027-04-15')
    expect(v.some((x) => x.codigo === 'DJ')).toBe(false)
  })
})
