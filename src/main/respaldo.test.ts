import { describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  listarRespaldos,
  respaldar,
  respaldarSiCambio,
  respaldarSiCorresponde,
  restaurar
} from './respaldo'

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

describe('casos raros de respaldo', () => {
  it('un respaldo con fecha futura (reloj mal puesto) no detiene los respaldos', () => {
    const { base, carpeta } = preparar()
    respaldar(base, carpeta, new Date(2030, 0, 1, 9, 0))
    expect(respaldarSiCorresponde(base, carpeta, new Date(2026, 11, 9, 9, 0))).not.toBeNull()
  })
})

describe('restaurarSeguro', () => {
  it('si la copia falla no bloquea el guardado', async () => {
    const { restaurarSeguro } = await import('./respaldo')
    const { base } = preparar()
    let bloqueada = false
    const falsa = { ruta: base, guardar: () => {}, bloquear: () => (bloqueada = true) }
    expect(() => restaurarSeguro(falsa, join(base, '..', 'no-existe.sqlite'), new Date())).toThrow()
    expect(bloqueada).toBe(false)
  })
  it('si la copia funciona bloquea el guardado y deja el respaldo puesto', async () => {
    const { restaurarSeguro } = await import('./respaldo')
    const { base, carpeta } = preparar()
    const copia = respaldar(base, carpeta, new Date(2026, 11, 9, 9, 0))
    writeFileSync(base, 'version-2')
    let bloqueada = false
    restaurarSeguro(
      { ruta: base, guardar: () => {}, bloquear: () => (bloqueada = true) },
      copia,
      new Date()
    )
    expect(bloqueada).toBe(true)
    expect(readFileSync(base, 'utf-8')).toBe('version-1')
  })
})

describe('respaldarSiCambio (al cerrar)', () => {
  it('respalda si los datos cambiaron desde la última copia y no si están iguales', () => {
    const { base, carpeta } = preparar()
    respaldar(base, carpeta, new Date(2026, 11, 9, 9, 0))
    expect(respaldarSiCambio(base, carpeta, new Date(2026, 11, 9, 9, 5))).toBeNull()
    writeFileSync(base, 'version-2')
    expect(respaldarSiCambio(base, carpeta, new Date(2026, 11, 9, 9, 6))).not.toBeNull()
  })
  it('sin respaldos previos, respalda', () => {
    const { base, carpeta } = preparar()
    expect(respaldarSiCambio(base, carpeta, new Date(2026, 11, 9, 9, 0))).not.toBeNull()
  })
})

describe('copias antes de restaurar', () => {
  it('aparecen en la lista marcadas y la rotación no las borra', () => {
    const { base, carpeta } = preparar()
    mkdirSync(carpeta, { recursive: true })
    writeFileSync(join(carpeta, 'antes-de-restaurar-2026-12-01-0800.sqlite'), 'x')
    for (let h = 0; h < 3; h++) respaldar(base, carpeta, new Date(2026, 11, 9, 9 + h, 0), 2)
    const lista = listarRespaldos(carpeta)
    expect(lista.filter((r) => r.antesDeRestaurar)).toHaveLength(1)
    expect(lista.filter((r) => !r.antesDeRestaurar)).toHaveLength(2)
  })
  it('respaldarSiCorresponde ignora las copias antes de restaurar', () => {
    const { base, carpeta } = preparar()
    mkdirSync(carpeta, { recursive: true })
    writeFileSync(join(carpeta, 'antes-de-restaurar-2026-12-09-0900.sqlite'), 'x')
    expect(respaldarSiCorresponde(base, carpeta, new Date(2026, 11, 9, 9, 30))).not.toBeNull()
  })
})

describe('rotación que falla', () => {
  it('si no puede borrar una copia vieja igual devuelve el respaldo nuevo', () => {
    const { base, carpeta } = preparar()
    // Una carpeta con nombre de respaldo no se puede borrar con unlink: simula un archivo bloqueado.
    mkdirSync(join(carpeta, 'respaldo-2026-12-01-0900.sqlite'), { recursive: true })
    expect(() => respaldar(base, carpeta, new Date(2026, 11, 9, 9, 0), 1)).not.toThrow()
    expect(listarRespaldos(carpeta)[0].fecha).toBe('2026-12-09 09:00')
  })
})
