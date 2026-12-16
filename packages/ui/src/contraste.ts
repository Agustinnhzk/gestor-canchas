/**
 * Contraste WCAG 2.x. Se usa en los tests para garantizar que todo se lea
 * en mostrador, en modo día y en modo noche.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parsearColor(c: string): Rgb {
  const hex = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c.trim());
  if (rgba) {
    return { r: +rgba[1]!, g: +rgba[2]!, b: +rgba[3]!, a: rgba[4] === undefined ? 1 : +rgba[4] };
  }
  throw new Error(`Color no soportado: ${c}`);
}

/** Mezcla `color` sobre `fondo` en la proporción dada (como color-mix in srgb). */
export function mezclar(color: string, proporcion: number, fondo: string): string {
  const a = parsearColor(color);
  const b = parsearColor(fondo);
  const m = (x: number, y: number) => Math.round(x * proporcion + y * (1 - proporcion));
  return `#${[m(a.r, b.r), m(a.g, b.g), m(a.b, b.b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function luminancia({ r, g, b }: Rgb): number {
  const canal = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Relación de contraste entre texto y fondo (1 a 21). El texto con alfa se compone sobre el fondo. */
export function contraste(texto: string, fondo: string): number {
  const f = parsearColor(fondo);
  let t = parsearColor(texto);
  if (t.a < 1) {
    t = {
      r: t.r * t.a + f.r * (1 - t.a),
      g: t.g * t.a + f.g * (1 - t.a),
      b: t.b * t.a + f.b * (1 - t.a),
      a: 1,
    };
  }
  const [l1, l2] = [luminancia(t), luminancia(f)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}
