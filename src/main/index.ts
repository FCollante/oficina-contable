import { app, shell, BrowserWindow, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { abrirBase } from './db/conexion'
import { Repositorio } from './db/repositorio'
import { crearApi, registrarIpc } from './ipc'
import { crearApiArchivos } from './archivos'
import { crearApiRespaldos, iniciarRespaldoAutomatico, carpetaRespaldos } from './respaldos-app'
import { iniciarRegistro, registrar } from './log'
import { revisarActualizaciones } from './actualizar'

function crearVentana(): void {
  const ventana = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1000,
    minHeight: 680,
    show: false,
    title: 'Oficina Contable',
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  ventana.on('ready-to-show', () => {
    ventana.maximize()
    ventana.show()
  })

  ventana.webContents.setWindowOpenHandler((details) => {
    if (details.url.startsWith('https://') || details.url.startsWith('mailto:'))
      shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    ventana.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    ventana.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

async function iniciar(): Promise<void> {
  const carpetaDatos = app.getPath('userData')
  iniciarRegistro(join(carpetaDatos, 'registro.log'))
  registrar('info', `Inicio versión ${app.getVersion()}`)

  const base = await abrirBase(join(carpetaDatos, 'datos.sqlite'))
  const repo = new Repositorio(base)
  const api = crearApi(repo, { ...crearApiArchivos(repo), ...crearApiRespaldos(repo, base) })
  const ajustes = api.ajustes
  api.ajustes = async () => ({ ...(await ajustes()), carpetaRespaldo: carpetaRespaldos(repo) })
  registrarIpc(api, () => base.guardar())

  crearVentana()
  iniciarRespaldoAutomatico(repo, base)
  revisarActualizaciones()
}

// Para pruebas: permite usar otra carpeta de datos sin tocar la real.
if (process.env['OFICINA_CONTABLE_DATOS']) {
  app.setPath('userData', process.env['OFICINA_CONTABLE_DATOS'])
  app.setPath('documents', join(process.env['OFICINA_CONTABLE_DATOS'], 'Documentos'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const ventana = BrowserWindow.getAllWindows()[0]
    if (ventana) {
      if (ventana.isMinimized()) ventana.restore()
      ventana.focus()
    }
  })

  app.whenReady().then(async () => {
    electronApp.setAppUserModelId('cl.oficinacontable.app')
    app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))
    try {
      await iniciar()
    } catch (e) {
      registrar('error', 'No se pudo iniciar', e)
      dialog.showErrorBox(
        'Oficina Contable',
        'El programa no pudo abrir sus datos. Avísale a quien te instaló el programa.\n\n' +
          (e instanceof Error ? e.message : String(e))
      )
      app.quit()
    }
  })

  app.on('window-all-closed', () => app.quit())
}
