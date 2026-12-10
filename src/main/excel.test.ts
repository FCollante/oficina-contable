import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { generarPlantilla, leerCartera, leerExcel, escribirCartera } from './excel'
import { clienteVacio } from '../shared/tipos'

const carpeta = mkdtempSync(join(tmpdir(), 'oc-excel-'))

describe('leerExcel', () => {
  it('lee encabezados y filas, con celdas de enlace, fórmula y número', async () => {
    const libro = new ExcelJS.Workbook()
    const hoja = libro.addWorksheet('Clientes')
    hoja.addRow(['Nombre', 'RUT', 'Correo', 'Honorario'])
    hoja.addRow([
      'Bodega Sur',
      '76.086.428-5',
      { text: 'a@b.cl', hyperlink: 'mailto:a@b.cl' },
      { formula: '40000*2', result: 80000 }
    ])
    hoja.addRow([])
    hoja.addRow(['Otro', 111111111, null, 5])
    const ruta = join(carpeta, 'clientes.xlsx')
    await libro.xlsx.writeFile(ruta)

    const r = await leerExcel(ruta)
    expect(r.encabezados).toEqual(['Nombre', 'RUT', 'Correo', 'Honorario'])
    expect(r.filas[0]).toEqual(['Bodega Sur', '76.086.428-5', 'a@b.cl', 80000])
    expect(r.filas[1].every((v) => v === '' || v === null)).toBe(true)
    expect(r.filas[2][0]).toBe('Otro')
  })
})

describe('plantilla', () => {
  it('genera un Excel con los encabezados reconocibles', async () => {
    const ruta = join(carpeta, 'plantilla.xlsx')
    await generarPlantilla(ruta)
    const r = await leerExcel(ruta)
    expect(r.encabezados[0]).toBe('Nombre o razón social')
    expect(r.encabezados).toContain('RUT')
  })
})

describe('cartera', () => {
  it('escribe y lee clientes sin ids', async () => {
    const ruta = join(carpeta, 'cartera.json')
    await escribirCartera(ruta, [{ ...clienteVacio(), id: 3, nombre: 'A' }])
    const leidos = await leerCartera(ruta)
    expect(leidos).toHaveLength(1)
    expect(leidos[0].nombre).toBe('A')
    expect(leidos[0].id).toBeUndefined()
  })
  it('rechaza un archivo que no es una cartera', async () => {
    const ruta = join(carpeta, 'malo.json')
    const { writeFileSync } = await import('fs')
    writeFileSync(ruta, '{"hola":1}')
    await expect(leerCartera(ruta)).rejects.toThrow('no es una cartera')
  })
})

describe('CSV', () => {
  it('lee CSV con punto y coma y tildes en ANSI (como lo guarda Excel en Chile)', async () => {
    const ruta = join(carpeta, 'clientes.csv')
    const { writeFileSync } = await import('fs')
    const contenido = ['Nombre;RUT;Giro', '"Peña; Hijos";76.086.428-5;Panadería', ''].join(
      String.fromCharCode(13, 10)
    )
    writeFileSync(ruta, Buffer.from(contenido, 'latin1'))
    const r = await leerExcel(ruta)
    expect(r.encabezados).toEqual(['Nombre', 'RUT', 'Giro'])
    expect(r.filas).toEqual([['Peña; Hijos', '76.086.428-5', 'Panadería']])
  })
  it('lee CSV con coma en UTF-8 con BOM', async () => {
    const ruta = join(carpeta, 'clientes2.csv')
    const { writeFileSync } = await import('fs')
    const contenido =
      String.fromCharCode(0xfeff) +
      ['Nombre,RUT', 'Ñandú SpA,76.086.428-5', ''].join(String.fromCharCode(10))
    writeFileSync(ruta, contenido, 'utf-8')
    const r = await leerExcel(ruta)
    expect(r.encabezados).toEqual(['Nombre', 'RUT'])
    expect(r.filas).toEqual([['Ñandú SpA', '76.086.428-5']])
  })
})

describe('escribirEstadoMes', () => {
  it('escribe una fila por cliente con su estado y pasos', async () => {
    const { escribirEstadoMes } = await import('./excel')
    const ruta = join(carpeta, 'estado.xlsx')
    await escribirEstadoMes(ruta, 'noviembre 2026', [
      {
        cliente: 'Bodega Sur',
        rut: '76.086.428-5',
        estado: 'Atrasado',
        hechos: 1,
        total: 4,
        proximo: 'F29: 21-12-2026',
        pendientes: 'F29 declarado; F29 pagado'
      }
    ])
    const r = await leerExcel(ruta)
    expect(r.encabezados).toEqual([
      'Cliente',
      'RUT',
      'Estado',
      'Pasos hechos',
      'Próximo vencimiento',
      'Pasos pendientes'
    ])
    expect(r.filas[0]).toEqual([
      'Bodega Sur',
      '76.086.428-5',
      'Atrasado',
      '1 de 4',
      'F29: 21-12-2026',
      'F29 declarado; F29 pagado'
    ])
  })
})

describe('escribirCobranza', () => {
  it('guarda una fila por cliente con totales al final', async () => {
    const { escribirCobranza } = await import('./excel')
    const { mkdtempSync } = await import('fs')
    const { tmpdir } = await import('os')
    const { join } = await import('path')
    const ExcelJS = (await import('exceljs')).default
    const ruta = join(mkdtempSync(join(tmpdir(), 'cob-')), 'c.xlsx')
    await escribirCobranza(ruta, 'diciembre 2026', [
      { nombre: 'A', rut: '1-9', monto: 60000, pagadoEn: '2026-12-09', deudaAnterior: 0 },
      { nombre: 'B', rut: '', monto: 40000, pagadoEn: null, deudaAnterior: 80000 }
    ])
    const libro = new ExcelJS.Workbook()
    await libro.xlsx.readFile(ruta)
    const hoja = libro.worksheets[0]
    expect(hoja.getRow(2).getCell(1).value).toBe('A')
    expect(hoja.getRow(2).getCell(4).value).toBe('Pagado el 09-12-2026')
    expect(hoja.getRow(3).getCell(4).value).toBe('Sin pagar')
    expect(hoja.getRow(3).getCell(6).value).toBe(120000)
    expect(hoja.getRow(5).getCell(1).value).toBe('Total')
    expect(hoja.getRow(5).getCell(3).value).toBe(100000)
    expect(hoja.getRow(5).getCell(6).value).toBe(120000)
  })
})
