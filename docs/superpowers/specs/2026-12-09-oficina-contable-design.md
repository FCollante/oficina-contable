# Oficina Contable — diseño

Fecha: 2026-12-09
Estado: aprobado (el dueño del proyecto delegó todas las decisiones)

## 1. Qué es y por qué

La usuaria principal es una contadora auditora en Chile. Lleva la contabilidad de muchos clientes (empresas y personas) usando el sitio del SII, el ERP KAME, Excel, Previred y la Dirección del Trabajo. Otra contadora auditora de la misma familia también lo usaría.

Hoy gran parte del trabajo es repetitivo: entrar al SII cliente por cliente, revisar compras y ventas, preparar el F29 cada mes, acordarse de qué cliente está listo y cuál falta, perseguir documentos y, sobre todo, **hacer los balances**, que según ella es lo que más tiempo le quita.

Se quiere un programa que cubra todo ese trabajo, por partes, y que sea **fácil de usar para una persona de unos 50 años**: pocas pantallas, botones grandes, todo en español chileno, sin palabras técnicas de computación.

Éxito = la contadora lo abre todos los días por su cuenta, sabe en segundos qué tiene que hacer hoy y deja de hacer a mano lo que el programa ya hace.

## 2. Metas, no metas y anti-metas

**Metas**
- Una sola ventana donde vea a todos sus clientes y qué falta hacer con cada uno.
- Que el programa haga por ella lo mecánico: bajar datos del SII, cuadrar, armar formatos, recordar plazos.
- Instalación y actualización sin ayuda: se descarga una vez y después se actualiza solo.
- Que se pueda construir y entregar por partes, cada una útil por sí sola.

**No metas (por ahora)**
- Reemplazar KAME. KAME sigue siendo el sistema contable; el programa trabaja al lado.
- Funcionar en celular o en la nube.
- Uso simultáneo de varias personas sobre los mismos datos.

**Anti-metas (si pasa esto, fracasó aunque funcione)**
- **El programa nunca declara, paga, acepta, reclama ni envía nada al SII, Previred o la DT por su cuenta.** Solo lee y descarga. Cualquier acción que cambie algo en un sitio del Estado la hace ella, a mano.
- Las claves de los clientes nunca salen del computador ni quedan en texto legible.
- Ningún dato de clientes va al repositorio de GitHub.
- Si la usuaria necesita llamar a quien le instaló el programa para usar algo del día a día, esa parte está mal diseñada.
- Mostrar un dato del SII como si estuviera al día cuando la descarga falló.

## 3. Restricciones conocidas

- **SII sin API pública** para Registro de Compras y Ventas (RCV), propuesta de F29, boletas de honorarios ni notificaciones. La única forma práctica es automatizar el navegador: entrar con RUT y clave de cada cliente y descargar, igual que una persona. Si el SII cambia su sitio, esa parte se rompe y hay que ajustarla.
- **KAME sin API pública encontrada.** El programa trabaja con los Excel que KAME exporta (balance, libro mayor, libros de compra y venta).
- **Windows.** Se asume que ambas usan PC con Windows (a confirmar).
- **Datos solo locales.** Todo queda en el computador de cada una. Sin servidor ni nube.
- **Instalador sin firma digital.** La primera vez Windows muestra un aviso ("Windows protegió su PC"). Quien le instala el programa hace la primera instalación; las actualizaciones siguientes no muestran ese aviso de forma molesta. Comprar un certificado de firma (aprox. USD 200+ al año) queda como opción futura.
- Las fechas tributarias cambian (feriados, prórrogas del SII). No pueden quedar fijas en el código.

## 4. Enfoques considerados

| Enfoque | Ventajas | Desventajas |
| --- | --- | --- |
| **A. Programa de escritorio propio (elegido)** | Cubre todo: SII automatizado, Excel de KAME, balances, panel. Datos y claves locales. Se adapta a su forma de trabajar. | Harto trabajo; se construye por módulos. La parte del SII requiere mantención cuando el SII cambia. |
| B. Planilla Excel con macros | Familiar para ella. Rápido de partir. | No puede entrar al SII de forma confiable. Se vuelve frágil al crecer. |
| C. Servicios de terceros unidos | Rápido. | Pago mensual, dependencia de terceros, no calza con su flujo, claves en servidores ajenos. |

Se eligió **A**, distribuido desde un **repositorio de GitHub** desde donde las usuarias lo descargan.

## 5. Decisiones de cómo se construye

### 5.1 Tecnología (decisión de Claude)

