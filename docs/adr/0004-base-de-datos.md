# ADR 0004 — SQLite con Drizzle, IDs UUIDv7 y borrado lógico

**Estado:** aceptada · 2026-12-14

## Contexto

La versión Básico corre en la PC de recepción sin internet. El plan Pro va a sincronizar con la nube. Tiene que funcionar en PCs modestas y sin instalar un motor de base de datos aparte.

## Decisión

- **SQLite** con `better-sqlite3`: un solo archivo, sin servidor, rápido y con API de backup en caliente. Modo WAL para leer mientras se escribe.
- **Drizzle ORM**: schema tipado en TypeScript y migraciones SQL versionadas (`packages/db/migraciones`) que se aplican al abrir la base.
- **IDs UUIDv7** generados en la app: ordenables por fecha y sin colisiones entre dispositivos (base para la sincronización del plan Pro).
- **Fechas del dominio como texto local** (`YYYY-MM-DD`, `HH:mm`), igual que en `packages/core`.
- **Borrado lógico** (`eliminado_en`) en canchas, clientes y turnos. Los pagos nunca se borran: se anulan con motivo.
- **Auditoría** en tabla propia, solo inserciones.
- **El precio del turno se guarda al reservar**: si después cambian las tarifas, los turnos ya tomados no cambian de precio.
- Las reservas corren dentro de una **transacción**: verificar disponibilidad y guardar es atómico, así no hay doble reserva.

## Consecuencias

- Backup = copiar un archivo (o usar `respaldar()`).
- Para la nube se mantiene SQLite, con una base por predio, mientras alcance. Pasar a PostgreSQL implicaría reescribir el schema en el dialecto `pg` de Drizzle; las reglas de negocio no cambian.
- En Electron, `better-sqlite3` necesita el binario compilado para la versión de Electron (`electron-rebuild` en el build del instalador).
