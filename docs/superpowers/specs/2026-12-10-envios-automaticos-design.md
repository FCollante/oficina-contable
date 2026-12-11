# Envíos automáticos: KAME → Dirección del Trabajo, Previred y centralización de compras

Fecha: 2026-12-10
Estado: borrador para aprobación

## 1. Qué pidió y por qué

La contadora pierde tiempo cada mes repitiendo, empresa por empresa, los mismos pasos a mano entre KAME y los sitios del Estado. Quiere que el programa los haga por ella, de punta a punta:

1. **LRE**: sacar de KAME el archivo del Libro de Remuneraciones Electrónico y subirlo a la Dirección del Trabajo (DT).
2. **Previred**: sacar de KAME el archivo para el pago de cotizaciones y subirlo a Previred.
3. **Contratos**: subir a la DT los contratos de trabajo de los empleados, por empresa, desde KAME.
4. **Compras**: capturar el libro de compras (o las facturas de compra) y hacer la centralización mensual del libro de compras por cliente, para efectos del balance.

Se le propuso que el programa dejara todo cargado y ella confirmara el envío final. **La respuesta fue: hacerlo tal cual lo pidió, todo automatizado.** El programa aprieta también el envío final.

## 2. Cambio a una regla del diseño original

El diseño del 2026-12-09 tiene esta anti-meta: *"El programa nunca declara, paga, acepta, reclama ni envía nada al SII, Previred o la DT por su cuenta."*

Queda reemplazada por estas, que valen para todo este documento:

- **El programa envía solo lo que ella ordenó.** Un envío parte siempre de un botón que ella aprieta, para un mes y una lista de empresas que ve en pantalla antes de partir. El programa nunca envía por horario ni por iniciativa propia.
- **Si algo no calza, no envía.** Antes del envío final el programa revisa el archivo (sección 5). Si la revisión falla, o si el sitio muestra una pantalla, un error o una advertencia que el programa no reconoce, se detiene en esa empresa, no envía, la marca en rojo con el motivo y sigue con la siguiente.
- **Nunca reporta como enviado algo sin comprobante.** Un envío cuenta como hecho solo cuando el sitio lo confirma y el programa guardó el comprobante (archivo o captura) en la carpeta del cliente.
- **El programa no paga.** Subir la nómina a Previred es parte de este trabajo; pagarla (banco, dinero) no. Es una decisión de este diseño, no de ella: mover plata sin revisión es un daño que no se arregla con una rectificación.
- **Con el SII sigue siendo solo lectura.**

Las demás anti-metas del diseño original siguen igual (las claves no salen del computador, ningún dato de clientes va a GitHub, no mostrar como al día algo que falló).

## 3. No metas

- Reemplazar KAME: las liquidaciones, los contratos y la contabilidad se siguen haciendo en KAME.
- Calcular remuneraciones o generar el LRE o la nómina de Previred desde cero. Los genera KAME; el programa los saca y los sube.
- Pagar en Previred o en cualquier banco.
- Rectificar un LRE o una nómina ya enviados. Primera versión: si ya hay un envío para ese mes, el programa lo dice y no lo pisa.

## 4. Restricciones

- **KAME, Mi DT y Previred no ofrecen conexión para programas** (no se encontró API pública de KAME; la DT anuncia una para el LRE pero no está publicada). Hay que manejar el navegador como lo haría una persona. Cuando uno de esos sitios cambie una pantalla, esa parte se rompe y hay que ajustarla con una versión nueva.
- **Todavía no se han visto las pantallas reales** de KAME, Mi DT ni Previred con sesión iniciada. Nada de la sección 6 que dependa de ellas se puede planificar en detalle hasta verlas (sección 9).
- **Ingreso a los sitios.** Mi DT se entra con Clave Única; falta saber con la de quién se sube el LRE de cada empresa (la de ella con mandato, o la del representante de cada empresa). Si un sitio pide algo que solo una persona puede dar (captcha, código al teléfono), el programa se detiene y espera a que ella lo complete en la ventana.
- Windows, datos solo locales, repositorio público sin datos: igual que el diseño original.

