import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { afterAll, describe, expect, it } from 'vitest';
import { abrirBase } from '@canchas/db';
import { crearApp, relojFijo, sembrarDemo, USUARIOS_DEMO } from '../src/app.js';
import { entorno } from './ayuda.js';

const dir = mkdtempSync(join(tmpdir(), 'canchas-datos-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('primer inicio', () => {
  const app = crearApp({ db: abrirBase(':memory:'), reloj: relojFijo('2026-12-14', '10:00'), demo: false, clavePublica: '0'.repeat(64) });
  const pedir = (m: string, r: string, b?: unknown, t?: string) =>
    app.request(r, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, ...(b ? { body: JSON.stringify(b) } : {}) });

  it('una instalación nueva pide configurar el predio y el administrador, una sola vez', async () => {
    expect(await (await pedir('GET', '/api/instalacion')).json()).toEqual({ necesaria: true });
    const mal = await pedir('POST', '/api/instalacion', { predio: { nombre: 'X', caracteristica: '0341' }, admin: { nombre: 'Ana', pin: '12' } });
    expect(mal.status).toBe(400);
    const r = await pedir('POST', '/api/instalacion', { predio: { nombre: 'La Redonda', caracteristica: '341' }, admin: { nombre: 'Ana', pin: '4321' } });
    expect(r.status).toBe(201);
    const { token, usuario } = (await r.json()) as any;
    expect(usuario).toMatchObject({ nombre: 'Ana', rol: 'admin' });
    expect(await (await pedir('GET', '/api/instalacion')).json()).toEqual({ necesaria: false });
    expect((await pedir('POST', '/api/instalacion', { predio: { nombre: 'Otro', caracteristica: '341' }, admin: { nombre: 'B', pin: '1111' } })).status).toBe(409);
    // Sin licencia: puede ver el predio pero no operar.
    expect(((await (await pedir('GET', '/api/predio', undefined, token)).json()) as any).nombre).toBe('La Redonda');
    expect((await pedir('GET', '/api/agenda', undefined, token)).status).toBe(402);
  });
});

describe('Excel', () => {
  it('exporta clientes, turnos y caja como .xlsx', async () => {
    const e = entorno();
    const admin = await e.ingresar('admin');
    for (const ruta of ['/api/exportar/clientes.xlsx', '/api/exportar/turnos.xlsx?desde=2026-12-01&hasta=2026-12-31', '/api/exportar/caja.xlsx?desde=2026-12-01&hasta=2026-12-31']) {
      const r = await e.app.request(ruta, { headers: { authorization: `Bearer ${admin}` } });
      expect(r.status).toBe(200);
      expect(r.headers.get('content-disposition')).toMatch(/attachment; filename=".+\.xlsx"/);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await r.arrayBuffer());
      expect(wb.worksheets[0]!.rowCount).toBeGreaterThan(1);
    }
  });

  it('importa clientes con vista previa, sin duplicar los que ya existen', async () => {
    const e = entorno();
    const admin = await e.ingresar('admin');
    const csv = 'Nombre;Teléfono\nPablo Ruiz;0341 15 555-1234\nNueva Persona;341 600 1111\nSin Tel;\n';
    const subir = (confirmar: boolean) =>
      e.app.request(`/api/importar/clientes${confirmar ? '?confirmar=1' : ''}`, { method: 'POST', headers: { authorization: `Bearer ${admin}`, 'x-nombre-archivo': 'clientes.csv' }, body: csv });
    const previa = (await (await subir(false)).json()) as any;
    expect(previa).toMatchObject({ confirmado: false, nuevos: 1, yaExistian: 1, errores: [{ fila: 4, motivo: 'Teléfono inválido: ""' }] });
    expect((await e.pedir<any[]>('GET', '/api/clientes?q=Nueva', undefined, admin)).cuerpo).toHaveLength(0);
    await subir(true);
    await subir(true); // dos veces: no duplica
    expect((await e.pedir<any[]>('GET', '/api/clientes?q=Nueva', undefined, admin)).cuerpo).toHaveLength(1);
  });

  it('un empleado no puede importar', async () => {
    const e = entorno();
    const sofia = await e.ingresar('empleada');
    const r = await e.app.request('/api/importar/clientes', { method: 'POST', headers: { authorization: `Bearer ${sofia}`, 'x-nombre-archivo': 'x.csv' }, body: 'Nombre,Teléfono\n' });
    expect(r.status).toBe(403);
  });
});

describe('respaldos', () => {
  it('crear, listar y descargar; nombres de archivo seguros', async () => {
    const db = abrirBase(':memory:');
    sembrarDemo(db, '2026-12-14');
    const app = crearApp({ db, reloj: relojFijo('2026-12-14', '10:00'), demo: true, clavePublica: '0'.repeat(64), carpetaRespaldos: dir });
    const t = ((await (await app.request('/api/sesion', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuarioId: USUARIOS_DEMO.admin.id, pin: '1234' }) })).json()) as any).token;
    const h = { authorization: `Bearer ${t}` };
    const nuevo = (await (await app.request('/api/respaldos', { method: 'POST', headers: h })).json()) as any;
    expect(nuevo.archivo).toMatch(/^predio-\d{4}-\d{2}-\d{2}_\d{4}\.sqlite$/);
    const lista = (await (await app.request('/api/respaldos', { headers: h })).json()) as any[];
    expect(lista[0].archivo).toBe(nuevo.archivo);
    const desc = await app.request(`/api/respaldos/${nuevo.archivo}`, { headers: h });
    expect(desc.status).toBe(200);
    expect((await desc.arrayBuffer()).byteLength).toBeGreaterThan(10_000);
    expect((await app.request('/api/respaldos/..%2F..%2Fetc%2Fpasswd', { headers: h })).status).toBe(404);
  });
});
