import type { Avance } from '../main/envios/cola'
import type { Candidato, Envio, TipoEnvio } from './envios'
import type { Feriado } from './feriados'
import type { PanelHoy } from './panel'
import type {
  Cliente,
  ClienteNuevo,
  Cobro,
  PasoPlantilla,
  Recordatorio,
  Regla,
  Tarea
} from './tipos'

export type ClaveOficina = 'KAME' | 'CLAVE_UNICA'

export interface ClaveResumen {
  id: number
  nombre: string
  usuario: string
}

export interface TareasCliente {
  periodo: string
  periodoAnual: string | null
  tareas: Tarea[]
}

export interface Ajustes {
  nombreUsuaria: string
  carpetaRespaldo: string
}

/** Todo lo que la pantalla le puede pedir al programa. Cada método es un canal IPC con el mismo nombre. */
export interface Cobranza {
  periodo: string
  filas: Cobro[]
  cobrado: number
  pendiente: number
  /** Suma de meses anteriores sin pagar de todos los clientes. */
  deudaAnterior: number
}

/** Un mes (o año, para lo anual) en la historia de un cliente. */
export interface MesHistorial {
  periodo: string
  hechos: number
  total: number
  cobro: { monto: number; pagadoEn: string | null } | null
}

export interface Indicadores {
  uf: number
  utm: number
  dolar: number
  euro: number
  /** Día en que se bajaron, "YYYY-MM-DD". */
  fecha: string
}

export interface Api {
  listarClientes(incluirArchivados?: boolean): Promise<Cliente[]>
  obtenerCliente(id: number): Promise<Cliente | null>
  guardarCliente(c: ClienteNuevo): Promise<number>
  archivarCliente(id: number, archivado: boolean): Promise<void>

  listarClaves(clienteId: number): Promise<ClaveResumen[]>
  guardarClave(
    clienteId: number,
    nombre: string,
    usuario: string,
    valor: string,
    id?: number
  ): Promise<void>
  verClave(id: number): Promise<string>
  borrarClave(id: number): Promise<void>

  /** Claves de la oficina (KAME y Clave Única). Nunca devuelve el valor guardado. */
  clavesOficina(): Promise<{ nombre: ClaveOficina; usuario: string; puesta: boolean }[]>
  /** valor vacío = borrarla. */
  guardarClaveOficina(nombre: ClaveOficina, usuario: string, valor: string): Promise<void>

  reglas(): Promise<Regla[]>
  guardarRegla(r: Regla): Promise<void>
  feriados(): Promise<Feriado[]>
  guardarFeriado(f: Feriado): Promise<void>
  borrarFeriado(fecha: string): Promise<void>
  plantillas(): Promise<PasoPlantilla[]>
  guardarPlantilla(p: Omit<PasoPlantilla, 'id'> & { id?: number }): Promise<void>
  borrarPlantilla(id: number): Promise<void>

  panelHoy(): Promise<PanelHoy>
  tareasCliente(clienteId: number): Promise<TareasCliente>
  marcarTarea(id: number, hecho: boolean): Promise<void>

  ajustes(): Promise<Ajustes>
  guardarNombreUsuaria(nombre: string): Promise<void>

  /** Abre el cuadro para elegir un Excel y lo lee. null si la usuaria cancela. */
  elegirExcel(): Promise<{
    nombreArchivo: string
    encabezados: string[]
    filas: unknown[][]
  } | null>
  importarClientes(clientes: ClienteNuevo[]): Promise<number>
  guardarPlantillaExcel(): Promise<boolean>
  exportarCartera(): Promise<boolean>
  importarCartera(): Promise<{ nuevos: number; actualizados: number } | null>

  listarRespaldos(): Promise<
    { nombre: string; ruta: string; fecha: string; antesDeRestaurar: boolean }[]
  >
  respaldarAhora(): Promise<string>
  /** Reemplaza los datos por el respaldo y reinicia el programa. */
  restaurarRespaldo(ruta: string): Promise<void>
  elegirCarpetaRespaldo(): Promise<string | null>
  abrirCarpetaRespaldos(): Promise<void>

  recordatorios(): Promise<Recordatorio[]>
  guardarRecordatorio(r: { texto: string; fecha: string | null }): Promise<void>
  marcarRecordatorio(id: number, hecho: boolean): Promise<void>
  borrarRecordatorio(id: number): Promise<void>
  /** Guarda un Excel con el estado del mes de cada cliente. false si cancela. */
  exportarEstadoMes(): Promise<boolean>

