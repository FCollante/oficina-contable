// Abre el programa compilado con datos de prueba y saca capturas de pantalla.
// Uso: node scripts/capturas.mjs <carpeta-salida> [paso...]
import { _electron as electron } from 'playwright'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import ExcelJS from 'exceljs'

const salida = process.argv[2] ?? 'capturas'
const datos = mkdtempSync(join(tmpdir(), 'oc-prueba-'))
const app = await electron.launch({
  args: ['.'],
  env: { ...process.env, OFICINA_CONTABLE_DATOS: datos }
})
const w = await app.firstWindow()
const [ancho, alto] = (process.env.TAMANO ?? '1366x800').split('x').map(Number)
await w.setViewportSize({ width: ancho, height: alto }).catch(() => {})
await w.waitForTimeout(1200)
const foto = async (nombre) => w.screenshot({ path: join(salida, `${nombre}.png`) })

async function excelDePrueba() {
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet('Clientes')
  hoja.addRow(['Razón Social', 'R.U.T.', 'E-mail', 'Celular', 'Mensualidad', 'N° trabajadores'])
  const filas = [
    ['Bodega Sur Ltda.', '76.086.428-5', 'bodega@sur.cl', '+56 9 8888 1111', 90000, 2],
    ['Panadería La Espiga SpA', '77.123.456-K', 'espiga@pan.cl', '', 70000, 7],
    ['María González', '11.111.111-1', '', '+56 9 7777 2222', 35000, 0],
    ['Transportes Andes SpA', '12.345.678-9', '', '', 120000, 12],
    ['', '10.000.013-K', '', '', '', ''],
    ['Clínica Dental Sonrisa', '76.543.210-3', 'sonrisa@dental.cl', '', 110000, 5]
  ]
  for (const f of filas) hoja.addRow(f)
  const ruta = join(datos, 'clientes.xlsx')
  await libro.xlsx.writeFile(ruta)
  return ruta
}

const pasos = {
  async importar() {
    const ruta = await excelDePrueba()
    await app.evaluate(({ dialog }, ruta) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [ruta] })
    }, ruta)
    await w.click('.menu button:has-text("Clientes")')
    await w.click('text=Importar desde Excel')
    await w.waitForTimeout(300)
    await foto('10-importar-paso1')
    await w.click('text=Elegir archivo Excel')
    await w.waitForTimeout(600)
    await foto('11-importar-paso2')
    await w.click('text=Siguiente: revisar clientes')
    await w.waitForTimeout(400)
    await foto('12-importar-paso3')
    await w.click('button:has-text("Agregar")')
    await w.waitForTimeout(1800)
    await foto('13-clientes-importados')
  },
  async clientes() {
    await w.click('.menu button:has-text("Clientes")')
    await w.waitForTimeout(300)
    await foto('01-clientes-vacio')
    await w.click('text=+ Agregar cliente')
    await w.fill('.campo input >> nth=0', 'Ferretería López SpA')
    await w.fill('input[placeholder="12.345.678-9"]', '771234569')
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
    const botones = await w.$$('text=Ver pasos')
    if (botones[0]) await botones[0].click()
    await w.waitForTimeout(300)
    await foto('05b-hoy-abierto')
  },
  async ajustes() {
    await w.click('.menu button:has-text("Ajustes")')
    await w.waitForTimeout(500)
    await foto('06-ajustes')
    await w.click('text=Respaldar ahora')
    await w.waitForTimeout(400)
    await w.mouse.wheel(0, 600)
    await foto('06b-ajustes-respaldos')
  },
  async nuevas() {
    await w.click('.menu button:has-text("Cobranza")')
    await w.waitForTimeout(500)
    await w.click('text=Marcar pagado >> nth=0')
    await w.waitForTimeout(400)
    await foto('20-cobranza')
    await w.click('.menu button:has-text("Calendario")')
    await w.waitForTimeout(500)
    await foto('21-calendario')
    await w.click('.menu button:has-text("Herramientas")')
    await w.waitForTimeout(6000)
    await w.fill('.campo input >> nth=0', '100000')
    await foto('22-herramientas')
    await w.click('.menu button:has-text("Hoy")')
    await w.fill('.nuevo-recordatorio input[type=text]', 'Llamar a la notaría')
    await w.click('text=Anotar')
    await w.waitForTimeout(300)
    await w.fill('.buscador.global input', 'bod')
    await w.waitForTimeout(300)
    await foto('23-hoy-buscador')
    await w.keyboard.press('Escape')
  },
  async extras() {
    await w.click('.menu button:has-text("Clientes")')
    await w.waitForTimeout(300)
    await w.click('.fila.clic >> nth=0')
    await w.waitForTimeout(500)
    await w.locator('text=Documentos e historial').scrollIntoViewIfNeeded()
    await w.waitForTimeout(300)
    await foto('30-ficha-historial')
    await w.click('.menu button:has-text("Cobranza")')
    await w.waitForTimeout(400)
    await w.click('text=Reajustar honorarios')
    await w.fill('.modal input', '4,5')
    await foto('31-reajuste')
    await w.click('text=Aplicar reajuste')
    await w.waitForTimeout(400)
    await foto('32-reajuste-listo')
    await w.click('.menu button:has-text("Ajustes")')
    await w.waitForTimeout(400)
    const tarjeta = w.locator('.tarjeta:has-text("Clave para abrir el programa")')
    await tarjeta.locator('input >> nth=0').fill('clave123')
    await tarjeta.locator('input >> nth=1').fill('clave123')
    await tarjeta.locator('text=Poner clave').click()
    await w.waitForTimeout(400)
    await tarjeta.scrollIntoViewIfNeeded()
    await foto('33-ajustes-clave')
    await w.click('[aria-label="Bloquear el programa"]')
    await w.waitForTimeout(500)
    await w.fill('.bloqueo input', 'mala')
    await w.click('.bloqueo button[type=submit]')
    await w.waitForTimeout(1200)
    await foto('34-bloqueo-error')
    const bloqueado = await w.evaluate(() =>
      window.api.listarClientes().then(
        () => 'ABIERTO',
        (e) => e.message
      )
    )
    console.log('Con el programa bloqueado, pedir clientes responde:', bloqueado)
    await w.fill('.bloqueo input', 'clave123')
    await w.click('.bloqueo button[type=submit]')
    await w.waitForTimeout(600)
    await foto('35-desbloqueado')
    // Deja el programa sin clave para los pasos siguientes
    await w.click('.menu button:has-text("Ajustes")')
    await w.waitForTimeout(300)
    await tarjeta.locator('input >> nth=0').fill('clave123')
    await tarjeta.locator('text=Quitar la clave').click()
    await w.waitForTimeout(300)
  },
  async singuardar() {
    await w.click('.menu button:has-text("Clientes")')
    await w.waitForTimeout(300)
    await w.click('.fila.clic >> nth=0')
    await w.waitForTimeout(400)
    await w.fill('.campo input >> nth=0', 'Nombre cambiado')
    await w.click('.menu button:has-text("Hoy")')
    await w.waitForTimeout(300)
    await foto('07-cambios-sin-guardar')
    await w.click('text=Cancelar')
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
