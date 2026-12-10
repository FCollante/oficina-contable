import { useEffect, useState } from 'react'
import { useNavegar } from '../navegacion'
import type { FilaPanel, PanelHoy, Vencimiento } from '../../../shared/panel'
import { MESES, diasEntre, fechaLarga, nombrePeriodo } from '../../../shared/fechas'
import type { CodigoObligacion, Recordatorio, Tarea } from '../../../shared/tipos'
import { EtiquetaEstado, IconoBuscar, textoError, useMensaje } from '../componentes/comunes'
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

const NOMBRE_LISTA: Record<CodigoObligacion, string> = {
  F29: 'F29',
  F29_PAPEL: 'F29 de no electrónicos',
  PREVIRED: 'Previred',
  LRE: 'Libro de Remuneraciones',
  DJ: 'Declaraciones Juradas',
  F22: 'Operación Renta (F22)',
  BALANCE: 'Balances terminados'
}

type Filtro = 'todos' | 'atrasados' | 'semana' | 'listos'

function saludo(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches'
}

function clientesTexto(n: number): string {
  return `${n} ${n === 1 ? 'cliente' : 'clientes'}`
}

/** Hoja de calendario de escritorio con una fecha. */
function Hoja({ fecha }: { fecha: string }): React.JSX.Element {
  const [, mes, dia] = fecha.split('-').map(Number)
  return (
    <div className="hoja" aria-hidden="true">
      <div className="mes">{MESES[mes - 1]}</div>
      <div className="dia">{dia}</div>
      <div className="semana">{fechaLarga(fecha).split(' ')[0]}</div>
    </div>
  )
}

function Titular({ panel }: { panel: PanelHoy }): React.JSX.Element {
  const t = panel.titular
  const { listos, total } = panel.resumen
  const porcentaje = total ? Math.round((listos / total) * 100) : 0
  const avance = (
    <div className="avance">
      <b>{listos}</b> de <b>{total}</b> clientes listos
      <div className="barra">
        <div style={{ width: `${porcentaje}%` }} />
      </div>
    </div>
  )

  if (!t) {
    const faltan = total - listos
    return (
      <div className="titular listo">
        <Hoja fecha={panel.hoy} />
        <div>
          <div className="frase" style={{ color: 'var(--verde)' }}>
            {faltan === 0
              ? `Todo al día. No quedan tareas pendientes de ${nombrePeriodo(panel.periodo)}.`
              : `No hay vencimientos pendientes. ${faltan === 1 ? 'Queda 1 cliente' : `Quedan ${faltan} clientes`} con pasos por marcar.`}
          </div>
          {avance}
        </div>
      </div>
    )
  }

  const que = NOMBRE_CORTO[t.codigo]
  const clientes = clientesTexto(t.clientesFaltan)
  let texto: string
  if (t.diasFaltan > 1) texto = `Faltan ${t.diasFaltan} días para ${que}. Te quedan ${clientes}.`
  else if (t.diasFaltan === 1) texto = `Mañana vence ${que}. Te quedan ${clientes}.`
  else if (t.diasFaltan === 0) texto = `Hoy vence ${que}. Te quedan ${clientes}.`
  else
    texto = `${que[0].toUpperCase()}${que.slice(1)} venció hace ${-t.diasFaltan} ${
      t.diasFaltan === -1 ? 'día' : 'días'
    } y faltan ${clientes}.`

  return (
    <div className={`titular ${t.diasFaltan < 0 ? 'atrasado' : ''}`}>
      <Hoja fecha={t.fecha} />
      <div>
        <div className="frase">{texto}</div>
        {avance}
      </div>
    </div>
  )
}

