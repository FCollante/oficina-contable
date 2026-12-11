# Envíos automáticos, parte 1: base común y LRE sin las recetas reales — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar construido y probado todo lo que el envío del LRE necesita y que no depende de ver KAME ni Mi DT: revisión del archivo, registro, cola, motor de navegador, claves de la oficina y la pantalla Envíos, funcionando de punta a punta contra un sitio de práctica local.

**Architecture:** La cola (`src/main/envios/cola.ts`) recorre empresas una a una y llama a dos recetas con interfaz fija: una que exporta el archivo (KAME) y otra que lo sube (DT). Las recetas reciben una página de Edge manejada con `playwright-core`. En esta parte solo existen recetas de práctica contra páginas HTML locales; las reales son la parte 2 y se enchufan en la misma interfaz. La pantalla consulta el avance por IPC cada segundo.

**Tech Stack:** Electron 44, React 19, TypeScript, sql.js, vitest, `playwright-core` (canal `msedge`).

**Spec:** `docs/superpowers/specs/2026-12-10-envios-automaticos-design.md` (leer completo; la sección 6 corrige a la 5).

## Global Constraints

- Un envío parte solo de un botón que ella aprieta. Nada corre por horario.
- Si algo no calza, esa empresa no se envía: queda `detenido` con motivo en palabras y se sigue con la siguiente.
- Nunca se marca `enviado` sin comprobante guardado (ID del sitio + captura).
- Resultado `revisar` cuando se apretó enviar y no se obtuvo comprobante. Nunca se reintenta solo.
- Solo se sube si el sitio dice que el mes está sin declarar.
- El programa no paga. Con el SII, solo lectura.
- Las claves no salen del computador ni quedan en texto legible: se guardan con `cifrar` de `src/main/claves.ts`.
- Ningún dato real de clientes en el repositorio: los archivos de prueba usan RUT y nombres inventados.
- Textos de pantalla y motivos en español, en palabras de ella, sin jerga ("KAME no mostró el botón Exportar").
- Nombres de archivos, funciones y tablas en español, como el resto del código.
- **La pantalla Envíos no aparece en el programa instalado en esta parte.** Solo se muestra con la variable de entorno `OFICINA_CONTABLE_PRACTICA=1`. Se abre a la usuaria en la parte 2, cuando existan las recetas reales.
- Supuesto a confirmar con un archivo real de KAME: la columna del RUT del trabajador se reconoce por el código `(1101)` en su encabezado.

## Review Focus

1. Archivo LRE guardado en Latin-1 (con ñ y tildes en los encabezados) o con BOM: debe leerse igual que uno en UTF-8. → prueba en Tarea 1.
2. Archivo LRE con líneas en blanco al final o con `\r\n`: no cuentan como trabajadores ni como error. → prueba en Tarea 1.
3. El programa se cierra o se corta la luz con una empresa `en_curso`: al abrir de nuevo, esa empresa no puede quedar `en_curso` para siempre ni reintentarse sola. → prueba en Tarea 3 (`cerrarHuerfanos`).
4. Ella aprieta Enviar dos veces, o abre Envíos mientras ya hay una corrida: no puede haber dos corridas a la vez. → prueba en Tarea 4.
5. Empresa sin RUT en la ficha, o cliente archivado después de armar la lista: se detiene con motivo, no rompe la corrida. → prueba en Tarea 4.

---

### Task 1: Revisión del archivo LRE

**Files:**
- Create: `src/shared/lre.ts`
- Test: `src/shared/lre.test.ts`

**Interfaces:**
- Consumes: `validarRut(rut: string): boolean` de `src/shared/rut.ts`.
- Produces:
  ```ts
  export interface RevisionLre { ok: boolean; trabajadores: number; errores: string[] }
  /** Lee los bytes del archivo: quita BOM, prueba UTF-8 y si no es válido usa Latin-1. */
  export function leerTextoLre(bytes: Uint8Array): string
  export function revisarLre(texto: string): RevisionLre
  ```

