import { useEffect, useRef, useState } from 'react'
import { Navegacion, NavContext, guardia } from './navegacion'
import {
  Confirmar,
  IconoAjustes,
  IconoBuscar,
  IconoClientes,
  IconoHoy
} from './componentes/comunes'
import type { Cliente } from '../../shared/tipos'
import { limpiarRut } from '../../shared/rut'
import { Clientes } from './paginas/Clientes'
import { FichaCliente } from './paginas/FichaCliente'
import { Importar } from './paginas/Importar'
import { Ajustes } from './paginas/Ajustes'
import { Hoy } from './paginas/Hoy'

const SECCIONES: {
  pagina: 'hoy' | 'clientes' | 'ajustes'
  texto: string
  icono: React.JSX.Element
}[] = [
  { pagina: 'hoy', texto: 'Hoy', icono: <IconoHoy /> },
  { pagina: 'clientes', texto: 'Clientes', icono: <IconoClientes /> },
  { pagina: 'ajustes', texto: 'Ajustes', icono: <IconoAjustes /> }
]

function Pagina({ nav }: { nav: Navegacion }): React.JSX.Element {
  switch (nav.pagina) {
    case 'clientes':
      return <Clientes />
    case 'ficha':
      return <FichaCliente key={nav.id ?? 'nuevo'} id={nav.id} />
    case 'ajustes':
      return <Ajustes />
    case 'importar':
      return <Importar />
    default:
      return <Hoy />
  }
}

/** Buscador de la barra de arriba: encuentra un cliente desde cualquier pantalla (Ctrl+K). */
function BuscadorGlobal({ ir }: { ir: (n: Navegacion) => void }): React.JSX.Element {
  const [texto, setTexto] = useState('')
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [abierto, setAbierto] = useState(false)
  const [elegido, setElegido] = useState(0)
  const caja = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        caja.current?.focus()
        caja.current?.select()
      }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [])

  const abrir = (): void => {
    window.api.listarClientes(true).then(setClientes)
    setAbierto(true)
  }

  const t = texto.trim().toLowerCase()
  const rut = limpiarRut(t)
  const resultados = t
    ? clientes
        .filter(
          (c) =>
            c.nombre.toLowerCase().includes(t) ||
            (rut.length >= 3 && limpiarRut(c.rut).includes(rut))
        )
        .slice(0, 7)
    : []

  const elegir = (c: Cliente): void => {
    setTexto('')
    setAbierto(false)
    caja.current?.blur()
    ir({ pagina: 'ficha', id: c.id })
  }

  return (
    <div className="buscador global">
      <IconoBuscar />
      <input
        ref={caja}
        type="search"
        placeholder="Buscar un cliente por nombre o RUT"
        value={texto}
        onFocus={abrir}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        onChange={(e) => {
          setTexto(e.target.value)
          setElegido(0)
          setAbierto(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setElegido((i) => Math.min(i + 1, resultados.length - 1))
          else if (e.key === 'ArrowUp') setElegido((i) => Math.max(i - 1, 0))
          else if (e.key === 'Enter' && resultados[elegido]) elegir(resultados[elegido])
          else if (e.key === 'Escape') caja.current?.blur()
          else return
          e.preventDefault()
        }}
      />
      {!texto && <kbd>Ctrl K</kbd>}
      {abierto && t && (
        <div className="resultados">
          {resultados.length === 0 && (
            <div className="nada">No hay clientes con “{texto.trim()}”.</div>
          )}
          {resultados.map((c, i) => (
            <button
              key={c.id}
              className={i === elegido ? 'elegido' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setElegido(i)}
              onClick={() => elegir(c)}
            >
              <b>{c.nombre}</b>
              <span>
                {c.rut || 'Sin RUT'}
                {c.archivado ? ', archivado' : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function App(): React.JSX.Element {
  const [nav, setNavReal] = useState<Navegacion>({ pagina: 'hoy' })
  const [pendiente, setPendiente] = useState<Navegacion | null>(null)
  const setNav = (n: Navegacion): void => {
    if (guardia.cambiosSinGuardar) setPendiente(n)
    else setNavReal(n)
  }
  const seccionActiva =
    nav.pagina === 'ficha' || nav.pagina === 'importar' ? 'clientes' : nav.pagina

  return (
    <NavContext.Provider value={setNav}>
      <div className="app">
        <nav className="menu">
          <div className="marca">
            <span className="sello">
              <IconoHoy />
            </span>
            <span>
              Oficina Contable
              <small>Clientes y vencimientos</small>
            </span>
          </div>
          {SECCIONES.map((s) => (
            <button
              key={s.pagina}
              className={seccionActiva === s.pagina ? 'activo' : ''}
              onClick={() => setNav({ pagina: s.pagina })}
            >
              {s.icono}
              {s.texto}
            </button>
          ))}
          <div className="pie">Versión {__VERSION__}</div>
        </nav>
        <div className="derecha">
          <header className="barra-superior">
            <BuscadorGlobal ir={setNav} />
            <button
              className="btn secundario chico"
              onClick={() => setNav({ pagina: 'ficha', id: null })}
            >
              + Cliente nuevo
            </button>
          </header>
          <main className="contenido">
            <Pagina nav={nav} />
          </main>
        </div>
        {pendiente && (
          <Confirmar
            titulo="Cambios sin guardar"
            mensaje="Hiciste cambios en este cliente que todavía no guardas. Si sales ahora, se pierden."
            textoSi="Salir sin guardar"
            peligro
            onSi={() => {
              guardia.cambiosSinGuardar = false
              setNavReal(pendiente)
              setPendiente(null)
            }}
            onNo={() => setPendiente(null)}
          />
        )}
      </div>
    </NavContext.Provider>
  )
}

export default App
