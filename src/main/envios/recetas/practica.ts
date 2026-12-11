// Recetas contra el sitio de práctica (resources/practica). Se portan como las reales:
// leen lo que muestra la página y guardan una captura como comprobante.
import type { Page } from 'playwright-core'
import { join } from 'path'
import { limpiarRut } from '../../../shared/rut'
import type { EstadoSitio } from '../../../shared/envios'
import { capturar, esperarTexto } from '../navegador'
import { ErrorReceta, type Contexto, type RecetaExportar, type RecetaSubir } from '../receta'

/** "76.086.428-5" → "76086428-5", como lo piden los sitios. */
function rutSinPuntos(rut: string): string {
  const limpio = limpiarRut(rut)
  return `${limpio.slice(0, -1)}-${limpio.slice(-1)}`
}

function paginaDe(ctx: Contexto): Page {
  return ctx.pagina as Page
}

function numeroEn(texto: string, patron: RegExp): string | null {
  return patron.exec(texto)?.[1] ?? null
}

export function recetasDePractica(urlBase: string): {
  exportar: RecetaExportar
  subir: RecetaSubir
} {
  function url(pagina: string, ctx: Contexto): string {
    const parametros = new URLSearchParams({
      rut: rutSinPuntos(ctx.cliente.rut),
      periodo: ctx.periodo
    })
    // Para ensayar casos en la práctica: "ya=1" o "cae=1" en las notas del cliente.
    if (pagina === 'dt.html')
      for (const [, opcion] of ctx.cliente.notas.matchAll(/\b(ya|cae)=1\b/g))
        parametros.set(opcion, '1')
    return `${urlBase}/${pagina}?${parametros}`
  }

  async function abrirDt(ctx: Contexto): Promise<Page> {
    const pagina = paginaDe(ctx)
    await pagina.goto(url('dt.html', ctx))
    await esperarTexto(
      pagina,
      /Sin Declarar|En Proceso|Con Observaciones|Declarado/,
      'No pude ver en qué estado está el mes en la DT.'
    )
    return pagina
  }

  const exportar: RecetaExportar = {
    async exportar(ctx) {
      const pagina = paginaDe(ctx)
      await pagina.goto(url('kame.html', ctx))
      const boton = pagina.getByRole('button', { name: 'Exportar LRE' })
      const sinDatos = pagina.getByText('No hay remuneraciones calculadas')
      try {
        await boton.or(sinDatos).first().waitFor({ state: 'visible', timeout: 20_000 })
      } catch {
        throw new ErrorReceta('No pude abrir el programa de remuneraciones.')
      }
      if (!(await boton.isVisible()))
        throw new ErrorReceta('El programa de remuneraciones no tiene el libro de este mes.')
      const [descarga] = await Promise.all([pagina.waitForEvent('download'), boton.click()])
      const ruta = join(ctx.carpeta, `LRE-${ctx.periodo}.csv`)
      await descarga.saveAs(ruta)
      return ruta
    }
  }

  const subir: RecetaSubir = {
    async estadoDelMes(ctx): Promise<EstadoSitio> {
      const texto = await (await abrirDt(ctx)).locator('body').innerText()
      if (/Sin Declarar/.test(texto)) return 'sin_declarar'
      if (/Con Observaciones/.test(texto)) return 'con_observaciones'
      if (/En Proceso/.test(texto)) return 'en_proceso'
      return 'declarado'
    },

    async subir(ctx, archivo) {
      const pagina = await abrirDt(ctx)
      await pagina.locator('input[type="file"]').setInputFiles(archivo)
      if (ctx.soloProbar) return null
      // Última mirada antes del clic: si el mes ya no dice "Sin Declarar", no se envía.
      if (!/Sin Declarar/.test(await pagina.locator('body').innerText()))
        throw new ErrorReceta(
          'La DT ya no dice que este mes esté sin declarar, así que no se envió.'
        )
      ctx.voyAEnviar()
      await pagina.getByRole('button', { name: 'Enviar declaración' }).click()
      await esperarTexto(
        pagina,
        'Declaración en Proceso',
        'La DT no mostró la confirmación de la declaración.'
      )
      // La captura va primero: si algo falla después, igual queda la imagen para revisar.
      const comprobante = await capturar(pagina, ctx.carpeta, `Comprobante LRE ${ctx.periodo}`)
      const texto = await pagina.locator('body').innerText()
      const idSitio = numeroEn(texto, /ID:\s*(\d+)/)
      const trabajadores = numeroEn(texto, /Trabajadores informados:\s*(\d+)/)
      if (idSitio === null || trabajadores === null)
        throw new ErrorReceta('La DT no mostró el número de la declaración.')
      return { idSitio, trabajadores: Number(trabajadores), comprobante }
    }
  }

  return { exportar, subir }
}
