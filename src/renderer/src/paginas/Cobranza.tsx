import { useEffect, useState } from 'react'
import type { Cobranza as DatosCobranza } from '../../../shared/api'
import { nombrePeriodo } from '../../../shared/fechas'
import type { Cobro } from '../../../shared/tipos'
import { useNavegar } from '../navegacion'
import { pesos, textoError, useMensaje } from '../componentes/comunes'

function mesActual(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function moverMes(periodo: string, delta: number): string {
  const [a, m] = periodo.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

type Filtro = 'todos' | 'pendientes' | 'pagados'

/** Honorarios del mes: quién pagó y quién debe. */
export function Cobranza(): React.JSX.Element {
  const navegar = useNavegar()
  const [periodo, setPeriodo] = useState(mesActual())
  const [datos, setDatos] = useState<DatosCobranza | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [, mostrar, Mensaje] = useMensaje()

  const cargar = (p = periodo): void => {
    window.api
      .cobranza(p)
      .then(setDatos)
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }
  useEffect(() => cargar(periodo), [periodo])

  const hacer = (fn: () => Promise<unknown>): void => {
    fn()
      .then(() => cargar())
      .catch((e) => mostrar({ tipo: 'error', texto: textoError(e) }))
  }

  if (!datos) return <p className="ayuda">Cargando…</p>

  const filas = datos.filas.filter((f) =>
    filtro === 'pendientes' ? !f.pagadoEn : filtro === 'pagados' ? !!f.pagadoEn : true
  )
  const esActual = periodo === mesActual()

  const copiarRecordatorio = async (f: Cobro): Promise<void> => {
    const total = f.monto + f.deudaAnterior
    await navigator.clipboard.writeText(
      `Hola, le recuerdo el honorario de ${nombrePeriodo(periodo)} por ${pesos(f.monto)}${
        f.deudaAnterior
          ? `, más ${pesos(f.deudaAnterior)} de meses anteriores (total ${pesos(total)})`
          : ''
      }. Apenas lo transfiera me avisa, por favor. ¡Gracias!`
    )
    mostrar({ tipo: 'exito', texto: `Mensaje para ${f.nombre} copiado. Pégalo con Ctrl+V.` })
  }

  return (
    <div className="pagina">
      <div className="encabezado">
        <div>
          <h1>Cobranza</h1>
          <p className="ayuda">Los honorarios que te paga cada cliente, mes a mes.</p>
        </div>
        <div className="selector-mes">
          <button
            className="btn secundario chico"
            aria-label="Mes anterior"
            onClick={() => setPeriodo(moverMes(periodo, -1))}
          >
            ←
          </button>
          <b>{nombrePeriodo(periodo)}</b>
          <button
            className="btn secundario chico"
            aria-label="Mes siguiente"
            disabled={esActual}
            onClick={() => setPeriodo(moverMes(periodo, 1))}
          >
            →
          </button>
        </div>
      </div>
      <Mensaje />

      {datos.filas.length === 0 ? (
        <div className="tarjeta vacio">
          <h2>
            {esActual
              ? 'Todavía no hay honorarios que cobrar'
              : `No hay cobros anotados en ${nombrePeriodo(periodo)}`}
          </h2>
          <p>
            {esActual
              ? 'Anota el honorario mensual en la ficha de cada cliente y aquí aparece la lista para ir marcando quién pagó.'
              : 'La cobranza se empieza a anotar desde el mes en que se usa el programa.'}
          </p>
          {esActual && (
            <div className="fila-botones">
              <button className="btn" onClick={() => navegar({ pagina: 'clientes' })}>
                Ir a mis clientes
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="cifras">
            <div className="cifra bien">
              <div className="monto">{pesos(datos.cobrado)}</div>
              <div className="rotulo">Cobrado en {nombrePeriodo(periodo)}</div>
            </div>
            <div className="cifra">
              <div className="monto">{pesos(datos.pendiente)}</div>
              <div className="rotulo">Falta por cobrar este mes</div>
            </div>
            <div className={`cifra ${datos.deudaAnterior > 0 ? 'mal' : ''}`}>
              <div className="monto">{pesos(datos.deudaAnterior)}</div>
              <div className="rotulo">Deuda de meses anteriores</div>
            </div>
          </div>

          <div className="barra-herramientas">
            <div className="filtros">
              {(
                [
                  ['todos', `Todos (${datos.filas.length})`],
                  ['pendientes', `Sin pagar (${datos.filas.filter((f) => !f.pagadoEn).length})`],
                  ['pagados', `Pagados (${datos.filas.filter((f) => f.pagadoEn).length})`]
                ] as [Filtro, string][]
              ).map(([f, texto]) => (
                <button
                  key={f}
                  className={filtro === f ? 'activo' : ''}
                  onClick={() => setFiltro(f)}
                >
                  {texto}
                </button>
              ))}
            </div>
          </div>

          <div className="tarjeta sin-relleno lista">
            {filas.length === 0 && <div className="vacio">No hay clientes en este grupo.</div>}
            {filas.map((f) => (
              <div className="fila" key={f.clienteId}>
                <div className="principal">
                  <button
                    className="enlace nombre"
                    onClick={() => navegar({ pagina: 'ficha', id: f.clienteId })}
                  >
                    {f.nombre}
                  </button>
                  <div className="ayuda">
                    {f.pagadoEn
                      ? `Pagó el ${f.pagadoEn.split('-').reverse().join('-')}`
                      : 'Todavía no paga este mes'}
                    {f.deudaAnterior > 0 && (
                      <span className="deuda"> Debe {pesos(f.deudaAnterior)} de antes.</span>
                    )}
                  </div>
                </div>
                <div
                  className="col"
                  style={{ fontSize: 20, fontWeight: 700, color: 'var(--texto)' }}
                >
                  {pesos(f.monto)}
                </div>
                <span className={`estado ${f.pagadoEn ? 'listo' : 'pendiente'}`}>
                  {f.pagadoEn ? 'Pagado' : 'Sin pagar'}
                </span>
                {f.deudaAnterior > 0 && (
                  <button
                    className="btn secundario chico"
                    onClick={() => hacer(() => window.api.saldarDeuda(f.clienteId, periodo))}
                    title="Marca como pagados los meses anteriores"
                  >
                    Pagó lo de antes
                  </button>
                )}
                {!f.pagadoEn && (
                  <button className="btn secundario chico" onClick={() => copiarRecordatorio(f)}>
                    Copiar aviso
                  </button>
                )}
                <button
                  className={f.pagadoEn ? 'btn secundario chico' : 'btn chico'}
                  style={{ minWidth: 150 }}
                  onClick={() =>
                    hacer(() => window.api.marcarCobro(f.clienteId, periodo, !f.pagadoEn))
                  }
                >
                  {f.pagadoEn ? 'Deshacer' : 'Marcar pagado'}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
