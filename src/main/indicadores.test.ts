import { describe, expect, it } from 'vitest'
import { parsearIndicadores } from './indicadores'

describe('parsearIndicadores', () => {
  it('saca UF, UTM, dólar y euro de la respuesta de mindicador.cl', () => {
    const r = parsearIndicadores({
      uf: { valor: 39850.12, fecha: '2026-12-09T03:00:00.000Z' },
      utm: { valor: 70123 },
      dolar: { valor: 945.3 },
      euro: { valor: 1020.5 }
    })
    expect(r).toEqual({ uf: 39850.12, utm: 70123, dolar: 945.3, euro: 1020.5 })
  })
  it('si la respuesta no trae números devuelve null', () => {
    expect(parsearIndicadores({ uf: {} })).toBeNull()
    expect(parsearIndicadores('error')).toBeNull()
  })
})
