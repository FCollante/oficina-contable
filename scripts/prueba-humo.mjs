// Prueba de humo del programa empaquetado: crea un cliente, cierra, reabre y revisa que siga ahí.
// Uso: node scripts/prueba-humo.mjs release/win-unpacked/OficinaContable.exe
import { _electron as electron } from 'playwright'
import { mkdtempSync, existsSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const exe = process.argv[2]
const datos = mkdtempSync(join(tmpdir(), 'oc-humo-'))
const env = { ...process.env, OFICINA_CONTABLE_DATOS: datos }

async function abrir() {
  const app = await electron.launch({ executablePath: exe, env })
  const w = await app.firstWindow()
  await w.waitForSelector('.menu')
  return { app, w }
}

let { app, w } = await abrir()
await w.click('.menu button:has-text("Clientes")')
await w.click('text=+ Agregar cliente')
await w.fill('.campo input >> nth=0', 'Cliente de Prueba')
await w.click('text=Guardar cliente')
await w.waitForSelector('text=Tareas pendientes y del mes')
await app.close()

;({ app, w } = await abrir())
await w.click('.menu button:has-text("Clientes")')
const ok = await w.waitForSelector('text=Cliente de Prueba', { timeout: 5000 }).then(
  () => true,
  () => false
)
const respaldo = existsSync(join(datos, 'Documentos', 'Oficina Contable - Respaldos'))
await app.close()
console.log(ok ? 'OK: el cliente sigue ahí después de reabrir' : 'FALLA: el cliente no aparece')
console.log(respaldo ? 'OK: respaldo automático creado' : 'FALLA: no hay respaldo')

// Se daña el archivo de datos: debe recuperarse solo desde el respaldo.
writeFileSync(join(datos, 'datos.sqlite'), Buffer.alloc(4096))
;({ app, w } = await abrir())
await w.click('.menu button:has-text("Clientes")')
const recuperado = await w.waitForSelector('text=Cliente de Prueba', { timeout: 5000 }).then(
  () => true,
  () => false
)
await app.close()
console.log(recuperado ? 'OK: se recuperó solo tras dañar el archivo' : 'FALLA: no se recuperó')
process.exit(ok && respaldo && recuperado ? 0 : 1)
