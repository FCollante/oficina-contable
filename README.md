# Oficina Contable

Programa para oficinas contables: todos los clientes en un solo lugar, qué vence cada mes y qué cliente falta.

## Descargar

### [⬇ Descargar Oficina Contable para Windows](https://github.com/FCollante/oficina-contable/releases/latest/download/Oficina-Contable-Instalador.exe)

### Cómo instalarlo (solo la primera vez)

1. Haz clic en el enlace de arriba. Se descarga el archivo **Oficina-Contable-Instalador.exe**.
2. Ábrelo (doble clic, o clic en la descarga dentro del navegador).
3. Si Windows muestra **"Windows protegió su PC"**, haz clic en **Más información** y después en **Ejecutar de todas formas**. Aparece porque el programa es nuevo y no tiene firma comprada; es seguro.
4. Listo: queda un ícono **Oficina Contable** en el escritorio.

Las versiones nuevas se instalan solas: el programa las descarga mientras lo usas y se actualiza cuando lo cierras.

## Qué hace hoy

- **Hoy**: cuánto falta para el próximo vencimiento (F29, Previred, Libro de Remuneraciones, Declaraciones Juradas, F22), cuántos clientes faltan y qué paso le queda a cada uno. Incluye tus recordatorios propios y deja guardar el estado del mes en Excel.
- **Pensado para muchos clientes**: con más de cien clientes, en Hoy se puede trabajar un solo paso para todos (por ejemplo, marcar a quién ya se le declaró el F29), ver solo los que faltan para un vencimiento o filtrar por responsable.
- **Calendario**: el mes completo con los vencimientos, los feriados y tus recordatorios.
- **Clientes**: ficha de cada cliente con sus datos, servicios, contacto y claves (SII, Previred, etc.) guardadas con candado. Desde la ficha se abre WhatsApp o el correo con un mensaje listo (pedir documentos, avisar el F29, cobrar el honorario).
- **Cobranza**: los honorarios de cada mes, quién pagó, quién debe y cuánto se arrastra de meses anteriores. Se guarda en Excel y permite reajustar todos los honorarios de una vez (por ejemplo, por IPC).
- **Herramientas**: calculadora de IVA y de boleta de honorarios, UF, UTM, dólar y euro del día, y accesos directos al SII, Previred, Dirección del Trabajo y Tesorería.
- **Importar desde Excel**: trae todos los clientes de una vez desde una planilla (.xlsx o .csv).
- **Ajustes**: fechas de vencimiento, feriados, pasos de cada servicio y respaldos.
- **Documentos e historial**: cada cliente tiene su carpeta en Documentos y un resumen mes a mes de lo que se hizo y lo que pagó.
- **Avisos de Windows**: una vez al día avisa lo que vence en los próximos tres días y los recordatorios de hoy.
- **Clave del programa**: cifra los datos y los respaldos. Ver la sección Seguridad.
- **Buscador**: desde cualquier pantalla, con Ctrl+K, se encuentra un cliente por nombre o RUT.

## Tus datos

- Todo queda **solo en tu computador**. Nada de tus clientes se sube a internet. Lo único que el programa baja de internet son los valores del día (UF, UTM, dólar) y las versiones nuevas.
- Cada día, y al cerrar el programa si hubo cambios, se guarda una copia de respaldo (por defecto en `Documentos\Oficina Contable - Respaldos`). Desde **Ajustes** puedes elegir otra carpeta, por ejemplo una de OneDrive.

## Seguridad

- **Clave del programa.** Al ponerla en Ajustes, el archivo de datos y todos los respaldos quedan cifrados (AES-256). Sin la clave no se pueden leer, aunque alguien se lleve el computador o copie los archivos. Mientras no se escribe la clave, el programa ni siquiera carga los datos.
- **Código de recuperación.** Al poner la clave se muestra una sola vez un código para anotar en papel. Es la única forma de entrar si se olvida la clave. Sin la clave y sin el código, los datos no se pueden recuperar: nadie tiene una llave maestra.
- **Bloqueo automático.** Con clave puesta, el programa se bloquea solo a los 10 minutos sin uso, y también con el candado de la barra de arriba.
- **Claves de los clientes** (SII, Previred, etc.): además van cifradas con tu usuario de Windows.
- **Qué no cubre.** Los archivos que tú guardas fuera del programa (los Excel que exportas y las carpetas de documentos de los clientes) quedan como cualquier archivo de Windows. Para proteger todo el disco, activa BitLocker o el cifrado de dispositivo de Windows y usa una contraseña en tu cuenta de Windows.
- El código es público a propósito: la seguridad no depende de esconder cómo funciona el programa, sino de que la llave solo sale de tu clave.

## Próximamente

1. Bajar automáticamente del SII las compras y ventas, la propuesta del F29, las boletas de honorarios y las notificaciones de todos los clientes.
2. Asistente de balances.
3. Remuneraciones, Declaraciones Juradas y Operación Renta.

---

## Para desarrollo

Requiere Node.js 22 o superior.

```bash
npm install
npm run dev        # abre el programa en modo desarrollo
npm test           # pruebas
npm run build:win  # arma el instalador en release/
```

- Publicar una versión: subir el número en `package.json`, hacer commit y crear un tag `vX.Y.Z` (`git tag v0.2.0 && git push --tags`). GitHub Actions arma el instalador y lo publica como Release; los programas instalados se actualizan solos.
- `node scripts/capturas.mjs <carpeta>` abre el programa con datos de prueba y saca capturas de pantalla (después de `npx electron-vite build`).
- `node scripts/prueba-humo.mjs release/win-unpacked/OficinaContable.exe` prueba el programa empaquetado.
- Con la variable `OFICINA_CONTABLE_DATOS=<carpeta>` el programa usa esa carpeta para datos y respaldos en vez de las reales.
- Diseño y planes en `docs/superpowers/`.
