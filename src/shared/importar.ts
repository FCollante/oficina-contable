import { formatearRut, limpiarRut, validarRut } from './rut'
import { clienteVacio, type ClienteNuevo, type Servicio, type TipoCliente } from './tipos'

export type CampoImportable =
  | 'nombre'
  | 'rut'
  | 'tipo'
  | 'regimen'
  | 'rubro'
  | 'correo'
  | 'whatsapp'
  | 'contactoNombre'
  | 'honorario'
  | 'nTrabajadores'
  | 'notas'

export const NOMBRE_CAMPO: Record<CampoImportable, string> = {
  nombre: 'Nombre o razón social',
  rut: 'RUT',
  tipo: 'Tipo de cliente',
  regimen: 'Régimen tributario',
  rubro: 'Rubro o giro',
  correo: 'Correo',
  whatsapp: 'WhatsApp o teléfono',
  contactoNombre: 'Persona de contacto',
  honorario: 'Honorario mensual',
  nTrabajadores: 'N° de trabajadores',
  notas: 'Notas'
}

const SINONIMOS: Record<CampoImportable, string[]> = {
  nombre: ['nombre', 'razonsocial', 'cliente', 'empresa', 'nombrecliente', 'nombreorazonsocial'],
  rut: ['rut', 'rutempresa', 'rutcliente'],
  tipo: ['tipo', 'tipocliente', 'tipodecliente'],
  regimen: ['regimen', 'regimentributario'],
  rubro: ['rubro', 'giro', 'actividad', 'rubroogiro'],
  correo: ['correo', 'email', 'mail', 'correoelectronico'],
  whatsapp: ['whatsapp', 'celular', 'telefono', 'fono', 'movil', 'whatsappotelefono'],
  contactoNombre: [
    'nombrecontacto',
    'contacto',
    'personacontacto',
    'personadecontacto',
    'representante'
  ],
  honorario: ['honorario', 'honorarios', 'mensualidad', 'cobro', 'valor', 'honorariomensual'],
  nTrabajadores: [
    'trabajadores',
    'ntrabajadores',
    'nodetrabajadores',
    'ndetrabajadores',
    'empleados'
  ],
  notas: ['notas', 'observaciones', 'comentarios', 'nota']
}

export const CAMPOS = Object.keys(SINONIMOS) as CampoImportable[]

export type Mapeo = Record<CampoImportable, number | null>

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

/** Adivina qué columna del Excel corresponde a cada dato, por el nombre del encabezado. */
export function sugerirMapeo(encabezados: string[]): Mapeo {
  const normales = encabezados.map((e) => normalizar(String(e ?? '')))
  const mapeo = Object.fromEntries(CAMPOS.map((c) => [c, null])) as Mapeo
  const usadas = new Set<number>()

  const asignar = (coincide: (col: string, sinonimo: string) => boolean): void => {
    for (const campo of CAMPOS) {
      if (mapeo[campo] !== null) continue
      const indice = normales.findIndex(
        (col, i) => col !== '' && !usadas.has(i) && SINONIMOS[campo].some((s) => coincide(col, s))
      )
      if (indice >= 0) {
        mapeo[campo] = indice
        usadas.add(indice)
      }
    }
  }
  asignar((col, s) => col === s)
  asignar((col, s) => col.startsWith(s))
  asignar((col, s) => s.length >= 4 && col.includes(s))
  return mapeo
}

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return ''
  return String(valor).trim()
}

function numero(valor: unknown): number {
  if (typeof valor === 'number') return valor
  const limpio = texto(valor)
    .replace(/[^0-9,-]/g, '')
    .replace(',', '.')
  const n = Number(limpio)
  return Number.isFinite(n) ? n : 0
}

function tipoDesde(textoTipo: string, rut: string): TipoCliente {
  const t = normalizar(textoTipo)
  if (t.includes('singiro')) return 'persona_sin_giro'
  if (t.includes('persona') || t.includes('natural')) return 'persona_giro'
  if (t) return 'empresa'
  const cuerpo = Number(limpiarRut(rut).slice(0, -1))
  return cuerpo >= 50_000_000 || !rut ? 'empresa' : 'persona_giro'
}

