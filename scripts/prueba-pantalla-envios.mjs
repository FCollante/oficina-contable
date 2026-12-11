// Prueba de la pantalla Envíos contra el sitio de práctica. Abre el programa y Edge de verdad.
// Uso (después de `npx electron-vite build`):
//   node scripts/prueba-pantalla-envios.mjs <carpeta-capturas>                 programa compilado
//   node scripts/prueba-pantalla-envios.mjs <carpeta-capturas> --exe <ruta>    programa empaquetado
//   node scripts/prueba-pantalla-envios.mjs <carpeta-capturas> --sin-practica  sin la variable:
//                                                         "Envíos" no debe aparecer en el menú
// Termina con código 1 si algo no calza.
import { _electron as electron } from 'playwright'
import { existsSync, mkdirSync, mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const argumentos = process.argv.slice(2)
const salida = argumentos[0] && !argumentos[0].startsWith('--') ? argumentos[0] : 'capturas-envios'
const sinPractica = argumentos.includes('--sin-practica')
const exe = argumentos.includes('--exe') ? argumentos[argumentos.indexOf('--exe') + 1] : null
mkdirSync(salida, { recursive: true })

const datos = mkdtempSync(join(tmpdir(), 'oc-envios-pantalla-'))
const env = { ...process.env, OFICINA_CONTABLE_DATOS: datos }
if (sinPractica) delete env.OFICINA_CONTABLE_PRACTICA
else env.OFICINA_CONTABLE_PRACTICA = '1'

const CLAVE = 'clave-de-prueba-123'
const LRE = 'Libro de Remuneraciones cargado'
const EMPRESAS = [
  { nombre: 'Ferretería Inventada', rut: '76.086.428-5', notas: '' },
  { nombre: 'Panadería Sin Libro', rut: '99.999.999-9', notas: '' },
  { nombre: 'Botillería Ya Declarada', rut: '77.777.777-7', notas: 'práctica: ya=1' },
  { nombre: 'Taller Se Cae', rut: '88.888.888-8', notas: 'práctica: cae=1' }
]

let fallas = 0
function revisar(ok, texto) {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${texto}`)
  if (!ok) fallas++
}

const app = await electron.launch(exe ? { executablePath: exe, env } : { args: ['.'], env })
const w = await app.firstWindow()
await w.setViewportSize({ width: 1366, height: 860 }).catch(() => {})
await w.waitForSelector('.menu')
// Las pantallas entran con una animación corta: se espera a que termine antes de la captura.
const foto = async (nombre) => {
  await w.waitForTimeout(700)
  await w.screenshot({ path: join(salida, `${nombre}.png`) })
}

const fila = (nombre) => w.locator('.fila-envio', { hasText: nombre })
const botonMenu = (texto) => w.locator('.menu button', { hasText: texto })

/** Espera a que no haya corrida: vuelve el botón "Enviar N" / "Probar N". */
async function esperarFin(ms = 180_000) {
  await w
    .locator('.barra-herramientas button', { hasText: /^(Enviar|Probar) \d+$/ })
    .waitFor({ timeout: ms })
}

async function pasoDelLre(clienteId) {
  const r = await w.evaluate((id) => window.api.tareasCliente(id), clienteId)
  return r.tareas.find((t) => t.obligacion === 'LRE') ?? null
}

/** Abre la ficha del cliente y dice si el paso del LRE se ve hecho. */
async function lreHechoEnFicha(nombre, captura) {
  await botonMenu('Clientes').click()
  await w.locator('.fila.clic', { hasText: nombre }).click()
  const casilla = w.locator('label.casilla', { hasText: LRE })
  await casilla.waitFor()
  await casilla.scrollIntoViewIfNeeded()
  await foto(captura)
  return ((await casilla.getAttribute('class')) ?? '').includes('hecha')
}

try {
  if (sinPractica) {
    const disponible = await w.evaluate(() => window.api.enviosDisponibles())
    await w.waitForTimeout(1500)
    revisar(disponible === false, 'sin la variable, enviosDisponibles() es false')
    revisar(
      (await botonMenu('Envíos').count()) === 0,
      'sin la variable, "Envíos" no está en el menú'
    )
    await foto('00-menu-sin-envios')
  } else {
    // Cuatro empresas inventadas, una por cada resultado del sitio de práctica.
    const ids = {}
    for (const e of EMPRESAS)
      ids[e.nombre] = await w.evaluate(
        (e) =>
          window.api.guardarCliente({
            nombre: e.nombre,
            rut: e.rut,
            tipo: 'empresa',
            regimen: '',
            rubro: '',
            tieneTrabajadores: true,
            nTrabajadores: 6,
            facturadorElectronico: true,
            servicios: ['remuneraciones'],
            contactoNombre: '',
            whatsapp: '',
            correo: '',
            honorario: 0,
            responsable: '',
            notas: e.notas,
            archivado: false
          }),
        e
      )
    const ferreteria = ids['Ferretería Inventada']

    // ---- Probar sin enviar ----
    await botonMenu('Envíos').click()
    await w.waitForSelector('.fila-envio')
    revisar((await w.locator('.fila-envio').count()) === 4, 'aparecen las 4 empresas')
    await foto('01-envios-lista')
    await w.locator('label.casilla', { hasText: 'Probar sin enviar' }).click()
    await w.locator('button', { hasText: /^Probar 4$/ }).click()
    await w.waitForTimeout(300)
    revisar((await w.locator('.modal').count()) === 0, 'probar no pide confirmación')
    await w.waitForSelector('button:text-is("Cancelar")', { timeout: 10_000 }).catch(() => {})
    await foto('02-probando')
    await esperarFin()
    await foto('03-probado')
    revisar(
      (await fila('Ferretería Inventada').innerText()).includes('Probado sin enviar'),
      'la empresa normal queda "Probado sin enviar"'
    )
    revisar(
      (await fila('Taller Se Cae').innerText()).includes('Probado sin enviar'),
      'la empresa donde el sitio se cae también queda "Probado sin enviar" (no llega a enviar)'
    )
    const textoYa = await fila('Botillería Ya Declarada').innerText()
    revisar(
      textoYa.includes('Probado sin enviar') &&
        textoYa.includes('La DT dice que este mes ya está cargado (Declarado).'),
      'probar un mes ya cargado queda "Probado sin enviar" con lo que dijo la DT'
    )
    revisar(
      (await pasoDelLre(ids['Botillería Ya Declarada']))?.hechoEn === null,
      'probar un mes ya cargado no marca el paso del LRE'
    )
    revisar(
      (await pasoDelLre(ferreteria))?.hechoEn === null,
      'probar no marca el paso del LRE (según el programa)'
    )
    revisar(
      !(await lreHechoEnFicha('Ferretería Inventada', '04-ficha-despues-de-probar')),
      'probar no marca el paso del LRE (en la ficha)'
    )

    // ---- El candado cancela la corrida ----
    await w.evaluate((clave) => window.api.definirBloqueo('', clave), CLAVE)
    await w.reload()
    await w.waitForSelector('.menu')
    await botonMenu('Envíos').click()
    await w.waitForSelector('.fila-envio')
    await w.locator('label.casilla', { hasText: 'Probar sin enviar' }).click()
    const probar = w.locator('.barra-herramientas button', { hasText: /^Probar \d+$/ })
    const nProbar = Number((await probar.innerText()).split(' ')[1])
    await probar.click()
    // Se bloquea con una empresa en curso: esa termina y las demás no empiezan.
    // (Se mira seguido y directo al programa: una empresa de práctica dura menos de un segundo.)
    for (let i = 0; i < 600; i++) {
      const a = await w.evaluate(() => window.api.avanceEnvios())
      if (a.envios.some((e) => e.estado !== 'en_espera')) break
      await w.waitForTimeout(100)
    }
    await w.locator('button[title="Bloquear el programa"]').click()
    await w.waitForSelector('.encima .bloqueo')
    await foto('05-bloqueado-durante-corrida')
    await w.waitForTimeout(15_000) // la empresa en curso termina sola
    await w.fill('.encima input[type=password]', CLAVE)
    await w.keyboard.press('Enter')
    await w.waitForSelector('.encima', { state: 'detached' })
    await esperarFin()
    await foto('06-cancelado-con-candado')
    const canceladas = await w.locator('.fila-envio', { hasText: 'Cancelaste el envío.' }).count()
    revisar(
      nProbar >= 2 && canceladas === nProbar - 1,
      `el candado cancela: ${canceladas} de ${nProbar} quedaron "Cancelaste el envío."`
    )

    // ---- Envío de verdad (al sitio de práctica) ----
    await w.locator('label.casilla', { hasText: 'Probar sin enviar' }).click()
    const enviar = w.locator('.barra-herramientas button', { hasText: /^Enviar \d+$/ })
    const nEnviar = Number((await enviar.innerText()).split(' ')[1])
    await enviar.click()
    await w.waitForSelector('.modal')
    const texto = await w.locator('.modal p').innerText()
    const esperado = `Se va a enviar el LRE de noviembre 2026 de ${nEnviar} empresas a la Dirección del Trabajo. Cada envío es una declaración.`
    revisar(texto === esperado, `confirmación con el texto exacto: "${texto}"`)
    revisar(
      (await w.locator('.modal button', { hasText: /^Volver$/ }).count()) === 1,
      'la confirmación tiene "Volver"'
    )
    await foto('07-confirmar')
    await w.locator('.modal button', { hasText: /^Enviar$/ }).click()
    await w.waitForSelector('button:text-is("Cancelar")', { timeout: 10_000 }).catch(() => {})
    await foto('08-enviando')
    await esperarFin()
    await foto('09-resultado')

    const texto1 = await fila('Ferretería Inventada').innerText()
    revisar(texto1.includes('Enviado'), 'la empresa normal queda "Enviado"')
    revisar(
      texto1.includes('El archivo trae 3 trabajadores; la ficha dice 6.'),
      'avisa que el archivo trae otra cantidad de trabajadores que la ficha'
    )
    const texto2 = await fila('Panadería Sin Libro').innerText()
    revisar(
      texto2.includes('Detenido') &&
        texto2.includes('El programa de remuneraciones no tiene el libro de este mes.'),
      'la empresa sin libro queda "Detenido" con su motivo'
    )
    revisar(
      (await fila('Panadería Sin Libro').locator('button', { hasText: 'Reintentar' }).count()) ===
        1,
      'la detenida tiene "Reintentar"'
    )
    revisar(
      (await fila('Botillería Ya Declarada').innerText()).includes('Ya estaba cargado'),
      'la empresa ya declarada queda "Ya estaba cargado"'
    )
    const texto4 = await fila('Taller Se Cae').innerText()
    revisar(
      texto4.includes('Revisar en la DT') &&
        texto4.includes('Entra a Mi DT y mira si este mes quedó cargado antes de hacer nada más.'),
      'la empresa donde el sitio se cae queda "Revisar en la DT" con el aviso'
    )
    revisar(
      (await w.locator('.fila-envio').first().innerText()).includes('Taller Se Cae'),
      'la fila "revisar" va primero'
    )
    revisar((await w.locator('.fila-envio.revisar').count()) === 1, 'la fila "revisar" va en rojo')

    // "Ver comprobante" sin abrir el visor de Windows: se anota qué ruta pidió abrir.
    await app.evaluate(({ shell }) => {
      globalThis.rutaAbierta = null
      shell.openPath = async (ruta) => {
        globalThis.rutaAbierta = ruta
        return ''
      }
    })
    const ver = fila('Ferretería Inventada').locator('button', { hasText: 'Ver comprobante' })
    revisar((await ver.count()) === 1, 'la enviada tiene "Ver comprobante"')
    if ((await ver.count()) === 1) {
      await ver.click()
      await w.waitForTimeout(500)
      const ruta = await app.evaluate(() => globalThis.rutaAbierta)
      revisar(
        typeof ruta === 'string' && ruta.endsWith('.png') && existsSync(ruta),
        `"Ver comprobante" abre la captura guardada: ${ruta}`
      )
      revisar(
        typeof ruta === 'string' && /[\\/]2026-11[\\/]LRE[\\/]/.test(ruta),
        'la captura quedó en <carpeta del cliente>\\2026-11\\LRE'
      )
    }

    revisar((await pasoDelLre(ferreteria))?.hechoEn !== null, 'el envío marca el paso del LRE')
    revisar(
      await lreHechoEnFicha('Ferretería Inventada', '10-ficha-lre-hecho'),
      'el paso "Libro de Remuneraciones cargado" se ve hecho en la ficha'
    )

    // ---- Bloqueo automático: no se bloquea mientras corre; después sí ----
    // Reloj falso en la ventana para no esperar los 10 minutos de verdad.
    await w.clock.install()
    await w.reload()
    await w.waitForSelector('.menu')
    await botonMenu('Envíos').click()
    await w.waitForSelector('.fila-envio')
    await w.locator('label.casilla', { hasText: 'Probar sin enviar' }).click()
    await fila('Panadería Sin Libro').locator('button', { hasText: 'Reintentar' }).click()
    await w.waitForSelector('button:text-is("Cancelar")')
    await w.clock.fastForward('10:30')
    await w.waitForTimeout(1500)
    revisar(
      (await w.locator('.encima').count()) === 0,
      'pasados 10 minutos sin uso, no se bloquea mientras corre un envío'
    )
    for (let i = 0; i < 600; i++) {
      if (!(await w.evaluate(() => window.api.avanceEnvios())).corriendo) break
      await w.waitForTimeout(100)
    }
    await w.clock.fastForward('10:30')
    const bloqueado = await w
      .waitForSelector('.encima .bloqueo', { timeout: 10_000 })
      .then(() => true)
      .catch(() => false)
    revisar(bloqueado, 'terminada la corrida, a los 10 minutos sin uso sí se bloquea')
    await foto('12-bloqueo-automatico-despues')
    if (bloqueado) {
      await w.fill('.encima input[type=password]', CLAVE)
      await w.keyboard.press('Enter')
      await w.waitForSelector('.encima', { state: 'detached' })
    }

    // ---- Ajustes: claves de la oficina ----
    await botonMenu('Ajustes').click()
    const claves = w.locator('h2', { hasText: 'Claves de la oficina' })
    await claves.waitFor()
    await claves.scrollIntoViewIfNeeded()
    await foto('11-ajustes-claves-oficina')
  }
} catch (e) {
  console.error('Se cortó la prueba:', e.message)
  await foto('error').catch(() => {})
  fallas++
} finally {
  await app.close().catch(() => {})
}

console.log(
  fallas === 0 ? `Todo bien. Capturas en ${salida}` : `${fallas} falla(s). Capturas en ${salida}`
)
process.exit(fallas === 0 ? 0 : 1)