  /** Honorarios de un mes ("2026-12"). */
  cobranza(periodo: string): Promise<Cobranza>
  marcarCobro(clienteId: number, periodo: string, pagado: boolean): Promise<void>
  /** Marca como pagados los meses anteriores pendientes de un cliente. */
  saldarDeuda(clienteId: number, periodo: string): Promise<void>
  /** UF, UTM, dólar y euro. null si no hay internet y nunca se bajaron. */
  indicadores(): Promise<Indicadores | null>

  /** Meses trabajados y pagos de un cliente, del más nuevo al más antiguo. */
  historialCliente(clienteId: number): Promise<MesHistorial[]>
  /** Sube (o baja) el honorario de todos los clientes activos. Devuelve cuántos cambió. */
  reajustarHonorarios(porcentaje: number): Promise<number>
  /** Guarda un Excel con la cobranza del mes. false si cancela. */
  exportarCobranza(periodo: string): Promise<boolean>
  /** Abre (y crea si falta) la carpeta de documentos del cliente. */
  abrirCarpetaCliente(clienteId: number): Promise<void>

  /** false en el programa instalado mientras no existan las recetas reales. */
  enviosDisponibles(): Promise<boolean>
  candidatosEnvio(
    tipo: TipoEnvio,
    periodo: string
  ): Promise<{ candidatos: Candidato[]; envios: Envio[] }>
  /** No espera a que termine: la pantalla sigue el avance con avanceEnvios. */
  iniciarEnvios(op: {
    tipo: TipoEnvio
    periodo: string
    clienteIds: number[]
    soloProbar: boolean
  }): Promise<void>
  avanceEnvios(): Promise<Avance>
  cancelarEnvios(): Promise<void>
  abrirComprobante(envioId: number): Promise<void>

  estadoBloqueo(): Promise<{ activo: boolean; bloqueado: boolean }>
  /**
   * Acepta la clave o el código de recuperación. conCodigo = entró con el código y debe poner
   * una clave nueva. codigoNuevo = se creó un código de recuperación que hay que mostrar.
   */
  desbloquear(
    clave: string
  ): Promise<{ ok: boolean; conCodigo: boolean; codigoNuevo: string | null }>
  /**
   * Pone, cambia o quita (nueva = null) la clave que cifra los datos. Devuelve el código de
   * recuperación cuando se crea uno nuevo.
   */
  definirBloqueo(actual: string, nueva: string | null): Promise<string | null>
  bloquearAhora(): Promise<void>

  ventanaMinimizar(): Promise<void>
  /** Agranda o achica la ventana. Devuelve true si quedó agrandada. */
  ventanaAgrandar(): Promise<boolean>
  ventanaCerrar(): Promise<void>
}

export const METODOS_API: (keyof Api)[] = [
  'listarClientes',
  'obtenerCliente',
  'guardarCliente',
  'archivarCliente',
  'listarClaves',
  'guardarClave',
  'verClave',
  'borrarClave',
  'clavesOficina',
  'guardarClaveOficina',
  'reglas',
  'guardarRegla',
  'feriados',
  'guardarFeriado',
  'borrarFeriado',
  'plantillas',
  'guardarPlantilla',
  'borrarPlantilla',
  'panelHoy',
  'tareasCliente',
  'marcarTarea',
  'ajustes',
  'guardarNombreUsuaria',
  'elegirExcel',
  'importarClientes',
  'guardarPlantillaExcel',
  'exportarCartera',
  'importarCartera',
  'listarRespaldos',
  'respaldarAhora',
  'restaurarRespaldo',
  'elegirCarpetaRespaldo',
  'abrirCarpetaRespaldos',
  'recordatorios',
  'guardarRecordatorio',
  'marcarRecordatorio',
  'borrarRecordatorio',
  'exportarEstadoMes',
  'cobranza',
  'marcarCobro',
  'saldarDeuda',
  'indicadores',
  'historialCliente',
  'reajustarHonorarios',
  'exportarCobranza',
  'abrirCarpetaCliente',
  'enviosDisponibles',
  'candidatosEnvio',
  'iniciarEnvios',
  'avanceEnvios',
  'cancelarEnvios',
  'abrirComprobante',
  'estadoBloqueo',
  'desbloquear',
  'definirBloqueo',
  'bloquearAhora',
  'ventanaMinimizar',
  'ventanaAgrandar',
  'ventanaCerrar'
]

/** Respuesta que viaja por IPC: así los errores llegan con su mensaje limpio. */
export type Respuesta<T> = { ok: true; valor: T } | { ok: false; error: string }
