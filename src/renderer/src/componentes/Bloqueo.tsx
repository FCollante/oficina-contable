import { useEffect, useRef, useState } from 'react'
import { BotonesVentana, IconoHoy, Modal, textoError, useMensaje } from './comunes'

const LARGO_MINIMO = 8

/** Muestra el código de recuperación y no deja seguir hasta confirmar que quedó anotado. */
export function CodigoRecuperacion({
  codigo,
  onListo
}: {
  codigo: string
  onListo: () => void
}): React.JSX.Element {
  const [anotado, setAnotado] = useState(false)
  const [copiado, setCopiado] = useState(false)
  return (
    <Modal titulo="Anota tu código de recuperación" onCerrar={() => undefined}>
      <p>
        Si algún día olvidas la clave, este código es la <b>única</b> forma de volver a entrar.
        Anótalo en papel y guárdalo en un lugar seguro, lejos del computador.
      </p>
      <div className="codigo-recuperacion">{codigo}</div>
      <p className="ayuda">
        No se guarda en ninguna parte y no se vuelve a mostrar. Sin la clave y sin este código,
        nadie puede abrir tus datos: ni tú, ni quien te instaló el programa.
      </p>
      <div className="fila-botones">
        <button
          className="btn secundario"
          onClick={() => navigator.clipboard.writeText(codigo).then(() => setCopiado(true))}
        >
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <label className="casilla">
        <input type="checkbox" checked={anotado} onChange={(e) => setAnotado(e.target.checked)} />
        <span>Ya lo anoté y lo guardé</span>
      </label>
      <div className="fila-botones">
        <button className="btn" disabled={!anotado} onClick={onListo}>
          Continuar
        </button>
      </div>
    </Modal>
  )
}

/** Dos campos para escribir una clave nueva. Avisa por qué no sirve antes de enviar. */
function ClaveNueva({
  nueva,
  repetida,
  onNueva,
  onRepetida
}: {
  nueva: string
  repetida: string
  onNueva: (v: string) => void
  onRepetida: (v: string) => void
}): React.JSX.Element {
  return (
    <>
      <div className="campo">
        <label>Clave nueva (al menos {LARGO_MINIMO} caracteres)</label>
        <input type="password" value={nueva} onChange={(e) => onNueva(e.target.value)} />
      </div>
      <div className="campo">
        <label>Repite la clave</label>
        <input type="password" value={repetida} onChange={(e) => onRepetida(e.target.value)} />
        {repetida !== '' && nueva !== repetida && (
          <small className="ayuda">Todavía no son iguales.</small>
        )}
      </div>
    </>
  )
}

/**
 * Pantalla que pide la clave. Sin ella los datos no se pueden leer: están cifrados en el disco.
 * También deja entrar con el código de recuperación y, en ese caso, obliga a poner clave nueva.
 */