Reglas de `revisarLre` (cada una produce un error en palabras, con número de fila cuando aplica; `ok` es `errores.length === 0`):
- Separador `;`. Si la primera línea no tiene `;` y sí tiene `,`: "El archivo viene separado por comas; la DT pide punto y coma."
- La primera línea es de encabezados. Cada encabezado termina en un código de 4 dígitos entre paréntesis. Si ninguno lo trae: "El archivo no tiene la fila de nombres de columna."
- Tiene que existir una columna con código `(1101)`.
- Cada fila tiene tantos datos como encabezados.
- Ningún dato pasa de 40 caracteres.
- RUT del trabajador: forma `^\d{7,8}-[\dkK]$` y `validarRut` verdadero.
- Columnas con código 2000 o mayor (haberes, descuentos, aportes, totales): vacío o `^\d+$`.
- Al menos un trabajador.
- Líneas vacías y `\r` se ignoran. `trabajadores` = filas de datos.
- Como mucho 20 errores; si hay más, el último dice "y N más".

- [ ] **Step 1: Write the failing tests**

```ts
const ENC = 'Rut trabajador(1101);Fecha inicio contrato(1102);Sueldo(2101);Total haberes(5210)'
const bien = `${ENC}\n11111111-1;01/03/2020;850000;850000\n22222222-2;15/07/2022;600000;600000\n`

it('acepta un archivo bien formado', () => {
  expect(revisarLre(bien)).toEqual({ ok: true, trabajadores: 2, errores: [] })
})
it('ignora \\r\\n y líneas en blanco al final', () => {
  expect(revisarLre(bien.replace(/\n/g, '\r\n') + '\r\n\r\n').trabajadores).toBe(2)
})
it('rechaza separado por comas', () => {
  expect(revisarLre(bien.replace(/;/g, ',')).errores[0]).toMatch(/punto y coma/)
})
it('rechaza sin fila de encabezados', () => {
  expect(revisarLre('11111111-1;01/03/2020;850000;850000\n').ok).toBe(false)
})
it('rechaza un RUT con dígito verificador malo, diciendo la fila', () => {
  const r = revisarLre(`${ENC}\n11111111-2;01/03/2020;850000;850000\n`)
  expect(r.ok).toBe(false)
  expect(r.errores[0]).toMatch(/fila 2/i)
})
it('rechaza un RUT con puntos o sin guion', () => {
  expect(revisarLre(`${ENC}\n11.111.111-1;01/03/2020;1;1\n`).ok).toBe(false)
  expect(revisarLre(`${ENC}\n111111111;01/03/2020;1;1\n`).ok).toBe(false)
})
it('rechaza montos con decimales, negativos o con puntos', () => {
  for (const m of ['850000,5', '-1', '850.000'])
    expect(revisarLre(`${ENC}\n11111111-1;01/03/2020;${m};1\n`).ok).toBe(false)
})
it('acepta montos vacíos', () => {
  expect(revisarLre(`${ENC}\n11111111-1;01/03/2020;;1\n`).ok).toBe(true)
})
it('rechaza filas con distinta cantidad de datos', () => {
  expect(revisarLre(`${ENC}\n11111111-1;01/03/2020;1\n`).ok).toBe(false)
})
it('rechaza un archivo sin trabajadores', () => {
  expect(revisarLre(`${ENC}\n`).ok).toBe(false)
})
it('corta en 20 errores y dice cuántos más hay', () => {
  const filas = Array.from({ length: 30 }, () => '1-1;x;1;1').join('\n')
  const r = revisarLre(`${ENC}\n${filas}\n`)
  expect(r.errores).toHaveLength(21)
  expect(r.errores[20]).toMatch(/10 más/)
})
it('lee Latin-1 y UTF-8 con BOM igual', () => {
  const texto = 'Rut trabajador(1101);Años(1110)\n11111111-1;3\n'
  const latin = Uint8Array.from(Buffer.from(texto, 'latin1'))
  const utfBom = Uint8Array.from([0xef, 0xbb, 0xbf, ...Buffer.from(texto, 'utf8')])
  expect(leerTextoLre(latin)).toBe(texto)
  expect(leerTextoLre(utfBom)).toBe(texto)
})
```

