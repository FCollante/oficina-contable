import { describe, expect, it } from 'vitest'
import { clienteVacio } from '../../../shared/tipos'
import { ErrorReceta, type Contexto } from '../receta'
import { recetasDePractica } from './practica'

/** Página falsa: muestra `estado` hasta que se aprieta "Enviar declaración". */
function paginaFalsa(estado: string): { pagina: unknown; clics: string[] } {
  const clics: string[] = []
  let texto = `Estado del período: ${estado}`
  const pagina = {
    goto: async () => undefined,
    getByText: () => ({ first: () => ({ waitFor: async () => undefined }) }),
    locator: () => ({ setInputFiles: async () => undefined, innerText: async () => texto }),
    getByRole: (_rol: string, { name }: { name: string }) => ({
      click: async () => {
        clics.push(name)
        texto = 'Declaración en Proceso\nID: 43\nTrabajadores informados: 3'
      }
    }),
    screenshot: async () => undefined
  }
  return { pagina, clics }
}

function contexto(pagina: unknown, avisos: string[]): Contexto {
  return {
    cliente: { ...clienteVacio(), id: 1, nombre: 'Ferretería Inventada', rut: '76.086.428-5' },
    periodo: '2026-11',
    carpeta: 'C:/clientes/Ferretería Inventada/2026-11/LRE',
    soloProbar: false,
    pagina,
    voyAEnviar: () => avisos.push('voyAEnviar')
  } as Contexto
}

describe('receta de práctica: subir', () => {
  it('si justo antes de enviar el mes ya no dice "Sin Declarar", no envía', async () => {
    const { pagina, clics } = paginaFalsa('Declarado')
    const avisos: string[] = []
    const subida = recetasDePractica('http://127.0.0.1:1').subir.subir(
      contexto(pagina, avisos),
      'C:/clientes/lre.csv'
    )
    await expect(subida).rejects.toBeInstanceOf(ErrorReceta)
    await expect(subida).rejects.toThrow(
      'La DT ya no dice que este mes esté sin declarar, así que no se envió.'
    )
    expect(avisos).toEqual([])
    expect(clics).toEqual([])
  })

  it('con el mes "Sin Declarar" avisa y envía', async () => {
    const { pagina, clics } = paginaFalsa('Sin Declarar')
    const avisos: string[] = []
    const subida = await recetasDePractica('http://127.0.0.1:1').subir.subir(
      contexto(pagina, avisos),
      'C:/clientes/lre.csv'
    )
    expect(avisos).toEqual(['voyAEnviar'])
    expect(clics).toEqual(['Enviar declaración'])
    expect(subida).toMatchObject({ idSitio: '43', trabajadores: 3 })
  })
})
