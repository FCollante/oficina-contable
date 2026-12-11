import { createContext, useContext } from 'react'

export type Navegacion =
  | { pagina: 'hoy' }
  | { pagina: 'clientes' }
  | { pagina: 'ficha'; id: number | null }
  | { pagina: 'importar' }
  | { pagina: 'ajustes' }
  | { pagina: 'cobranza' }
  | { pagina: 'calendario' }
  | { pagina: 'herramientas' }
  | { pagina: 'envios' }

export const NavContext = createContext<(n: Navegacion) => void>(() => {})

export function useNavegar(): (n: Navegacion) => void {
  return useContext(NavContext)
}

/** La ficha avisa aquí si tiene cambios sin guardar, para preguntar antes de salir. */
export const guardia = { cambiosSinGuardar: false }
