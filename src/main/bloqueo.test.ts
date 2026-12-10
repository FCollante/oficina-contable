import { describe, expect, it, beforeEach } from 'vitest'
import { abrirBase } from './db/conexion'
import { Repositorio } from './db/repositorio'
import { crearBloqueo, type Bloqueo } from './bloqueo'

let repo: Repositorio
let b: Bloqueo

beforeEach(async () => {
  repo = new Repositorio(await abrirBase(null))
  b = crearBloqueo(repo)
})

describe('bloqueo con clave', () => {
  it('sin clave definida todo está permitido', () => {
    expect(b.estado()).toEqual({ activo: false, bloqueado: false })
    expect(b.permite('listarClientes')).toBe(true)
  })
  it('pide al menos 4 caracteres', () => {
    expect(() => b.definir('', '123')).toThrow('4')
  })
  it('al definir la clave no guarda el texto y la sesión actual sigue abierta', () => {
    b.definir('', 'secreto1')
    expect(repo.ajuste('bloqueo')).not.toContain('secreto1')
    expect(b.estado()).toEqual({ activo: true, bloqueado: false })
  })
  it('al abrir de nuevo parte bloqueado y solo deja pasar lo mínimo', () => {
    b.definir('', 'secreto1')
    const otro = crearBloqueo(repo)
    expect(otro.estado()).toEqual({ activo: true, bloqueado: true })
    expect(otro.permite('listarClientes')).toBe(false)
    expect(otro.permite('verClave')).toBe(false)
    expect(otro.permite('estadoBloqueo')).toBe(true)
    expect(otro.permite('desbloquear')).toBe(true)
    expect(otro.permite('ventanaCerrar')).toBe(true)
    expect(otro.desbloquear('mala')).toBe(false)
    expect(otro.estado().bloqueado).toBe(true)
    expect(otro.desbloquear('secreto1')).toBe(true)
    expect(otro.permite('listarClientes')).toBe(true)
  })
  it('para cambiarla o quitarla hay que dar la actual', () => {
    b.definir('', 'secreto1')
    expect(() => b.definir('otra', 'nueva123')).toThrow('actual')
    b.definir('secreto1', 'nueva123')
    expect(crearBloqueo(repo).desbloquear('nueva123')).toBe(true)
    b.definir('nueva123', null)
    expect(crearBloqueo(repo).estado()).toEqual({ activo: false, bloqueado: false })
  })
  it('bloquear ahora vuelve a pedir la clave', () => {
    b.definir('', 'secreto1')
    b.bloquear()
    expect(b.permite('listarClientes')).toBe(false)
  })
})
