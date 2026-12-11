import type { Repositorio } from '../db/repositorio'
import type { ClaveOficina } from '../../shared/api'
import { descifrar } from '../claves'

export const CLAVES_OFICINA: ClaveOficina[] = ['KAME', 'CLAVE_UNICA']

const llave = (nombre: ClaveOficina): string => `claveOficina:${nombre}`

/** Lo guardado de una clave de la oficina (el valor sigue cifrado), o null si no hay. */
export function leerGuardada(
  repo: Repositorio,
  nombre: ClaveOficina
): { usuario: string; valorCifrado: string } | null {
  const texto = repo.ajuste(llave(nombre))
  if (!texto) return null
  try {
    const { usuario, valorCifrado } = JSON.parse(texto) as {
      usuario?: unknown
      valorCifrado?: unknown
    }
    if (typeof usuario !== 'string' || typeof valorCifrado !== 'string' || !valorCifrado)
      return null
    return { usuario, valorCifrado }
  } catch {
    return null
  }
}

export function guardarGuardada(
  repo: Repositorio,
  nombre: ClaveOficina,
  datos: { usuario: string; valorCifrado: string } | null
): void {
  repo.guardarAjuste(llave(nombre), datos ? JSON.stringify(datos) : '')
}

/** Solo para el proceso principal. null si no está puesta o no se puede abrir en este computador. */
export function leerClaveOficina(
  repo: Repositorio,
  nombre: ClaveOficina
): { usuario: string; valor: string } | null {
  const guardada = leerGuardada(repo, nombre)
  if (!guardada) return null
  try {
    return { usuario: guardada.usuario, valor: descifrar(guardada.valorCifrado) }
  } catch {
    return null
  }
}
