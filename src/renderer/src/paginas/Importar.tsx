import { useState } from 'react'
import { useNavegar } from '../navegacion'
import {
  CAMPOS,
  NOMBRE_CAMPO,
  convertirFilas,
  sugerirMapeo,
  type Mapeo,
  type ResultadoImportacion
} from '../../../shared/importar'
import { limpiarRut } from '../../../shared/rut'
import { NOMBRE_SERVICIO, NOMBRE_TIPO } from '../../../shared/tipos'
import { textoError, useMensaje } from '../componentes/comunes'

interface Archivo {
  nombreArchivo: string
  encabezados: string[]
  filas: unknown[][]
}

export function Importar(): React.JSX.Element {
  const navegar = useNavegar()
  const [paso, setPaso] = useState<1 | 2 | 3>(1)
  const [archivo, setArchivo] = useState<Archivo | null>(null)
  const [mapeo, setMapeo] = useState<Mapeo | null>(null)
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null)
  const [, mostrar, Mensaje] = useMensaje()

  const elegir = async (): Promise<void> => {
    try {
      const a = await window.api.elegirExcel()
      if (!a) return
      if (a.filas.length === 0)
        return mostrar({ tipo: 'error', texto: 'Ese Excel no tiene filas con datos.' })
      setArchivo(a)
      setMapeo(sugerirMapeo(a.encabezados))
      setPaso(2)
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const revisar = async (): Promise<void> => {
    if (!archivo || !mapeo) return
    if (mapeo.nombre === null)
      return mostrar({ tipo: 'error', texto: 'Indica en qué columna está el nombre del cliente.' })
    const existentes = await window.api.listarClientes(true)
    const ruts = new Set(existentes.map((c) => limpiarRut(c.rut)).filter(Boolean))
    setResultado(convertirFilas(archivo.filas, mapeo, ruts))
    setPaso(3)
  }

  const importar = async (): Promise<void> => {
    if (!resultado) return
    try {
      const n = await window.api.importarClientes(resultado.validos)
      mostrar({ tipo: 'exito', texto: `Listo: se agregaron ${n} clientes.` })
      setTimeout(() => navegar({ pagina: 'clientes' }), 1200)
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const plantilla = async (): Promise<void> => {
    try {
      if (await window.api.guardarPlantillaExcel())
        mostrar({
          tipo: 'exito',
          texto: 'Plantilla guardada. Ábrela, llénala con tus clientes y vuelve aquí.'
        })
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const exportarCartera = async (): Promise<void> => {
    try {
      if (await window.api.exportarCartera())
        mostrar({
          tipo: 'exito',
          texto: 'Cartera guardada. Pásala al otro computador por pendrive o correo.'
        })
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  const importarCartera = async (): Promise<void> => {
    try {
      const r = await window.api.importarCartera()
      if (r)
        mostrar({
          tipo: 'exito',
          texto: `Listo: ${r.nuevos} clientes nuevos y ${r.actualizados} actualizados.`
        })
    } catch (e) {
      mostrar({ tipo: 'error', texto: textoError(e) })
    }
  }

  return (
    <div style={{ maxWidth: 1000 }}>
      <button className="btn secundario chico" onClick={() => navegar({ pagina: 'clientes' })}>
        ← Volver a clientes
      </button>
      <h1 style={{ marginTop: 18 }}>Importar clientes desde Excel</h1>
      <p className="ayuda">Paso {paso} de 3</p>
      <Mensaje />

      {paso === 1 && (
        <>
          <div className="tarjeta">
            <h2 style={{ marginTop: 0 }}>1. Elige tu Excel</h2>
            <p>
              Sirve cualquier Excel donde la primera fila tenga los títulos de las columnas (por
              ejemplo: Nombre, RUT, Correo) y desde la segunda fila un cliente por fila.
            </p>
            <div className="fila-botones">
              <button className="btn" onClick={elegir}>
                Elegir archivo Excel
              </button>
              <button className="btn secundario" onClick={plantilla}>
                No tengo lista: bajar una plantilla
              </button>
            </div>
          </div>
          <div className="tarjeta">
            <h2 style={{ marginTop: 0 }}>Pasar clientes entre computadores</h2>
            <p className="ayuda">
              Para copiar tu cartera al computador de otra persona de la oficina. Las claves no se
              copian.
            </p>
            <div className="fila-botones">
              <button className="btn secundario" onClick={exportarCartera}>
                Guardar mi cartera en un archivo
              </button>
              <button className="btn secundario" onClick={importarCartera}>
                Cargar cartera de otro computador
              </button>
            </div>
          </div>
        </>
      )}

      {paso === 2 && archivo && mapeo && (
        <div className="tarjeta">
          <h2 style={{ marginTop: 0 }}>2. ¿Qué columna es cada dato?</h2>
          <p>
            Revisé <b>{archivo.nombreArchivo}</b> ({archivo.filas.length} filas) y adiviné las
            columnas. Corrige lo que esté mal. Solo el nombre es obligatorio.
          </p>
          <table className="tabla">
            <thead>
              <tr>
                <th>Dato</th>
                <th>Columna del Excel</th>
                <th>Ejemplo de la primera fila</th>
              </tr>
            </thead>
            <tbody>
              {CAMPOS.map((campo) => {
                const col = mapeo[campo]
                return (
                  <tr key={campo}>
                    <td>
                      <b>{NOMBRE_CAMPO[campo]}</b>
                    </td>
                    <td>
                      <select
                        value={col ?? ''}
                        onChange={(e) =>
                          setMapeo({
                            ...mapeo,
                            [campo]: e.target.value === '' ? null : Number(e.target.value)
                          })
                        }
                      >
                        <option value="">— No está en el Excel —</option>
                        {archivo.encabezados.map((enc, i) => (
                          <option key={i} value={i}>
                            {enc || `Columna ${i + 1}`}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="ayuda">
                      {col === null ? '' : String(archivo.filas[0]?.[col] ?? '')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="fila-botones">
            <button className="btn" onClick={revisar}>
              Siguiente: revisar clientes
            </button>
            <button className="btn secundario" onClick={() => setPaso(1)}>
              Elegir otro archivo
            </button>
          </div>
        </div>
      )}

      {paso === 3 && resultado && (
        <div className="tarjeta">
          <h2 style={{ marginTop: 0 }}>3. Revisa antes de agregar</h2>
          <div className="aviso exito">
            <b>{resultado.validos.length}</b> clientes listos para agregar.
          </div>
          {resultado.repetidos.length > 0 && (
            <div className="aviso">
              <b>{resultado.repetidos.length}</b> ya estaban registrados y no se van a repetir:{' '}
              {resultado.repetidos.map((r) => `${r.nombre} (fila ${r.fila})`).join(', ')}.
            </div>
          )}
          {resultado.errores.length > 0 && (
            <div className="aviso error">
              <b>{resultado.errores.length}</b> filas tienen problemas y no se van a agregar:
              <ul style={{ margin: '8px 0 0' }}>
                {resultado.errores.map((e) => (
                  <li key={e.fila}>
                    Fila {e.fila}: {e.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {resultado.validos.length > 0 && (
            <>
              <p className="ayuda">
                Los servicios se marcaron solos (contabilidad mensual y renta; remuneraciones si
                tienen trabajadores). Después puedes cambiarlos en la ficha de cada cliente.
              </p>
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>RUT</th>
                    <th>Tipo</th>
                    <th>Servicios</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.validos.slice(0, 200).map((c, i) => (
                    <tr key={i}>
                      <td>{c.nombre}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{c.rut}</td>
                      <td>{NOMBRE_TIPO[c.tipo]}</td>
                      <td>{c.servicios.map((s) => NOMBRE_SERVICIO[s]).join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <div className="fila-botones">
            <button className="btn" onClick={importar} disabled={resultado.validos.length === 0}>
              Agregar {resultado.validos.length} clientes
            </button>
            <button className="btn secundario" onClick={() => setPaso(2)}>
              Volver a las columnas
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
