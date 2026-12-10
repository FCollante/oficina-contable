import { useState, type ReactNode } from 'react'
import { NOMBRE_ESTADO, type Estado } from '../../../shared/tipos'

export function EtiquetaEstado({ estado }: { estado: Estado }): React.JSX.Element {
  return <span className={`estado ${estado}`}>{NOMBRE_ESTADO[estado]}</span>
}

export function Modal({
  titulo,
  children,
  onCerrar
}: {
  titulo: string
  children: ReactNode
  onCerrar: () => void
}): React.JSX.Element {
  return (
    <div className="fondo-modal" onClick={onCerrar}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  )
}

export function Confirmar({
  titulo,
  mensaje,
  textoSi,
  peligro,
  onSi,
  onNo
}: {
  titulo: string
  mensaje: string
  textoSi: string
  peligro?: boolean
  onSi: () => void
  onNo: () => void
}): React.JSX.Element {
  return (
    <Modal titulo={titulo} onCerrar={onNo}>
      <p>{mensaje}</p>
      <div className="fila-botones">
        <button className={peligro ? 'btn peligro' : 'btn'} onClick={onSi}>
          {textoSi}
        </button>
        <button className="btn secundario" onClick={onNo}>
          Cancelar
        </button>
      </div>
    </Modal>
  )
}

export type Mensaje = { tipo: 'exito' | 'error'; texto: string } | null

/** Muestra un aviso verde o rojo; los verdes se borran solos a los 4 segundos. */
export function useMensaje(): [Mensaje, (m: Mensaje) => void, () => React.JSX.Element | null] {
  const [mensaje, setMensaje] = useState<Mensaje>(null)
  const mostrar = (m: Mensaje): void => {
    setMensaje(m)
    if (m?.tipo === 'exito')
      setTimeout(() => setMensaje((actual) => (actual === m ? null : actual)), 4000)
  }
  const Vista = (): React.JSX.Element | null =>
    mensaje ? <div className={`aviso ${mensaje.tipo}`}>{mensaje.texto}</div> : null
  return [mensaje, mostrar, Vista]
}

export function textoError(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export function pesos(n: number): string {
  return '$' + Math.round(n).toLocaleString('es-CL')
}

const trazo = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
} as const

export function IconoBuscar(): React.JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  )
}

export function IconoHoy(): React.JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4M8.5 15.5l2.5 2.5 4.5-5" />
    </svg>
  )
}

export function IconoClientes(): React.JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.500s5.9 1.9 6.5 5.500M16 4.800a3.5 3.5 0 010 6.400M18.5 14.800c1.7.8 2.7 2.5 3 5.2" />
    </svg>
  )
}

export function IconoAjustes(): React.JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10M4 12h4M12 12h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
      <circle cx="10" cy="12" r="2" />
    </svg>
  )
}

export function IconoCalendario(): React.JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17.500h.01M12 17.500h.01" />
    </svg>
  )
}

export function IconoCobranza(): React.JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <rect x="2.5" y="6" width="19" height="13" rx="3" />
      <circle cx="12" cy="12.5" r="2.5" />
      <path d="M6 10v5M18 10v5" />
    </svg>
  )
}

export function IconoHerramientas(): React.JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="3" />
      <path d="M8.5 7.500h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" />
    </svg>
  )
}

export function BotonesVentana(): React.JSX.Element {
  return (
    <div className="botones-ventana">
      <button
        title="Minimizar"
        aria-label="Minimizar"
        onClick={() => window.api.ventanaMinimizar()}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" {...trazo} strokeWidth={1.4}>
          <path d="M2 7h10" />
        </svg>
      </button>
      <button
        title="Agrandar o achicar"
        aria-label="Agrandar o achicar la ventana"
        onClick={() => window.api.ventanaAgrandar()}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" {...trazo} strokeWidth={1.4}>
          <rect x="2.5" y="2.5" width="9" height="9" rx="1.5" />
        </svg>
      </button>
      <button
        className="cerrar"
        title="Cerrar"
        aria-label="Cerrar el programa"
        onClick={() => window.api.ventanaCerrar()}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" {...trazo} strokeWidth={1.4}>
          <path d="M2.5 2.500l9 9M11.5 2.500l-9 9" />
        </svg>
      </button>
    </div>
  )
}

export function IconoCandado(): React.JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" {...trazo} aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}
