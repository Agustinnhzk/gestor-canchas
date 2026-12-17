/** Lógica compartida entre rutas: auditoría, licencia activa, lectura del predio y ocupaciones. */

import { and, eq, gte, isNull, lte } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import {
  type CanchaDisponibilidad,
  type Feature,
  type Licencia,
  type Ocupacion,
  diasAFecha,
  fechaADias,
  puede,
  verificarLicencia,
} from '@canchas/core';
import { type BaseDeDatos, auditoria, canchas, predio, turnos, uuidv7 } from '@canchas/db';
import type { Entorno, EstadoApp } from './contexto.js';
import { ErrorApi } from './errores.js';

export const ID_PREDIO = 'predio';

export function registrarAuditoria(
  db: BaseDeDatos,
  datos: { usuarioId: string | null; accion: string; entidad: string; entidadId?: string | null; antes?: unknown; despues?: unknown },
): void {
  db.insert(auditoria)
    .values({
      id: uuidv7(),
      usuarioId: datos.usuarioId,
      accion: datos.accion,
      entidad: datos.entidad,
      entidadId: datos.entidadId ?? null,
      antes: datos.antes ?? null,
      despues: datos.despues ?? null,
    })
    .run();
}

export function leerPredio(db: BaseDeDatos) {
  const p = db.select().from(predio).where(eq(predio.id, ID_PREDIO)).get();
  if (!p) throw new ErrorApi(409, 'sin-configurar', 'El predio todavía no está configurado');
  return p;
}

/** Licencia vigente: la del selector en modo demo, o la firmada guardada en el predio. */
export function licenciaActiva(app: EstadoApp): Licencia | null {
  if (app.demo) return app.licenciaDemo;
  const p = app.db.select({ licencia: predio.licencia }).from(predio).where(eq(predio.id, ID_PREDIO)).get();
  if (!p?.licencia) return null;
  const r = verificarLicencia(p.licencia, app.clavePublica, app.reloj.hoy(), app.equipo);
  return r.ok ? r.licencia : null;
}

export function requiereFeature(f: Feature) {
  return createMiddleware<Entorno>(async (c, next) => {
    if (!puede(licenciaActiva(c.get('app')), f)) {
      throw new ErrorApi(402, 'plan', 'Esta función no está incluida en tu plan', { feature: f });
    }
    await next();
  });
}

export function canchasDisponibilidad(db: BaseDeDatos): CanchaDisponibilidad[] {
  return db
    .select({ id: canchas.id, nombre: canchas.nombre, componentes: canchas.componentes })
    .from(canchas)
    .where(isNull(canchas.eliminadoEn))
    .all();
}

/** Ocupaciones alrededor de una fecha (±1 día, para turnos que pasan la medianoche). */
export function ocupacionesCerca(db: BaseDeDatos, fecha: string): Ocupacion[] {
  const d = fechaADias(fecha);
  return db
    .select({
      id: turnos.id,
      canchaId: turnos.canchaId,
      fecha: turnos.fecha,
      inicio: turnos.inicio,
      duracionMin: turnos.duracionMin,
      tipo: turnos.tipo,
      estado: turnos.estado,
    })
    .from(turnos)
    .where(and(isNull(turnos.eliminadoEn), gte(turnos.fecha, diasAFecha(d - 1)), lte(turnos.fecha, diasAFecha(d + 1))))
    .all();
}

export const ahoraIso = () => new Date().toISOString();
