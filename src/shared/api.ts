import type { Feriado } from './feriados'
import type { PanelHoy } from './panel'
import type { Cliente, ClienteNuevo, PasoPlantilla, Recordatorio, Regla, Tarea } from './tipos'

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
  'exportarEstadoMes'
]

/** Respuesta que viaja por IPC: así los errores llegan con su mensaje limpio. */
export type Respuesta<T> = { ok: true; valor: T } | { ok: false; error: string }
