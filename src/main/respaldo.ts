import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync
} from 'fs'
import { join } from 'path'

export interface Respaldo {
  nombre: string
  ruta: string
  /** "YYYY-MM-DD HH:mm" */
  fecha: string
  /** Copia que se guardó sola justo antes de restaurar otra (para poder deshacer). */
  antesDeRestaurar: boolean
}

const PATRON = /^(respaldo|antes-de-restaurar)-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})\.sqlite$/
const HORAS_ENTRE_RESPALDOS = 20

function sello(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/** Respaldos de la carpeta, del más nuevo al más antiguo. */
export function listarRespaldos(carpeta: string): Respaldo[] {
  if (!existsSync(carpeta)) return []
  return readdirSync(carpeta)
    .map((nombre) => ({ nombre, m: PATRON.exec(nombre) }))
    .filter((x) => x.m)
    .map(({ nombre, m }) => ({
      nombre,
      ruta: join(carpeta, nombre),
      fecha: `${m![2]}-${m![3]}-${m![4]} ${m![5]}:${m![6]}`,
      antesDeRestaurar: m![1] === 'antes-de-restaurar'
    }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
}

export function respaldar(rutaBase: string, carpeta: string, ahora: Date, maxCopias = 30): string {
  mkdirSync(carpeta, { recursive: true })
  const destino = join(carpeta, `respaldo-${sello(ahora)}.sqlite`)
  copyFileSync(rutaBase, destino)
  const automaticos = listarRespaldos(carpeta).filter((r) => !r.antesDeRestaurar)
  for (const viejo of automaticos.slice(maxCopias)) {
    try {
      unlinkSync(viejo.ruta)
    } catch {
      // Si no se puede borrar una copia vieja, el respaldo nuevo igual quedó guardado.
    }
  }
  return destino
}

/** Hace un respaldo si el último tiene más de 20 horas. Devuelve la ruta del respaldo nuevo o null. */
export function respaldarSiCorresponde(
  rutaBase: string,
  carpeta: string,
  ahora: Date,
  maxCopias = 30
): string | null {
  if (!existsSync(rutaBase)) return null
  const ultimo = listarRespaldos(carpeta).find((r) => !r.antesDeRestaurar)
  if (ultimo) {
    const [f, h] = ultimo.fecha.split(' ')
    const [a, m, d] = f.split('-').map(Number)
    const [hh, mm] = h.split(':').map(Number)
    const horas = (ahora.getTime() - new Date(a, m - 1, d, hh, mm).getTime()) / 3_600_000
    // Si el último respaldo tiene fecha futura (reloj mal puesto) no se espera: se respalda igual.
    if (horas >= 0 && horas < HORAS_ENTRE_RESPALDOS) return null
  }
  return respaldar(rutaBase, carpeta, ahora, maxCopias)
}

/** Hace un respaldo solo si los datos cambiaron desde la última copia (se usa al cerrar el programa). */
export function respaldarSiCambio(
  rutaBase: string,
  carpeta: string,
  ahora: Date,
  maxCopias = 30
): string | null {
  if (!existsSync(rutaBase)) return null
  const ultimo = listarRespaldos(carpeta).find((r) => !r.antesDeRestaurar)
  if (ultimo && readFileSync(ultimo.ruta).equals(readFileSync(rutaBase))) return null
  return respaldar(rutaBase, carpeta, ahora, maxCopias)
}

/** Reemplaza la base por un respaldo. Antes deja una copia de la base actual en la carpeta del respaldo. */
export function restaurar(rutaRespaldo: string, rutaBase: string, ahora: Date): void {
  if (!existsSync(rutaRespaldo)) throw new Error(`No existe el respaldo ${rutaRespaldo}`)
  const carpeta = join(rutaRespaldo, '..')
  if (existsSync(rutaBase))
    copyFileSync(rutaBase, join(carpeta, `antes-de-restaurar-${sello(ahora)}.sqlite`))
  const temporal = `${rutaBase}.restaurando`
  copyFileSync(rutaRespaldo, temporal)
  renameSync(temporal, rutaBase)
}

/**
 * Restaura y recién entonces deja de guardar la base en memoria (para que no pise el archivo restaurado).
 * Si la copia falla, la base sigue guardando normalmente.
 */
export function restaurarSeguro(
  base: { ruta: string | null; guardar(): void; bloquear(): void },
  rutaRespaldo: string,
  ahora: Date
): void {
  if (!base.ruta) throw new Error('La base no tiene archivo')
  base.guardar()
  restaurar(rutaRespaldo, base.ruta, ahora)
  base.bloquear()
}