## 5. Cómo se construye

### Caminos considerados

| Camino | A favor | En contra |
|---|---|---|
| **A. El programa maneja una ventana de Edge visible (elegido)** | Edge ya viene en todo Windows: no hay nada que instalar. Ella ve lo que el programa hace y puede intervenir. Las herramientas para esto (Playwright, que el proyecto ya usa en sus pruebas) esperan bien las cargas, suben y bajan archivos y sacan capturas. | Se agrega una pieza al instalador. Se rompe cuando el sitio cambia (pasa con cualquier camino). |
| B. Ventanas propias del programa (Electron) con código inyectado | Sin piezas nuevas. | Herramientas más débiles para esperar, subir archivos y diagnosticar; más código propio que mantener; más probable que un sitio lo trate como navegador raro. |
| C. Extensión para el navegador de ella | Usa su sesión ya iniciada. | Hay que instalarla y mantenerla aparte; choca con "instalación sin ayuda". |
| D. Esperar las conexiones oficiales | Sería lo más estable. | No existen hoy y no tienen fecha. |

Se elige **A**. El dueño del proyecto delegó el cómo; esta es una decisión de este diseño.

### Piezas

**Base común (se construye junto con el primer envío):**

- **Motor de navegador**: abre Edge en una ventana visible con un perfil propio del programa, separado del navegador personal de ella. Una empresa a la vez, con pausas.
- **Recetas por sitio**: una por tarea (KAME: exportar LRE; DT: subir LRE; etc.). Cada receta es una lista de pasos con lo que espera ver en cada uno. Si no lo ve, falla con un motivo en palabras ("KAME no mostró el botón Exportar") y una captura.
- **Pantalla "Envíos"**: ella elige la tarea, el mes y las empresas (por defecto, todas las que tienen esa obligación y les falta ese paso), ve la lista y aprieta **Enviar**. Avance por empresa: en curso, enviado, detenido con motivo. Se puede cancelar; cancelar nunca deja un envío a medias sin avisar.
- **Registro**: por cada empresa y mes queda qué se envió, cuándo, el archivo enviado y el comprobante, en la carpeta del cliente y en su historial.
- **Paso marcado solo**: cuando hay comprobante, el paso del mes se marca hecho en **Hoy** ("LRE cargado"). El paso "Previred pagado" no se marca: subir no es pagar; se agrega un paso "Nómina subida a Previred".
- **Claves**: la de KAME (una por oficina, en Ajustes) y las de DT y Previred usan el mismo guardado cifrado que ya existe para las claves de clientes.

**Revisión antes de enviar (por archivo):**

- LRE: formato del archivo según el manual público de la DT (columnas, separador, RUT válidos), RUT del empleador igual al de la empresa elegida, mes igual al elegido, número de trabajadores mayor que cero y comparado con el de la ficha (si difiere, avisa en el resumen pero no detiene, porque la ficha puede estar desactualizada).
- Previred: lo mismo contra el formato público de la nómina de Previred.
- Si el propio sitio rechaza o advierte al validar el archivo, se trata como "no calza": no se envía.

### Orden de entrega

Cada uno es un proyecto con su propio plan y se entrega antes de empezar el siguiente.

1. **Base común + LRE (KAME → DT).** Es mensual, tiene formato público y es el primero que ella nombró.
2. **Previred (KAME → Previred).** Reutiliza la salida de KAME y la base.
3. **Contratos (KAME → DT).** Requiere ver qué entrega KAME de cada contrato y qué pide el registro de la DT; tendrá su propio diseño corto.
4. **Compras y centralización.** Tendrá su propio diseño. Depende de dos cosas que no se saben: de dónde se capturan las compras (el Registro de Compras del SII, que ya estaba planeado como Módulo 2, o las facturas mismas) y dónde queda la centralización (como comprobante dentro de KAME, o como archivo para importar en KAME).

## 6. El primer proyecto: LRE