export interface ResultadoImportacion {
  validos: ClienteNuevo[]
  errores: { fila: number; motivo: string }[]
  repetidos: { fila: number; nombre: string }[]
}

/**
 * Convierte las filas del Excel (sin la fila de encabezados) en clientes.
 * `rutsExistentes` son los RUT ya registrados, limpios (sin puntos ni guion).
 * Los números de fila son los de Excel: la primera fila de datos es la 2.
 */
/** Nombre de la fila de ejemplo que trae la plantilla de Excel. */
export const NOMBRE_EJEMPLO_PLANTILLA = 'Ferretería Ejemplo SpA'

export function convertirFilas(
  filas: unknown[][],
  mapeo: Mapeo,
  rutsExistentes: Set<string>
): ResultadoImportacion {
  const resultado: ResultadoImportacion = { validos: [], errores: [], repetidos: [] }
  const vistos = new Set(rutsExistentes)
  const valor = (fila: unknown[], campo: CampoImportable): unknown => {
    const i = mapeo[campo]
    return i === null ? undefined : fila[i]
  }

  filas.forEach((fila, i) => {
    const numeroFila = i + 2
    if (fila.every((v) => texto(v) === '')) return
    const nombre = texto(valor(fila, 'nombre'))
    if (nombre === NOMBRE_EJEMPLO_PLANTILLA) {
      resultado.errores.push({
        fila: numeroFila,
        motivo: 'Es la fila de ejemplo de la plantilla; no se importó'
      })
      return
    }
    if (!nombre) {
      resultado.errores.push({ fila: numeroFila, motivo: 'Falta el nombre' })
      return
    }
    const rutTexto = texto(valor(fila, 'rut'))
    if (rutTexto && !validarRut(rutTexto)) {
      resultado.errores.push({ fila: numeroFila, motivo: `RUT no válido (${rutTexto})` })
      return
    }
    if (rutTexto) {
      const limpio = limpiarRut(rutTexto)
      if (vistos.has(limpio)) {
        resultado.repetidos.push({ fila: numeroFila, nombre })
        return
      }
      vistos.add(limpio)
    }

    const tipo = tipoDesde(texto(valor(fila, 'tipo')), rutTexto)
    const nTrabajadores = Math.max(0, Math.round(numero(valor(fila, 'nTrabajadores'))))
    const servicios: Servicio[] =
      tipo === 'persona_sin_giro' ? ['renta'] : ['contabilidad', 'renta']
    if (nTrabajadores > 0) servicios.push('remuneraciones')

    resultado.validos.push({
      ...clienteVacio(),
      nombre,
      rut: rutTexto ? formatearRut(rutTexto) : '',
      tipo,
      regimen: texto(valor(fila, 'regimen')),
      rubro: texto(valor(fila, 'rubro')),
      correo: texto(valor(fila, 'correo')),
      whatsapp: texto(valor(fila, 'whatsapp')),
      contactoNombre: texto(valor(fila, 'contactoNombre')),
      honorario: Math.max(0, numero(valor(fila, 'honorario'))),
      nTrabajadores,
      tieneTrabajadores: nTrabajadores > 0,
      notas: texto(valor(fila, 'notas')),
      servicios
    })
  })
  return resultado
}

/** Une clientes de otra copia del programa: por RUT, o por nombre si no tienen RUT. */
export function mezclarCartera(
  existentes: (ClienteNuevo & { id: number })[],
  entrantes: ClienteNuevo[]
): { nuevos: ClienteNuevo[]; actualizados: (ClienteNuevo & { id: number })[] } {
  const nuevos: ClienteNuevo[] = []
  const actualizados: (ClienteNuevo & { id: number })[] = []
  for (const e of entrantes) {
    const rut = limpiarRut(e.rut)
    const igual = existentes.find((x) =>
      rut ? limpiarRut(x.rut) === rut : !x.rut && normalizar(x.nombre) === normalizar(e.nombre)
    )
    if (igual) actualizados.push({ ...e, id: igual.id, archivado: igual.archivado })
    else nuevos.push({ ...e, id: undefined, archivado: false })
  }
  return { nuevos, actualizados }
}
