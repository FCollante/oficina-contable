import { afterEach, describe, expect, it, beforeEach, vi } from 'vitest'
import { abrirBase } from '../db/conexion'
import { Repositorio } from '../db/repositorio'
import { clienteVacio, type ClienteNuevo } from '../../shared/tipos'
import type { EstadoSitio } from '../../shared/envios'
import { revisarLre } from '../../shared/lre'
import { ErrorUsuaria } from '../errores'
import { crearCola, type Cola } from './cola'
import { ErrorReceta, type Contexto, type Subida } from './receta'

const PERIODO = '2026-11'
const ENC = 'Rut trabajador(1101);Fecha inicio contrato(1102);Sueldo(2101);Total haberes(5210)'
const LRE_BIEN = `${ENC}\n11111111-1;01/03/2020;850000;850000\n22222222-2;15/07/2022;600000;600000\n`
const LRE_MALO = `${ENC}\n11111111-2;01/03/2020;1;1\n1-1;x;1;1\n22222222-2;01/03/2020;1,5;1\n33-3;x;-1;1\n`

let repo: Repositorio
let llamadas: string[]
let pausas: number
let cerrados: number
let contenido: string
let estadoDelMes: (ctx: Contexto) => Promise<EstadoSitio>
let exportar: (ctx: Contexto) => Promise<string>
let subir: (ctx: Contexto, archivo: string) => Promise<Subida | null>
let abrir: () => Promise<{ pagina: unknown; cerrar(): Promise<void> }>

function subidaBuena(ctx: Contexto): Subida {
  return { idSitio: '987654', trabajadores: 2, comprobante: `${ctx.carpeta}/comprobante.pdf` }
}