- [ ] **Step 2: Run** `npx vitest run src/shared/lre.test.ts` — Expected: FAIL (módulo no existe).
- [ ] **Step 3: Implement** `leerTextoLre` (con `TextDecoder('utf-8', { fatal: true })` y caída a `latin1`) y `revisarLre` en `src/shared/lre.ts`.
- [ ] **Step 4: Run** `npx vitest run src/shared/lre.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `git add src/shared/lre.ts src/shared/lre.test.ts && git commit -m "Envíos: revisión del archivo LRE antes de subirlo"`

---

### Task 2: Tipos y a quién le falta el envío

**Files:**
- Create: `src/shared/envios.ts`
- Test: `src/shared/envios.test.ts`

**Interfaces:**
- Consumes: `Cliente`, `Tarea` de `src/shared/tipos.ts`.
- Produces:
  ```ts
  export type TipoEnvio = 'LRE'
  export type EstadoEnvio = 'en_espera' | 'en_curso' | 'enviado' | 'ya_estaba' | 'detenido' | 'revisar' | 'probado'
  /** Lo que dice el sitio sobre el mes. */
  export type EstadoSitio = 'sin_declarar' | 'en_proceso' | 'declarado' | 'con_observaciones'
  export interface Envio {
    id: number; clienteId: number; tipo: TipoEnvio; periodo: string  // 'YYYY-MM'
    estado: EstadoEnvio; motivo: string
    archivo: string; comprobante: string  // rutas, '' si no hay
    idSitio: string; trabajadores: number
    estadoSitio: EstadoSitio | null
    actualizadoEn: string
  }
  export interface Candidato { clienteId: number; nombre: string; rut: string; nTrabajadores: number; marcadoAMano: boolean }
  export const NOMBRE_ESTADO_ENVIO: Record<EstadoEnvio, string>
  /** Clientes activos con una tarea del período cuya obligación es `tipo`. */
  export function candidatos(clientes: Cliente[], tareas: Tarea[], tipo: TipoEnvio): Candidato[]
  /** Estados que no admiten un nuevo intento: enviado, ya_estaba, revisar. */
  export function sePuedeReintentar(estado: EstadoEnvio): boolean
  ```
- `NOMBRE_ESTADO_ENVIO`: `en_espera: 'En espera'`, `en_curso: 'En curso'`, `enviado: 'Enviado'`, `ya_estaba: 'Ya estaba cargado'`, `detenido: 'Detenido'`, `revisar: 'Revisar en la DT'`, `probado: 'Probado sin enviar'`.
- `marcadoAMano` = la tarea tiene `hechoEn`. La pantalla los deja fuera de la selección por defecto.

- [ ] **Step 1: Write the failing tests**: `candidatos` devuelve solo clientes no archivados con tarea de obligación `LRE`; un cliente con la tarea hecha sale con `marcadoAMano: true`; orden alfabético por nombre; `sePuedeReintentar` es `true` solo para `detenido`, `probado` y `en_espera`.
- [ ] **Step 2: Run** `npx vitest run src/shared/envios.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** en `src/shared/envios.ts`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `-m "Envíos: tipos y lista de empresas a las que les falta"`

---

### Task 3: Registro de envíos en la base

**Files:**
- Modify: `src/main/db/migraciones.ts` (agregar la cuarta migración al final de `MIGRACIONES`)
- Modify: `src/main/db/repositorio.ts`
- Test: `src/main/db/repositorio.test.ts` (agregar un `describe('envíos')`)

**Interfaces:**
- Consumes: `Envio`, `EstadoEnvio`, `EstadoSitio`, `TipoEnvio` de Tarea 2.
- Produces (métodos de `Repositorio`):
  ```ts
  /** Crea o reutiliza la fila (única por cliente, tipo y período) y la deja en_espera. No toca filas enviado / ya_estaba / revisar: devuelve la existente tal cual. */
  prepararEnvio(clienteId: number, tipo: TipoEnvio, periodo: string): Envio
  actualizarEnvio(id: number, cambios: Partial<Omit<Envio, 'id' | 'clienteId' | 'tipo' | 'periodo' | 'actualizadoEn'>>): void
  enviosDe(tipo: TipoEnvio, periodo: string): Envio[]
  obtenerEnvio(id: number): Envio | null
  /** Al abrir el programa: todo lo en_curso pasa a revisar con motivo fijo; lo en_espera pasa a detenido. Devuelve cuántos cambió. */
  cerrarHuerfanos(): number
  /** Marca hecha la tarea del cliente y período con esa obligación, si existe y no está hecha. */
  marcarTareaDeObligacion(clienteId: number, periodo: string, obligacion: CodigoObligacion, quien: string): void
  ```
