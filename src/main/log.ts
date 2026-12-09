import { appendFileSync, mkdirSync } from 'fs'
import { dirname } from 'path'

let rutaRegistro: string | null = null

export function iniciarRegistro(ruta: string): void {
  rutaRegistro = ruta
  mkdirSync(dirname(ruta), { recursive: true })
  process.on('uncaughtException', (e) => registrar('error', 'Error no capturado', e))
  process.on('unhandledRejection', (e) => registrar('error', 'Promesa rechazada', e))
}

export function registrar(nivel: 'info' | 'error', mensaje: string, detalle?: unknown): void {
  const extra =
    detalle instanceof Error
      ? ` ${detalle.stack ?? detalle.message}`
      : detalle
        ? ` ${JSON.stringify(detalle)}`
        : ''
  const linea = `${new Date().toISOString()} [${nivel}] ${mensaje}${extra}\n`
  if (nivel === 'error') console.error(linea.trim())
  if (!rutaRegistro) return
  try {
    appendFileSync(rutaRegistro, linea)
  } catch {
    // si no se puede escribir el registro, no hay nada más que hacer
  }
}
