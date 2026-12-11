import { useEffect, useState } from 'react'
import type { Avance } from '../../../main/envios/cola'
import {
  NOMBRE_ESTADO_ENVIO,
  type Candidato,
  type Envio,
  type EstadoEnvio,
  type TipoEnvio
} from '../../../shared/envios'
import { nombrePeriodo, periodoAnterior } from '../../../shared/fechas'
import { Modal, textoError, useMensaje } from '../componentes/comunes'

const NOMBRE_TIPO: Record<TipoEnvio, string> = { LRE: 'LRE' }

interface Lista {
  tipo: TipoEnvio
  periodo: string
  candidatos: Candidato[]
  envios: Envio[]
}

const AVISO_REVISAR = 'Entra a Mi DT y mira si este mes quedó cargado antes de hacer nada más.'

/** Color del semáforo para cada estado. */
const CLASE_ESTADO: Record<EstadoEnvio, string> = {
  en_espera: 'pendiente',
  en_curso: 'en_proceso',
  enviado: 'listo',
  ya_estaba: 'listo',
  detenido: 'atrasado',
  revisar: 'atrasado',
  probado: 'pendiente'
}

function hoy(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function moverMes(periodo: string, delta: number): string {
  const [a, m] = periodo.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** Marcadas por defecto: las que no están hechas a mano ni tienen un envío que no se repite. */
function marcadasPorDefecto(candidatos: Candidato[], envios: Envio[]): Set<number> {
  const listos = new Set(
    envios
      .filter((e) => e.estado === 'enviado' || e.estado === 'ya_estaba' || e.estado === 'revisar')
      .map((e) => e.clienteId)
  )
  return new Set(
    candidatos.filter((c) => !c.marcadoAMano && !listos.has(c.clienteId)).map((c) => c.clienteId)
  )
}

export function IconoEnvios(): React.JSX.Element {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 3L10 14M21 3l-7 18-4-7-7-4 18-7z" />
    </svg>
  )
}

/** Envía el LRE de varias empresas a la Dirección del Trabajo, una tras otra. */
export function Envios(): React.JSX.Element {
  const ultimoMes = periodoAnterior(hoy())
  const [tipo, setTipo] = useState<TipoEnvio>('LRE')
  const [periodo, setPeriodo] = useState(ultimoMes)
  const [soloProbar, setSoloProbar] = useState(false)
  /** La lista, con el tipo y el mes a que corresponde. */
  const [datos, setDatos] = useState<Lista | null>(null)
  const [marcadas, setMarcadas] = useState<Set<number>>(new Set())
  const [avance, setAvance] = useState<Avance | null>(null)
  const [confirmar, setConfirmar] = useState<number[] | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [, mostrar, Mensaje] = useMensaje()
  // Si al entrar ya hay una corrida, la pantalla se pone en su mes antes de cargar la lista.
  const [listo, setListo] = useState(false)
  const corriendo = !!avance?.corriendo

  const mostrarLista = (d: Lista): void => {
    setDatos(d)
    setMarcadas(marcadasPorDefecto(d.candidatos, d.envios))
  }
  const cargar = (): void => {
    window.api
      .candidatosEnvio(tipo, periodo)
      .then((d) => mostrarLista({ ...d, tipo, periodo }))
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }

  /** Mira cómo va la corrida; si ya terminó, vuelve a leer la lista. */
  const seguir = (): Promise<Avance | null> =>
    window.api
      .avanceEnvios()
      .then((a) => {
        setAvance(a)
        if (!a.corriendo) setCancelando(false)
        return a
      })
      // Con el programa bloqueado no se puede mirar: se vuelve a intentar en la próxima vuelta.
      .catch(() => null)

  useEffect(() => {
    seguir().then((a) => {
      if (a?.corriendo && a.tipo && a.periodo) {
        setTipo(a.tipo)
        setPeriodo(a.periodo)
        setSoloProbar(a.soloProbar)
      }
      setListo(true)
    })
  }, [])

  useEffect(() => {
    if (!listo) return
    // Si se cambia de mes antes de que llegue la respuesta, esa respuesta ya no sirve.
    let vigente = true
    window.api
      .candidatosEnvio(tipo, periodo)
      .then((d) => vigente && mostrarLista({ ...d, tipo, periodo }))
      .catch((e) => vigente && mostrar({ tipo: 'error', texto: textoError(e) }))
    return () => {
      vigente = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se recarga al cambiar el mes o el tipo
  }, [listo, tipo, periodo])

  // Mientras corre, el avance se consulta cada segundo. Al terminar se recarga la lista.
  useEffect(() => {
    if (!corriendo) return
    const reloj = setInterval(() => {
      seguir().then((a) => {
        if (a && !a.corriendo) cargar()
      })
    }, 1000)
    return () => clearInterval(reloj)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el reloj vive mientras corre
  }, [corriendo])

  // Al volver a la ventana (o tras desbloquear) se pone al día.
  useEffect(() => {
    const alVolver = (): void => {
      seguir().then((a) => {
        if (a && !a.corriendo) cargar()
      })
    }
    window.addEventListener('focus', alVolver)
    return () => window.removeEventListener('focus', alVolver)
  })

  const iniciar = (clienteIds: number[]): void => {
    setConfirmar(null)
    window.api
      .iniciarEnvios({ tipo, periodo, clienteIds, soloProbar })
      .then(() => seguir())
      .then((a) => {
        if (a && !a.corriendo) cargar()
      })
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }

  /** Un envío de verdad pide confirmación; una prueba parte de inmediato. */
  const pedir = (clienteIds: number[]): void => {
    if (clienteIds.length === 0) return
    if (soloProbar) iniciar(clienteIds)
    else setConfirmar(clienteIds)
  }

  const cancelar = (): void => {
    setCancelando(true)
    window.api.cancelarEnvios().catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }

  const verComprobante = (envioId: number): void => {
    window.api
      .abrirComprobante(envioId)
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }

  const encabezado = (
    <div className="encabezado">
      <div>
        <h1>Envíos</h1>
        <p className="ayuda">
          {NOMBRE_TIPO[tipo]} · {nombrePeriodo(periodo)}. El programa entra a cada sitio y sube lo
          de cada empresa, una tras otra.
        </p>
      </div>
    </div>
  )

  if (!datos)
    return (
      <div className="pagina">
        {encabezado}
        <Mensaje />
        <p className="ayuda">Cargando…</p>
      </div>
    )

  // Recién cambiado el mes, la lista anterior no se muestra ni se puede enviar.
  const alDia = datos.tipo === tipo && datos.periodo === periodo
  const candidatosDelMes = alDia ? datos.candidatos : []
  // Lo que dice la base, y encima lo que va pasando en la corrida de este mes.
  const envioDe = new Map(datos.envios.map((e) => [e.clienteId, e]))
  if (avance?.corriendo && avance.tipo === tipo && avance.periodo === periodo)
    for (const e of avance.envios) envioDe.set(e.clienteId, e)
  const filas = candidatosDelMes
    .map((c) => ({ c, e: envioDe.get(c.clienteId) ?? null }))
    // Las que hay que revisar en la DT van primero.
    .sort((a, b) => Number(b.e?.estado === 'revisar') - Number(a.e?.estado === 'revisar'))
  const elegidas = candidatosDelMes.map((c) => c.clienteId).filter((id) => marcadas.has(id))
  const n = elegidas.length

  const cambiarMarca = (id: number, si: boolean): void => {
    const nuevas = new Set(marcadas)
    if (si) nuevas.add(id)
    else nuevas.delete(id)
    setMarcadas(nuevas)
  }

  return (
    <div className="pagina envios">
      {encabezado}

      <div className="barra-herramientas">
        <select
          aria-label="Qué enviar"
          value={tipo}
          disabled={corriendo}
          onChange={(e) => setTipo(e.target.value as TipoEnvio)}
        >
          {(Object.keys(NOMBRE_TIPO) as TipoEnvio[]).map((t) => (
            <option key={t} value={t}>
              {NOMBRE_TIPO[t]}
            </option>
          ))}
        </select>
        <div className="selector-mes">
          <button
            className="btn secundario chico"
            aria-label="Mes anterior"
            disabled={corriendo}
            onClick={() => setPeriodo(moverMes(periodo, -1))}
          >
            ←
          </button>
          <b>{nombrePeriodo(periodo)}</b>
          <button
            className="btn secundario chico"
            aria-label="Mes siguiente"
            disabled={corriendo || periodo >= ultimoMes}
            onClick={() => setPeriodo(moverMes(periodo, 1))}
          >
            →
          </button>
        </div>
        <label className="casilla">
          <input
            type="checkbox"
            checked={soloProbar}
            disabled={corriendo}
            onChange={(e) => setSoloProbar(e.target.checked)}
          />
          <span>Probar sin enviar</span>
        </label>
        <div style={{ flex: 1 }} />
        {corriendo ? (
          <button className="btn peligro" disabled={cancelando} onClick={cancelar}>
            {cancelando ? 'Cancelando…' : 'Cancelar'}
          </button>
        ) : (
          <button className="btn" disabled={n === 0} onClick={() => pedir(elegidas)}>
            {soloProbar ? `Probar ${n}` : `Enviar ${n}`}
          </button>
        )}
      </div>
      <Mensaje />
      {corriendo && (
        <div className="aviso">
          {avance?.soloProbar
            ? 'Probando: el programa hace todo menos el último clic que envía.'
            : 'Enviando. Puedes mirar el avance aquí; no cierres el programa ni la ventana de Edge.'}
          {cancelando && ' Se termina la empresa en curso y después se detiene.'}
        </div>
      )}

      {!alDia ? (
        <p className="ayuda">Cargando…</p>
      ) : filas.length === 0 ? (
        <div className="tarjeta vacio">
          <h2>
            No hay empresas con {NOMBRE_TIPO[tipo]} en {nombrePeriodo(periodo)}
          </h2>
          <p>
            Aparecen los clientes con el servicio de remuneraciones y 5 o más trabajadores en su
            ficha.
          </p>
        </div>
      ) : (
        <div className="tarjeta sin-relleno lista">
          {filas.map(({ c, e }) => (
            <div
              className={`fila fila-envio ${e?.estado === 'revisar' ? 'revisar' : ''}`}
              key={c.clienteId}
            >
              <input
                type="checkbox"
                aria-label={`Incluir ${c.nombre}`}
                checked={marcadas.has(c.clienteId)}
                disabled={corriendo}
                onChange={(ev) => cambiarMarca(c.clienteId, ev.target.checked)}
              />
              <div className="principal">
                <div className="nombre">{c.nombre}</div>
                <div className="ayuda">
                  {c.rut || 'Sin RUT'} · {c.nTrabajadores} trabajadores
                  {!e && c.marcadoAMano && ' · El paso ya está marcado como hecho.'}
                </div>
                {e?.motivo && <div className="motivo">{e.motivo}</div>}
                {e?.estado === 'revisar' && <div className="motivo fuerte">{AVISO_REVISAR}</div>}
                {e && e.trabajadores > 0 && e.trabajadores !== c.nTrabajadores && (
                  <div className="nota">
                    El archivo trae {e.trabajadores} trabajadores; la ficha dice {c.nTrabajadores}.
                  </div>
                )}
              </div>
              {e ? (
                <span className={`estado ${CLASE_ESTADO[e.estado]}`}>
                  {NOMBRE_ESTADO_ENVIO[e.estado]}
                </span>
              ) : (
                <span className="estado pendiente">Sin enviar</span>
              )}
              {e?.comprobante && (
                <button className="btn secundario chico" onClick={() => verComprobante(e.id)}>
                  Ver comprobante
                </button>
              )}
              {e?.estado === 'detenido' && (
                <button
                  className="btn chico"
                  disabled={corriendo}
                  onClick={() => pedir([c.clienteId])}
                >
                  Reintentar
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {confirmar && (
        <Modal titulo="Enviar a la Dirección del Trabajo" onCerrar={() => setConfirmar(null)}>
          <p>
            {`Se va a enviar el LRE de ${nombrePeriodo(periodo)} de ${confirmar.length} empresas a la Dirección del Trabajo. Cada envío es una declaración.`}
          </p>
          <div className="fila-botones">
            <button className="btn" onClick={() => iniciar(confirmar)}>
              Enviar
            </button>
            <button className="btn secundario" onClick={() => setConfirmar(null)}>
              Volver
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
