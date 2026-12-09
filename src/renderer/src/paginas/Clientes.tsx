import { useEffect, useState } from 'react'
import { useNavegar } from '../navegacion'
import { NOMBRE_SERVICIO, NOMBRE_TIPO, type Cliente } from '../../../shared/tipos'
import { limpiarRut } from '../../../shared/rut'
import { textoError, useMensaje } from '../componentes/comunes'

function coincide(c: Cliente, texto: string): boolean {
  const t = texto.trim().toLowerCase()
  if (!t) return true
  const rutBuscado = limpiarRut(t)
  return (
    c.nombre.toLowerCase().includes(t) ||
    (rutBuscado.length >= 3 && limpiarRut(c.rut).includes(rutBuscado))
  )
}

export function Clientes(): React.JSX.Element {
  const navegar = useNavegar()
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [verArchivados, setVerArchivados] = useState(false)
  const [, mostrar, Mensaje] = useMensaje()

  const cargar = (): void => {
    window.api
      .listarClientes(true)
      .then(setClientes)
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }
  useEffect(cargar, [])

  const visibles = clientes.filter((c) => c.archivado === verArchivados && coincide(c, busqueda))
  const activos = clientes.filter((c) => !c.archivado).length

  return (
    <div>
      <h1>Clientes</h1>
      <p className="ayuda">
        {activos} {activos === 1 ? 'cliente activo' : 'clientes activos'}. Haz clic en un cliente
        para ver o cambiar sus datos.
      </p>
      <div className="fila-botones">
        <button className="btn" onClick={() => navegar({ pagina: 'ficha', id: null })}>
          + Agregar cliente
        </button>
        <button className="btn secundario" onClick={() => navegar({ pagina: 'importar' })}>
          Importar desde Excel
        </button>
      </div>
      <Mensaje />

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', margin: '18px 0' }}>
        <input
          type="search"
          placeholder="Buscar por nombre o RUT…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          style={{ flex: 1, maxWidth: 520 }}
          autoFocus
        />
        <div className="filtros" style={{ margin: 0 }}>
          <button
            className={!verArchivados ? 'activo' : ''}
            onClick={() => setVerArchivados(false)}
          >
            Activos
          </button>
          <button className={verArchivados ? 'activo' : ''} onClick={() => setVerArchivados(true)}>
            Archivados
          </button>
        </div>
      </div>

      {visibles.length === 0 && (
        <div className="aviso">
          {busqueda
            ? 'No encontré clientes con esa búsqueda.'
            : verArchivados
              ? 'No hay clientes archivados.'
              : 'Todavía no hay clientes. Agrega el primero o impórtalos desde un Excel.'}
        </div>
      )}

      {visibles.map((c) => (
        <div
          key={c.id}
          className="tarjeta clic"
          onClick={() => navegar({ pagina: 'ficha', id: c.id })}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <div style={{ fontSize: 21, fontWeight: 700 }}>{c.nombre}</div>
              <div className="ayuda">
                {c.rut || 'Sin RUT'} · {NOMBRE_TIPO[c.tipo]}
                {c.regimen ? ` · ${c.regimen}` : ''}
              </div>
            </div>
            <div className="ayuda" style={{ textAlign: 'right' }}>
              {c.servicios.map((s) => NOMBRE_SERVICIO[s]).join(', ') || 'Sin servicios'}
              {c.tieneTrabajadores ? <div>{c.nTrabajadores} trabajadores</div> : null}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
