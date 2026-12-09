import { useEffect, useState } from 'react'
import { useNavegar } from '../navegacion'
import type { FilaPanel, PanelHoy } from '../../../shared/panel'
import { diasEntre, fechaLarga, nombrePeriodo } from '../../../shared/fechas'
import type { CodigoObligacion, Tarea } from '../../../shared/tipos'
import { EtiquetaEstado, textoError, useMensaje } from '../componentes/comunes'
import { ListaTareas } from '../componentes/ListaTareas'

const NOMBRE_CORTO: Record<CodigoObligacion, string> = {
  F29: 'el F29',
  F29_PAPEL: 'el F29 (no electrónicos)',
  PREVIRED: 'el pago de Previred',
  LRE: 'el Libro de Remuneraciones',
  DJ: 'las Declaraciones Juradas',
  F22: 'el F22',
  BALANCE: 'el plazo de balances'
}

type Filtro = 'todos' | 'atrasados' | 'semana' | 'listos'

function saludo(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches'
}

function Titular({ panel }: { panel: PanelHoy }): React.JSX.Element {
  const t = panel.titular
  if (!t) {
    const faltan = panel.resumen.total - panel.resumen.listos
    return (
      <div className="aviso exito" style={{ fontSize: 24 }}>
        {faltan === 0
          ? `¡Todo al día! No quedan tareas pendientes de ${nombrePeriodo(panel.periodo)}.`
          : `No hay vencimientos pendientes. ${faltan === 1 ? 'Queda 1 cliente' : `Quedan ${faltan} clientes`} con pasos por marcar.`}
      </div>
    )
  }
  const que = NOMBRE_CORTO[t.codigo]
  const clientes = `${t.clientesFaltan} ${t.clientesFaltan === 1 ? 'cliente' : 'clientes'}`
  let texto: string
  if (t.diasFaltan > 1)
    texto = `Faltan ${t.diasFaltan} días para ${que} (${fechaLarga(t.fecha)}). Te quedan ${clientes}.`
  else if (t.diasFaltan === 1) texto = `Mañana vence ${que}. Te quedan ${clientes}.`
  else if (t.diasFaltan === 0) texto = `Hoy vence ${que}. Te quedan ${clientes}.`
  else
    texto = `${que[0].toUpperCase()}${que.slice(1)} venció hace ${-t.diasFaltan} ${
      t.diasFaltan === -1 ? 'día' : 'días'
    } (${fechaLarga(t.fecha)}) y faltan ${clientes}.`
  const clase = t.diasFaltan < 0 ? 'error' : t.diasFaltan <= 3 ? '' : 'exito'
  return (
    <div
      className={`aviso ${clase}`}
      style={{ fontSize: 26, fontWeight: 600, padding: '22px 26px' }}
    >
      {texto}
    </div>
  )
}

