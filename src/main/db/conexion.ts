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
import { cifrar, descifrar, esCifrado, leerCabecera, type Cabecera, type Llave } from '../cifrado'

export interface Base {
  db: Database
  ruta: string | null
  /** Si el archivo estaba dañado: desde qué respaldo se recuperó ("YYYY-MM-DD HH:mm") o null si se partió de cero. */
  recuperacion: { desde: string | null } | null
  /** Escribe la base al disco (archivo temporal + renombrar, para no dejarla a medias). */
  guardar(): void
  /** Anota que los datos cambiaron desde la última vez que se guardó. */
  marcarCambio(): void
  /** Cuántas veces cambiaron los datos desde que se abrió el programa. */
  cambios(): number
  /** Guarda solo si hubo cambios: leer datos no reescribe el archivo. */
  guardarSiCambio(): void
  /** Deja de escribir al disco (se usa después de restaurar un respaldo, antes de reiniciar). */
  bloquear(): void
  /** Llave con que se cifra el archivo, o null si se guarda sin cifrar. */
  llave: Llave | null
  /** Empieza a cifrar (o deja de cifrar, con null) y reescribe el archivo de inmediato. */
  ponerLlave(llave: Llave | null): void
}

/** El archivo (o el respaldo del que habría que recuperar) está cifrado y falta la clave. */
export class NecesitaClave extends Error {
  /** Cabeceras con que probar la clave, de la más probable a la menos. */
  constructor(public cabeceras: Cabecera[]) {
    super('Los datos están cifrados: falta la clave')
  }
  get cabecera(): Cabecera {
    return this.cabeceras[0]
  }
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

/** Bytes de SQLite de un archivo, descifrándolo si hace falta. Lanza si no se puede. */
function contenido(bytes: Uint8Array, llave: Llave | null): Uint8Array {
  if (!esCifrado(bytes)) return bytes
  if (!llave) throw new NecesitaClave([leerCabecera(bytes)])
  return descifrar(llave, bytes)
}

/** Cabecera de cifrado del archivo, o null si no está cifrado o no se puede leer. */
function cabeceraDe(bytes: Uint8Array): Cabecera | null {
  try {
    return esCifrado(bytes) ? leerCabecera(bytes) : null
  } catch {
    return null
  }
}

/**
 * Abre la base. Si el archivo está dañado lo aparta (datos-dañado-<fecha>.sqlite) y recupera
 * el respaldo más nuevo que esté sano de las carpetas indicadas; si no hay ninguno, parte vacía.
 *
 * Si el archivo (o los respaldos de los que habría que recuperar) están cifrados y no se entregó
 * la llave, lanza NecesitaClave sin tocar nada en el disco.
 */
export async function abrirBase(
  ruta: string | null,
  carpetasRespaldo: string[] = [],
  llave: Llave | null = null
): Promise<Base> {
  const SQL = await initSqlJs()
  let db: Database | null = null
  let recuperacion: Base['recuperacion'] = null
  if (ruta && existsSync(ruta)) {
    const bytes = readFileSync(ruta)
    const cabecera = cabeceraDe(bytes)
    if (cabecera && !llave) throw new NecesitaClave([cabecera])
    try {
      db = abrirSana(SQL, contenido(bytes, llave))
    } catch {
      // Dañado (o cifrado con otra llave): se busca el respaldo sano más nuevo.
      const candidatos = carpetasRespaldo
        .flatMap((c) => listarRespaldos(c))
        .sort((a, b) => b.fecha.localeCompare(a.fecha))
      const cifradosSinLlave: Cabecera[] = []
      let desde: string | null = null
      for (const r of candidatos) {
        try {
          const copia = readFileSync(r.ruta)
          const suCabecera = cabeceraDe(copia)
          if (suCabecera && !llave) {
            cifradosSinLlave.push(suCabecera)
            continue
          }
          db = abrirSana(SQL, contenido(copia, llave))
          desde = r.fecha
          break
        } catch {
          // respaldo dañado o de otra llave: probar el siguiente
        }
      }
      // Hay respaldos cifrados que podrían servir: primero hay que pedir la clave.
      if (!db && cifradosSinLlave.length > 0) throw new NecesitaClave(cifradosSinLlave)
      renameSync(ruta, join(dirname(ruta), `datos-dañado-${sello(new Date())}.sqlite`))
      recuperacion = { desde }
    }
  }
  const abierta: Database = db ?? abrirSana(SQL)

  let bloqueada = false
  let sucio = false
  let cambios = 0
  const base: Base = {
    db: abierta,
    ruta,
    recuperacion,
    llave,
    bloquear() {
      bloqueada = true
    },
    guardar() {
      if (!ruta || bloqueada) return
      mkdirSync(dirname(ruta), { recursive: true })
      const exportado = abierta.export()
      const bytes = base.llave ? cifrar(base.llave, exportado) : Buffer.from(exportado)
      const temporal = `${ruta}.tmp`
      const fd = openSync(temporal, 'w')
      try {
        writeSync(fd, bytes)
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
      renameSync(temporal, ruta)
      sucio = false
    },
    marcarCambio() {
      sucio = true
      cambios++
    },
    cambios: () => cambios,
    guardarSiCambio() {
      if (sucio) base.guardar()
    },
    ponerLlave(nueva) {
      base.llave = nueva
      base.guardar()
    }
  }
  // Al abrir siempre se guarda: así queda en disco cualquier actualización del formato de datos.
  if (ruta) base.guardar()
  return base
}
