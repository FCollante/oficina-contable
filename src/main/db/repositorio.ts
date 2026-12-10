import type { SqlValue } from 'sql.js'
import type { Base } from './conexion'
import { limpiarRut } from '../../shared/rut'
import { pasosAplicables } from '../../shared/obligaciones'
import { feriadosDelAnio, type Feriado } from '../../shared/feriados'
import type { ClaveResumen, MesHistorial } from '../../shared/api'
import { compararNombres } from '../../shared/orden'
import type {
  Cliente,
  ClienteNuevo,
  CodigoObligacion,
  PasoPlantilla,
  Regla,
  Servicio,
  Tarea,
  TipoCliente,
  Recordatorio,
  Cobro
} from '../../shared/tipos'

type Fila = Record<string, SqlValue>

function aCliente(f: Fila): Cliente {
  return {
    id: Number(f.id),
    nombre: String(f.nombre),
    rut: String(f.rut),
    tipo: String(f.tipo) as TipoCliente,
    regimen: String(f.regimen),
    rubro: String(f.rubro),
    tieneTrabajadores: Boolean(f.tiene_trabajadores),
    nTrabajadores: Number(f.n_trabajadores),
    facturadorElectronico: Boolean(f.facturador_electronico),
    servicios: JSON.parse(String(f.servicios)) as Servicio[],
    contactoNombre: String(f.contacto_nombre),
    whatsapp: String(f.whatsapp),
    correo: String(f.correo),
    honorario: Number(f.honorario),
    responsable: String(f.responsable),
    notas: String(f.notas),
    archivado: Boolean(f.archivado)
  }
}

function aTarea(f: Fila): Tarea {
  return {
    id: Number(f.id),
    clienteId: Number(f.cliente_id),
    periodo: String(f.periodo),
    servicio: String(f.servicio) as Servicio,
    orden: Number(f.orden),
    nombre: String(f.nombre),
    obligacion: (f.obligacion as CodigoObligacion | null) ?? null,
    hechoEn: (f.hecho_en as string | null) ?? null,
    hechoPor: (f.hecho_por as string | null) ?? null
  }
}

