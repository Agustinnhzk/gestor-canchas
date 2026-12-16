# ADR 0002 — Planes por licencia firmada, no por ramas

**Estado:** aceptada · 2026-12-11

## Contexto

Se venden plan Básico, plan Pro y módulos (Torneos, Caja) combinables. Mantener una rama por combinación multiplica el trabajo y desincroniza los arreglos.

## Decisión

- Un único instalador para todos los predios.
- Una licencia JSON firmada con **Ed25519** define plan, módulos, modalidad de soporte y vencimiento del soporte.
- La app trae solo la **clave pública**: verifica sin internet, no puede emitir.
- La **clave privada** vive solo en el servicio de licencias (`apps/licencias`). Nunca en el repo (`*.key` y `keys/` están en `.gitignore`).
- `puede(licencia, feature)` en `packages/core` es el único lugar que decide qué se habilita.
- Las funciones Pro pasan además por el servidor, que vuelve a validar la licencia.
- Vencido el soporte, la app sigue funcionando; solo deja de recibir actualizaciones y soporte.

## Consecuencias

- Cambiar de plan = enviar una licencia nueva, sin reinstalar.
- Editar la licencia a mano invalida la firma.
- Los módulos 100% locales (Torneos, Caja) solo están protegidos por la firma; se acepta ese riesgo para el segmento de predios chicos.
