# ADR 0005 — App de escritorio con Electron y demo en un subdominio

**Estado:** aceptada · 2026-12-16

## Contexto

El predio tiene que poder usar el sistema sin internet, en cualquier PC con Windows, sin instalar Node ni configurar nada. Además se necesita una demo para mostrar a clientes y para el portfolio.

## Decisión

- **Electron** empaqueta la misma API + interfaz que la demo. La API escucha solo en `127.0.0.1` (nadie de la red local puede entrar) en un puerto libre.
- Todo el código se junta en un único archivo con esbuild; solo `better-sqlite3` (binario N-API precompilado, no necesita recompilar) y `electron-updater` viajan como dependencias.
- El instalador (NSIS, x64, en español) se arma en **GitHub Actions** sobre Windows. Con un tag `v*` se publica en Releases y las instalaciones se actualizan solas.
- La **demo online** corre la API con `--demo` detrás de Nginx en `demo-canchas.ramreparaciones.com.ar`, con usuario y contraseña, `noindex` y reinicio de datos cada noche.

## Consecuencias

- Instalador de ~90 MB (trae Chromium). Aceptable a cambio de funcionar igual en todas las PCs.
- Para publicar actualizaciones el repo de GitHub tiene que ser público, o hay que configurar un token de lectura.
- Un solo código para la demo, la PC del predio y (más adelante) la nube.
