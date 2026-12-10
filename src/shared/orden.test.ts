import { describe, expect, it } from 'vitest'
import { compararNombres } from './orden'

describe('compararNombres', () => {
  it('ordena los números como números: 11 va antes que 107', () => {
    const lista = ['Clínica 107', 'Clínica 11', 'Clínica 2']
    expect(lista.sort(compararNombres)).toEqual(['Clínica 2', 'Clínica 11', 'Clínica 107'])
  })
  it('no distingue mayúsculas ni tildes', () => {
    const lista = ['Óptica Sur', 'bodega', 'Almacén', 'optica norte']
    expect(lista.sort(compararNombres)).toEqual(['Almacén', 'bodega', 'optica norte', 'Óptica Sur'])
  })
})