function ahora(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export class Repositorio {
  constructor(private base: Base) {}

  private consultar(sql: string, params: SqlValue[] = []): Fila[] {
    const stmt = this.base.db.prepare(sql)
    try {
      stmt.bind(params)
      const filas: Fila[] = []
      while (stmt.step()) filas.push(stmt.getAsObject() as Fila)
      return filas
    } finally {
      stmt.free()
    }
  }

  private ejecutar(sql: string, params: SqlValue[] = []): void {
    this.base.db.run(sql, params)
    if (this.base.db.getRowsModified() > 0) this.base.marcarCambio()
  }

  private ultimoId(): number {
    return Number(this.base.db.exec('SELECT last_insert_rowid()')[0].values[0][0])
  }

  guardar(): void {
    this.base.guardar()
  }

  // ---------- Clientes ----------

  listarClientes(incluirArchivados = false): Cliente[] {
    const where = incluirArchivados ? '' : 'WHERE archivado = 0'
    return this.consultar(`SELECT * FROM clientes ${where}`)
      .map(aCliente)
      .sort((a, b) => compararNombres(a.nombre, b.nombre))
  }

  obtenerCliente(id: number): Cliente | null {
    const f = this.consultar('SELECT * FROM clientes WHERE id = ?', [id])[0]
    return f ? aCliente(f) : null
  }

  buscarPorRut(rut: string): Cliente | null {
    const buscado = limpiarRut(rut)
    if (!buscado) return null
    return this.listarClientes(true).find((c) => limpiarRut(c.rut) === buscado) ?? null
  }

  guardarCliente(c: ClienteNuevo): number {
    const valores: SqlValue[] = [
      c.nombre.trim(),
      c.rut.trim(),
      c.tipo,
      c.regimen,
      c.rubro,
      c.tieneTrabajadores ? 1 : 0,
      c.nTrabajadores || 0,
      c.facturadorElectronico ? 1 : 0,
      JSON.stringify(c.servicios),
      c.contactoNombre,
      c.whatsapp,
      c.correo,
      c.honorario || 0,
      c.responsable,
      c.notas,
      c.archivado ? 1 : 0
    ]
    if (c.id) {
      this.ejecutar(
        `UPDATE clientes SET nombre=?, rut=?, tipo=?, regimen=?, rubro=?, tiene_trabajadores=?, n_trabajadores=?,
         facturador_electronico=?, servicios=?, contacto_nombre=?, whatsapp=?, correo=?, honorario=?, responsable=?,
         notas=?, archivado=? WHERE id=?`,
        [...valores, c.id]
      )
      return c.id
    }
    this.ejecutar(
      `INSERT INTO clientes (nombre, rut, tipo, regimen, rubro, tiene_trabajadores, n_trabajadores,
       facturador_electronico, servicios, contacto_nombre, whatsapp, correo, honorario, responsable, notas, archivado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      valores
    )
    return this.ultimoId()
  }

  archivarCliente(id: number, archivado: boolean): void {
    this.ejecutar('UPDATE clientes SET archivado = ? WHERE id = ?', [archivado ? 1 : 0, id])
  }

  // ---------- Claves ----------

  listarClaves(clienteId: number): ClaveResumen[] {
    return this.consultar(
      'SELECT id, nombre, usuario FROM claves WHERE cliente_id = ? ORDER BY id',
      [clienteId]
    ).map((f) => ({ id: Number(f.id), nombre: String(f.nombre), usuario: String(f.usuario) }))
  }

  guardarClave(
    clienteId: number,
    nombre: string,
    usuario: string,
    valorCifrado: string,
    id?: number
  ): number {
    if (id) {
      this.ejecutar('UPDATE claves SET nombre = ?, usuario = ?, valor_cifrado = ? WHERE id = ?', [
        nombre,
        usuario,
        valorCifrado,
        id
      ])
      return id
    }
    this.ejecutar(
      'INSERT INTO claves (cliente_id, nombre, usuario, valor_cifrado) VALUES (?, ?, ?, ?)',
      [clienteId, nombre, usuario, valorCifrado]
    )
    return this.ultimoId()
  }

  valorCifrado(id: number): string | null {
    const f = this.consultar('SELECT valor_cifrado FROM claves WHERE id = ?', [id])[0]
    return f ? String(f.valor_cifrado) : null
  }

  borrarClave(id: number): void {
    this.ejecutar('DELETE FROM claves WHERE id = ?', [id])
  }

  // ---------- Reglas, feriados y pasos ----------

  reglas(): Regla[] {
    return this.consultar('SELECT * FROM reglas').map((f) => ({
      codigo: String(f.codigo) as CodigoObligacion,
      nombre: String(f.nombre),
      dia: Number(f.dia),
      mes: f.mes === null ? null : Number(f.mes)
    }))
  }

  guardarRegla(r: Regla): void {
    this.ejecutar('UPDATE reglas SET nombre = ?, dia = ?, mes = ? WHERE codigo = ?', [
      r.nombre,
      r.dia,
      r.mes,
      r.codigo
    ])
  }

  feriados(): Feriado[] {
    return this.consultar('SELECT * FROM feriados ORDER BY fecha').map((f) => ({
      fecha: String(f.fecha),
      nombre: String(f.nombre)
    }))
  }

  guardarFeriado(f: Feriado): void {
    this.ejecutar('INSERT OR REPLACE INTO feriados (fecha, nombre) VALUES (?, ?)', [
      f.fecha,
      f.nombre
    ])
  }

  /** Si un año no tiene ningún feriado cargado, carga los calculados. Si ya tiene, no los toca. */
  asegurarFeriados(anio: number): void {
    const hay = this.consultar('SELECT 1 FROM feriados WHERE fecha LIKE ? LIMIT 1', [`${anio}-%`])
    if (hay.length > 0) return
    for (const f of feriadosDelAnio(anio)) this.guardarFeriado(f)
  }

  borrarFeriado(fecha: string): void {
    this.ejecutar('DELETE FROM feriados WHERE fecha = ?', [fecha])
  }

  plantillas(): PasoPlantilla[] {
    return this.consultar('SELECT * FROM plantillas ORDER BY servicio, orden').map((f) => ({
      id: Number(f.id),
      servicio: String(f.servicio) as Servicio,
      orden: Number(f.orden),
      nombre: String(f.nombre),
      obligacion: (f.obligacion as CodigoObligacion | null) ?? null
    }))
  }

  guardarPlantilla(p: Omit<PasoPlantilla, 'id'> & { id?: number }): number {
    if (p.id) {
      const antes = this.plantillas().find((x) => x.id === p.id)
      this.ejecutar(
        'UPDATE plantillas SET servicio = ?, orden = ?, nombre = ?, obligacion = ? WHERE id = ?',
        [p.servicio, p.orden, p.nombre, p.obligacion, p.id]
      )
      // Las tareas se identifican por nombre: se renombran para no perder lo ya marcado.
      if (antes && (antes.nombre !== p.nombre || antes.servicio !== p.servicio))
        this.ejecutar(
          'UPDATE OR IGNORE tareas SET servicio = ?, nombre = ? WHERE servicio = ? AND nombre = ?',
          [p.servicio, p.nombre, antes.servicio, antes.nombre]
        )
      return p.id
    }
    this.ejecutar(
      'INSERT INTO plantillas (servicio, orden, nombre, obligacion) VALUES (?, ?, ?, ?)',
      [p.servicio, p.orden, p.nombre, p.obligacion]
    )
    return this.ultimoId()
  }

  borrarPlantilla(id: number): void {
    this.ejecutar('DELETE FROM plantillas WHERE id = ?', [id])
  }

  // ---------- Tareas ----------

  /**
   * Crea las tareas que faltan del período para cada cliente activo y borra las no hechas que ya no
   * corresponden (por ejemplo, si se le quitó un servicio). Se puede llamar las veces que sea.
   */
  asegurarTareas(periodo: string): void {
    const tipo = periodo.length === 4 ? 'anual' : 'mensual'
    const plantillas = this.plantillas()
    // Se leen todas las tareas del período de una vez y solo se escribe lo que cambió:
    // con cientos de clientes esto se llama en cada visita a la pantalla Hoy.
    const porCliente = new Map<number, Tarea[]>()
    for (const t of this.tareasDe(periodo)) {
      const lista = porCliente.get(t.clienteId)
      if (lista) lista.push(t)
      else porCliente.set(t.clienteId, [t])
    }
    this.base.db.run('BEGIN')
    try {
      for (const c of this.listarClientes()) {
        const pasos = pasosAplicables(c, plantillas, tipo)
        const existentes = new Map(
          (porCliente.get(c.id) ?? []).map((t) => [`${t.servicio}|${t.nombre}`, t])
        )
        for (const p of pasos) {
          const clave = `${p.servicio}|${p.nombre}`
          const t = existentes.get(clave)
          existentes.delete(clave)
          if (!t)
            this.ejecutar(
              'INSERT INTO tareas (cliente_id, periodo, servicio, orden, nombre, obligacion) VALUES (?, ?, ?, ?, ?, ?)',
              [c.id, periodo, p.servicio, p.orden, p.nombre, p.obligacion]
            )
          else if (t.orden !== p.orden || t.obligacion !== p.obligacion)
            this.ejecutar('UPDATE tareas SET orden = ?, obligacion = ? WHERE id = ?', [
              p.orden,
              p.obligacion,
              t.id
            ])
        }
        // Lo que quedó sin pareja ya no corresponde (por ejemplo, se le quitó un servicio).
        for (const t of existentes.values())
          if (!t.hechoEn) this.ejecutar('DELETE FROM tareas WHERE id = ?', [t.id])
      }
      this.base.db.run('COMMIT')
    } catch (e) {
      this.base.db.run('ROLLBACK')
      throw e
    }
  }

  tareasDe(periodo: string, clienteId?: number): Tarea[] {
    const filtro = clienteId === undefined ? '' : 'AND cliente_id = ?'
    const params: SqlValue[] = clienteId === undefined ? [periodo] : [periodo, clienteId]
    return this.consultar(
      `SELECT * FROM tareas WHERE periodo = ? ${filtro} ORDER BY cliente_id, servicio, orden`,
      params
    ).map(aTarea)
  }

  /** Tareas con vencimiento sin hacer de otros períodos (clientes activos), para que no se pierdan de vista. */
  tareasPendientesAnteriores(periodosActuales: string[]): Tarea[] {
    const marcas = periodosActuales.map(() => '?').join(', ') || "''"
    return this.consultar(
      `SELECT t.* FROM tareas t JOIN clientes c ON c.id = t.cliente_id
       WHERE t.hecho_en IS NULL AND t.obligacion IS NOT NULL AND c.archivado = 0
         AND t.periodo NOT IN (${marcas})
       ORDER BY t.cliente_id, t.periodo, t.servicio, t.orden`,
      periodosActuales
    ).map(aTarea)
  }

  // ---------- Cobranza de honorarios ----------

  /** Crea el cobro del mes para cada cliente activo con honorario. Si ya existe, no lo toca. */
  asegurarCobros(periodo: string): void {
    this.ejecutar(
      `INSERT INTO cobros (cliente_id, periodo, monto)
       SELECT id, ?, honorario FROM clientes WHERE archivado = 0 AND honorario > 0
       ON CONFLICT (cliente_id, periodo) DO NOTHING`,
      [periodo]
    )
  }

  cobrosDe(periodo: string): Cobro[] {
    return this.consultar(
      `SELECT k.*, c.nombre, c.rut,
              (SELECT COALESCE(SUM(a.monto), 0) FROM cobros a
                WHERE a.cliente_id = k.cliente_id AND a.periodo < k.periodo AND a.pagado_en IS NULL
              ) AS deuda
       FROM cobros k JOIN clientes c ON c.id = k.cliente_id
       WHERE k.periodo = ?`,
      [periodo]
    )
      .map((f) => ({
        clienteId: Number(f.cliente_id),
        nombre: String(f.nombre),
        rut: String(f.rut),
        periodo: String(f.periodo),
        monto: Number(f.monto),
        pagadoEn: f.pagado_en === null ? null : String(f.pagado_en),
        deudaAnterior: Number(f.deuda)
      }))
      .sort((x, y) => compararNombres(x.nombre, y.nombre))
  }

  /** pagadoEn = fecha del pago, o null para dejarlo como no pagado. */
  marcarCobro(clienteId: number, periodo: string, pagadoEn: string | null): void {
    this.ejecutar('UPDATE cobros SET pagado_en = ? WHERE cliente_id = ? AND periodo = ?', [
      pagadoEn,
      clienteId,
      periodo
    ])
  }

  /** Marca como pagados todos los meses anteriores pendientes de un cliente. */
  saldarDeuda(clienteId: number, antesDe: string, pagadoEn: string): void {
    this.ejecutar(
      'UPDATE cobros SET pagado_en = ? WHERE cliente_id = ? AND periodo < ? AND pagado_en IS NULL',
      [pagadoEn, clienteId, antesDe]
    )
  }

  /** Pasos hechos y cobro de cada período de un cliente, del más nuevo al más antiguo. */
  historialCliente(clienteId: number): MesHistorial[] {
    const meses = new Map<string, MesHistorial>()
    const mes = (periodo: string): MesHistorial => {
      let m = meses.get(periodo)
      if (!m) meses.set(periodo, (m = { periodo, hechos: 0, total: 0, cobro: null }))
      return m
    }
    for (const f of this.consultar(
      `SELECT periodo, COUNT(*) AS total, SUM(hecho_en IS NOT NULL) AS hechos
       FROM tareas WHERE cliente_id = ? GROUP BY periodo`,
      [clienteId]
    )) {
      const m = mes(String(f.periodo))
      m.total = Number(f.total)
      m.hechos = Number(f.hechos)
    }
    for (const f of this.consultar(
      'SELECT periodo, monto, pagado_en FROM cobros WHERE cliente_id = ?',
      [clienteId]
    ))
      mes(String(f.periodo)).cobro = {
        monto: Number(f.monto),
        pagadoEn: f.pagado_en === null ? null : String(f.pagado_en)
      }
    return [...meses.values()].sort((a, b) => (a.periodo < b.periodo ? 1 : -1))
  }

  /** Multiplica los honorarios de los clientes activos y redondea a la centena. */
  reajustarHonorarios(factor: number): number {
    const antes = this.consultar(
      'SELECT COUNT(*) AS n FROM clientes WHERE archivado = 0 AND honorario > 0'
    )[0]
    this.ejecutar(
      'UPDATE clientes SET honorario = ROUND(honorario * ? / 100.0) * 100 WHERE archivado = 0 AND honorario > 0',
      [factor]
    )
    return Number(antes.n)
  }

  // ---------- Recordatorios ----------

  /** Pendientes primero (por fecha, los sin fecha al final) y después los hechos. */
  recordatorios(): Recordatorio[] {
    return this.consultar(
      `SELECT * FROM recordatorios
       ORDER BY hecho_en IS NOT NULL, fecha IS NULL, fecha, id`
    ).map((f) => ({
      id: Number(f.id),
      texto: String(f.texto),
      fecha: f.fecha === null ? null : String(f.fecha),
      hechoEn: f.hecho_en === null ? null : String(f.hecho_en)
    }))
  }

  guardarRecordatorio(r: { texto: string; fecha: string | null }): number {
    this.ejecutar('INSERT INTO recordatorios (texto, fecha) VALUES (?, ?)', [r.texto, r.fecha])
    return this.ultimoId()
  }

  marcarRecordatorio(id: number, hecho: boolean): void {
    this.ejecutar('UPDATE recordatorios SET hecho_en = ? WHERE id = ?', [
      hecho ? new Date().toISOString().slice(0, 10) : null,
      id
    ])
  }

  borrarRecordatorio(id: number): void {
    this.ejecutar('DELETE FROM recordatorios WHERE id = ?', [id])
  }

  marcarTarea(id: number, hecho: boolean, quien: string): void {
    if (hecho)
      this.ejecutar('UPDATE tareas SET hecho_en = ?, hecho_por = ? WHERE id = ?', [
        ahora(),
        quien,
        id
      ])
    else this.ejecutar('UPDATE tareas SET hecho_en = NULL, hecho_por = NULL WHERE id = ?', [id])
  }

  // ---------- Ajustes ----------

  ajuste(clave: string): string | null {
    const f = this.consultar('SELECT valor FROM ajustes WHERE clave = ?', [clave])[0]
    return f ? String(f.valor) : null
  }

  guardarAjuste(clave: string, valor: string): void {
    this.ejecutar('INSERT OR REPLACE INTO ajustes (clave, valor) VALUES (?, ?)', [clave, valor])
  }
}
