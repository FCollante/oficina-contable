import { describe, expect, it } from 'vitest'
import { formatearRut, limpiarRut, validarRut } from './rut'

describe('validarRut', () => {
  it('acepta RUT válidos con puntos y guion', () => {
    expect(validarRut('11.111.111-1')).toBe(true)
    expect(validarRut('76.086.428-5')).toBe(true)
  })
  it('acepta dígito verificador K en minúscula', () => {
    expect(validarRut('10.000.013-k')).toBe(true)
  })
  it('rechaza dígito verificador incorrecto', () => {
    expect(validarRut('12.345.678-9')).toBe(false)
  })
  it('rechaza texto vacío o basura', () => {
    expect(validarRut('')).toBe(false)
    expect(validarRut('hola')).toBe(false)
    expect(validarRut('1')).toBe(false)
  })
})

describe('limpiarRut', () => {
  it('quita puntos, guion y espacios y pone K mayúscula', () => {
    expect(limpiarRut(' 7.654.321-k ')).toBe('7654321K')
  })
})

describe('formatearRut', () => {
  it('pone puntos y guion', () => {
    expect(formatearRut('76086428-5')).toBe('76.086.428-5')
    expect(formatearRut('7654321k')).toBe('7.654.321-K')
  })
})

describe('RUT en cero', () => {
  it('rechaza 0-0 y 00.000.000-0', () => {
    expect(validarRut('0-0')).toBe(false)
    expect(validarRut('00.000.000-0')).toBe(false)
  })
})
