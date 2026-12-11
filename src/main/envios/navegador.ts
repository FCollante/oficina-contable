// Motor del navegador: maneja una ventana visible de Microsoft Edge con playwright-core.
// Sin imports de Electron, para poder probarlo con Node solo.
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { join } from 'path'
import { ErrorUsuaria } from '../errores'
import { ErrorReceta } from './receta'

const ESPERA_POR_DEFECTO = 20_000

/** Abre Edge visible con un perfil propio en `carpetaPerfil`. Las descargas se aceptan. */
export async function abrirNavegador(
  carpetaPerfil: string
): Promise<{ pagina: Page; cerrar(): Promise<void> }> {
  let contexto: BrowserContext
  try {
    contexto = await chromium.launchPersistentContext(carpetaPerfil, {
      channel: 'msedge',
      headless: false,
      acceptDownloads: true
    })
  } catch (error) {
    // Playwright avisa "Chromium distribution 'msedge' is not found at ..." cuando Edge no está.
    if (error instanceof Error && /msedge.*not found/is.test(error.message))
      throw new ErrorUsuaria('No encontré Microsoft Edge en este computador.')
    throw error
  }
  const pagina = contexto.pages()[0] ?? (await contexto.newPage())
  return {
    pagina,
    cerrar: () => contexto.close()
  }
}

/** Espera el texto o lanza ErrorReceta(motivo). Tiempo por defecto 20 s. */
export async function esperarTexto(
  pagina: Page,
  texto: string | RegExp,
  motivo: string,
  ms = ESPERA_POR_DEFECTO
): Promise<void> {
  try {
    await pagina.getByText(texto).first().waitFor({ state: 'visible', timeout: ms })
  } catch {
    throw new ErrorReceta(motivo)
  }
}

/** Guarda una captura PNG y devuelve la ruta. */
export async function capturar(pagina: Page, carpeta: string, nombre: string): Promise<string> {
  const ruta = join(carpeta, `${nombre}.png`)
  await pagina.screenshot({ path: ruta, fullPage: true })
  return ruta
}
