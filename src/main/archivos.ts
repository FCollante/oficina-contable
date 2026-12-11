import { app, dialog, shell, BrowserWindow } from 'electron'
import { existsSync, mkdirSync } from 'fs'
import { basename, join } from 'path'
import type { Api } from '../shared/api'
import { mezclarCartera } from '../shared/importar'
import { validarRut } from '../shared/rut'
import type { Repositorio } from './db/repositorio'
import { nombreCarpetaCliente } from '../shared/carpetas'
import {
  escribirCartera,
  escribirCobranza,
  escribirEstadoMes,
  generarPlantilla,
  leerCartera,
  leerExcel
} from './excel'
import type { PanelHoy } from '../shared/panel'
import { nombrePeriodo } from '../shared/fechas'
import { NOMBRE_ESTADO } from '../shared/tipos'
import { ErrorUsuaria } from './errores'

function ventana(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

const fechaCorta = (f: string): string => f.split('-').reverse().join('-')

/** Guarda en Excel el estado del mes que muestra la pantalla Hoy. */
export function crearExportarEstado(panelHoy: () => Promise<PanelHoy>): Api['exportarEstadoMes'] {
  return async () => {
    const panel = await panelHoy()
    const periodo = nombrePeriodo(panel.periodo)
    const r = await dialog.showSaveDialog(ventana()!, {
      title: 'Guardar estado del mes',
      defaultPath: join(app.getPath('documents'), `Estado ${periodo}.xlsx`),
      filters: [{ name: 'Excel', extensions: ['xlsx'] }]
    })
    if (r.canceled || !r.filePath) return false
    try {
      await escribirEstadoMes(
        r.filePath,
        periodo,
        panel.filas.map((f) => ({
          cliente: f.cliente.nombre,
          rut: f.cliente.rut,
          estado: NOMBRE_ESTADO[f.estado],
          hechos: f.total - f.pendientes,
          total: f.total,
          proximo: f.proximo ? `${f.proximo.nombre}: ${fechaCorta(f.proximo.fecha)}` : '',
          pendientes: f.tareas
            .filter((t) => !t.hechoEn)
            .map((t) => t.nombre)
            .join('; ')
        }))
      )
    } catch {
      throw new ErrorUsuaria(
        'No pude guardar el Excel. Si tienes abierto un archivo con ese nombre, ciérralo y prueba de nuevo.'
      )
    }
    return true
  }
}

/** Guarda en Excel la cobranza de un mes. */
export function crearExportarCobranza(cobranza: Api['cobranza']): Api['exportarCobranza'] {
  return async (periodo) => {
    const datos = await cobranza(periodo)
    const nombre = nombrePeriodo(periodo)
    const r = await dialog.showSaveDialog(ventana()!, {
      title: 'Guardar cobranza del mes',
      defaultPath: join(app.getPath('documents'), `Cobranza ${nombre}.xlsx`),
      filters: [{ name: 'Excel', extensions: ['xlsx'] }]
    })
    if (r.canceled || !r.filePath) return false
    try {
      await escribirCobranza(r.filePath, nombre, datos.filas)
    } catch {
      throw new ErrorUsuaria(
        'No pude guardar el Excel. Si tienes abierto un archivo con ese nombre, ciérralo y prueba de nuevo.'
      )
    }
    return true
  }
}

/** Carpeta de documentos del cliente; la crea si falta. */
export function carpetaCliente(repo: Repositorio, clienteId: number): string {
  const cliente = repo.obtenerCliente(clienteId)
  if (!cliente) throw new ErrorUsuaria('Ese cliente ya no existe.')
  // La carpeta se recuerda: si después se cambia el nombre del cliente, sigue siendo la misma.
  const clave = `carpetaCliente:${clienteId}`
  let carpeta = repo.ajuste(clave)
  if (!carpeta || !existsSync(carpeta)) {
    carpeta = join(
      app.getPath('documents'),
      'Oficina Contable - Clientes',
      nombreCarpetaCliente(cliente.nombre, cliente.rut)
    )
    mkdirSync(carpeta, { recursive: true })
    repo.guardarAjuste(clave, carpeta)
  }
  return carpeta
}

/** Partes de la API que abren cuadros de Windows para elegir o guardar archivos. */
export function crearApiArchivos(repo: Repositorio): Partial<Api> {
  return {
    abrirCarpetaCliente: async (clienteId) => {
      const carpeta = carpetaCliente(repo, clienteId)
      const error = await shell.openPath(carpeta)
      if (error) throw new ErrorUsuaria('No pude abrir la carpeta del cliente.')
    },
    elegirExcel: async () => {
      const r = await dialog.showOpenDialog(ventana()!, {
        title: 'Elige el Excel con tus clientes',
        filters: [{ name: 'Excel', extensions: ['xlsx', 'csv'] }],
        properties: ['openFile']
      })
      if (r.canceled || r.filePaths.length === 0) return null
      const ruta = r.filePaths[0]
      try {
        const leido = await leerExcel(ruta)
        return { nombreArchivo: basename(ruta), ...leido }
      } catch {
        throw new ErrorUsuaria(
          'No pude leer ese archivo. Si es un Excel antiguo (.xls), ábrelo en Excel y guárdalo como "Libro de Excel (.xlsx)".'
        )
      }
    },
    importarClientes: async (clientes) => {
      let guardados = 0
      for (const c of clientes) {
        if (
          !c.nombre.trim() ||
          (c.rut && !validarRut(c.rut)) ||
          (c.rut && repo.buscarPorRut(c.rut))
        )
          continue
        repo.guardarCliente({ ...c, id: undefined })
        guardados++
      }
      return guardados
    },
    guardarPlantillaExcel: async () => {
      const r = await dialog.showSaveDialog(ventana()!, {
        title: 'Guardar plantilla de clientes',
        defaultPath: join(app.getPath('documents'), 'Plantilla clientes.xlsx'),
        filters: [{ name: 'Excel', extensions: ['xlsx'] }]
      })
      if (r.canceled || !r.filePath) return false
      await generarPlantilla(r.filePath)
      return true
    },
    exportarCartera: async () => {
      const r = await dialog.showSaveDialog(ventana()!, {
        title: 'Guardar cartera de clientes',
        defaultPath: join(app.getPath('documents'), 'Cartera de clientes.oficina.json'),
        filters: [{ name: 'Cartera de clientes', extensions: ['json'] }]
      })
      if (r.canceled || !r.filePath) return false
      await escribirCartera(r.filePath, repo.listarClientes(true))
      return true
    },
    importarCartera: async () => {
      const r = await dialog.showOpenDialog(ventana()!, {
        title: 'Elige la cartera de clientes',
        filters: [{ name: 'Cartera de clientes', extensions: ['json'] }],
        properties: ['openFile']
      })
      if (r.canceled || r.filePaths.length === 0) return null
      const entrantes = await leerCartera(r.filePaths[0])
      const { nuevos, actualizados } = mezclarCartera(repo.listarClientes(true), entrantes)
      for (const c of [...nuevos, ...actualizados]) repo.guardarCliente(c)
      return { nuevos: nuevos.length, actualizados: actualizados.length }
    }
  }
}
