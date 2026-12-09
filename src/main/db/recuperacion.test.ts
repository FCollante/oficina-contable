import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync, readdirSync, mkdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { abrirBase } from './conexion'
import { Repositorio } from './repositorio'
import { clienteVacio } from '../../shared/tipos'

describe('abrirBase con archivo dañado', () => {
  it('recupera desde el respaldo más nuevo que esté sano y aparta el archivo dañado', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'oc-rec-'))
    const respaldos = join(dir, 'respaldos')
    mkdirSync(respaldos)
    // respaldo sano con un cliente
    const sana = await abrirBase(join(respaldos, 'respaldo-2026-12-08-0900.sqlite'))
    new Repositorio(sana).guardarCliente({ ...clienteVacio(), nombre: 'Rescatado' })
    sana.guardar()
    // respaldo más nuevo pero dañado
    writeFileSync(join(respaldos, 'respaldo-2026-12-09-0900.sqlite'), Buffer.alloc(4096))
    const ruta = join(dir, 'datos.sqlite')
    writeFileSync(ruta, 'basura que no es sqlite')

    const base = await abrirBase(ruta, [respaldos])
    expect(base.recuperacion).toEqual({ desde: '2026-12-08 09:00' })
    expect(new Repositorio(base).listarClientes().map((c) => c.nombre)).toEqual(['Rescatado'])
    expect(readdirSync(dir).some((n) => n.startsWith('datos-dañado-'))).toBe(true)
  })

  it('sin respaldos parte con datos vacíos y lo informa', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'oc-rec-'))
    const ruta = join(dir, 'datos.sqlite')
    writeFileSync(ruta, Buffer.alloc(2048))
    const base = await abrirBase(ruta, [join(dir, 'no-existe')])
    expect(base.recuperacion).toEqual({ desde: null })
    expect(new Repositorio(base).reglas()).toHaveLength(7)
  })

  it('una base sana no informa recuperación', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'oc-rec-'))
    const base = await abrirBase(join(dir, 'datos.sqlite'), [])
    expect(base.recuperacion).toBeNull()
  })
})
