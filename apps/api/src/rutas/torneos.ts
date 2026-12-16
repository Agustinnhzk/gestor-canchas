import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { verificarCredencial } from '@canchas/core';
import { AcreditarEntrada, JugadorEntrada, JugadorParche, ProgramarFecha, ResultadoEntrada, TorneoEntrada } from '@canchas/contracts';
import { acreditaciones, equipos, jugadores, partidos, torneos, uuidv7 } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { ErrorApi, leerCuerpo, noEncontrado } from '../errores.js';
import { ahoraIso, registrarAuditoria, requiereFeature } from '../servicios.js';
import { soloAdmin } from '../sesion.js';
import { cargarResultado, crearTorneo, plantel, programarRonda, secretoCredenciales, vistaTorneo } from '../torneos.js';

export function rutasTorneos() {
  const r = new Hono<Entorno>();
  const modulo = requiereFeature('torneos');

  r.get('/torneos', modulo, (c) => {
    const { db } = c.get('app');
    const lista = db
      .select({
        id: torneos.id,
        nombre: torneos.nombre,
        formato: torneos.formato,
        trofeo: torneos.trofeo,
        modalidad: torneos.modalidad,
        estado: torneos.estado,
        creadoEn: torneos.creadoEn,
        equipos: sql<number>`(select count(*) from equipos e where e.torneo_id = "torneos"."id")`,
        partidos: sql<number>`(select count(*) from partidos p where p.torneo_id = "torneos"."id")`,
        jugados: sql<number>`(select count(*) from partidos p where p.torneo_id = "torneos"."id" and p.jugado = 1)`,
      })
      .from(torneos)
      .where(isNull(torneos.eliminadoEn))
      .orderBy(desc(torneos.id))
      .all();
    return c.json(lista);
  });

  r.post('/torneos', modulo, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, TorneoEntrada);
    const id = crearTorneo(db, e);
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'torneo.crear', entidad: 'torneo', entidadId: id, despues: { nombre: e.nombre, formato: e.formato, equipos: e.equipos.length } });
    return c.json(vistaTorneo(db, id), 201);
  });

  r.get('/torneos/:id', modulo, (c) => c.json(vistaTorneo(c.get('app').db, c.req.param('id'))));

  r.delete('/torneos/:id', modulo, soloAdmin, (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    vistaTorneo(db, id);
    db.update(torneos).set({ eliminadoEn: ahoraIso() }).where(eq(torneos.id, id)).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'torneo.eliminar', entidad: 'torneo', entidadId: id });
    return c.json({ ok: true });
  });

  r.post('/torneos/:id/programar', modulo, async (c) => {
    const { db } = c.get('app');
    const o = await leerCuerpo(c, ProgramarFecha);
    const res = programarRonda(db, c.req.param('id'), o, c.get('usuario').id);
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'torneo.programar', entidad: 'torneo', entidadId: c.req.param('id'), despues: { ...o, ...res } });
    return c.json(res);
  });

  r.post('/torneos/:id/partidos/:pid/resultado', modulo, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, ResultadoEntrada);
    cargarResultado(db, c.req.param('id'), c.req.param('pid'), e);
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'partido.resultado', entidad: 'partido', entidadId: c.req.param('pid'), despues: e });
    return c.json(vistaTorneo(db, c.req.param('id')));
  });

  // ---------- Equipos y jugadores ----------

  r.get('/torneos/:id/equipos/:eid', modulo, (c) => c.json(plantel(c.get('app').db, c.req.param('id'), c.req.param('eid'))));

  r.post('/torneos/:id/equipos/:eid/jugadores', modulo, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, JugadorEntrada);
    const eq_ = db.select().from(equipos).where(and(eq(equipos.id, c.req.param('eid')), eq(equipos.torneoId, c.req.param('id')))).get();
    if (!eq_) throw noEncontrado('El equipo');
    const id = uuidv7();
    db.insert(jugadores).values({ id, equipoId: eq_.id, nombre: e.nombre, apellido: e.apellido, dni: e.dni ?? null, dorsal: e.dorsal ?? null }).run();
    return c.json(plantel(db, c.req.param('id'), eq_.id), 201);
  });

  r.patch('/torneos/:id/jugadores/:jid', modulo, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, JugadorParche);
    const j = db.select().from(jugadores).where(eq(jugadores.id, c.req.param('jid'))).get();
    if (!j) throw noEncontrado('El jugador');
    db.update(jugadores).set({ ...JSON.parse(JSON.stringify(e)), actualizadoEn: ahoraIso() }).where(eq(jugadores.id, j.id)).run();
    return c.json(plantel(db, c.req.param('id'), j.equipoId));
  });

  // ---------- Acreditación con QR ----------

  /** Escanear la credencial de un jugador: valida la firma sin internet y avisa si está suspendido. */
  r.post('/torneos/acreditar', modulo, async (c) => {
    const { db, reloj } = c.get('app');
    const { codigo } = await leerCuerpo(c, AcreditarEntrada);
    const jugadorId = verificarCredencial(codigo, secretoCredenciales(db));
    if (!jugadorId) return c.json({ valida: false, mensaje: 'Credencial no válida para este predio' });
    const j = db.select().from(jugadores).where(eq(jugadores.id, jugadorId)).get();
    if (!j) return c.json({ valida: false, mensaje: 'El jugador ya no existe' });
    const eq_ = db.select().from(equipos).where(eq(equipos.id, j.equipoId)).get()!;
    const v = vistaTorneo(db, eq_.torneoId);
    const susp = v.suspendidos.find((s) => s.jugadorId === j.id)?.partidosSuspendido ?? 0;
    const habilitado = j.activo && susp === 0 && v.torneo.estado === 'en-curso';
    const motivo = !j.activo ? 'Dado de baja del equipo' : susp > 0 ? `Suspendido: le ${susp === 1 ? 'falta 1 partido' : `faltan ${susp} partidos`}` : v.torneo.estado !== 'en-curso' ? 'El torneo terminó' : 'Habilitado para jugar';
    db.insert(acreditaciones).values({ id: uuidv7(), torneoId: eq_.torneoId, jugadorId: j.id, fecha: reloj.hoy(), hora: reloj.hora(), habilitado, usuarioId: c.get('usuario').id }).run();
    return c.json({
      valida: true,
      habilitado,
      mensaje: motivo,
      jugador: { id: j.id, nombre: j.nombre, apellido: j.apellido, dorsal: j.dorsal },
      equipo: { nombre: eq_.nombre, colorPrimario: eq_.colorPrimario, colorSecundario: eq_.colorSecundario },
      torneo: v.torneo.nombre,
    });
  });

  r.get('/torneos/:id/acreditaciones', modulo, (c) => {
    const { db, reloj } = c.get('app');
    const fecha = c.req.query('fecha') ?? reloj.hoy();
    return c.json(
      db
        .select({ hora: acreditaciones.hora, habilitado: acreditaciones.habilitado, nombre: jugadores.nombre, apellido: jugadores.apellido, equipo: equipos.nombre })
        .from(acreditaciones)
        .innerJoin(jugadores, eq(jugadores.id, acreditaciones.jugadorId))
        .innerJoin(equipos, eq(equipos.id, jugadores.equipoId))
        .where(and(eq(acreditaciones.torneoId, c.req.param('id')), eq(acreditaciones.fecha, fecha)))
        .orderBy(asc(acreditaciones.hora))
        .all(),
    );
  });

  void ErrorApi;
  return r;
}
