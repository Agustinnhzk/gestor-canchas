/**
 * Arma la app Hono. Se usa igual embebida en Electron (SQLite local) y en la nube.
 */

import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { bodyLimit } from 'hono/body-limit';
import { eq } from 'drizzle-orm';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { InstalacionEntrada, SesionEntrada } from '@canchas/contracts';
import { PLANTILLA_POR_DEFECTO } from '@canchas/core';
import { predio, usuarios, uuidv7 } from '@canchas/db';
import type { Dependencias, Entorno, EstadoApp } from './contexto.js';
import { ErrorApi, leerCuerpo, manejarError } from './errores.js';
import { rutasCaja } from './rutas/caja.js';
import { rutasCantina } from './rutas/cantina.js';
import { rutasEspera } from './rutas/espera.js';
import { rutasDatos } from './rutas/datos.js';
import { rutasTorneos } from './rutas/torneos.js';
import { ID_PREDIO, licenciaActiva } from './servicios.js';
import { rutasLicencia } from './rutas/licencia.js';
import { rutasPredio } from './rutas/predio.js';
import { rutasTurnos } from './rutas/turnos.js';
import { Sesiones, hashearPin, requiereSesion, verificarPin } from './sesion.js';

export type { Dependencias } from './contexto.js';
export { relojFijo, relojPredio, type Reloj } from './reloj.js';
export { sembrarDemo, USUARIOS_DEMO } from './demo/semilla.js';
export { programarRespaldos, crearRespaldo, listarRespaldos } from './respaldos.js';

const VERSION = '0.1.0';

