import { describe, expect, it } from 'vitest';
import {
  cursorPelota,
  geometriaPelota,
  svgADataUri,
  svgPelota,
  svgRed,
  temas,
  variablesCss,
  variablesTexturas,
} from '../src/index.js';

const decodificar = (uri: string) => decodeURIComponent(uri.replace(/^url\("data:image\/svg\+xml,/, '').replace(/"\)$/, ''));

describe('texturas como data URI', () => {
  it('se embeben codificadas y sin comillas dobles sueltas', () => {
    const uri = svgADataUri(svgRed('#10371E', 0.16, 1.1));
    expect(uri.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(uri.slice(5, -2)).not.toContain('"');
    expect(decodificar(uri)).toContain("stroke-opacity='0.16'");
  });

  it('la red del modo día es más visible que antes del ajuste', () => {
    expect(temas.dia.redOpacidad).toBeGreaterThanOrEqual(0.15);
  });

  it('cada tema define red y grano', () => {
    for (const p of Object.values(temas)) {
      const v = variablesTexturas(p);
      expect(Object.keys(v)).toEqual(['--ptr-tex-red', '--ptr-tex-grano']);
    }
  });
});

describe('pelota', () => {
  it('1 pentágono central + 5 periféricos y 15 costuras', () => {
    const g = geometriaPelota();
    expect(g.pentagonos).toHaveLength(6);
    expect(g.costuras).toHaveLength(15);
  });

  it('es determinista', () => {
    expect(svgPelota(24)).toBe(svgPelota(24));
  });

  it('cursor: pelota de 24 px con punto activo al centro y respaldo pointer', () => {
    const c = cursorPelota(24);
    expect(c).toMatch(/^url\("data:image\/svg\+xml,.+"\) 12 12, pointer$/);
    expect(decodificar(c.split(' 12 12')[0]!)).toContain("width='24'");
  });
});

describe('variables CSS', () => {
  it('nombres en kebab-case con prefijo ptr', () => {
    const v = variablesCss(temas.dia);
    expect(v['--ptr-en-juego-texto']).toBe('#FFFFFF');
    expect(v['--ptr-nav-activo-fondo']).toBe('#E9B824');
    expect(Object.keys(v).some((k) => k.includes('red-'))).toBe(false);
  });

  it('los dos temas definen exactamente los mismos tokens', () => {
    expect(Object.keys(variablesCss(temas.noche)).sort()).toEqual(Object.keys(variablesCss(temas.dia)).sort());
  });
});
