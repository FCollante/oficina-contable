import { useEffect, useRef, useState } from 'react'
import { Navegacion, NavContext, guardia } from './navegacion'
import {
  BotonesVentana,
  Confirmar,
  IconoAjustes,
  IconoBuscar,
  IconoCandado,
  IconoCalendario,
  IconoClientes,
  IconoCobranza,
  IconoHerramientas,
  IconoHoy
} from './componentes/comunes'
import { PantallaBloqueo } from './componentes/Bloqueo'
import { Cobranza } from './paginas/Cobranza'
import { Calendario } from './paginas/Calendario'
import { Herramientas } from './paginas/Herramientas'
import type { Cliente } from '../../shared/tipos'
import { limpiarRut } from '../../shared/rut'
import { Clientes } from './paginas/Clientes'
import { FichaCliente } from './paginas/FichaCliente'
import { Importar } from './paginas/Importar'
import { Ajustes } from './paginas/Ajustes'
import { Hoy } from './paginas/Hoy'
import { Envios, IconoEnvios } from './paginas/Envios'

const MINUTOS_SIN_USO = 10

type Seccion =
  'hoy' | 'calendario' | 'clientes' | 'cobranza' | 'envios' | 'herramientas' | 'ajustes'

const SECCIONES: { pagina: Seccion; texto: string; icono: React.JSX.Element }[] = [
  { pagina: 'hoy', texto: 'Hoy', icono: <IconoHoy /> },
  { pagina: 'calendario', texto: 'Calendario', icono: <IconoCalendario /> },
  { pagina: 'clientes', texto: 'Clientes', icono: <IconoClientes /> },
  { pagina: 'cobranza', texto: 'Cobranza', icono: <IconoCobranza /> },
  { pagina: 'envios', texto: 'Envíos', icono: <IconoEnvios /> },
  { pagina: 'herramientas', texto: 'Herramientas', icono: <IconoHerramientas /> },
  { pagina: 'ajustes', texto: 'Ajustes', icono: <IconoAjustes /> }
]

function Pagina({
  nav,
  alCambiarBloqueo
}: {
  nav: Navegacion
  alCambiarBloqueo: () => void
}): React.JSX.Element {
  switch (nav.pagina) {
    case 'clientes':
      return <Clientes />
    case 'ficha':
      return <FichaCliente key={nav.id ?? 'nuevo'} id={nav.id} />
    case 'ajustes':
      return <Ajustes onBloqueo={alCambiarBloqueo} />
    case 'importar':
      return <Importar />
    case 'cobranza':
      return <Cobranza />
    case 'calendario':
      return <Calendario />
    case 'herramientas':
      return <Herramientas />
    case 'envios':
      return <Envios />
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
  // null = todavía no se sabe si hay que pedir la clave
  const [bloqueo, setBloqueo] = useState<{ activo: boolean; bloqueado: boolean } | null>(null)
  const revisarBloqueo = (): void => {
    window.api
      .estadoBloqueo()
      .then(setBloqueo)
      .catch(() => setBloqueo({ activo: false, bloqueado: false }))
  }
  useEffect(revisarBloqueo, [])
  // Una vez adentro, un bloqueo posterior tapa la pantalla sin perder lo que se estaba haciendo.
  const [entro, setEntro] = useState(false)
  const [sinFranja, setSinFranja] = useState(false)
  if (bloqueo && !bloqueo.bloqueado && !entro) setEntro(true)

  // Con clave puesta, el programa se bloquea solo tras 10 minutos sin usarlo.
  const conClave = !!bloqueo?.activo && !bloqueo.bloqueado
  useEffect(() => {
    if (!conClave) return
    let reloj: ReturnType<typeof setTimeout>
    let vivo = true
    const reiniciar = (): void => {
      clearTimeout(reloj)
      const este = setTimeout(
        async () => {
          // Mientras corre un envío no se bloquea solo: se vuelve a contar.
          const corriendo = await window.api
            .avanceEnvios()
            .then((a) => a.corriendo)
            .catch(() => false)
          // Si mientras tanto ella usó el programa (o ya se bloqueó), este reloj ya no manda.
          if (!vivo || reloj !== este) return
          if (corriendo) reiniciar()
          else window.api.bloquearAhora().then(revisarBloqueo)
        },
        MINUTOS_SIN_USO * 60 * 1000
      )
      reloj = este
    }
    const eventos = ['mousemove', 'mousedown', 'keydown', 'wheel'] as const
    for (const e of eventos) window.addEventListener(e, reiniciar, { passive: true })
    reiniciar()
    return () => {
      vivo = false
      clearTimeout(reloj)
      for (const e of eventos) window.removeEventListener(e, reiniciar)
    }
  }, [conClave])

  // "Envíos" aparece en el menú solo si el programa tiene con qué enviar.
  const [conEnvios, setConEnvios] = useState(false)
  useEffect(() => {
    if (!entro) return
    window.api
      .enviosDisponibles()
      .then(setConEnvios)
      .catch(() => setConEnvios(false))
  }, [entro])

  /** El candado cancela la corrida de forma ordenada (termina la empresa en curso) y bloquea. */
  const bloquearAMano = (): void => {
    window.api
      .cancelarEnvios()
      .catch(() => undefined)
      .then(() => window.api.bloquearAhora())
      .then(revisarBloqueo)
  }

  const alDesbloquear = (): void => {
    revisarBloqueo()
    // Las pantallas que se refrescan al volver a la ventana se ponen al día.
    setTimeout(() => window.dispatchEvent(new Event('focus')), 200)
  }
  const setNav = (n: Navegacion): void => {
    if (guardia.cambiosSinGuardar) setPendiente(n)
    else setNavReal(n)
  }
  const seccionActiva =
    nav.pagina === 'ficha' || nav.pagina === 'importar' ? 'clientes' : nav.pagina

  if (!bloqueo) return <div className="bloqueo" />
  if (bloqueo.bloqueado && !entro) return <PantallaBloqueo onAbierto={alDesbloquear} />

  return (
    <NavContext.Provider value={setNav}>
      <div className="app" inert={bloqueo.bloqueado}>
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
          {SECCIONES.filter((s) => s.pagina !== 'envios' || conEnvios).map((s) => (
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
            {bloqueo.activo && (
              <button
                className="boton-icono"
                title="Bloquear el programa"
                aria-label="Bloquear el programa"
                onClick={bloquearAMano}
              >
                <IconoCandado />
              </button>
            )}
            <BotonesVentana />
          </header>
          {!bloqueo.activo && !sinFranja && nav.pagina !== 'ajustes' && (
            <div className="franja-clave">
              <span>
                Tus datos todavía no tienen clave: si se pierde o roban el computador, cualquiera
                podría leerlos.
              </span>
              <button className="btn chico" onClick={() => setNav({ pagina: 'ajustes' })}>
                Poner clave
              </button>
              <button className="btn secundario chico" onClick={() => setSinFranja(true)}>
                Ahora no
              </button>
            </div>
          )}
          <main className="contenido">
            <Pagina nav={nav} alCambiarBloqueo={revisarBloqueo} />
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
      {bloqueo.bloqueado && (
        <div className="encima">
          <PantallaBloqueo onAbierto={alDesbloquear} />
        </div>
      )}
    </NavContext.Provider>
  )
}

export default App
