import type { Cliente, Tarea } from './tipos'

export type TipoEnvio = 'LRE'

export type EstadoEnvio =
  'en_espera' | 'en_curso' | 'enviado' | 'ya_estaba' | 'detenido' | 'revisar' | 'probado'

/** Lo que dice el sitio sobre el mes. */
export type EstadoSitio = 'sin_declarar' | 'en_proceso' | 'declarado' | 'con_observaciones'

export interface Envio {
  id: number
  clienteId: number
  tipo: TipoEnvio
  periodo: string // 'YYYY-MM'
  estado: EstadoEnvio
  motivo: string
  archivo: string // ruta, '' si no hay
  comprobante: string // ruta, '' si no hay
  idSitio: string
  trabajadores: number
  estadoSitio: EstadoSitio | null
  actualizadoEn: string
}

export interface Candidato {
  clienteId: number
  nombre: string
  rut: string
  nTrabajadores: number
  marcadoAMano: boolean
}

export const NOMBRE_ESTADO_ENVIO: Record<EstadoEnvio, string> = {
  en_espera: 'En espera',
  en_curso: 'En curso',
  enviado: 'Enviado',
  ya_estaba: 'Ya estaba cargado',
  detenido: 'Detenido',
  revisar: 'Revisar en la DT',
  probado: 'Probado sin enviar'
}

/** Clientes activos con una tarea del período cuya obligación es `tipo`. */
export function candidatos(clientes: Cliente[], tareas: Tarea[], tipo: TipoEnvio): Candidato[] {
  const resultado: Candidato[] = []
  for (const c of clientes) {
    if (c.archivado) continue
    const t = tareas.find((x) => x.clienteId === c.id && x.obligacion === tipo)
    if (!t) continue
    resultado.push({
      clienteId: c.id,
      nombre: c.nombre,
      rut: c.rut,
      nTrabajadores: c.nTrabajadores,
      marcadoAMano: t.hechoEn !== null
    })
  }
  return resultado.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

/** Estados que no admiten un nuevo intento: enviado, ya_estaba, revisar (y en_curso). */
export function sePuedeReintentar(estado: EstadoEnvio): boolean {
  return estado === 'detenido' || estado === 'probado' || estado === 'en_espera'
}
