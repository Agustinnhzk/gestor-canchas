# packages/db

Schema SQLite (Drizzle), migraciones versionadas en `migraciones/`, `abrirBase()` (aplica migraciones, WAL, FK) y `respaldar()`. Ver docs/adr/0004-base-de-datos.md.

```bash
pnpm migracion:generar   # después de cambiar src/schema.ts
pnpm test
```
