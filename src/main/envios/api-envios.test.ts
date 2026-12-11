import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { abrirBase } from '../db/conexion'
import { Repositorio } from '../db/repositorio'
import { clienteVacio } from '../../shared/tipos'
import { ErrorUsuaria } from '../errores'
import type { Cola } from './cola'
import { conGuardado, crearApiEnvios, enModoPractica, servirPractica } from './api-envios'

const PERIODO = '2026-11'

let repo: Repositorio
let abiertas: string[]
let errorAlAbrir: string

/** Cola falsa: la corrida queda viva hasta que la prueba llama `terminar` o `fallar`. */
function colaFalsa(): Cola & {
  pedidos: unknown[]
  cancelaciones: number
  terminar(): void
  fallar(e: Error): void
} {
  let corriendo = false
  let fin: { listo(): void; mal(e: Error): void } | null = null
  const cola = {
    pedidos: [] as unknown[],
    cancelaciones: 0,
    async iniciar(op: unknown): Promise<void> {
      if (corriendo) throw new ErrorUsuaria('Ya hay un envío en curso.')
      corriendo = true
      cola.pedidos.push(op)
      await new Promise<void>((listo, mal) => {
        fin = { listo, mal }
      })
    },
    cancelar() {
      cola.cancelaciones++
    },
    avance() {
      return { corriendo, tipo: null, periodo: null, soloProbar: false, envios: [] }
    },
    terminar() {
      corriendo = false
      fin?.listo()
    },
    fallar(e: Error) {
      corriendo = false
      fin?.mal(e)
    }
  }
  return cola
}

function api(cola: Cola | null): ReturnType<typeof crearApiEnvios> {
  return crearApiEnvios({
    repo,
    cola,
    abrirRuta: async (ruta) => {
      abiertas.push(ruta)
      return errorAlAbrir
    }
  })
}

function empresa(nombre: string): number {
  return repo.guardarCliente({
    ...clienteVacio(),
    nombre,
    rut: '76.086.428-5',
    servicios: ['remuneraciones'],
    tieneTrabajadores: true,
    nTrabajadores: 6
  })
}

const op = (
  clienteIds: number[]
): {
  tipo: 'LRE'
  periodo: string
  clienteIds: number[]
  soloProbar: boolean
} => ({ tipo: 'LRE', periodo: PERIODO, clienteIds, soloProbar: true })

