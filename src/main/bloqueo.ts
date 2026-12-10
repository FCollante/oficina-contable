import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import type { Api } from '../shared/api'
import type { Repositorio } from './db/repositorio'
import { ErrorUsuaria } from './errores'

/** Lo único que se puede pedir mientras el programa está bloqueado. */
const SIEMPRE: (keyof Api)[] = [
  'estadoBloqueo',
  'desbloquear',
  'ventanaMinimizar',
  'ventanaAgrandar',
  'ventanaCerrar'
]

export interface Bloqueo {
  estado(): { activo: boolean; bloqueado: boolean }
  desbloquear(clave: string): boolean
  /** nueva = null quita la clave. Si ya hay una, `actual` tiene que coincidir. */
  definir(actual: string, nueva: string | null): void
  bloquear(): void
  permite(metodo: keyof Api): boolean
}

function resumir(clave: string, sal: Buffer): Buffer {
  return scryptSync(clave, sal, 32)
}

/**
 * Clave para abrir el programa. Se guarda solo un resumen (scrypt con sal), nunca el texto.
 * Es un candado de pantalla: evita que otra persona que use el computador mire los datos.
 */
export function crearBloqueo(repo: Repositorio): Bloqueo {
  const guardado = (): string => repo.ajuste('bloqueo') ?? ''
  let bloqueado = guardado() !== ''

  const coincide = (clave: string): boolean => {
    const [sal, resumen] = guardado().split(':')
    if (!sal || !resumen) return false
    const esperado = Buffer.from(resumen, 'hex')
    const dado = resumir(clave, Buffer.from(sal, 'hex'))
    return esperado.length === dado.length && timingSafeEqual(esperado, dado)
  }

  return {
    estado: () => ({ activo: guardado() !== '', bloqueado }),
    desbloquear: (clave) => {
      if (guardado() === '') return true
      if (!coincide(clave)) return false
      bloqueado = false
      return true
    },
    definir: (actual, nueva) => {
      if (guardado() !== '' && !coincide(actual))
        throw new ErrorUsuaria('La clave actual no es correcta.')
      if (nueva === null) {
        repo.guardarAjuste('bloqueo', '')
        bloqueado = false
        return
      }
      if (nueva.length < 4)
        throw new ErrorUsuaria('La clave tiene que tener al menos 4 caracteres.')
      const sal = randomBytes(16)
      repo.guardarAjuste('bloqueo', `${sal.toString('hex')}:${resumir(nueva, sal).toString('hex')}`)
      bloqueado = false
    },
    bloquear: () => {
      if (guardado() !== '') bloqueado = true
    },
    permite: (metodo) => !bloqueado || SIEMPRE.includes(metodo)
  }
}
