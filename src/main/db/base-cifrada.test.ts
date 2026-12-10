import { describe, expect, it } from 'vitest'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { abrirBase, NecesitaClave } from './conexion'
import { Repositorio } from './repositorio'
import { abrirLlave, crearLlave, esCifrado } from '../cifrado'
import { clienteVacio } from '../../shared/tipos'

function carpeta(): string {
  return mkdtempSync(join(tmpdir(), 'oc-cif-'))
}

describe('base cifrada', () => {
  it('con llave, el archivo queda cifrado y sin la llave no se abre', async () => {
    const ruta = join(carpeta(), 'datos.sqlite')
    const { llave } = crearLlave('clave larga 1')
    const base = await abrirBase(ruta, [], llave)
    new Repositorio(base).guardarCliente({ ...clienteVacio(), nombre: 'Bodega Secreta' })
    base.guardar()
    const bytes = readFileSync(ruta)
    expect(esCifrado(bytes)).toBe(true)
    expect(bytes.includes(Buffer.from('Bodega Secreta'))).toBe(false)

    const error = await abrirBase(ruta).catch((e) => e)
    expect(error).toBeInstanceOf(NecesitaClave)
    const abierta = abrirLlave((error as NecesitaClave).cabecera, 'clave larga 1')
    const otra = await abrirBase(ruta, [], abierta!.llave)
    expect(new Repositorio(otra).listarClientes()[0].nombre).toBe('Bodega Secreta')
    expect(otra.recuperacion).toBeNull()
  })

  it('ponerLlave cifra una base que estaba sin cifrar, y quitarla la deja legible', async () => {
    const ruta = join(carpeta(), 'datos.sqlite')
    const base = await abrirBase(ruta)
    new Repositorio(base).guardarCliente({ ...clienteVacio(), nombre: 'Bodega Secreta' })
    base.guardar()
    expect(readFileSync(ruta).includes(Buffer.from('Bodega Secreta'))).toBe(true)
    base.ponerLlave(crearLlave('clave larga 1').llave)
    expect(esCifrado(readFileSync(ruta))).toBe(true)
    expect(existsSync(`${ruta}.tmp`)).toBe(false)
    base.ponerLlave(null)
    expect(esCifrado(readFileSync(ruta))).toBe(false)
    expect(new Repositorio(await abrirBase(ruta)).listarClientes()).toHaveLength(1)
  })

  it('si el archivo cifrado se daña, pide la clave y recupera el respaldo cifrado', async () => {
    const dir = carpeta()
    const respaldos = join(dir, 'respaldos')
    mkdirSync(respaldos)
    const ruta = join(dir, 'datos.sqlite')
    const { llave } = crearLlave('clave larga 1')
    const base = await abrirBase(ruta, [], llave)
    new Repositorio(base).guardarCliente({ ...clienteVacio(), nombre: 'Rescatado' })
    base.guardar()
    copyFileSync(ruta, join(respaldos, 'respaldo-2026-12-08-0900.sqlite'))
    writeFileSync(ruta, Buffer.alloc(4096, 7))

    const error = await abrirBase(ruta, [respaldos]).catch((e) => e)
    expect(error).toBeInstanceOf(NecesitaClave)
    // Mientras no se dé la clave no se toca nada: el archivo dañado sigue en su lugar.
    expect(existsSync(ruta)).toBe(true)

    const abierta = abrirLlave((error as NecesitaClave).cabecera, 'clave larga 1')
    const recuperada = await abrirBase(ruta, [respaldos], abierta!.llave)
    expect(recuperada.recuperacion).toEqual({ desde: '2026-12-08 09:00' })
    expect(new Repositorio(recuperada).listarClientes()[0].nombre).toBe('Rescatado')
    expect(esCifrado(readFileSync(ruta))).toBe(true)
  })

  it('un respaldo cifrado con otra llave se salta sin perder nada', async () => {
    const dir = carpeta()
    const respaldos = join(dir, 'respaldos')
    mkdirSync(respaldos)
    const ajeno = await abrirBase(
      join(respaldos, 'respaldo-2026-12-09-0900.sqlite'),
      [],
      crearLlave('otra oficina 1').llave
    )
    ajeno.guardar()
    const ruta = join(dir, 'datos.sqlite')
    writeFileSync(ruta, Buffer.alloc(4096, 7))
    const base = await abrirBase(ruta, [respaldos], crearLlave('clave larga 1').llave)
    expect(base.recuperacion).toEqual({ desde: null })
  })
})
