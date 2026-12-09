# Módulo 0 + 1: base, clientes y panel "Hoy" — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Programa de escritorio instalable desde GitHub Releases donde la contadora registra sus clientes y ve cada día qué vence y qué cliente falta.

**Architecture:** Electron (main + preload + renderer React). Lógica de dominio pura en `src/shared` (probada con Vitest). Persistencia SQLite vía `sql.js` (WASM, sin módulos nativos) en `%APPDATA%/Oficina Contable/datos.sqlite`, envuelta en un repositorio en `src/main/db`. El renderer habla con main solo por `window.api` (IPC tipado).

**Tech Stack:** electron-vite, Electron, React 18, TypeScript, sql.js, exceljs, electron-builder (NSIS), electron-updater, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-oficina-contable-design.md`

## Global Constraints

- Todo texto visible en español chileno, sin jerga técnica.
- Letra base ≥ 18 px; botones con texto; semáforo siempre con palabra (Listo / En proceso / Pendiente / Atrasado).
- Menú lateral solo con módulos existentes: Hoy, Clientes, Ajustes.
- Nunca enviar nada a sitios externos. Nunca guardar claves en texto plano (solo `safeStorage`).
- Los vencimientos salen de reglas y feriados guardados en la base (editables), no de constantes dispersas.
- Nada se borra: los clientes se archivan.
- Datos de usuario jamás dentro del repo.

## Review Focus

1. Vencimiento que cae sábado, domingo o feriado → se corre al siguiente día hábil (tests en Task 2).
2. RUT escrito con puntos, guion, espacios o "k" minúscula → se reconoce igual (Task 1).
3. Excel de clientes con encabezados variados, filas vacías o RUT inválidos → se importan las válidas y se muestran las malas con motivo (Task 7).
4. Abrir el programa por primera vez en un mes nuevo → se crean las tareas del período sin duplicar si se abre dos veces (Task 4).
5. Base corrupta o borrada → se puede restaurar el último respaldo desde Ajustes (Task 8).

---

### Task 0: Esqueleto Electron

**Files:** proyecto `electron-vite` plantilla `react-ts` en la raíz; `src/renderer/src/App.tsx`, `src/renderer/src/estilos.css`, `vitest.config.ts`.

- [ ] Crear con `npm create @quick-start/electron@latest` (react-ts), mover a la raíz, instalar `sql.js exceljs electron-updater` y `vitest` dev.
- [ ] Layout: menú lateral fijo (Hoy, Clientes, Ajustes), área de contenido, CSS base 18 px, paleta azul `#1F4E79`.
- [ ] `npm run build` pasa; `npm test` corre (0 tests ok).
- [ ] Commit.

### Task 1: RUT

**Files:** `src/shared/rut.ts`, `src/shared/rut.test.ts`

**Produces:** `limpiarRut(s: string): string` (`"12.345.678-k"` → `"12345678K"`), `validarRut(s: string): boolean`, `formatearRut(s: string): string` (`"12345678K"` → `"12.345.678-K"`).

- [ ] Tests: `validarRut("11.111.111-1") === true`, `validarRut("76.086.428-5") === true`, `validarRut("12.345.678-9") === false`, `validarRut("")===false`, `limpiarRut(" 7.654.321-k ")==="7654321K"`, `formatearRut("76086428-5")==="76.086.428-5"`.
- [ ] Implementar (módulo 11). Tests pasan. Commit.

### Task 2: Fechas hábiles y vencimientos

**Files:** `src/shared/fechas.ts`, `src/shared/feriados.ts`, `src/shared/fechas.test.ts`

**Produces:**
- `type Feriado = { fecha: string /*YYYY-MM-DD*/; nombre: string }`
- `FERIADOS_INICIALES: Feriado[]` (Chile 2026 y 2027).
- `esHabil(fecha: string, feriados: Set<string>): boolean` (sábado y domingo inhábiles).
- `siguienteHabil(fecha: string, feriados: Set<string>): string` (la misma si es hábil).
- `periodoAnterior(hoy: string): string` (`"2026-12-09"` → `"2026-11"`).
- `vencimientoMensual(periodo: string, dia: number, feriados): string` = `siguienteHabil(día `dia` del mes siguiente al período)`.
- `vencimientoAnual(anio: number, mes: number, dia: number, feriados): string`.
- `diasEntre(a: string, b: string): number`.

