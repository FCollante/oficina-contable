import { app, shell, BrowserWindow, dialog, Notification } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { abrirBase } from './db/conexion'
import { Repositorio } from './db/repositorio'
import { crearApi, hoyLocal, registrarIpc } from './ipc'
import { bajarIndicadores } from './indicadores'
import type { Indicadores } from '../shared/api'
import { crearApiArchivos, crearExportarCobranza, crearExportarEstado } from './archivos'
import { crearBloqueo } from './bloqueo'
import { avisoDelDia } from '../shared/avisos'
import {
  crearApiRespaldos,
  iniciarRespaldoAutomatico,
  carpetaRespaldos,
  carpetasParaRecuperar
} from './respaldos-app'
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
    // Sin marco de Windows: la barra de arriba y sus botones los dibuja el programa.
    frame: false,
    backgroundColor: '#f1f4f0',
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

function avisarRecuperacion(desde: string | null): void {
  registrar('error', `Base dañada; recuperada desde ${desde ?? 'cero'}`)
  const [fecha, hora] = (desde ?? '').split(' ')
  const detalle = desde
    ? `Se recuperó la copia de respaldo del ${fecha.split('-').reverse().join('-')} a las ${hora}. Lo que hiciste después de esa hora hay que volver a anotarlo.`
    : 'No encontré copias de respaldo, así que el programa partió vacío. Si tienes una copia en otra carpeta o pendrive, ve a Ajustes → Respaldos.'
  dialog.showMessageBox({
    type: 'warning',
    title: 'Oficina Contable',
    message: 'El archivo de datos estaba dañado.',
    detail: `${detalle}

El archivo dañado quedó guardado aparte por si acaso.`,
    buttons: ['Entendido']
  })
}

async function iniciar(): Promise<void> {
  const carpetaDatos = app.getPath('userData')
  iniciarRegistro(join(carpetaDatos, 'registro.log'))
  registrar('info', `Inicio versión ${app.getVersion()}`)

  const base = await abrirBase(join(carpetaDatos, 'datos.sqlite'), carpetasParaRecuperar())
  const repo = new Repositorio(base)
  const api = crearApi(repo, { ...crearApiArchivos(repo), ...crearApiRespaldos(repo, base) })
  const laVentana = (): BrowserWindow | undefined => BrowserWindow.getAllWindows()[0]
  api.ventanaMinimizar = async () => laVentana()?.minimize()
  api.ventanaAgrandar = async () => {
    const v = laVentana()
    if (!v) return false
    if (v.isMaximized()) v.unmaximize()
    else v.maximize()
    return v.isMaximized()
  }
  api.ventanaCerrar = async () => laVentana()?.close()
  api.exportarEstadoMes = crearExportarEstado(() => api.panelHoy())
  api.exportarCobranza = crearExportarCobranza((periodo) => api.cobranza(periodo))

  // Clave para abrir el programa. Quien lo instaló puede quitarla abriéndolo con --quitar-clave.
  if (process.argv.includes('--quitar-clave')) repo.guardarAjuste('bloqueo', '')
  const bloqueo = crearBloqueo(repo)
  api.estadoBloqueo = async () => bloqueo.estado()
  api.desbloquear = async (clave) => {
    if (bloqueo.desbloquear(clave)) return true
    // Pausa corta para que no se pueda probar claves a toda velocidad.
    await new Promise((listo) => setTimeout(listo, 700))
    return false
  }
  api.definirBloqueo = async (actual, nueva) => bloqueo.definir(actual, nueva)
  api.bloquearAhora = async () => bloqueo.bloquear()

  // Aviso de Windows una vez al día con lo que vence pronto y los recordatorios de hoy.
  const avisar = async (): Promise<void> => {
    try {
      const hoy = hoyLocal()
      if (repo.ajuste('avisoDia') === hoy || !Notification.isSupported()) return
      const panel = await api.panelHoy()
      const aviso = avisoDelDia(panel.vencimientos, repo.recordatorios(), hoy)
      repo.guardarAjuste('avisoDia', hoy)
      base.guardar()
      if (!aviso) return
      const n = new Notification({ title: aviso.titulo, body: aviso.cuerpo, icon })
      n.on('click', () => {
        const v = laVentana()
        if (v?.isMinimized()) v.restore()
        v?.focus()
      })
      n.show()
    } catch (e) {
      registrar('error', 'No se pudo mostrar el aviso del día', e)
    }
  }
  // Indicadores del día: se bajan una vez al día y quedan guardados por si no hay internet.
  api.indicadores = async () => {
    const hoy = hoyLocal()
    const guardado = JSON.parse(repo.ajuste('indicadores') ?? 'null') as Indicadores | null
    if (guardado?.fecha === hoy) return guardado
    const nuevos = await bajarIndicadores()
    if (!nuevos) return guardado
    const conFecha = { ...nuevos, fecha: hoy }
    repo.guardarAjuste('indicadores', JSON.stringify(conFecha))
    return conFecha
  }
  const ajustes = api.ajustes
  api.ajustes = async () => ({ ...(await ajustes()), carpetaRespaldo: carpetaRespaldos(repo) })
  registrarIpc(api, () => base.guardarSiCambio(), bloqueo.permite)

  crearVentana()
  if (base.recuperacion) avisarRecuperacion(base.recuperacion.desde)
  iniciarRespaldoAutomatico(repo, base)
  revisarActualizaciones()
  if (!process.env['OFICINA_CONTABLE_DATOS']) {
    setTimeout(avisar, 8000)
    // Si el programa queda abierto varios días, vuelve a avisar cada mañana.
    setInterval(avisar, 60 * 60 * 1000)
  }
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
