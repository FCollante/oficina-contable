import { describe, expect, it, beforeEach, vi } from 'vitest'
import { abrirBase } from './db/conexion'
import { Repositorio } from './db/repositorio'
import { crearApi } from './ipc'
import { clienteVacio } from '../shared/tipos'
import type { Api } from '../shared/api'
import { leerClaveOficina } from './envios/claves-oficina'

// Sin Windows de por medio: el "candado" de las pruebas es un prefijo más base64.
vi.mock('./claves', () => ({
  cifrar: (t: string): string => `cif:${Buffer.from(t).toString('base64')}`,
  descifrar: (t: string): string => {
    if (!t.startsWith('cif:')) throw new Error('no se puede abrir')
    return Buffer.from(t.slice(4), 'base64').toString()
  }
}))

let api: Api

beforeEach(async () => {
  api = crearApi(new Repositorio(await abrirBase(null)))
})

describe('guardarCliente', () => {
  it('rechaza cliente sin nombre', async () => {
    await expect(api.guardarCliente({ ...clienteVacio(), nombre: '  ' })).rejects.toThrow(
      'Falta el nombre'
    )
  })
  it('rechaza RUT inválido', async () => {
    await expect(
      api.guardarCliente({ ...clienteVacio(), nombre: 'A', rut: '12.345.678-9' })
    ).rejects.toThrow('RUT no es válido')
  })
  it('rechaza RUT repetido en otro cliente', async () => {
    await api.guardarCliente({ ...clienteVacio(), nombre: 'A', rut: '76.086.428-5' })
    await expect(
      api.guardarCliente({ ...clienteVacio(), nombre: 'B', rut: '76086428-5' })
    ).rejects.toThrow('Ya existe un cliente con ese RUT: A')
  })
  it('permite cliente sin RUT', async () => {
    expect(await api.guardarCliente({ ...clienteVacio(), nombre: 'Sin RUT' })).toBeGreaterThan(0)
  })
})

describe('panelHoy', () => {
  it('crea las tareas del mes y muestra al cliente', async () => {
    await api.guardarCliente({ ...clienteVacio(), nombre: 'Bodega Sur' })
    const panel = await api.panelHoy()
    expect(panel.filas).toHaveLength(1)
    expect(panel.filas[0].total).toBe(4)
  })
})

describe('verClave', () => {
  it('si la clave no se puede descifrar (otro computador) da un mensaje claro', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const id = repo.guardarCliente({ ...clienteVacio(), nombre: 'A' })
    const claveId = repo.guardarClave(id, 'SII', '', 'no-descifrable')
    const api2 = crearApi(repo)
    await expect(api2.verClave(claveId)).rejects.toThrow('otro computador')
  })
})

describe('panelHoy con tareas de meses anteriores', () => {
  it('trae lo vencido de meses anteriores y no lo de hace más de un año', async () => {
    const repo = new Repositorio(await abrirBase(null))
    repo.guardarCliente({ ...clienteVacio(), nombre: 'A' })
    repo.asegurarTareas('2026-09')
    repo.asegurarTareas('2025-05')
    const api = crearApi(repo, {}, () => '2026-12-09')
    const p = await api.panelHoy()
    const periodos = new Set(p.filas[0].tareas.map((t) => t.periodo))
    expect(periodos.has('2026-09')).toBe(true)
    expect(periodos.has('2025-05')).toBe(false)
    expect(p.filas[0].estado).toBe('atrasado')
  })
})

describe('guardarRegla valida mes y día', () => {
  it('rechaza mes 13 y 31 de abril', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const api = crearApi(repo)
    await expect(
      api.guardarRegla({ codigo: 'F22', nombre: 'F22', dia: 30, mes: 13 })
    ).rejects.toThrow('mes')
    await expect(
      api.guardarRegla({ codigo: 'F22', nombre: 'F22', dia: 31, mes: 4 })
    ).rejects.toThrow('abril')
  })
})

describe('recordatorios por la API', () => {
  it('no acepta un recordatorio vacío y guarda uno con texto', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const api = crearApi(repo)
    await expect(api.guardarRecordatorio({ texto: '  ', fecha: null })).rejects.toThrow('Escribe')
    await api.guardarRecordatorio({ texto: ' Llamar al banco ', fecha: '2026-12-15' })
    expect((await api.recordatorios())[0].texto).toBe('Llamar al banco')
  })
})

describe('cobranza por la API', () => {
  it('crea los cobros del mes actual, marca pagos y resume', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const a = repo.guardarCliente({ ...clienteVacio(), nombre: 'A', honorario: 60000 })
    repo.guardarCliente({ ...clienteVacio(), nombre: 'B', honorario: 40000 })
    const api = crearApi(repo, {}, () => '2026-12-09')
    let c = await api.cobranza('2026-12')
    expect(c.filas).toHaveLength(2)
    expect(c.pendiente).toBe(100000)
    await api.marcarCobro(a, '2026-12', true)
    c = await api.cobranza('2026-12')
    expect(c.cobrado).toBe(60000)
    expect(c.filas.find((f) => f.clienteId === a)?.pagadoEn).toBe('2026-12-09')
  })
  it('no inventa cobros en meses futuros ni en meses pasados que nunca se abrieron', async () => {
    const repo = new Repositorio(await abrirBase(null))
    repo.guardarCliente({ ...clienteVacio(), nombre: 'A', honorario: 60000 })
    const api = crearApi(repo, {}, () => '2026-12-09')
    expect((await api.cobranza('2027-01')).filas).toHaveLength(0)
    expect((await api.cobranza('2026-10')).filas).toHaveLength(0)
  })
})

