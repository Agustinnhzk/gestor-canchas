import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { verificarLicencia } from '@canchas/core';
import { crearClaves, emitir, leerClave, leerRegistro, rutas } from '../src/emision.js';

const dir = mkdtempSync(join(tmpdir(), 'licencias-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const r = rutas(join(dir, 'privado'));
const base = { predio: 'Complejo La Redonda, Funes', plan: 'basico' as const, modulos: ['torneos' as const], soporte: 'mensual' as const, soporteHasta: '2027-12-31', hoy: '2026-12-16' };

describe('emisión de licencias', () => {
  it('crea las claves una sola vez', () => {
    const { publica } = crearClaves(r);
    expect(publica).toMatch(/^[0-9a-f]{64}$/);
    expect(() => crearClaves(r)).toThrow(/Ya existe/);
  });

  it('emite un código que la app acepta, lo guarda y lo registra', () => {
    const res = emitir(r, { ...base, telefono: '3415551234', notas: 'Pagó en efectivo' });
    const v = verificarLicencia(res.codigo, leerClave(r.publica), '2026-12-16');
    expect(v).toMatchObject({ ok: true, licencia: { predio: 'Complejo La Redonda, Funes', plan: 'basico', modulos: ['torneos'] }, soporteVigente: true });
    expect(readFileSync(res.archivo, 'utf8')).toContain(res.codigo);
    const reg = leerRegistro(r);
    expect(reg).toHaveLength(1);
    expect(reg[0]).toMatchObject({ predio: 'Complejo La Redonda, Funes', plan: 'basico', modulos: 'torneos', telefono: '3415551234', notas: 'Pagó en efectivo', codigo: res.codigo });
  });

  it('valida los datos', () => {
    expect(() => emitir(r, { ...base, predio: ' ' })).toThrow(/predio/);
    expect(() => emitir(r, { ...base, soporteHasta: '31/12/2027' })).toThrow(/AAAA-MM-DD/);
    expect(() => emitir(r, { ...base, soporteHasta: '2026-01-01' })).toThrow(/antes de hoy/);
  });

  it('sin claves avisa qué hacer', () => {
    expect(() => emitir(rutas(join(dir, 'otra')), base)).toThrow(/pnpm licencias claves/);
  });
});