- Tabla:
  ```sql
  CREATE TABLE envios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id),
    tipo TEXT NOT NULL, periodo TEXT NOT NULL,
    estado TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '',
    archivo TEXT NOT NULL DEFAULT '', comprobante TEXT NOT NULL DEFAULT '',
    id_sitio TEXT NOT NULL DEFAULT '', trabajadores INTEGER NOT NULL DEFAULT 0,
    estado_sitio TEXT,
    actualizado_en TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    UNIQUE (cliente_id, tipo, periodo)
  );
  ```
- Motivos fijos de `cerrarHuerfanos`: en_curso → `'El programa se cerró mientras enviaba. Revisa en la DT si quedó cargado.'`; en_espera → `'El programa se cerró antes de llegar a esta empresa.'`

- [ ] **Step 1: Write the failing tests**: `prepararEnvio` dos veces devuelve el mismo `id`; sobre una fila `detenido` la devuelve en `en_espera` con `motivo` vacío; sobre una fila `enviado` o `revisar` no la cambia; `cerrarHuerfanos` hace los dos cambios con los motivos exactos y devuelve la cuenta; `marcarTareaDeObligacion` marca la tarea `LRE` y no pisa `hechoEn` si ya estaba; una base creada con las tres migraciones anteriores migra sin perder clientes.
- [ ] **Step 2: Run** `npx vitest run src/main/db/repositorio.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** la migración y los métodos, con el mismo estilo de `consultar` / `ejecutar` del archivo.
- [ ] **Step 4: Run** `npx vitest run src/main/db` — Expected: PASS (incluidas las pruebas anteriores).
- [ ] **Step 5: Commit** `-m "Envíos: registro por empresa y mes en la base"`

---

### Task 4: La cola

**Files:**
- Create: `src/main/envios/receta.ts`, `src/main/envios/cola.ts`
- Test: `src/main/envios/cola.test.ts`

**Interfaces:**
- Consumes: Tareas 1 a 3.
- Produces, en `receta.ts`:
  ```ts
  /** Falla esperable de una receta. El mensaje se le muestra a ella tal cual. */
  export class ErrorReceta extends Error {}
  export interface Contexto {
    cliente: Cliente; periodo: string
    /** Carpeta del cliente para ese mes; ya existe. */
    carpeta: string
    soloProbar: boolean
    /** Página del navegador. `unknown` aquí para que la cola se pruebe sin navegador; las recetas la reciben tipada. */
    pagina: unknown
    /** La receta lo llama justo antes del clic que envía. Desde ahí un fallo es "revisar". */
    voyAEnviar(): void
  }
  export interface RecetaExportar { exportar(ctx: Contexto): Promise<string> /* ruta del archivo */ }
  export interface Subida { idSitio: string; trabajadores: number; comprobante: string }
  export interface RecetaSubir {
    estadoDelMes(ctx: Contexto): Promise<EstadoSitio>
    /** Con ctx.soloProbar llega hasta antes del clic final y devuelve null. */
    subir(ctx: Contexto, archivo: string): Promise<Subida | null>
  }
  ```
- Produces, en `cola.ts`:
  ```ts
  export interface Avance { corriendo: boolean; tipo: TipoEnvio | null; periodo: string | null; soloProbar: boolean; envios: Envio[] }
  export interface Cola {
    /** Lanza ErrorUsuaria('Ya hay un envío en curso.') si está corriendo. Resuelve al terminar la corrida. */
    iniciar(op: { tipo: TipoEnvio; periodo: string; clienteIds: number[]; soloProbar: boolean }): Promise<void>
    /** Termina la empresa en curso y no empieza otra. */
    cancelar(): void
    avance(): Avance
  }
  export function crearCola(dep: {
    repo: Repositorio
    recetas: { exportar: RecetaExportar; subir: RecetaSubir }
    /** Abre el navegador una vez por corrida; `cerrar` se llama siempre al final. */
    abrirNavegador(): Promise<{ pagina: unknown; cerrar(): Promise<void> }>
    carpetaDe(cliente: Cliente, periodo: string): string
    leerArchivo(ruta: string): Uint8Array
    quien(): string
    pausa(): Promise<void>
  }): Cola
  ```

Orden por empresa (esto es lo que el plan decide; el cuerpo lo escribe quien implemente):
1. `prepararEnvio`. Si la fila no admite reintento (`sePuedeReintentar` falso), se salta sin tocarla.
2. Cliente sin RUT o archivado → `detenido`, motivo `'A este cliente le falta el RUT en su ficha.'` / `'Este cliente está archivado.'`
3. Estado `en_curso`. `estadoDelMes`: si no es `sin_declarar` → `ya_estaba` con `estadoSitio`, marca la tarea, sigue.
4. `exportar` → guarda `archivo`. `revisarLre(leerTextoLre(...))`: si no `ok` → `detenido`, motivo = primeros 3 errores unidos con `' · '`.
5. `subir`. Con `soloProbar` → `probado`. Si devuelve `Subida`: si `trabajadores` ≠ filas del archivo → `revisar`, motivo `'La DT recibió N trabajadores y el archivo tiene M.'`, guardando `idSitio` y `comprobante`; si calza → `enviado`, `estadoSitio: 'en_proceso'`, marca la tarea con `marcarTareaDeObligacion`.
6. Cualquier error: si la receta ya llamó `voyAEnviar()` → `revisar`, motivo `'No se sabe si el envío llegó: ' + mensaje`; si no → `detenido` con el mensaje (`ErrorReceta`) o `'Algo falló: ' + mensaje` (otros).
7. `pausa()` entre empresas. Tras `cancelar()`, las que faltan quedan `detenido` con motivo `'Cancelaste el envío.'`
8. Un error al abrir el navegador detiene todas con motivo `'No se pudo abrir Edge: ' + mensaje`. `cerrar()` se llama en `finally`.

- [ ] **Step 1: Write the failing tests** con recetas falsas (objetos en memoria) y `Repositorio` sobre una base en memoria, una prueba por cada punto 1 a 8 con los motivos exactos, más:
  - `iniciar` mientras corre lanza `'Ya hay un envío en curso.'`
  - una fila `revisar` de una corrida anterior no cambia al volver a correr esa empresa
  - con `soloProbar`, `subir` recibe `ctx.soloProbar === true`, la tarea no se marca y el estado es `probado`
  - el error de una empresa no impide que la siguiente quede `enviado`
- [ ] **Step 2: Run** `npx vitest run src/main/envios/cola.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `receta.ts` y `cola.ts`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `-m "Envíos: cola que recorre las empresas y decide cada resultado"`

