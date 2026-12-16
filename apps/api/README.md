# @canchas/api

API del gestor de canchas (Hono + SQLite). La misma app corre **embebida en la versión instalada** (solo escucha en la PC local) y **en la nube** (demo y plan Pro).

## Levantarla

```bash
pnpm demo        # desde la raíz del proyecto: modo demo con "Complejo El Potrero" en http://127.0.0.1:3210
```

| Variable | Por defecto | Uso |
|---|---|---|
| `CANCHAS_DB` | `./datos/predio.sqlite` | Archivo de la base. |
| `CANCHAS_PUERTO` | `3210` | Puerto. |
| `CANCHAS_HOST` | `127.0.0.1` | Solo la PC local. En un servidor, detrás de Nginx. |
| `CANCHAS_DEMO` | — | `1` = datos de ejemplo, selector de plan, reinicio y `noindex`. |
| `CANCHAS_CLAVE_PUBLICA` | `config/clave-publica.txt` | Clave pública Ed25519 para verificar licencias. |
| `CANCHAS_WEB` | `apps/web/dist` | Carpeta de la interfaz compilada que sirve la API. |

Fuera de la demo, los respaldos van a `respaldos/` al lado de la base (uno por día, quedan los últimos 30).

**Usuarios de la demo:** Lucas (admin, PIN `1234`) y Sofía (empleada, PIN `5678`).

## Endpoints

Todo bajo `/api`. Salvo los marcados como públicos, todos piden `Authorization: Bearer <token>`.

| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| GET | `/salud` | público | Estado, versión y fecha/hora del predio. |
| GET · POST | `/instalacion` | público | ¿Falta el primer inicio? · crea el predio y el usuario admin (solo si la base está vacía). |
| GET | `/usuarios` | público | Lista para la pantalla de ingreso (sin datos sensibles). |
| POST | `/sesion` | público | Ingreso con usuario + PIN. 5 fallos → bloqueo de 5 min. |
| GET · DELETE | `/sesion` | todos | Usuario actual · cerrar sesión. |
| GET | `/agenda?fecha=` | todos | Canchas activas + turnos del día + recordatorios pendientes. |
| GET | `/turnos?desde=&hasta=` | todos | Turnos de un rango (máx. 2 meses). |
| GET | `/cotizacion?canchaId=&fecha=&inicio=&duracionMin=` | todos | Precio antes de reservar. |
| POST | `/turnos` | todos | Reserva: normaliza el teléfono, crea o reutiliza el cliente, valida choques (incluye canchas compuestas) y calcula el precio. |
| PATCH | `/turnos/:id` | todos | Mover o editar: vuelve a validar y recalcula. |
| POST | `/turnos/:id/estado` | todos | `en-juego`, `finalizado`, `cancelado`, `ausente` (suma al contador del cliente). |
| GET | `/turnos/:id/whatsapp` | todos | Mensaje y link `wa.me` con link de Google Calendar. |
| POST | `/turnos/:id/recordatorio` | todos | Marca el recordatorio como enviado. |
| POST | `/turnos/:id/pagos` | todos | Cobro total o parcial (no permite superar el saldo). |
| GET | `/caja?fecha=&usuarioId=` | todos | Movimientos y totales por medio. El empleado ve solo la suya. |
| POST | `/ventas` | todos | Venta suelta (bebidas, pecheras…). |
| POST | `/pagos/:id/anular` | todos* | Anula con motivo (nunca borra). *El empleado solo sus cobros del día. |
| GET · PATCH | `/predio` | todos · admin | Datos del predio, tarifas, plantilla de WhatsApp, logo. |
| GET · POST · PATCH | `/canchas`, `/canchas/:id` | todos · admin | Canchas, incluidas las compuestas. |
| PUT | `/canchas/plano` | admin | Guarda las posiciones del plano. |
| GET | `/clientes?q=`, `/clientes/:id`, `/clientes/telefono/:tel` | todos | Búsqueda, ficha con historial, autocompletar. |
| POST · PATCH | `/usuarios`, `/usuarios/:id` | admin | Alta, rol, PIN y baja (siempre queda un admin). |
| GET | `/auditoria?limite=` | admin | Quién hizo qué y cuándo. |
| GET · PUT | `/licencia` | todos · admin | Plan vigente y funciones habilitadas · instalar código firmado. |
| GET · POST | `/torneos` | todos · admin | Lista · crear con equipos, formato (liga / copa / grupos + playoff) y reglas. Arma el fixture. |
| GET · DELETE | `/torneos/:id` | todos · admin | Vista completa (fixture, tablas, llave, goleadores, sanciones) · borrar. |
| POST | `/torneos/:id/programar` | admin | Asigna canchas y horarios a una fecha y reserva esos turnos en la agenda. |
| PUT | `/partidos/:id/resultado` | todos | Resultado, penales, goleadores y tarjetas. Avanza la llave. |
| GET · POST · PATCH | `/equipos/:id/jugadores`, `/jugadores/:id` | todos | Planteles. |
| GET | `/equipos/:id/credenciales` | todos | QR firmado de cada jugador (sin DNI). |
| POST | `/torneos/:id/acreditar` | todos | Lee el QR en cancha: dice si el jugador está habilitado o suspendido. |
| GET | `/exportar/{clientes,turnos,caja}.xlsx` | admin | Exportar a Excel. |
| GET · POST | `/importar/plantilla.xlsx` · `/importar/clientes` | admin | Plantilla · importar (vista previa; `?confirmar=1` guarda). |
| GET · POST | `/respaldos` · `/respaldos/:nombre` | admin | Listar, crear ahora, descargar. |
| PUT | `/demo/plan` | demo | Selector de plan (Básico / Pro + módulos). |
| POST | `/demo/reiniciar` | demo | Vuelve a los datos de ejemplo (las sesiones siguen abiertas). |

## Errores

Siempre JSON con un código estable para la web:

```json
{ "error": "ocupado", "mensaje": "La cancha ya está ocupada en ese horario", "detalle": [...] }
```

| Status | Códigos |
|---|---|
| 400 | `validacion` (con `detalle` por campo), `telefono-invalido`, `licencia-invalida` |
| 401 | `sin-sesion`, `pin-incorrecto` |
| 402 | `plan` (función no incluida en el plan), `sin-licencia` (falta activar) |
| 403 | `prohibido` |
| 409 | `ocupado`, `transicion`, `estado`, `ultimo-admin` |
| 422 | `excede-saldo` |
| 429 | `bloqueado` |
