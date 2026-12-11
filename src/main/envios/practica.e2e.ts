// Prueba de punta a punta contra el sitio de práctica: abre Edge de verdad (visible) y recorre
// 4 empresas inventadas. No es parte de `npm test`; se corre con `npm run prueba:envios`.
import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { createServer, type Server } from 'http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, normalize, sep } from 'path'
import { fileURLToPath } from 'url'
import { abrirBase } from '../db/conexion'
import { Repositorio } from '../db/repositorio'
import { clienteVacio, type ClienteNuevo } from '../../shared/tipos'
import { crearCola } from './cola'
import { abrirNavegador } from './navegador'
import { recetasDePractica } from './recetas/practica'

const PERIODO = '2026-11'
const SITIO = fileURLToPath(new URL('../../../resources/practica/', import.meta.url))

let servidor: Server
let urlBase: string
let temporal: string

beforeAll(async () => {
  temporal = mkdtempSync(join(tmpdir(), 'oc-envios-'))
  servidor = createServer((pedido, respuesta) => {
    const nombre = decodeURIComponent(new URL(pedido.url ?? '/', 'http://x').pathname).slice(1)
    const ruta = normalize(join(SITIO, nombre))
    if (!ruta.startsWith(SITIO.replace(/[\\/]$/, '') + sep) || !existsSync(ruta)) {
      respuesta.writeHead(404).end()
      return
    }
    respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    respuesta.end(readFileSync(ruta))
  })
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo))
  const direccion = servidor.address()
  if (!direccion || typeof direccion === 'string') throw new Error('sin puerto')
  urlBase = `http://127.0.0.1:${direccion.port}`
})

afterAll(async () => {
  await new Promise<void>((listo) => servidor.close(() => listo()))
  rmSync(temporal, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
})

describe('envío del LRE contra el sitio de práctica', () => {
  it('recorre las 4 empresas y deja enviado, detenido, ya_estaba y revisar', async () => {
    const repo = new Repositorio(await abrirBase(null))
    function empresa(nombre: string, cambios: Partial<ClienteNuevo>): number {
      return repo.guardarCliente({
        ...clienteVacio(),
        nombre,
        servicios: ['remuneraciones'],
        tieneTrabajadores: true,
        nTrabajadores: 6,
        ...cambios
      })
    }
    const ids = [
      empresa('Ferretería Inventada', { rut: '76.086.428-5' }),
      empresa('Panadería Sin Libro', { rut: '99.999.999-9' }),
      empresa('Botillería Ya Declarada', { rut: '77.777.777-7', notas: 'práctica: ya=1' }),
      empresa('Taller Se Cae', { rut: '88.888.888-8', notas: 'práctica: cae=1' })
    ]
    repo.asegurarTareas(PERIODO)

    const cola = crearCola({
      repo,
      recetas: recetasDePractica(urlBase),
      abrirNavegador: () => abrirNavegador(join(temporal, 'perfil')),
      carpetaDe: (cliente, periodo) => {
        const carpeta = join(temporal, 'clientes', cliente.nombre, periodo)
        mkdirSync(carpeta, { recursive: true })
        return carpeta
      },
      leerArchivo: (ruta) => readFileSync(ruta),
      quien: () => 'Prueba',
      pausa: async () => {}
    })
    await cola.iniciar({ tipo: 'LRE', periodo: PERIODO, clienteIds: ids, soloProbar: false })

    const esperados = ['enviado', 'detenido', 'ya_estaba', 'revisar']
    const envios = cola.avance().envios
    const bien = envios.filter((e, i) => e.estado === esperados[i]).length
    console.log(
      [
        ...envios.map((e) => `${e.estado}: ${e.motivo}`),
        `${bien === 4 ? 'OK' : 'FALLA'} ${bien}/4`
      ].join('\n')
    )
    expect(envios.map((e) => e.estado)).toEqual(esperados)
    expect(envios[0]).toMatchObject({ idSitio: '43', trabajadores: 3, estadoSitio: 'en_proceso' })
    expect(envios[0].comprobante).toMatch(/\.png$/)
    expect(existsSync(envios[0].comprobante)).toBe(true)
    expect(envios[2].estadoSitio).toBe('declarado')
  })
})
