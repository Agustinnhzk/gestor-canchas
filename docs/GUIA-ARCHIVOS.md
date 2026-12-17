# Guía archivo por archivo

Para qué sirve cada archivo del proyecto, en lenguaje simple. Sirve para ubicarte cuando quieras tocar algo: buscá acá qué archivo es y después abrilo.

**Cómo leer esta guía**
- 🧠 **lógica**: reglas del negocio.
- 🗄️ **datos**: base de datos.
- 🌐 **API**: lo que responde el servidor.
- 🖥️ **pantalla**: algo que ve el usuario.
- 🧪 **test**: comprueba que lo demás funcione. Corren con `pnpm test`.
- ⚙️ **config**: configuración de herramientas. Casi nunca se toca.
- **Generado**: no se edita a mano.

Las carpetas `node_modules/`, `dist/` y `.turbo/` no aparecen. Se crean solas al instalar o compilar y no van a GitHub.

---

## Raíz del proyecto

| Archivo | Qué es |
|---|---|
| `package.json` | ⚙️ La "ficha" del proyecto: nombre, versión y los comandos (`pnpm demo`, `pnpm test`, `pnpm licencias`, `pnpm escritorio`…). **La versión que pongas acá es la del instalador.** |
| `pnpm-workspace.yaml` | ⚙️ Le dice a pnpm que `apps/*` y `packages/*` son partes del mismo proyecto. También define qué dependencias pueden ejecutar scripts al instalarse: esbuild y Electron sí, better-sqlite3 no (ya trae su binario). |
| `pnpm-lock.yaml` | ⚙️ Generado. Anota la versión exacta de cada dependencia, para que tu PC, GitHub y el servidor instalen lo mismo. |
| `turbo.json` | ⚙️ Turborepo: en qué orden se compila (primero `core`, después `db`, después `api`…) y qué se puede reutilizar entre compilaciones. |
| `tsconfig.base.json` | ⚙️ Reglas de TypeScript compartidas por todos. Están en modo estricto para que los errores salgan al compilar y no en el predio. |
| `.gitignore` | ⚙️ Lo que **nunca** se sube a GitHub: dependencias, compilados, bases `.sqlite`, `.env` y, sobre todo, `licencias-privado/` y `*.key`. |
| `README.md` | Portada del repo: qué es, estructura, comandos y estado. |
| `config/clave-publica.txt` | Lo crea `pnpm licencias claves`. Es la clave pública de licencias: **sí** va al repo y viaja dentro del instalador. (En el zip no está todavía; aparece cuando corrés el comando.) |

## `.github/workflows/`: automatismos de GitHub

| Archivo | Qué es |
|---|---|
| `ci.yml` | Cada vez que subís cambios a `main`, GitHub compila, revisa tipos y corre todos los tests. Si algo se rompió, te avisa con una ❌. |
| `instalador.yml` | Arma el `.exe` en una máquina Windows de GitHub. Corre cuando creás un tag `v1.2.3` (y además lo publica en Releases para que los predios se actualicen) o a mano desde la pestaña Actions. |

## `docs/`: documentación

| Archivo | Qué es |
|---|---|
| `ARQUITECTURA.md` | Cómo funciona el sistema completo, con diagramas de flujo. |
| `GUIA-ARCHIVOS.md` | Esta guía. |
| `OPERACION.md` | Paso a paso: emitir licencias, sacar el instalador, montar la demo online. |
| `adr/0001-monorepo-y-core-puro.md` | Por qué todo vive en un solo repo y por qué las reglas están separadas de la base de datos. |
| `adr/0002-licencias.md` | Por qué los planes se manejan con licencias firmadas y no con ramas distintas. |
| `adr/0003-montos.md` | Por qué la plata se guarda en pesos enteros, sin decimales. |
| `adr/0004-base-de-datos.md` | Por qué SQLite, los IDs UUIDv7 y el borrado lógico. |
| `adr/0005-escritorio-y-demo.md` | Por qué Electron para el instalador y cómo se publica la demo. |

> ADR = "registro de decisión de arquitectura". Cuando dentro de un año te preguntes "¿por qué hice esto así?", la respuesta está ahí.

## `infra/`: servidor de la demo online

| Archivo | Qué es |
|---|---|
| `nginx/demo-canchas.conf` | Configuración de Nginx para `demo-canchas.ramreparaciones.com.ar`: pide usuario y contraseña, le dice a Google que no la indexe y pasa los pedidos a la API. |
| `systemd/gestor-canchas-demo.service` | Mantiene la demo prendida y la levanta sola si el servidor se reinicia. Corre con el usuario `canchas`, que no tiene privilegios. |
| `systemd/gestor-canchas-demo-reinicio.service` | Borra la base de la demo y la vuelve a crear con los datos de ejemplo. |
| `systemd/gestor-canchas-demo-reinicio.timer` | Dispara el reinicio anterior todas las noches a las 4. |
| `actualizar-demo.sh` | Baja la última versión de GitHub, compila y reinicia la demo. |

