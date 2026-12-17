# Cómo funciona el Gestor de canchas

Este documento explica el sistema completo: qué piezas tiene, cómo se hablan entre sí y qué pasa en cada flujo importante. Si buscás qué hace un archivo puntual, andá a [`GUIA-ARCHIVOS.md`](GUIA-ARCHIVOS.md). Si buscás cómo emitir licencias, armar el instalador o publicar la demo, andá a [`OPERACION.md`](OPERACION.md).

## 1. La idea en una frase

Un **único programa** (interfaz + API + base SQLite) que se instala en la PC de recepción y funciona sin internet. Lo que cambia de un predio a otro no es el código sino la **licencia firmada**, que dice qué plan y qué módulos tiene.

## 2. Las piezas

```mermaid
flowchart TB
  subgraph PC["PC del predio (Windows)"]
    direction TB
    E["apps/desktop<br/>ventana Electron"] --> W["apps/web<br/>interfaz React"]
    W -- "fetch /api (127.0.0.1)" --> A["apps/api<br/>Hono"]
    A --> C["packages/core<br/>reglas del negocio"]
    A --> X["packages/excel"]
    A --> D["packages/db<br/>SQLite + respaldos"]
    D --> F[("predio.sqlite<br/>%APPDATA%")]
  end
  subgraph RAM["Tu PC (RAM)"]
    L["apps/licencias<br/>CLI"] --> P[("licencias-privado/<br/>clave privada + registro")]
  end
  subgraph Nube["Servidor DonWeb"]
    N["Nginx<br/>demo-canchas.ramreparaciones.com.ar"] --> AD["apps/api --demo"]
  end
  GH["GitHub Actions"] -- ".exe + actualizaciones" --> E
  L -- "código de licencia (texto)" --> W
```

| Pieza | Rol | Dónde corre |
|---|---|---|
| `packages/core` | Todas las reglas: precios, choques de horario, teléfonos, fixture, tabla, sanciones, licencias. No sabe nada de base de datos ni de pantallas, por eso se testea fácil. | Adentro de la API (y la web lo usa para la vista previa del fixture). |
| `packages/db` | Define las tablas, aplica migraciones y hace respaldos. | Adentro de la API. |
| `packages/contracts` | Las validaciones de los formularios (Zod). La API y la web usan las mismas, así los mensajes de error coinciden. | API y web. |
| `packages/excel` | Arma y lee planillas. | Adentro de la API. |
| `packages/ui` | El sistema visual Potrero: colores día/noche, texturas de red y cal, pelota en el puntero, componentes. | En la web. |
| `apps/api` | El "mostrador": recibe pedidos de la web, controla sesión, permisos y licencia, y usa core/db. También sirve la interfaz compilada. | En la PC (dentro de Electron) o en el servidor (demo). |
| `apps/web` | Las pantallas. | En la ventana de Electron o en el navegador. |
| `apps/desktop` | Empaqueta todo como programa de Windows. | PC del predio. |
| `apps/licencias` | Tu herramienta para firmar licencias. | Solo tu PC. |

## 3. Qué pasa cuando se abre el programa

```mermaid
flowchart TD
  A([Doble click en el acceso directo]) --> B{¿Ya hay otra<br/>ventana abierta?}
  B -- sí --> B1[Trae esa ventana al frente]
  B -- no --> C[Abre o crea predio.sqlite<br/>y aplica migraciones]
  C --> D[Levanta la API en 127.0.0.1<br/>con puerto libre]
  D --> E[Programa el respaldo diario]
  E --> F[Abre la ventana]
  F --> G{¿La base tiene predio?}
  G -- no --> H[Primer inicio:<br/>datos del predio + PIN del dueño]
  H --> I
  G -- sí --> I{¿Hay licencia válida?}
  I -- no --> J[Activación:<br/>pegar el código]
  J --> I
  I -- sí --> K[Ingreso con usuario y PIN]
  K --> L[Agenda del día]
  F -.-> M[Si hay internet: busca<br/>actualización en GitHub]
```

- **Primer inicio** solo aparece si la base está vacía; crea el predio (con la tarifa nocturna apagada) y el usuario admin, y ya deja la sesión abierta.
- **Sin licencia**, la API responde `402 sin-licencia` a todo menos lo necesario para activar. Con licencia, cada ruta pide su función (`puede(licencia, 'torneos')`); si el plan no la incluye responde `402 plan` y la web muestra un candado.
- La licencia se verifica **sin internet** con la clave pública que viene adentro del programa. Si vence el soporte, el sistema sigue andando; solo deja de recibir actualizaciones.

## 4. Un pedido típico (reservar un turno)

```mermaid
sequenceDiagram
  participant R as Recepción (web)
  participant A as API
  participant C as core
  participant D as SQLite
  R->>A: POST /api/turnos (token, cancha, fecha, hora, teléfono)
  A->>A: ¿Sesión válida? ¿Licencia? ¿Datos válidos (contracts)?
  A->>C: normalizar teléfono, ¿choca con otro turno o cancha compuesta?, precio
  C-->>A: OK + precio (con nocturna si corresponde)
  A->>D: busca o crea cliente, guarda turno, registra auditoría
  A-->>R: turno creado
  R->>A: GET /api/turnos/:id/whatsapp
  A-->>R: link wa.me con el mensaje y el link de Google Calendar
```

Todo lo que modifica algo queda en **auditoría** (quién, qué, cuándo). Los cobros nunca se borran: se anulan con motivo.

## 5. Torneos

