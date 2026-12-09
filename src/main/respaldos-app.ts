import { app, dialog, shell, BrowserWindow } from 'electron'
import { join } from 'path'
import type { Api } from '../shared/api'
import type { Base } from './db/conexion'
import type { Repositorio } from './db/repositorio'
import { ErrorUsuaria } from './errores'
import { registrar } from './log'
import { listarRespaldos, respaldar, respaldarSiCorresponde, restaurar } from './respaldo'

export function carpetaRespaldos(repo: Repositorio): string {
  return (
    repo.ajuste('carpetaRespaldo') || join(app.getPath('documents'), 'Oficina Contable - Respaldos')
  )
}

/** Respalda al abrir y revisa cada hora mientras el programa está abierto. */
export function iniciarRespaldoAutomatico(repo: Repositorio, base: Base): void {
  const revisar = (): void => {
    try {
      base.guardar()
      const hecho = respaldarSiCorresponde(base.ruta!, carpetaRespaldos(repo), new Date())
      if (hecho) registrar('info', `Respaldo automático: ${hecho}`)
    } catch (e) {
      registrar('error', 'Falló el respaldo automático', e)
    }
  }
  revisar()
  setInterval(revisar, 60 * 60 * 1000)
}

export function crearApiRespaldos(repo: Repositorio, base: Base): Partial<Api> {
  return {
    listarRespaldos: async () => listarRespaldos(carpetaRespaldos(repo)),
    respaldarAhora: async () => {
      base.guardar()
      try {
        return respaldar(base.ruta!, carpetaRespaldos(repo), new Date())
      } catch (e) {
        registrar('error', 'Falló respaldar ahora', e)
        throw new ErrorUsuaria(
          'No pude guardar el respaldo en esa carpeta. Si es un pendrive, revisa que esté conectado.'
        )
      }
    },
    restaurarRespaldo: async (ruta) => {
      base.guardar()
      base.bloquear()
      restaurar(ruta, base.ruta!, new Date())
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