---

## `packages/core`: las reglas del negocio 🧠

No toca la base ni la pantalla. Recibe datos y devuelve resultados, por eso es fácil de testear y lo pueden usar la API y la web por igual.

| Archivo | Qué es |
|---|---|
| `package.json` | ⚙️ Nombre `@canchas/core` y dependencias (`@noble/curves` y `@noble/hashes` para la criptografía). |
| `tsconfig.json` / `tsconfig.build.json` | ⚙️ Uno para revisar tipos (incluye los tests); el otro para compilar (solo `src`). Todos los paquetes tienen este par. |
| `src/index.ts` | Exporta todo lo de abajo, para que otros paquetes hagan `import { … } from '@canchas/core'`. |
| `src/util/tiempo.ts` | Fechas y horas como texto (`'2026-12-19'`, `'21:30'`): pasar a minutos, sumar días, día de la semana. Evita los problemas de zona horaria de JavaScript. |
| `src/telefono/normalizarAR.ts` | Entiende teléfonos argentinos escritos de cualquier forma (`0341 15 555-1234`, `+54 9 341…`) y los deja en un formato único. Con eso se reconoce al cliente y se arma el link de WhatsApp. |
| `src/tarifas/tarifas.ts` | Calcula el precio de un turno: tarifa normal, tarifa nocturna por temporada y turnos que cruzan el horario nocturno (prorrateo). |
| `src/turnos/disponibilidad.ts` | Detecta si un turno choca con otro, incluidas las **canchas compuestas** (reservar "Canchas 1 y 2 unidas" bloquea la 1 y la 2). También dice qué canchas están libres, que es lo que usa la lista de espera. |
| `src/notificaciones/links.ts` | Arma el mensaje de WhatsApp con la plantilla del predio, el link `wa.me` y el link para agendar en Google Calendar. "Hoy", "mañana", "el sábado 19/12". |
| `src/licencias/licencia.ts` | Firma y verifica licencias (Ed25519) y `puede(licencia, función)`: el **único** lugar que decide qué incluye cada plan. |
| `src/torneos/fixture.ts` | Arma el fixture: liga (todos contra todos, con fecha libre si los equipos son impares), copa (eliminación con byes) y grupos + playoff. |
| `src/torneos/tabla.ts` | Tabla de posiciones con los desempates que elija el predio, goleadores, puntos de fair play y suspensiones por tarjetas. |
| `src/torneos/cruces.ts` | Quién ganó (con penales), avance de la llave del playoff y reparto de partidos en canchas y horarios. |
| `src/torneos/credenciales.ts` | Código QR de cada jugador: su id más una firma del predio, y el código corto que va impreso abajo para tipear si la cámara no lo lee. No lleva DNI. Un código inventado no pasa la verificación. |
| `src/cantina/stock.ts` | Estado del stock (ok, bajo, agotado, sin control) y armado del ticket: junta productos repetidos, suma y revisa que alcance el stock. |
| `tests/telefono.test.ts` | 🧪 Formatos de teléfono reales que tienen que andar (y los que tienen que fallar). |
| `tests/tarifas.test.ts` | 🧪 Precios con y sin nocturna, turnos que cruzan la medianoche. |
| `tests/disponibilidad.test.ts` | 🧪 Choques de horario y canchas compuestas. |
| `tests/notificaciones.test.ts` | 🧪 Mensajes y links de WhatsApp y Calendar. |
| `tests/licencias.test.ts` | 🧪 Firma, verificación, licencias adulteradas y qué habilita cada plan. |
| `tests/torneos.test.ts` | 🧪 Fixtures, tablas con todos los desempates, llave, sanciones y credenciales. |
| `tests/cantina-espera.test.ts` | 🧪 Ticket y stock de la cantina, canchas libres para la lista de espera. |

## `packages/db`: la base de datos 🗄️

