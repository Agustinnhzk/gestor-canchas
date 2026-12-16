# @canchas/web

Interfaz del gestor de canchas (React + Vite) con el sistema visual Potrero (`@canchas/ui`). La misma build se usa en la versión instalada y en la nube: la API la sirve desde `apps/web/dist`.

## Pantallas

| Pantalla | Qué hace |
|---|---|
| Ingreso | Elegir usuario y PIN con teclado numérico grande (sirve en pantalla táctil y con teclado). |
| Agenda | Semana navegable, grilla por media hora con turnos de 60/90/120 min, canchas compuestas bloqueadas, línea de la hora actual. Panel para reservar (autocompleta el cliente por teléfono y avisa ausencias, muestra el precio en vivo) y para cada turno: WhatsApp, cobro, en juego, finalizar, mover, no vino, cancelar. Lista de recordatorios pendientes. |
| Canchas | Plano del predio con el estado a cada hora; el admin arrastra las canchas y guarda. Alta y edición de canchas, incluidas las compuestas. |
| Torneo | Lista, crear (pantalla estilo FIFA con vista previa del fixture), detalle con fixture, programar fecha, cargar resultado, tablas y llave, goleadores y suspendidos, planteles, credenciales para imprimir y acreditación con la cámara. Candado si el plan no lo incluye. |
| Caja | Totales por medio de pago, movimientos, venta suelta, anulación con motivo y arqueo de efectivo. El admin ve la caja de cada empleado. |
| Clientes | Búsqueda por nombre o teléfono y ficha con historial y ausencias. |
| Ajustes (admin) | Nombre, subtítulo, logo, dirección y característica; tarifa nocturna por temporada; plantilla de WhatsApp; usuarios; Excel y respaldos; licencia. |
| Primer inicio / Activación | Al abrir una instalación nueva: datos del predio + usuario dueño, y después pegar el código de licencia. |

En modo demo, el sello **DEMO** debajo de la barra abre el selector de plan (Básico / Pro + módulos) y el botón para reiniciar los datos.

## Desarrollo

```bash
pnpm --filter @canchas/api dev   # API en :3210 (otra terminal, después de pnpm demo o pnpm build)
pnpm --filter @canchas/web dev   # Vite en :5173 con recarga en caliente; /api va a :3210
```