- [ ] Tests: `siguienteHabil("2026-12-19")` (sábado) → `"2026-12-21"`; `vencimientoMensual("2026-11", 20)` → `"2026-12-21"` (20-dic-2026 es domingo); `vencimientoMensual("2026-11", 12)` → `"2026-12-14"` (sábado 12); `siguienteHabil("2026-12-08")` (feriado) → `"2026-12-09"`; `vencimientoMensual("2026-12", 13)` → `"2027-01-13"`; `periodoAnterior("2027-01-05")` → `"2026-12"`.
- [ ] Implementar con fechas como strings y `Date.UTC` (sin zonas horarias). Tests pasan. Commit.

### Task 3: Obligaciones, pasos y estado del cliente

**Files:** `src/shared/tipos.ts`, `src/shared/obligaciones.ts`, `src/shared/obligaciones.test.ts`

**Produces (tipos.ts):**
```ts
type Servicio = 'contabilidad' | 'remuneraciones' | 'renta' | 'auditoria'
type TipoCliente = 'empresa' | 'persona_giro' | 'persona_sin_giro'
interface Cliente { id: number; nombre: string; rut: string; tipo: TipoCliente; regimen: string; rubro: string;
  tieneTrabajadores: boolean; nTrabajadores: number; facturadorElectronico: boolean; servicios: Servicio[];
  contactoNombre: string; whatsapp: string; correo: string; honorario: number; responsable: string; notas: string; archivado: boolean }
type CodigoObligacion = 'F29' | 'F29_PAPEL' | 'PREVIRED' | 'LRE' | 'DJ' | 'F22' | 'BALANCE'
interface Regla { codigo: CodigoObligacion; nombre: string; dia: number; mes: number | null /* null = mensual */ }
interface PasoPlantilla { id: number; servicio: Servicio; orden: number; nombre: string; obligacion: CodigoObligacion | null }
interface Tarea { id: number; clienteId: number; periodo: string /* 'YYYY-MM' o 'YYYY' */; servicio: Servicio; orden: number;
  nombre: string; obligacion: CodigoObligacion | null; hechoEn: string | null }
type Estado = 'listo' | 'atrasado' | 'en_proceso' | 'pendiente'
```
**Produces (obligaciones.ts):**
- `REGLAS_INICIALES: Regla[]` — F29 día 20 (facturador electrónico), F29_PAPEL día 12, PREVIRED día 13, LRE día 15, DJ 31-mar, F22 30-abr, BALANCE 15-abr.
- `PASOS_INICIALES: Omit<PasoPlantilla,'id'>[]` — contabilidad: Documentos recibidos; Compras y ventas revisadas (RCV); F29 declarado (F29); F29 pagado o cliente avisado (F29). remuneraciones: Novedades del mes recibidas; Liquidaciones hechas; Previred pagado (PREVIRED); LRE cargado (LRE). renta (anual): Balance terminado (BALANCE); Declaraciones Juradas presentadas (DJ); F22 presentado (F22).
- `codigoF29(c: Cliente): 'F29' | 'F29_PAPEL'`
- `pasosAplicables(c: Cliente, plantillas: PasoPlantilla[], tipoPeriodo: 'mensual' | 'anual'): PasoPlantilla[]` — mensual: contabilidad si tiene ese servicio y tipo ≠ persona_sin_giro; remuneraciones si tiene servicio y `tieneTrabajadores`. Anual: renta si tiene servicio. Paso con obligación F29 usa `codigoF29(c)` al generar. Paso LRE solo si `nTrabajadores >= 5`.
- `vencimientoDe(codigo, periodo, reglas, feriados): string`.
- `estadoCliente(tareas: Tarea[], vencimientos: Map<CodigoObligacion,string>, hoy: string): Estado` — sin tareas → `listo`; todas hechas → `listo`; alguna pendiente con obligación vencida (`hoy > vencimiento`) → `atrasado`; alguna hecha → `en_proceso`; si no → `pendiente`.
- `proximoVencimiento(tareas, vencimientos): { codigo, fecha } | null` (el más cercano entre pendientes).

