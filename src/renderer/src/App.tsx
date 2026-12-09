import { useState } from 'react'
import { Navegacion, NavContext, guardia } from './navegacion'
import { Confirmar } from './componentes/comunes'
import { Clientes } from './paginas/Clientes'
import { FichaCliente } from './paginas/FichaCliente'
import { Importar } from './paginas/Importar'
import { Ajustes } from './paginas/Ajustes'
import { Hoy } from './paginas/Hoy'

const SECCIONES: { pagina: 'hoy' | 'clientes' | 'ajustes'; texto: string }[] = [
  { pagina: 'hoy', texto: 'Hoy' },
  { pagina: 'clientes', texto: 'Clientes' },
  { pagina: 'ajustes', texto: 'Ajustes' }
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
            Oficina Contable
            <small>Clientes y vencimientos</small>
          </div>
          {SECCIONES.map((s) => (
            <button
              key={s.pagina}
              className={seccionActiva === s.pagina ? 'activo' : ''}
              onClick={() => setNav({ pagina: s.pagina })}
            >
              {s.texto}
            </button>
          ))}
          <div className="pie">Versión {__VERSION__}</div>
        </nav>
        <main className="contenido">
          <Pagina nav={nav} />
        </main>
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
