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
      <path d="M2.5 20c.6-3.6 3.200-5.500 6.500-5.500s5.900 1.900 6.500 5.500M16 4.800a3.500 3.500 0 010 6.400M18.500 14.800c1.700.8 2.700 2.500 3 5.200" />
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
