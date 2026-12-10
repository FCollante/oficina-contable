import { describe, expect, it } from 'vitest'
import { desdeBruto, desdeLiquido, desdeNeto, desdeTotal, tasaRetencion } from './calculos'

describe('IVA', () => {
  it('desde el neto', () => {
    expect(desdeNeto(100000)).toEqual({ neto: 100000, iva: 19000, total: 119000 })
  })
  it('desde el total', () => {
    expect(desdeTotal(119000)).toEqual({ neto: 100000, iva: 19000, total: 119000 })
    expect(desdeTotal(10000)).toEqual({ neto: 8403, iva: 1597, total: 10000 })
  })
})

describe('boleta de honorarios', () => {
  it('la retención sube cada año hasta 17%', () => {
    expect(tasaRetencion(2025)).toBe(14.5)
    expect(tasaRetencion(2026)).toBe(15.25)
    expect(tasaRetencion(2027)).toBe(16)
    expect(tasaRetencion(2028)).toBe(17)
    expect(tasaRetencion(2031)).toBe(17)
  })
  it('desde el bruto', () => {
    expect(desdeBruto(1000000, 15.25)).toEqual({
      bruto: 1000000,
      retencion: 152500,
      liquido: 847500
    })
  })
  it('desde el líquido', () => {
    expect(desdeLiquido(847500, 15.25)).toEqual({
      bruto: 1000000,
      retencion: 152500,
      liquido: 847500
    })
  })
})
