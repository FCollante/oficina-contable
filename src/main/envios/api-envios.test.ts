import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { abrirBase } from '../db/conexion'
import { Repositorio } from '../db/repositorio'
import { clienteVacio } from '../../shared/tipos'
import { ErrorUsuaria } from '../errores'
import { crearCola, type Cola } from './cola'
import { conGuardado, crearApiEnvios, enModoPractica, servirPractica } from './api-envios'

const PERIODO = '2026-11'
/** Con este día, el mes de trabajo (el que ya crea Hoy) es PERIODO. */
const HOY = '2026-12-10'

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
    },
    hoyDe: () => HOY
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

  it('candidatosEnvio del mes de trabajo lista candidatos en una base nueva y los envíos de ese mes', async () => {
    const id = empresa('Ferretería Inventada')
    const r1 = await api(colaFalsa()).candidatosEnvio!('LRE', PERIODO)
    expect(r1.candidatos.map((c) => c.clienteId)).toEqual([id])
    expect(r1.envios).toEqual([])

    repo.prepararEnvio(id, 'LRE', PERIODO)
    repo.prepararEnvio(id, 'LRE', '2026-10')
    const r2 = await api(colaFalsa()).candidatosEnvio!('LRE', PERIODO)
    expect(r2.envios.map((e) => e.periodo)).toEqual([PERIODO])
  })

  it('mirar un mes anterior no crea ni borra tareas', async () => {
    const id = empresa('Ferretería Inventada')
    const r = await api(colaFalsa()).candidatosEnvio!('LRE', '2025-06')
    expect(r.candidatos).toEqual([])
    expect(repo.tareasDe('2025-06')).toEqual([])

    // Un mes que ya tiene tareas se lee tal cual, sin tocarlas.
    repo.asegurarTareas('2026-10')
    const antes = repo.tareasDe('2026-10')
    repo.guardarCliente({ ...repo.obtenerCliente(id)!, servicios: [] })
    const r2 = await api(colaFalsa()).candidatosEnvio!('LRE', '2026-10')
    expect(r2.candidatos.map((c) => c.clienteId)).toEqual([id])
    expect(repo.tareasDe('2026-10')).toEqual(antes)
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

  it('iniciarEnvios rechaza empresas que no existen o están archivadas, sin empezar', async () => {
    const cola = colaFalsa()
    const activa = empresa('Ferretería Inventada')
    const archivada = empresa('Panadería Archivada')
    repo.archivarCliente(archivada, true)
    for (const ids of [[activa, 9999], [archivada], [activa, archivada]])
      await expect(api(cola).iniciarEnvios!(op(ids))).rejects.toThrow(
        new ErrorUsuaria(
          'Alguna de las empresas elegidas ya no está en la lista. Vuelve a cargar la pantalla.'
        )
      )
    expect(cola.pedidos).toEqual([])
  })

  it('iniciarEnvios resuelve antes de que la corrida termine', async () => {
    const cola = colaFalsa()
    const ids = [empresa('Ferretería Inventada'), empresa('Panadería Inventada')]
    await api(cola).iniciarEnvios!(op(ids))
    expect(cola.pedidos).toEqual([op(ids)])
    expect(cola.avance().corriendo).toBe(true)
    expect((await api(cola).avanceEnvios!()).corriendo).toBe(true)
    cola.terminar()
  })

  it('iniciarEnvios con una corrida viva lanza "Ya hay un envío en curso."', async () => {
    const cola = colaFalsa()
    const [a, b] = [empresa('Ferretería Inventada'), empresa('Panadería Inventada')]
    await api(cola).iniciarEnvios!(op([a]))
    await expect(api(cola).iniciarEnvios!(op([b]))).rejects.toThrow(
      new ErrorUsuaria('Ya hay un envío en curso.')
    )
    expect(cola.pedidos).toHaveLength(1)
    cola.terminar()
  })

  it('si la corrida falla, queda en el registro y no se pierde como promesa suelta', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const cola = colaFalsa()
    await api(cola).iniciarEnvios!(op([empresa('Ferretería Inventada')]))
    cola.fallar(new Error('se cortó'))
    await new Promise((listo) => setTimeout(listo, 0))
    expect(consola).toHaveBeenCalledWith(expect.stringContaining('se cortó'))
  })

  it('cancelarEnvios le avisa a la cola', async () => {
    const cola = colaFalsa()
    await api(cola).cancelarEnvios!()
    expect(cola.cancelaciones).toBe(1)
  })

  it('el modo práctica pide OFICINA_CONTABLE_PRACTICA=1 y una carpeta de datos aparte', () => {
    const datos = 'C:/Temp/oc-prueba'
    expect(enModoPractica({ OFICINA_CONTABLE_PRACTICA: '1', OFICINA_CONTABLE_DATOS: datos })).toBe(
      true
    )
    // Solo una de las dos: con los datos reales nunca hay modo práctica.
    expect(enModoPractica({ OFICINA_CONTABLE_PRACTICA: '1' })).toBe(false)
    expect(enModoPractica({ OFICINA_CONTABLE_PRACTICA: '1', OFICINA_CONTABLE_DATOS: '' })).toBe(
      false
    )
    expect(enModoPractica({ OFICINA_CONTABLE_DATOS: datos })).toBe(false)
    expect(enModoPractica({ OFICINA_CONTABLE_PRACTICA: '0', OFICINA_CONTABLE_DATOS: datos })).toBe(
      false
    )
    expect(enModoPractica({})).toBe(false)
  })

  it('enviosDisponibles es false sin OFICINA_CONTABLE_PRACTICA', async () => {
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

describe('conGuardado con un guardado que falla', () => {
  it('la corrida sigue y los resultados quedan bien; el fallo queda en el registro', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const ids = [empresa('Ferretería Inventada'), empresa('Panadería Inventada')]
    repo.asegurarTareas(PERIODO)
    const LRE =
      'Rut trabajador(1101);Fecha inicio contrato(1102);Sueldo(2101);Total haberes(5210)\n' +
      '11111111-1;01/03/2020;850000;850000\n22222222-2;15/07/2022;600000;600000\n'
    const cola = crearCola({
      repo: conGuardado(repo, () => {
        throw new Error("EPERM: operation not permitted, rename 'datos.sqlite.tmp'")
      }),
      recetas: {
        exportar: { exportar: async (ctx) => `${ctx.carpeta}/lre.csv` },
        subir: {
          estadoDelMes: async () => 'sin_declarar',
          subir: async (ctx) => {
            ctx.voyAEnviar()
            return { idSitio: '43', trabajadores: 2, comprobante: `${ctx.carpeta}/c.png` }
          }
        }
      },
      abrirNavegador: async () => ({ pagina: null, cerrar: async () => undefined }),
      carpetaDe: (c, periodo) => `C:/clientes/${c.nombre}/${periodo}`,
      leerArchivo: () => new TextEncoder().encode(LRE),
      quien: () => 'Prueba',
      pausa: async () => undefined
    })
    await cola.iniciar({ tipo: 'LRE', periodo: PERIODO, clienteIds: ids, soloProbar: false })

    const envios = cola.avance().envios
    expect(envios.map((e) => [e.estado, e.motivo, e.comprobante])).toEqual([
      ['enviado', '', 'C:/clientes/Ferretería Inventada/2026-11/c.png'],
      ['enviado', '', 'C:/clientes/Panadería Inventada/2026-11/c.png']
    ])
    for (const id of ids)
      expect(repo.tareasDe(PERIODO, id).find((t) => t.obligacion === 'LRE')?.hechoEn).not.toBeNull()
    expect(consola).toHaveBeenCalledWith(
      expect.stringContaining('No pude guardar el avance del envío')
    )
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