- [ ] Tests: persona sin giro con contabilidad no genera pasos mensuales; cliente con 3 trabajadores no lleva LRE, con 5 sí; cliente no electrónico usa F29_PAPEL; `estadoCliente` cubre los 4 estados con `hoy` antes y después del vencimiento.
- [ ] Implementar. Tests pasan. Commit.

### Task 4: Base de datos y repositorio

**Files:** `src/main/db/conexion.ts`, `src/main/db/migraciones.ts`, `src/main/db/repositorio.ts`, `src/main/db/repositorio.test.ts`

**Produces:** `abrirBase(ruta: string | null): Promise<Base>` (null = memoria), `Base.guardar()` (escribe archivo atómico: tmp + rename). Clase `Repositorio(base)` con:
`listarClientes(incluirArchivados=false)`, `obtenerCliente(id)`, `guardarCliente(c: Omit<Cliente,'id'> & {id?:number}): number`, `archivarCliente(id, archivado)`, `buscarPorRut(rut)`,
`listarClaves(clienteId): {id,nombre,usuario}[]`, `guardarClave(clienteId, nombre, usuario, valorCifrado, id?)`, `valorCifrado(id)`, `borrarClave(id)`,
`reglas()`, `guardarRegla(r)`, `feriados()`, `guardarFeriado(f)`, `borrarFeriado(fecha)`, `plantillas()`, `guardarPlantilla(p)`, `borrarPlantilla(id)`,
`asegurarTareas(periodo: string, hoy: string): void` (crea tareas faltantes por cliente activo y paso aplicable; idempotente: clave única cliente+periodo+servicio+nombre), `tareasDe(periodo, clienteId?)`, `marcarTarea(id, hecho: boolean, quien: string)`,
`ajuste(clave)`, `guardarAjuste(clave, valor)`.
Migración 1 crea tablas `clientes, claves, reglas, feriados, plantillas, tareas, ajustes` y siembra `REGLAS_INICIALES`, `FERIADOS_INICIALES`, `PASOS_INICIALES`.

- [ ] Tests (base en memoria): guardar y leer cliente con servicios; `asegurarTareas` dos veces no duplica; cliente archivado no recibe tareas nuevas; `marcarTarea` guarda `hechoEn`; siembra crea 7 reglas.
- [ ] Implementar. Tests pasan. Commit.

### Task 5: IPC, claves cifradas, registro de errores

**Files:** `src/main/index.ts`, `src/main/ipc.ts`, `src/main/claves.ts`, `src/main/log.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`

**Produces:** `window.api` con un método por operación del repositorio más `verClave(id): Promise<string>`, `panelHoy(): Promise<PanelHoy>` donde `PanelHoy = { hoy, periodo, filas: {cliente, estado, proximo, pendientes: number, total: number}[], resumen: {listos, total}, titular: {codigo, nombre, fecha, diasFaltan, clientesFaltan} | null }` (mensual; de enero a abril agrega filas del período anual).
- [ ] `claves.ts`: `cifrar(texto)`/`descifrar(b64)` con `safeStorage`; si `isEncryptionAvailable()` es falso, rechazar guardar con mensaje claro.
- [ ] `log.ts`: append a `userData/registro.log`; errores no capturados se registran.
- [ ] Cada escritura llama `base.guardar()`.
- [ ] `npm run build` pasa. Commit.

### Task 6: Pantallas Clientes y ficha

**Files:** `src/renderer/src/paginas/Clientes.tsx`, `src/renderer/src/paginas/FichaCliente.tsx`, `src/renderer/src/componentes/*.tsx`

- [ ] Lista con buscador (nombre o RUT), tarjetas grandes, filtro Activos/Archivados, botones "Agregar cliente", "Importar desde Excel", "Exportar cartera", "Importar cartera".
- [ ] Ficha: formulario con todos los campos de `Cliente` (selects con palabras: "Empresa", "Persona con giro", "Persona sin giro"; casillas de servicios), RUT validado al salir del campo con mensaje "Este RUT no es válido". Botón Guardar, Archivar.
- [ ] Sección claves: lista (nombre, usuario), "Ver clave" muestra 10 s, agregar/editar/borrar con confirmación.
- [ ] Sección "Tareas de este mes" del cliente con casillas.
- [ ] Probar a mano con `npm run dev`. Commit.