beforeEach(async () => {
  repo = new Repositorio(await abrirBase(null))
  abiertas = []
  errorAlAbrir = ''
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('crearApiEnvios', () => {
  it('candidatosEnvio con período mal escrito lanza "Ese mes no es válido."', async () => {
    for (const periodo of ['2026-13', 'noviembre', '2026-1', ''])
      await expect(api(colaFalsa()).candidatosEnvio!('LRE', periodo)).rejects.toThrow(
        new ErrorUsuaria('Ese mes no es válido.')
      )
  })

  it('candidatosEnvio crea las tareas del mes y devuelve candidatos y envíos de ese mes', async () => {
    const id = empresa('Ferretería Inventada')
    const r1 = await api(colaFalsa()).candidatosEnvio!('LRE', PERIODO)
    expect(r1.candidatos.map((c) => c.clienteId)).toEqual([id])
    expect(r1.envios).toEqual([])

    repo.prepararEnvio(id, 'LRE', PERIODO)
    repo.prepararEnvio(id, 'LRE', '2026-10')
    const r2 = await api(colaFalsa()).candidatosEnvio!('LRE', PERIODO)
    expect(r2.envios.map((e) => e.periodo)).toEqual([PERIODO])
  })

  it('iniciarEnvios con lista vacía lanza "Elige al menos una empresa."', async () => {
    const cola = colaFalsa()
    await expect(api(cola).iniciarEnvios!(op([]))).rejects.toThrow(
      new ErrorUsuaria('Elige al menos una empresa.')
    )
    expect(cola.pedidos).toEqual([])
  })

  it('iniciarEnvios rechaza un mes mal escrito o sin decir si es prueba', async () => {
    const cola = colaFalsa()
    await expect(api(cola).iniciarEnvios!({ ...op([1]), periodo: '2026-13' })).rejects.toThrow(
      'Ese mes no es válido.'
    )
    await expect(
      api(cola).iniciarEnvios!({ ...op([1]), soloProbar: undefined as unknown as boolean })
    ).rejects.toBeInstanceOf(ErrorUsuaria)
    expect(cola.pedidos).toEqual([])
  })

  it('iniciarEnvios resuelve antes de que la corrida termine', async () => {
    const cola = colaFalsa()
    await api(cola).iniciarEnvios!(op([1, 2]))
    expect(cola.pedidos).toEqual([op([1, 2])])
    expect(cola.avance().corriendo).toBe(true)
    expect((await api(cola).avanceEnvios!()).corriendo).toBe(true)
    cola.terminar()
  })

  it('iniciarEnvios con una corrida viva lanza "Ya hay un envío en curso."', async () => {
    const cola = colaFalsa()
    await api(cola).iniciarEnvios!(op([1]))
    await expect(api(cola).iniciarEnvios!(op([2]))).rejects.toThrow(
      new ErrorUsuaria('Ya hay un envío en curso.')
    )
    expect(cola.pedidos).toHaveLength(1)
    cola.terminar()
  })

  it('si la corrida falla, queda en el registro y no se pierde como promesa suelta', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const cola = colaFalsa()
    await api(cola).iniciarEnvios!(op([1]))
    cola.fallar(new Error('se cortó'))
    await new Promise((listo) => setTimeout(listo, 0))
    expect(consola).toHaveBeenCalledWith(expect.stringContaining('se cortó'))
  })

  it('cancelarEnvios le avisa a la cola', async () => {
    const cola = colaFalsa()
    await api(cola).cancelarEnvios!()
    expect(cola.cancelaciones).toBe(1)
  })

  it('enviosDisponibles es false sin OFICINA_CONTABLE_PRACTICA', async () => {
    expect(enModoPractica({})).toBe(false)
    expect(enModoPractica({ OFICINA_CONTABLE_PRACTICA: '1' })).toBe(true)
    const sinRecetas = api(enModoPractica({}) ? colaFalsa() : null)
    expect(await sinRecetas.enviosDisponibles!()).toBe(false)
    expect(await api(colaFalsa()).enviosDisponibles!()).toBe(true)
  })

  it('sin recetas no se puede iniciar y el avance dice que no corre nada', async () => {
    await expect(api(null).iniciarEnvios!(op([1]))).rejects.toThrow(
      new ErrorUsuaria('Esta opción no está disponible.')
    )
    expect(await api(null).avanceEnvios!()).toEqual({
      corriendo: false,
      tipo: null,
      periodo: null,
      soloProbar: false,
      envios: []
    })
    await api(null).cancelarEnvios!()
  })

  it('abrirComprobante abre la imagen guardada o explica por qué no puede', async () => {
    const id = empresa('Ferretería Inventada')
    const envio = repo.prepararEnvio(id, 'LRE', PERIODO)
    await expect(api(null).abrirComprobante!(envio.id)).rejects.toThrow(
      new ErrorUsuaria('Este envío no tiene comprobante guardado.')
    )
    await expect(api(null).abrirComprobante!(9999)).rejects.toBeInstanceOf(ErrorUsuaria)

    repo.actualizarEnvio(envio.id, { comprobante: 'C:/clientes/Comprobante LRE 2026-11.png' })
    await api(null).abrirComprobante!(envio.id)
    expect(abiertas).toEqual(['C:/clientes/Comprobante LRE 2026-11.png'])

    errorAlAbrir = 'Failed to open path'
    await expect(api(null).abrirComprobante!(envio.id)).rejects.toBeInstanceOf(ErrorUsuaria)
  })
})

describe('conGuardado', () => {
  it('escribe a disco cada cambio de un envío y de la tarea que marca', () => {
    let guardados = 0
    const id = empresa('Ferretería Inventada')
    repo.asegurarTareas(PERIODO)
    const r = conGuardado(repo, () => guardados++)
    const envio = r.prepararEnvio(id, 'LRE', PERIODO)
    expect(guardados).toBe(1)
    r.actualizarEnvio(envio.id, { estado: 'en_curso' })
    expect(guardados).toBe(2)
    r.marcarTareaDeObligacion(id, PERIODO, 'LRE', 'Prueba')
    expect(guardados).toBe(3)
    // Lo demás funciona igual, contra los mismos datos.
    expect(r.obtenerEnvio(envio.id)?.estado).toBe('en_curso')
    expect(repo.obtenerEnvio(envio.id)?.estado).toBe('en_curso')
    expect(r.listarClientes().map((c) => c.id)).toEqual([id])
    expect(guardados).toBe(3)
  })
})

describe('servirPractica', () => {
  it('sirve solo los archivos de la carpeta y solo en 127.0.0.1', async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'oc-practica-'))
    writeFileSync(join(carpeta, 'dt.html'), '<p>Sin Declarar</p>')
    const sitio = await servirPractica(carpeta)
    try {
      expect(sitio.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
      const bien = await fetch(`${sitio.url}/dt.html?rut=1-9`)
      expect(bien.status).toBe(200)
      expect(await bien.text()).toBe('<p>Sin Declarar</p>')
      expect((await fetch(`${sitio.url}/no-existe.html`)).status).toBe(404)
      expect((await fetch(`${sitio.url}/..%2f..%2fwindows%2fwin.ini`)).status).toBe(404)
    } finally {
      await sitio.cerrar()
      rmSync(carpeta, { recursive: true, force: true })
    }
  })
})