function LoQueViene({ vencimientos }: { vencimientos: Vencimiento[] }): React.JSX.Element {
  return (
    <div className="tarjeta">
      <h2>Lo que viene</h2>
      {vencimientos.length === 0 ? (
        <p className="ayuda">No hay fechas con clientes pendientes.</p>
      ) : (
        <ul className="proximos">
          {vencimientos.map((v) => {
            const [, mes, dia] = v.fecha.split('-').map(Number)
            const cuando =
              v.diasFaltan < 0
                ? `Venció hace ${-v.diasFaltan} ${v.diasFaltan === -1 ? 'día' : 'días'}`
                : v.diasFaltan === 0
                  ? 'Vence hoy'
                  : v.diasFaltan === 1
                    ? 'Vence mañana'
                    : `${fechaLarga(v.fecha).split(' ')[0]}, en ${v.diasFaltan} días`
            return (
              <li key={`${v.codigo}-${v.fecha}`} className={v.diasFaltan < 0 ? 'vencido' : ''}>
                <div className="fecha">
                  <b>{dia}</b>
                  <span>{MESES[mes - 1].slice(0, 3)}</span>
                </div>
                <div className="que">
                  <b>{NOMBRE_LISTA[v.codigo]}</b>
                  <span>{cuando}</span>
                </div>
                <div className="cuantos">{clientesTexto(v.clientesFaltan)}</div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Notas propias con fecha opcional: lo que no es de un cliente en particular. */
function Recordatorios({ hoy }: { hoy: string }): React.JSX.Element {
  const [lista, setLista] = useState<Recordatorio[]>([])
  const [texto, setTexto] = useState('')
  const [fecha, setFecha] = useState('')
  const [, mostrar, Mensaje] = useMensaje()

  const cargar = (): void => {
    window.api.recordatorios().then(setLista)
  }
  useEffect(cargar, [])

  const hacer = (fn: () => Promise<unknown>): void => {
    fn()
      .then(cargar)
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }
  const agregar = (): void => {
    hacer(async () => {
      await window.api.guardarRecordatorio({ texto, fecha: fecha || null })
      setTexto('')
      setFecha('')
    })
  }
  const cuando = (r: Recordatorio): string => {
    if (!r.fecha) return ''
    const dias = diasEntre(hoy, r.fecha)
    if (dias < 0) return `hace ${-dias} ${dias === -1 ? 'día' : 'días'}`
    if (dias === 0) return 'hoy'
    if (dias === 1) return 'mañana'
    return fechaLarga(r.fecha).split(' ').slice(0, 2).join(' ')
  }
  // Los hechos se ven solo el día en que se marcaron; después dejan de aparecer.
  const visibles = lista.filter((r) => !r.hechoEn || r.hechoEn === hoy)

  return (
    <div className="tarjeta">
      <h2>Mis recordatorios</h2>
      <Mensaje />
      {visibles.length === 0 && (
        <p className="ayuda">Anota aquí lo que no quieres olvidar, con o sin fecha.</p>
      )}
      <ul className="recordatorios">
        {visibles.map((r) => (
          <li key={r.id}>
            <label className={`casilla ${r.hechoEn ? 'hecha' : ''}`}>
              <input
                type="checkbox"
                checked={!!r.hechoEn}
                onChange={(e) => hacer(() => window.api.marcarRecordatorio(r.id, e.target.checked))}
              />
              <span>{r.texto}</span>
            </label>
            {!r.hechoEn && r.fecha && (
              <span className={`cuando ${r.fecha < hoy ? 'vencido' : ''}`}>{cuando(r)}</span>
            )}
            <button
              className="quitar"
              title="Borrar recordatorio"
              aria-label={`Borrar recordatorio: ${r.texto}`}
              onClick={() => hacer(() => window.api.borrarRecordatorio(r.id))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="nuevo-recordatorio">
        <input
          type="text"
          placeholder="Por ejemplo: llamar a la notaría"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && agregar()}
        />
        <input
          type="date"
          value={fecha}
          min={hoy}
          onChange={(e) => setFecha(e.target.value)}
          title="Fecha (opcional)"
        />
        <button className="btn secundario" onClick={agregar}>
          Anotar
        </button>
      </div>
    </div>
  )
}

export function Hoy(): React.JSX.Element {
  const navegar = useNavegar()
  const [panel, setPanel] = useState<PanelHoy | null>(null)
  const [nombre, setNombre] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [busqueda, setBusqueda] = useState('')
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se carga al entrar; la función se crea de nuevo en cada render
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
    const t = busqueda.trim().toLowerCase()
    if (t && !f.cliente.nombre.toLowerCase().includes(t) && !f.cliente.rut.includes(t)) return false
    if (filtro === 'atrasados') return f.estado === 'atrasado'
    if (filtro === 'listos') return f.estado === 'listo'
    if (filtro === 'semana')
      return f.estado !== 'listo' && !!f.proximo && diasEntre(panel.hoy, f.proximo.fecha) <= 7
    return true
  }
  const filas = panel.filas.filter(pasaFiltro)
  const atrasados = panel.filas.filter((f) => f.estado === 'atrasado').length

  return (
    <div className="pagina">
      <div className="encabezado">
        <div>
          <h1>
            {saludo()}
            {nombre ? `, ${nombre}` : ''}
          </h1>
          <p className="ayuda" style={{ fontSize: 18 }}>
            Hoy es {fechaLarga(panel.hoy)}. Estás trabajando <b>{nombrePeriodo(panel.periodo)}</b>
            {panel.periodoAnual
              ? ` y la Operación Renta del ${nombrePeriodo(panel.periodoAnual)}`
              : ''}
            .
          </p>
        </div>
        {panel.resumen.total > 0 && (
          <div className="fila-botones">
            <button
              className="btn secundario"
              onClick={() =>
                window.api
                  .exportarEstadoMes()
                  .then((ok) => ok && mostrar({ tipo: 'exito', texto: 'Excel guardado.' }))
                  .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
              }
            >
              Guardar el mes en Excel
            </button>
          </div>
        )}
      </div>
      <Mensaje />

      {panel.resumen.total === 0 && panel.clientesActivos > 0 ? (
        <div className="tarjeta vacio">
          <h2>Este mes no hay tareas para tus {clientesTexto(panel.clientesActivos)}</h2>
          <p>
            Las tareas aparecen según los servicios de cada cliente. Por ejemplo, la Operación Renta
            sale entre enero y abril.
          </p>
          <div className="fila-botones">
            <button className="btn secundario" onClick={() => navegar({ pagina: 'clientes' })}>
              Ver mis clientes
            </button>
          </div>
        </div>
      ) : panel.resumen.total === 0 ? (
        <div className="tarjeta vacio">
          <h2>Para empezar, agrega tus clientes</h2>
          <p>
            Puedes traerlos todos de una vez desde un Excel o agregarlos uno por uno. Después, esta
            pantalla te muestra cada día qué vence y qué cliente te falta.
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
        <div className="dos-columnas">
          <div>
            <Titular panel={panel} />

            <div className="barra-herramientas">
              <div className="filtros">
                {(
                  [
                    ['todos', `Todos (${panel.filas.length})`],
                    ['atrasados', `Atrasados (${atrasados})`],
                    ['semana', 'Vencen esta semana'],
                    ['listos', `Listos (${panel.resumen.listos})`]
                  ] as [Filtro, string][]
                ).map(([f, texto]) => (
                  <button
                    key={f}
                    className={filtro === f ? 'activo' : ''}
                    onClick={() => setFiltro(f)}
                  >
                    {texto}
                  </button>
                ))}
              </div>
              {panel.filas.length > 6 && (
                <div className="buscador">
                  <IconoBuscar />
                  <input
                    type="search"
                    placeholder="Buscar cliente…"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="tarjeta sin-relleno lista">
              {filas.length === 0 && <div className="vacio">No hay clientes en este grupo.</div>}
              {filas.map((f) => {
                const abierto = abiertos.has(f.cliente.id)
                const hechos = f.total - f.pendientes
                return (
                  <div key={f.cliente.id}>
                    <div className="fila">
                      <div className="principal">
                        <button
                          className="enlace nombre"
                          onClick={() => navegar({ pagina: 'ficha', id: f.cliente.id })}
                          title="Abrir la ficha del cliente"
                        >
                          {f.cliente.nombre}
                        </button>
                        <div className="ayuda">
                          {f.proximo && f.estado !== 'listo'
                            ? `${f.proximo.nombre}: ${fechaLarga(f.proximo.fecha)}`
                            : f.estado === 'listo'
                              ? 'Todos los pasos hechos'
                              : 'Sin fechas pendientes'}
                        </div>
                      </div>
                      <div className="mini-avance">
                        <small>
                          {hechos} de {f.total} pasos
                        </small>
                        <div className="barra">
                          <div style={{ width: `${(hechos / f.total) * 100}%` }} />
                        </div>
                      </div>
                      <EtiquetaEstado estado={f.estado} />
                      <button
                        className="btn secundario chico"
                        style={{ minWidth: 112 }}
                        onClick={() => alternar(f.cliente.id)}
                      >
                        {abierto ? 'Cerrar' : 'Ver pasos'}
                      </button>
                    </div>
                    {abierto && (
                      <div className="detalle">
                        <ListaTareas tareas={f.tareas} onMarcar={marcar} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="lateral">
            <LoQueViene vencimientos={panel.vencimientos} />
            <Recordatorios hoy={panel.hoy} />
          </div>
        </div>
      )}
    </div>
  )
}