### Task 7: Importar desde Excel y cartera

**Files:** `src/shared/importar.ts`, `src/shared/importar.test.ts`, `src/main/excel.ts`, `src/renderer/src/paginas/Importar.tsx`

**Produces:** `sugerirMapeo(encabezados: string[]): Record<CampoImportable, number | null>`; `convertirFilas(filas: unknown[][], mapeo): { validos: Omit<Cliente,'id'>[]; errores: {fila:number; motivo:string}[] }`. Campos: nombre, rut, tipo, regimen, rubro, correo, whatsapp, contactoNombre, honorario, nTrabajadores, notas.
- [ ] Tests: encabezados `["Razón Social","R.U.T.","E-mail","Celular"]` mapean a nombre, rut, correo, whatsapp; fila sin nombre → error "Falta el nombre"; RUT inválido → error "RUT no válido"; filas totalmente vacías se ignoran; RUT ya existente se informa como "ya estaba" (no se duplica).
- [ ] `excel.ts`: leer primera hoja con exceljs; generar plantilla xlsx; exportar/importar cartera JSON `{version:1, clientes}` sin claves (merge por RUT).
- [ ] Asistente de 3 pasos en UI. Commit.

### Task 8: Ajustes y respaldos

**Files:** `src/main/respaldo.ts`, `src/main/respaldo.test.ts`, `src/renderer/src/paginas/Ajustes.tsx`

**Produces:** `respaldarSiCorresponde(rutaBase, carpeta, ahora: Date, maxCopias=30): string | null` (copia si el último respaldo tiene > 20 h; nombre `respaldo-YYYY-MM-DD-HHmm.sqlite`; borra los más antiguos sobre 30), `listarRespaldos(carpeta)`, `restaurar(rutaRespaldo, rutaBase)` (antes copia la base actual a `antes-de-restaurar-*.sqlite`).
- [ ] Tests con carpeta temporal: no respalda dos veces el mismo día; rota a 30.
- [ ] Ajustes: nombre de quien usa el programa; fechas de vencimiento (reglas) editables; feriados (agregar/quitar); pasos por servicio (agregar/renombrar/ordenar/quitar); carpeta de respaldo (por defecto `Documentos/Oficina Contable - Respaldos`) + "Respaldar ahora" + "Restaurar".
- [ ] Commit.

### Task 9: Pantalla Hoy

**Files:** `src/renderer/src/paginas/Hoy.tsx`

- [ ] Titular grande con `titular`: "Faltan N días para el F29 (20 de diciembre). Te quedan X clientes." / "Hoy vence…" / "Venció hace N días…".
- [ ] Barra de avance "57 de 80 clientes listos".
- [ ] Filtros: Todos / Atrasados / Esta semana / Listos. Filas ordenadas: atrasado, luego por fecha de próximo vencimiento.
- [ ] Clic en fila abre la ficha en "Tareas de este mes". Casillas marcables desde la misma fila (expandible).
- [ ] Primera vez sin clientes: mensaje de bienvenida con botones "Agregar cliente" e "Importar desde Excel".
- [ ] Commit.

### Task 10: Instalador, actualizaciones y publicación

**Files:** `electron-builder.yml`, `src/main/actualizar.ts`, `README.md`, `.github/workflows/release.yml`, `build/icon.ico`

- [ ] NSIS `oneClick: true`, acceso directo en escritorio, nombre "Oficina Contable"; `publish: github` (owner FCollante, repo oficina-contable).
- [ ] `actualizar.ts`: `autoUpdater.checkForUpdatesAndNotify` al abrir; mensaje "Hay una versión nueva. Se instalará al cerrar el programa."; errores solo al registro.
- [ ] Workflow: al subir tag `v*` compila en `windows-latest` y publica Release.
- [ ] README en español: botón "Descargar para Windows", pasos con el aviso de Windows ("Más información" → "Ejecutar de todas formas").
- [ ] Prueba de humo: app empaquetada abre, crea cliente, cierra, reabre y el cliente sigue ahí.
- [ ] Commit, crear repo público, push, tag `v0.1.0`.
