import { useEffect, useState } from 'react'
import { guardia, useNavegar } from '../navegacion'
import { EscribirCliente } from '../componentes/EscribirCliente'
import {
  NOMBRE_SERVICIO,
  NOMBRE_TIPO,
  clienteVacio,
  type ClienteNuevo,
  type Servicio,
  type Tarea,
  type TipoCliente
} from '../../../shared/tipos'
import { formatearRut, validarRut } from '../../../shared/rut'
import { Confirmar, textoError, useMensaje } from '../componentes/comunes'
import { ListaTareas } from '../componentes/ListaTareas'
import { SeccionClaves } from '../componentes/SeccionClaves'
import { HistorialCliente } from '../componentes/HistorialCliente'

const REGIMENES = [
  'Pro Pyme General (14 D N°3)',
  'Pro Pyme Transparente (14 D N°8)',
  'Régimen General (14 A)',
  'Renta presunta',
  'Otro'
]

export function FichaCliente({ id }: { id: number | null }): React.JSX.Element {
  const navegar = useNavegar()
  const [cliente, setCliente] = useState<ClienteNuevo>(clienteVacio())
  const [cambios, setCambios] = useState(false)
  const [versionHistorial, setVersionHistorial] = useState(0)
  const [errorRut, setErrorRut] = useState('')
  const [tareas, setTareas] = useState<Tarea[]>([])
  const [confirmarArchivo, setConfirmarArchivo] = useState(false)
  const [, mostrar, Mensaje] = useMensaje()

  const cargarTareas = (clienteId: number): void => {
    window.api.tareasCliente(clienteId).then((r) => setTareas(r.tareas))
  }

  useEffect(() => {
    guardia.cambiosSinGuardar = cambios
  }, [cambios])
  useEffect(
    () => () => {
      guardia.cambiosSinGuardar = false
    },
    []
  )

  useEffect(() => {
    if (id === null) return
    window.api.obtenerCliente(id).then((c) => c && setCliente(c))
    cargarTareas(id)
  }, [id])

  const cambiar = <K extends keyof ClienteNuevo>(campo: K, valor: ClienteNuevo[K]): void => {
    setCliente((c) => ({ ...c, [campo]: valor }))
    setCambios(true)
  }

  const alternarServicio = (s: Servicio, marcado: boolean): void => {
    cambiar(
      'servicios',
      marcado ? [...cliente.servicios, s] : cliente.servicios.filter((x) => x !== s)
    )
  }

  const revisarRut = (): void => {
    if (!cliente.rut.trim()) return setErrorRut('')
    if (!validarRut(cliente.rut))
      return setErrorRut('Este RUT no es válido. Revisa los números y el dígito verificador.')
    setErrorRut('')
    setCliente((c) => ({ ...c, rut: formatearRut(c.rut) }))
  }

  const guardar = async (): Promise<void> => {
    try {
      const nuevoId = await window.api.guardarCliente(cliente)
      guardia.cambiosSinGuardar = false
      setCambios(false)
      mostrar({ tipo: 'exito', texto: 'Cliente guardado.' })
      if (id === null) navegar({ pagina: 'ficha', id: nuevoId })
      else cargarTareas(nuevoId)
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const archivar = async (): Promise<void> => {
    setConfirmarArchivo(false)
    if (id === null) return
    await window.api.archivarCliente(id, !cliente.archivado)
    setCliente((c) => ({ ...c, archivado: !c.archivado }))
    mostrar({
      tipo: 'exito',
      texto: cliente.archivado ? 'El cliente volvió a estar activo.' : 'Cliente archivado.'
    })
  }

  const marcar = async (t: Tarea, hecho: boolean): Promise<void> => {
    try {
      await window.api.marcarTarea(t.id, hecho)
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
    if (id !== null) cargarTareas(id)
    setVersionHistorial((v) => v + 1)
  }

  const botonGuardar = (
    <button className="btn" onClick={guardar} disabled={!cambios && id !== null}>
      {id === null ? 'Guardar cliente' : cambios ? 'Guardar cambios' : 'Guardado'}
    </button>
  )

  return (
    <div className="pagina">
      <button className="btn secundario chico" onClick={() => navegar({ pagina: 'clientes' })}>
        ← Volver a clientes
      </button>
      <div className="encabezado" style={{ marginTop: 18, alignItems: 'center' }}>
        <h1>
          {id === null ? 'Nuevo cliente' : cliente.nombre || 'Cliente'}
          {cliente.archivado && (
            <span className="estado pendiente" style={{ marginLeft: 14 }}>
              Archivado
            </span>
          )}
        </h1>
        {botonGuardar}
      </div>
      <Mensaje />

      <div className={id === null ? 'pagina media' : 'dos-columnas parejas'} style={{ margin: 0 }}>
        <div>
          <div className="tarjeta">
            <h2 style={{ marginTop: 0 }}>Datos del cliente</h2>
            <div className="grilla-2">
              <div className="campo">
                <label>Nombre o razón social *</label>
                <input
                  type="text"
                  value={cliente.nombre}
                  onChange={(e) => cambiar('nombre', e.target.value)}
                />
              </div>
              <div className="campo">
                <label>RUT</label>
                <input
                  type="text"
                  value={cliente.rut}
                  placeholder="12.345.678-9"
                  onChange={(e) => cambiar('rut', e.target.value)}
                  onBlur={revisarRut}
                />
                {errorRut && <span className="error">{errorRut}</span>}
              </div>
              <div className="campo">
                <label>Tipo de cliente</label>
                <select
                  value={cliente.tipo}
                  onChange={(e) => cambiar('tipo', e.target.value as TipoCliente)}
                >
                  {Object.entries(NOMBRE_TIPO).map(([valor, texto]) => (
                    <option key={valor} value={valor}>
                      {texto}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Régimen tributario</label>
                <select
                  value={cliente.regimen}
                  onChange={(e) => cambiar('regimen', e.target.value)}
                >
                  <option value="">Sin indicar</option>
                  {REGIMENES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                  {cliente.regimen && !REGIMENES.includes(cliente.regimen) && (
                    <option>{cliente.regimen}</option>
                  )}
                </select>
              </div>
              <div className="campo">
                <label>Rubro</label>
                <input
                  type="text"
                  value={cliente.rubro}
                  onChange={(e) => cambiar('rubro', e.target.value)}
                />
              </div>
              <div className="campo">
                <label>Honorario mensual ($)</label>
                <input
                  type="number"
                  min={0}
                  value={cliente.honorario || ''}
                  onChange={(e) => cambiar('honorario', Number(e.target.value))}
                />
              </div>
            </div>

            <label className="casilla">
              <input
                type="checkbox"
                checked={cliente.facturadorElectronico}
                onChange={(e) => cambiar('facturadorElectronico', e.target.checked)}
              />
              <span>Es facturador electrónico (declara el F29 hasta el día 20)</span>
            </label>
            <label className="casilla">
              <input
                type="checkbox"
                checked={cliente.tieneTrabajadores}
                onChange={(e) => cambiar('tieneTrabajadores', e.target.checked)}
              />
              <span>Tiene trabajadores contratados</span>
            </label>
            {cliente.tieneTrabajadores && (
              <div className="campo" style={{ maxWidth: 300, marginLeft: 38 }}>
                <label>¿Cuántos trabajadores?</label>
                <input
                  type="number"
                  min={0}
                  value={cliente.nTrabajadores || ''}
                  onChange={(e) => cambiar('nTrabajadores', Number(e.target.value))}
                />
              </div>
            )}

            <h2>Servicios que le hace la oficina</h2>
            <p className="ayuda">De esto depende qué tareas le aparecen cada mes.</p>
            {(Object.keys(NOMBRE_SERVICIO) as Servicio[]).map((s) => (
              <label key={s} className="casilla">
                <input
                  type="checkbox"
                  checked={cliente.servicios.includes(s)}
                  onChange={(e) => alternarServicio(s, e.target.checked)}
                />
                <span>{NOMBRE_SERVICIO[s]}</span>
              </label>
            ))}

            <h2>Contacto</h2>
            <div className="grilla-2">
              <div className="campo">
                <label>Persona de contacto</label>
                <input
                  type="text"
                  value={cliente.contactoNombre}
                  onChange={(e) => cambiar('contactoNombre', e.target.value)}
                />
              </div>
              <div className="campo">
                <label>WhatsApp</label>
                <input
                  type="text"
                  placeholder="+56 9 1234 5678"
                  value={cliente.whatsapp}
                  onChange={(e) => cambiar('whatsapp', e.target.value)}
                />
              </div>
              <div className="campo">
                <label>Correo</label>
                <input
                  type="text"
                  value={cliente.correo}
                  onChange={(e) => cambiar('correo', e.target.value)}
                />
              </div>
              <div className="campo">
                <label>Responsable en la oficina</label>
                <input
                  type="text"
                  value={cliente.responsable}
                  onChange={(e) => cambiar('responsable', e.target.value)}
                />
              </div>
            </div>
            <div className="campo">
              <label>Notas</label>
              <textarea
                rows={4}
                value={cliente.notas}
                onChange={(e) => cambiar('notas', e.target.value)}
              />
            </div>
            {botonGuardar}
          </div>
        </div>
        {id !== null && (
          <div>
            {id !== null && (
              <div className="tarjeta">
                <h2>Tareas pendientes y del mes</h2>
                <ListaTareas tareas={tareas} onMarcar={marcar} />
              </div>
            )}

            {id !== null && <EscribirCliente cliente={cliente} />}
            {id !== null && <SeccionClaves clienteId={id} rutCliente={cliente.rut} />}
            {id !== null && <HistorialCliente clienteId={id} version={versionHistorial} />}

            {id !== null && (
              <div className="tarjeta">
                <h2 style={{ marginTop: 0 }}>
                  {cliente.archivado ? 'Cliente archivado' : '¿Ya no es cliente?'}
                </h2>
                <p className="ayuda">
                  {cliente.archivado
                    ? 'Puedes volver a activarlo cuando quieras.'
                    : 'Archivarlo lo saca de la lista y del panel Hoy, pero no borra nada. Se puede volver a activar.'}
                </p>
                <button className="btn secundario" onClick={() => setConfirmarArchivo(true)}>
                  {cliente.archivado ? 'Volver a activar' : 'Archivar cliente'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {confirmarArchivo && (
        <Confirmar
          titulo={cliente.archivado ? 'Volver a activar' : 'Archivar cliente'}
          mensaje={
            cliente.archivado
              ? `¿Volver a activar a ${cliente.nombre}?`
              : `¿Archivar a ${cliente.nombre}? No se borra nada y se puede volver a activar.`
          }
          textoSi={cliente.archivado ? 'Sí, activar' : 'Sí, archivar'}
          onSi={archivar}
          onNo={() => setConfirmarArchivo(false)}
        />
      )}
    </div>
  )
}
