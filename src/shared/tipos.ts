export type Servicio = 'contabilidad' | 'remuneraciones' | 'renta' | 'auditoria'
/** Nota propia con fecha opcional ("llamar a la notaría el 15"). */
export interface Recordatorio {
  id: number
  texto: string
  fecha: string | null
  hechoEn: string | null
}

/** Honorario de un cliente en un mes ("2026-12"). */
export interface Cobro {
  clienteId: number
  nombre: string
  rut: string
  periodo: string
  monto: number
  pagadoEn: string | null
  /** Suma de meses anteriores que siguen sin pagar. */
  deudaAnterior: number
}

export type TipoCliente = 'empresa' | 'persona_giro' | 'persona_sin_giro'

export interface Cliente {
  id: number
  nombre: string
  rut: string
  tipo: TipoCliente
  regimen: string
  rubro: string
  tieneTrabajadores: boolean
  nTrabajadores: number
  facturadorElectronico: boolean
  servicios: Servicio[]
  contactoNombre: string
  whatsapp: string
  correo: string
  honorario: number
  responsable: string
  notas: string
  archivado: boolean
}

export type ClienteNuevo = Omit<Cliente, 'id'> & { id?: number }

export type CodigoObligacion = 'F29' | 'F29_PAPEL' | 'PREVIRED' | 'LRE' | 'DJ' | 'F22' | 'BALANCE'

export interface Regla {
  codigo: CodigoObligacion
  nombre: string
  dia: number
  /** null = mensual (vence el día `dia` del mes siguiente al período) */
  mes: number | null
}

export interface PasoPlantilla {
  id: number
  servicio: Servicio
  orden: number
  nombre: string
  obligacion: CodigoObligacion | null
}

export interface Tarea {
  id: number
  clienteId: number
  /** 'YYYY-MM' para tareas mensuales, 'YYYY' para las anuales */
  periodo: string
  servicio: Servicio
  orden: number
  nombre: string
  obligacion: CodigoObligacion | null
  hechoEn: string | null
  hechoPor: string | null
}

export type Estado = 'listo' | 'atrasado' | 'en_proceso' | 'pendiente'

export const NOMBRE_ESTADO: Record<Estado, string> = {
  listo: 'Listo',
  atrasado: 'Atrasado',
  en_proceso: 'En proceso',
  pendiente: 'Pendiente'
}

export const NOMBRE_SERVICIO: Record<Servicio, string> = {
  contabilidad: 'Contabilidad mensual',
  remuneraciones: 'Remuneraciones',
  renta: 'Operación Renta y balance',
  auditoria: 'Auditoría'
}

export const NOMBRE_TIPO: Record<TipoCliente, string> = {
  empresa: 'Empresa',
  persona_giro: 'Persona con giro',
  persona_sin_giro: 'Persona sin giro'
}

export function clienteVacio(): ClienteNuevo {
  return {
    nombre: '',
    rut: '',
    tipo: 'empresa',
    regimen: '',
    rubro: '',
    tieneTrabajadores: false,
    nTrabajadores: 0,
    facturadorElectronico: true,
    servicios: ['contabilidad'],
    contactoNombre: '',
    whatsapp: '',
    correo: '',
    honorario: 0,
    responsable: '',
    notas: '',
    archivado: false
  }
}
