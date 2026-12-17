import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { abrirBase } from '@canchas/db';
import { crearApp, relojFijo, sembrarDemo } from '../src/app.js';

const dir = mkdtempSync(join(tmpdir(), 'canchas-web-'));
mkdirSync(join(dir, 'assets'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Gestor</title>');
writeFileSync(join(dir, 'assets', 'app.js'), 'console.log(1)');
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('la API sirve la interfaz web', () => {
  const db = abrirBase(':memory:');
  sembrarDemo(db, '2026-12-14');
  const app = crearApp({ db, reloj: relojFijo('2026-12-14', '16:55'), demo: true, clavePublica: '0'.repeat(64), carpetaWeb: dir });

  it('la raíz y cualquier ruta de la app devuelven index.html', async () => {
    for (const ruta of ['/', '/agenda', '/caja/hoy']) {
      const r = await app.request(ruta);
      expect(r.status).toBe(200);
      expect(await r.text()).toContain('<title>Gestor</title>');
    }
  });

  it('los assets se sirven con caché larga', async () => {
    const r = await app.request('/assets/app.js');
    expect(await r.text()).toBe('console.log(1)');
    expect(r.headers.get('cache-control')).toContain('immutable');
  });

  it('la API sigue respondiendo JSON y no cae en index.html', async () => {
    expect(await (await app.request('/api/salud')).json()).toMatchObject({ ok: true });
    expect((await app.request('/api/no-existe')).status).toBe(401);
  });
});