export function crearApp(deps: Dependencias) {
  const estado: EstadoApp = {
    ...deps,
    licenciaDemo: {
      v: 1,
      id: 'demo',
      predio: 'Demo',
      plan: 'pro',
      modulos: ['torneos', 'caja'],
      soporte: 'mensual',
      emitida: deps.reloj.hoy(),
      soporteHasta: '2099-12-31',
    },
  };
  const sesiones = new Sesiones();
  const app = new Hono<Entorno>();

  app.onError(manejarError);
  app.notFound((c) => c.json({ error: 'no-encontrado', mensaje: 'Ruta inexistente' }, 404));
  app.use('*', secureHeaders());
  // En la demo online: que Google no la indexe.
  if (deps.demo) {
    app.use('*', async (c, next) => {
      await next();
      c.header('X-Robots-Tag', 'noindex, nofollow');
    });
  }
  const muyGrande = (c: Parameters<Parameters<typeof bodyLimit>[0]['onError'] & {}>[0]) => c.json({ error: 'muy-grande', mensaje: 'La solicitud es demasiado grande' }, 413);
  const limiteComun = bodyLimit({ maxSize: 512 * 1024, onError: muyGrande });
  const limiteArchivos = bodyLimit({ maxSize: 3 * 1024 * 1024, onError: muyGrande });
  app.use('/api/*', (c, next) => (c.req.path.startsWith('/api/importar/') ? limiteArchivos(c, next) : limiteComun(c, next)));
  app.use('*', async (c, next) => {
    c.set('app', estado);
    await next();
  });

  // ---------- Públicas ----------

  app.get('/api/salud', (c) => c.json({ ok: true, version: VERSION, demo: deps.demo, hoy: deps.reloj.hoy(), hora: deps.reloj.hora() }));

  app.post('/api/sesion', async (c) => {
    const { usuarioId, pin } = await leerCuerpo(c, SesionEntrada);
    sesiones.verificarBloqueo(usuarioId);
    const u = deps.db.select().from(usuarios).where(eq(usuarios.id, usuarioId)).get();
    if (!u || !u.activo || !verificarPin(pin, u.pinHash)) {
      sesiones.registrarFallo(usuarioId);
      throw new ErrorApi(401, 'pin-incorrecto', 'Usuario o PIN incorrecto');
    }
    sesiones.registrarExito(usuarioId);
    const usuario = { id: u.id, nombre: u.nombre, rol: u.rol };
    return c.json({ token: sesiones.crear(usuario), usuario });
  });

  // Primer inicio de una instalación nueva: crear el predio y el usuario administrador.
  const instalado = () => !!deps.db.select({ id: predio.id }).from(predio).where(eq(predio.id, ID_PREDIO)).get();
  app.get('/api/instalacion', (c) => c.json({ necesaria: !instalado() }));
  app.post('/api/instalacion', async (c) => {
    if (instalado()) throw new ErrorApi(409, 'ya-instalado', 'El sistema ya está configurado');
    const e = await leerCuerpo(c, InstalacionEntrada);
    const adminId = uuidv7();
    deps.db.transaction(() => {
      deps.db.insert(predio).values({
        id: ID_PREDIO,
        nombre: e.predio.nombre,
        caracteristica: e.predio.caracteristica,
        tarifas: { nocturnaActiva: false, franjasNocturnas: [], reglaCruce: 'prorrateo' },
        plantillaWhatsapp: PLANTILLA_POR_DEFECTO,
      }).run();
      deps.db.insert(usuarios).values({ id: adminId, nombre: e.admin.nombre, rol: 'admin', pinHash: hashearPin(e.admin.pin) }).run();
    });
    const usuario = { id: adminId, nombre: e.admin.nombre, rol: 'admin' as const };
    return c.json({ token: sesiones.crear(usuario), usuario }, 201);
  });

  // La lista de usuarios para el ingreso es pública (solo id, nombre y rol).
  const publicas = rutasPredio(sesiones);

  // ---------- Con sesión ----------

  const privado = new Hono<Entorno>();
  privado.use('*', async (c, next) => {
    if (c.req.method === 'GET' && c.req.path === '/api/usuarios') return next();
    return requiereSesion(sesiones)(c, next);
  });
  // Sin licencia válida (fuera de la demo) solo se puede ver el estado e instalar el código.
  const SIN_LICENCIA = new Set(['GET /api/sesion', 'DELETE /api/sesion', 'GET /api/licencia', 'PUT /api/licencia', 'GET /api/predio', 'GET /api/usuarios']);
  privado.use('*', async (c, next) => {
    if (deps.demo || SIN_LICENCIA.has(`${c.req.method} ${c.req.path}`) || licenciaActiva(estado)) return next();
    throw new ErrorApi(402, 'sin-licencia', 'Activá la licencia del sistema para empezar a usarlo');
  });
  privado.get('/sesion', (c) => c.json(c.get('usuario')));
  privado.delete('/sesion', (c) => {
    sesiones.cerrar((c.req.header('authorization') ?? '').slice(7));
    return c.json({ ok: true });
  });
  privado.route('/', publicas);
  privado.route('/', rutasTurnos());
  privado.route('/', rutasCaja());
  privado.route('/', rutasCantina());
  privado.route('/', rutasEspera());
  privado.route('/', rutasLicencia());
  privado.route('/', rutasTorneos());
  privado.route('/', rutasDatos());

  app.route('/api', privado);

  // Interfaz web: archivos estáticos y, para cualquier otra ruta, index.html (la app maneja la navegación).
  if (deps.carpetaWeb) {
    const raiz = deps.carpetaWeb;
    const estaticos = serveStatic({ root: raiz });
    const indice = serveStatic({ path: join(raiz, 'index.html') });
    app.use('*', async (c, next) => {
      if (c.req.path.startsWith('/api/')) return next();
      if (c.req.path.startsWith('/assets/')) c.header('Cache-Control', 'public, max-age=31536000, immutable');
      return estaticos(c, next);
    });
    app.get('*', async (c, next) => (c.req.path.startsWith('/api/') ? next() : indice(c, next)));
  }
  return app;
}

export type AppCanchas = ReturnType<typeof crearApp>;
