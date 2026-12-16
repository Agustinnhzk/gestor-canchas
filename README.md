# Gestor de canchas

Sistema de gestión para predios de fútbol: agenda de turnos, clientes, plano del predio, torneos y caja. Funciona **instalado en la PC de recepción sin internet**. El plan Pro (próximo bloque) suma la nube: reservas web, cobro con QR en el posnet y panel remoto del dueño.

- Cómo funciona todo junto: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) (con diagramas de flujo).
- Para qué sirve cada archivo: [`docs/GUIA-ARCHIVOS.md`](docs/GUIA-ARCHIVOS.md).
- Licencias, instalador y demo online paso a paso: [`docs/OPERACION.md`](docs/OPERACION.md).

## Estructura

```
apps/
  api/         API Hono + SQLite: corre dentro de la app de escritorio o en un servidor (demo)  ✅
  web/         Interfaz React: la misma en la PC del predio y en la demo online                ✅
  desktop/     App de escritorio (Electron) e instalador de Windows                            ✅
  licencias/   Herramienta tuya (de RAM) para emitir y registrar licencias                     ✅
  portal/      Sitio público de reservas y torneos en vivo                                     (Pro)
packages/
  core/        Reglas del negocio, sin base de datos: tarifas, disponibilidad, torneos, licencias  ✅
  db/          Tablas SQLite (Drizzle), migraciones y respaldos                               ✅
  contracts/   Validaciones compartidas entre la API y la web (Zod)                           ✅
  excel/       Plantillas, importación y exportación a Excel                                  ✅
  ui/          Sistema visual "Potrero": colores, texturas, pelota en el puntero, componentes ✅
  sync/        Sincronización con la nube                                                     (Pro)
infra/         Configuración del servidor para la demo online (Nginx, systemd)
docs/          Arquitectura, guía de archivos, operación y decisiones (adr/)
.github/       CI y armado del instalador de Windows en GitHub Actions
```

## Requisitos

- Node.js 22 (sirve desde 20)
- pnpm 10 (`corepack enable`)

## Comandos

```bash
pnpm install
pnpm test              # todos los tests
pnpm typecheck
pnpm build
pnpm demo              # sistema en modo demo en el navegador: http://127.0.0.1:3210
pnpm escritorio:demo   # la app de escritorio (ventana propia) con la demo
pnpm escritorio        # la app de escritorio como la ve un predio nuevo
pnpm licencias         # emitir licencias (ver docs/OPERACION.md)
```

## Estado

| Paquete | Estado |
|---|---|
| `packages/core` | Teléfonos AR, tarifas con nocturna, disponibilidad con canchas compuestas, links WhatsApp/Calendar, licencias firmadas, fixture (liga, copa, grupos + playoff), tabla con desempates, goleadores, sanciones y credenciales QR, ticket de cantina con stock y canchas libres para la lista de espera. 86 tests. |
| `packages/ui` | Sistema visual Potrero con contraste verificado, texturas, pique de la pelota y componentes. 73 tests. |
| `packages/db` | SQLite con Drizzle: 15 tablas, 3 migraciones, WAL, respaldo en caliente, UUIDv7. 7 tests. |
| `packages/contracts` | Validación Zod compartida API/web. |
| `packages/excel` | Plantilla de clientes, lectura xlsx/csv, validación fila por fila. 6 tests. |
| `apps/api` | Sesión con PIN, agenda, reservas, lista de espera, cobros y caja, cantina con stock, auditoría, torneos completos, Excel, respaldos diarios, primer inicio, licencias y modo demo. 59 tests. |
| `apps/web` | Todas las pantallas: ingreso, agenda, canchas, torneos (crear estilo FIFA, fixture, resultados, tablas, llave, goleadores, credenciales, acreditación con cámara), lista de espera en la agenda, caja con cantina (mostrador, ticket, productos y stock), clientes y ajustes (datos, respaldos, licencia). |
| `apps/desktop` | Electron: base en la carpeta del usuario, servidor solo local, menú en español, actualizaciones automáticas. Instalador NSIS armado en GitHub Actions. 2 tests. |
| `apps/licencias` | CLI: claves, emitir, verificar y registro de clientes. 4 tests. |
| Pro | Próximo bloque: `packages/sync`, `apps/portal`, Mercado Pago (seña y QR en el posnet), panel remoto. |

## Flujo de ramas

- `main` siempre estable; cada versión es un tag (`v1.0.0`) que arma el instalador y lo publica.
- `feature/<nombre>` para cada desarrollo, con merge por PR.
- `hotfix/<versión>` para bugs urgentes en producción.
- Los planes **no** son ramas: se habilitan por licencia (ver `docs/adr/0002-licencias.md`).
