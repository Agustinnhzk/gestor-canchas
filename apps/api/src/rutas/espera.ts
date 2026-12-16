import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { canchasLibres, cuandoEnPalabras, linkWhatsapp } from '@canchas/core';
import { EsperaEntrada, EstadoEsperaEntrada, zFecha } from '@canchas/contracts';
import { type BaseDeDatos, canchas, espera, uuidv7 } from '@canchas/db';
import { telefonoNormalizado } from '../clientes.js';
import type { Entorno } from '../contexto.js';
import { leerCuerpo, noEncontrado, validar } from '../errores.js';
import { ahoraIso, canchasDisponibilidad, leerPredio, ocupacionesCerca, registrarAuditoria, requiereFeature } from '../servicios.js';

/**
 * Lista de espera de un día. Para cada pedido calcula en qué canchas hay lugar AHORA,
 * así la recepción ve al toque si una cancelación le sirve a alguien que esperaba.
 */
export function listaDelDia(db: BaseDeDatos, fecha: string) {
  const filas = db
    .select({ e: espera, cancha: canchas.nombre })
    .from(espera)
    .leftJoin(canchas, eq(canchas.id, espera.canchaId))
    .where(and(eq(espera.fecha, fecha), inArray(espera.estado, ['esperando', 'avisado'])))
    .orderBy(asc(espera.inicio), asc(espera.creadoEn))
    .all();
  if (!filas.length) return [];
  const ocupaciones = ocupacionesCerca(db, fecha);
  const todas = canchasDisponibilidad(db);
  const activas = db.select({ id: canchas.id, nombre: canchas.nombre, tipo: canchas.tipo }).from(canchas).where(and(isNull(canchas.eliminadoEn), eq(canchas.activa, true))).all();
  return filas.map(({ e, cancha }) => {
    const candidatas = e.canchaId ? activas.filter((c) => c.id === e.canchaId) : activas.filter((c) => !e.tipoCancha || c.tipo === e.tipoCancha);
    const libres = canchasLibres(e, candidatas.map((c) => c.id), ocupaciones, todas);
    return { ...e, cancha, canchasLibres: candidatas.filter((c) => libres.includes(c.id)).map((c) => ({ id: c.id, nombre: c.nombre })) };
  });
}

export function rutasEspera() {
  const r = new Hono<Entorno>();
  const f = requiereFeature('lista-espera');

  r.get('/espera', f, (c) => {
    const { db, reloj } = c.get('app');
    return c.json(listaDelDia(db, validar(zFecha, c.req.query('fecha') ?? reloj.hoy())));
  });

  r.post('/espera', f, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, EsperaEntrada);
    const telefono = telefonoNormalizado(e.telefono, leerPredio(db).caracteristica);
    const id = uuidv7();
    db.insert(espera)
      .values({
        id,
        fecha: e.fecha,
        inicio: e.inicio,
        duracionMin: e.duracionMin,
        canchaId: e.canchaId ?? null,
        tipoCancha: e.tipoCancha ?? null,
        nombre: e.nombre,
        telefono,
        notas: e.notas ?? null,
        creadoPor: c.get('usuario').id,
      })
      .run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'espera.crear', entidad: 'espera', entidadId: id, despues: { ...e, telefono } });
    return c.json({ id }, 201);
  });

  r.post('/espera/:id/estado', f, async (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const antes = db.select().from(espera).where(eq(espera.id, id)).get();
    if (!antes) throw noEncontrado('El pedido de la lista de espera');
    const { estado } = await leerCuerpo(c, EstadoEsperaEntrada);
    db.update(espera).set({ estado, actualizadoEn: ahoraIso() }).where(eq(espera.id, id)).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'espera.estado', entidad: 'espera', entidadId: id, antes: { estado: antes.estado }, despues: { estado } });
    return c.json({ ok: true });
  });

  /** Mensaje de WhatsApp para avisar que se liberó el lugar. */
  r.get('/espera/:id/whatsapp', f, (c) => {
    const { db, reloj } = c.get('app');
    const e = db.select().from(espera).where(eq(espera.id, c.req.param('id'))).get();
    if (!e) throw noEncontrado('El pedido de la lista de espera');
    const p = leerPredio(db);
    const mensaje =
      `¡Hola ${e.nombre.split(' ')[0]}! Te escribimos de ${p.nombre}: se liberó una cancha para ` +
      `${cuandoEnPalabras(e.fecha, reloj.hoy())} a las ${e.inicio}. ¿Te la reservamos? Respondé este mensaje y te la dejamos confirmada.`;
    return c.json({ mensaje, link: linkWhatsapp(`549${e.telefono}`, mensaje) });
  });

  return r;
}
