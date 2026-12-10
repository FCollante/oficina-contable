import { readFileSync } from 'fs'
import ExcelJS from 'exceljs'
import { readFile, writeFile } from 'fs/promises'
import { CAMPOS, NOMBRE_CAMPO, NOMBRE_EJEMPLO_PLANTILLA } from '../shared/importar'
import { clienteVacio, type ClienteNuevo } from '../shared/tipos'
import { ErrorUsuaria } from './errores'

export interface ExcelLeido {
  encabezados: string[]
  filas: unknown[][]
}

/** Pasa el valor de una celda de exceljs a texto o número simple. */
function valorCelda(v: ExcelJS.CellValue): string | number | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'number' || typeof v === 'string') return v
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((p) => p.text).join('')
    if ('text' in v) return String(v.text)
    if ('result' in v) return valorCelda(v.result as ExcelJS.CellValue)
    if ('error' in v) return null
  }
  return String(v)
}

/** Lee la primera hoja: la fila 1 son los encabezados. */
export async function leerExcel(ruta: string): Promise<ExcelLeido> {
  if (ruta.toLowerCase().endsWith('.csv')) return leerCsv(readFileSync(ruta))
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.readFile(ruta)
  const hoja = libro.worksheets[0]
  if (!hoja) return { encabezados: [], filas: [] }
  const ancho = hoja.columnCount
  const filaATabla = (n: number): (string | number | null)[] =>
    Array.from({ length: ancho }, (_, i) => valorCelda(hoja.getRow(n).getCell(i + 1).value))
  const encabezados = filaATabla(1).map((v) => (v === null ? '' : String(v).trim()))
  const filas: unknown[][] = []
  for (let n = 2; n <= hoja.rowCount; n++) filas.push(filaATabla(n).map((v) => v ?? ''))
  return { encabezados, filas }
}

export async function generarPlantilla(ruta: string): Promise<void> {
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet('Clientes')
  hoja.addRow(CAMPOS.map((c) => NOMBRE_CAMPO[c]))
  hoja.addRow([
    NOMBRE_EJEMPLO_PLANTILLA,
    '76.086.428-5',
    'Empresa',
    'Pro Pyme General (14 D N°3)',
    'Ferretería',
    'contacto@ejemplo.cl',
    '+56 9 1234 5678',
    'Juan Pérez',
    85000,
    3,
    'Fila de ejemplo: puedes dejarla, no se importa'
  ])
  hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }
  hoja.columns.forEach((col) => (col.width = 26))
  await libro.xlsx.writeFile(ruta)
}

const FIRMA = 'oficina-contable-cartera'

/** Archivo para pasar clientes a otra copia del programa. No incluye claves. */
export async function escribirCartera(ruta: string, clientes: ClienteNuevo[]): Promise<void> {
  const limpios = clientes.map((c) => {
    const resto = { ...c }
    delete resto.id
    return resto
  })
  await writeFile(
    ruta,
    JSON.stringify({ formato: FIRMA, version: 1, clientes: limpios }, null, 2),
    'utf-8'
  )
}

export async function leerCartera(ruta: string): Promise<ClienteNuevo[]> {
  let datos: { formato?: string; clientes?: unknown[] }
  try {
    datos = JSON.parse(await readFile(ruta, 'utf-8'))
  } catch {
    throw new ErrorUsuaria('Ese archivo no es una cartera de clientes de Oficina Contable.')
  }
  if (datos.formato !== FIRMA || !Array.isArray(datos.clientes))
    throw new ErrorUsuaria('Ese archivo no es una cartera de clientes de Oficina Contable.')
  return datos.clientes.map((c) => ({
    ...clienteVacio(),
    ...(c as Partial<ClienteNuevo>),
    id: undefined
  }))
}

