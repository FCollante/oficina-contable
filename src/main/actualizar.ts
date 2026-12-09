import { app, dialog, BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { registrar } from './log'

/** Busca versiones nuevas en GitHub al abrir. Si hay una, la baja sola y se instala al cerrar el programa. */
export function revisarActualizaciones(): void {
  if (!app.isPackaged || process.env['OFICINA_CONTABLE_DATOS']) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = null

  autoUpdater.on('error', (e) => registrar('error', 'Error al buscar actualizaciones', e))
  autoUpdater.on('update-downloaded', async (info) => {
    registrar('info', `Actualización ${info.version} descargada`)
    const ventana = BrowserWindow.getAllWindows()[0]
    const opciones = {
      type: 'info' as const,
      title: 'Versión nueva',
      message: `Hay una versión nueva de Oficina Contable (${info.version}).`,
      detail:
        'Se va a instalar sola cuando cierres el programa. Si quieres, puedes reiniciarlo ahora.',
      buttons: ['Seguir trabajando', 'Reiniciar ahora'],
      defaultId: 0,
      cancelId: 0
    }
    const r = ventana
      ? await dialog.showMessageBox(ventana, opciones)
      : await dialog.showMessageBox(opciones)
    if (r.response === 1) autoUpdater.quitAndInstall()
  })

  autoUpdater
    .checkForUpdates()
    .catch((e) => registrar('error', 'No se pudo revisar actualizaciones', e))
}
