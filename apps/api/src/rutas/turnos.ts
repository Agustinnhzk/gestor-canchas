import { and, asc, eq, gte, isNull, lte, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  type ConfigTarifas,
  type EstadoTurno,
  PLANTILLA_POR_DEFECTO,
  armarMensaje,
  buscarConflictos,
  cotizarTurno,
  fechaADias,
  linkWhatsapp,
} from '@canchas/core';
import { CambioEstadoTurno, PagoEntrada, RangoFechas, TurnoEntrada, TurnoParche, z, zFecha, zHora, zId } from '@canchas/contracts';

const ConsultaCotizacion = z.object({ canchaId: zId, fecha: zFecha, inicio: zHora, duracionMin: z.number().int().min(15).max(240) });
import { type BaseDeDatos, canchas, clientes, pagos, turnos, uuidv7 } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { obtenerOCrearCliente } from '../clientes.js';
import { ErrorApi, leerCuerpo, noEncontrado, validar } from '../errores.js';
import { ahoraIso, canchasDisponibilidad, leerPredio, ocupacionesCerca, registrarAuditoria, requiereFeature } from '../servicios.js';

// Subconsulta con nombres explícitos: sin alias, "id" se resolvería contra la tabla de pagos.
const pagado = sql<number>`coalesce((select sum(pg.monto) from pagos pg where pg.turno_id = "turnos"."id" and pg.anulado = 0), 0)`;

function consultaTurnos(db: BaseDeDatos) {
  return db
    .select({
      id: turnos.id,
      canchaId: turnos.canchaId,
      cancha: canchas.nombre,
      fecha: turnos.fecha,
      inicio: turnos.inicio,
      duracionMin: turnos.duracionMin,
      tipo: turnos.tipo,
      estado: turnos.estado,
      precio: turnos.precio,
      pagado,
      etiqueta: turnos.etiqueta,
      notas: turnos.notas,
      recordatorioEnviado: turnos.recordatorioEnviado,
      clienteId: turnos.clienteId,
      clienteNombre: clientes.nombre,
      clienteTelefono: clientes.telefono,
      clienteAusencias: clientes.ausencias,
    })
    .from(turnos)
    .innerJoin(canchas, eq(canchas.id, turnos.canchaId))
    .leftJoin(clientes, eq(clientes.id, turnos.clienteId));
}


const conSaldo = <T extends { precio: number; pagado: number }>(t: T) => ({ ...t, saldo: Math.max(0, t.precio - t.pagado) });

function turnoPorId(db: BaseDeDatos, id: string) {
  const t = consultaTurnos(db)
    .where(and(eq(turnos.id, id), isNull(turnos.eliminadoEn)))
    .get();
  if (!t) throw noEncontrado('El turno');
  return conSaldo(t);
}

function verificarDisponible(
  db: BaseDeDatos,
  datos: { id?: string; canchaId: string; fecha: string; inicio: string; duracionMin: number },
) {
  const conflictos = buscarConflictos(datos, ocupacionesCerca(db, datos.fecha), canchasDisponibilidad(db));
  if (conflictos.length) {
    throw new ErrorApi(
      409,
      'ocupado',
      conflictos[0]!.motivo === 'cancha-compuesta'
        ? 'Ese horario choca con otra cancha que comparte el mismo espacio'
        : 'La cancha ya está ocupada en ese horario',
      conflictos.map((cf) => ({ turnoId: cf.ocupacion.id, canchaId: cf.ocupacion.canchaId, inicio: cf.ocupacion.inicio, motivo: cf.motivo })),
    );
  }
}

function canchaActiva(db: BaseDeDatos, id: string) {
  const c = db.select().from(canchas).where(and(eq(canchas.id, id), isNull(canchas.eliminadoEn))).get();
  if (!c) throw noEncontrado('La cancha');
  if (!c.activa) throw new ErrorApi(409, 'cancha-inactiva', 'La cancha está desactivada');
  return c;
}

function cotizar(db: BaseDeDatos, canchaId: string, fecha: string, inicio: string, duracionMin: number) {
  const c = canchaActiva(db, canchaId);
  const p = leerPredio(db);
  return cotizarTurno(
    { precioHora: c.precioHora, ...(c.precioHoraNocturna !== null ? { precioHoraNocturna: c.precioHoraNocturna } : {}) },
    p.tarifas as ConfigTarifas,
    { fecha, inicio, duracionMin },
  );
}

const TRANSICIONES: Record<EstadoTurno, EstadoTurno[]> = {
  reservado: ['en-juego', 'finalizado', 'cancelado', 'ausente'],
  'en-juego': ['finalizado', 'cancelado'],
  finalizado: [],
  cancelado: [],
  ausente: [],
};

