import { describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, unlinkSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { abrirBase } from './conexion'
import { Repositorio } from './repositorio'
import { clienteVacio } from '../../shared/tipos'

describe('guardarSiCambio', () => {
  it('solo escribe el archivo cuando hubo cambios', async () => {
    const ruta = join(mkdtempSync(join(tmpdir(), 'oc-guardado-')), 'datos.sqlite')
    const base = await abrirBase(ruta)
    const repo = new Repositorio(base)
    unlinkSync(ruta)

    repo.listarClientes()
    base.guardarSiCambio()
    expect(existsSync(ruta)).toBe(false)

    repo.guardarCliente({ ...clienteVacio(), nombre: 'A' })
    base.guardarSiCambio()
    expect(existsSync(ruta)).toBe(true)

    unlinkSync(ruta)
    base.guardarSiCambio()
    expect(existsSync(ruta)).toBe(false)
  })
  it('crear las tareas del mes cuenta como cambio solo la primera vez', async () => {
    const ruta = join(mkdtempSync(join(tmpdir(), 'oc-guardado-')), 'datos.sqlite')
    const base = await abrirBase(ruta)
    const repo = new Repositorio(base)
    repo.guardarCliente({ ...clienteVacio(), nombre: 'A' })
    repo.asegurarTareas('2026-11')
    base.guardarSiCambio()
    unlinkSync(ruta)
    repo.asegurarTareas('2026-11')
    base.guardarSiCambio()
    expect(existsSync(ruta)).toBe(false)
    expect(repo.tareasDe('2026-11').length).toBeGreaterThan(0)
  })
})

describe('orden de los clientes', () => {
  it('lista con orden natural', async () => {
    const repo = new Repositorio(await abrirBase(null))
    for (const nombre of ['Clínica 107', 'clínica 11', 'Almacén'])
      repo.guardarCliente({ ...clienteVacio(), nombre })
    expect(repo.listarClientes().map((c) => c.nombre)).toEqual([
      'Almacén',
      'clínica 11',
      'Clínica 107'
    ])
  })
})
