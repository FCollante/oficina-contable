import { validarRut } from './rut'

export interface RevisionLre {
  ok: boolean
  trabajadores: number
  errores: string[]
}

const MAX_ERRORES = 20
const MAX_LARGO_DATO = 40

/** Lee los bytes del archivo: quita BOM, prueba UTF-8 y si no es válido usa Latin-1. */
export function leerTextoLre(bytes: Uint8Array): string {
  const sinBom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
      ? bytes.subarray(3)
      : bytes
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(sinBom)
  } catch {
    return new TextDecoder('latin1').decode(sinBom)
  }
}

function resultado(errores: string[], trabajadores: number): RevisionLre {
  const lista =
    errores.length > MAX_ERRORES
      ? [...errores.slice(0, MAX_ERRORES), `y ${errores.length - MAX_ERRORES} más`]
      : errores
  return { ok: errores.length === 0, trabajadores, errores: lista }
}

export function revisarLre(texto: string): RevisionLre {
  const lineas = texto
    .split('\n')
    .map((linea, i) => ({ numero: i + 1, texto: linea.replace(/\r/g, '') }))
    .filter((linea) => linea.texto.trim() !== '')

  if (lineas.length === 0) {
    return resultado(['El archivo está vacío.'], 0)
  }

  const primera = lineas[0].texto
  if (!primera.includes(';') && primera.includes(',')) {
    return resultado(['El archivo viene separado por comas; la DT pide punto y coma.'], 0)
  }

  const encabezados = primera.split(';')
  const codigos = encabezados.map((e) => /\((\d{4})\)\s*$/.exec(e.trim())?.[1] ?? null)
  if (codigos.every((c) => c === null)) {
    return resultado(['El archivo no tiene la fila de nombres de columna.'], 0)
  }

  const errores: string[] = []
  const columnaRut = codigos.indexOf('1101')
  if (columnaRut === -1) {
    errores.push('Falta la columna del RUT del trabajador, la que termina en (1101).')
  }

  const filas = lineas.slice(1)
  for (const fila of filas) {
    const datos = fila.texto.split(';')
    if (datos.length !== encabezados.length) {
      errores.push(
        `Fila ${fila.numero}: tiene ${datos.length} datos y debería tener ${encabezados.length}, uno por cada columna.`
      )
      continue
    }
    datos.forEach((dato, i) => {
      const nombre = encabezados[i].trim()
      if (dato.length > MAX_LARGO_DATO) {
        errores.push(
          `Fila ${fila.numero}: el dato de "${nombre}" pasa de ${MAX_LARGO_DATO} caracteres.`
        )
        return
      }
      if (i === columnaRut) {
        if (!/^\d{7,8}-[\dkK]$/.test(dato)) {
          errores.push(
            `Fila ${fila.numero}: el RUT "${dato}" debe escribirse sin puntos y con guion, por ejemplo 12345678-5.`
          )
        } else if (!validarRut(dato)) {
          errores.push(
            `Fila ${fila.numero}: el RUT "${dato}" no es válido (el dígito verificador no calza).`
          )
        }
        return
      }
      const codigo = codigos[i]
      if (codigo !== null && Number(codigo) >= 2000 && dato !== '' && !/^\d+$/.test(dato)) {
        errores.push(
          `Fila ${fila.numero}: el monto "${dato}" de "${nombre}" debe ser un número entero, sin puntos, comas ni signo.`
        )
      }
    })
  }

  if (filas.length === 0) {
    errores.push('El archivo no tiene ningún trabajador.')
  }

  return resultado(errores, filas.length)
}
