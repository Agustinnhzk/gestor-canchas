import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CARPETA_MIGRACIONES } from '@canchas/db';
import { iniciarServidorLocal } from '../src/servidor-local.js';

const dir = mkdtempSync(join(tmpdir(), 'canchas-escritorio-'));
const web = join(dir, 'web');
mkdirSync(web);
writeFileSync(join(web, 'index.html'), '<!doctype html><title>Gestor</title>');
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('servidor local de la app de escritorio', () => {
  it('instalación nueva: crea la base, sirve la web solo en 127.0.0.1 y pide el primer inicio', async () => {
    const s = await iniciarServidorLocal({ carpetaDatos: join(dir, 'datos'), carpetaWeb: web, migraciones: CARPETA_MIGRACIONES, clavePublica: '0'.repeat(64) });
    try {
      expect(s.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(await (await fetch(s.url)).text()).toContain('<title>Gestor</title>');
      expect(await (await fetch(`${s.url}/api/instalacion`)).json()).toEqual({ necesaria: true });
      expect(existsSync(join(dir, 'datos', 'predio.sqlite'))).toBe(true);
    } finally {
      await s.cerrar();
    }
  });

  it('modo demo con su propia carpeta de datos', async () => {
    const s = await iniciarServidorLocal({ carpetaDatos: join(dir, 'datos-demo'), carpetaWeb: web, migraciones: CARPETA_MIGRACIONES, clavePublica: '0'.repeat(64), demo: true });
    try {
      expect(await (await fetch(`${s.url}/api/salud`)).json()).toMatchObject({ ok: true, demo: true });
    } finally {
      await s.cerrar();
    }
  });
});
