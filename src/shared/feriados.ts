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