export function rutasTurnos() {
  const r = new Hono<Entorno>();

  /** Agenda de un día: canchas activas + turnos (sin cancelados). */
  r.get('/agenda', (c) => {
    const { db, reloj } = c.get('app');
    const fecha = validar(zFecha, c.req.query('fecha') ?? reloj.hoy());
    const lista = consultaTurnos(db)
      .where(and(eq(turnos.fecha, fecha), isNull(turnos.eliminadoEn), ne(turnos.estado, 'cancelado')))
      .orderBy(asc(turnos.inicio))
      .all()
      .map(conSaldo);
    const cs = db
      .select()
      .from(canchas)
      .where(and(isNull(canchas.eliminadoEn), eq(canchas.activa, true)))
      .orderBy(asc(canchas.orden), asc(canchas.nombre))
      .all();
    return c.json({
      fecha,
      canchas: cs,
      turnos: lista,
      recordatoriosPendientes: lista.filter((t) => t.tipo === 'turno' && t.estado === 'reservado' && !t.recordatorioEnviado).length,
    });
  });

  r.get('/turnos', (c) => {
    const { db } = c.get('app');
    const rango = validar(RangoFechas, { desde: c.req.query('desde'), hasta: c.req.query('hasta') });
    if (fechaADias(rango.hasta) - fechaADias(rango.desde) > 62) {
      throw new ErrorApi(400, 'rango-grande', 'Consultá como máximo dos meses por vez');
    }
    const lista = consultaTurnos(db)
      .where(and(gte(turnos.fecha, rango.desde), lte(turnos.fecha, rango.hasta), isNull(turnos.eliminadoEn)))
      .orderBy(asc(turnos.fecha), asc(turnos.inicio))
      .all()
      .map(conSaldo);
    return c.json({ turnos: lista });
  });

  r.get('/turnos/:id', (c) => c.json(turnoPorId(c.get('app').db, c.req.param('id'))));

  /** Cotización sin reservar (para mostrar el precio mientras se completa el formulario). */
  r.get('/cotizacion', (c) => {
    const { db } = c.get('app');
    const q = validar(ConsultaCotizacion, {
      canchaId: c.req.query('canchaId'),
      fecha: c.req.query('fecha'),
      inicio: c.req.query('inicio'),
      duracionMin: Number(c.req.query('duracionMin') ?? 60),
    });
    return c.json(cotizar(db, q.canchaId, q.fecha, q.inicio, q.duracionMin));
  });

  r.post('/turnos', async (c) => {
    const { db } = c.get('app');
    const usuario = c.get('usuario');
    const e = await leerCuerpo(c, TurnoEntrada);

    const resultado = db.transaction(() => {
      canchaActiva(db, e.canchaId);
      verificarDisponible(db, e);
      const p = leerPredio(db);
      const cliente = e.cliente ? obtenerOCrearCliente(db, e.cliente, p.caracteristica) : null;
      const precio = e.tipo === 'turno' ? cotizar(db, e.canchaId, e.fecha, e.inicio, e.duracionMin).total : (e.precio ?? 0);
      const id = uuidv7();
      db.insert(turnos)
        .values({
          id,
          canchaId: e.canchaId,
          clienteId: cliente?.id ?? null,
          fecha: e.fecha,
          inicio: e.inicio,
          duracionMin: e.duracionMin,
          tipo: e.tipo,
          estado: 'reservado',
          precio,
          etiqueta: e.etiqueta ?? null,
          notas: e.notas ?? null,
          creadoPor: usuario.id,
        })
        .run();
      registrarAuditoria(db, { usuarioId: usuario.id, accion: 'turno.crear', entidad: 'turno', entidadId: id, despues: { ...e, precio } });
      return { id, clienteNuevo: cliente?.nuevo ?? false };
    });
    return c.json({ ...turnoPorId(db, resultado.id), clienteNuevo: resultado.clienteNuevo }, 201);
  });

  /** Mover o editar un turno: vuelve a validar disponibilidad y recalcula el precio. */
  r.patch('/turnos/:id', async (c) => {
    const { db } = c.get('app');
    const usuario = c.get('usuario');
    const id = c.req.param('id');
    const cambios = await leerCuerpo(c, TurnoParche);
    db.transaction(() => {
      const antes = turnoPorId(db, id);
      if (antes.estado !== 'reservado') throw new ErrorApi(409, 'estado', 'Solo se pueden modificar turnos reservados');
      const nuevo = {
        id,
        canchaId: cambios.canchaId ?? antes.canchaId,
        fecha: cambios.fecha ?? antes.fecha,
        inicio: cambios.inicio ?? antes.inicio,
        duracionMin: cambios.duracionMin ?? antes.duracionMin,
      };
      canchaActiva(db, nuevo.canchaId);
      verificarDisponible(db, nuevo);
      const precio =
        antes.tipo === 'turno' ? cotizar(db, nuevo.canchaId, nuevo.fecha, nuevo.inicio, nuevo.duracionMin).total : antes.precio;
      db.update(turnos)
        .set({ ...nuevo, notas: cambios.notas ?? antes.notas, precio, actualizadoEn: ahoraIso() })
        .where(eq(turnos.id, id))
        .run();
      registrarAuditoria(db, { usuarioId: usuario.id, accion: 'turno.modificar', entidad: 'turno', entidadId: id, antes, despues: { ...nuevo, precio } });
    });
    return c.json(turnoPorId(db, id));
  });

  r.post('/turnos/:id/estado', async (c) => {
    const { db } = c.get('app');
    const usuario = c.get('usuario');
    const id = c.req.param('id');
    const { estado } = await leerCuerpo(c, CambioEstadoTurno);
    db.transaction(() => {
      const t = turnoPorId(db, id);
      if (!TRANSICIONES[t.estado].includes(estado)) {
        throw new ErrorApi(409, 'transicion', `No se puede pasar de "${t.estado}" a "${estado}"`);
      }
      if (estado === 'ausente' && t.tipo !== 'turno') throw new ErrorApi(409, 'transicion', 'Solo un turno de cliente puede quedar ausente');
      db.update(turnos).set({ estado, actualizadoEn: ahoraIso() }).where(eq(turnos.id, id)).run();
      if (estado === 'ausente' && t.clienteId) {
        db.update(clientes)
          .set({ ausencias: sql`${clientes.ausencias} + 1`, actualizadoEn: ahoraIso() })
          .where(eq(clientes.id, t.clienteId))
          .run();
      }
      registrarAuditoria(db, { usuarioId: usuario.id, accion: `turno.${estado}`, entidad: 'turno', entidadId: id, antes: { estado: t.estado }, despues: { estado } });
    });
    return c.json(turnoPorId(db, id));
  });

  /** Mensaje y link wa.me del recordatorio, con link de Google Calendar incluido. */
  r.get('/turnos/:id/whatsapp', (c) => {
    const { db, reloj } = c.get('app');
    const t = turnoPorId(db, c.req.param('id'));
    if (!t.clienteTelefono || !t.clienteNombre) throw new ErrorApi(409, 'sin-cliente', 'Este turno no tiene cliente');
    const p = leerPredio(db);
    const mensaje = armarMensaje(
      p.plantillaWhatsapp || PLANTILLA_POR_DEFECTO,
      {
        nombreCliente: t.clienteNombre.split(' ')[0]!,
        nombrePredio: p.nombre,
        cancha: t.cancha,
        fecha: t.fecha,
        inicio: t.inicio,
        duracionMin: t.duracionMin,
        ...(p.direccion ? { direccion: p.direccion } : {}),
      },
      reloj.hoy(),
    );
    return c.json({ mensaje, link: linkWhatsapp(`549${t.clienteTelefono}`, mensaje) });
  });

  r.post('/turnos/:id/recordatorio', (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    turnoPorId(db, id);
    db.update(turnos).set({ recordatorioEnviado: true, actualizadoEn: ahoraIso() }).where(eq(turnos.id, id)).run();
    return c.json(turnoPorId(db, id));
  });

  /** Cobro (total o parcial) de un turno. */
  r.post('/turnos/:id/pagos', requiereFeature('caja-simple'), async (c) => {
    const { db, reloj } = c.get('app');
    const usuario = c.get('usuario');
    const id = c.req.param('id');
    const e = await leerCuerpo(c, PagoEntrada);
    const pagoId = db.transaction(() => {
      const t = turnoPorId(db, id);
      if (t.estado === 'cancelado') throw new ErrorApi(409, 'estado', 'El turno está cancelado');
      if (e.monto > t.saldo) {
        throw new ErrorApi(422, 'excede-saldo', `El monto supera el saldo pendiente ($${t.saldo.toLocaleString('es-AR')})`, { saldo: t.saldo });
      }
      const pid = uuidv7();
      db.insert(pagos)
        .values({
          id: pid,
          turnoId: id,
          concepto: e.concepto ?? `Turno ${t.clienteNombre ?? t.etiqueta ?? ''} · ${t.cancha} ${t.inicio}`.trim(),
          monto: e.monto,
          medio: e.medio,
          usuarioId: usuario.id,
          fecha: reloj.hoy(),
          hora: reloj.hora(),
        })
        .run();
      registrarAuditoria(db, { usuarioId: usuario.id, accion: 'pago.crear', entidad: 'pago', entidadId: pid, despues: { turnoId: id, ...e } });
      return pid;
    });
    return c.json({ pagoId, turno: turnoPorId(db, id) }, 201);
  });

  return r;
}
