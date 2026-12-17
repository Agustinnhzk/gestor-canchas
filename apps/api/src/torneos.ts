/** Servicio de torneos: crear, armar la vista completa, programar jornadas y cargar resultados. */

import { randomBytes } from 'node:crypto';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import {
  type Desempate,
  type Evento,
  type FilaTabla,
  asignarHorarios,
  calcularTabla,
  codigoCortoJugador,
  credencialJugador,
  estadoJugadores,
  fixtureCopa,
  fixtureGrupos,
  fixtureLiga,
  goleadores,
  nombreRonda,
  puntosFairPlay,
  resolverCruces,
} from '@canchas/core';
import type { TTorneoEntrada } from '@canchas/contracts';
import { type BaseDeDatos, arbitros, canchas, designaciones, equipos, eventos, jugadores, pagos, partidos, predio, torneos, turnos, uuidv7 } from '@canchas/db';
import { ErrorApi, noEncontrado } from './errores.js';
import { ahoraIso, canchasDisponibilidad, ID_PREDIO, ocupacionesCerca } from './servicios.js';

export function secretoCredenciales(db: BaseDeDatos): string {
  const p = db.select({ s: predio.secretoQr }).from(predio).where(eq(predio.id, ID_PREDIO)).get();
  if (p?.s) return p.s;
  const nuevo = randomBytes(32).toString('hex');
  db.update(predio).set({ secretoQr: nuevo }).where(eq(predio.id, ID_PREDIO)).run();
  return nuevo;
}

export function crearTorneo(db: BaseDeDatos, e: TTorneoEntrada): string {
  return db.transaction(() => {
    const id = uuidv7();
    db.insert(torneos)
      .values({
        id,
        nombre: e.nombre,
        formato: e.formato,
        trofeo: e.trofeo,
        modalidad: e.modalidad,
        idaVuelta: e.idaVuelta,
        duracionPartidoMin: e.duracionPartidoMin,
        puntosVictoria: e.puntos.victoria,
        puntosEmpate: e.puntos.empate,
        puntosDerrota: e.puntos.derrota,
        desempates: e.desempates,
        amarillasParaSuspension: e.sanciones.amarillasParaSuspension,
        partidosPorAcumulacion: e.sanciones.partidosPorAcumulacion,
        partidosPorRoja: e.sanciones.partidosPorRoja,
        cantidadGrupos: e.formato === 'grupos' ? (e.cantidadGrupos ?? 2) : null,
        clasificanPorGrupo: e.formato === 'grupos' ? (e.clasificanPorGrupo ?? 2) : null,
        premios: e.premios ?? null,
        precioInscripcion: e.precioInscripcion ?? null,
        usarCredenciales: e.usarCredenciales,
      })
      .run();

    const ids = e.equipos.map((eq, i) => {
      const eid = uuidv7();
      db.insert(equipos)
        .values({ id: eid, torneoId: id, nombre: eq.nombre, colorPrimario: eq.colorPrimario, colorSecundario: eq.colorSecundario, capitan: eq.capitan ?? null, telefonoCapitan: eq.telefonoCapitan ?? null, orden: i })
        .run();
      for (const j of eq.jugadores) {
        db.insert(jugadores).values({ id: uuidv7(), equipoId: eid, nombre: j.nombre, apellido: j.apellido, dni: j.dni ?? null, dorsal: j.dorsal ?? null }).run();
      }
      return eid;
    });

    let fixture;
    try {
      fixture =
        e.formato === 'liga'
          ? fixtureLiga(ids, e.idaVuelta)
          : e.formato === 'copa'
            ? fixtureCopa(ids)
            : fixtureGrupos(ids, e.cantidadGrupos ?? 2, { clasificanPorGrupo: e.clasificanPorGrupo ?? 2, idaVuelta: e.idaVuelta });
    } catch (err) {
      throw new ErrorApi(400, 'fixture', (err as Error).message);
    }
    for (const p of fixture.partidos) {
      db.insert(partidos)
        .values({ id: uuidv7(), torneoId: id, fase: p.fase, grupo: p.grupo, ronda: p.ronda, llave: p.llave, localId: p.local, visitanteId: p.visitante, origenLocal: p.origenLocal, origenVisitante: p.origenVisitante })
        .run();
    }
    db.update(torneos).set({ libres: fixture.libres }).where(eq(torneos.id, id)).run();
    return id;
  });
}

