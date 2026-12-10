import { useEffect, useState } from 'react'
import { useNavegar } from '../navegacion'
import { NOMBRE_SERVICIO, NOMBRE_TIPO, type Cliente } from '../../../shared/tipos'
import { limpiarRut } from '../../../shared/rut'
import { IconoBuscar, pesos, textoError, useMensaje } from '../componentes/comunes'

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
  // eslint-disable-next-line react-hooks/exhaustive-deps -- se carga al entrar; la función se crea de nuevo en cada render
  useEffect(cargar, [])

  const visibles = clientes.filter((c) => c.archivado === verArchivados && coincide(c, busqueda))
  const activos = clientes.filter((c) => !c.archivado).length
  const honorarios = clientes
    .filter((c) => !c.archivado)
    .reduce((suma, c) => suma + (c.honorario || 0), 0)

  return (
    <div className="pagina">
      <div className="encabezado">
        <div>
          <h1>Clientes</h1>
          <p className="ayuda">
            {activos} {activos === 1 ? 'cliente activo' : 'clientes activos'}
            {honorarios > 0 ? `, ${pesos(honorarios)} en honorarios al mes` : ''}. Haz clic en un
            cliente para ver o cambiar sus datos.
          </p>
        </div>
        <div className="fila-botones">
          <button className="btn secundario" onClick={() => navegar({ pagina: 'importar' })}>
            Importar desde Excel
          </button>
          <button className="btn" onClick={() => navegar({ pagina: 'ficha', id: null })}>
            + Agregar cliente
          </button>
        </div>
      </div>
      <Mensaje />

      <div className="barra-herramientas">
        <div className="buscador">
          <IconoBuscar />
          <input
            type="search"
            placeholder="Buscar por nombre o RUT…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            autoFocus
          />
        </div>
        <div className="filtros">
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

      <div className={`tarjeta sin-relleno lista ${visibles.length > 20 ? 'densa' : ''}`}>
        {visibles.length === 0 ? (
          <div className="vacio">
            {busqueda
              ? 'No encontré clientes con esa búsqueda.'
              : verArchivados
                ? 'No hay clientes archivados.'
                : 'Todavía no hay clientes. Agrega el primero o impórtalos desde un Excel.'}
          </div>
        ) : (
          <div className="cabecera">
            <div className="principal">Cliente</div>
            <div className="col opcional" style={{ width: 300 }}>
              Servicios
            </div>
            <div className="col opcional" style={{ width: 130 }}>
              Trabajadores
            </div>
            <div className="col" style={{ width: 130, textAlign: 'right' }}>
              Honorario
            </div>
          </div>
        )}
        {visibles.map((c) => (
          <div
            key={c.id}
            className="fila clic"
            onClick={() => navegar({ pagina: 'ficha', id: c.id })}
          >
            <div className="principal">
              <div className="nombre">{c.nombre}</div>
              <div className="ayuda">
                {[c.rut || 'Sin RUT', NOMBRE_TIPO[c.tipo], c.regimen].filter(Boolean).join(', ')}
              </div>
            </div>
            <div className="col opcional" style={{ width: 300 }}>
              {c.servicios.map((s) => NOMBRE_SERVICIO[s]).join(', ') || 'Sin servicios'}
            </div>
            <div className="col opcional" style={{ width: 130 }}>
              {c.tieneTrabajadores ? c.nTrabajadores : 'No tiene'}
            </div>
            <div className="col" style={{ width: 130, textAlign: 'right' }}>
              {c.honorario ? pesos(c.honorario) : ''}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
