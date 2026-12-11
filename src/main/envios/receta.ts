import type { Cliente } from '../../shared/tipos'
import type { EstadoSitio } from '../../shared/envios'

/** Falla esperable de una receta. El mensaje se le muestra a ella tal cual. */
export class ErrorReceta extends Error {}

export interface Contexto {
  cliente: Cliente
  periodo: string
  /** Carpeta del cliente para ese mes; ya existe. */
  carpeta: string
  soloProbar: boolean
  /** Página del navegador. `unknown` aquí para que la cola se pruebe sin navegador; las recetas la reciben tipada. */
  pagina: unknown
  /** La receta lo llama justo antes del clic que envía. Desde ahí un fallo es "revisar". */
  voyAEnviar(): void
}

export interface RecetaExportar {
  /** Devuelve la ruta del archivo exportado. */
  exportar(ctx: Contexto): Promise<string>
}

export interface Subida {
  idSitio: string
  trabajadores: number
  comprobante: string
}

export interface RecetaSubir {
  estadoDelMes(ctx: Contexto): Promise<EstadoSitio>
  /**
   * Con ctx.soloProbar llega hasta antes del clic final y devuelve null.
   *
   * Justo antes de llamar a ctx.voyAEnviar(), la receta vuelve a mirar en la página que el mes
   * siga diciendo que no está declarado. Si dice otra cosa, lanza ErrorReceta y no envía.
   */
  subir(ctx: Contexto, archivo: string): Promise<Subida | null>
}
