import initSqlJs from 'sql.js/dist/sql-asm.js'
import type { Database, SqlJsStatic } from 'sql.js'
import {
  closeSync,
  existsSync,
  fsyncSync,
  openSync,
  readFileSync,
  renameSync,
  writeSync,
  mkdirSync
} from 'fs'
import { dirname, join } from 'path'
import { migrar } from './migraciones'
import { listarRespaldos } from '../respaldo'

export interface Base {
  db: Database
  ruta: string | null
  /** Si el archivo estaba dañado: desde qué respaldo se recuperó ("YYYY-MM-DD HH:mm") o null si se partió de cero. */
  recuperacion: { desde: string | null } | null
  /** Escribe la base al disco (archivo temporal + renombrar, para no dejarla a medias). */
  guardar(): void
  /** Anota que los datos cambiaron desde la última vez que se guardó. */
  marcarCambio(): void
  /** Guarda solo si hubo cambios: leer datos no reescribe el archivo. */
  guardarSiCambio(): void
  /** Deja de escribir al disco (se usa después de restaurar un respaldo, antes de reiniciar). */
  bloquear(): void
}

function abrirSana(SQL: SqlJsStatic, datos?: Uint8Array): Database {
  const db = datos ? new SQL.Database(datos) : new SQL.Database()
  try {
    const r = db.exec('PRAGMA quick_check')
    if (r[0]?.values[0]?.[0] !== 'ok') throw new Error('La base no pasó la revisión')
    db.run('PRAGMA foreign_keys = ON')
    migrar(db)
    return db
  } catch (e) {
    db.close()
    throw e
  }
}

function sello(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

/**
 * Abre la base. Si el archivo está dañado lo aparta (datos-dañado-<fecha>.sqlite) y recupera
 * el respaldo más nuevo que esté sano de las carpetas indicadas; si no hay ninguno, parte vacía.
 */
export async function abrirBase(
  ruta: string | null,
  carpetasRespaldo: string[] = []
): Promise<Base> {
  const SQL = await initSqlJs()
  let db: Database
  let recuperacion: Base['recuperacion'] = null
  if (ruta && existsSync(ruta)) {
    try {
      db = abrirSana(SQL, readFileSync(ruta))
    } catch {
      renameSync(ruta, join(dirname(ruta), `datos-dañado-${sello(new Date())}.sqlite`))
      const candidatos = carpetasRespaldo
        .flatMap((c) => listarRespaldos(c))
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
      let sana: Database | null = null
      for (const r of candidatos) {
        try {
          sana = abrirSana(SQL, readFileSync(r.ruta))
          recuperacion = { desde: r.fecha }
          break
        } catch {
          // respaldo dañado: probar el siguiente
        }
      }
      db = sana ?? abrirSana(SQL)
      if (!sana) recuperacion = { desde: null }
    }
  } else {
    db = abrirSana(SQL)
  }

  let bloqueada = false
  let sucio = false
  const base: Base = {
    db,
    ruta,
    recuperacion,
    bloquear() {
      bloqueada = true
    },
    guardar() {
      if (!ruta || bloqueada) return
      mkdirSync(dirname(ruta), { recursive: true })
      const temporal = `${ruta}.tmp`
      const fd = openSync(temporal, 'w')
      try {
        writeSync(fd, Buffer.from(db.export()))
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
      renameSync(temporal, ruta)
      sucio = false
    },
    marcarCambio() {
      sucio = true
    },
    guardarSiCambio() {
      if (sucio) base.guardar()
    }
  }
  // Al abrir siempre se guarda: así queda en disco cualquier actualización del formato de datos.
  if (ruta) base.guardar()
  return base
}
