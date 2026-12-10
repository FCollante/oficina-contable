import { useEffect, useRef, useState } from 'react'
import { BotonesVentana, IconoHoy, textoError, useMensaje } from './comunes'

/** Pantalla que pide la clave al abrir el programa. */
export function PantallaBloqueo({ onAbierto }: { onAbierto: () => void }): React.JSX.Element {
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [probando, setProbando] = useState(false)
  const caja = useRef<HTMLInputElement>(null)
  useEffect(() => caja.current?.focus(), [])

  const entrar = async (): Promise<void> => {
    if (!clave || probando) return
    setProbando(true)
    try {
      if (await window.api.desbloquear(clave)) onAbierto()
      else {
        setError('Esa no es la clave. Prueba de nuevo.')
        setClave('')
        caja.current?.focus()
      }
    } catch (e) {
      setError(textoError(e))
    } finally {
      setProbando(false)
    }
  }

  return (
    <div className="bloqueo">
      <header>
        <BotonesVentana />
      </header>
      <form
        className="tarjeta"
        onSubmit={(e) => {
          e.preventDefault()
          entrar()
        }}
      >
        <span className="sello">
          <IconoHoy />
        </span>
        <h1>Oficina Contable</h1>
        <p className="ayuda">Escribe tu clave para entrar.</p>
        <input
          ref={caja}
          type="password"
          value={clave}
          aria-label="Clave del programa"
          onChange={(e) => {
            setClave(e.target.value)
            setError('')
          }}
        />
        {error && <div className="aviso error">{error}</div>}
        <button className="btn" type="submit" disabled={!clave || probando}>
          {probando ? 'Revisando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}

/** Tarjeta de Ajustes para poner, cambiar o quitar la clave del programa. */
export function SeccionBloqueo({ onCambio }: { onCambio: () => void }): React.JSX.Element {
  const [activo, setActivo] = useState(false)
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [, mostrar, Mensaje] = useMensaje()

  const cargar = (): void => {
    window.api.estadoBloqueo().then((e) => setActivo(e.activo))
  }
  useEffect(cargar, [])

  const limpiar = (): void => {
    setActual('')
    setNueva('')
    setRepetida('')
    cargar()
    onCambio()
  }

  const guardar = async (): Promise<void> => {
    if (nueva !== repetida) {
      mostrar({ tipo: 'error', texto: 'Las dos claves nuevas no son iguales.' })
      return
    }
    try {
      await window.api.definirBloqueo(actual, nueva)
      mostrar({ tipo: 'exito', texto: 'Clave guardada. Se pedirá cada vez que abras el programa.' })
      limpiar()
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const quitar = async (): Promise<void> => {
    try {
      await window.api.definirBloqueo(actual, null)
      mostrar({ tipo: 'exito', texto: 'Listo: el programa ya no pide clave al abrir.' })
      limpiar()
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  return (
    <div className="tarjeta">
      <h2 style={{ marginTop: 0 }}>Clave para abrir el programa</h2>
      <p className="ayuda">
        {activo
          ? 'El programa pide una clave al abrir. Aquí puedes cambiarla o quitarla.'
          : 'Si otras personas usan este computador, ponle una clave para que nadie más vea a tus clientes. Anótala en un lugar seguro: si se te olvida, tendrá que quitarla quien te instaló el programa.'}
      </p>
      <Mensaje />
      <div className="grilla-2">
        {activo && (
          <div className="campo">
            <label>Clave actual</label>
            <input type="password" value={actual} onChange={(e) => setActual(e.target.value)} />
          </div>
        )}
        <div className="campo">
          <label>{activo ? 'Clave nueva' : 'Clave'}</label>
          <input type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} />
        </div>
        <div className="campo">
          <label>Repite la clave</label>
          <input type="password" value={repetida} onChange={(e) => setRepetida(e.target.value)} />
        </div>
      </div>
      <div className="fila-botones">
        <button className="btn" disabled={!nueva || !repetida} onClick={guardar}>
          {activo ? 'Cambiar clave' : 'Poner clave'}
        </button>
        {activo && (
          <button className="btn secundario" disabled={!actual} onClick={quitar}>
            Quitar la clave
          </button>
        )}
      </div>
    </div>
  )
}