| Archivo | Qué es |
|---|---|
| `package.json` | ⚙️ `@canchas/db`. Depende de Drizzle (para trabajar con la base desde TypeScript) y better-sqlite3 (el motor SQLite). Comando `pnpm migracion:generar`. |
| `drizzle.config.ts` | ⚙️ Le dice a drizzle-kit dónde está el schema y dónde guardar las migraciones. |
| `src/schema.ts` | **Las tablas**: predio, usuarios, canchas, clientes, turnos, pagos, auditoría, productos, espera, torneos, equipos, jugadores, partidos, eventos y acreditaciones. Si agregás un campo, empezás por acá. |
| `src/conexion.ts` | `abrirBase()`: abre el archivo, aplica las migraciones pendientes y activa WAL (aguanta cortes de luz) y las claves foráneas. `respaldar()`: copia la base sin cerrarla. |
| `src/ids.ts` | Genera IDs UUIDv7, que se ordenan por fecha y no se repiten aunque se creen sin internet. |
| `src/index.ts` | Exporta todo y la ruta de la carpeta de migraciones. |
| `migraciones/0000_inicial.sql` | Generado. Crea las tablas del primer bloque. |
| `migraciones/0001_torneos_y_respaldos.sql` | Generado. Suma torneos y la carpeta extra de respaldo. |
| `migraciones/0002_cantina_y_espera.sql` | Generado. Suma productos, lista de espera y producto y cantidad en los pagos. |
| `migraciones/0003_arbitros_e_inscripcion.sql` | Generado. Suma árbitros, designaciones por fecha, inscripción por equipo y credenciales opcionales. |
| `migraciones/meta/*.json` | Generado. Drizzle anota qué migraciones existen y cómo quedó el schema después de cada una. **No tocar.** |
| `tests/db.test.ts` | 🧪 IDs válidos y ordenados, migraciones, claves foráneas, teléfono único, datos tipados y respaldo con la base abierta. |
| `README.md` | Cómo generar una migración. |

> **Para cambiar la base:** 1) editás `src/schema.ts`; 2) corrés `pnpm --filter @canchas/db migracion:generar`; 3) le cambiás el nombre al `.sql` nuevo por uno descriptivo (y también en `meta/_journal.json`). Las PCs de los predios aplican la migración solas al abrir la versión nueva.

## `packages/contracts`: validaciones compartidas

| Archivo | Qué es |
|---|---|
| `src/index.ts` | Con Zod define cómo tiene que venir cada dato: un turno, un cobro, un producto, un torneo, un resultado… La web lo usa para avisar el error antes de enviar y la API lo vuelve a revisar al recibir. Los mensajes ("Ingresá un teléfono válido") están acá. |
| `README.md` | Qué es. |

## `packages/excel`: Excel

| Archivo | Qué es |
|---|---|
| `src/index.ts` | Crea planillas `.xlsx` con encabezado verde, la plantilla para importar clientes, lee `.xlsx` o `.csv` (con `;` o `,`) y valida fila por fila. |
| `tests/excel.test.ts` | 🧪 Ida y vuelta: plantilla → completar → leer → validar, y CSV de Excel en castellano. |
| `README.md` | Qué hace cada función. |

## `packages/ui`: el sistema visual "Potrero" 🖥️

| Archivo | Qué es |
|---|---|
| `src/tokens.ts` | Los colores, fuentes y medidas de los modos día y noche, en un solo lugar. |
| `src/contraste.ts` | Calcula el contraste entre colores. Los tests lo usan para garantizar que todo se lea bien en los dos modos. |
| `src/texturas.ts` | Dibujos SVG embebidos: red hexagonal del arco, grano, pelota. No dependen de internet. |
| `src/pique.ts` | El puntero con pelota y el "pique" al hacer click. |
| `src/css/potrero.base.css` | Estilos base de los componentes (tarjetas, botones, sellos, tabla, navegación). |
| `src/componentes/base.tsx` | Componentes React: `Tarjeta`, `Boton`, `Campo`, `Chip`, `Sello`, `EncabezadoClub`, `Navegacion`, `Importe`, `Pizarron`… |
| `src/componentes/graficos.tsx` | Dibujos: pelota, escudo de equipo, trofeos (copa, escudo, medalla) y la cancha del plano. |
| `src/index.ts` | Exporta todo. |
| `scripts/generar-css.mjs` | Arma `dist/potrero.css` juntando tokens, texturas y estilos base. |
| `scripts/generar-demo.mjs` | Genera `demo/index.html`, un catálogo para ver todos los componentes. |
| `demo/index.html` | Generado. Abrilo en el navegador para ver el sistema visual. |
| `tests/*.test.ts(x)` | 🧪 Contraste de colores, texturas válidas, pique y componentes. |
| `README.md` | Cómo usar el paquete. |

---

## `apps/api`: el servidor 🌐