### Lo que dice el manual público de la DT (Manual de Usuarios LRE, versión 2.0, marzo 2021)

Se leyó después de aprobar este diseño y corrige varias cosas de las secciones anteriores. El manual es antiguo: las pantallas reales hay que verlas igual (sección 9).

- **Una sola Clave Única: la de ella.** En Mi DT se entra con la Clave Única propia, se elige el perfil Empleador y "Empleador Persona Jurídica" muestra la lista de empresas de las que esa persona es **Representante Laboral Electrónico**. Si una empresa no aparece en la lista, el programa la detiene con ese motivo; designarla es un trámite que hace la empresa.
- **El archivo no trae el RUT del empleador ni el mes.** Tiene una fila de encabezados con el nombre de cada concepto y su código entre paréntesis, por ejemplo `AFC(1151)`, y una fila por trabajador. Separador punto y coma, extensión csv o txt, nombre `empleador_aaaamm`, cada dato de 40 caracteres como máximo. RUT del trabajador con guion y dígito verificador (9 a 10 caracteres), fechas `dd/mm/aaaa`, montos enteros y positivos. La empresa y el mes se eligen en el sitio. Por eso la revisión de "empresa y mes correctos" de la sección 5 no se puede hacer mirando el archivo: descansa en que la receta de KAME eligió esa empresa y ese mes, y en el nombre del archivo si los trae.
- **No hay un paso "validar" separado del envío.** Se elige el año, se abre el mes, se elige el archivo y se aprieta **Enviar declaración**. La DT revisa la forma en segundos: si hay errores, muestra un informe y la declaración **no queda hecha**. Si pasa, queda **"Declaración en Proceso"** con un ID, la fecha de carga y los trabajadores informados.
- **El resultado final demora hasta 48 horas.** Después la declaración pasa a **"Declarado"** o **"Declarado con observaciones"** (con un informe descargable), y la DT avisa por correo.
- **Subir un segundo archivo es una rectificación**, y no se puede subir mientras el anterior está en proceso.

Consecuencias para este diseño:

- "Enviado" significa: la DT mostró "Declaración en Proceso" y el programa guardó el ID, los trabajadores informados y una captura. Ese es el comprobante, y con eso se marca el paso del mes.
- Hay una segunda acción, **Revisar resultados**, que ella aprieta uno o dos días después (y que el programa ofrece al abrir Envíos si hay declaraciones en proceso). Entra a Mi DT, lee el estado de cada una y lo anota: "Declarado", o "Con observaciones" en rojo con el informe guardado en la carpeta del cliente. Corregir las observaciones es trabajo de ella en KAME.
- "Antes de subir, mirar el sitio" queda así: solo se sube si el mes dice "Sin Declarar". Cualquier otro estado significa que ya hay algo cargado y subir sería rectificar.
- Los trabajadores informados por la DT se comparan con las filas del archivo. Si difieren, la empresa queda en "revisar en la DT".
- La lista de "advertencias aceptadas" deja de hacer falta para el LRE: al subir, la DT solo acepta o rechaza. La regla de detenerse ante una pantalla desconocida se mantiene.
- La Clave Única se puede guardar en Ajustes, cifrada como las demás, o no guardarse: en ese caso el programa abre la página de ingreso y espera a que ella entre.

### Lo que ella hace

1. Abre **Envíos**, elige "LRE", el mes (por defecto, el anterior) y ve las empresas con LRE pendiente.
2. Aprieta **Enviar**. Se abre Edge.
3. Por cada empresa el programa: entra a KAME, elige la empresa y el mes, exporta el LRE y lo guarda en la carpeta del cliente; lo revisa; entra a Mi DT por esa empresa, sube el archivo, espera la validación de la DT, envía y guarda el comprobante.
4. Al final ve un resumen: cuántas enviadas, cuáles detenidas y por qué. Las detenidas se pueden reintentar solas.

