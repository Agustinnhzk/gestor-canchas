# @canchas/desktop

La versión instalada (Windows). Electron abre una ventana con la interfaz y adentro corre la API, escuchando solo en `127.0.0.1` con un puerto al azar.

- Datos: `%APPDATA%\Gestor de canchas\datos\predio.sqlite` (+ `respaldos\`). No se borran al desinstalar.
- `--demo` usa otra carpeta (`datos-demo`): el menú Ayuda → "Abrir la demo de ventas".
- Actualizaciones: si hay internet, al abrir busca una versión nueva en GitHub Releases.

```bash
pnpm escritorio:demo                       # desde la raíz: probarla en tu PC
pnpm --filter @canchas/desktop instalador  # armar el .exe (en Windows); en la práctica lo arma GitHub Actions
```

El instalador necesita `config/clave-publica.txt` (lo crea `pnpm licencias claves`). Ver `docs/OPERACION.md`.