| Archivo | Qué es |
|---|---|
| `package.json` | ⚙️ `@canchas/api` (Hono, Node server). |
| `src/servidor.ts` | El punto de arranque cuando corrés `pnpm demo` o en el servidor de la demo. Lee las variables (`CANCHAS_DB`, `CANCHAS_PUERTO`…), abre la base, programa los respaldos y escucha. |
| `src/app.ts` | Arma la API: rutas públicas (salud, ingreso, primer inicio), el control de sesión, el control de licencia, el montaje de todas las rutas y los archivos de la web. |
| `src/contexto.ts` | Tipos de lo que comparte cada pedido: base, reloj, si es demo, usuario logueado. |
| `src/reloj.ts` | Fecha y hora del predio (Argentina). En los tests se usa un reloj fijo para que den siempre igual. |
| `src/sesion.ts` | PIN guardado con scrypt, tokens de sesión, bloqueo tras 5 intentos fallidos y el filtro `soloAdmin`. |
| `src/errores.ts` | Errores con código y mensaje claro (`ocupado`, `sin-stock`, `plan`…) y lectura y validación del cuerpo de cada pedido. |
| `src/servicios.ts` | Funciones compartidas: auditoría, leer el predio, licencia vigente, `requiereFeature` (el candado por plan) y turnos cercanos a una fecha. |
| `src/clientes.ts` | Normaliza el teléfono y busca o crea el cliente al reservar. |
| `src/torneos.ts` | Lógica de torneos que usa la base: crear con fixture, vista completa, cargar resultados y avanzar la llave, programar una fecha (reserva los turnos). |
| `src/respaldos.ts` | Respaldo diario automático (quedan 30), copia a la carpeta extra, lista y descarga segura. |
| `src/rutas/turnos.ts` | Agenda, reservas, mover, estados (en juego, no vino…), WhatsApp, recordatorios y cobros de un turno. |
| `src/rutas/caja.ts` | Caja del día por empleado, venta suelta y anulación (si era de cantina, devuelve el stock). |
| `src/rutas/cantina.ts` | Productos, reposición de stock, venta de mostrador (todo o nada) y resumen del día. |
| `src/rutas/espera.ts` | Lista de espera: anotar, ver qué pedidos tienen lugar libre, avisar por WhatsApp, marcar resuelto. |
| `src/rutas/predio.ts` | Datos del predio, canchas y plano, clientes, usuarios y auditoría. |
| `src/rutas/licencia.ts` | Ver e instalar la licencia, y el selector de plan de la demo. |
| `src/rutas/torneos.ts` | Las direcciones (URLs) de torneos, que usan `src/torneos.ts`. |
| `src/rutas/datos.ts` | Exportar a Excel, plantilla e importación de clientes, respaldos. |
| `src/demo/semilla.ts` | Los datos de "Complejo El Potrero": canchas, clientes, una semana de turnos, cobros, cantina, lista de espera y la Liga de verano. Siempre igual para la misma fecha. |
| `tests/ayuda.ts` | 🧪 Arma una API con base en memoria, la demo y un reloj fijo, para los tests. |
| `tests/api.test.ts` | 🧪 Ingreso, reservas, choques, cobros, caja, permisos, licencia y demo. |
| `tests/torneos.test.ts` | 🧪 Torneo completo por la API: crear, programar, resultados, llave, acreditación. |
| `tests/datos.test.ts` | 🧪 Primer inicio, Excel, importación y respaldos. |
| `tests/torneos-extra.test.ts` | 🧪 Inscripción por equipo, árbitros por fecha y su pago, credenciales opcionales y código corto. |
| `tests/cantina-espera.test.ts` | 🧪 Ventas con stock, anulación, administración de productos y lista de espera. |
| `tests/web.test.ts` | 🧪 Que la API sirva la web (cualquier dirección abre la app), los archivos con caché y que `/api` siga respondiendo datos. |
| `README.md` | Variables, tabla de todas las direcciones y códigos de error. |

## `apps/web`: las pantallas 🖥️