```
Envíos · LRE · noviembre 2026                      [ Enviar 14 ]
────────────────────────────────────────────────────────────────
✔ Ferretería López SpA      23 trabajadores   Enviado · comprobante
● Transportes Ruiz Ltda.    Subiendo a la DT…
✖ Panadería El Trigo        Detenido: KAME no tiene liquidaciones
                            cerradas de noviembre       [Reintentar]
○ Constructora Andes        En espera
```

### Reglas de la cola (decisiones de este diseño)

- **Tres resultados, no dos.** Además de "enviado" y "detenido" existe **"revisar en la DT"**: el programa apretó enviar pero no alcanzó a guardar el comprobante (se cortó la luz, el sitio no respondió, ella canceló justo ahí). Ese caso nunca se reintenta solo.
- **Antes de subir, mirar el sitio.** La receta revisa primero en Mi DT si ese mes ya tiene un LRE cargado (por ella a mano, por la otra contadora o por un intento anterior). Si lo hay, no sube nada: guarda el comprobante existente si puede y marca el paso. El registro del programa por sí solo no basta. Así también se resuelve un "revisar en la DT" al reintentar.
- **Advertencias de la DT.** Toda advertencia que el programa no conozca detiene esa empresa. Las que resulten ser inofensivas y habituales se agregan, una por una y con nombre, a una lista de advertencias aceptadas que se entrega en versiones nuevas. La lista parte vacía.
- **Pasos del mes.** El envío se amarra al paso por su obligación (`LRE`, que ya existe en los pasos), no por su nombre, así que ella puede renombrarlo. Si borró ese paso, el envío funciona igual y solo queda en el registro. Una empresa con el paso marcado a mano no aparece en la lista por defecto, pero se puede agregar.
- **Bloqueo automático.** Mientras corre un envío, el bloqueo por 10 minutos sin uso se suspende; al terminar la corrida vuelve a contar. El candado manual sigue funcionando y cancela la corrida de forma ordenada (termina la empresa en curso y se detiene).
- **Modo "todo menos enviar".** Existe un modo de prueba que hace todo el recorrido y se detiene antes del último clic. Se usa para desarrollar y probar; el envío final de verdad se prueba solo con una empresa y un mes que ella autorice (sección 9).

## 7. En manos de quien construya

- Estructura de las recetas, de las tablas nuevas y de la pantalla.
- Cómo se empaqueta el motor de navegador en el instalador.
- Tiempos de pausa y de espera.
- Pruebas: las revisiones de archivos y la lógica de la cola con pruebas automáticas; las recetas, contra páginas guardadas de ejemplo y a mano contra los sitios reales.

## 8. Decisiones de este diseño (para que el dueño las revise)

1. El programa no paga en Previred; solo sube la nómina.
2. Camino A: Edge visible manejado por el programa.
3. Orden: LRE, Previred, contratos, compras.
4. Si ya existe un envío para ese mes, no se pisa.
5. Diferencia en número de trabajadores con la ficha: avisa, no detiene.
6. Si aparece captcha o código al teléfono, el programa espera a que ella lo complete.
7. Resultado "revisar en la DT" cuando no se sabe si el envío llegó; nunca se reintenta solo.
8. Antes de subir se revisa en el sitio si el mes ya está cargado.
9. Advertencias desconocidas de la DT detienen la empresa; hay una lista de aceptadas que parte vacía.
10. El bloqueo automático se suspende mientras corre un envío.

## 9. Lo que falta para poder planificar

No se puede escribir el plan del primer proyecto sin esto:

1. **Ver KAME con sesión iniciada**: la ruta para exportar el LRE de una empresa y un mes, y un archivo de ejemplo.
2. **Ver Mi DT con sesión iniciada**: la ruta para subir el LRE y cómo se ve el comprobante.
3. **Confirmar que ella es Representante Laboral Electrónico de las empresas** a las que les sube el LRE (según el manual, se entra con su propia Clave Única y se elige la empresa de una lista).
4. **Una empresa y un mes reales que ella autorice para la primera prueba del envío final.** La DT no tiene ambiente de prueba: el primer envío real es una declaración de verdad.