---

### Task 5: Motor de navegador y sitio de práctica

**Files:**
- Modify: `package.json` (agregar `playwright-core` a `dependencies`, misma versión que `playwright` en devDependencies)
- Modify: `electron-builder.yml` (agregar `node_modules/playwright-core/**` a `asarUnpack`)
- Create: `src/main/envios/navegador.ts`
- Create: `src/main/envios/recetas/practica.ts`
- Create: `resources/practica/kame.html`, `resources/practica/dt.html`
- Create: `scripts/prueba-envios.mjs`

**Interfaces:**
- Produces, en `navegador.ts`:
  ```ts
  import type { Page } from 'playwright-core'
  /** Abre Edge visible con un perfil propio en `carpetaPerfil`. Las descargas se aceptan. */
  export function abrirNavegador(carpetaPerfil: string): Promise<{ pagina: Page; cerrar(): Promise<void> }>
  /** Espera el texto o lanza ErrorReceta(motivo). Tiempo por defecto 20 s. */
  export function esperarTexto(pagina: Page, texto: string | RegExp, motivo: string, ms?: number): Promise<void>
  /** Guarda una captura PNG y devuelve la ruta. */
  export function capturar(pagina: Page, carpeta: string, nombre: string): Promise<string>
  ```
  `abrirNavegador` usa `chromium.launchPersistentContext(carpetaPerfil, { channel: 'msedge', headless: false, acceptDownloads: true })`. Si Edge no está: `ErrorUsuaria('No encontré Microsoft Edge en este computador.')`.
