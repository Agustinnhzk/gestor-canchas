# ADR 0001 — Monorepo TypeScript con dominio puro

**Estado:** aceptada · 2026-12-11

## Contexto

El producto corre en dos lugares: instalado en la PC del predio (offline) y en la nube (plan Pro). No queremos dos bases de código.

## Decisión

- Monorepo pnpm + Turborepo, TypeScript en todas las capas.
- `packages/core` contiene **solo reglas de negocio puras**: no lee archivos, no usa base de datos, no consulta el reloj. Recibe datos y devuelve resultados.
- Fechas y horas del dominio son texto local del predio (`YYYY-MM-DD`, `HH:mm`), nunca `Date` con zona horaria.
- La misma API (Hono) corre embebida en Electron y en la nube.

## Consecuencias

- Las reglas (precios, solapamientos, licencias) se testean rápido y sin infraestructura.
- Cambiar de base de datos o sumar sincronización no toca el dominio.
- Quien llame al core debe pasar "hoy" explícitamente; esto evita bugs por relojes mal configurados y hace los tests deterministas.
