import { describe, expect, it } from 'vitest'
import {
  PASOS_INICIALES,
  REGLAS_INICIALES,
  codigoF29,
  estadoCliente,
  pasosAplicables,
  proximoVencimiento,
  vencimientoDe
} from './obligaciones'
import { FERIADOS_INICIALES } from './feriados'
import {
  clienteVacio,
  type Cliente,
  type CodigoObligacion,
  type PasoPlantilla,
  type Tarea
} from './tipos'

const feriados = new Set(FERIADOS_INICIALES.map((f) => f.fecha))
const plantillas: PasoPlantilla[] = PASOS_INICIALES.map((p, i) => ({ ...p, id: i + 1 }))

function cliente(cambios: Partial<Cliente>): Cliente {
  return { ...clienteVacio(), id: 1, nombre: 'Prueba', ...cambios } as Cliente
}

function tarea(cambios: Partial<Tarea>): Tarea {
  return {
    id: 1,
    clienteId: 1,
    periodo: '2026-11',
    servicio: 'contabilidad',
    orden: 1,
    nombre: 'Paso',
    obligacion: null,
    hechoEn: null,
    hechoPor: null,
    ...cambios
  }
}

describe('reglas iniciales', () => {
  it('trae las 7 obligaciones con sus días', () => {
    const dia = (c: CodigoObligacion): number => REGLAS_INICIALES.find((r) => r.codigo === c)!.dia
    expect(REGLAS_INICIALES).toHaveLength(7)
    expect(dia('F29')).toBe(20)
    expect(dia('F29_PAPEL')).toBe(12)
    expect(dia('PREVIRED')).toBe(13)
    expect(dia('LRE')).toBe(15)
  })
})

describe('pasosAplicables', () => {
  it('persona sin giro no tiene pasos de contabilidad mensual', () => {
    const c = cliente({ tipo: 'persona_sin_giro', servicios: ['contabilidad'] })
    expect(pasosAplicables(c, plantillas, 'mensual')).toHaveLength(0)
  })
  it('empresa con contabilidad tiene los 4 pasos mensuales', () => {
    const pasos = pasosAplicables(cliente({ servicios: ['contabilidad'] }), plantillas, 'mensual')
    expect(pasos.map((p) => p.nombre)).toEqual([
      'Documentos recibidos',
      'Compras y ventas revisadas',
      'F29 declarado',
      'F29 pagado o cliente avisado'
    ])
  })
  it('remuneraciones sin trabajadores no genera pasos', () => {
    const c = cliente({ servicios: ['remuneraciones'], tieneTrabajadores: false })
    expect(pasosAplicables(c, plantillas, 'mensual')).toHaveLength(0)
  })
  it('con 3 trabajadores no lleva LRE y con 5 sí', () => {
    const con3 = cliente({
      servicios: ['remuneraciones'],
      tieneTrabajadores: true,
      nTrabajadores: 3
    })
    const con5 = cliente({
      servicios: ['remuneraciones'],
      tieneTrabajadores: true,
      nTrabajadores: 5
    })
    expect(pasosAplicables(con3, plantillas, 'mensual').some((p) => p.obligacion === 'LRE')).toBe(
      false
    )
    expect(pasosAplicables(con5, plantillas, 'mensual').some((p) => p.obligacion === 'LRE')).toBe(
      true
    )
  })
  it('cliente no electrónico usa F29_PAPEL en sus pasos', () => {
    const c = cliente({ facturadorElectronico: false })
    expect(codigoF29(c)).toBe('F29_PAPEL')
    const pasos = pasosAplicables(c, plantillas, 'mensual')
    expect(pasos.filter((p) => p.obligacion === 'F29_PAPEL')).toHaveLength(2)
    expect(pasos.some((p) => p.obligacion === 'F29')).toBe(false)
  })
  it('pasos anuales solo con servicio de renta', () => {
    expect(
      pasosAplicables(cliente({ servicios: ['contabilidad'] }), plantillas, 'anual')
    ).toHaveLength(0)
    expect(pasosAplicables(cliente({ servicios: ['renta'] }), plantillas, 'anual')).toHaveLength(3)
  })
})

describe('vencimientoDe', () => {
  it('mensual usa el período; anual usa el año siguiente al período tributario', () => {
    expect(vencimientoDe('F29', '2026-11', REGLAS_INICIALES, feriados)).toBe('2026-12-21')
    expect(vencimientoDe('F22', '2026', REGLAS_INICIALES, feriados)).toBe('2027-04-30')
  })
})

describe('estadoCliente', () => {
  const venc = new Map<CodigoObligacion, string>([['F29', '2026-12-21']])
  it('sin tareas está listo', () => {
    expect(estadoCliente([], venc, '2026-12-09')).toBe('listo')
  })
  it('todas hechas está listo', () => {
    expect(estadoCliente([tarea({ hechoEn: '2026-12-01' })], venc, '2026-12-30')).toBe('listo')
  })
  it('pendiente con vencimiento pasado está atrasado', () => {
    expect(estadoCliente([tarea({ obligacion: 'F29' })], venc, '2026-12-22')).toBe('atrasado')
  })
  it('el mismo día del vencimiento todavía no está atrasado', () => {
    expect(estadoCliente([tarea({ obligacion: 'F29' })], venc, '2026-12-21')).toBe('pendiente')
  })
  it('alguna hecha y nada vencido está en proceso', () => {
    const tareas = [tarea({ hechoEn: '2026-12-02' }), tarea({ id: 2, obligacion: 'F29' })]
    expect(estadoCliente(tareas, venc, '2026-12-09')).toBe('en_proceso')
  })
  it('nada hecho y nada vencido está pendiente', () => {
    expect(estadoCliente([tarea({ obligacion: 'F29' })], venc, '2026-12-09')).toBe('pendiente')
  })
})

describe('proximoVencimiento', () => {
  it('entrega el más cercano entre las tareas pendientes', () => {
    const venc = new Map<CodigoObligacion, string>([
      ['F29', '2026-12-21'],
      ['PREVIRED', '2026-12-14']
    ])
    const tareas = [
      tarea({ obligacion: 'F29' }),
      tarea({ id: 2, obligacion: 'PREVIRED', hechoEn: '2026-12-01' })
    ]
    expect(proximoVencimiento(tareas, venc)).toEqual({ codigo: 'F29', fecha: '2026-12-21' })
    expect(proximoVencimiento([], venc)).toBeNull()
  })
})

describe('balance solo para quien lleva contabilidad', () => {
  it('persona sin giro con renta no tiene paso de balance', () => {
    const c = cliente({ tipo: 'persona_sin_giro', servicios: ['renta'] })
    const pasos = pasosAplicables(c, plantillas, 'anual')
    expect(pasos.some((p) => p.obligacion === 'BALANCE')).toBe(false)
    expect(pasos.length).toBeGreaterThan(0)
  })
})
