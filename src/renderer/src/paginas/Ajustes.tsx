import { SeccionBloqueo } from '../componentes/Bloqueo'
import { ClavesOficina } from '../componentes/ClavesOficina'
import { useEffect, useState } from 'react'
import type { Feriado } from '../../../shared/feriados'
import {
  NOMBRE_SERVICIO,
  type PasoPlantilla,
  type Regla,
  type Servicio
} from '../../../shared/tipos'
import { Confirmar, textoError, useMensaje } from '../componentes/comunes'

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
]

type Respaldo = { nombre: string; ruta: string; fecha: string; antesDeRestaurar: boolean }

export function Ajustes({ onBloqueo }: { onBloqueo: () => void }): React.JSX.Element {
  const [nombre, setNombre] = useState('')
  const [carpeta, setCarpeta] = useState('')
  const [respaldos, setRespaldos] = useState<Respaldo[]>([])
  const [reglas, setReglas] = useState<Regla[]>([])
  const [plantillas, setPlantillas] = useState<PasoPlantilla[]>([])
  const [feriados, setFeriados] = useState<Feriado[]>([])
  const [nuevoFeriado, setNuevoFeriado] = useState<Feriado>({ fecha: '', nombre: '' })
  const [aRestaurar, setARestaurar] = useState<Respaldo | null>(null)
  const [aBorrarPaso, setABorrarPaso] = useState<PasoPlantilla | null>(null)
  // Cambia cada vez que se recargan los datos: los campos vuelven a mostrar lo guardado.
  const [version, setVersion] = useState(0)
  const [, mostrar, Mensaje] = useMensaje()
  // Las claves de la oficina solo sirven para los envíos: sin envíos, la sección no aparece.
  const [conEnvios, setConEnvios] = useState(false)
  useEffect(() => {
    window.api
      .enviosDisponibles()
      .then(setConEnvios)
      .catch(() => setConEnvios(false))
  }, [])

  const cargar = async (): Promise<void> => {
    const a = await window.api.ajustes()
    setNombre(a.nombreUsuaria)
    setCarpeta(a.carpetaRespaldo)
    setRespaldos(await window.api.listarRespaldos())
    setReglas(await window.api.reglas())
    setPlantillas(await window.api.plantillas())
    setFeriados(await window.api.feriados())
    setVersion((v) => v + 1)
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial: los datos llegan después, no en el mismo render
    cargar()
  }, [])

  const accion = async (fn: () => Promise<unknown>, exito?: string): Promise<void> => {
    try {
      await fn()
      if (exito) mostrar({ tipo: 'exito', texto: exito })
      await cargar()
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const moverPaso = (p: PasoPlantilla, delta: -1 | 1): void => {
    const delServicio = plantillas.filter((x) => x.servicio === p.servicio)
    const i = delServicio.findIndex((x) => x.id === p.id)
    const otro = delServicio[i + delta]
    if (!otro) return
    accion(async () => {
      await window.api.guardarPlantilla({ ...p, orden: otro.orden })
      await window.api.guardarPlantilla({ ...otro, orden: p.orden })
    })
  }

  const agregarPaso = (servicio: Servicio): void => {
    const delServicio = plantillas.filter((x) => x.servicio === servicio)
    const orden = Math.max(0, ...delServicio.map((x) => x.orden)) + 1
    accion(() =>
      window.api.guardarPlantilla({ servicio, orden, nombre: 'Paso nuevo', obligacion: null })
    )
  }

  const d = new Date()
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const feriadosProximos = feriados.filter((f) => f.fecha >= hoy)

  return (
    <div className="pagina mosaico">
      <div className="ancho-completo">
        <h1>Ajustes</h1>
        <Mensaje />
      </div>

      <div className="tarjeta">
        <h2 style={{ marginTop: 0 }}>Tu nombre</h2>
        <p className="ayuda">Queda anotado en cada tarea que marques, para saber quién la hizo.</p>
        <div style={{ display: 'flex', gap: 12 }}>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            style={{ maxWidth: 360 }}
          />
          <button
            className="btn"
            onClick={() =>
              accion(() => window.api.guardarNombreUsuaria(nombre), 'Nombre guardado.')
            }
          >
            Guardar
          </button>
        </div>
      </div>

      <SeccionBloqueo onCambio={onBloqueo} />

      {conEnvios && <ClavesOficina />}

      <div className="tarjeta">
        <h2 style={{ marginTop: 0 }}>Respaldos</h2>
        <p>
          El programa guarda una copia de todos tus datos una vez al día, y otra al cerrarlo si
          hiciste cambios. Se guardan las últimas 60 copias en:
        </p>
        <p>
          <b>{carpeta}</b>
        </p>
        <p className="ayuda">
          Te recomendamos elegir una carpeta de OneDrive o Google Drive, así las copias quedan
          también fuera del computador.
        </p>
        <div className="fila-botones">
          <button
            className="btn"
            onClick={() => accion(() => window.api.respaldarAhora(), 'Respaldo guardado.')}
          >
            Respaldar ahora
          </button>
          <button
            className="btn secundario"
            onClick={() => accion(() => window.api.elegirCarpetaRespaldo())}
          >
            Cambiar carpeta
          </button>
          <button className="btn secundario" onClick={() => window.api.abrirCarpetaRespaldos()}>
            Abrir carpeta
          </button>
        </div>
        {respaldos.length > 0 && (
          <>
            <h3>Últimas copias</h3>
            <table className="tabla">
              <tbody>
                {respaldos.slice(0, 8).map((r) => (
                  <tr key={r.ruta}>
                    <td>
                      {r.fecha.split(' ')[0].split('-').reverse().join('-')} a las{' '}
                      {r.fecha.split(' ')[1]}
                      {r.antesDeRestaurar && (
                        <span className="ayuda">
                          {' '}
                          (tus datos justo antes de volver a otra copia)
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn secundario chico" onClick={() => setARestaurar(r)}>
                        Volver a esta copia
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <div className="tarjeta">
        <h2 style={{ marginTop: 0 }}>Fechas de vencimiento</h2>
        <p className="ayuda">
          Si cae en fin de semana o feriado, el programa la corre solo al siguiente día hábil.
          Cambia un día solo si el SII o la Dirección del Trabajo cambian la fecha.
        </p>
        <table className="tabla">
          <thead>
            <tr>
              <th>Obligación</th>
              <th>Día</th>
              <th>Mes</th>
            </tr>
          </thead>
          <tbody>
            {reglas.map((r) => (
              <tr key={r.codigo}>
                <td>{r.nombre}</td>
                <td>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    key={`${r.codigo}-${version}`}
                    defaultValue={r.dia}
                    style={{ width: 90 }}
                    onBlur={(e) => {
                      const dia = Number(e.target.value)
                      if (dia !== r.dia)
                        accion(() => window.api.guardarRegla({ ...r, dia }), 'Fecha guardada.')
                    }}
                  />
                </td>
                <td>
                  {r.mes === null ? (
                    <span className="ayuda">del mes siguiente</span>
                  ) : (
                    <select
                      value={r.mes}
                      onChange={(e) =>
                        accion(
                          () => window.api.guardarRegla({ ...r, mes: Number(e.target.value) }),
                          'Fecha guardada.'
                        )
                      }
                    >
                      {MESES.map((m, i) => (
                        <option key={m} value={i + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="tarjeta">
        <h2 style={{ marginTop: 0 }}>Pasos de cada servicio</h2>
        <p className="ayuda">
          Estos son los pasos que aparecen cada mes para marcar. Cámbialos para que calcen con tu
          forma de trabajar. Los cambios se ven desde el próximo mes o al abrir el panel Hoy.
        </p>
        {(['contabilidad', 'remuneraciones', 'renta'] as Servicio[]).map((s) => (
          <div key={s} style={{ marginBottom: 22 }}>
            <h3 style={{ color: 'var(--azul)' }}>{NOMBRE_SERVICIO[s]}</h3>
            {plantillas
              .filter((p) => p.servicio === s)
              .map((p, i, lista) => (
                <div
                  key={p.id}
                  style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}
                >
                  <input
                    type="text"
                    defaultValue={p.nombre}
                    style={{ flex: 1 }}
                    onBlur={(e) => {
                      if (e.target.value !== p.nombre)
                        accion(
                          () => window.api.guardarPlantilla({ ...p, nombre: e.target.value }),
                          'Paso guardado.'
                        )
                    }}
                  />
                  <button
                    className="btn secundario chico"
                    disabled={i === 0}
                    onClick={() => moverPaso(p, -1)}
                    title="Subir"
                  >
                    ↑
                  </button>
                  <button
                    className="btn secundario chico"
                    disabled={i === lista.length - 1}
                    onClick={() => moverPaso(p, 1)}
                    title="Bajar"
                  >
                    ↓
                  </button>
                  <button className="btn peligro chico" onClick={() => setABorrarPaso(p)}>
                    Quitar
                  </button>
                </div>
              ))}
            <button className="btn secundario chico" onClick={() => agregarPaso(s)}>
              + Agregar paso
            </button>
          </div>
        ))}
      </div>

      <div className="tarjeta">
        <h2 style={{ marginTop: 0 }}>Feriados</h2>
        <p className="ayuda">
          Vienen cargados los feriados de Chile. Agrega los que falten (por ejemplo, días de
          elecciones).
        </p>
        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <input
            type="date"
            value={nuevoFeriado.fecha}
            onChange={(e) => setNuevoFeriado({ ...nuevoFeriado, fecha: e.target.value })}
          />
          <input
            type="text"
            placeholder="Nombre del feriado"
            value={nuevoFeriado.nombre}
            onChange={(e) => setNuevoFeriado({ ...nuevoFeriado, nombre: e.target.value })}
          />
          <button
            className="btn"
            disabled={!nuevoFeriado.fecha}
            onClick={() =>
              accion(async () => {
                await window.api.guardarFeriado({
                  ...nuevoFeriado,
                  nombre: nuevoFeriado.nombre || 'Feriado'
                })
                setNuevoFeriado({ fecha: '', nombre: '' })
              }, 'Feriado agregado.')
            }
          >
            Agregar feriado
          </button>
        </div>
        <table className="tabla">
          <tbody>
            {feriadosProximos.map((f) => (
              <tr key={f.fecha}>
                <td style={{ whiteSpace: 'nowrap' }}>{f.fecha.split('-').reverse().join('-')}</td>
                <td>{f.nombre}</td>
                <td style={{ textAlign: 'right' }}>
                  <button
                    className="btn peligro chico"
                    onClick={() => accion(() => window.api.borrarFeriado(f.fecha))}
                  >
                    Quitar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {aRestaurar && (
        <Confirmar
          titulo="Volver a una copia"
          mensaje={`Tus datos van a quedar como estaban el ${aRestaurar.fecha}. Lo que hiciste después se pierde (igual se guarda una copia de lo actual por si acaso). El programa se va a reiniciar.`}
          textoSi="Sí, volver a esa copia"
          peligro
          onSi={() => {
            setARestaurar(null)
            accion(() => window.api.restaurarRespaldo(aRestaurar.ruta))
          }}
          onNo={() => setARestaurar(null)}
        />
      )}
      {aBorrarPaso && (
        <Confirmar
          titulo="Quitar paso"
          mensaje={`¿Quitar "${aBorrarPaso.nombre}"? Ya no va a aparecer en los meses que vienen. Lo que ya marcaste no se borra.`}
          textoSi="Sí, quitar"
          peligro
          onSi={() => {
            setABorrarPaso(null)
            accion(() => window.api.borrarPlantilla(aBorrarPaso.id))
          }}
          onNo={() => setABorrarPaso(null)}
        />
      )}
    </div>
  )
}
