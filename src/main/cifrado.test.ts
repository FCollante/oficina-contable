import { describe, expect, it } from 'vitest'
import {
  abrirLlave,
  cambiarClave,
  cifrar,
  crearLlave,
  descifrar,
  esCifrado,
  leerCabecera,
  renovarCodigo
} from './cifrado'

const datos = Buffer.from('SQLite format 3\u0000 Bodega Sur Ltda. 76.086.428-5')

describe('cifrado de los datos', () => {
  it('lo cifrado no deja ver nada del contenido y se reconoce como cifrado', () => {
    const { llave } = crearLlave('clave larga 1')
    const sobre = cifrar(llave, datos)
    expect(esCifrado(sobre)).toBe(true)
    expect(esCifrado(datos)).toBe(false)
    expect(sobre.includes(Buffer.from('Bodega'))).toBe(false)
    expect(sobre.includes(Buffer.from('SQLite format'))).toBe(false)
  })
  it('se abre con la clave correcta y no con otra', () => {
    const { llave } = crearLlave('clave larga 1')
    const sobre = cifrar(llave, datos)
    const cabecera = leerCabecera(sobre)
    expect(abrirLlave(cabecera, 'otra clave 99')).toBeNull()
    const abierta = abrirLlave(cabecera, 'clave larga 1')
    expect(abierta?.conCodigo).toBe(false)
    expect(descifrar(abierta!.llave, sobre).equals(datos)).toBe(true)
  })
  it('se abre con el código de recuperación, con o sin guiones y en minúsculas', () => {
    const { llave, codigo } = crearLlave('clave larga 1')
    expect(codigo).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/)
    const cabecera = leerCabecera(cifrar(llave, datos))
    expect(abrirLlave(cabecera, codigo)?.conCodigo).toBe(true)
    expect(abrirLlave(cabecera, codigo.replace(/-/g, ' ').toLowerCase())?.conCodigo).toBe(true)
  })
  it('cada vez que se guarda sale distinto (no repite el número de un solo uso)', () => {
    const { llave } = crearLlave('clave larga 1')
    expect(cifrar(llave, datos).equals(cifrar(llave, datos))).toBe(false)
  })
  it('detecta si alguien cambió un byte del archivo', () => {
    const { llave } = crearLlave('clave larga 1')
    const sobre = cifrar(llave, datos)
    sobre[sobre.length - 3] ^= 1
    expect(() => descifrar(llave, sobre)).toThrow()
  })
  it('cambiar la clave no cambia la llave de los datos: los respaldos viejos siguen abriendo', () => {
    const { llave, codigo } = crearLlave('clave larga 1')
    const respaldoViejo = cifrar(llave, datos)
    const nueva = cambiarClave(llave, 'clave nueva 22')
    const sobre = cifrar(nueva, datos)
    expect(abrirLlave(leerCabecera(sobre), 'clave larga 1')).toBeNull()
    expect(abrirLlave(leerCabecera(sobre), 'clave nueva 22')).not.toBeNull()
    expect(abrirLlave(leerCabecera(sobre), codigo)).not.toBeNull()
    expect(descifrar(nueva, respaldoViejo).equals(datos)).toBe(true)
  })
  it('renovar el código deja sin efecto el anterior', () => {
    const { llave, codigo } = crearLlave('clave larga 1')
    const r = renovarCodigo(llave)
    const cabecera = leerCabecera(cifrar(r.llave, datos))
    expect(abrirLlave(cabecera, codigo)).toBeNull()
    expect(abrirLlave(cabecera, r.codigo)).not.toBeNull()
  })
  it('un archivo con la marca pero cortado no revienta sin control', () => {
    const { llave } = crearLlave('clave larga 1')
    const sobre = cifrar(llave, datos).subarray(0, 40)
    expect(esCifrado(sobre)).toBe(true)
    expect(() => leerCabecera(sobre)).toThrow()
  })
})