- Produces, en `recetas/practica.ts`: `export function recetasDePractica(urlBase: string): { exportar: RecetaExportar; subir: RecetaSubir }`.
- Sitio de práctica (HTML estático con un poco de JavaScript, sin datos reales):
  - `kame.html?rut=…&periodo=…`: botón "Exportar LRE" que descarga un CSV válido de 3 trabajadores inventados. Con `rut=99999999-9` no muestra el botón.
  - `dt.html?rut=…&periodo=…`: muestra "Sin Declarar", un campo de archivo y "Enviar declaración"; al enviar muestra "Declaración en Proceso", `ID: 43` y "Trabajadores informados: 3". Con `&ya=1` parte en "Declarado". Con `&cae=1` el botón deja la página en blanco.

- [ ] **Step 1:** `npm install playwright-core@<versión de playwright>` y agregar la línea de `asarUnpack`.
- [ ] **Step 2: Implement** `navegador.ts`, las dos páginas y `recetas/practica.ts` (la receta de subida llama `ctx.voyAEnviar()` justo antes del clic en "Enviar declaración" y devuelve `null` antes de ese clic si `ctx.soloProbar`).
- [ ] **Step 3: Write** `scripts/prueba-envios.mjs`: compila con `npx electron-vite build`, sirve `resources/practica` en un puerto local, arma una base temporal con 4 clientes inventados (normal, `99999999-9`, uno con `ya=1`, uno con `cae=1`), corre la cola con las recetas de práctica y termina con código 0 solo si los estados son, en orden, `enviado`, `detenido`, `ya_estaba`, `revisar`, y existe el PNG del comprobante del primero.
- [ ] **Step 4: Run** `node scripts/prueba-envios.mjs` — Expected: se abre Edge, recorre las 4 y termina `OK 4/4`.
- [ ] **Step 5: Run** `npm run build:prueba` y luego `node scripts/prueba-humo.mjs release-prueba/win-unpacked/OficinaContable.exe` — Expected: el programa empaquetado sigue partiendo (los fusibles del ejecutable no chocan con `playwright-core`).
- [ ] **Step 6: Commit** `-m "Envíos: motor de navegador con Edge y sitio de práctica"`

---

### Task 6: Claves de la oficina

**Files:**
- Modify: `src/shared/api.ts`, `src/main/ipc.ts`, `src/renderer/src/paginas/Ajustes.tsx`
- Test: `src/main/ipc.test.ts`

**Interfaces:**
- Produces, en `Api` y `METODOS_API`:
  ```ts
  export type ClaveOficina = 'KAME' | 'CLAVE_UNICA'
  clavesOficina(): Promise<{ nombre: ClaveOficina; usuario: string; puesta: boolean }[]>
  /** valor vacío = borrarla. */
  guardarClaveOficina(nombre: ClaveOficina, usuario: string, valor: string): Promise<void>
  ```
- Se guardan en `ajustes` con clave `claveOficina:<nombre>` y valor JSON `{ usuario, valorCifrado }`. No hay método de API que devuelva el valor: solo lo lee el proceso principal con `leerClaveOficina(repo, nombre): { usuario: string; valor: string } | null`, exportada desde `src/main/envios/claves-oficina.ts`.
- En Ajustes, sección nueva "Claves de la oficina" con dos filas (KAME; Clave Única para la Dirección del Trabajo), usuario/RUN, clave y Guardar / Quitar. Bajo Clave Única, este texto exacto: "Es opcional. Si no la guardas, el programa abre la página de ingreso y espera a que entres tú."

