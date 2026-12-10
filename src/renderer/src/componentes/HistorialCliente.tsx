import { useEffect, useState } from 'react'
import type { MesHistorial } from '../../../shared/api'
import { nombrePeriodo } from '../../../shared/fechas'
import { pesos, textoError, useMensaje } from './comunes'

function titulo(periodo: string): string {
  return periodo.length === 4 ? `Operación Renta ${Number(periodo) + 1}` : nombrePeriodo(periodo)
}

/** Carpeta de documentos y lo que se ha hecho mes a mes con el cliente. */
export function HistorialCliente({
  clienteId,
  version
}: {
  clienteId: number
  /** Cambia cuando se marca una tarea, para volver a cargar. */
  version: number
}): React.JSX.Element {
  const [meses, setMeses] = useState<MesHistorial[]>([])
  const [todos, setTodos] = useState(false)
  const [, mostrar, Mensaje] = useMensaje()

  useEffect(() => {
    window.api
      .historialCliente(clienteId)
      .then(setMeses)
      .catch(() => setMeses([]))
  }, [clienteId, version])

  const visibles = todos ? meses : meses.slice(0, 6)

  return (
    <div className="tarjeta">
      <h2 style={{ marginTop: 0 }}>Documentos e historial</h2>
      <p className="ayuda">
        Cada cliente tiene su carpeta en Documentos para guardar escrituras, contratos, balances y
        lo que te mande.
      </p>
      <Mensaje />
      <div className="fila-botones">
        <button
          className="btn secundario"
          onClick={() =>
            window.api
              .abrirCarpetaCliente(clienteId)
              .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
          }
        >
          Abrir carpeta de documentos
        </button>
      </div>

      {meses.length > 0 && (
        <>
          <h3>Mes a mes</h3>
          <div className="historial">
            {visibles.map((m) => (
              <div key={m.periodo} className="mes">
                <b>{titulo(m.periodo)}</b>
                <span>
                  {m.total === 0
                    ? 'Sin tareas'
                    : m.hechos === m.total
                      ? 'Todo listo'
                      : `${m.hechos} de ${m.total} pasos`}
                </span>
                <span>
                  {m.cobro
                    ? `${pesos(m.cobro.monto)}, ${
                        m.cobro.pagadoEn
                          ? `pagado el ${m.cobro.pagadoEn.split('-').reverse().join('-')}`
                          : 'sin pagar'
                      }`
                    : ''}
                </span>
              </div>
            ))}
          </div>
          {meses.length > 6 && (
            <button className="enlace" onClick={() => setTodos(!todos)}>
              {todos ? 'Ver menos' : `Ver los ${meses.length} períodos`}
            </button>
          )}
        </>
      )}
    </div>
  )
}
