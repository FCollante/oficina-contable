// Prueba de carga: mete muchos clientes de mentira y mide cuánto demora cada pantalla.
// Uso: node scripts/carga.mjs <carpeta-salida> [cantidad]
import { _electron as electron } from 'playwright'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const salida = process.argv[2] ?? 'capturas'
const cantidad = Number(process.argv[3] ?? 300)
const datos = mkdtempSync(join(tmpdir(), 'oc-carga-'))
const app = await electron.launch({
  args: ['.'],
  env: { ...process.env, OFICINA_CONTABLE_DATOS: datos }
})
const w = await app.firstWindow()
const [ancho, alto] = (process.env.TAMANO ?? '1920x1080').split('x').map(Number)
await w.setViewportSize({ width: ancho, height: alto }).catch(() => {})
await w.waitForTimeout(1200)

function rut(n) {
  let suma = 0
  let factor = 2
  for (const d of String(n).split('').reverse()) {
    suma += Number(d) * factor
    factor = factor === 7 ? 2 : factor + 1
  }
  const dv = 11 - (suma % 11)
  return `${n}-${dv === 11 ? '0' : dv === 10 ? 'K' : dv}`
}

const RUBROS = ['Ferretería', 'Transportes', 'Panadería', 'Constructora', 'Clínica', 'Minimarket']
const clientes = Array.from({ length: cantidad }, (_, i) => ({
  nombre: `${RUBROS[i % RUBROS.length]} ${['Sur', 'Norte', 'Andes', 'Central'][i % 4]} ${i + 1} SpA`,
  rut: rut(76000000 + i * 37),
  tipo: i % 5 === 0 ? 'persona_giro' : 'empresa',
  regimen: '',
  rubro: RUBROS[i % RUBROS.length],
  tieneTrabajadores: i % 2 === 0,
  nTrabajadores: i % 2 === 0 ? (i % 9) + 1 : 0,
  facturadorElectronico: i % 7 !== 0,
  servicios: i % 2 === 0 ? ['contabilidad', 'remuneraciones', 'renta'] : ['contabilidad', 'renta'],
  contactoNombre: '',
  whatsapp: '',
  correo: '',
  honorario: 40000 + (i % 10) * 10000,
  responsable: '',
  notas: '',
  archivado: false
}))

const medir = async (nombre, fn) => {
  const t = Date.now()
  await fn()
  console.log(`${nombre}: ${Date.now() - t} ms`)
}

await medir(`importar ${cantidad} clientes`, () =>
  w.evaluate((lista) => window.api.importarClientes(lista), clientes)
)
for (const metodo of ['panelHoy', 'listarClientes', 'recordatorios']) {
  await medir(`${metodo} (primera vez)`, () => w.evaluate((m) => window.api[m](), metodo))
  await medir(`${metodo} (segunda vez)`, () => w.evaluate((m) => window.api[m](), metodo))
}
await medir('cobranza del mes', () =>
  w.evaluate(() => {
    const d = new Date()
    return window.api.cobranza(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  })
)
await medir('marcar una tarea', () =>
  w.evaluate(async () => {
    const p = await window.api.panelHoy()
    await window.api.marcarTarea(p.filas[0].tareas[0].id, true)
  })
)

const foto = async (nombre) => w.screenshot({ path: join(salida, `${nombre}.png`) })
for (const [boton, nombre] of [
  ['Clientes', 'carga-clientes'],
  ['Hoy', 'carga-hoy'],
  ['Cobranza', 'carga-cobranza'],
  ['Calendario', 'carga-calendario']
]) {
  await medir(`abrir pantalla ${boton}`, async () => {
    await w.click(`.menu button:has-text("${boton}")`)
    await w.waitForSelector('.fila, .calendario', { timeout: 20000 })
  })
  await w.waitForTimeout(900)
  await foto(nombre)
}
await w.click('.menu button:has-text("Hoy")')
await w.waitForTimeout(600)
await medir('escribir en el buscador de Hoy', async () => {
  await w.fill('.barra-herramientas input', 'andes 3')
  await w.waitForTimeout(50)
})
await foto('carga-hoy-buscado')
await w.fill('.barra-herramientas input', '')
await w.selectOption('.eleccion select', { index: 3 })
await w.waitForTimeout(400)
await foto('carga-hoy-un-paso')
await medir('marcar 5 clientes en el paso elegido', async () => {
  for (let i = 0; i < 5; i++) {
    await w.click('.lista .fila button:has-text("Marcar hecho") >> nth=0')
    await w.waitForTimeout(40)
  }
})
await w.waitForTimeout(500)
await foto('carga-hoy-un-paso-marcados')
await w.selectOption('.eleccion select', { index: 0 })
await w.click('.proximos li >> nth=1')
await w.waitForTimeout(400)
await foto('carga-hoy-un-vencimiento')
const { statSync } = await import('fs')
console.log(
  'tamaño del archivo de datos:',
  Math.round(statSync(join(datos, 'datos.sqlite')).size / 1024),
  'KB'
)
await app.close()
