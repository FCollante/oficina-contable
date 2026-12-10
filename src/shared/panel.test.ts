import { describe, expect, it } from 'vitest'
import { armarPanel } from './panel'
import { REGLAS_INICIALES } from './obligaciones'
import { FERIADOS_INICIALES } from './feriados'
import { clienteVacio, type Cliente, type Tarea } from './tipos'

const feriados = FERIADOS_INICIALES
const reglas = REGLAS_INICIALES

function cliente(id: number, nombre: string): Cliente {
  return { ...clienteVacio(), id, nombre } as Cliente
}
let siguienteId = 1
function tarea(clienteId: number, cambios: Partial<Tarea>): Tarea {
  return {
    id: siguienteId++,
    clienteId,
    periodo: '2026-11',
    servicio: 'contabilidad',
    orden: 1,
    nombre: 'Paso',
    obligacion: 'F29',
    hechoEn: null,
    hechoPor: null,
    ...cambios
  }
}

describe('armarPanel', () => {
  const clientes = [cliente(1, 'Bodega Sur'), cliente(2, 'Almacén Norte'), cliente(3, 'Sin tareas')]
  const tareas = [
    tarea(1, { hechoEn: '2026-12-02' }),
    tarea(1, { hechoEn: '2026-12-03' }),
    tarea(2, {}),
    tarea(2, { hechoEn: '2026-12-03' })
  ]

  it('cuenta clientes listos y deja fuera a los sin tareas', () => {
    const p = armarPanel({
      clientes,
      tareas,
      reglas,
      feriados,
      hoy: '2026-12-09',
      periodo: '2026-11',
      periodoAnual: null
    })
    expect(p.resumen).toEqual({ listos: 1, total: 2 })
    expect(p.filas.map((f) => f.cliente.nombre)).toEqual(['Almacén Norte', 'Bodega Sur'])
  })

  it('titular muestra el próximo vencimiento con los clientes que faltan', () => {
    const p = armarPanel({
      clientes,
      tareas,
      reglas,
      feriados,
      hoy: '2026-12-09',
      periodo: '2026-11',
      periodoAnual: null
    })
    expect(p.titular).toEqual({
      codigo: 'F29',
      nombre: reglas[0].nombre,
      fecha: '2026-12-21',
      diasFaltan: 12,
      clientesFaltan: 1
    })
  })

  it('después del vencimiento la fila queda atrasada y primero', () => {
    const p = armarPanel({
      clientes,
      tareas,
      reglas,
      feriados,
      hoy: '2026-12-22',
      periodo: '2026-11',
      periodoAnual: null
    })
    expect(p.filas[0].estado).toBe('atrasado')
    expect(p.titular?.diasFaltan).toBe(-1)
  })

  it('sin nada pendiente no hay titular', () => {
    const listas = tareas.map((t) => ({ ...t, hechoEn: '2026-12-05' }))
    const p = armarPanel({
      clientes,
      tareas: listas,
      reglas,
      feriados,
      hoy: '2026-12-09',
      periodo: '2026-11',
      periodoAnual: null
    })
    expect(p.titular).toBeNull()
  })

  it('suma las tareas anuales en temporada de renta', () => {
    const anuales = [tarea(3, { periodo: '2026', servicio: 'renta', obligacion: 'F22' })]
    const p = armarPanel({
      clientes,
      tareas: [...tareas, ...anuales],
      reglas,
      feriados,
      hoy: '2027-01-05',
      periodo: '2026-12',
      periodoAnual: '2026'
    })
    const sinTareas = p.filas.find((f) => f.cliente.nombre === 'Sin tareas')!
    expect(sinTareas.proximo).toEqual({
      codigo: 'F22',
      nombre: 'Operación Renta (F22)',
      fecha: '2027-04-30'
    })
  })
})

describe('periodoAnualVigente', () => {
  it('de enero a abril es el año anterior; después no hay', async () => {
    const { periodoAnualVigente } = await import('./panel')
    expect(periodoAnualVigente('2027-01-05')).toBe('2026')
    expect(periodoAnualVigente('2027-04-30')).toBe('2026')
    expect(periodoAnualVigente('2027-05-01')).toBeNull()
  })
})

describe('tareas atrasadas de meses anteriores', () => {
  it('una tarea de octubre sin hacer deja al cliente atrasado en diciembre', () => {
    const clientes = [cliente(1, 'Bodega Sur')]
    const tareas = [
      tarea(1, { periodo: '2026-11', obligacion: 'F29' }),
      tarea(1, { periodo: '2026-10', obligacion: 'PREVIRED' })
    ]
    const p = armarPanel({
      clientes,
      tareas,
      reglas,
      feriados,
      hoy: '2026-12-09',
      periodo: '2026-11',
      periodoAnual: null
    })
    expect(p.filas[0].estado).toBe('atrasado')
    expect(p.filas[0].total).toBe(2)
    expect(p.titular?.codigo).toBe('PREVIRED')
    expect(p.titular?.fecha).toBe('2026-11-13')
  })
})

describe('clientesActivos', () => {
  it('cuenta clientes activos aunque no tengan tareas este período', () => {
    const p = armarPanel({
      clientes: [cliente(1, 'A'), cliente(2, 'B')],
      tareas: [],
      reglas,
      feriados,
      hoy: '2026-06-09',
      periodo: '2026-05',
      periodoAnual: null
    })
    expect(p.resumen.total).toBe(0)
    expect(p.clientesActivos).toBe(2)
  })
})

describe('vencimientos del panel', () => {
  it('lista cada fecha pendiente con cuántos clientes faltan, ordenada', () => {
    const clientes = [cliente(1, 'A'), cliente(2, 'B')]
    const tareas = [
      tarea(1, { periodo: '2026-11', obligacion: 'F29' }),
      tarea(2, { periodo: '2026-11', obligacion: 'F29' }),
      tarea(2, { periodo: '2026-11', obligacion: 'PREVIRED' })
    ]
    const p = armarPanel({
      clientes,
      tareas,
      reglas,
      feriados,
      hoy: '2026-12-09',
      periodo: '2026-11',
      periodoAnual: null
    })
    expect(p.vencimientos.map((v) => [v.codigo, v.fecha, v.clientesFaltan])).toEqual([
      ['PREVIRED', '2026-12-14', 1],
      ['F29', '2026-12-21', 2]
    ])
  })
})
