import type { Database } from 'sql.js'
import { FERIADOS_INICIALES } from '../../shared/feriados'
import { PASOS_INICIALES, REGLAS_INICIALES } from '../../shared/obligaciones'

const MIGRACIONES: ((db: Database) => void)[] = [
  (db) => {
    db.run(`
      CREATE TABLE clientes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        rut TEXT NOT NULL DEFAULT '',
        tipo TEXT NOT NULL DEFAULT 'empresa',
        regimen TEXT NOT NULL DEFAULT '',
        rubro TEXT NOT NULL DEFAULT '',
        tiene_trabajadores INTEGER NOT NULL DEFAULT 0,
        n_trabajadores INTEGER NOT NULL DEFAULT 0,
        facturador_electronico INTEGER NOT NULL DEFAULT 1,
        servicios TEXT NOT NULL DEFAULT '[]',
        contacto_nombre TEXT NOT NULL DEFAULT '',
        whatsapp TEXT NOT NULL DEFAULT '',
        correo TEXT NOT NULL DEFAULT '',
        honorario REAL NOT NULL DEFAULT 0,
        responsable TEXT NOT NULL DEFAULT '',
        notas TEXT NOT NULL DEFAULT '',
        archivado INTEGER NOT NULL DEFAULT 0,
        creado TEXT NOT NULL DEFAULT (datetime('now','localtime'))
      );
      CREATE TABLE claves (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cliente_id INTEGER NOT NULL REFERENCES clientes(id),
        nombre TEXT NOT NULL,
        usuario TEXT NOT NULL DEFAULT '',
        valor_cifrado TEXT NOT NULL
      );
      CREATE TABLE reglas (
        codigo TEXT PRIMARY KEY,
        nombre TEXT NOT NULL,
        dia INTEGER NOT NULL,
        mes INTEGER
      );
      CREATE TABLE feriados (
        fecha TEXT PRIMARY KEY,
        nombre TEXT NOT NULL
      );
      CREATE TABLE plantillas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        servicio TEXT NOT NULL,
        orden INTEGER NOT NULL,
        nombre TEXT NOT NULL,
        obligacion TEXT
      );
      CREATE TABLE tareas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cliente_id INTEGER NOT NULL REFERENCES clientes(id),
        periodo TEXT NOT NULL,
        servicio TEXT NOT NULL,
        orden INTEGER NOT NULL,
        nombre TEXT NOT NULL,
        obligacion TEXT,
        hecho_en TEXT,
        hecho_por TEXT,
        UNIQUE (cliente_id, periodo, servicio, nombre)
      );
      CREATE TABLE ajustes (
        clave TEXT PRIMARY KEY,
        valor TEXT NOT NULL
      );
    `)
    for (const r of REGLAS_INICIALES)
      db.run('INSERT INTO reglas (codigo, nombre, dia, mes) VALUES (?, ?, ?, ?)', [
        r.codigo,
        r.nombre,
        r.dia,
        r.mes
      ])
    for (const f of FERIADOS_INICIALES)
      db.run('INSERT INTO feriados (fecha, nombre) VALUES (?, ?)', [f.fecha, f.nombre])
    for (const p of PASOS_INICIALES)
      db.run('INSERT INTO plantillas (servicio, orden, nombre, obligacion) VALUES (?, ?, ?, ?)', [
        p.servicio,
        p.orden,
        p.nombre,
        p.obligacion
      ])
  },
  (db) => {
    db.run(`
      CREATE TABLE recordatorios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        texto TEXT NOT NULL,
        fecha TEXT,
        hecho_en TEXT
      );
    `)
  },
  (db) => {
    db.run(`
      CREATE TABLE cobros (
        cliente_id INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
        periodo TEXT NOT NULL,
        monto REAL NOT NULL,
        pagado_en TEXT,
        PRIMARY KEY (cliente_id, periodo)
      );
    `)
  },
  (db) => {
    db.run(`
      CREATE TABLE envios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cliente_id INTEGER NOT NULL REFERENCES clientes(id),
        tipo TEXT NOT NULL, periodo TEXT NOT NULL,
        estado TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '',
        archivo TEXT NOT NULL DEFAULT '', comprobante TEXT NOT NULL DEFAULT '',
        id_sitio TEXT NOT NULL DEFAULT '', trabajadores INTEGER NOT NULL DEFAULT 0,
        estado_sitio TEXT,
        actualizado_en TEXT NOT NULL DEFAULT (datetime('now','localtime')),
        UNIQUE (cliente_id, tipo, periodo)
      );
    `)
  }
]

export function migrar(db: Database): void {
  const version = Number(db.exec('PRAGMA user_version')[0].values[0][0])
  for (let v = version; v < MIGRACIONES.length; v++) {
    db.run('BEGIN')
    try {
      MIGRACIONES[v](db)
      db.run(`PRAGMA user_version = ${v + 1}`)
      db.run('COMMIT')
    } catch (e) {
      db.run('ROLLBACK')
      throw e
    }
  }
}
