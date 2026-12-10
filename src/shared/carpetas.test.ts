import { describe, expect, it } from 'vitest'
import { nombreCarpetaCliente } from './carpetas'

describe('nombreCarpetaCliente', () => {
  it('usa el nombre y el RUT', () => {
    expect(nombreCarpetaCliente('Bodega Sur Ltda.', '76.086.428-5')).toBe(
      'Bodega Sur Ltda (76.086.428-5)'
    )
  })
  it('saca los caracteres que Windows no acepta', () => {
    expect(nombreCarpetaCliente('A/B: "C" <D>|E?*\\', '')).toBe('A B C D E')
  })
  it('no termina en punto ni espacio y nunca queda vacío', () => {
    expect(nombreCarpetaCliente('Hola. . ', '')).toBe('Hola')
    expect(nombreCarpetaCliente('???', '')).toBe('Cliente')
  })
  it('evita los nombres reservados de Windows', () => {
    expect(nombreCarpetaCliente('CON', '')).toBe('CON (cliente)')
  })
})
