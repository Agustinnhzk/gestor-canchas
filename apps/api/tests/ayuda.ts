import { abrirBase } from '@canchas/db';
import { USUARIOS_DEMO, crearApp, relojFijo, sembrarDemo } from '../src/app.js';

export const HOY = '2026-12-14'; // lunes
export const HORA = '16:55';

/** App con base en memoria, datos de demo y reloj fijo. */
export function entorno(opciones: { demo?: boolean; clavePublica?: string; equipo?: string } = {}) {
  const db = abrirBase(':memory:');
  const reloj = relojFijo(HOY, HORA);
  sembrarDemo(db, HOY);
  const app = crearApp({ db, reloj, demo: opciones.demo ?? true, clavePublica: opciones.clavePublica ?? '0'.repeat(64), equipo: opciones.equipo });

  async function pedir<T = any>(metodo: string, ruta: string, cuerpo?: unknown, token?: string) {
    const res = await app.request(ruta, {
      method: metodo,
      headers: {
        ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}),
    });
    return { status: res.status, cuerpo: (await res.json()) as T, headers: res.headers };
  }

  async function ingresar(quien: 'admin' | 'empleada' = 'admin') {
    const u = USUARIOS_DEMO[quien];
    const r = await pedir<{ token: string }>('POST', '/api/sesion', { usuarioId: u.id, pin: u.pin });
    if (r.status !== 200) throw new Error(`No pudo ingresar: ${JSON.stringify(r.cuerpo)}`);
    return r.cuerpo.token;
  }

  return { app, db, pedir, ingresar };
}
