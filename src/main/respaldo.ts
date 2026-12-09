import { copyFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'fs'
import { join } from 'path'

export interface Respaldo {
  nombre: string
  ruta: string
  /** "YYYY-MM-DD HH:mm" */
  fecha: string
}

const PATRON = /^respaldo-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})\.sqlite$/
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
      fecha: `${m![1]}-${m![2]}-${m![3]} ${m![4]}:${m![5]}`
    }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
}

export function respaldar(rutaBase: string, carpeta: string, ahora: Date, maxCopias = 30): string {
  mkdirSync(carpeta, { recursive: true })
  const destino = join(carpeta, `respaldo-${sello(ahora)}.sqlite`)
  copyFileSync(rutaBase, destino)
  for (const viejo of listarRespaldos(carpeta).slice(maxCopias)) unlinkSync(viejo.ruta)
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
  const ultimo = listarRespaldos(carpeta)[0]
  if (ultimo) {
    const [f, h] = ultimo.fecha.split(' ')
    const [a, m, d] = f.split('-').map(Number)
    const [hh, mm] = h.split(':').map(Number)
    const horas = (ahora.getTime() - new Date(a, m - 1, d, hh, mm).getTime()) / 3_600_000
    if (horas < HORAS_ENTRE_RESPALDOS) return null
  }
  return respaldar(rutaBase, carpeta, ahora, maxCopias)
}

/** Reemplaza la base por un respaldo. Antes deja una copia de la base actual en la carpeta del respaldo. */
export function restaurar(rutaRespaldo: string, rutaBase: string, ahora: Date): void {
  const carpeta = join(rutaRespaldo, '..')
  if (existsSync(rutaBase))
    copyFileSync(rutaBase, join(carpeta, `antes-de-restaurar-${sello(ahora)}.sqlite`))
  copyFileSync(rutaRespaldo, rutaBase)
}
