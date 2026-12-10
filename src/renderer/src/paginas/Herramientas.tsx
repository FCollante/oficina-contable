import { useEffect, useState } from 'react'
import type { Indicadores } from '../../../shared/api'
import {
  TASA_IVA,
  desdeBruto,
  desdeLiquido,
  desdeNeto,
  desdeTotal,
  tasaRetencion
} from '../../../shared/calculos'
import { pesos } from '../componentes/comunes'

function numero(texto: string): number {
  return Number(texto.replace(/[^\d]/g, '')) || 0
}

/** Campo de monto que va poniendo los puntos de miles mientras se escribe. */
function Monto({
  valor,
  onCambio,
  etiqueta
}: {
  valor: string
  onCambio: (v: string) => void
  etiqueta: string
}): React.JSX.Element {
  return (
    <div className="campo">
      <label>{etiqueta}</label>
      <input
        type="text"
        inputMode="numeric"
        placeholder="$"
        value={valor}
        onChange={(e) => {
          const n = numero(e.target.value)
          onCambio(n ? n.toLocaleString('es-CL') : '')
        }}
      />
    </div>
  )
}

function CalculadoraIva(): React.JSX.Element {
  const [monto, setMonto] = useState('')
  const [modo, setModo] = useState<'neto' | 'total'>('neto')
  const r = modo === 'neto' ? desdeNeto(numero(monto)) : desdeTotal(numero(monto))
  return (
    <div className="tarjeta">
      <h2>Calcular IVA ({TASA_IVA}%)</h2>
      <div className="filtros" style={{ marginBottom: 14 }}>
        <button className={modo === 'neto' ? 'activo' : ''} onClick={() => setModo('neto')}>
          Tengo el neto
        </button>
        <button className={modo === 'total' ? 'activo' : ''} onClick={() => setModo('total')}>
          Tengo el total con IVA
        </button>
      </div>
      <Monto
        valor={monto}
        onCambio={setMonto}
        etiqueta={modo === 'neto' ? 'Monto neto' : 'Total con IVA'}
      />
      <div className="resultado">
        <span>Neto</span>
        <span>{pesos(r.neto)}</span>
        <span>IVA</span>
        <span>{pesos(r.iva)}</span>
        <span className="fuerte">Total</span>
        <span className="fuerte">{pesos(r.total)}</span>
      </div>
    </div>
  )
}

function CalculadoraHonorarios(): React.JSX.Element {
  const anio = new Date().getFullYear()
  const tasa = tasaRetencion(anio)
  const [monto, setMonto] = useState('')
  const [modo, setModo] = useState<'bruto' | 'liquido'>('liquido')
  const r = modo === 'bruto' ? desdeBruto(numero(monto), tasa) : desdeLiquido(numero(monto), tasa)
  return (
    <div className="tarjeta">
      <h2>Boleta de honorarios</h2>
      <p className="ayuda">
        Retención de {String(tasa).replace('.', ',')}% para boletas emitidas en {anio}.
      </p>
      <div className="filtros" style={{ marginBottom: 14 }}>
        <button className={modo === 'liquido' ? 'activo' : ''} onClick={() => setModo('liquido')}>
          Quiero recibir líquido
        </button>
        <button className={modo === 'bruto' ? 'activo' : ''} onClick={() => setModo('bruto')}>
          Tengo el bruto
        </button>
      </div>
      <Monto
        valor={monto}
        onCambio={setMonto}
        etiqueta={modo === 'liquido' ? 'Monto líquido a recibir' : 'Monto bruto de la boleta'}
      />
      <div className="resultado">
        <span>Bruto (valor de la boleta)</span>
        <span>{pesos(r.bruto)}</span>
        <span>Retención</span>
        <span>{pesos(r.retencion)}</span>
        <span className="fuerte">Líquido</span>
        <span className="fuerte">{pesos(r.liquido)}</span>
      </div>
    </div>
  )
}

