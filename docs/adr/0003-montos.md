# ADR 0003 — Montos en pesos enteros

**Estado:** aceptada · 2026-12-11

## Decisión

Todos los montos del dominio son **pesos argentinos enteros** (`number` entero). Los cálculos que generan fracciones (prorrateo de tarifa) redondean al peso más cercano con `Math.round`.

## Motivo

Los centavos no se usan en la operación de un predio y evitan errores de redondeo de punto flotante en la interfaz. Si en el futuro se necesita otra moneda o centavos, se migra a unidades menores (centavos) con un cambio localizado en `packages/core`.