export function Hoy(): React.JSX.Element {
  const navegar = useNavegar()
  const [panel, setPanel] = useState<PanelHoy | null>(null)
  const [nombre, setNombre] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [abiertos, setAbiertos] = useState<Set<number>>(new Set())
  const [, mostrar, Mensaje] = useMensaje()

  const cargar = (): void => {
    window.api
      .panelHoy()
      .then(setPanel)
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }
  useEffect(() => {
    cargar()
    window.api.ajustes().then((a) => setNombre(a.nombreUsuaria))
    // Si el programa queda abierto de un día para otro, la fecha y el mes se actualizan solos.
    const reloj = setInterval(cargar, 10 * 60 * 1000)
    window.addEventListener('focus', cargar)
    return () => {
      clearInterval(reloj)
      window.removeEventListener('focus', cargar)
    }
  }, [])

  const marcar = async (t: Tarea, hecho: boolean): Promise<void> => {
    try {
      await window.api.marcarTarea(t.id, hecho)
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
    cargar()
  }

  const alternar = (id: number): void => {
    setAbiertos((a) => {
      const nuevo = new Set(a)
      if (nuevo.has(id)) nuevo.delete(id)
      else nuevo.add(id)
      return nuevo
    })
  }

  if (!panel) return <p className="ayuda">Cargando…</p>

  const pasaFiltro = (f: FilaPanel): boolean => {
    if (filtro === 'atrasados') return f.estado === 'atrasado'
    if (filtro === 'listos') return f.estado === 'listo'
    if (filtro === 'semana')
      return f.estado !== 'listo' && !!f.proximo && diasEntre(panel.hoy, f.proximo.fecha) <= 7
    return true
  }
  const filas = panel.filas.filter(pasaFiltro)
  const atrasados = panel.filas.filter((f) => f.estado === 'atrasado').length
  const porcentaje = panel.resumen.total
    ? Math.round((panel.resumen.listos / panel.resumen.total) * 100)
    : 0

  return (
    <div style={{ maxWidth: 1100 }}>
      <h1 style={{ marginBottom: 4 }}>
        {saludo()}
        {nombre ? `, ${nombre}` : ''}
      </h1>
      <p className="ayuda" style={{ fontSize: 18 }}>
        Hoy es {fechaLarga(panel.hoy)}. Estás trabajando el mes de{' '}
        <b>{nombrePeriodo(panel.periodo)}</b>
        {panel.periodoAnual ? ` y la Operación Renta del ${nombrePeriodo(panel.periodoAnual)}` : ''}
        .
      </p>
      <Mensaje />

      {panel.resumen.total === 0 && panel.clientesActivos > 0 ? (
        <div className="aviso exito" style={{ fontSize: 22, marginTop: 20 }}>
          Este mes no hay tareas para tus {panel.clientesActivos} clientes. Las tareas aparecen
          según los servicios de cada uno (por ejemplo, la Operación Renta sale entre enero y
          abril).
        </div>
      ) : panel.resumen.total === 0 ? (
        <div className="tarjeta" style={{ marginTop: 20 }}>
          <h2 style={{ marginTop: 0 }}>Bienvenida a Oficina Contable</h2>
          <p>
            Para empezar, agrega tus clientes. Puedes hacerlo uno por uno o traerlos todos de una
            vez desde un Excel. Después, esta pantalla te va a mostrar cada día qué vence y qué
            cliente te falta.
          </p>
          <div className="fila-botones">
            <button className="btn" onClick={() => navegar({ pagina: 'importar' })}>
              Importar desde Excel
            </button>
            <button
              className="btn secundario"
              onClick={() => navegar({ pagina: 'ficha', id: null })}
            >
              Agregar un cliente
            </button>
          </div>
        </div>
      ) : (
        <>
          <Titular panel={panel} />

          <div className="tarjeta">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20 }}>
              <span>
                <b>{panel.resumen.listos}</b> de <b>{panel.resumen.total}</b> clientes listos
              </span>
              <span className="ayuda">{porcentaje}%</span>
            </div>
            <div className="barra">
              <div style={{ width: `${porcentaje}%` }} />
            </div>
          </div>

          <div className="filtros">
            {(
              [
                ['todos', `Todos (${panel.filas.length})`],
                ['atrasados', `Atrasados (${atrasados})`],
                ['semana', 'Vencen esta semana'],
                ['listos', `Listos (${panel.resumen.listos})`]
              ] as [Filtro, string][]
            ).map(([f, texto]) => (
              <button key={f} className={filtro === f ? 'activo' : ''} onClick={() => setFiltro(f)}>
                {texto}
              </button>
            ))}
          </div>

          {filas.length === 0 && <div className="aviso">No hay clientes en este grupo.</div>}

          {filas.map((f) => {
            const abierto = abiertos.has(f.cliente.id)
            return (
              <div key={f.cliente.id} className="tarjeta" style={{ padding: '16px 22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{ fontSize: 21, fontWeight: 700, cursor: 'pointer' }}
                      onClick={() => navegar({ pagina: 'ficha', id: f.cliente.id })}
                      title="Abrir ficha del cliente"
                    >
                      {f.cliente.nombre}
                    </div>
                    <div className="ayuda">
                      {f.total - f.pendientes} de {f.total} pasos hechos
                      {f.proximo && f.estado !== 'listo'
                        ? ` · ${f.proximo.nombre}: ${fechaLarga(f.proximo.fecha)}`
                        : ''}
                    </div>
                  </div>
                  <EtiquetaEstado estado={f.estado} />
                  <button className="btn secundario chico" onClick={() => alternar(f.cliente.id)}>
                    {abierto ? 'Cerrar' : 'Ver pasos'}
                  </button>
                </div>
                {abierto && (
                  <div
                    style={{ marginTop: 14, borderTop: '1px solid var(--borde)', paddingTop: 12 }}
                  >
                    <ListaTareas tareas={f.tareas} onMarcar={marcar} />
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
