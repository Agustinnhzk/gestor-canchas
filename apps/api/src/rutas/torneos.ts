import { and, asc, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { codigoCortoJugador, normalizarCodigoCorto, verificarCredencial } from '@canchas/core';
import { AcreditarEntrada, ArbitroEntrada, DesignarArbitros, JugadorEntrada, JugadorParche, MedioEntrada, ProgramarFecha, ResultadoEntrada, TorneoEntrada, TorneoParche } from '@canchas/contracts';
import { type BaseDeDatos, acreditaciones, arbitros, designaciones, equipos, jugadores, pagos, partidos, torneos, uuidv7 } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { ErrorApi, leerCuerpo, noEncontrado } from '../errores.js';
import { ahoraIso, registrarAuditoria, requiereFeature } from '../servicios.js';
import { soloAdmin } from '../sesion.js';
import { cargarResultado, crearTorneo, plantel, programarRonda, secretoCredenciales, vistaTorneo } from '../torneos.js';

/** Busca el jugador cuyo código corto coincide (solo en torneos en curso que usan credenciales). */
function buscarPorCodigoCorto(db: BaseDeDatos, texto: string, secreto: string): string | null {
  const codigo = normalizarCodigoCorto(texto);
  if (!codigo) return null;
  const candidatos = db
    .select({ id: jugadores.id })
    .from(jugadores)
    .innerJoin(equipos, eq(equipos.id, jugadores.equipoId))
    .innerJoin(torneos, eq(torneos.id, equipos.torneoId))
    .where(and(eq(torneos.usarCredenciales, true), isNull(torneos.eliminadoEn)))
    .all();
  return candidatos.find((j) => codigoCortoJugador(j.id, secreto) === codigo)?.id ?? null;
}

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
        usarCredenciales: torneos.usarCredenciales,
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

  // ---------- Ajustes del torneo ----------

  r.patch('/torneos/:id', modulo, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const antes = vistaTorneo(db, id).torneo;
    const cambios = await leerCuerpo(c, TorneoParche);
    db.update(torneos).set({ ...cambios, actualizadoEn: ahoraIso() }).where(eq(torneos.id, id)).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'torneo.editar', entidad: 'torneo', entidadId: id, antes, despues: cambios });
    return c.json(vistaTorneo(db, id).torneo);
  });

  // ---------- Inscripción ----------

  /** Cobra la inscripción de un equipo: entra a la caja de quien la cobra. */
  r.post('/equipos/:id/inscripcion', modulo, async (c) => {
    const { db, reloj } = c.get('app');
    const e = db.select().from(equipos).where(eq(equipos.id, c.req.param('id'))).get();
    if (!e) throw noEncontrado('El equipo');
    const v = vistaTorneo(db, e.torneoId);
    if (!v.torneo.precioInscripcion) throw new ErrorApi(409, 'sin-inscripcion', 'Este torneo no tiene precio de inscripción');
    if (v.equipos.find((x) => x.id === e.id)?.inscripcion) throw new ErrorApi(409, 'ya-pagada', 'La inscripción de este equipo ya está cobrada');
    const { medio } = await leerCuerpo(c, MedioEntrada);
    const id = uuidv7();
    db.insert(pagos)
      .values({ id, turnoId: null, equipoId: e.id, concepto: `Inscripción ${e.nombre} · ${v.torneo.nombre}`, monto: v.torneo.precioInscripcion, medio, usuarioId: c.get('usuario').id, fecha: reloj.hoy(), hora: reloj.hora() })
      .run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'torneo.inscripcion', entidad: 'pago', entidadId: id, despues: { equipo: e.nombre, monto: v.torneo.precioInscripcion, medio } });
    return c.json({ id }, 201);
  });

  // ---------- Árbitros ----------

  r.post('/torneos/:id/arbitros', modulo, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const torneoId = c.req.param('id');
    vistaTorneo(db, torneoId);
    const a = await leerCuerpo(c, ArbitroEntrada);
    const id = uuidv7();
    db.insert(arbitros).values({ id, torneoId, nombre: a.nombre, telefono: a.telefono || null }).run();
    return c.json({ id }, 201);
  });

  r.delete('/arbitros/:id', modulo, soloAdmin, (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const a = db.select().from(arbitros).where(eq(arbitros.id, id)).get();
    if (!a) throw noEncontrado('El árbitro');
    const conPago = db.select({ id: designaciones.id }).from(designaciones).where(and(eq(designaciones.arbitroId, id), isNotNull(designaciones.pagoId))).get();
    if (conPago) {
      // Tiene pagos registrados: se oculta pero queda el historial.
      db.update(arbitros).set({ eliminadoEn: ahoraIso() }).where(eq(arbitros.id, id)).run();
    } else {
      db.delete(designaciones).where(eq(designaciones.arbitroId, id)).run();
      db.delete(arbitros).where(eq(arbitros.id, id)).run();
    }
    return c.json({ ok: true });
  });

  /** Árbitros que dirigen toda una fecha. Reemplaza la designación, salvo a los que ya se les pagó. */
  r.put('/torneos/:id/fechas/:ronda/arbitros', modulo, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const torneoId = c.req.param('id');
    const ronda = Number(c.req.param('ronda'));
    const v = vistaTorneo(db, torneoId);
    if (!Number.isInteger(ronda) || !v.partidos.some((p) => p.ronda === ronda)) throw noEncontrado('La fecha');
    const { arbitros: lista } = await leerCuerpo(c, DesignarArbitros);
    const validos = new Set(v.arbitros.map((a) => a.id));
    if (lista.some((a) => !validos.has(a.arbitroId))) throw new ErrorApi(400, 'validacion', 'Hay un árbitro que no es de este torneo');
    const actuales = v.designaciones.filter((d) => d.ronda === ronda);
    const pagados = actuales.filter((d) => d.pagoId);
    for (const d of pagados) {
      const nuevo = lista.find((a) => a.arbitroId === d.arbitroId);
      if (!nuevo || nuevo.honorario !== d.honorario) throw new ErrorApi(409, 'ya-pagado', `A ${d.nombre} ya se le pagó esta fecha: anulá el pago en la caja para cambiarlo`);
    }
    db.transaction(() => {
      for (const d of actuales) if (!d.pagoId) db.delete(designaciones).where(eq(designaciones.id, d.id)).run();
      for (const a of lista) {
        if (pagados.some((d) => d.arbitroId === a.arbitroId)) continue;
        db.insert(designaciones).values({ id: uuidv7(), torneoId, ronda, arbitroId: a.arbitroId, honorario: a.honorario }).run();
      }
      registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'torneo.arbitros', entidad: 'torneo', entidadId: torneoId, despues: { ronda, arbitros: lista } });
    });
    return c.json(vistaTorneo(db, torneoId).designaciones.filter((d) => d.ronda === ronda));
  });

  /** Pagarle a un árbitro su fecha: sale de la caja como egreso (monto negativo). */
  r.post('/designaciones/:id/pagar', modulo, soloAdmin, async (c) => {
    const { db, reloj } = c.get('app');
    const id = c.req.param('id');
    const d = db.select({ d: designaciones, nombre: arbitros.nombre, torneo: torneos.nombre }).from(designaciones).innerJoin(arbitros, eq(arbitros.id, designaciones.arbitroId)).innerJoin(torneos, eq(torneos.id, designaciones.torneoId)).where(eq(designaciones.id, id)).get();
    if (!d) throw noEncontrado('La designación');
    const v = vistaTorneo(db, d.d.torneoId);
    if (v.designaciones.find((x) => x.id === id)?.pagado) throw new ErrorApi(409, 'ya-pagado', `A ${d.nombre} ya se le pagó esta fecha`);
    if (d.d.honorario <= 0) throw new ErrorApi(409, 'sin-honorario', 'Esta designación no tiene honorario');
    const { medio } = await leerCuerpo(c, MedioEntrada);
    const pagoId = uuidv7();
    db.transaction(() => {
      db.insert(pagos)
        .values({ id: pagoId, turnoId: null, concepto: `Árbitro ${d.nombre} · Fecha ${d.d.ronda} · ${d.torneo}`, monto: -d.d.honorario, medio, usuarioId: c.get('usuario').id, fecha: reloj.hoy(), hora: reloj.hora() })
        .run();
      db.update(designaciones).set({ pagoId, actualizadoEn: ahoraIso() }).where(eq(designaciones.id, id)).run();
      registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'torneo.pagar-arbitro', entidad: 'pago', entidadId: pagoId, despues: { arbitro: d.nombre, ronda: d.d.ronda, monto: d.d.honorario, medio } });
    });
    return c.json({ id: pagoId }, 201);
  });

  // ---------- Acreditación con QR ----------

  /** Escanear la credencial de un jugador: valida la firma sin internet y avisa si está suspendido. */
  r.post('/torneos/acreditar', modulo, async (c) => {
    const { db, reloj } = c.get('app');
    const { codigo } = await leerCuerpo(c, AcreditarEntrada);
    const secreto = secretoCredenciales(db);
    // QR escaneado (código largo) o el código corto impreso abajo, tipeado a mano.
    const jugadorId = verificarCredencial(codigo, secreto) ?? buscarPorCodigoCorto(db, codigo, secreto);
    if (!jugadorId) return c.json({ valida: false, mensaje: 'Credencial no válida para este predio' });
    const j = db.select().from(jugadores).where(eq(jugadores.id, jugadorId)).get();
    if (!j) return c.json({ valida: false, mensaje: 'El jugador ya no existe' });
    const eq_ = db.select().from(equipos).where(eq(equipos.id, j.equipoId)).get()!;
    const v = vistaTorneo(db, eq_.torneoId);
    if (!v.torneo.usarCredenciales) return c.json({ valida: false, mensaje: 'Este torneo no usa credenciales' });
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
