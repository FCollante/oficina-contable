import { app, dialog, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import type { Api } from '../shared/api'
import type { Base } from './db/conexion'
import type { Repositorio } from './db/repositorio'
import { ErrorUsuaria } from './errores'
import { registrar } from './log'
import { listarRespaldos, respaldar, respaldarSiCorresponde, restaurarSeguro } from './respaldo'
import { existsSync, readFileSync, writeFileSync } from 'fs'

export function carpetaRespaldosPorDefecto(): string {
  return join(app.getPath('documents'), 'Oficina Contable - Respaldos')
}

export function carpetaRespaldos(repo: Repositorio): string {
  return repo.ajuste('carpetaRespaldo') || carpetaRespaldosPorDefecto()
}

/** La carpeta elegida también se anota fuera de la base, para poder recuperar si la base se daña. */
const archivoCarpeta = (): string => join(app.getPath('userData'), 'carpeta-respaldos.txt')

/** Carpetas donde buscar respaldos al recuperar una base dañada. */
export function carpetasParaRecuperar(): string[] {
  const carpetas = [carpetaRespaldosPorDefecto()]
  try {
    if (existsSync(archivoCarpeta()))
      carpetas.unshift(readFileSync(archivoCarpeta(), 'utf-8').trim())
  } catch (e) {
    registrar('error', 'No pude leer la carpeta de respaldos anotada', e)
  }
  return carpetas.filter(Boolean)
}

/** Respalda al abrir y revisa cada hora mientras el programa está abierto. */
export function iniciarRespaldoAutomatico(repo: Repositorio, base: Base): void {
  // Con los datos cifrados no sirve comparar archivos (cada guardado sale distinto):
  // se lleva la cuenta de los cambios que ya quedaron en un respaldo.
  let respaldado = base.cambios()
  const revisar = (): void => {
    try {
      base.guardar()
      const cambios = base.cambios()
      const hecho = respaldarSiCorresponde(base.ruta!, carpetaRespaldos(repo), new Date(), 60)
      if (hecho) {
        respaldado = cambios
        registrar('info', `Respaldo automático: ${hecho}`)
      }
    } catch (e) {
      registrar('error', 'Falló el respaldo automático', e)
    }
  }
  revisar()
  setInterval(revisar, 60 * 60 * 1000)
  // Al cerrar se guarda otra copia si algo cambió, para no perder el trabajo del día.
  app.on('before-quit', () => {
    try {
      if (base.cambios() === respaldado) return
      base.guardar()
      const hecho = respaldar(base.ruta!, carpetaRespaldos(repo), new Date(), 60)
      registrar('info', `Respaldo al cerrar: ${hecho}`)
    } catch (e) {
      registrar('error', 'Falló el respaldo al cerrar', e)
    }
  })
}

/** `corriendo`: si hay un envío en curso (restaurar en medio de uno perdería su registro). */
export function crearApiRespaldos(
  repo: Repositorio,
  base: Base,
  corriendo: () => boolean
): Partial<Api> {
  return {
    listarRespaldos: async () => listarRespaldos(carpetaRespaldos(repo)),
    respaldarAhora: async () => {
      base.guardar()
      try {
        return respaldar(base.ruta!, carpetaRespaldos(repo), new Date(), 60)
      } catch (e) {
        registrar('error', 'Falló respaldar ahora', e)
        throw new ErrorUsuaria(
          'No pude guardar el respaldo en esa carpeta. Si es un pendrive, revisa que esté conectado.'
        )
      }
    },
    restaurarRespaldo: async (ruta) => {
      if (corriendo())
        throw new ErrorUsuaria(
          'Hay un envío en curso. Espera a que termine o cancélalo antes de restaurar.'
        )
      if (!listarRespaldos(carpetaRespaldos(repo)).some((r) => r.ruta === ruta))
        throw new ErrorUsuaria('Ese respaldo ya no está en la carpeta de respaldos.')
      try {
        restaurarSeguro(base, ruta, new Date())
      } catch (e) {
        registrar('error', 'Falló restaurar', e)
        throw new ErrorUsuaria(
          'No pude restaurar esa copia. Tus datos actuales siguen igual. Si la carpeta está en un pendrive u OneDrive, revisa que esté disponible.'
        )
      }
      registrar('info', `Restaurado respaldo ${ruta}`)
      setTimeout(() => {
        app.relaunch()
        app.exit(0)
      }, 300)
    },
    elegirCarpetaRespaldo: async () => {
      const ventana = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
      const r = await dialog.showOpenDialog(ventana, {
        title: 'Elige dónde guardar los respaldos',
        defaultPath: carpetaRespaldos(repo),
        properties: ['openDirectory', 'createDirectory']
      })
      if (r.canceled || r.filePaths.length === 0) return null
      repo.guardarAjuste('carpetaRespaldo', r.filePaths[0])
      try {
        writeFileSync(archivoCarpeta(), r.filePaths[0], 'utf-8')
      } catch (e) {
        registrar('error', 'No pude anotar la carpeta de respaldos', e)
      }
      return r.filePaths[0]
    },
    abrirCarpetaRespaldos: async () => {
      const carpeta = carpetaRespaldos(repo)
      const { mkdirSync } = await import('fs')
      mkdirSync(carpeta, { recursive: true })
      await shell.openPath(carpeta)
    }
  }
}
