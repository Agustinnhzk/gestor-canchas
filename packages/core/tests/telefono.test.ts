import { describe, expect, it } from 'vitest';
import { formatearTelefonoAR, normalizarTelefonoAR } from '../src/index.js';

const ROSARIO = { caracteristica: '341' };

describe('normalizarTelefonoAR', () => {
  it.each([
    ['0341 15 555-1234'],
    ['341-155551234'],
    ['341 555 1234'],
    ['3415551234'],
    ['+54 9 341 555 1234'],
    ['+54 341 15 555 1234'],
    ['54 9 341 5551234'],
    ['0054 9 341 5551234'],
    ['15 555 1234'],
    ['5551234'],
    ['(0341) 155-551234'],
  ])('"%s" → 5493415551234', (entrada) => {
    const r = normalizarTelefonoAR(entrada, ROSARIO);
    expect(r).toMatchObject({ ok: true, whatsapp: '5493415551234', nacional: '3415551234' });
  });

  it('Buenos Aires (área de 2 dígitos) con 15', () => {
    expect(normalizarTelefonoAR('011 15 4444-5555')).toMatchObject({
      ok: true,
      whatsapp: '5491144445555',
    });
  });

  it('área de 4 dígitos con 15 (ej. Venado Tuerto 3462)', () => {
    expect(normalizarTelefonoAR('03462 15 123456')).toMatchObject({
      ok: true,
      nacional: '3462123456',
    });
  });

  it('número local sin característica configurada → error claro', () => {
    expect(normalizarTelefonoAR('555 1234')).toEqual({
      ok: false,
      motivo: 'falta-caracteristica',
      entrada: '555 1234',
    });
  });

  it('vacío o largo imposible', () => {
    expect(normalizarTelefonoAR('  ')).toMatchObject({ ok: false, motivo: 'vacio' });
    expect(normalizarTelefonoAR('12345678901234', ROSARIO)).toMatchObject({
      ok: false,
      motivo: 'largo-invalido',
    });
  });

  it('15 ambiguo sin característica que desempate → no adivina', () => {
    // '15' aparece después de 2 y de 4 dígitos.
    expect(normalizarTelefonoAR('111515123456')).toMatchObject({ ok: false, motivo: 'ambiguo' });
  });

  it('la característica del predio desempata un 15 ambiguo', () => {
    expect(normalizarTelefonoAR('111515123456', { caracteristica: '11' })).toMatchObject({
      ok: true,
      nacional: '1115123456',
    });
  });
});

describe('formatearTelefonoAR', () => {
  it('formato legible', () => {
    expect(formatearTelefonoAR('3415551234')).toBe('341 555-1234');
    expect(formatearTelefonoAR('1144445555', 2)).toBe('11 4444-5555');
  });
});
