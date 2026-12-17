import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { type Feature, puede, verificarLicencia } from '@canchas/core';
import { LicenciaEntrada, PlanDemo } from '@canchas/contracts';
import { predio } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { sembrarDemo } from '../demo/semilla.js';
import { ErrorApi, leerCuerpo } from '../errores.js';
import { ID_PREDIO, licenciaActiva, registrarAuditoria } from '../servicios.js';
import { soloAdmin } from '../sesion.js';

const FEATURES: Feature[] = [
  'agenda', 'clientes', 'plano', 'whatsapp-link', 'lista-espera', 'excel', 'backup', 'caja-simple',
  'torneos', 'portal-exportable', 'cantina', 'nube-sync', 'panel-remoto', 'reservas-web', 'qr-posnet',
  'pago-dividido', 'email-ics', 'promos-email', 'portal-en-vivo',
];

const MOTIVOS = {
  formato: 'El código no tiene un formato válido',
  firma: 'El código no es válido para este sistema',
  contenido: 'El código está dañado',
  'sin-equipo': 'Esta licencia no está hecha para esta PC. Pedí una nueva pasando el código de equipo que ves en pantalla.',
  'otro-equipo': 'Esta licencia es de otra PC. Pedí una nueva pasando el código de equipo que ves en pantalla.',
};

export function rutasLicencia() {
  const r = new Hono<Entorno>();

  /** Plan vigente y qué funciones habilita (la web oculta o pone candado según esto). */
  r.get('/licencia', (c) => {
    const app = c.get('app');
    const lic = licenciaActiva(app);
    return c.json({
      demo: app.demo,
      equipo: app.equipo ?? null,
      licencia: lic ? { plan: lic.plan, modulos: lic.modulos, soporte: lic.soporte, soporteHasta: lic.soporteHasta, predio: lic.predio } : null,
      features: Object.fromEntries(FEATURES.map((f) => [f, puede(lic, f)])),
    });
  });

  r.put('/licencia', soloAdmin, async (c) => {
    const app = c.get('app');
    if (app.demo) throw new ErrorApi(409, 'demo', 'En modo demo el plan se cambia con el selector de plan');
    const { codigo } = await leerCuerpo(c, LicenciaEntrada);
    const res = verificarLicencia(codigo, app.clavePublica, app.reloj.hoy(), app.equipo);
    if (!res.ok) throw new ErrorApi(400, 'licencia-invalida', MOTIVOS[res.motivo]);
    app.db.update(predio).set({ licencia: codigo }).where(eq(predio.id, ID_PREDIO)).run();
    registrarAuditoria(app.db, { usuarioId: c.get('usuario').id, accion: 'licencia.instalar', entidad: 'predio', entidadId: ID_PREDIO, despues: { plan: res.licencia.plan, modulos: res.licencia.modulos } });
    return c.json({ plan: res.licencia.plan, modulos: res.licencia.modulos, soporteVigente: res.soporteVigente });
  });

  // ---------- Solo modo demo ----------

  r.put('/demo/plan', async (c) => {
    const app = c.get('app');
    if (!app.demo) throw new ErrorApi(404, 'no-encontrado', 'No disponible');
    const { plan, modulos } = await leerCuerpo(c, PlanDemo);
    app.licenciaDemo = { ...app.licenciaDemo, plan, modulos: [...new Set(modulos)] };
    return c.json({ plan, modulos: app.licenciaDemo.modulos });
  });

  r.post('/demo/reiniciar', (c) => {
    const app = c.get('app');
    if (!app.demo) throw new ErrorApi(404, 'no-encontrado', 'No disponible');
    sembrarDemo(app.db, app.reloj.hoy(), { reiniciar: true });
    return c.json({ ok: true });
  });

  return r;
}
