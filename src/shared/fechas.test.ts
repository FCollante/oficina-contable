import { describe, expect, it } from 'vitest'
import {
  diasEntre,
  esHabil,
  periodoAnterior,
  siguienteHabil,
  vencimientoAnual,
  vencimientoMensual
} from './fechas'
import { FERIADOS_INICIALES } from './feriados'

const feriados = new Set(FERIADOS_INICIALES.map((f) => f.fecha))

describe('días hábiles', () => {
  it('sábado y domingo no son hábiles', () => {
    expect(esHabil('2026-12-19', feriados)).toBe(false)
    expect(esHabil('2026-12-20', feriados)).toBe(false)
    expect(esHabil('2026-12-21', feriados)).toBe(true)
  })
  it('un feriado no es hábil', () => {
    expect(esHabil('2026-12-08', feriados)).toBe(false)
  })
  it('siguienteHabil corre sábado al lunes', () => {
    expect(siguienteHabil('2026-12-19', feriados)).toBe('2026-12-21')
  })
  it('siguienteHabil corre feriado al día siguiente', () => {
    expect(siguienteHabil('2026-12-08', feriados)).toBe('2026-12-09')
  })
  it('siguienteHabil deja igual un día hábil', () => {
    expect(siguienteHabil('2026-12-09', feriados)).toBe('2026-12-09')
  })
  it('salta feriado de viernes y fin de semana seguidos', () => {
    // 25-dic-2026 es viernes feriado
    expect(siguienteHabil('2026-12-25', feriados)).toBe('2026-12-28')
  })
})

describe('vencimientos', () => {
  it('F29 de noviembre (día 20) cae domingo y pasa al lunes 21', () => {
    expect(vencimientoMensual('2026-11', 20, feriados)).toBe('2026-12-21')
  })
  it('día 12 sábado pasa al lunes 14', () => {
    expect(vencimientoMensual('2026-11', 12, feriados)).toBe('2026-12-14')
  })
  it('período de diciembre vence en enero del año siguiente', () => {
    expect(vencimientoMensual('2026-12', 13, feriados)).toBe('2027-01-13')
  })
  it('vencimiento anual se corre si cae en fin de semana', () => {
    // 2027-04-30 es viernes (hábil)
    expect(vencimientoAnual(2027, 4, 30, feriados)).toBe('2027-04-30')
    // 2027-03-27 sábado santo → lunes 29
    expect(vencimientoAnual(2027, 3, 27, feriados)).toBe('2027-03-29')
  })
})

describe('utilidades', () => {
  it('periodoAnterior entrega el mes anterior', () => {
    expect(periodoAnterior('2026-12-09')).toBe('2026-11')
    expect(periodoAnterior('2027-01-05')).toBe('2026-12')
  })
  it('diasEntre cuenta días de calendario', () => {
    expect(diasEntre('2026-12-09', '2026-12-21')).toBe(12)
    expect(diasEntre('2026-12-21', '2026-12-09')).toBe(-12)
  })
})

describe('textos de fecha', () => {
  it('fechaLarga en español', async () => {
    const { fechaLarga } = await import('./fechas')
    expect(fechaLarga('2026-12-21')).toBe('lunes 21 de diciembre')
  })
  it('nombrePeriodo mensual y anual', async () => {
    const { nombrePeriodo } = await import('./fechas')
    expect(nombrePeriodo('2026-11')).toBe('noviembre 2026')
    expect(nombrePeriodo('2026')).toBe('año 2026')
  })
})
