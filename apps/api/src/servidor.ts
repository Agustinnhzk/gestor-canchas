/**
 * Servidor Node. Variables de entorno:
 *   CANCHAS_DB        ruta del archivo SQLite (por defecto ./datos/predio.sqlite)
 *   CANCHAS_PUERTO    puerto (por defecto 3210)
 *   CANCHAS_HOST      interfaz (por defecto 127.0.0.1: solo la PC local)
 *   CANCHAS_DEMO      '1' (o el argumento --demo) = modo demo con datos de ejemplo y selector de plan
 *   CANCHAS_CLAVE_PUBLICA  clave pública Ed25519 (hex) para verificar licencias
 *   CANCHAS_WEB       carpeta de la build de la web (por defecto apps/web/dist si existe)
 */

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { abrirBase } from '@canchas/db';
import { crearApp } from './app.js';
import { sembrarDemo } from './demo/semilla.js';
import { relojPredio } from './reloj.js';
import { programarRespaldos } from './respaldos.js';

const ruta = resolve(process.env.CANCHAS_DB ?? './datos/predio.sqlite');
const puerto = Number(process.env.CANCHAS_PUERTO ?? 3210);
const host = process.env.CANCHAS_HOST ?? '127.0.0.1';
// El argumento --demo funciona igual en Windows (PowerShell/CMD), macOS y Linux.
const demo = process.env.CANCHAS_DEMO === '1' || process.argv.includes('--demo');
// Clave pública de licencias: variable de entorno, o config/clave-publica.txt (la genera `pnpm licencias claves`).
const archivoClave = resolve(dirname(fileURLToPath(import.meta.url)), '../../../config/clave-publica.txt');
const clavePublica = process.env.CANCHAS_CLAVE_PUBLICA ?? (existsSync(archivoClave) ? readFileSync(archivoClave, 'utf8').trim() : '0'.repeat(64));

mkdirSync(dirname(ruta), { recursive: true });
const db = abrirBase(ruta);
const reloj = relojPredio();
if (demo) sembrarDemo(db, reloj.hoy());

const webPorDefecto = resolve(dirname(fileURLToPath(import.meta.url)), '../../web/dist');
const carpetaWeb = process.env.CANCHAS_WEB ?? (existsSync(resolve(webPorDefecto, 'index.html')) ? webPorDefecto : undefined);

const carpetaRespaldos = resolve(dirname(ruta), 'respaldos');
const app = crearApp({ db, reloj, demo, clavePublica, carpetaWeb, carpetaRespaldos });
if (!demo) programarRespaldos(db, carpetaRespaldos);
serve({ fetch: app.fetch, port: puerto, hostname: host }, (info) => {
  console.log(`Gestor de canchas en http://${host === '0.0.0.0' ? 'localhost' : host}:${info.port}${demo ? ' (modo demo)' : ''}`);
  console.log(carpetaWeb ? `Abrí esa dirección en el navegador.` : 'Interfaz web no compilada: solo API (/api).');
  console.log(`Base de datos: ${ruta}`);
});
