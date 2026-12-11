import { describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import type { Base } from './db/conexion'
import type { Repositorio } from './db/repositorio'
import { ErrorUsuaria } from './errores'
import { respaldar } from './respaldo'
import { crearApiRespaldos } from './respaldos-app'

vi.mock('electron', () => ({
  app: { getPath: () => tmpdir(), relaunch: vi.fn(), exit: vi.fn() },
  dialog: {},
  shell: {},
  BrowserWindow: {}
}))

/** Una base en disco con un respaldo suyo en la carpeta de respaldos. */
function preparar(): {
  repo: Repositorio
  base: Base
  respaldo: string
  datos: string
  llamadas: string[]
} {
  const dir = mkdtempSync(join(tmpdir(), 'oc-resp-app-'))
  const datos = join(dir, 'datos.sqlite')
  const carpeta = join(dir, 'respaldos')
  writeFileSync(datos, 'version-1')
  const respaldo = respaldar(datos, carpeta, new Date(2026, 11, 9, 9, 0), 60)
  writeFileSync(datos, 'version-2')
  const llamadas: string[] = []
  const repo = { ajuste: () => carpeta } as unknown as Repositorio
  const base = {
    ruta: datos,
    guardar: () => llamadas.push('guardar'),
    bloquear: () => llamadas.push('bloquear')
  } as unknown as Base
  return { repo, base, respaldo, datos, llamadas }
}

describe('restaurarRespaldo', () => {
  it('con un envío en curso no restaura y no toca los datos', async () => {
    const { repo, base, respaldo, datos, llamadas } = preparar()
    const api = crearApiRespaldos(repo, base, () => true)
    await expect(api.restaurarRespaldo!(respaldo)).rejects.toThrow(
      new ErrorUsuaria(
        'Hay un envío en curso. Espera a que termine o cancélalo antes de restaurar.'
      )
    )
    expect(llamadas).toEqual([])
    expect(readFileSync(datos, 'utf-8')).toBe('version-2')
  })

  it('sin envío en curso restaura la copia', async () => {
    const { repo, base, respaldo, datos, llamadas } = preparar()
    const api = crearApiRespaldos(repo, base, () => false)
    await api.restaurarRespaldo!(respaldo)
    expect(llamadas).toEqual(['guardar', 'bloquear'])
    expect(readFileSync(datos, 'utf-8')).toBe('version-1')
  })
})
