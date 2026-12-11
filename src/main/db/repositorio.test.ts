import { describe, expect, it, beforeEach } from 'vitest'
import { mkdtempSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { abrirBase } from './conexion'
import { migrar } from './migraciones'
import { Repositorio } from './repositorio'
import { clienteVacio, type ClienteNuevo } from '../../shared/tipos'

function nuevo(cambios: Partial<ClienteNuevo>): ClienteNuevo {
  return { ...clienteVacio(), nombre: 'Ferretería López', rut: '76.086.428-5', ...cambios }
}

let repo: Repositorio

beforeEach(async () => {
  repo = new Repositorio(await abrirBase(null))
})

describe('siembra inicial', () => {
  it('crea 7 reglas, feriados y pasos', () => {
    expect(repo.reglas()).toHaveLength(7)
    expect(repo.feriados().length).toBeGreaterThan(20)
    expect(repo.plantillas()).toHaveLength(11)
  })
})

describe('clientes', () => {
  it('guarda y lee un cliente con sus servicios', () => {
    const id = repo.guardarCliente(
      nuevo({ servicios: ['contabilidad', 'renta'], honorario: 85000 })
    )
    const c = repo.obtenerCliente(id)!
    expect(c.nombre).toBe('Ferretería López')
    expect(c.servicios).toEqual(['contabilidad', 'renta'])
    expect(c.honorario).toBe(85000)
    expect(c.facturadorElectronico).toBe(true)
  })
  it('actualiza un cliente existente', () => {
    const id = repo.guardarCliente(nuevo({}))
    repo.guardarCliente({ ...repo.obtenerCliente(id)!, nombre: 'Ferretería López SpA' })
    expect(repo.listarClientes()).toHaveLength(1)
    expect(repo.obtenerCliente(id)!.nombre).toBe('Ferretería López SpA')
  })
  it('archivar oculta el cliente de la lista normal', () => {
    const id = repo.guardarCliente(nuevo({}))
    repo.archivarCliente(id, true)
    expect(repo.listarClientes()).toHaveLength(0)
    expect(repo.listarClientes(true)).toHaveLength(1)
  })
  it('busca por RUT sin importar el formato', () => {
    const id = repo.guardarCliente(nuevo({}))
    expect(repo.buscarPorRut('760864285')?.id).toBe(id)
  })
})

describe('tareas', () => {
  it('asegurarTareas dos veces no duplica', () => {
    repo.guardarCliente(nuevo({}))
    repo.asegurarTareas('2026-11')
    repo.asegurarTareas('2026-11')
    expect(repo.tareasDe('2026-11')).toHaveLength(4)
  })
  it('cliente archivado no recibe tareas nuevas', () => {
    const id = repo.guardarCliente(nuevo({}))
    repo.archivarCliente(id, true)
    repo.asegurarTareas('2026-11')
    expect(repo.tareasDe('2026-11')).toHaveLength(0)
  })
  it('si se quita un servicio se borran sus tareas no hechas', () => {
    const id = repo.guardarCliente(
      nuevo({
        servicios: ['contabilidad', 'remuneraciones'],
        tieneTrabajadores: true,
        nTrabajadores: 2
      })
    )
    repo.asegurarTareas('2026-11')
    expect(repo.tareasDe('2026-11', id)).toHaveLength(7)
    const hecha = repo.tareasDe('2026-11', id).find((t) => t.servicio === 'remuneraciones')!
    repo.marcarTarea(hecha.id, true, 'Ana')
    repo.guardarCliente({ ...repo.obtenerCliente(id)!, servicios: ['contabilidad'] })
    repo.asegurarTareas('2026-11')
    const quedan = repo.tareasDe('2026-11', id)
    expect(quedan).toHaveLength(5) // 4 de contabilidad + 1 de remuneraciones ya hecha
  })
  it('marcarTarea guarda quién y cuándo, y se puede desmarcar', () => {
    repo.guardarCliente(nuevo({}))
    repo.asegurarTareas('2026-11')
    const t = repo.tareasDe('2026-11')[0]
    repo.marcarTarea(t.id, true, 'Ana')
    const marcada = repo.tareasDe('2026-11')[0]
    expect(marcada.hechoEn).not.toBeNull()
    expect(marcada.hechoPor).toBe('Ana')
    repo.marcarTarea(t.id, false, 'Ana')
    expect(repo.tareasDe('2026-11')[0].hechoEn).toBeNull()
  })
  it('tareas anuales con período de año', () => {
    repo.guardarCliente(nuevo({ servicios: ['renta'] }))
    repo.asegurarTareas('2026')
    expect(repo.tareasDe('2026')).toHaveLength(3)
  })
})

describe('claves y ajustes', () => {
  it('guarda claves sin exponer el valor en la lista', () => {
    const id = repo.guardarCliente(nuevo({}))
    const claveId = repo.guardarClave(id, 'SII', '76.086.428-5', 'CIFRADO')
    expect(repo.listarClaves(id)).toEqual([{ id: claveId, nombre: 'SII', usuario: '76.086.428-5' }])
    expect(repo.valorCifrado(claveId)).toBe('CIFRADO')
    repo.borrarClave(claveId)
    expect(repo.listarClaves(id)).toHaveLength(0)
  })
  it('guarda y lee ajustes', () => {
    expect(repo.ajuste('nombre')).toBeNull()
    repo.guardarAjuste('nombre', 'Ana')
    expect(repo.ajuste('nombre')).toBe('Ana')
  })
})

describe('archivo en disco', () => {
  it('guarda y vuelve a abrir con los datos', async () => {
    const ruta = join(mkdtempSync(join(tmpdir(), 'oc-')), 'datos.sqlite')
    const base = await abrirBase(ruta)
    new Repositorio(base).guardarCliente(nuevo({}))
    base.guardar()
    expect(existsSync(ruta)).toBe(true)
    const otra = new Repositorio(await abrirBase(ruta))
    expect(otra.listarClientes()).toHaveLength(1)
    expect(otra.reglas()).toHaveLength(7)
  })
})

describe('cambios en pasos y tareas antiguas', () => {
  it('renombrar un paso renombra sus tareas sin perder lo marcado', () => {
    repo.guardarCliente(nuevo({}))
    repo.asegurarTareas('2026-11')
    const t = repo.tareasDe('2026-11').find((x) => x.nombre === 'F29 pagado o cliente avisado')!
    repo.marcarTarea(t.id, true, 'Ana')
    const paso = repo.plantillas().find((p) => p.nombre === 'F29 pagado o cliente avisado')!
    repo.guardarPlantilla({ ...paso, nombre: 'F29 pagado' })
    repo.asegurarTareas('2026-11')
    const tareas = repo.tareasDe('2026-11')
    expect(tareas).toHaveLength(4)
    expect(tareas.find((x) => x.nombre === 'F29 pagado')?.hechoEn).not.toBeNull()
  })
  it('tareasPendientesAnteriores trae lo vencido sin hacer de otros períodos', () => {
    const id = repo.guardarCliente(nuevo({}))
    repo.asegurarTareas('2026-10')
    repo.asegurarTareas('2026-11')
    const viejas = repo.tareasPendientesAnteriores(['2026-11'])
    expect(viejas.every((t) => t.periodo === '2026-10' && t.obligacion !== null)).toBe(true)
    expect(viejas).toHaveLength(2)
    repo.archivarCliente(id, true)
    expect(repo.tareasPendientesAnteriores(['2026-11'])).toHaveLength(0)
  })
})

describe('asegurarFeriados', () => {
  it('agrega los feriados de un año que no tiene ninguno', () => {
    expect(repo.feriados().some((f) => f.fecha.startsWith('2028'))).toBe(false)
    repo.asegurarFeriados(2028)
    expect(repo.feriados().some((f) => f.fecha === '2028-04-14')).toBe(true)
  })
  it('no toca un año que ya tiene feriados (respeta lo que ella corrigió)', () => {
    repo.borrarFeriado('2027-12-25')
    repo.asegurarFeriados(2027)
    expect(repo.feriados().some((f) => f.fecha === '2027-12-25')).toBe(false)
  })
})

describe('recordatorios', () => {
  it('se guardan, se marcan como hechos y se borran', () => {
    const id = repo.guardarRecordatorio({ texto: 'Llamar a la notaría', fecha: '2026-12-15' })
    repo.guardarRecordatorio({ texto: 'Sin fecha', fecha: null })
    expect(repo.recordatorios().map((r) => r.texto)).toEqual(['Llamar a la notaría', 'Sin fecha'])
    repo.marcarRecordatorio(id, true)
    expect(repo.recordatorios().find((r) => r.id === id)?.hechoEn).not.toBeNull()
    repo.borrarRecordatorio(id)
    expect(repo.recordatorios()).toHaveLength(1)
  })
})

describe('cobranza de honorarios', () => {
  it('crea un cobro por cliente con honorario, sin duplicar, y deja marcar el pago', () => {
    const a = repo.guardarCliente(nuevo({ nombre: 'Con honorario', honorario: 80000 }))
    repo.guardarCliente(nuevo({ nombre: 'Sin honorario', rut: '', honorario: 0 }))
    repo.asegurarCobros('2026-12')
    repo.asegurarCobros('2026-12')
    const cobros = repo.cobrosDe('2026-12')
    expect(cobros).toHaveLength(1)
    expect(cobros[0]).toMatchObject({
      clienteId: a,
      monto: 80000,
      pagadoEn: null,
      deudaAnterior: 0
    })
    repo.marcarCobro(a, '2026-12', '2026-12-09')
    expect(repo.cobrosDe('2026-12')[0].pagadoEn).toBe('2026-12-09')
  })
  it('suma lo que quedó sin pagar de meses anteriores', () => {
    const a = repo.guardarCliente(nuevo({ nombre: 'Moroso', honorario: 50000 }))
    repo.asegurarCobros('2026-10')
    repo.asegurarCobros('2026-11')
    repo.asegurarCobros('2026-12')
    repo.marcarCobro(a, '2026-10', '2026-10-30')
    expect(repo.cobrosDe('2026-12')[0].deudaAnterior).toBe(50000)
  })
  it('un mes ya creado conserva su monto aunque cambie el honorario', () => {
    const a = repo.guardarCliente(nuevo({ nombre: 'Sube', honorario: 50000 }))
    repo.asegurarCobros('2026-11')
    repo.guardarCliente({ ...repo.obtenerCliente(a)!, honorario: 70000 })
    repo.asegurarCobros('2026-11')
    repo.asegurarCobros('2026-12')
    expect(repo.cobrosDe('2026-11')[0].monto).toBe(50000)
    expect(repo.cobrosDe('2026-12')[0].monto).toBe(70000)
  })
})

describe('envíos', () => {
  const MOTIVO_EN_CURSO = 'El programa se cerró mientras enviaba. Revisa en la DT si quedó cargado.'
  const MOTIVO_EN_ESPERA = 'El programa se cerró antes de llegar a esta empresa.'

  function empresa(nombre = 'Ferretería López'): number {
    return repo.guardarCliente(
      nuevo({ nombre, servicios: ['remuneraciones'], tieneTrabajadores: true, nTrabajadores: 8 })
    )
  }

  it('prepararEnvio dos veces devuelve la misma fila', () => {
    const c = empresa()
    const a = repo.prepararEnvio(c, 'LRE', '2026-11')
    const b = repo.prepararEnvio(c, 'LRE', '2026-11')
    expect(b.id).toBe(a.id)
    expect(a).toMatchObject({ clienteId: c, tipo: 'LRE', periodo: '2026-11', estado: 'en_espera' })
    expect(a.estadoSitio).toBeNull()
    expect(repo.enviosDe('LRE', '2026-11')).toHaveLength(1)
    expect(repo.enviosDe('LRE', '2026-10')).toHaveLength(0)
  })
  it('sobre una fila detenida la deja en espera y sin motivo', () => {
    const c = empresa()
    const e = repo.prepararEnvio(c, 'LRE', '2026-11')
    repo.actualizarEnvio(e.id, { estado: 'detenido', motivo: 'Se detuvo', archivo: 'a.xlsx' })
    const otra = repo.prepararEnvio(c, 'LRE', '2026-11')
    expect(otra.id).toBe(e.id)
    expect(otra.estado).toBe('en_espera')
    expect(otra.motivo).toBe('')
  })
  it('no cambia las filas enviado, ya_estaba ni revisar', () => {
    for (const estado of ['enviado', 'ya_estaba', 'revisar'] as const) {
      const c = empresa(`Empresa ${estado}`)
      const e = repo.prepararEnvio(c, 'LRE', '2026-11')
      repo.actualizarEnvio(e.id, { estado, motivo: 'algo', idSitio: '123', trabajadores: 7 })
      const antes = repo.obtenerEnvio(e.id)
      expect(repo.prepararEnvio(c, 'LRE', '2026-11')).toEqual(antes)
    }
  })
  it('actualizarEnvio guarda los cambios y obtenerEnvio los lee', () => {
    const e = repo.prepararEnvio(empresa(), 'LRE', '2026-11')
    repo.actualizarEnvio(e.id, {
      estado: 'enviado',
      comprobante: 'c.pdf',
      estadoSitio: 'declarado',
      trabajadores: 8
    })
    expect(repo.obtenerEnvio(e.id)).toMatchObject({
      estado: 'enviado',
      comprobante: 'c.pdf',
      estadoSitio: 'declarado',
      trabajadores: 8
    })
    expect(repo.obtenerEnvio(9999)).toBeNull()
  })
  it('cerrarHuerfanos pasa en_curso a revisar y en_espera a detenido', () => {
    const a = repo.prepararEnvio(empresa('A'), 'LRE', '2026-11')
    const b = repo.prepararEnvio(empresa('B'), 'LRE', '2026-11')
    const c = repo.prepararEnvio(empresa('C'), 'LRE', '2026-11')
    repo.actualizarEnvio(a.id, { estado: 'en_curso' })
    repo.actualizarEnvio(c.id, { estado: 'enviado' })
    expect(repo.cerrarHuerfanos()).toBe(2)
    expect(repo.obtenerEnvio(a.id)).toMatchObject({ estado: 'revisar', motivo: MOTIVO_EN_CURSO })
    expect(repo.obtenerEnvio(b.id)).toMatchObject({
      estado: 'detenido',
      motivo: MOTIVO_EN_ESPERA
    })
    expect(repo.obtenerEnvio(c.id)!.estado).toBe('enviado')
    expect(repo.cerrarHuerfanos()).toBe(0)
  })
  it('marcarTareaDeObligacion marca la tarea LRE y no pisa una ya hecha', () => {
    const c = empresa()
    repo.asegurarTareas('2026-11')
    repo.marcarTareaDeObligacion(c, '2026-11', 'LRE', 'Ana')
    const t = repo.tareasDe('2026-11', c).find((x) => x.obligacion === 'LRE')!
    expect(t.hechoEn).not.toBeNull()
    expect(t.hechoPor).toBe('Ana')
    repo.marcarTareaDeObligacion(c, '2026-11', 'LRE', 'Beto')
    const otra = repo.tareasDe('2026-11', c).find((x) => x.obligacion === 'LRE')!
    expect(otra.hechoEn).toBe(t.hechoEn)
    expect(otra.hechoPor).toBe('Ana')
    expect(() => repo.marcarTareaDeObligacion(c, '2026-10', 'LRE', 'Ana')).not.toThrow()
  })
  it('una base con las tres migraciones anteriores migra sin perder clientes', async () => {
    const base = await abrirBase(null)
    const db = base.db
    db.run('DROP TABLE envios')
    db.run('PRAGMA user_version = 3')
    db.run("INSERT INTO clientes (nombre, rut) VALUES ('Panadería Soto', '76.086.428-5')")
    migrar(db)
    expect(Number(db.exec('PRAGMA user_version')[0].values[0][0])).toBe(4)
    expect(db.exec('SELECT COUNT(*) FROM clientes')[0].values[0][0]).toBe(1)
    expect(db.exec('SELECT COUNT(*) FROM envios')[0].values[0][0]).toBe(0)
  })
})