```mermaid
flowchart LR
  A[Crear torneo<br/>equipos, formato, reglas] --> B[core arma el fixture<br/>liga · copa · grupos+playoff]
  B --> C[Programar fecha<br/>canchas y horarios del sábado]
  C --> D[Se reservan los turnos<br/>en la agenda]
  D --> E[Acreditar jugadores<br/>QR con la cámara]
  E --> F[Cargar resultado<br/>goles, tarjetas, penales]
  F --> G[core recalcula tabla,<br/>goleadores y sanciones]
  G --> H{¿Playoff?}
  H -- sí --> I[Avanza el ganador<br/>a la próxima llave]
  H -- no --> C
  I --> C
```

- **Formatos:** liga (todos contra todos, con fecha libre si son impares), copa (eliminación con byes) y grupos + playoff (reparto en serpiente; cruzan 1.º A vs 2.º B, etc.).
- **Desempates configurables** en el orden que elija el predio: diferencia de gol, goles a favor, resultado entre sí, fair play.
- **Sanciones:** amarillas acumuladas y rojas generan fechas de suspensión; la acreditación avisa si un jugador no puede jugar.
- **Inscripción y árbitros:** cada torneo puede tener un precio de inscripción por equipo (se cobra y entra a la caja). Los árbitros se designan por fecha (la terna dirige toda la jornada) con su honorario; al pagarles sale de la caja como egreso.
- **Credenciales (opcionales por torneo):** cada jugador tiene un QR con su id y una firma HMAC del predio. **No lleva DNI** (Ley 25.326 de datos personales); un QR falsificado no pasa la verificación.
- Si una llave ya avanzó, no se puede cambiar el resultado anterior sin antes corregir el siguiente (evita tablas inconsistentes).

## 6. Caja y usuarios

- Un **admin** (dueño) y un usuario por empleado, cada uno con PIN (guardado con scrypt, nunca en texto). 5 PIN mal → bloqueo de 5 minutos.
- Cada cobro queda a nombre de quien lo hizo. El empleado ve y anula solo su caja del día; el admin ve todas.
- Medios: efectivo, transferencia, Mercado Pago y tarjeta. El arqueo compara el efectivo contado con el esperado.
- **Cantina (módulo Caja):** el dueño carga productos con precio y, si quiere, stock y un mínimo para el aviso de reposición (los alquileres van "sin control"). En el mostrador se tocan los productos, se arma el ticket y se cobra de una: cada producto queda como un movimiento de caja y descuenta stock. Si no alcanza el stock no se vende nada (todo o nada). Anular una venta devuelve la mercadería. Las reposiciones y ajustes quedan con motivo en auditoría.

## 6 bis. Lista de espera

```mermaid
flowchart LR
  A[Reservar: el horario<br/>está ocupado] --> B[Anotar en lista de espera<br/>cancha puntual o cualquier F5/F7]
  B --> C[(espera)]
  D[Se cancela un turno] --> E[La API recalcula<br/>qué canchas quedaron libres]
  C --> E
  E --> F[Agenda: '¡Hay lugar!']
  F --> G[Avisar por WhatsApp<br/>o reservar directo]
```

## 7. Datos, Excel y respaldos

- La base es un archivo SQLite en `%APPDATA%\Gestor de canchas\datos`. Modo WAL: aguanta cortes de luz sin corromperse.
- **Respaldo automático** una vez por día (quedan los últimos 30) y, si el dueño elige una carpeta extra (un pendrive, Google Drive de escritorio), también se copia ahí. Desde Ajustes se puede crear uno al instante y descargarlo.
- **Excel:** exportar clientes, turnos y caja; importar clientes desde una plantilla con vista previa y errores por fila antes de guardar.
- Montos siempre en **pesos enteros** (ADR 0003); fechas y horas como texto local del predio, sin líos de zona horaria.

## 8. Licencias

```mermaid
sequenceDiagram
  participant Vos as Vos (RAM)
  participant CLI as pnpm licencias
  participant Cl as Cliente
  participant App as Programa del predio
  Vos->>CLI: claves (una sola vez)
  CLI-->>Vos: clave privada (queda en tu PC) + clave pública (va al instalador)
  Vos->>CLI: emitir --predio --plan --modulos --soporte --hasta
  CLI-->>Vos: código de texto + fila en registro.csv
  Vos->>Cl: le mandás el código (WhatsApp/mail)
  Cl->>App: Ajustes → Licencia → pegar
  App->>App: verifica la firma con la clave pública
```

Cada licencia lleva el **código de la PC** (un resumen del MachineGuid de Windows) y el programa instalado solo la acepta en esa PC; la demo online no pide equipo. Cambiar de plan, de PC o reinstalar Windows = emitir otro código. Editar el código a mano rompe la firma. Más adelante, `registro.csv` se puede importar al sistema de RAM.

## 9. Planes

| Función | Básico | Pro | + Torneos | + Caja |
|---|:-:|:-:|:-:|:-:|
| Agenda, clientes, plano, WhatsApp, lista de espera | ✓ | ✓ | | |
| Excel, respaldos, caja simple | ✓ | ✓ | | |
| Torneos completos y portal exportable | | | ✓ | |
| Cantina con productos y stock | | | | ✓ |
| Nube, panel remoto, reservas web, QR posnet, pago dividido, mails | | ✓ | | |
| Portal de torneos en vivo | | ✓ + Torneos | | |

Las funciones Pro (columna del medio) se construyen en el próximo bloque.

## 10. Demo online

La misma API corre con `--demo` en el servidor de DonWeb detrás de Nginx: datos de ejemplo ("Complejo El Potrero"), selector de plan, contraseña de acceso, `noindex` y reinicio de datos cada noche a las 4. Usuarios: Lucas (admin, PIN 1234) y Sofía (empleada, PIN 5678).

## 11. Decisiones

Las razones de cada decisión grande están en [`adr/`](adr/): monorepo y core puro (0001), licencias en vez de ramas (0002), montos enteros (0003), SQLite (0004), Electron y demo (0005).
