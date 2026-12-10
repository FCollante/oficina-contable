import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto'

/**
 * Cifrado del archivo de datos y de los respaldos.
 *
 * Los datos se cifran con una llave al azar de 256 bits (AES-256-GCM). Esa llave se guarda en la
 * cabecera del archivo dos veces, "envuelta": una con la clave de la usuaria y otra con el código
 * de recuperación. Sin una de las dos, el archivo no se puede leer. La clave nunca se guarda.
 */

const MARCA = Buffer.from('OFICINA-CONTABLE-CIFRADO-1\n')
/** Costo de derivar la llave desde la clave: hace lento probar claves una por una. */
const COSTO = { N: 1 << 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

interface Envuelta {
  sal: string
  nonce: string
  datos: string
  sello: string
}

export interface Cabecera {
  v: 1
  clave: Envuelta
  recuperacion: Envuelta
}

export interface Llave {
  /** Llave de los datos. Solo vive en memoria mientras el programa está abierto. */
  dek: Buffer
  cabecera: Cabecera
}

function derivar(secreto: string, sal: Buffer): Buffer {
  return scryptSync(secreto.normalize('NFKC'), sal, 32, COSTO)
}

function envolver(dek: Buffer, secreto: string): Envuelta {
  const sal = randomBytes(16)
  const nonce = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', derivar(secreto, sal), nonce)
  const datos = Buffer.concat([c.update(dek), c.final()])
  return {
    sal: sal.toString('hex'),
    nonce: nonce.toString('hex'),
    datos: datos.toString('hex'),
    sello: c.getAuthTag().toString('hex')
  }
}

function desenvolver(e: Envuelta, secreto: string): Buffer | null {
  try {
    const d = createDecipheriv(
      'aes-256-gcm',
      derivar(secreto, Buffer.from(e.sal, 'hex')),
      Buffer.from(e.nonce, 'hex')
    )
    d.setAuthTag(Buffer.from(e.sello, 'hex'))
    return Buffer.concat([d.update(Buffer.from(e.datos, 'hex')), d.final()])
  } catch {
    return null
  }
}

function codigoNuevo(): string {
  const bytes = randomBytes(25)
  const letras = [...bytes].map((b) => LETRAS[b % LETRAS.length])
  return [0, 5, 10, 15, 20].map((i) => letras.slice(i, i + 5).join('')).join('-')
}

/** Deja el código como se guardó: mayúsculas y sin espacios ni guiones. */
function limpiarCodigo(texto: string): string {
  return texto.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Llave nueva para empezar a cifrar. El código de recuperación se muestra una sola vez. */
export function crearLlave(clave: string): { llave: Llave; codigo: string } {
  const dek = randomBytes(32)
  const codigo = codigoNuevo()
  return {
    llave: {
      dek,
      cabecera: {
        v: 1,
        clave: envolver(dek, clave),
        recuperacion: envolver(dek, limpiarCodigo(codigo))
      }
    },
    codigo
  }
}

/** Prueba la clave y, si no calza, el código de recuperación. null si ninguno abre. */
export function abrirLlave(
  cabecera: Cabecera,
  secreto: string
): { llave: Llave; conCodigo: boolean } | null {
  const conClave = desenvolver(cabecera.clave, secreto)
  if (conClave) return { llave: { dek: conClave, cabecera }, conCodigo: false }
  const limpio = limpiarCodigo(secreto)
  if (limpio.length === 25) {
    const conCodigo = desenvolver(cabecera.recuperacion, limpio)
    if (conCodigo) return { llave: { dek: conCodigo, cabecera }, conCodigo: true }
  }
  return null
}

export function cambiarClave(llave: Llave, nueva: string): Llave {
  return { dek: llave.dek, cabecera: { ...llave.cabecera, clave: envolver(llave.dek, nueva) } }
}

export function renovarCodigo(llave: Llave): { llave: Llave; codigo: string } {
  const codigo = codigoNuevo()
  return {
    llave: {
      dek: llave.dek,
      cabecera: { ...llave.cabecera, recuperacion: envolver(llave.dek, limpiarCodigo(codigo)) }
    },
    codigo
  }
}

export function esCifrado(archivo: Uint8Array): boolean {
  return (
    archivo.length >= MARCA.length &&
    Buffer.from(archivo.buffer, archivo.byteOffset, MARCA.length).equals(MARCA)
  )
}

function partes(archivo: Uint8Array): { cabecera: Buffer; resto: Buffer } {
  const b = Buffer.from(archivo.buffer, archivo.byteOffset, archivo.length)
  if (!esCifrado(b) || b.length < MARCA.length + 4) throw new Error('Archivo cifrado incompleto')
  const largo = b.readUInt32BE(MARCA.length)
  const inicio = MARCA.length + 4
  if (largo > 4096 || b.length < inicio + largo + 28) throw new Error('Archivo cifrado incompleto')
  return { cabecera: b.subarray(inicio, inicio + largo), resto: b.subarray(inicio + largo) }
}

export function leerCabecera(archivo: Uint8Array): Cabecera {
  const c = JSON.parse(partes(archivo).cabecera.toString('utf-8')) as Cabecera
  if (c.v !== 1 || !c.clave?.datos || !c.recuperacion?.datos)
    throw new Error('Cabecera de cifrado no reconocida')
  return c
}

/** Formato: marca, largo de la cabecera, cabecera, número de un solo uso, sello, datos cifrados. */
export function cifrar(llave: Llave, datos: Uint8Array): Buffer {
  const cabecera = Buffer.from(JSON.stringify(llave.cabecera), 'utf-8')
  const largo = Buffer.alloc(4)
  largo.writeUInt32BE(cabecera.length)
  const nonce = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', llave.dek, nonce)
  const cifrado = Buffer.concat([c.update(datos), c.final()])
  return Buffer.concat([MARCA, largo, cabecera, nonce, c.getAuthTag(), cifrado])
}

/** Lanza un error si la llave no corresponde o si el archivo fue alterado. */
export function descifrar(llave: Llave, archivo: Uint8Array): Buffer {
  const { resto } = partes(archivo)
  const d = createDecipheriv('aes-256-gcm', llave.dek, resto.subarray(0, 12))
  d.setAuthTag(resto.subarray(12, 28))
  return Buffer.concat([d.update(resto.subarray(28)), d.final()])
}
