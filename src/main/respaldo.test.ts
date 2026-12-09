import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync, readFileSync, readdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { listarRespaldos, respaldar, respaldarSiCorresponde, restaurar } from './respaldo'

function preparar(): { base: string; carpeta: string } {
  const dir = mkdtempSync(join(tmpdir(), 'oc-resp-'))
  const base = join(dir, 'datos.sqlite')
  writeFileSync(base, 'version-1')
  return { base, carpeta: join(dir, 'respaldos') }
}

describe('respaldarSiCorresponde', () => {
  it('respalda la primera vez y no repite antes de 20 horas', () => {
    const { base, carpeta } = preparar()
    const primero = respaldarSiCorresponde(base, carpeta, new Date(2026, 11, 9, 9, 0))
    expect(primero).toMatch(/respaldo-2026-12-09-0900\.sqlite$/)
    expect(respaldarSiCorresponde(base, carpeta, new Date(2026, 11, 9, 18, 0))).toBeNull()
    expect(respaldarSiCorresponde(base, carpeta, new Date(2026, 11, 10, 9, 0))).not.toBeNull()
    expect(listarRespaldos(carpeta)).toHaveLength(2)
  })
  it('guarda como máximo 30 copias y borra las más antiguas', () => {
    const { base, carpeta } = preparar()
    for (let d = 1; d <= 33; d++) respaldar(base, carpeta, new Date(2026, 0, d, 8, 0))
    const lista = listarRespaldos(carpeta)
    expect(lista).toHaveLength(30)
    expect(lista[0].nombre).toBe('respaldo-2026-02-02-0800.sqlite')
    expect(lista[29].nombre).toBe('respaldo-2026-01-04-0800.sqlite')
  })
  it('si no existe la base no hace nada', () => {
    const { carpeta } = preparar()
    expect(
      respaldarSiCorresponde(join(carpeta, 'no-existe.sqlite'), carpeta, new Date())
    ).toBeNull()
  })
})

describe('restaurar', () => {
  it('reemplaza la base y guarda una copia de la actual antes', () => {
    const { base, carpeta } = preparar()
    const copia = respaldar(base, carpeta, new Date(2026, 11, 9, 9, 0))
    writeFileSync(base, 'version-2')
    restaurar(copia, base, new Date(2026, 11, 9, 10, 30))
    expect(readFileSync(base, 'utf-8')).toBe('version-1')
    expect(readdirSync(carpeta)).toContain('antes-de-restaurar-2026-12-09-1030.sqlite')
  })
})
