# @canchas/licencias

Herramienta de RAM (no se instala en los predios) para crear las claves y emitir licencias firmadas. Guarda todo en `licencias-privado/`, que **nunca** se sube a GitHub.

```bash
pnpm licencias claves                                   # una sola vez
pnpm licencias emitir --predio "El Potrero" --plan pro --modulos torneos,caja --soporte mensual --hasta 2027-12-31 --telefono 3415551234
pnpm licencias lista
pnpm licencias verificar <código>   # el texto que le mandaste al cliente
```

## Kit para el pendrive (sin abrir el proyecto)

```bash
pnpm licencias:pendrive
```

Crea `licencias-pendrive/` (no se sube a GitHub) con `Emitir licencia.bat`, `Ver licencias.bat`, la herramienta en un solo archivo y una copia de tus claves. Copiá esa carpeta al pendrive: doble click, contestás las preguntas y el código queda copiado para pegar con Ctrl+V. Necesita Node instalado en la PC.