function torneoActivo(db: BaseDeDatos, id: string) {
  const t = db.select().from(torneos).where(and(eq(torneos.id, id), isNull(torneos.eliminadoEn))).get();
  if (!t) throw noEncontrado('El torneo');
  return t;
}

/** Vista completa: equipos, partidos con horario, tablas, goleadores, libres y suspendidos. */
export function vistaTorneo(db: BaseDeDatos, id: string) {
  const t = torneoActivo(db, id);
  const eqs = db.select().from(equipos).where(eq(equipos.torneoId, id)).orderBy(asc(equipos.orden)).all();
  const nombres = new Map(eqs.map((e) => [e.id, e.nombre]));
  const js = eqs.length ? db.select().from(jugadores).where(inArray(jugadores.equipoId, eqs.map((e) => e.id))).all() : [];
  const ps = db
    .select({ p: partidos, fecha: turnos.fecha, inicio: turnos.inicio, cancha: canchas.nombre })
    .from(partidos)
    .leftJoin(turnos, eq(turnos.id, partidos.turnoId))
    .leftJoin(canchas, eq(canchas.id, turnos.canchaId))
    .where(eq(partidos.torneoId, id))
    .orderBy(asc(partidos.ronda), asc(partidos.grupo), asc(partidos.llave))
    .all();
  const evs: Evento[] = ps.length
    ? db.select({ partidoId: eventos.partidoId, jugadorId: eventos.jugadorId, equipoId: eventos.equipoId, tipo: eventos.tipo }).from(eventos).where(inArray(eventos.partidoId, ps.map((x) => x.p.id))).all()
    : [];

  const jugados = ps.filter((x) => x.p.jugado && x.p.localId && x.p.visitanteId);
  const resultados = (filtro: (x: (typeof ps)[number]) => boolean) =>
    jugados.filter(filtro).map((x) => ({ local: x.p.localId!, visitante: x.p.visitanteId!, golesLocal: x.p.golesLocal ?? 0, golesVisitante: x.p.golesVisitante ?? 0 }));
  const reglas = { victoria: t.puntosVictoria, empate: t.puntosEmpate, derrota: t.puntosDerrota, desempates: t.desempates as Desempate[] };
  const fp = puntosFairPlay(evs);

  const tablas: { grupo: string | null; filas: FilaTabla[] }[] = [];
  if (t.formato === 'liga') tablas.push({ grupo: null, filas: calcularTabla(eqs.map((e) => e.id), resultados(() => true), reglas, fp, nombres) });
  if (t.formato === 'grupos') {
    const grupos = [...new Set(ps.filter((x) => x.p.fase === 'grupos').map((x) => x.p.grupo!))].sort();
    for (const g of grupos) {
      const delGrupo = [...new Set(ps.filter((x) => x.p.grupo === g).flatMap((x) => [x.p.localId!, x.p.visitanteId!]))];
      tablas.push({ grupo: g, filas: calcularTabla(delGrupo, resultados((x) => x.p.grupo === g), reglas, fp, nombres) });
    }
  }

  const sanciones = estadoJugadores(
    jugados.map((x) => ({ id: x.p.id, local: x.p.localId!, visitante: x.p.visitanteId! })),
    evs,
    new Map(js.map((j) => [j.id, j.equipoId])),
    { amarillasParaSuspension: t.amarillasParaSuspension, partidosPorAcumulacion: t.partidosPorAcumulacion, partidosPorRoja: t.partidosPorRoja },
  );
  const nombreJugador = new Map(js.map((j) => [j.id, `${j.nombre} ${j.apellido}`]));
  const porRondaPlayoff = new Map<number, number>();
  for (const x of ps) if (x.p.fase === 'playoff') porRondaPlayoff.set(x.p.ronda, (porRondaPlayoff.get(x.p.ronda) ?? 0) + 1);

  // Inscripciones cobradas (no anuladas) y árbitros designados por fecha.
  const inscripciones = eqs.length
    ? db.select({ equipoId: pagos.equipoId, id: pagos.id, monto: pagos.monto, fecha: pagos.fecha }).from(pagos).where(and(inArray(pagos.equipoId, eqs.map((e) => e.id)), eq(pagos.anulado, false))).all()
    : [];
  const listaArbitros = db.select().from(arbitros).where(and(eq(arbitros.torneoId, id), isNull(arbitros.eliminadoEn))).orderBy(asc(arbitros.nombre)).all();
  const desig = db
    .select({ d: designaciones, nombre: arbitros.nombre, anulado: pagos.anulado })
    .from(designaciones)
    .innerJoin(arbitros, eq(arbitros.id, designaciones.arbitroId))
    .leftJoin(pagos, eq(pagos.id, designaciones.pagoId))
    .where(eq(designaciones.torneoId, id))
    .orderBy(asc(designaciones.ronda), asc(arbitros.nombre))
    .all()
    .map((x) => ({ ...x.d, nombre: x.nombre, pagado: !!x.d.pagoId && x.anulado === false }));

  return {
    torneo: t,
    equipos: eqs.map((e) => {
      const ins = inscripciones.find((i) => i.equipoId === e.id);
      return { ...e, jugadores: js.filter((j) => j.equipoId === e.id && j.activo).length, inscripcion: ins ? { pagoId: ins.id, monto: ins.monto, fecha: ins.fecha } : null };
    }),
    arbitros: listaArbitros,
    designaciones: desig,
    partidos: ps.map((x) => ({
      ...x.p,
      local: x.p.localId ? nombres.get(x.p.localId)! : null,
      visitante: x.p.visitanteId ? nombres.get(x.p.visitanteId)! : null,
      nombreRonda: x.p.fase === 'playoff' ? nombreRonda(porRondaPlayoff.get(x.p.ronda)!) : `Fecha ${x.p.ronda}`,
      fecha: x.fecha,
      inicio: x.inicio,
      cancha: x.cancha,
      eventos: evs.filter((e) => e.partidoId === x.p.id).map((e) => ({ ...e, jugador: nombreJugador.get(e.jugadorId) ?? '' })),
    })),
    tablas: tablas.map((tb) => ({ grupo: tb.grupo, filas: tb.filas.map((f) => ({ ...f, nombre: nombres.get(f.equipo)! })) })),
    goleadores: goleadores(evs).slice(0, 20).map((g) => ({ ...g, jugador: nombreJugador.get(g.jugadorId) ?? '', equipo: nombres.get(g.equipoId) ?? '' })),
    libres: t.libres.map((l) => ({ ...l, nombre: nombres.get(l.equipo) ?? '' })),
    suspendidos: [...sanciones.values()]
      .filter((s) => s.partidosSuspendido > 0)
      .map((s) => ({ ...s, jugador: nombreJugador.get(s.jugadorId) ?? '', equipo: nombres.get(js.find((j) => j.id === s.jugadorId)!.equipoId) ?? '' })),
  };
}

