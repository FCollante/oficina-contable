export interface Feriado {
  fecha: string // YYYY-MM-DD
  nombre: string
}

/** Feriados legales de Chile precargados. Se pueden corregir en Ajustes. */
export const FERIADOS_INICIALES: Feriado[] = [
  { fecha: '2026-01-01', nombre: 'Año Nuevo' },
  { fecha: '2026-04-03', nombre: 'Viernes Santo' },
  { fecha: '2026-04-04', nombre: 'Sábado Santo' },
  { fecha: '2026-05-01', nombre: 'Día del Trabajo' },
  { fecha: '2026-05-21', nombre: 'Glorias Navales' },
  { fecha: '2026-06-21', nombre: 'Día de los Pueblos Indígenas' },
  { fecha: '2026-06-29', nombre: 'San Pedro y San Pablo' },
  { fecha: '2026-07-16', nombre: 'Virgen del Carmen' },
  { fecha: '2026-08-15', nombre: 'Asunción de la Virgen' },
  { fecha: '2026-09-18', nombre: 'Independencia Nacional' },
  { fecha: '2026-09-19', nombre: 'Glorias del Ejército' },
  { fecha: '2026-10-12', nombre: 'Encuentro de Dos Mundos' },
  { fecha: '2026-10-31', nombre: 'Iglesias Evangélicas' },
  { fecha: '2026-11-01', nombre: 'Todos los Santos' },
  { fecha: '2026-12-08', nombre: 'Inmaculada Concepción' },
  { fecha: '2026-12-25', nombre: 'Navidad' },
  { fecha: '2027-01-01', nombre: 'Año Nuevo' },
  { fecha: '2027-03-26', nombre: 'Viernes Santo' },
  { fecha: '2027-03-27', nombre: 'Sábado Santo' },
  { fecha: '2027-05-01', nombre: 'Día del Trabajo' },
  { fecha: '2027-05-21', nombre: 'Glorias Navales' },
  { fecha: '2027-06-21', nombre: 'Día de los Pueblos Indígenas' },
  { fecha: '2027-06-28', nombre: 'San Pedro y San Pablo' },
  { fecha: '2027-07-16', nombre: 'Virgen del Carmen' },
  { fecha: '2027-08-15', nombre: 'Asunción de la Virgen' },
  { fecha: '2027-09-18', nombre: 'Independencia Nacional' },
  { fecha: '2027-09-19', nombre: 'Glorias del Ejército' },
  { fecha: '2027-10-11', nombre: 'Encuentro de Dos Mundos' },
  { fecha: '2027-10-31', nombre: 'Iglesias Evangélicas' },
  { fecha: '2027-11-01', nombre: 'Todos los Santos' },
  { fecha: '2027-12-08', nombre: 'Inmaculada Concepción' },
  { fecha: '2027-12-25', nombre: 'Navidad' }
]

function fecha(anio: number, mes: number, dia: number): Date {
  return new Date(Date.UTC(anio, mes - 1, dia))
}

function texto(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function masDias(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86_400_000)
}

/** Domingo de Pascua (algoritmo gregoriano anónimo). */
function pascua(anio: number): Date {
  const a = anio % 19
  const b = Math.floor(anio / 100)
  const c = anio % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return fecha(anio, mes, dia)
}

/** Ley 19.668: martes, miércoles o jueves → lunes de esa semana; viernes → lunes siguiente. */
function trasladarALunes(d: Date): Date {
  const dia = d.getUTCDay()
  if (dia >= 2 && dia <= 4) return masDias(d, -(dia - 1))
  if (dia === 5) return masDias(d, 3)
  return d
}

/** Día del solsticio de invierno en Chile (UTC-4), aproximado a partir del de 2000. */
function solsticio(anio: number): Date {
  const base = Date.UTC(2000, 5, 21, 1, 48)
  const instante = base + (anio - 2000) * 365.24219 * 86_400_000 - 4 * 3_600_000
  const d = new Date(instante)
  return fecha(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
}

/** Feriados legales de Chile de cualquier año. Las fechas que dependen de leyes nuevas se pueden corregir en Ajustes. */
export function feriadosDelAnio(anio: number): Feriado[] {
  const lista: [Date, string][] = [
    [fecha(anio, 1, 1), 'Año Nuevo'],
    [masDias(pascua(anio), -2), 'Viernes Santo'],
    [masDias(pascua(anio), -1), 'Sábado Santo'],
    [fecha(anio, 5, 1), 'Día del Trabajo'],
    [fecha(anio, 5, 21), 'Glorias Navales'],
    [solsticio(anio), 'Día de los Pueblos Indígenas'],
    [trasladarALunes(fecha(anio, 6, 29)), 'San Pedro y San Pablo'],
    [fecha(anio, 7, 16), 'Virgen del Carmen'],
    [fecha(anio, 8, 15), 'Asunción de la Virgen'],
    [fecha(anio, 9, 18), 'Independencia Nacional'],
    [fecha(anio, 9, 19), 'Glorias del Ejército'],
    [trasladarALunes(fecha(anio, 10, 12)), 'Encuentro de Dos Mundos'],
    [fecha(anio, 11, 1), 'Todos los Santos'],
    [fecha(anio, 12, 8), 'Inmaculada Concepción'],
    [fecha(anio, 12, 25), 'Navidad']
  ]
  const dieciocho = fecha(anio, 9, 18).getUTCDay()
  if (dieciocho === 2) lista.push([fecha(anio, 9, 17), 'Fiestas Patrias (feriado adicional)'])
  if (dieciocho === 3) lista.push([fecha(anio, 9, 20), 'Fiestas Patrias (feriado adicional)'])
  // Iglesias Evangélicas: si cae martes pasa al viernes anterior; si cae miércoles, al viernes siguiente.
  const evangelicas = fecha(anio, 10, 31)
  const diaEv = evangelicas.getUTCDay()
  lista.push([
    diaEv === 2 ? masDias(evangelicas, -4) : diaEv === 3 ? masDias(evangelicas, 2) : evangelicas,
    'Iglesias Evangélicas'
  ])
  return lista
    .map(([d, nombre]) => ({ fecha: texto(d), nombre }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
}