- [ ] **Step 1: Write the failing tests**: guardar y listar devuelve `puesta: true` y el usuario, nunca el valor; guardar con valor vacío la quita; RUN de Clave Única inválido lanza `ErrorUsuaria`.
- [ ] **Step 2: Run** `npx vitest run src/main/ipc.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** (en las pruebas, `cifrar` se inyecta como en las pruebas existentes de claves de clientes).
- [ ] **Step 4: Run** `npm test && npm run typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** `-m "Envíos: claves de KAME y Clave Única guardadas con candado"`

---

### Task 7: Conexión con el programa y pantalla Envíos

**Files:**
- Modify: `src/shared/api.ts`, `src/main/index.ts`, `src/main/archivos.ts`
- Create: `src/main/envios/api-envios.ts`
- Create: `src/renderer/src/paginas/Envios.tsx`
- Modify: `src/renderer/src/navegacion.ts`, `src/renderer/src/App.tsx`, `src/renderer/src/estilos.css`
- Test: `src/main/envios/api-envios.test.ts`

**Interfaces:**
- Consumes: `Cola`, `Avance` (Tarea 4); `candidatos` (Tarea 2); `abrirNavegador`, `recetasDePractica` (Tarea 5).
- Produces, en `Api` y `METODOS_API`:
  ```ts
  /** false en el programa instalado mientras no existan las recetas reales. */
  enviosDisponibles(): Promise<boolean>
  candidatosEnvio(tipo: TipoEnvio, periodo: string): Promise<{ candidatos: Candidato[]; envios: Envio[] }>
  /** No espera a que termine: la pantalla sigue el avance con avanceEnvios. */
  iniciarEnvios(op: { tipo: TipoEnvio; periodo: string; clienteIds: number[]; soloProbar: boolean }): Promise<void>
  avanceEnvios(): Promise<Avance>
  cancelarEnvios(): Promise<void>
  abrirComprobante(envioId: number): Promise<void>
  ```
- `crearApiEnvios(dep): Partial<Api>` en `api-envios.ts`; se suma al `extra` de `crearApi` en `index.ts`.
- Carpeta de trabajo: `<carpeta del cliente>\<periodo>\LRE`. Sacar de `archivos.ts` una función `carpetaCliente(repo, clienteId): string` (lo que hoy hace `abrirCarpetaCliente` antes de abrirla) y reutilizarla.
- Perfil de Edge: `<datos del programa>\navegador`.
- Al abrir los datos (`alAbrir` de la sesión) se llama `repo.cerrarHuerfanos()`.
- `avanceEnvios` está en la lista `SIEMPRE` de `src/main/sesion.ts`: **no**. Con el programa bloqueado no se consulta nada.

Bloqueo (`App.tsx`):
- El temporizador de `MINUTOS_SIN_USO` consulta `avanceEnvios()` antes de bloquear; si `corriendo`, no bloquea y vuelve a contar.
- El candado manual llama `cancelarEnvios()` y después `bloquearAhora()`.

Pantalla (`Envios.tsx`), siguiendo el boceto de la sección 6 del diseño:
- Entrada en el menú lateral, "Envíos", solo si `enviosDisponibles()`.
- Arriba: tipo (solo "LRE" por ahora), mes (por defecto `periodoAnterior(hoy)`), casilla "Probar sin enviar".
- Lista de candidatos con casilla; marcados por defecto los que no están `marcadoAMano` ni tienen envío `enviado` / `ya_estaba` / `revisar`.
- Botón `Enviar N` (o `Probar N`). Antes de partir, un cuadro de confirmación con este texto exacto: "Se va a enviar el LRE de {mes} de {N} empresas a la Dirección del Trabajo. Cada envío es una declaración." y botones "Enviar" / "Volver".
- Mientras corre: consulta `avanceEnvios()` cada segundo; cada fila muestra `NOMBRE_ESTADO_ENVIO`, el motivo, y "Ver comprobante" cuando hay. Botón "Cancelar".
- Si `envio.trabajadores` (filas del archivo) difiere de `nTrabajadores` de la ficha, la fila agrega la nota "El archivo trae N trabajadores; la ficha dice M." No detiene nada.
- Las filas `revisar` van primero y en rojo, con el texto "Entra a Mi DT y mira si este mes quedó cargado antes de hacer nada más."
- Las `detenido` tienen "Reintentar" (inicia una corrida solo con esa empresa).