function Conversor({ ind }: { ind: Indicadores }): React.JSX.Element {
  const [cantidad, setCantidad] = useState('1')
  const [unidad, setUnidad] = useState<'uf' | 'utm' | 'dolar' | 'euro'>('uf')
  const n = Number(cantidad.replace(',', '.')) || 0
  return (
    <>
      <h3>Pasar a pesos</h3>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="text"
          inputMode="decimal"
          value={cantidad}
          onChange={(e) => setCantidad(e.target.value)}
          style={{ width: 130 }}
          aria-label="Cantidad"
        />
        <select value={unidad} onChange={(e) => setUnidad(e.target.value as typeof unidad)}>
          <option value="uf">UF</option>
          <option value="utm">UTM</option>
          <option value="dolar">dólares</option>
          <option value="euro">euros</option>
        </select>
        <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--tinta)' }}>
          = {pesos(n * ind[unidad])}
        </span>
      </div>
    </>
  )
}

const ENLACES: { nombre: string; detalle: string; url: string }[] = [
  { nombre: 'SII', detalle: 'Servicios en línea', url: 'https://homer.sii.cl/' },
  { nombre: 'Previred', detalle: 'Pago de cotizaciones', url: 'https://www.previred.com/' },
  {
    nombre: 'Dirección del Trabajo',
    detalle: 'Libro de Remuneraciones, contratos',
    url: 'https://midt.dirtrab.cl/'
  },
  { nombre: 'Tesorería (TGR)', detalle: 'Pagos, convenios, deudas', url: 'https://www.tgr.cl/' },
  { nombre: 'KAME', detalle: 'Sistema de contabilidad', url: 'https://www.kameone.cl/' },
  {
    nombre: 'Registro de Empresas',
    detalle: 'Empresa en un día',
    url: 'https://www.registrodeempresasysociedades.cl/'
  },
  { nombre: 'Banco Central', detalle: 'Indicadores diarios', url: 'https://www.bcentral.cl/' },
  { nombre: 'AFC', detalle: 'Seguro de cesantía', url: 'https://www.afc.cl/' }
]

export function Herramientas(): React.JSX.Element {
  const [ind, setInd] = useState<Indicadores | null | undefined>(undefined)
  useEffect(() => {
    window.api
      .indicadores()
      .then(setInd)
      .catch(() => setInd(null))
  }, [])

  const decimales = (n: number): string =>
    '$' + n.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <div className="pagina">
      <div className="encabezado">
        <div>
          <h1>Herramientas</h1>
          <p className="ayuda">Cálculos rápidos, valores del día y accesos directos.</p>
        </div>
      </div>

      <div className="tarjeta">
        <h2>Valores del día</h2>
        {ind === undefined && <p className="ayuda">Buscando los valores de hoy…</p>}
        {ind === null && (
          <p className="ayuda">
            No pude bajar los valores. Revisa la conexión a internet y vuelve a entrar a esta
            pantalla.
          </p>
        )}
        {ind && (
          <>
            <div className="indicadores">
              <div>
                <b>{decimales(ind.uf)}</b>
                <span>UF</span>
              </div>
              <div>
                <b>{pesos(ind.utm)}</b>
                <span>UTM</span>
              </div>
              <div>
                <b>{decimales(ind.dolar)}</b>
                <span>Dólar observado</span>
              </div>
              <div>
                <b>{decimales(ind.euro)}</b>
                <span>Euro</span>
              </div>
            </div>
            <p className="ayuda" style={{ marginTop: 10 }}>
              Valores del {ind.fecha.split('-').reverse().join('-')}, según el Banco Central y el
              SII.
            </p>
            <Conversor ind={ind} />
          </>
        )}
      </div>

      <div className="dos-columnas parejas">
        <CalculadoraIva />
        <CalculadoraHonorarios />
      </div>

      <div className="tarjeta">
        <h2>Accesos directos</h2>
        <p className="ayuda">Se abren en tu navegador.</p>
        <div className="enlaces">
          {ENLACES.map((e) => (
            <button key={e.nombre} onClick={() => window.open(e.url)}>
              <b>{e.nombre}</b>
              <span>{e.detalle}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
