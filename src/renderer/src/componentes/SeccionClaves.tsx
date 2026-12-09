import { useEffect, useState } from 'react'
import type { ClaveResumen } from '../../../shared/api'
import { Confirmar, Modal, textoError, useMensaje } from './comunes'

interface Edicion {
  id?: number
  nombre: string
  usuario: string
  valor: string
}

export function SeccionClaves({
  clienteId,
  rutCliente
}: {
  clienteId: number
  rutCliente: string
}): React.JSX.Element {
  const [claves, setClaves] = useState<ClaveResumen[]>([])
  const [visibles, setVisibles] = useState<Record<number, string>>({})
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [aBorrar, setABorrar] = useState<ClaveResumen | null>(null)
  const [mostrarValor, setMostrarValor] = useState(false)
  const [, mostrar, Mensaje] = useMensaje()

  const cargar = (): void => {
    window.api.listarClaves(clienteId).then(setClaves)
  }
  useEffect(cargar, [clienteId])

  const ver = async (c: ClaveResumen): Promise<void> => {
    try {
      const valor = await window.api.verClave(c.id)
      setVisibles((v) => ({ ...v, [c.id]: valor }))
      setTimeout(
        () =>
          setVisibles((v) =>
            Object.fromEntries(Object.entries(v).filter(([k]) => Number(k) !== c.id))
          ),
        10000
      )
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const copiar = async (c: ClaveResumen): Promise<void> => {
    try {
      const valor = await window.api.verClave(c.id)
      await navigator.clipboard.writeText(valor)
      mostrar({
        tipo: 'exito',
        texto: `Clave de ${c.nombre} copiada. Pégala con Ctrl+V; por seguridad se borra del portapapeles en 1 minuto.`
      })
      // Se borra del portapapeles después de un minuto (solo si sigue ahí lo mismo).
      setTimeout(() => {
        navigator.clipboard
          .readText()
          .then((t) => (t === valor ? navigator.clipboard.writeText('') : undefined))
          .catch(() => undefined)
      }, 60_000)
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const guardar = async (): Promise<void> => {
    if (!edicion) return
    if (!edicion.valor)
      return mostrar({ tipo: 'error', texto: 'Escribe la clave antes de guardar.' })
    try {
      await window.api.guardarClave(
        clienteId,
        edicion.nombre,
        edicion.usuario,
        edicion.valor,
        edicion.id
      )
      setEdicion(null)
      cargar()
      mostrar({ tipo: 'exito', texto: 'Clave guardada de forma segura.' })
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const borrar = async (): Promise<void> => {
    if (!aBorrar) return
    await window.api.borrarClave(aBorrar.id)
    setABorrar(null)
    cargar()
  }

  return (
    <div className="tarjeta" style={{ marginTop: 20 }}>
      <h2 style={{ marginTop: 0 }}>Claves del cliente</h2>
      <p className="ayuda">
        Las claves quedan guardadas con candado en este computador. Solo se pueden ver entrando a
        Windows con tu usuario.
      </p>
      <Mensaje />
      {claves.length === 0 && <p className="ayuda">Todavía no hay claves guardadas.</p>}
      {claves.length > 0 && (
        <table className="tabla" style={{ marginBottom: 16 }}>
          <thead>
            <tr>
              <th>Para qué es</th>
              <th>Usuario o RUT</th>
              <th>Clave</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {claves.map((c) => (
              <tr key={c.id}>
                <td>{c.nombre}</td>
                <td>{c.usuario}</td>
                <td style={{ fontFamily: 'Consolas, monospace' }}>
                  {visibles[c.id] ?? '••••••••'}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn secundario chico" onClick={() => ver(c)}>
                    Ver
                  </button>{' '}
                  <button className="btn secundario chico" onClick={() => copiar(c)}>
                    Copiar
                  </button>{' '}
                  <button
                    className="btn secundario chico"
                    onClick={() =>
                      setEdicion({ id: c.id, nombre: c.nombre, usuario: c.usuario, valor: '' })
                    }
                  >
                    Cambiar
                  </button>{' '}
                  <button className="btn peligro chico" onClick={() => setABorrar(c)}>
                    Borrar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button
        className="btn secundario"
        onClick={() =>
          setEdicion({ nombre: claves.length === 0 ? 'SII' : '', usuario: rutCliente, valor: '' })
        }
      >
        + Agregar clave
      </button>

      {edicion && (
        <Modal
          titulo={edicion.id ? 'Cambiar clave' : 'Agregar clave'}
          onCerrar={() => setEdicion(null)}
        >
          <div className="campo">
            <label>Para qué es (SII, Previred, banco…)</label>
            <input
              type="text"
              value={edicion.nombre}
              onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })}
              autoFocus
            />
          </div>
          <div className="campo">
            <label>Usuario o RUT</label>
            <input
              type="text"
              value={edicion.usuario}
              onChange={(e) => setEdicion({ ...edicion, usuario: e.target.value })}
            />
          </div>
          <div className="campo">
            <label>{edicion.id ? 'Clave nueva' : 'Clave'}</label>
            <input
              type={mostrarValor ? 'text' : 'password'}
              value={edicion.valor}
              onChange={(e) => setEdicion({ ...edicion, valor: e.target.value })}
            />
            <label className="casilla" style={{ fontSize: 16 }}>
              <input
                type="checkbox"
                checked={mostrarValor}
                onChange={(e) => setMostrarValor(e.target.checked)}
              />
              <span>Mostrar lo que escribo</span>
            </label>
          </div>
          <div className="fila-botones">
            <button className="btn" onClick={guardar}>
              Guardar clave
            </button>
            <button className="btn secundario" onClick={() => setEdicion(null)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}

      {aBorrar && (
        <Confirmar
          titulo="Borrar clave"
          mensaje={`¿Borrar la clave de ${aBorrar.nombre}? Esto no se puede deshacer.`}
          textoSi="Sí, borrar"
          peligro
          onSi={borrar}
          onNo={() => setABorrar(null)}
        />
      )}
    </div>
  )
}
