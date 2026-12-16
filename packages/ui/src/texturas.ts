/**
 * Texturas e íconos SVG como data URI, para embeber en CSS sin archivos externos.
 * Todo es determinista: el mismo input genera siempre el mismo string.
 */

import type { Paleta } from './tokens.js';

export function svgADataUri(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

/** Malla hexagonal de red de arco. Tile pointy-top de 24 × 41,57 escalado a 36 px de ancho. */
export function svgRed(color: string, opacidad: number, grosor: number): string {
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='62.35' viewBox='0 0 24 41.57'>` +
    `<path d='M0 6.93L12 0L24 6.93M0 6.93V20.78L12 27.71L24 20.78V6.93M12 27.71V41.57' ` +
    `fill='none' stroke='${color}' stroke-opacity='${opacidad}' stroke-width='${grosor}'/></svg>`
  );
}

/** Grano táctil con feTurbulence. tono 0 = oscuro, 1 = claro. */
export function svgGrano(tono: 0 | 1, opacidad: number): string {
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>` +
    `<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 ${tono} 0 0 0 0 ${tono} 0 0 0 0 ${tono} 0 0 0 ${opacidad} 0'/></filter>` +
    `<rect width='180' height='180' filter='url(#g)'/></svg>`
  );
}

/** Máscara de desgaste de tinta para los sellos de planilla. */
export function svgDesgaste(): string {
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='110' height='110'>` +
    `<filter id='w'><feTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/>` +
    `<feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.7 0 0 0 1.8'/></filter>` +
    `<rect width='110' height='110' filter='url(#w)'/></svg>`
  );
}

// ---------- Pelota ----------

export interface GeometriaPelota {
  /** Puntos 'x,y x,y …' de cada pentágono negro (el central primero). */
  pentagonos: string[];
  /** Costuras [x1, y1, x2, y2]. */
  costuras: [number, number, number, number][];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

function pentagono(cx: number, cy: number, r: number, rotacion: number): string {
  return Array.from({ length: 5 }, (_, k) => {
    const a = ((rotacion + k * 72) * Math.PI) / 180;
    return `${r1(cx + r * Math.cos(a))},${r1(cy + r * Math.sin(a))}`;
  }).join(' ');
}

/** Pelota clásica de gajos en un viewBox de 100 × 100. */
export function geometriaPelota(): GeometriaPelota {
  const pentagonos = [pentagono(50, 50, 15, -90)];
  const costuras: [number, number, number, number][] = [];
  const rad = (g: number) => (g * Math.PI) / 180;
  for (let k = 0; k < 5; k++) {
    const a = rad(-90 + k * 72);
    const b = rad(-54 + k * 72);
    const bAnterior = rad(-54 + (k - 1) * 72);
    const x2 = 50 + 30 * Math.cos(a);
    const y2 = 50 + 30 * Math.sin(a);
    costuras.push([r1(50 + 15 * Math.cos(a)), r1(50 + 15 * Math.sin(a)), r1(x2), r1(y2)]);
    pentagonos.push(pentagono(50 + 46 * Math.cos(b), 50 + 46 * Math.sin(b), 14, -54 + k * 72 + 180));
    costuras.push([r1(x2), r1(y2), r1(50 + 38 * Math.cos(b)), r1(50 + 38 * Math.sin(b))]);
    costuras.push([r1(x2), r1(y2), r1(50 + 38 * Math.cos(bAnterior)), r1(50 + 38 * Math.sin(bAnterior))]);
  }
  return { pentagonos, costuras };
}

/** SVG completo de la pelota, para cursores y fondos. */
export function svgPelota(tamano: number): string {
  const { pentagonos, costuras } = geometriaPelota();
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='${tamano}' height='${tamano}' viewBox='0 0 100 100'>` +
    `<defs><clipPath id='c'><circle cx='50' cy='50' r='46'/></clipPath></defs>` +
    `<circle cx='50' cy='50' r='47' fill='#fff' stroke='#111' stroke-width='4'/>` +
    `<g clip-path='url(#c)'>` +
    pentagonos.map((p) => `<polygon points='${p}' fill='#111'/>`).join('') +
    costuras.map(([a, b, c, d]) => `<line x1='${a}' y1='${b}' x2='${c}' y2='${d}' stroke='#111' stroke-width='3'/>`).join('') +
    `</g></svg>`
  );
}

/**
 * Valor de `cursor` con la pelota (24 px, punto activo en el centro).
 * Termina en `pointer` como respaldo si el navegador no carga el SVG.
 */
export function cursorPelota(tamano = 24): string {
  const c = Math.round(tamano / 2);
  return `${svgADataUri(svgPelota(tamano))} ${c} ${c}, pointer`;
}

/** Variables CSS de texturas para un tema. */
export function variablesTexturas(p: Paleta): Record<string, string> {
  return {
    '--ptr-tex-red': svgADataUri(svgRed(p.redColor, p.redOpacidad, p.redGrosor)),
    '--ptr-tex-grano': svgADataUri(svgGrano(p.granoTono, p.granoOpacidad)),
  };
}