| Archivo | Qué es |
|---|---|
| `index.html` | La página base donde se monta React. |
| `vite.config.ts` | ⚙️ Vite: compila la web y, en desarrollo, pasa `/api` al puerto 3210. |
| `src/main.tsx` | Arranque: monta la app con el proveedor de estado. |
| `src/App.tsx` | Decide qué mostrar: primer inicio, activación, ingreso o el sistema con su encabezado y navegación. |
| `src/estado.tsx` | Estado global: usuario, licencia (`puede('torneos')`), predio, tema día o noche, primer inicio. |
| `src/api.ts` | Cómo la web le habla a la API: token, errores en castellano, descarga y subida de archivos. |
| `src/tipos.ts` | La forma de los datos que devuelve la API (turno, caja, torneo, producto…). |
| `src/util.ts` | Ayudas: formatear pesos, fechas y teléfonos, medios de pago, `useDatos` para cargar datos. |
| `src/estilos.css` | Estilos propios de las pantallas (grilla de la agenda, torneos, cantina, impresión). |
| `src/componentes/BarraDemo.tsx` | El sello DEMO con el selector de plan y el reinicio de datos. |
| `src/pantallas/Inicio.tsx` | Primer inicio y activación de la licencia. |
| `src/pantallas/Ingreso.tsx` | Elegir usuario y poner el PIN con teclado grande. |
| `src/pantallas/Agenda.tsx` | La pantalla principal: semana, grilla por cancha, reservar, detalle del turno, cobro, mover, recordatorios. |
| `src/pantallas/agenda/Espera.tsx` | Panel de la lista de espera y su formulario. |
| `src/pantallas/Canchas.tsx` | Plano del predio para arrastrar canchas y su alta o edición. |
| `src/pantallas/Caja.tsx` | Totales por medio, movimientos, venta suelta, arqueo y pestañas de cantina. |
| `src/pantallas/caja/Cantina.tsx` | Mostrador con ticket, resumen del día y administración de productos y stock. |
| `src/pantallas/Clientes.tsx` | Búsqueda y ficha con historial y ausencias. |
| `src/pantallas/Ajustes.tsx` | Datos del predio, tarifas, WhatsApp, usuarios, Excel, respaldos y licencia. |
| `src/pantallas/Torneo.tsx` | Lista de torneos y el ruteo hacia crear, detalle y acreditación. |
| `src/pantallas/torneo/Crear.tsx` | La pantalla estilo FIFA para armar un torneo con vista previa del fixture. |
| `src/pantallas/torneo/Detalle.tsx` | Fixture, programar fecha, cargar resultado, tablas, llave, goleadores, suspendidos y planteles. |
| `src/pantallas/torneo/Acreditacion.tsx` | Leer el QR con la cámara (o escribir el código) y ver si el jugador puede jugar. |
| `src/pantallas/torneo/Arbitros.tsx` | 🖥️ Árbitros del torneo, terna por fecha con honorarios y pago (egreso de caja), y los ajustes del torneo (inscripción, credenciales). |
| `src/pantallas/torneo/Impresion.tsx` | Imprimir fixture y credenciales con QR. |
| `README.md` | Qué hace cada pantalla y cómo desarrollar. |

## `apps/desktop`: el programa de Windows 🖥️

| Archivo | Qué es |
|---|---|
| `package.json` | ⚙️ Comandos `abrir`, `abrir:demo`, `empaquetar` e `instalador`. |
| `src/servidor-local.ts` | Abre la base en la carpeta del usuario y levanta la API **solo para esa PC** (127.0.0.1) en un puerto libre. Separado de Electron para poder testearlo. |
| `src/main.ts` | El programa en sí: una sola ventana abierta a la vez, menú en castellano, links de WhatsApp al navegador, modo demo y búsqueda de actualizaciones. |
| `src/preload.cts` | El "puente" seguro que le da a la web tres cosas del escritorio: elegir carpeta, abrir carpeta y versión. Nada más. |
| `scripts/empaquetar.mjs` | Junta todo en `build/app`: el programa en un archivo, la web, las migraciones y la clave pública. Falla con un mensaje claro si falta algo. |
| `electron-builder.yml` | ⚙️ Cómo se arma el instalador: NSIS en castellano, accesos directos, los datos no se borran al desinstalar, se publica en GitHub. |
| `recursos/icono.png` | El ícono (la pelota). |
| `tests/servidor-local.test.ts` | 🧪 Que levante la base y la web en una instalación nueva y en modo demo. |
| `README.md` | Dónde quedan los datos y cómo probarlo. |

## `apps/licencias`: tu herramienta de licencias

| Archivo | Qué es |
|---|---|
| `src/emision.ts` | Crear claves, emitir (y anotar en `registro.csv`), leer el registro. |
| `src/cli.ts` | Los comandos `pnpm licencias claves / emitir / verificar / lista`. |
| `tests/emision.test.ts` | 🧪 Claves, emisión, registro y que la licencia emitida se verifique bien. |
| `README.md` | Uso rápido. |

## Para más adelante (plan Pro)

| Carpeta | Qué va a ser |
|---|---|
| `apps/portal/` | Sitio público de reservas con seña y torneos en vivo. Hoy solo tiene el README. |
| `packages/sync/` | Sincronización entre la PC del predio y la nube. Hoy solo tiene el README. |