/** CSV: detecta UTF-8 o ANSI (windows-1252, como lo guarda Excel en Chile) y el separador (; , o tabulación). */
export function leerCsv(bytes: Buffer): ExcelLeido {
  let texto = new TextDecoder('utf-8').decode(bytes)
  if (texto.includes(String.fromCharCode(0xfffd)))
    texto = new TextDecoder('windows-1252').decode(bytes)
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1)
  const primera = texto.split(/\r?\n/)[0] ?? ''
  const separador = [';', ',', '\t'].reduce((a, b) =>
    primera.split(b).length > primera.split(a).length ? b : a
  )
  const filas: string[][] = []
  let fila: string[] = []
  let campo = ''
  let comillas = false
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') {
        campo += '"'
        i++
      } else if (ch === '"') comillas = false
      else campo += ch
    } else if (ch === '"') comillas = true
    else if (ch === separador) {
      fila.push(campo)
      campo = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++
      fila.push(campo)
      filas.push(fila)
      fila = []
      campo = ''
    } else campo += ch
  }
  if (campo !== '' || fila.length) {
    fila.push(campo)
    filas.push(fila)
  }
  const [cabeza = [], ...resto] = filas
  const ancho = cabeza.length
  return {
    encabezados: cabeza.map((c) => c.trim()),
    filas: resto
      .filter((f) => f.some((c) => c.trim() !== ''))
      .map((f) => Array.from({ length: ancho }, (_, i) => (f[i] ?? '').trim()))
  }
}

export interface FilaEstadoMes {
  cliente: string
  rut: string
  estado: string
  hechos: number
  total: number
  proximo: string
  pendientes: string
}

/** Excel con el estado del mes de cada cliente, para imprimir o compartir. */
export async function escribirEstadoMes(
  ruta: string,
  periodo: string,
  filas: FilaEstadoMes[]
): Promise<void> {
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet(periodo.slice(0, 31))
  hoja.addRow([
    'Cliente',
    'RUT',
    'Estado',
    'Pasos hechos',
    'Próximo vencimiento',
    'Pasos pendientes'
  ])
  for (const f of filas)
    hoja.addRow([f.cliente, f.rut, f.estado, `${f.hechos} de ${f.total}`, f.proximo, f.pendientes])
  hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12403C' } }
  ;[34, 16, 14, 14, 40, 70].forEach((ancho, i) => (hoja.getColumn(i + 1).width = ancho))
  hoja.views = [{ state: 'frozen', ySplit: 1 }]
  await libro.xlsx.writeFile(ruta)
}

export interface FilaCobranza {
  nombre: string
  rut: string
  monto: number
  pagadoEn: string | null
  deudaAnterior: number
}

/** Excel con la cobranza de un mes: quién pagó, quién debe y cuánto. */
export async function escribirCobranza(
  ruta: string,
  periodo: string,
  filas: FilaCobranza[]
): Promise<void> {
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet(`Cobranza ${periodo}`.slice(0, 31))
  hoja.addRow(['Cliente', 'RUT', 'Honorario', 'Estado', 'Deuda anterior', 'Total que debe'])
  const debe = (f: FilaCobranza): number => (f.pagadoEn ? 0 : f.monto) + f.deudaAnterior
  for (const f of filas)
    hoja.addRow([
      f.nombre,
      f.rut,
      f.monto,
      f.pagadoEn ? `Pagado el ${f.pagadoEn.split('-').reverse().join('-')}` : 'Sin pagar',
      f.deudaAnterior,
      debe(f)
    ])
  hoja.addRow([])
  const suma = (valor: (f: FilaCobranza) => number): number =>
    filas.reduce((total, f) => total + valor(f), 0)
  const total = hoja.addRow([
    'Total',
    '',
    suma((f) => f.monto),
    '',
    suma((f) => f.deudaAnterior),
    suma(debe)
  ])
  total.font = { bold: true }
  hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12403C' } }
  ;[36, 16, 16, 24, 18, 18].forEach((ancho, i) => (hoja.getColumn(i + 1).width = ancho))
  for (const columna of [3, 5, 6]) hoja.getColumn(columna).numFmt = '"$"#,##0'
  hoja.views = [{ state: 'frozen', ySplit: 1 }]
  await libro.xlsx.writeFile(ruta)
}
