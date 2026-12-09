import { describe, expect, it } from 'vitest'
import { convertirFilas, sugerirMapeo } from './importar'

describe('sugerirMapeo', () => {
  it('reconoce encabezados comunes con tildes y puntos', () => {
    const m = sugerirMapeo(['Razón Social', 'R.U.T.', 'E-mail', 'Celular'])
    expect(m.nombre).toBe(0)
    expect(m.rut).toBe(1)
    expect(m.correo).toBe(2)
    expect(m.whatsapp).toBe(3)
    expect(m.honorario).toBeNull()
  })
  it('reconoce otros nombres de columna', () => {
    const m = sugerirMapeo([
      'Cliente',
      'Rut empresa',
      'Giro',
      'Régimen tributario',
      'Mensualidad',
      'N° trabajadores'
    ])
    expect(m).toMatchObject({
      nombre: 0,
      rut: 1,
      rubro: 2,
      regimen: 3,
      honorario: 4,
      nTrabajadores: 5
    })
  })
  it('no asigna la misma columna a dos campos', () => {
    const m = sugerirMapeo(['Nombre contacto', 'Nombre'])
    expect(m.nombre).toBe(1)
    expect(m.contactoNombre).toBe(0)
  })
})

describe('convertirFilas', () => {
  const mapeo = sugerirMapeo(['Nombre', 'RUT', 'Honorario', 'Trabajadores'])

  it('convierte filas válidas con valores por defecto', () => {
    const r = convertirFilas([['Bodega Sur', '76.086.428-5', '$85.000', 3]], mapeo, new Set())
    expect(r.errores).toEqual([])
    expect(r.validos).toHaveLength(1)
    const c = r.validos[0]
    expect(c.nombre).toBe('Bodega Sur')
    expect(c.rut).toBe('76.086.428-5')
    expect(c.honorario).toBe(85000)
    expect(c.tieneTrabajadores).toBe(true)
    expect(c.nTrabajadores).toBe(3)
    expect(c.tipo).toBe('empresa')
    expect(c.servicios).toEqual(['contabilidad', 'renta', 'remuneraciones'])
  })
  it('RUT menor a 50 millones se toma como persona con giro', () => {
    const r = convertirFilas([['Juan Pérez', '11.111.111-1', '', '']], mapeo, new Set())
    expect(r.validos[0].tipo).toBe('persona_giro')
    expect(r.validos[0].servicios).toEqual(['contabilidad', 'renta'])
  })
  it('informa fila sin nombre y RUT inválido con el número de fila de Excel', () => {
    const r = convertirFilas(
      [
        ['', '76.086.428-5', '', ''],
        ['Mala', '12.345.678-9', '', '']
      ],
      mapeo,
      new Set()
    )
    expect(r.validos).toHaveLength(0)
    expect(r.errores).toEqual([
      { fila: 2, motivo: 'Falta el nombre' },
      { fila: 3, motivo: 'RUT no válido (12.345.678-9)' }
    ])
  })
  it('ignora filas totalmente vacías', () => {
    const r = convertirFilas([[null, '', undefined, '  ']], mapeo, new Set())
    expect(r.validos).toHaveLength(0)
    expect(r.errores).toHaveLength(0)
  })
  it('no duplica RUT que ya estaba ni repetidos dentro del archivo', () => {
    const r = convertirFilas(
      [
        ['A', '76.086.428-5', '', ''],
        ['B', '11.111.111-1', '', ''],
        ['B otra vez', '11111111-1', '', '']
      ],
      mapeo,
      new Set(['760864285'])
    )
    expect(r.validos.map((c) => c.nombre)).toEqual(['B'])
    expect(r.repetidos).toEqual([
      { fila: 2, nombre: 'A' },
      { fila: 4, nombre: 'B otra vez' }
    ])
  })
})

describe('mezclarCartera', () => {
  it('agrega nuevos por RUT y actualiza existentes manteniendo id y archivado', async () => {
    const { mezclarCartera } = await import('./importar')
    const { clienteVacio } = await import('./tipos')
    const existentes = [
      { ...clienteVacio(), id: 7, nombre: 'Viejo', rut: '76.086.428-5', archivado: true },
      { ...clienteVacio(), id: 8, nombre: 'Sin Rut', rut: '' }
    ]
    const entrantes = [
      { ...clienteVacio(), nombre: 'Nuevo nombre', rut: '76086428-5', honorario: 5 },
      { ...clienteVacio(), nombre: 'sin rut', rut: '' },
      { ...clienteVacio(), nombre: 'Otro', rut: '11.111.111-1' }
    ]
    const r = mezclarCartera(existentes as never, entrantes)
    expect(r.actualizados.map((c) => [c.id, c.nombre, c.archivado, c.honorario])).toEqual([
      [7, 'Nuevo nombre', true, 5],
      [8, 'sin rut', false, 0]
    ])
    expect(r.nuevos.map((c) => c.nombre)).toEqual(['Otro'])
  })
})

describe('fila de ejemplo de la plantilla', () => {
  it('no se importa y se informa', () => {
    const m = sugerirMapeo(['Nombre', 'RUT'])
    const r = convertirFilas([['Ferretería Ejemplo SpA', '76.086.428-5']], m, new Set())
    expect(r.validos).toHaveLength(0)
    expect(r.errores[0].motivo).toContain('ejemplo')
  })
})
