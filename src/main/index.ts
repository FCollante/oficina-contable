import { app, shell, BrowserWindow, dialog, Notification } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { crearApi, hoyLocal, registrarIpc } from './ipc'
import { bajarIndicadores } from './indicadores'
import type { Api, Indicadores } from '../shared/api'
import {
  carpetaCliente,
  crearApiArchivos,
  crearExportarCobranza,
  crearExportarEstado
} from './archivos'
import { mkdirSync, readFileSync } from 'fs'
import { crearCola, type Cola } from './envios/cola'
import { abrirNavegador } from './envios/navegador'
import { recetasDePractica } from './envios/recetas/practica'
import { conGuardado, crearApiEnvios, enModoPractica, servirPractica } from './envios/api-envios'
import type { Repositorio } from './db/repositorio'
import type { Base } from './db/conexion'
import { crearSesion } from './sesion'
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
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // En el programa instalado no se pueden abrir las herramientas de desarrollo.
      devTools: !app.isPackaged
    }
  })

  ventana.on('ready-to-show', () => {
    ventana.maximize()
    ventana.show()
  })

  // La ventana solo muestra el programa: no puede navegar a ninguna otra página.
  ventana.webContents.on('will-navigate', (evento) => evento.preventDefault())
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

/** Pausa entre una empresa y la siguiente, para no apurar a los sitios. */
const PAUSA_ENTRE_EMPRESAS_MS = 2000

/** La cola de envíos con las recetas de `urlRecetas` (por ahora solo el sitio de práctica). */
function crearColaEnvios(repo: Repositorio, base: Base, urlRecetas: string): Cola {
  return crearCola({
    repo: conGuardado(repo, () => base.guardarSiCambio()),
    recetas: recetasDePractica(urlRecetas),
    abrirNavegador: () => abrirNavegador(join(app.getPath('userData'), 'navegador')),
    carpetaDe: (cliente, periodo) => {
      const carpeta = join(carpetaCliente(repo, cliente.id), periodo, 'LRE')
      mkdirSync(carpeta, { recursive: true })
      return carpeta
    },
    leerArchivo: (ruta) => readFileSync(ruta),
    quien: () => repo.ajuste('nombreUsuaria') || 'Oficina',
    pausa: () => new Promise((listo) => setTimeout(listo, PAUSA_ENTRE_EMPRESAS_MS))
  })
}

async function iniciar(): Promise<void> {
  const carpetaDatos = app.getPath('userData')
  iniciarRegistro(join(carpetaDatos, 'registro.log'))
  registrar('info', `Inicio versión ${app.getVersion()}`)

  const laVentana = (): BrowserWindow | undefined => BrowserWindow.getAllWindows()[0]
  /** Lo que depende de los datos. Queda vacío hasta que se abren (con la clave, si la hay). */
  let apiDatos: Api | null = null
  let guardarSiCambio = (): void => undefined
  let avisoPendiente: string | null | undefined

  // Sin recetas reales todavía: los envíos solo existen en modo práctica, contra un sitio local.
  const urlPractica = enModoPractica()
    ? (await servirPractica(join(__dirname, '../../resources/practica'))).url
    : null
  /** Una sola cola por programa: ella es la que impide dos corridas a la vez. */
  let cola: Cola | null = null

  const sesion = crearSesion({
    ruta: join(carpetaDatos, 'datos.sqlite'),
    carpetas: (repo) => [
      ...new Set([...(repo ? [carpetaRespaldos(repo)] : []), ...carpetasParaRecuperar()])
    ],
    alAbrir: ({ base, repo }) => {
      // Si los datos se vuelven a abrir con una corrida viva, se sigue con esa misma cola y sus
      // filas en curso no se tocan.
      if (!cola?.avance().corriendo) {
        // Lo que quedó a medias la última vez (se cortó la luz, se cerró el programa).
        if (repo.cerrarHuerfanos() > 0) base.guardarSiCambio()
        cola = urlPractica ? crearColaEnvios(repo, base, urlPractica) : null
      }
      const api = crearApi(repo, {
        ...crearApiArchivos(repo),
        ...crearApiRespaldos(repo, base, () => cola?.avance().corriendo ?? false),
        ...crearApiEnvios({
          repo,
          cola,
          abrirRuta: (ruta) => shell.openPath(ruta),
          hoyDe: hoyLocal
        })
      })
      api.exportarEstadoMes = crearExportarEstado(() => api.panelHoy())
      api.exportarCobranza = crearExportarCobranza((periodo) => api.cobranza(periodo))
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
      apiDatos = api
      guardarSiCambio = () => base.guardarSiCambio()
      if (base.recuperacion) avisoPendiente = base.recuperacion.desde
      iniciarRespaldoAutomatico(repo, base)

      // Aviso de Windows una vez al día con lo que vence pronto y los recordatorios de hoy.
      const avisar = async (): Promise<void> => {
        try {
          const hoy = hoyLocal()
          if (sesion.estado().bloqueado || !Notification.isSupported()) return
          if (repo.ajuste('avisoDia') === hoy) return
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
      if (!process.env['OFICINA_CONTABLE_DATOS']) {
        setTimeout(avisar, 8000)
        // Si el programa queda abierto varios días, vuelve a avisar cada mañana.
        setInterval(avisar, 60 * 60 * 1000)
      }
    }
  })

  // Lo que funciona siempre, con o sin los datos abiertos: la ventana y la clave.
  let fallos = 0
  const portero: Partial<Api> = {
    ventanaMinimizar: async () => laVentana()?.minimize(),
    ventanaAgrandar: async () => {
      const v = laVentana()
      if (!v) return false
      if (v.isMaximized()) v.unmaximize()
      else v.maximize()
      return v.isMaximized()
    },
    ventanaCerrar: async () => laVentana()?.close(),
    estadoBloqueo: async () => sesion.estado(),
    desbloquear: async (clave) => {
      const r = await sesion.desbloquear(clave)
      if (r.ok) {
        fallos = 0
        if (avisoPendiente !== undefined) {
          avisarRecuperacion(avisoPendiente)
          avisoPendiente = undefined
        }
        return r
      }
      // Cada intento fallido espera más, para que no se pueda probar claves a toda velocidad.
      fallos++
      await new Promise((listo) => setTimeout(listo, Math.min(700 * fallos, 15000)))
      return r
    },
    definirBloqueo: async (actual, nueva) => sesion.definirClave(actual, nueva),
    bloquearAhora: async () => sesion.bloquear()
  }

  await sesion.iniciar()
  registrarIpc(
    () => ({ ...(apiDatos ?? {}), ...portero }),
    () => guardarSiCambio(),
    sesion.permite
  )

  crearVentana()
  if (avisoPendiente !== undefined) {
    avisarRecuperacion(avisoPendiente)
    avisoPendiente = undefined
  }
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
