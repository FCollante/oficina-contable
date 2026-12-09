import { safeStorage } from 'electron'

const SIN_CIFRADO =
  'Este computador no permite guardar claves de forma segura. Las claves no se guardaron. Avísale a quien te instaló el programa.'

/** Cifra con la protección del usuario de Windows. Devuelve texto base64. */
export function cifrar(texto: string): string {
  if (!safeStorage.isEncryptionAvailable()) throw new Error(SIN_CIFRADO)
  return safeStorage.encryptString(texto).toString('base64')
}

export function descifrar(base64: string): string {
  if (!safeStorage.isEncryptionAvailable()) throw new Error(SIN_CIFRADO)
  return safeStorage.decryptString(Buffer.from(base64, 'base64'))
}
