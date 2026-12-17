/**
 * Servidor local de la app de escritorio: abre la base en la carpeta de datos del usuario,
 * levanta la API + la interfaz en 127.0.0.1 (solo accesible desde esta PC) en un puerto libre
 * y programa los respaldos diarios. No depende de Electron, así se puede testear.
 */

import { mkdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import { abrirBase } from '@canchas/db';
import { crearApp, programarRespaldos, relojPredio, sembrarDemo } from '@canchas/api';

export interface OpcionesServidorLocal {
  carpetaDatos: string;
  carpetaWeb: string;
  migraciones: string;
  clavePublica: string;
  demo?: boolean;
  /** Código de esta PC: las licencias tienen que estar emitidas para él. */
  equipo?: string;
  /** Puerto fijo (por defecto uno libre al azar). */
  puerto?: number;
}

export async function iniciarServidorLocal(o: OpcionesServidorLocal): Promise<{ url: string; carpetaRespaldos: string; cerrar: () => Promise<void> }> {
  mkdirSync(o.carpetaDatos, { recursive: true });
  const db = abrirBase(join(o.carpetaDatos, 'predio.sqlite'), { migraciones: o.migraciones });
  const reloj = relojPredio();
  if (o.demo) sembrarDemo(db, reloj.hoy());
  const carpetaRespaldos = join(o.carpetaDatos, 'respaldos');
  const app = crearApp({ db, reloj, demo: !!o.demo, clavePublica: o.clavePublica, equipo: o.demo ? undefined : o.equipo, carpetaWeb: o.carpetaWeb, carpetaRespaldos });
  const detenerRespaldos = o.demo ? () => {} : programarRespaldos(db, carpetaRespaldos);

  const servidor = await new Promise<ReturnType<typeof serve>>((ok) => {
    const s = serve({ fetch: app.fetch, port: o.puerto ?? 0, hostname: '127.0.0.1' }, () => ok(s));
  });
  const { port } = servidor.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    carpetaRespaldos,
    cerrar: () =>
      new Promise((ok) => {
        detenerRespaldos();
        servidor.close(() => {
          db.$client.close();
          ok();
        });
      }),
  };
}