beforeEach(async () => {
  repo = new Repositorio(await abrirBase(null))
  llamadas = []
  pausas = 0
  cerrados = 0
  contenido = LRE_BIEN
  estadoDelMes = async () => 'sin_declarar'
  exportar = async (ctx) => `${ctx.carpeta}/lre.csv`
  subir = async (ctx) => {
    if (ctx.soloProbar) return null
    ctx.voyAEnviar()
    return subidaBuena(ctx)
  }
  abrir = async () => ({
    pagina: 'página falsa',
    cerrar: async () => {
      cerrados++
    }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

function crear(): Cola {
  return crearCola({
    repo,
    recetas: {
      exportar: {
        exportar: (ctx) => {
          llamadas.push(`exportar ${ctx.cliente.nombre}`)
          return exportar(ctx)
        }
      },
      subir: {
        estadoDelMes: (ctx) => {
          llamadas.push(`estadoDelMes ${ctx.cliente.nombre}`)
          return estadoDelMes(ctx)
        },
        subir: (ctx, archivo) => {
          llamadas.push(`subir ${ctx.cliente.nombre} ${archivo}`)
          return subir(ctx, archivo)
        }
      }
    },
    abrirNavegador: () => abrir(),
    carpetaDe: (c, periodo) => `C:/clientes/${c.nombre}/${periodo}`,
    leerArchivo: () => new TextEncoder().encode(contenido),
    quien: () => 'Ana',
    pausa: async () => {
      pausas++
    }
  })
}

function empresa(nombre: string, cambios: Partial<ClienteNuevo> = {}): number {
  const id = repo.guardarCliente({
    ...clienteVacio(),
    nombre,
    rut: '76.086.428-5',
    servicios: ['remuneraciones'],
    tieneTrabajadores: true,
    nTrabajadores: 8,
    ...cambios
  })
  repo.asegurarTareas(PERIODO)
  return id
}

function envioDe(clienteId: number): ReturnType<Repositorio['enviosDe']>[number] {
  return repo.enviosDe('LRE', PERIODO).find((e) => e.clienteId === clienteId)!
}

function tareaHecha(clienteId: number): boolean {
  return repo.tareasDe(PERIODO, clienteId).find((t) => t.obligacion === 'LRE')!.hechoEn !== null
}

async function correr(clienteIds: number[], soloProbar = false, cola = crear()): Promise<Cola> {
  await cola.iniciar({ tipo: 'LRE', periodo: PERIODO, clienteIds, soloProbar })
  return cola
}

/** Promesa que se resuelve desde afuera. */
function pendiente(): { promesa: Promise<void>; soltar(): void } {
  let soltar = (): void => {}
  const promesa = new Promise<void>((r) => (soltar = r))
  return { promesa, soltar }
}

describe('cola de envíos', () => {
  it('sube el archivo, guarda el comprobante y marca la tarea', async () => {
    const c = empresa('Ferretería López')
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'enviado',
      motivo: '',
      archivo: `C:/clientes/Ferretería López/${PERIODO}/lre.csv`,
      comprobante: `C:/clientes/Ferretería López/${PERIODO}/comprobante.pdf`,
      idSitio: '987654',
      trabajadores: 2,
      estadoSitio: 'en_proceso'
    })
    const tarea = repo.tareasDe(PERIODO, c).find((t) => t.obligacion === 'LRE')!
    expect(tarea.hechoEn).not.toBeNull()
    expect(tarea.hechoPor).toBe('Ana')
    expect(cerrados).toBe(1)
  })

  it('1. salta sin tocar las filas que no admiten reintento', async () => {
    const enviada = empresa('Panadería Soto')
    const revisar = empresa('Botillería Rojas')
    const enCurso = empresa('Taller Muñoz')
    for (const [id, estado] of [
      [enviada, 'enviado'],
      [revisar, 'revisar'],
      [enCurso, 'en_curso']
    ] as const) {
      const e = repo.prepararEnvio(id, 'LRE', PERIODO)
      repo.actualizarEnvio(e.id, { estado, motivo: 'de antes', idSitio: '111' })
    }
    const antes = [enviada, revisar, enCurso].map(envioDe)
    await correr([enviada, revisar, enCurso])
    expect([enviada, revisar, enCurso].map(envioDe)).toEqual(antes)
    expect(llamadas).toEqual([])
    expect(tareaHecha(revisar)).toBe(false)
  })

  it('una fila revisar de una corrida anterior no cambia al volver a correr esa empresa', async () => {
    const c = empresa('Ferretería López')
    subir = async (ctx) => {
      ctx.voyAEnviar()
      throw new Error('se cortó la conexión')
    }
    await correr([c])
    const primera = envioDe(c)
    expect(primera.estado).toBe('revisar')
    subir = async (ctx) => {
      ctx.voyAEnviar()
      return subidaBuena(ctx)
    }
    llamadas = []
    await correr([c])
    expect(envioDe(c)).toEqual(primera)
    expect(llamadas).toEqual([])
  })

  it('una empresa repetida en la lista se sube una sola vez', async () => {
    const c = empresa('Ferretería López')
    const cola = await correr([c, c])
    expect(llamadas.filter((l) => l.startsWith('subir'))).toHaveLength(1)
    expect(cola.avance().envios).toHaveLength(1)
  })

  it('2. detiene a un cliente sin RUT o archivado sin abrir sus recetas', async () => {
    const sinRut = empresa('Sin RUT', { rut: '  ' })
    const archivado = empresa('Archivado')
    repo.archivarCliente(archivado, true)
    await correr([sinRut, archivado])
    expect(envioDe(sinRut)).toMatchObject({
      estado: 'detenido',
      motivo: 'A este cliente le falta el RUT en su ficha.'
    })
    expect(envioDe(archivado)).toMatchObject({
      estado: 'detenido',
      motivo: 'Este cliente está archivado.'
    })
    expect(llamadas).toEqual([])
  })

  it('3. si el mes ya está en la DT queda ya_estaba, marca la tarea y no exporta', async () => {
    const c = empresa('Ferretería López')
    let estadoDurante = ''
    estadoDelMes = async () => {
      estadoDurante = envioDe(c).estado
      return 'declarado'
    }
    await correr([c])
    expect(estadoDurante).toBe('en_curso')
    expect(envioDe(c)).toMatchObject({ estado: 'ya_estaba', estadoSitio: 'declarado' })
    expect(tareaHecha(c)).toBe(true)
    expect(llamadas).toEqual(['estadoDelMes Ferretería López'])
  })

  it('si el sitio dice un estado que no se conoce se detiene y no marca la tarea', async () => {
    const c = empresa('Ferretería López')
    estadoDelMes = async () => 'Declarado' as unknown as EstadoSitio
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'detenido',
      motivo: 'No pude leer en la DT si este mes ya está cargado.'
    })
    expect(tareaHecha(c)).toBe(false)
    expect(llamadas).toEqual(['estadoDelMes Ferretería López'])
  })

  it('con soloProbar un mes ya cargado queda probado con lo que dijo el sitio y no marca la tarea', async () => {
    const casos = [
      ['en_proceso', 'En proceso'],
      ['declarado', 'Declarado'],
      ['con_observaciones', 'Con observaciones']
    ] as const
    const ids = casos.map(([estado]) => empresa(`Empresa ${estado}`))
    estadoDelMes = async (ctx) => casos[ids.indexOf(ctx.cliente.id)][0]
    await correr(ids, true)
    casos.forEach(([estado, nombre], i) => {
      expect(envioDe(ids[i])).toMatchObject({
        estado: 'probado',
        estadoSitio: estado,
        motivo: `La DT dice que este mes ya está cargado (${nombre}).`
      })
      expect(tareaHecha(ids[i])).toBe(false)
    })
    expect(llamadas.every((l) => l.startsWith('estadoDelMes'))).toBe(true)
  })

  it('al pasar a en_curso borra lo que quedó de un intento anterior', async () => {
    const c = empresa('Ferretería López')
    const e = repo.prepararEnvio(c, 'LRE', PERIODO)
    repo.actualizarEnvio(e.id, {
      estado: 'detenido',
      motivo: 'de antes',
      archivo: 'C:/viejo/lre.csv',
      trabajadores: 9,
      comprobante: 'C:/viejo/c.png',
      idSitio: '111',
      estadoSitio: 'declarado'
    })
    let durante: ReturnType<typeof envioDe> | null = null
    estadoDelMes = async () => {
      durante = envioDe(c)
      throw new ErrorReceta('No pude ver en qué estado está el mes en la DT.')
    }
    await correr([c])
    expect(durante).toMatchObject({
      estado: 'en_curso',
      archivo: '',
      trabajadores: 0,
      comprobante: '',
      idSitio: '',
      estadoSitio: null
    })
  })

  it('4. si el archivo exportado tiene errores se detiene con los tres primeros y no sube', async () => {
    const c = empresa('Ferretería López')
    contenido = LRE_MALO
    const errores = revisarLre(LRE_MALO).errores
    expect(errores.length).toBeGreaterThan(3)
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'detenido',
      motivo: errores.slice(0, 3).join(' · '),
      archivo: `C:/clientes/Ferretería López/${PERIODO}/lre.csv`
    })
    expect(llamadas.some((l) => l.startsWith('subir'))).toBe(false)
    expect(tareaHecha(c)).toBe(false)
  })

  it('5. si la DT recibió otra cantidad de trabajadores queda revisar con el comprobante', async () => {
    const c = empresa('Ferretería López')
    subir = async (ctx) => {
      ctx.voyAEnviar()
      return { ...subidaBuena(ctx), trabajadores: 3 }
    }
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'revisar',
      motivo: 'La DT recibió 3 trabajadores y el archivo tiene 2.',
      idSitio: '987654',
      comprobante: `C:/clientes/Ferretería López/${PERIODO}/comprobante.pdf`
    })
    expect(tareaHecha(c)).toBe(false)
  })

  it('5. sin número de envío o sin comprobante nunca queda enviado', async () => {
    const sinComprobante = empresa('Sin comprobante')
    const sinId = empresa('Sin número')
    subir = async (ctx) => {
      ctx.voyAEnviar()
      return ctx.cliente.id === sinComprobante
        ? { ...subidaBuena(ctx), comprobante: '' }
        : { ...subidaBuena(ctx), idSitio: '' }
    }
    await correr([sinComprobante, sinId])
    for (const id of [sinComprobante, sinId]) {
      expect(envioDe(id)).toMatchObject({
        estado: 'revisar',
        motivo: 'El sitio no entregó comprobante del envío.'
      })
      expect(tareaHecha(id)).toBe(false)
    }
  })

  it('5. si subir no devuelve nada cuando debía enviar queda revisar', async () => {
    const c = empresa('Ferretería López')
    subir = async () => null
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'revisar',
      motivo: 'El sitio no entregó comprobante del envío.'
    })
    expect(tareaHecha(c)).toBe(false)
  })

  it('5. con soloProbar subir recibe soloProbar, queda probado y no marca la tarea', async () => {
    const c = empresa('Ferretería López')
    let soloProbar: boolean | null = null
    subir = async (ctx) => {
      soloProbar = ctx.soloProbar
      return null
    }
    const cola = await correr([c], true)
    expect(soloProbar).toBe(true)
    expect(envioDe(c).estado).toBe('probado')
    expect(tareaHecha(c)).toBe(false)
    expect(cola.avance().soloProbar).toBe(true)
  })

  it('con soloProbar, si la receta llegó a apretar enviar nunca queda probado', async () => {
    const devuelve = empresa('Devuelve nada')
    const falla = empresa('Falla')
    subir = async (ctx) => {
      ctx.voyAEnviar()
      if (ctx.cliente.id === falla) throw new ErrorReceta('La página no respondió.')
      return null
    }
    await correr([devuelve, falla], true)
    for (const id of [devuelve, falla]) {
      expect(envioDe(id)).toMatchObject({
        estado: 'revisar',
        motivo: 'El modo de prueba llegó a apretar enviar. Revisa en la DT si quedó cargado.'
      })
      expect(tareaHecha(id)).toBe(false)
    }
  })

  it('si marcar la tarea falla después de enviar, la fila sigue enviado y queda en el registro', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const c = empresa('Ferretería López')
    repo.marcarTareaDeObligacion = () => {
      throw new Error('no se pudo escribir la tarea')
    }
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'enviado',
      motivo: '',
      idSitio: '987654',
      comprobante: `C:/clientes/Ferretería López/${PERIODO}/comprobante.pdf`
    })
    expect(consola).toHaveBeenCalledWith(expect.stringContaining('no se pudo escribir la tarea'))
  })

  it('6. un error después de voyAEnviar queda revisar', async () => {
    const c = empresa('Ferretería López')
    subir = async (ctx) => {
      ctx.voyAEnviar()
      throw new ErrorReceta('La página no respondió.')
    }
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'revisar',
      motivo: 'No se sabe si el envío llegó: La página no respondió.'
    })
    expect(tareaHecha(c)).toBe(false)
  })

  it('6. un ErrorReceta antes de enviar se detiene con su mensaje tal cual', async () => {
    const c = empresa('Ferretería López')
    exportar = async () => {
      throw new ErrorReceta('El programa de remuneraciones no tiene este mes.')
    }
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'detenido',
      motivo: 'El programa de remuneraciones no tiene este mes.'
    })
  })

  it('6. otro error antes de enviar se detiene con "Algo falló"', async () => {
    const c = empresa('Ferretería López')
    subir = async () => {
      throw new Error('timeout de 30000 ms')
    }
    await correr([c])
    expect(envioDe(c)).toMatchObject({
      estado: 'detenido',
      motivo: 'Algo falló: timeout de 30000 ms'
    })
    expect(cerrados).toBe(1)
  })

  it('el error de una empresa no impide que la siguiente quede enviado', async () => {
    const mala = empresa('Mala')
    const buena = empresa('Buena')
    estadoDelMes = async (ctx) => {
      if (ctx.cliente.id === mala) throw new Error('no cargó')
      return 'sin_declarar'
    }
    await correr([mala, buena])
    expect(envioDe(mala).estado).toBe('detenido')
    expect(envioDe(buena).estado).toBe('enviado')
    expect(tareaHecha(buena)).toBe(true)
  })

  it('7. hace una pausa entre empresas', async () => {
    const ids = [empresa('A'), empresa('B'), empresa('C')]
    await correr(ids)
    expect(pausas).toBe(2)
  })

  it('7. al cancelar termina la empresa en curso y detiene las que faltan', async () => {
    const a = empresa('A')
    const b = empresa('B')
    const c = empresa('C')
    const cola = crear()
    subir = async (ctx) => {
      cola.cancelar()
      ctx.voyAEnviar()
      return subidaBuena(ctx)
    }
    await correr([a, b, c], false, cola)
    expect(envioDe(a).estado).toBe('enviado')
    for (const id of [b, c])
      expect(envioDe(id)).toMatchObject({ estado: 'detenido', motivo: 'Cancelaste el envío.' })
    expect(llamadas.filter((l) => l.startsWith('subir'))).toHaveLength(1)
    expect(cerrados).toBe(1)
  })

  it('8. si no se abre el navegador detiene todas y no toca las ya enviadas', async () => {
    const a = empresa('A')
    const b = empresa('B')
    const enviada = empresa('Enviada')
    const e = repo.prepararEnvio(enviada, 'LRE', PERIODO)
    repo.actualizarEnvio(e.id, { estado: 'enviado', idSitio: '1', comprobante: 'c.pdf' })
    abrir = async () => {
      throw new Error('msedge.exe no encontrado')
    }
    await correr([a, b, enviada])
    for (const id of [a, b])
      expect(envioDe(id)).toMatchObject({
        estado: 'detenido',
        motivo: 'No se pudo abrir Edge: msedge.exe no encontrado'
      })
    expect(envioDe(enviada).estado).toBe('enviado')
    expect(llamadas).toEqual([])
  })

  it('8. cierra el navegador aunque falle una empresa', async () => {
    const c = empresa('Ferretería López')
    exportar = async () => {
      throw new Error('falló')
    }
    await correr([c])
    expect(cerrados).toBe(1)
  })

  it('pasa la página, la carpeta, el cliente y el período a las recetas', async () => {
    const c = empresa('Ferretería López')
    let visto: Contexto | null = null
    estadoDelMes = async (ctx) => {
      visto = ctx
      return 'sin_declarar'
    }
    await correr([c])
    expect(visto).toMatchObject({
      pagina: 'página falsa',
      carpeta: `C:/clientes/Ferretería López/${PERIODO}`,
      periodo: PERIODO,
      soloProbar: false,
      cliente: { id: c, nombre: 'Ferretería López' }
    })
  })

  it('iniciar mientras corre lanza "Ya hay un envío en curso." y avance muestra la corrida', async () => {
    const a = empresa('A')
    const b = empresa('B')
    const llego = pendiente()
    const seguir = pendiente()
    subir = async (ctx) => {
      llego.soltar()
      await seguir.promesa
      ctx.voyAEnviar()
      return subidaBuena(ctx)
    }
    const cola = crear()
    expect(cola.avance()).toEqual({
      corriendo: false,
      tipo: null,
      periodo: null,
      soloProbar: false,
      envios: []
    })
    const corrida = cola.iniciar({
      tipo: 'LRE',
      periodo: PERIODO,
      clienteIds: [b, a],
      soloProbar: false
    })
    await llego.promesa
    await expect(
      cola.iniciar({ tipo: 'LRE', periodo: PERIODO, clienteIds: [a], soloProbar: false })
    ).rejects.toThrow(new ErrorUsuaria('Ya hay un envío en curso.'))
    const durante = cola.avance()
    expect(durante).toMatchObject({
      corriendo: true,
      tipo: 'LRE',
      periodo: PERIODO,
      soloProbar: false
    })
    expect(durante.envios.map((e) => [e.clienteId, e.estado])).toEqual([
      [b, 'en_curso'],
      [a, 'en_espera']
    ])
    seguir.soltar()
    await corrida
    const despues = cola.avance()
    expect(despues.corriendo).toBe(false)
    expect(despues.envios.map((e) => [e.clienteId, e.estado])).toEqual([
      [b, 'enviado'],
      [a, 'enviado']
    ])
  })
})