describe('historial del cliente', () => {
  it('resume cada mes: pasos hechos y si pagó el honorario', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const id = repo.guardarCliente({ ...clienteVacio(), nombre: 'A', honorario: 60000 })
    const api = crearApi(repo, {}, () => '2026-12-09')
    const panel = await api.panelHoy()
    await api.marcarTarea(panel.filas[0].tareas[0].id, true)
    await api.cobranza('2026-12')
    await api.marcarCobro(id, '2026-12', true)
    const h = await api.historialCliente(id)
    const nov = h.find((m) => m.periodo === '2026-11')
    expect(nov?.hechos).toBe(1)
    expect(nov?.total).toBe(panel.filas[0].total)
    expect(nov?.cobro).toBeNull()
    const dic = h.find((m) => m.periodo === '2026-12')
    expect(dic?.cobro).toEqual({ monto: 60000, pagadoEn: '2026-12-09' })
    expect(h[0].periodo).toBe('2026-12')
  })
})

describe('reajuste de honorarios', () => {
  it('sube todos los honorarios y redondea a la centena', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const a = repo.guardarCliente({ ...clienteVacio(), nombre: 'A', honorario: 61250 })
    const b = repo.guardarCliente({ ...clienteVacio(), nombre: 'B', honorario: 0 })
    const api = crearApi(repo)
    expect(await api.reajustarHonorarios(4.5)).toBe(1)
    expect(repo.obtenerCliente(a)?.honorario).toBe(64000)
    expect(repo.obtenerCliente(b)?.honorario).toBe(0)
  })
  it('rechaza porcentajes absurdos', async () => {
    const api = crearApi(new Repositorio(await abrirBase(null)))
    await expect(api.reajustarHonorarios(0)).rejects.toThrow('porcentaje')
    await expect(api.reajustarHonorarios(150)).rejects.toThrow('porcentaje')
    await expect(api.reajustarHonorarios(NaN)).rejects.toThrow('porcentaje')
  })
})

describe('claves de la oficina', () => {
  it('guarda y lista con el usuario y puesta: true, sin mostrar nunca el valor', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const api = crearApi(repo)
    expect(await api.clavesOficina()).toEqual([
      { nombre: 'KAME', usuario: '', puesta: false },
      { nombre: 'CLAVE_UNICA', usuario: '', puesta: false }
    ])
    await api.guardarClaveOficina('KAME', ' ana@oficina.cl ', 'secreto-kame')
    await api.guardarClaveOficina('CLAVE_UNICA', '12.345.678-5', 'secreto-cu')
    const lista = await api.clavesOficina()
    expect(lista).toEqual([
      { nombre: 'KAME', usuario: 'ana@oficina.cl', puesta: true },
      { nombre: 'CLAVE_UNICA', usuario: '12.345.678-5', puesta: true }
    ])
    expect(JSON.stringify(lista)).not.toContain('secreto')
    expect(repo.ajuste('claveOficina:KAME')).not.toContain('secreto-kame')
    expect(leerClaveOficina(repo, 'KAME')).toEqual({
      usuario: 'ana@oficina.cl',
      valor: 'secreto-kame'
    })
  })
  it('guardar con valor vacío la quita', async () => {
    const repo = new Repositorio(await abrirBase(null))
    const api = crearApi(repo)
    await api.guardarClaveOficina('KAME', 'ana', 'x')
    await api.guardarClaveOficina('KAME', 'ana', '')
    expect((await api.clavesOficina())[0]).toEqual({ nombre: 'KAME', usuario: '', puesta: false })
    expect(leerClaveOficina(repo, 'KAME')).toBeNull()
  })
  it('rechaza un RUN inválido de Clave Única y un KAME sin usuario', async () => {
    const api = crearApi(new Repositorio(await abrirBase(null)))
    await expect(api.guardarClaveOficina('CLAVE_UNICA', '12.345.678-9', 'x')).rejects.toThrow(
      'El RUN no es válido. Revisa los números y el dígito verificador.'
    )
    await expect(api.guardarClaveOficina('KAME', '  ', 'x')).rejects.toThrow(
      'Escribe el usuario de KAME.'
    )
  })
  it('leerClaveOficina da null si no se puede descifrar en este computador', async () => {
    const repo = new Repositorio(await abrirBase(null))
    repo.guardarAjuste(
      'claveOficina:KAME',
      JSON.stringify({ usuario: 'ana', valorCifrado: 'de-otro-pc' })
    )
    expect(leerClaveOficina(repo, 'KAME')).toBeNull()
    expect(leerClaveOficina(repo, 'CLAVE_UNICA')).toBeNull()
  })
})
