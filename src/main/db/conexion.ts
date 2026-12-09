import initSqlJs from 'sql.js/dist/sql-asm.js'
import type { Database } from 'sql.js'
import { existsSync, readFileSync, renameSync, writeFileSync, mkdirSync } from 'fs'
import { dirname } from 'path'
import { migrar } from './migraciones'

export interface Base {
  db: Database
  ruta: string | null
  /** Escribe la base al disco (archivo temporal + renombrar, para no dejarla a medias). */
  guardar(): void
  /** Deja de escribir al disco (se usa antes de restaurar un respaldo y reiniciar). */
  bloquear(): void
}

export async function abrirBase(ruta: string | null): Promise<Base> {
  const SQL = await initSqlJs()
  const db = ruta && existsSync(ruta) ? new SQL.Database(readFileSync(ruta)) : new SQL.Database()
  db.run('PRAGMA foreign_keys = ON')
  migrar(db)
  let bloqueada = false
  const base: Base = {
    db,
    ruta,
    bloquear() {
      bloqueada = true
    },
    guardar() {
      if (!ruta || bloqueada) return
      mkdirSync(dirname(ruta), { recursive: true })
      const temporal = `${ruta}.tmp`
      writeFileSync(temporal, Buffer.from(db.export()))
      renameSync(temporal, ruta)
    }
  }
  if (ruta && !existsSync(ruta)) base.guardar()
  return base
}