/** Plantel de un equipo con estado disciplinario y credencial QR de cada jugador. */
export function plantel(db: BaseDeDatos, torneoId: string, equipoId: string) {
  const v = vistaTorneo(db, torneoId);
  const eq_ = v.equipos.find((e) => e.id === equipoId);
  if (!eq_) throw noEncontrado('El equipo');
  const secreto = secretoCredenciales(db);
  const suspendidos = new Map(v.suspendidos.map((s) => [s.jugadorId, s.partidosSuspendido]));
  const js = db.select().from(jugadores).where(eq(jugadores.equipoId, equipoId)).orderBy(asc(jugadores.dorsal), asc(jugadores.apellido)).all();
  return {
    equipo: eq_,
    torneo: { id: v.torneo.id, nombre: v.torneo.nombre },
    jugadores: js.map((j) => ({ ...j, partidosSuspendido: suspendidos.get(j.id) ?? 0, credencial: credencialJugador(j.id, secreto), codigoCorto: codigoCortoJugador(j.id, secreto) })),
  };
}

/** Recalcula los cruces de playoff que ya se pueden definir y cierra el torneo si terminó. */
function actualizarLlaves(db: BaseDeDatos, torneoId: string) {
  const v = vistaTorneo(db, torneoId);
  const ps = db.select().from(partidos).where(eq(partidos.torneoId, torneoId)).all();
  const posiciones = new Map<string, string[]>();
  for (const tb of v.tablas) {
    if (!tb.grupo) continue;
    const delGrupo = ps.filter((p) => p.grupo === tb.grupo);
    if (delGrupo.every((p) => p.jugado)) posiciones.set(tb.grupo, tb.filas.map((f) => f.equipo));
  }
  const estados = ps.map((p) => ({
    ...p,
    local: p.localId,
    visitante: p.visitanteId,
  }));
  for (const i of resolverCruces(estados, posiciones)) {
    const p = estados[i]!;
    db.update(partidos).set({ localId: p.local, visitanteId: p.visitante, actualizadoEn: ahoraIso() }).where(eq(partidos.id, p.id)).run();
  }
  if (ps.every((p) => p.jugado)) db.update(torneos).set({ estado: 'finalizado', actualizadoEn: ahoraIso() }).where(eq(torneos.id, torneoId)).run();
}