- [ ] **Step 1: Write the failing tests** (`api-envios.test.ts`, con cola falsa): `candidatosEnvio` con período mal escrito lanza `ErrorUsuaria('Ese mes no es válido.')`; `iniciarEnvios` con lista vacía lanza `ErrorUsuaria('Elige al menos una empresa.')`; `iniciarEnvios` resuelve antes de que la corrida termine; `enviosDisponibles` es `false` sin `OFICINA_CONTABLE_PRACTICA`.
- [ ] **Step 2: Run** `npx vitest run src/main/envios` — Expected: FAIL.
- [ ] **Step 3: Implement** `api-envios.ts`, el cableado en `index.ts` y la pantalla.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` — Expected: PASS.
- [ ] **Step 5: Verify in the app**: servir `resources/practica`, abrir con `OFICINA_CONTABLE_PRACTICA=1 npm run dev`, cargar los 4 clientes de `scripts/prueba-envios.mjs` y comprobar a mano: los cuatro resultados de la Tarea 5 se ven en pantalla con sus motivos; "Probar sin enviar" deja `Probado sin enviar` y no marca el paso en Hoy; un envío real de práctica marca "LRE cargado" en Hoy; el candado manual cancela la corrida; sin la variable, "Envíos" no aparece en el menú.
- [ ] **Step 6: Commit** `-m "Envíos: pantalla, avance en vivo y bloqueo suspendido mientras corre"`

---

## Fuera de este plan (parte 2, necesita ver los sitios con sesión iniciada)

- Receta real de KAME: entrar, elegir empresa y mes, exportar el LRE.
- Receta real de Mi DT: Clave Única, perfil Empleador, elegir la empresa, estado del mes, subir, leer ID y trabajadores informados.
- "Revisar resultados" (leer Declarado / Con observaciones hasta 48 horas después y bajar el informe).
- Abrir la pantalla Envíos a la usuaria y actualizar el README.
- Primer envío real con una empresa y un mes que ella autorice.

## Pendiente tras la revisión final de la parte 1 (2026-12-11)

**Obligatorio antes de mostrarle la pantalla Envíos a ella:**

- Una fila "Revisar en la DT" no se puede resolver. El diseño dice que reintentar la resuelve mirando el sitio: agregar una acción manual que solo corra `estadoDelMes` y deje la fila en `ya_estaba` (marcando el paso) si el mes está cargado, o en `detenido` con un motivo claro si dice "Sin Declarar".
- La pantalla solo muestra filas de candidatos: si se archiva el cliente o desaparece su tarea LRE, su fila (incluida una "revisar" o una en curso) deja de verse. Mostrar también los envíos que no están entre los candidatos, sin casilla.
- Si ella borra el paso de la plantilla ligado a la obligación LRE, Envíos queda vacío; el diseño dice que el envío debe funcionar igual.

**Para las recetas reales:**

- Errores del navegador en inglés llegan a la pantalla como "Algo falló: …" (por ejemplo, al cerrar la ventana de Edge). Traducirlos a palabras de ella.
- La receta de subida debe volver a mirar, en la fila del mes correcto y no en toda la página, que diga "Sin Declarar" justo antes de `voyAEnviar()`.
- Revisar el nombre sugerido del archivo de KAME (`empleador_aaaamm`) contra la empresa y el mes.
- Normalizar el RUN de la Clave Única guardado (se guarda tal como se escribió).
- Confirmar con un archivo real de KAME que la columna del RUT trae el código `(1101)`.

**Mejoras menores:**

- Preguntar antes de cerrar el programa o reiniciar por una actualización con un envío en curso.
- Cargar `playwright-core` solo cuando se abre el navegador, no en cada inicio.
- Mover el tipo `Avance` a `src/shared/envios.ts`.
- "1 empresas" en el cuadro de confirmación.
- Si la corrida entera falla, mostrarlo en pantalla y no solo en el registro.
- Si falla el guardado del propio estado `enviado`, la fila queda como "revisar" aunque el envío se confirmó.
- Pruebas más finas de `revisarLre` (mensajes exactos, línea en blanco al medio).
