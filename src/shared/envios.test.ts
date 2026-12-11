import { describe, expect, it } from 'vitest'
import { candidatos, sePuedeReintentar, type EstadoEnvio } from './envios'
import { clienteVacio, type Cliente, type Tarea } from './tipos'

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

describe('candidatos', () => {
  it('devuelve solo clientes no archivados con una tarea LRE', () => {
    const clientes = [
      cliente({ id: 1, nombre: 'Uno', rut: '11.111.111-1', nTrabajadores: 3 }),
      cliente({ id: 2, nombre: 'Dos', archivado: true }),
      cliente({ id: 3, nombre: 'Tres' }),
      cliente({ id: 4, nombre: 'Cuatro' })
    ]
    const tareas = [
      tarea({ id: 1, clienteId: 1, obligacion: 'LRE' }),
      tarea({ id: 2, clienteId: 2, obligacion: 'LRE' }),
      tarea({ id: 3, clienteId: 3, obligacion: 'F29' })
    ]
    expect(candidatos(clientes, tareas, 'LRE')).toEqual([
      { clienteId: 1, nombre: 'Uno', rut: '11.111.111-1', nTrabajadores: 3, marcadoAMano: false }
    ])
  })

  it('marca a mano al cliente cuya tarea ya está hecha', () => {
    const clientes = [cliente({ id: 1 })]
    const tareas = [tarea({ clienteId: 1, obligacion: 'LRE', hechoEn: '2026-12-05' })]
    expect(candidatos(clientes, tareas, 'LRE')[0].marcadoAMano).toBe(true)
  })

  it('ordena por nombre', () => {
    const clientes = [
      cliente({ id: 1, nombre: 'Zeta' }),
      cliente({ id: 2, nombre: 'Alfa' }),
      cliente({ id: 3, nombre: 'Medio' })
    ]
    const tareas = clientes.map((c) => tarea({ id: c.id, clienteId: c.id, obligacion: 'LRE' }))
    expect(candidatos(clientes, tareas, 'LRE').map((c) => c.nombre)).toEqual([
      'Alfa',
      'Medio',
      'Zeta'
    ])
  })
})

describe('sePuedeReintentar', () => {
  it('es verdadero solo para detenido, probado y en_espera', () => {
    const todos: EstadoEnvio[] = [
      'en_espera',
      'en_curso',
      'enviado',
      'ya_estaba',
      'detenido',
      'revisar',
      'probado'
    ]
    expect(todos.filter(sePuedeReintentar)).toEqual(['en_espera', 'detenido', 'probado'])
  })
})