export function cargarResultado(
  db: BaseDeDatos,
  torneoId: string,
  partidoId: string,
  r: { golesLocal: number; golesVisitante: number; penalesLocal?: number | undefined; penalesVisitante?: number | undefined; eventos: { jugadorId: string; tipo: 'gol' | 'amarilla' | 'roja' }[] },
) {
  db.transaction(() => {
    const p = db.select().from(partidos).where(and(eq(partidos.id, partidoId), eq(partidos.torneoId, torneoId))).get();
    if (!p) throw noEncontrado('El partido');
    if (!p.localId || !p.visitanteId) throw new ErrorApi(409, 'sin-equipos', 'Todavía no se sabe quiénes juegan este partido');
    const posterior = p.fase === 'playoff' && db.select().from(partidos).where(and(eq(partidos.torneoId, torneoId), eq(partidos.fase, 'playoff'), eq(partidos.jugado, true))).all().some((x) => x.ronda > p.ronda);
    if (posterior) throw new ErrorApi(409, 'llave-avanzada', 'Ya se jugó la ronda siguiente: no se puede cambiar este resultado');
    const empatado = r.golesLocal === r.golesVisitante;
    if (p.fase === 'playoff' && empatado && (r.penalesLocal === undefined || r.penalesVisitante === undefined || r.penalesLocal === r.penalesVisitante)) {
      throw new ErrorApi(400, 'penales', 'En eliminación directa un empate se define por penales');
    }
    const equipoDe = new Map(
      db.select({ id: jugadores.id, equipoId: jugadores.equipoId }).from(jugadores).where(inArray(jugadores.equipoId, [p.localId, p.visitanteId])).all().map((j) => [j.id, j.equipoId]),
    );
    for (const ev of r.eventos) if (!equipoDe.has(ev.jugadorId)) throw new ErrorApi(400, 'jugador', 'Hay un jugador que no pertenece a ninguno de los dos equipos');
    const golesDe = (eqId: string) => r.eventos.filter((ev) => ev.tipo === 'gol' && equipoDe.get(ev.jugadorId) === eqId).length;
    if (golesDe(p.localId) > r.golesLocal || golesDe(p.visitanteId) > r.golesVisitante) {
      throw new ErrorApi(400, 'goles', 'Hay más goleadores cargados que goles en el resultado');
    }

    db.delete(eventos).where(eq(eventos.partidoId, partidoId)).run();
    for (const ev of r.eventos) db.insert(eventos).values({ id: uuidv7(), partidoId, jugadorId: ev.jugadorId, equipoId: equipoDe.get(ev.jugadorId)!, tipo: ev.tipo }).run();
    db.update(partidos)
      .set({
        jugado: true,
        golesLocal: r.golesLocal,
        golesVisitante: r.golesVisitante,
        penalesLocal: empatado ? (r.penalesLocal ?? null) : null,
        penalesVisitante: empatado ? (r.penalesVisitante ?? null) : null,
        actualizadoEn: ahoraIso(),
      })
      .where(eq(partidos.id, partidoId))
      .run();
    if (p.turnoId) db.update(turnos).set({ estado: 'finalizado', actualizadoEn: ahoraIso() }).where(eq(turnos.id, p.turnoId)).run();
    actualizarLlaves(db, torneoId);
  });
}

