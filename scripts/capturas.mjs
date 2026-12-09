// Abre el programa compilado con datos de prueba y saca capturas de pantalla.
// Uso: node scripts/capturas.mjs <carpeta-salida> [paso...]
import { _electron as electron } from 'playwright'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const salida = process.argv[2] ?? 'capturas'
const datos = mkdtempSync(join(tmpdir(), 'oc-prueba-'))
const app = await electron.launch({ args: ['.'], env: { ...process.env, OFICINA_CONTABLE_DATOS: datos } })
const w = await app.firstWindow()
await w.setViewportSize({ width: 1366, height: 800 }).catch(() => {})
await w.waitForTimeout(1200)
const foto = async (nombre) => w.screenshot({ path: join(salida, `${nombre}.png`) })

const pasos = {
  async clientes() {
    await w.click('.menu button:has-text("Clientes")')
    await w.waitForTimeout(300)
    await foto('01-clientes-vacio')
    await w.click('text=+ Agregar cliente')
    await w.fill('input >> nth=0', 'Ferretería López SpA')
    await w.fill('input[placeholder="12.345.678-9"]', '760864285')
    await w.press('input[placeholder="12.345.678-9"]', 'Tab')
    await w.click('text=Tiene trabajadores contratados')
    await w.fill('input[type=number] >> nth=1', '6')
    await w.click('text=Remuneraciones')
    await w.click('text=Guardar cliente')
    await w.waitForTimeout(600)
    await foto('02-ficha-guardada')
    await w.click('text=Documentos recibidos')
    await w.waitForTimeout(300)
    await w.click('text=+ Agregar clave')
    await w.fill('input[type=password]', 'secreto123')
    await w.click('text=Guardar clave')
    await w.waitForTimeout(400)
    await w.click('td button:text-is("Ver")')
    await w.waitForTimeout(300)
    await w.mouse.wheel(0, 3000)
    await foto('03-ficha-claves')
    await w.click('text=← Volver a clientes')
    await w.waitForTimeout(300)
    await foto('04-clientes-lista')
  },
  async hoy() {
    await w.click('.menu button:has-text("Hoy")')
    await w.waitForTimeout(500)
    await foto('05-hoy')
  },
  async ajustes() {
    await w.click('.menu button:has-text("Ajustes")')
    await w.waitForTimeout(500)
    await foto('06-ajustes')
  }
}

const elegidos = process.argv.slice(3)
for (const [nombre, paso] of Object.entries(pasos)) {
  if (elegidos.length && !elegidos.includes(nombre)) continue
  try {
    await paso()
  } catch (e) {
    console.error(`Paso ${nombre} falló:`, e.message)
    await foto(`error-${nombre}`)
  }
}
await app.close()
console.log('listo', salida)
