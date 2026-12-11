import { describe, expect, it } from 'vitest'
import { leerTextoLre, revisarLre } from './lre'

const ENC = 'Rut trabajador(1101);Fecha inicio contrato(1102);Sueldo(2101);Total haberes(5210)'
const bien = `${ENC}\n11111111-1;01/03/2020;850000;850000\n22222222-2;15/07/2022;600000;600000\n`

describe('revisarLre', () => {
  it('acepta un archivo bien formado', () => {
    expect(revisarLre(bien)).toEqual({ ok: true, trabajadores: 2, errores: [] })
  })
  it('ignora \\r\\n y líneas en blanco al final', () => {
    expect(revisarLre(bien.replace(/\n/g, '\r\n') + '\r\n\r\n').trabajadores).toBe(2)
  })
  it('rechaza separado por comas', () => {
    expect(revisarLre(bien.replace(/;/g, ',')).errores[0]).toMatch(/punto y coma/)
  })
  it('rechaza sin fila de encabezados', () => {
    expect(revisarLre('11111111-1;01/03/2020;850000;850000\n').ok).toBe(false)
  })
  it('rechaza un RUT con dígito verificador malo, diciendo la fila', () => {
    const r = revisarLre(`${ENC}\n11111111-2;01/03/2020;850000;850000\n`)
    expect(r.ok).toBe(false)
    expect(r.errores[0]).toMatch(/fila 2/i)
  })
  it('rechaza un RUT con puntos o sin guion', () => {
    expect(revisarLre(`${ENC}\n11.111.111-1;01/03/2020;1;1\n`).ok).toBe(false)
    expect(revisarLre(`${ENC}\n111111111;01/03/2020;1;1\n`).ok).toBe(false)
  })
  it('rechaza montos con decimales, negativos o con puntos', () => {
    for (const m of ['850000,5', '-1', '850.000'])
      expect(revisarLre(`${ENC}\n11111111-1;01/03/2020;${m};1\n`).ok).toBe(false)
  })
  it('acepta montos vacíos', () => {
    expect(revisarLre(`${ENC}\n11111111-1;01/03/2020;;1\n`).ok).toBe(true)
  })
  it('rechaza filas con distinta cantidad de datos', () => {
    expect(revisarLre(`${ENC}\n11111111-1;01/03/2020;1\n`).ok).toBe(false)
  })
  it('rechaza un archivo sin trabajadores', () => {
    expect(revisarLre(`${ENC}\n`).ok).toBe(false)
  })
  it('rechaza un archivo sin la columna del RUT (1101)', () => {
    expect(revisarLre('Sueldo(2101);Total(5210)\n1;1\n').ok).toBe(false)
  })
  it('rechaza datos de más de 40 caracteres', () => {
    expect(revisarLre(`${ENC}\n11111111-1;${'x'.repeat(41)};1;1\n`).ok).toBe(false)
  })
  it('corta en 20 errores y dice cuántos más hay', () => {
    const filas = Array.from({ length: 30 }, () => '1-1;x;1;1').join('\n')
    const r = revisarLre(`${ENC}\n${filas}\n`)
    expect(r.errores).toHaveLength(21)
    expect(r.errores[20]).toMatch(/10 más/)
  })
})

describe('leerTextoLre', () => {
  it('lee Latin-1 y UTF-8 con BOM igual', () => {
    const texto = 'Rut trabajador(1101);Años(1110)\n11111111-1;3\n'
    const latin = Uint8Array.from(Buffer.from(texto, 'latin1'))
    const utfBom = Uint8Array.from([0xef, 0xbb, 0xbf, ...Buffer.from(texto, 'utf8')])
    expect(leerTextoLre(latin)).toBe(texto)
    expect(leerTextoLre(utfBom)).toBe(texto)
  })
})
