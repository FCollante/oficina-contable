// Fechas como texto "YYYY-MM-DD" y cálculos en UTC para no depender de la zona horaria.

const DIA_MS = 86_400_000

function aFecha(texto: string): Date {
  const [a, m, d] = texto.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d))
}

function aTexto(fecha: Date): string {
  return fecha.toISOString().slice(0, 10)
}

function sumarDias(texto: string, dias: number): string {
  return aTexto(new Date(aFecha(texto).getTime() + dias * DIA_MS))
}

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0')
}

export function esHabil(fecha: string, feriados: Set<string>): boolean {
  const dia = aFecha(fecha).getUTCDay()
  return dia !== 0 && dia !== 6 && !feriados.has(fecha)
}

export function siguienteHabil(fecha: string, feriados: Set<string>): string {
  let actual = fecha
  while (!esHabil(actual, feriados)) actual = sumarDias(actual, 1)
  return actual
}

/** "2026-12-09" → "2026-11" */
export function periodoAnterior(hoy: string): string {
  const [a, m] = hoy.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${dosDigitos(m - 1)}`
}

/** Vence el día `dia` del mes siguiente al período, corrido al siguiente día hábil. */
export function vencimientoMensual(periodo: string, dia: number, feriados: Set<string>): string {
  const [a, m] = periodo.split('-').map(Number)
  const anio = m === 12 ? a + 1 : a
  const mes = m === 12 ? 1 : m + 1
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  const fecha = `${anio}-${dosDigitos(mes)}-${dosDigitos(Math.min(dia, ultimoDia))}`
  return siguienteHabil(fecha, feriados)
}

export function vencimientoAnual(
  anio: number,
  mes: number,
  dia: number,
  feriados: Set<string>
): string {
  return siguienteHabil(`${anio}-${dosDigitos(mes)}-${dosDigitos(dia)}`, feriados)
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / DIA_MS)
}

export const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
]

/** "2026-12-21" → "lunes 21 de diciembre" */
export function fechaLarga(fecha: string): string {
  const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
  const f = aFecha(fecha)
  return `${dias[f.getUTCDay()]} ${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}`
}

/** "2026-11" → "noviembre 2026"; "2026" → "año 2026" */
export function nombrePeriodo(periodo: string): string {
  if (periodo.length === 4) return `año ${periodo}`
  const [a, m] = periodo.split('-').map(Number)
  return `${MESES[m - 1]} ${a}`
}
