import { contextBridge, ipcRenderer } from 'electron'
import { METODOS_API, type Respuesta } from '../shared/api'

const api = Object.fromEntries(
  METODOS_API.map((metodo) => [
    metodo,
    async (...args: unknown[]) => {
      const r = (await ipcRenderer.invoke(metodo, ...args)) as Respuesta<unknown>
      if (!r.ok) throw new Error(r.error)
      return r.valor
    }
  ])
)

contextBridge.exposeInMainWorld('api', api)
