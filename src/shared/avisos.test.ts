import { describe, expect, it } from 'vitest'
import { avisoDelDia } from './avisos'
import type { Vencimiento } from './panel'

const v = (cambios: Partial<Vencimiento>): Vencimiento => ({
  codigo: 'F29',
  nombre: 'F29',
  fecha: '2026-12-21',
  diasFaltan: 2,
  clientesFaltan: 3,
  ...cambios
})

describe('avisoDelDia', () => {
  it('no avisa si no hay nada cerca', () => {
    expect(avisoDelDia([v({ diasFaltan: 9 })], [], '2026-12-09')).toBeNull()
  })
  it('avisa un vencimiento que cae en tres días o menos', () => {
    const a = avisoDelDia([v({ diasFaltan: 2 })], [], '2026-12-19')
    expect(a?.cuerpo).toContain('F29: faltan 2 días, quedan 3 clientes')
  })
  it('dice hoy, mañana y atrasado con sus palabras', () => {
    const a = avisoDelDia(
      [
        v({ diasFaltan: -1, clientesFaltan: 1, nombre: 'Previred' }),
        v({ diasFaltan: 0 }),
        v({ diasFaltan: 1, nombre: 'LRE' })
      ],
      [],
      '2026-12-19'
    )
    expect(a?.cuerpo).toContain('Previred: atrasado, queda 1 cliente')
    expect(a?.cuerpo).toContain('F29: vence hoy')
    expect(a?.cuerpo).toContain('LRE: vence mañana')
  })
  it('incluye los recordatorios de hoy o atrasados que siguen pendientes', () => {
    const a = avisoDelDia(
      [],
      [
        { id: 1, texto: 'Llamar al banco', fecha: '2026-12-19', hechoEn: null },
        { id: 2, texto: 'Ya hecho', fecha: '2026-12-19', hechoEn: '2026-12-19' },
        { id: 3, texto: 'Futuro', fecha: '2026-12-25', hechoEn: null },
        { id: 4, texto: 'Sin fecha', fecha: null, hechoEn: null }
      ],
      '2026-12-19'
    )
    expect(a?.cuerpo).toBe('Recordatorio: Llamar al banco')
  })
})
