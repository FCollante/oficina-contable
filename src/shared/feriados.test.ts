import { describe, expect, it } from 'vitest'
import { FERIADOS_INICIALES, feriadosDelAnio } from './feriados'

describe('feriadosDelAnio', () => {
  it('calcula 2026 y 2027 igual que la lista revisada a mano', () => {
    for (const anio of [2026, 2027]) {
      const esperado = FERIADOS_INICIALES.filter((f) => f.fecha.startsWith(String(anio))).map(
        (f) => f.fecha
      )
      expect(feriadosDelAnio(anio).map((f) => f.fecha)).toEqual(esperado)
    }
  })
  it('2028: Semana Santa, feriados corridos a lunes y puente de septiembre', () => {
    const fechas = feriadosDelAnio(2028).map((f) => f.fecha)
    expect(fechas).toContain('2028-04-14') // Viernes Santo
    expect(fechas).toContain('2028-06-26') // San Pedro cae jueves 29 → lunes de esa semana
    expect(fechas).toContain('2028-10-09') // 12 de octubre cae jueves → lunes 9
    expect(fechas).not.toContain('2028-10-12')
  })
  it('puente de septiembre: 18 en martes agrega el 17, 18 en miércoles agrega el 20', () => {
    expect(feriadosDelAnio(2029).map((f) => f.fecha)).toContain('2029-09-17') // 18 cae martes
    expect(feriadosDelAnio(2030).map((f) => f.fecha)).toContain('2030-09-20') // 18 cae miércoles
  })
})