/**
 * Programa una jornada: reparte los partidos de esa ronda en las canchas y franja
 * elegidas y crea los turnos de tipo torneo en la agenda.
 */
export function programarRonda(
  db: BaseDeDatos,
  torneoId: string,
  o: { ronda: number; fecha: string; canchas: string[]; desde: string; hasta: string },
  usuarioId: string | null,
) {
  return db.transaction(() => {
    const t = torneoActivo(db, torneoId);
    const nombres = new Map(db.select().from(equipos).where(eq(equipos.torneoId, torneoId)).all().map((e) => [e.id, e.nombre]));
    const deRonda = db
      .select()
      .from(partidos)
      .where(and(eq(partidos.torneoId, torneoId), eq(partidos.ronda, o.ronda), eq(partidos.jugado, false)))
      .orderBy(asc(partidos.grupo), asc(partidos.llave))
      .all()
      .filter((p) => p.localId && p.visitanteId);
    if (!deRonda.length) throw new ErrorApi(409, 'nada-que-programar', 'No hay partidos pendientes con equipos definidos en esa fecha');

    // Si ya estaban programados, se liberan esos turnos y se vuelven a repartir.
    for (const p of deRonda) {
      if (p.turnoId) db.update(turnos).set({ estado: 'cancelado', actualizadoEn: ahoraIso() }).where(eq(turnos.id, p.turnoId)).run();
    }
    const ocupadas = ocupacionesCerca(db, o.fecha).filter((x) => !deRonda.some((p) => p.turnoId === x.id));
    const { asignaciones, sinLugar } = asignarHorarios(
      deRonda.map((p) => p.id),
      { fecha: o.fecha, canchas: o.canchas, desde: o.desde, hasta: o.hasta, duracionMin: t.duracionPartidoMin },
      ocupadas,
      canchasDisponibilidad(db),
    );
    for (const a of asignaciones) {
      const p = deRonda.find((x) => x.id === a.partidoId)!;
      const turnoId = uuidv7();
      db.insert(turnos)
        .values({
          id: turnoId, canchaId: a.canchaId, clienteId: null, fecha: o.fecha, inicio: a.inicio, duracionMin: t.duracionPartidoMin,
          tipo: 'torneo', estado: 'reservado', precio: 0, etiqueta: `${t.nombre}: ${nombres.get(p.localId!)} vs ${nombres.get(p.visitanteId!)}`, creadoPor: usuarioId,
        })
        .run();
      db.update(partidos).set({ turnoId, actualizadoEn: ahoraIso() }).where(eq(partidos.id, p.id)).run();
    }
    for (const id of sinLugar) db.update(partidos).set({ turnoId: null }).where(eq(partidos.id, id)).run();
    return { programados: asignaciones.length, sinLugar: sinLugar.length };
  });
}