- **Electron + TypeScript + React.** Da un programa de escritorio normal con ícono, instalador `.exe` y actualizaciones automáticas desde GitHub Releases (`electron-builder` + `electron-updater`), todo con una sola herramienta.
- **Playwright (Node)** usando el **Microsoft Edge ya instalado** en Windows (`channel: "msedge"`), para no descargar navegadores aparte.
- **SQLite** (`better-sqlite3`) para guardar clientes, tareas e historial, en la carpeta de datos del usuario de Windows (`%APPDATA%/Oficina Contable`).
- **Claves cifradas con `safeStorage` de Electron** (usa la protección de Windows ligada a su usuario). Así no tiene que recordar una clave maestra extra: si entra a su Windows, el programa puede usar las claves; si alguien copia el archivo a otro PC, no puede leerlas.
- **Lectura y escritura de Excel** con `exceljs`.
- Por qué no las otras: Python + PyInstaller sirve, pero las actualizaciones automáticas desde GitHub y el instalador quedan más artesanales; una app web local exige abrir el navegador y entender "localhost".

### 5.2 Repositorio y distribución

- Repositorio en la cuenta de GitHub del proyecto, nombre propuesto `oficina-contable`.
- **Público** (solo código, nunca datos), para que las actualizaciones automáticas funcionen sin cuentas ni tokens. Si se prefiere privado, hay que resolver cómo se autentica el actualizador.
- Cada versión se publica como **GitHub Release** con el instalador. El README tiene un botón grande "Descargar para Windows" que apunta al último instalador.
- El programa revisa si hay versión nueva al abrir, la baja en silencio y al cerrar dice: "Hay una versión nueva. Se va a instalar al cerrar". Nada más.

### 5.3 Principios de diseño para la usuaria

- Letra base de 18 px o más; botones grandes con texto, no solo íconos.
- Menú lateral con máximo 6 opciones, siempre visibles: **Hoy, Clientes, SII, Balances, Mensajes, Ajustes**. Los módulos que aún no existen no aparecen.
- Colores de semáforo con palabra al lado (verde "Listo", amarillo "En proceso", rojo "Atrasado"), nunca solo color.
- Toda acción importante pide confirmación con palabras claras. Nada se borra sin poder deshacerlo.
- Errores en lenguaje humano y con qué hacer: "No pude entrar al SII de Ferretería López: la clave no funcionó. Revisa la clave en la ficha del cliente."
- Respaldo automático diario de la base de datos a una carpeta que ella elija (por ejemplo un pendrive o una carpeta de OneDrive). Restaurar un respaldo se hace con un botón.

## 6. Módulos y orden

Cada módulo se diseña en detalle, se planifica y se entrega antes de empezar el siguiente. Este documento detalla el **Módulo 1**; los demás quedan esbozados y tendrán su propio diseño.

### Módulo 0 — Base (va junto con el Módulo 1)

- Proyecto Electron con instalador, actualización automática desde GitHub Releases y menú lateral.
- Base de datos SQLite con migraciones.
- Guardado cifrado de claves.
- Respaldo automático diario y restauración.
- Registro de errores en un archivo local, para poder revisar qué pasó.

### Módulo 1 — Clientes y panel "Hoy"

**Ficha de cliente**
- Datos: nombre o razón social, RUT (validado con dígito verificador), tipo (empresa / persona con giro / persona sin giro), régimen tributario (14 A, 14 D N°3, 14 D N°8, renta presunta, otro), rubro, si tiene trabajadores y cuántos, si es facturador electrónico.
- Servicios que se le prestan: contabilidad mensual, remuneraciones, Operación Renta, auditoría, otros. Esto define qué tareas le corresponden.
- Contacto: nombre de la persona, WhatsApp, correo.
- Honorario mensual que le cobra la oficina.
- Claves guardadas cifradas: SII (RUT y clave), Previred, otras con nombre libre. Se muestran con un botón "Ver clave", que se oculta solo después de 10 segundos.
- Responsable (si comparten clientes) y notas libres.
- Clientes activos o archivados (un cliente que se va no se borra, se archiva).

**Carga inicial desde Excel**
- Asistente de 3 pasos: elegir archivo, indicar qué columna es cada dato (con sugerencia automática por nombre de columna) y revisar antes de guardar. Así no tiene que escribir 100 clientes a mano.
- Plantilla Excel descargable desde el programa para quien no tenga una lista.