export function PantallaBloqueo({ onAbierto }: { onAbierto: () => void }): React.JSX.Element {
  const [modo, setModo] = useState<'clave' | 'codigo' | 'nueva'>('clave')
  const [texto, setTexto] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [error, setError] = useState('')
  const [probando, setProbando] = useState(false)
  const [codigo, setCodigo] = useState<string | null>(null)
  const caja = useRef<HTMLInputElement>(null)
  useEffect(() => caja.current?.focus(), [modo])

  const entrar = async (): Promise<void> => {
    if (!texto || probando) return
    setProbando(true)
    try {
      const r = await window.api.desbloquear(texto)
      if (!r.ok) {
        setError(
          modo === 'codigo'
            ? 'Ese código no corresponde. Revisa letra por letra.'
            : 'Esa no es la clave. Prueba de nuevo.'
        )
        if (modo === 'clave') setTexto('')
        caja.current?.focus()
      } else if (r.conCodigo) {
        setError('')
        setModo('nueva')
      } else if (r.codigoNuevo) setCodigo(r.codigoNuevo)
      else onAbierto()
    } catch (e) {
      setError(textoError(e))
    } finally {
      setProbando(false)
    }
  }

  const guardarNueva = async (): Promise<void> => {
    if (probando) return
    setProbando(true)
    try {
      const nuevoCodigo = await window.api.definirBloqueo('', nueva)
      if (nuevoCodigo) setCodigo(nuevoCodigo)
      else onAbierto()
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
          if (modo === 'nueva') guardarNueva()
          else entrar()
        }}
      >
        <span className="sello">
          <IconoHoy />
        </span>
        <h1>Oficina Contable</h1>
        {modo === 'nueva' ? (
          <>
            <p className="ayuda">
              Entraste con el código de recuperación. Ahora elige una clave nueva; te voy a dar otro
              código, porque el anterior deja de servir.
            </p>
            <ClaveNueva
              nueva={nueva}
              repetida={repetida}
              onNueva={setNueva}
              onRepetida={setRepetida}
            />
            {error && <div className="aviso error">{error}</div>}
            <button
              className="btn"
              type="submit"
              disabled={nueva.length < LARGO_MINIMO || nueva !== repetida || probando}
            >
              {probando ? 'Guardando…' : 'Guardar clave nueva'}
            </button>
          </>
        ) : (
          <>
            <p className="ayuda">
              {modo === 'clave'
                ? 'Escribe tu clave para entrar.'
                : 'Escribe el código de recuperación que anotaste al poner la clave.'}
            </p>
            <input
              ref={caja}
              type={modo === 'clave' ? 'password' : 'text'}
              className={modo === 'clave' ? 'clave' : ''}
              value={texto}
              aria-label={modo === 'clave' ? 'Clave del programa' : 'Código de recuperación'}
              placeholder={modo === 'codigo' ? 'XXXXX-XXXXX-XXXXX-XXXXX-XXXXX' : undefined}
              onChange={(e) => {
                setTexto(e.target.value)
                setError('')
              }}
            />
            {error && <div className="aviso error">{error}</div>}
            <button className="btn" type="submit" disabled={!texto || probando}>
              {probando ? 'Revisando…' : 'Entrar'}
            </button>
            <button
              type="button"
              className="enlace olvido"
              onClick={() => {
                setModo(modo === 'clave' ? 'codigo' : 'clave')
                setTexto('')
                setError('')
              }}
            >
              {modo === 'clave' ? 'Olvidé mi clave' : 'Volver a escribir la clave'}
            </button>
          </>
        )}
      </form>
      {codigo && <CodigoRecuperacion codigo={codigo} onListo={onAbierto} />}
    </div>
  )
}

/** Tarjeta de Ajustes para poner, cambiar o quitar la clave que cifra los datos. */
export function SeccionBloqueo({ onCambio }: { onCambio: () => void }): React.JSX.Element {
  const [activo, setActivo] = useState(false)
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [codigo, setCodigo] = useState<string | null>(null)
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
    try {
      const nuevoCodigo = await window.api.definirBloqueo(actual, nueva)
      if (nuevoCodigo) setCodigo(nuevoCodigo)
      mostrar({
        tipo: 'exito',
        texto: activo
          ? 'Clave cambiada.'
          : 'Listo: tus datos y tus respaldos quedaron cifrados con la clave.'
      })
      limpiar()
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const quitar = async (): Promise<void> => {
    try {
      await window.api.definirBloqueo(actual, null)
      mostrar({
        tipo: 'exito',
        texto: 'Listo: el programa ya no pide clave y los datos quedaron sin cifrar.'
      })
      limpiar()
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  return (
    <div className="tarjeta" id="clave-del-programa">
      <h2 style={{ marginTop: 0 }}>Clave del programa</h2>
      <p className="ayuda">
        {activo
          ? 'Tus datos y tus respaldos están cifrados: sin la clave nadie puede leerlos, aunque se lleve el computador o copie los archivos.'
          : 'Con una clave, tus datos y tus respaldos quedan cifrados: si se pierde o roban el computador, nadie puede leer la información de tus clientes. Te recomendamos ponerla.'}
      </p>
      <Mensaje />
      <div className="grilla-2">
        {activo && (
          <div className="campo">
            <label>Clave actual</label>
            <input type="password" value={actual} onChange={(e) => setActual(e.target.value)} />
          </div>
        )}
        <ClaveNueva nueva={nueva} repetida={repetida} onNueva={setNueva} onRepetida={setRepetida} />
      </div>
      <div className="fila-botones">
        <button
          className="btn"
          disabled={nueva.length < LARGO_MINIMO || nueva !== repetida}
          onClick={guardar}
        >
          {activo ? 'Cambiar clave' : 'Poner clave y cifrar'}
        </button>
        {activo && (
          <button className="btn secundario" disabled={!actual} onClick={quitar}>
            Quitar la clave
          </button>
        )}
      </div>
      {codigo && <CodigoRecuperacion codigo={codigo} onListo={() => setCodigo(null)} />}
    </div>
  )
}
