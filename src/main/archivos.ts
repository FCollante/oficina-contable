import { app, dialog, BrowserWindow } from 'electron'
import { basename, join } from 'path'
import type { Api } from '../shared/api'
import { mezclarCartera } from '../shared/importar'
import { validarRut } from '../shared/rut'
import type { Repositorio } from './db/repositorio'
import { escribirCartera, generarPlantilla, leerCartera, leerExcel } from './excel'
import { ErrorUsuaria } from './errores'

function ventana(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
}

/** Partes de la API que abren cuadros de Windows para elegir o guardar archivos. */
export function crearApiArchivos(repo: Repositorio): Partial<Api> {
  return {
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
