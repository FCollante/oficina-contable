import { useEffect, useState } from 'react'
import type { ClaveOficina } from '../../../shared/api'
import { textoError, useMensaje } from './comunes'

type Fila = { nombre: ClaveOficina; usuario: string; puesta: boolean }

const TITULO: Record<ClaveOficina, string> = {
  KAME: 'KAME',
  CLAVE_UNICA: 'Clave Única (para la Dirección del Trabajo)'
}
const ETIQUETA_USUARIO: Record<ClaveOficina, string> = {
  KAME: 'Usuario',
  CLAVE_UNICA: 'RUN'
}

function FilaClave({ fila, onCambio }: { fila: Fila; onCambio: () => void }): React.JSX.Element {
  const [usuario, setUsuario] = useState(fila.usuario)
  const [valor, setValor] = useState('')
  const [, mostrar, Mensaje] = useMensaje()

  const guardar = async (
    nuevoValor: string,
    usuarioFinal: string,
    exito: string
  ): Promise<void> => {
    try {
      await window.api.guardarClaveOficina(fila.nombre, usuarioFinal, nuevoValor)
      setValor('')
      if (!nuevoValor) setUsuario('')
      mostrar({ tipo: 'exito', texto: exito })
      onCambio()
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  return (
    <div style={{ marginBottom: 22 }}>
      <h3 style={{ color: 'var(--azul)' }}>{TITULO[fila.nombre]}</h3>
      <p className="ayuda">
        {fila.puesta ? 'Hay una clave guardada.' : 'Todavía no hay clave guardada.'}
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          aria-label={ETIQUETA_USUARIO[fila.nombre]}
          placeholder={ETIQUETA_USUARIO[fila.nombre]}
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          style={{ maxWidth: 220 }}
        />
        <input
          type="password"
          aria-label="Clave"
          placeholder={fila.puesta ? 'Clave nueva' : 'Clave'}
          autoComplete="new-password"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          style={{ maxWidth: 220 }}
        />
        <button
          className="btn"
          disabled={!valor}
          onClick={() => guardar(valor, usuario, 'Clave guardada de forma segura.')}
        >
          Guardar
        </button>
        {fila.puesta && (
          <button className="btn peligro chico" onClick={() => guardar('', '', 'Clave quitada.')}>
            Quitar
          </button>
        )}
      </div>
      {fila.nombre === 'CLAVE_UNICA' && (
        <p className="ayuda">
          Es opcional. Si no la guardas, el programa abre la página de ingreso y espera a que entres
          tú.
        </p>
      )}
      <Mensaje />
    </div>
  )
}

export function ClavesOficina(): React.JSX.Element {
  const [filas, setFilas] = useState<Fila[]>([])
  const [, mostrar, Mensaje] = useMensaje()
  const cargar = (): void => {
    window.api
      .clavesOficina()
      .then(setFilas)
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- carga solo al abrir; `mostrar` cambia en cada render
  useEffect(cargar, [])

  return (
    <div className="tarjeta">
      <h2 style={{ marginTop: 0 }}>Claves de la oficina</h2>
      <p className="ayuda">
        Quedan guardadas con candado en este computador. El programa las usa para entrar solo; nunca
        se muestran en pantalla.
      </p>
      <Mensaje />
      {filas.map((f) => (
        <FilaClave key={f.nombre} fila={f} onCambio={cargar} />
      ))}
    </div>
  )
}
