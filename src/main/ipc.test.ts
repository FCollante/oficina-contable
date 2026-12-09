import { describe, expect, it, beforeEach } from 'vitest'
import { abrirBase } from './db/conexion'
import { Repositorio } from './db/repositorio'
import { crearApi } from './ipc'
import { clienteVacio } from '../shared/tipos'
import type { Api } from '../shared/api'

let api: Api

beforeEach(async () => {
  api = crearApi(new Repositorio(await abrirBase(null)))
})

describe('guardarCliente', () => {
  it('rechaza cliente sin nombre', async () => {
    await expect(api.guardarCliente({ ...clienteVacio(), nombre: '  ' })).rejects.toThrow(
      'Falta el nombre'
    )
  })
  it('rechaza RUT inválido', async () => {
    await expect(
      api.guardarCliente({ ...clienteVacio(), nombre: 'A', rut: '12.345.678-9' })
    ).rejects.toThrow('RUT no es válido')
  })
  it('rechaza RUT repetido en otro cliente', async () => {
    await api.guardarCliente({ ...clienteVacio(), nombre: 'A', rut: '76.086.428-5' })
    await expect(
      api.guardarCliente({ ...clienteVacio(), nombre: 'B', rut: '76086428-5' })
    ).rejects.toThrow('Ya existe un cliente con ese RUT: A')
  })
  it('permite cliente sin RUT', async () => {
    expect(await api.guardarCliente({ ...clienteVacio(), nombre: 'Sin RUT' })).toBeGreaterThan(0)
  })
})

describe('panelHoy', () => {
  it('crea las tareas del mes y muestra al cliente', async () => {
    await api.guardarCliente({ ...clienteVacio(), nombre: 'Bodega Sur' })
    const panel = await api.panelHoy()
    expect(panel.filas).toHaveLength(1)
    expect(panel.filas[0].total).toBe(4)
  })
})
