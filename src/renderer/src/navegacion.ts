import { createContext, useContext } from 'react'

export type Navegacion =
  | { pagina: 'hoy' }
  | { pagina: 'clientes' }
  | { pagina: 'ficha'; id: number | null }
  | { pagina: 'importar' }
  | { pagina: 'ajustes' }

export const NavContext = createContext<(n: Navegacion) => void>(() => {})

export function useNavegar(): (n: Navegacion) => void {
  return useContext(NavContext)
}
