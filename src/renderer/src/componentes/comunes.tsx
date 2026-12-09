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
