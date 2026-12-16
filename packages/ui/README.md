# @canchas/ui — Sistema visual Potrero

Identidad visual del gestor de canchas: papel de planilla con red de arco, cal en el césped, costuras de pelota, estadio iluminado de noche, tipografía de tablero y sellos de planillero.

## Uso

```tsx
import '@canchas/ui/fuentes.css';  // fuentes locales: funciona sin internet
import '@canchas/ui/potrero.css';
import { RaizPotrero, EncabezadoClub, Navegacion, Boton, Sello } from '@canchas/ui';

<RaizPotrero tema={modoNoche ? 'noche' : 'dia'}>
  <EncabezadoClub nombre={predio.nombre} logoUrl={predio.logoUrl} fecha="Lun 14/12" hora="16:55" />
  <Navegacion items={secciones} activo={seccion} onCambiar={setSeccion} />
  <Boton icono={<IconoWhatsapp />}>Recordar por WhatsApp</Boton>
  <Sello tono="en-juego">En juego</Sello>
</RaizPotrero>
```

`RaizPotrero` aplica el tema, las texturas, el **puntero con pelota** en todo lo clickeable y la **pelota que pica** en cada click (desactivable con `pique={false}`; respeta `prefers-reduced-motion`).

## Qué incluye

| Archivo | Contenido |
|---|---|
| `src/tokens.ts` | Paletas `dia` y `noche`, colores fijos y tipografías. Única fuente de verdad. |
| `src/texturas.ts` | Red hexagonal, grano, desgaste de tinta, pelota y cursor como SVG `data:` (sin archivos externos). |
| `src/contraste.ts` | Cálculo WCAG usado por los tests. |
| `src/pique.ts` | Efecto de pelota al click (JS puro, sirve también fuera de React). |
| `src/componentes/` | `RaizPotrero`, `EncabezadoClub`, `BotonEncabezado`, `Navegacion`, `Tarjeta`, `Boton`, `Campo`, `Chip`, `Sello`, `Racha`, `OpcionGrande`, `Pizarron`, `LineaPizarron`, `Importe`, `Pelota`, `Escudo`, `Trofeo`, `CanchaSvg`. |
| `src/css/potrero.base.css` | Clases `.ptr-*`. |
| `scripts/generar-css.mjs` | Arma `dist/potrero.css` (variables + texturas + clases) y `dist/fuentes.css`. |
| `scripts/generar-demo.mjs` | Arma `demo/index.html`, el catálogo visual con los componentes reales. |

## Reglas

- **Contraste garantizado por tests:** cada par texto/fondo de los dos temas se verifica contra WCAG AA (4,5:1). Si cambiás un color y deja de leerse en mostrador, el test falla.
- **Clases bajo `.ptr-root`:** no pisan estilos de otras librerías.
- **Estados con `data-*`:** `data-estado="en-juego"` en celdas, `data-tono="pagado"` en sellos, `aria-selected`/`aria-pressed` en navegación y chips. Así el estado visual y el accesible son el mismo.
- **Tablero LED** (`.ptr-led`, `Importe`) solo para reloj, importes de caja y números de torneo.

## Comandos

```bash
pnpm build   # tsc + genera dist/potrero.css y dist/fuentes.css
pnpm test    # contraste, texturas, componentes y efecto de click
pnpm demo    # genera demo/index.html (después de build)
```
