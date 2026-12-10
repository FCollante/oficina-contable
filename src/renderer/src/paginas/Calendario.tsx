import { useEffect, useState } from 'react'
import { vencimientosDelMes } from '../../../shared/calendario'
import { nombrePeriodo } from '../../../shared/fechas'
import type { Feriado } from '../../../shared/feriados'
import type { CodigoObligacion, Recordatorio, Regla } from '../../../shared/tipos'

const CORTO: Record<CodigoObligacion, string> = {
  F29: 'F29',
  F29_PAPEL: 'F29 no electrónicos',
  PREVIRED: 'Previred',
  LRE: 'Libro de Remuneraciones',
  DJ: 'Declaraciones Juradas',
  F22: 'Operación Renta (F22)',
  BALANCE: 'Balances'
}

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

function texto(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Mes completo con vencimientos, feriados y recordatorios propios. */
export function Calendario(): React.JSX.Element {
  const hoy = texto(new Date())
  const [mes, setMes] = useState(hoy.slice(0, 7))
  const [reglas, setReglas] = useState<Regla[]>([])
  const [feriados, setFeriados] = useState<Feriado[]>([])
  const [notas, setNotas] = useState<Recordatorio[]>([])

  useEffect(() => {
    window.api.reglas().then(setReglas)
    window.api.feriados().then(setFeriados)
    window.api.recordatorios().then(setNotas)
  }, [])

  const [anio, numeroMes] = mes.split('-').map(Number)
  const mover = (delta: number): void => {
    const d = new Date(anio, numeroMes - 1 + delta, 1)
    setMes(texto(d).slice(0, 7))
  }

  const setFeriadosFechas = new Set(feriados.map((f) => f.fecha))
  const vencimientos = reglas.length ? vencimientosDelMes(mes, reglas, setFeriadosFechas) : []

  // Semanas completas de lunes a domingo
  const primero = new Date(anio, numeroMes - 1, 1)
  const inicio = new Date(primero)
  inicio.setDate(1 - ((primero.getDay() + 6) % 7))
  const dias: Date[] = []
  for (let d = new Date(inicio); dias.length < 42; d.setDate(d.getDate() + 1)) {
    if (dias.length >= 35 && d.getMonth() !== numeroMes - 1 && d.getDay() === 1) break
    dias.push(new Date(d))
  }

  return (
    <div className="pagina">
      <div className="encabezado">
        <div>
          <h1>Calendario</h1>
          <p className="ayuda">
            Vencimientos del SII, Previred y la Dirección del Trabajo, con los feriados y tus
            recordatorios.
          </p>
        </div>
        <div className="selector-mes">
          <button
            className="btn secundario chico"
            aria-label="Mes anterior"
            onClick={() => mover(-1)}
          >
            ←
          </button>
          <b>{nombrePeriodo(mes)}</b>
          <button
            className="btn secundario chico"
            aria-label="Mes siguiente"
            onClick={() => mover(1)}
          >
            →
          </button>
          {mes !== hoy.slice(0, 7) && (
            <button className="btn secundario chico" onClick={() => setMes(hoy.slice(0, 7))}>
              Volver a hoy
            </button>
          )}
        </div>
      </div>

      <div className="tarjeta sin-relleno">
        <div className="calendario">
          {DIAS.map((d) => (
            <div key={d} className="cabeza">
              {d}
            </div>
          ))}
          {dias.map((d) => {
            const fecha = texto(d)
            const feriado = feriados.find((f) => f.fecha === fecha)
            const finDeSemana = d.getDay() === 0 || d.getDay() === 6
            const clases = [
              'dia',
              d.getMonth() !== numeroMes - 1 ? 'fuera' : '',
              finDeSemana || feriado ? 'inhabil' : '',
              fecha === hoy ? 'hoy' : ''
            ]
            return (
              <div key={fecha} className={clases.join(' ')}>
                <div className="numero">{d.getDate()}</div>
                {feriado && <div className="marca feriado">{feriado.nombre}</div>}
                {vencimientos
                  .filter((v) => v.fecha === fecha)
                  .map((v) => (
                    <div key={v.codigo} className="marca" title={v.nombre}>
                      {CORTO[v.codigo]}
                    </div>
                  ))}
                {notas
                  .filter((n) => n.fecha === fecha && !n.hechoEn)
                  .map((n) => (
                    <div key={n.id} className="marca nota">
                      {n.texto}
                    </div>
                  ))}
              </div>
            )
          })}
        </div>
      </div>
      <p className="ayuda">
        Las fechas ya están corridas al siguiente día hábil cuando caen en fin de semana o feriado.
        Se pueden cambiar en Ajustes.
      </p>
    </div>
  )
}
