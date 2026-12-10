import { describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { crearSesion, type Sesion } from './sesion'
import { esCifrado } from './cifrado'
import { respaldar } from './respaldo'
import { clienteVacio } from '../shared/tipos'

function lugar(): { ruta: string; respaldos: string } {
  const dir = mkdtempSync(join(tmpdir(), 'oc-ses-'))
  const respaldos = join(dir, 'respaldos')
  mkdirSync(respaldos)
  return { ruta: join(dir, 'datos.sqlite'), respaldos }
}

async function abrir(l: { ruta: string; respaldos: string }): Promise<Sesion> {
  const s = crearSesion({ ruta: l.ruta, carpetas: () => [l.respaldos] })
  await s.iniciar()
  return s
}

describe('sesión sin clave', () => {
  it('abre directo y todo está permitido', async () => {
    const s = await abrir(lugar())
    expect(s.estado()).toEqual({ activo: false, bloqueado: false })
    expect(s.abierta()).not.toBeNull()
    expect(s.permite('listarClientes')).toBe(true)
  })
})

describe('sesión con clave', () => {
  it('poner clave cifra los datos y los respaldos que ya existían', async () => {
    const l = lugar()
    const s = await abrir(l)
    s.abierta()!.repo.guardarCliente({ ...clienteVacio(), nombre: 'Bodega Secreta' })
    s.abierta()!.base.guardar()
    const copia = respaldar(l.ruta, l.respaldos, new Date(2026, 11, 8, 9, 0))
    expect(readFileSync(copia).includes(Buffer.from('Bodega Secreta'))).toBe(true)

    const codigo = await s.definirClave('', 'clave larga 1')
    expect(codigo).toMatch(/^[A-Z2-9-]{29}$/)
    expect(esCifrado(readFileSync(l.ruta))).toBe(true)
    expect(esCifrado(readFileSync(copia))).toBe(true)
    expect(readFileSync(copia).includes(Buffer.from('Bodega Secreta'))).toBe(false)
    expect(s.estado()).toEqual({ activo: true, bloqueado: false })
  })

  it('exige al menos 8 caracteres', async () => {
    const s = await abrir(lugar())
    await expect(s.definirClave('', 'corta')).rejects.toThrow('8')
  })

  it('al abrir de nuevo no hay datos disponibles hasta dar la clave', async () => {
    const l = lugar()
    const s = await abrir(l)
    s.abierta()!.repo.guardarCliente({ ...clienteVacio(), nombre: 'Bodega Secreta' })
    await s.definirClave('', 'clave larga 1')

    const otra = await abrir(l)
    expect(otra.estado()).toEqual({ activo: true, bloqueado: true })
    expect(otra.abierta()).toBeNull()
    expect(otra.permite('listarClientes')).toBe(false)
    expect(otra.permite('desbloquear')).toBe(true)
    expect((await otra.desbloquear('mala clave 9')).ok).toBe(false)
    expect(otra.abierta()).toBeNull()
    expect(await otra.desbloquear('clave larga 1')).toEqual({
      ok: true,
      conCodigo: false,
      codigoNuevo: null
    })
    expect(otra.abierta()!.repo.listarClientes()[0].nombre).toBe('Bodega Secreta')
    expect(otra.permite('listarClientes')).toBe(true)
  })

  it('con el código de recuperación se entra y se puede poner clave nueva sin saber la anterior', async () => {
    const l = lugar()
    const s = await abrir(l)
    const codigo = (await s.definirClave('', 'clave larga 1'))!
    const otra = await abrir(l)
    expect((await otra.desbloquear(codigo)).conCodigo).toBe(true)
    const codigoNuevo = await otra.definirClave('', 'clave nueva 22')
    expect(codigoNuevo).not.toBeNull()
    expect(codigoNuevo).not.toBe(codigo)

    const tercera = await abrir(l)
    expect((await tercera.desbloquear('clave larga 1')).ok).toBe(false)
    expect((await tercera.desbloquear(codigo)).ok).toBe(false)
    expect((await tercera.desbloquear('clave nueva 22')).ok).toBe(true)
  })

  it('para cambiarla o quitarla hay que dar la actual', async () => {
    const l = lugar()
    const s = await abrir(l)
    await s.definirClave('', 'clave larga 1')
    await expect(s.definirClave('otra cosa 1', 'clave nueva 22')).rejects.toThrow('actual')
    await expect(s.definirClave('otra cosa 1', null)).rejects.toThrow('actual')
    expect(await s.definirClave('clave larga 1', 'clave nueva 22')).toBeNull()
    expect((await (await abrir(l)).desbloquear('clave nueva 22')).ok).toBe(true)
  })

  it('al cambiar la clave, los respaldos viejos quedan abriendo con la clave nueva', async () => {
    const l = lugar()
    const s = await abrir(l)
    s.abierta()!.repo.guardarCliente({ ...clienteVacio(), nombre: 'Rescatado' })
    await s.definirClave('', 'clave larga 1')
    respaldar(l.ruta, l.respaldos, new Date(2026, 11, 8, 9, 0))
    await s.definirClave('clave larga 1', 'clave nueva 22')
    writeFileSync(l.ruta, Buffer.alloc(4096, 7))

    const otra = await abrir(l)
    expect(otra.estado().bloqueado).toBe(true)
    expect((await otra.desbloquear('clave nueva 22')).ok).toBe(true)
    expect(otra.abierta()!.repo.listarClientes()[0].nombre).toBe('Rescatado')
    expect(otra.abierta()!.base.recuperacion).toEqual({ desde: '2026-12-08 09:00' })
  })

  it('quitar la clave deja los datos y los respaldos sin cifrar', async () => {
    const l = lugar()
    const s = await abrir(l)
    await s.definirClave('', 'clave larga 1')
    const copia = respaldar(l.ruta, l.respaldos, new Date(2026, 11, 8, 9, 0))
    await s.definirClave('clave larga 1', null)
    expect(esCifrado(readFileSync(l.ruta))).toBe(false)
    expect(esCifrado(readFileSync(copia))).toBe(false)
    expect((await abrir(l)).estado()).toEqual({ activo: false, bloqueado: false })
  })

  it('bloquear en medio del trabajo vuelve a pedir la clave sin cerrar los datos', async () => {
    const s = await abrir(lugar())
    await s.definirClave('', 'clave larga 1')
    s.bloquear()
    expect(s.permite('verClave')).toBe(false)
    expect((await s.desbloquear('mala clave 9')).ok).toBe(false)
    expect((await s.desbloquear('clave larga 1')).ok).toBe(true)
    expect(s.permite('verClave')).toBe(true)
  })

  it('una clave de la versión anterior (solo candado) se convierte en cifrado al entrar', async () => {
    const l = lugar()
    const s = await abrir(l)
    const { crearBloqueo } = await import('./bloqueo')
    crearBloqueo(s.abierta()!.repo).definir('', 'vieja')
    s.abierta()!.base.guardar()

    const otra = await abrir(l)
    expect(otra.estado()).toEqual({ activo: true, bloqueado: true })
    expect(otra.permite('listarClientes')).toBe(false)
    expect((await otra.desbloquear('mala')).ok).toBe(false)
    const r = await otra.desbloquear('vieja')
    expect(r.ok).toBe(true)
    expect(r.codigoNuevo).toMatch(/^[A-Z2-9-]{29}$/)
    expect(esCifrado(readFileSync(l.ruta))).toBe(true)
    expect((await (await abrir(l)).desbloquear('vieja')).ok).toBe(true)
  })
})
