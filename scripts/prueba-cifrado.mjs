// Prueba de punta a punta del cifrado: pone clave, cierra, revisa el archivo en disco y vuelve a entrar.
// Uso: node scripts/prueba-cifrado.mjs [ruta-al-exe] [carpeta-capturas]
import { _electron as electron } from 'playwright'
import { mkdtempSync, readFileSync, readdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const exe = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null
const capturas = process.argv[3] ?? null
const datos = mkdtempSync(join(tmpdir(), 'oc-cifrado-'))
const CLAVE = 'gato verde 2026'
const NOMBRE = 'Cliente Ultrasecreto SpA'

async function abrir() {
  const app = await electron.launch({
    ...(exe ? { executablePath: exe, args: [] } : { args: ['.'] }),
    env: { ...process.env, OFICINA_CONTABLE_DATOS: datos }
  })
  const w = await app.firstWindow()
  await w.setViewportSize({ width: 1366, height: 768 }).catch(() => {})
  await w.waitForTimeout(1500)
  return { app, w }
}
const foto = async (w, nombre) =>
  capturas && w.screenshot({ path: join(capturas, `${nombre}.png`) })
function exigir(condicion, mensaje) {
  if (!condicion) throw new Error(`FALLÓ: ${mensaje}`)
  console.log(`OK: ${mensaje}`)
}
const archivos = () => {
  const lista = [join(datos, 'datos.sqlite')]
  const respaldos = join(datos, 'Documentos', 'Oficina Contable - Respaldos')
  for (const n of readdirSync(respaldos)) lista.push(join(respaldos, n))
  return lista
}
const contiene = (ruta, texto) => readFileSync(ruta).includes(Buffer.from(texto))

// 1. Sin clave: se crea un cliente y los archivos se pueden leer.
let { app, w } = await abrir()
await w.evaluate(
  (nombre) =>
    window.api.guardarCliente({
      nombre,
      rut: '',
      tipo: 'empresa',
      regimen: '',
      rubro: '',
      tieneTrabajadores: false,
      nTrabajadores: 0,
      facturadorElectronico: true,
      servicios: ['contabilidad'],
      contactoNombre: '',
      whatsapp: '',
      correo: '',
      honorario: 50000,
      responsable: '',
      notas: '',
      archivado: false
    }),
  NOMBRE
)
await w.evaluate(() => window.api.respaldarAhora())
exigir(
  archivos().every((a) => contiene(a, NOMBRE)),
  'sin clave, el nombre del cliente se lee en el archivo y en el respaldo'
)
await foto(w, '40-franja-sin-clave')

// 2. Se pone la clave desde Ajustes.
await w.click('.franja-clave >> text=Poner clave')
await w.waitForTimeout(400)
const tarjeta = w.locator('#clave-del-programa')
await tarjeta.locator('input >> nth=0').fill(CLAVE)
await tarjeta.locator('input >> nth=1').fill(CLAVE)
await tarjeta.locator('text=Poner clave y cifrar').click()
await w.waitForSelector('.codigo-recuperacion')
const codigo = (await w.textContent('.codigo-recuperacion')).trim()
await w.waitForTimeout(300)
await foto(w, '41-codigo-recuperacion')
await w.click('.modal .casilla input')
await w.click('.modal >> text=Continuar')
exigir(/^[A-Z2-9-]{29}$/.test(codigo), 'se muestra un código de recuperación')
exigir(
  archivos().every((a) => !contiene(a, NOMBRE) && !contiene(a, 'SQLite format')),
  'con clave, ni el archivo de datos ni el respaldo anterior dejan leer nada'
)
await app.close()
exigir(
  archivos().every((a) => !contiene(a, NOMBRE) && !contiene(a, 'SQLite format')),
  'después de cerrar (con su respaldo de cierre) todo sigue cifrado'
)
// Ningún archivo de la carpeta del programa (ni temporales ni registro) deja leer el nombre.
const conNombre = readdirSync(datos, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => join(e.parentPath, e.name))
  .filter((ruta) => {
    try {
      return contiene(ruta, NOMBRE)
    } catch {
      return false
    }
  })
exigir(
  conNombre.length === 0,
  `no queda ningún archivo con el nombre a la vista ${conNombre.join(', ')}`
)

// 3. Al abrir pide la clave y sin ella no entrega nada.
;({ app, w } = await abrir())
await w.waitForSelector('.bloqueo input')
await foto(w, '42-pide-clave')
const sinClave = await w.evaluate(() =>
  window.api.listarClientes().then(
    () => 'ENTREGÓ DATOS',
    (e) => e.message
  )
)
exigir(sinClave === 'El programa está bloqueado.', 'sin la clave no se pueden pedir los clientes')
await w.fill('.bloqueo input', 'clave equivocada')
await w.click('.bloqueo button[type=submit]')
await w.waitForSelector('.bloqueo .aviso.error')
exigir(true, 'una clave equivocada no entra')
await w.fill('.bloqueo input', CLAVE)
await w.click('.bloqueo button[type=submit]')
await w.waitForSelector('.menu')
const clientes = await w.evaluate(() => window.api.listarClientes())
exigir(
  clientes.some((c) => c.nombre === NOMBRE),
  'con la clave correcta el cliente sigue ahí'
)
await app.close()

// 4. Con el código de recuperación se entra y se pone clave nueva.
;({ app, w } = await abrir())
await w.click('text=Olvidé mi clave')
await w.fill('.bloqueo input', codigo.toLowerCase())
await w.click('.bloqueo button[type=submit]')
await w.waitForSelector('text=Guardar clave nueva')
await foto(w, '43-clave-nueva')
await w.fill('.bloqueo input >> nth=0', 'clave nueva 77')
await w.fill('.bloqueo input >> nth=1', 'clave nueva 77')
await w.click('text=Guardar clave nueva')
await w.waitForSelector('.codigo-recuperacion')
const codigo2 = (await w.textContent('.codigo-recuperacion')).trim()
exigir(codigo2 !== codigo, 'al entrar con el código se entrega un código nuevo')
await w.click('.modal .casilla input')
await w.click('.modal >> text=Continuar')
await w.waitForSelector('.menu')
await app.close()
;({ app, w } = await abrir())
await w.fill('.bloqueo input', CLAVE)
await w.click('.bloqueo button[type=submit]')
await w.waitForSelector('.bloqueo .aviso.error')
exigir(true, 'la clave antigua ya no sirve')
await w.fill('.bloqueo input', 'clave nueva 77')
await w.click('.bloqueo button[type=submit]')
await w.waitForSelector('.menu')
exigir(true, 'la clave nueva abre')

// 5. Bloquear a mano tapa la pantalla y vuelve a pedir la clave.
await w.click('[aria-label="Bloquear el programa"]')
await w.waitForSelector('.bloqueo input')
await foto(w, '44-bloqueado-a-mano')
await w.fill('.bloqueo input', 'clave nueva 77')
await w.click('.bloqueo button[type=submit]')
await w.waitForSelector('.bloqueo', { state: 'detached' })
exigir(true, 'bloquear y desbloquear en medio del trabajo funciona')
await app.close()
console.log('listo')