**Obligaciones y calendario**
- Cada cliente tiene obligaciones según sus datos: F29 mensual (si tiene giro), Previred y Libro de Remuneraciones Electrónico (si tiene trabajadores; el LRE es obligatorio con 5 o más), Declaraciones Juradas y F22 anual, balance anual (si es empresa).
- Los vencimientos salen de **reglas editables** en Ajustes, no del código. Ejemplo: "F29: día 20 del mes siguiente para facturadores electrónicos, 12 para el resto". Si cae en feriado o fin de semana, se corre al día hábil siguiente, según una lista de feriados de Chile editable.
- El programa trae precargadas las reglas generales vigentes a la fecha. Se pueden ajustar si el SII da una prórroga.

**Lista de tareas por mes**
- Cada mes, por cada cliente, se crea su lista de pasos según sus servicios. Ejemplo de contabilidad mensual: Documentos recibidos → Compras y ventas revisadas → F29 declarado → F29 pagado o cliente avisado. Ejemplo de remuneraciones: Novedades recibidas → Liquidaciones hechas → Previred pagado → LRE cargado.
- Los pasos son editables en Ajustes (agregar, quitar, renombrar, ordenar), porque su flujo real todavía no se conoce en detalle.
- Marcar un paso es un clic en una casilla grande. Queda registrado quién y cuándo lo marcó.

**Pantalla "Hoy"**
- Arriba, en grande: "Faltan 4 días para el F29 (20 de diciembre). Te quedan 23 clientes."
- Lista de clientes ordenada por urgencia, con su semáforo y el próximo paso pendiente. Un clic abre la lista de pasos del cliente.
- Filtros simples con botones: Todos / Atrasados / Esta semana / Listos.
- Avance del mes: "57 de 80 clientes listos".

**Pantalla "Clientes"**
- Buscador por nombre o RUT y lista con tarjetas grandes.
- Botones: Agregar cliente, Importar desde Excel.

### Módulo 2 — Bajar todo del SII (esbozo)

- Botón "Bajar datos del SII" para todos los clientes o los elegidos. Pantalla de avance: "Cliente 12 de 80: Ferretería López… listo".
- Por cliente y mes: RCV de compras y ventas (incluye facturas pendientes de aceptar), datos de la propuesta del F29, boletas de honorarios emitidas y recibidas, y buzón o notificaciones del SII.
- Los archivos se guardan ordenados en una carpeta por cliente y mes, y se muestra un resumen en la ficha (ventas netas, IVA débito, IVA crédito, facturas por aceptar con su plazo).
- **Solo lectura** (ver anti-metas). Si falla un cliente, se marca en rojo con el motivo y se sigue con el siguiente.
- Se ejecuta de uno en uno y con pausas, para no saturar el SII ni parecer un ataque.

### Módulo 3 — Asistente de balances (esbozo; requiere ver un balance real y los Excel de KAME)

- Importar el balance y el libro mayor exportados desde KAME.
- Revisiones automáticas con explicación en palabras: débitos y créditos cuadran, cuentas con saldo contrario a su naturaleza, banco contra cartola, IVA crédito y débito contra el RCV bajado en el Módulo 2, cuentas sin movimiento con saldo, y diferencias contra el año anterior.
- Armar el balance de 8 columnas y los estados financieros en el **formato de la oficina** (plantilla Excel propia), listo para imprimir o exportar a PDF.
- Lista de lo que falta pedir al cliente para el cierre.

### Módulo 4 — Mensajes a clientes y cobranza (esbozo)

- Plantillas de mensajes ("Hola {nombre}, para cerrar {mes} me falta…") que se abren en WhatsApp con el texto escrito (por enlace, sin API) o en un correo. Ella aprieta enviar.
- Aviso al cliente del monto del F29 y la fecha de pago.
- Registro de los honorarios de la oficina: quién pagó, quién debe y cuánto.

### Módulo 5 — Remuneraciones, Declaraciones Juradas y Operación Renta (esbozo)

- Se define después de conocer cuánto de esto ya resuelven KAME y KAME Taxes.

## 7. Decisiones tomadas (el dueño del proyecto delegó todas las decisiones a Claude)

1. Ambas usan Windows.
2. Cada una tiene su propia copia con sus propios clientes, sin sincronizar entre computadores. Para compartir, hay "Exportar cartera" e "Importar cartera" (un archivo que se pasa por pendrive o correo; las claves no viajan en ese archivo).
3. El repositorio es público y contiene solo código.
4. Las claves quedan protegidas por el usuario de Windows (sin clave maestra).

## 8. Qué queda en manos de quien construya

- Esquema exacto de la base de datos, estructura de carpetas y componentes de interfaz.
- Lista inicial de feriados y reglas precargadas, verificadas contra el SII y la DT al momento de construir.
- Pruebas: lógica de vencimientos, validación de RUT, generación de tareas mensuales e importación de Excel con pruebas automáticas; la interfaz se revisa a mano.
