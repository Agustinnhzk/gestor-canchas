import { and, asc, desc, eq, isNull, like, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { ConfigTarifas } from '@canchas/core';
import { CanchaEntrada, CanchaParche, PredioParche, UsuarioEntrada, UsuarioParche, z } from '@canchas/contracts';
import { auditoria, canchas, clientes, predio, turnos, usuarios, uuidv7 } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { telefonoNormalizado } from '../clientes.js';
import { ErrorApi, leerCuerpo, noEncontrado, validar } from '../errores.js';
import { ahoraIso, ID_PREDIO, leerPredio, registrarAuditoria } from '../servicios.js';
import { type Sesiones, hashearPin, soloAdmin } from '../sesion.js';

/** JSON → objeto sin claves `undefined` (los tipos del dominio usan propiedades opcionales exactas). */
const limpio = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function rutasPredio(sesiones: Sesiones) {
  const r = new Hono<Entorno>();

  // ---------- Predio ----------

  r.get('/predio', (c) => {
    const { licencia: _l, ...p } = leerPredio(c.get('app').db);
    return c.json(p);
  });

  r.patch('/predio', soloAdmin, async (c) => {
    const { db } = c.get('app');
    const cambios = await leerCuerpo(c, PredioParche);
    const antes = leerPredio(db);
    const { tarifas, ...resto } = cambios;
    db.update(predio)
      .set({ ...limpio(resto), ...(tarifas ? { tarifas: limpio(tarifas) as ConfigTarifas } : {}), actualizadoEn: ahoraIso() })
      .where(eq(predio.id, ID_PREDIO))
      .run();
    registrarAuditoria(db, {
      usuarioId: c.get('usuario').id,
      accion: 'predio.modificar',
      entidad: 'predio',
      entidadId: ID_PREDIO,
      antes: { ...antes, logo: antes.logo ? '(logo)' : null, licencia: undefined },
      despues: { ...cambios, logo: cambios.logo ? '(logo)' : cambios.logo },
    });
    const { licencia: _l, ...p } = leerPredio(db);
    return c.json(p);
  });

  // ---------- Canchas ----------

  r.get('/canchas', (c) => {
    const { db } = c.get('app');
    return c.json(
      db.select().from(canchas).where(isNull(canchas.eliminadoEn)).orderBy(asc(canchas.orden), asc(canchas.nombre)).all(),
    );
  });

  const validarComponentes = (db: Entorno['Variables']['app']['db'], componentes: string[], propia?: string) => {
    for (const id of componentes) {
      if (id === propia) throw new ErrorApi(400, 'componentes', 'Una cancha no puede componerse de sí misma');
      const comp = db.select().from(canchas).where(and(eq(canchas.id, id), isNull(canchas.eliminadoEn))).get();
      if (!comp) throw new ErrorApi(400, 'componentes', 'Una de las canchas que la forman no existe');
      if (comp.componentes.length) throw new ErrorApi(400, 'componentes', 'Una cancha compuesta solo puede formarse con canchas simples');
    }
  };

  r.post('/canchas', soloAdmin, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, CanchaEntrada);
    validarComponentes(db, e.componentes);
    const id = uuidv7();
    db.insert(canchas).values({ id, ...limpio(e) }).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'cancha.crear', entidad: 'cancha', entidadId: id, despues: e });
    return c.json(db.select().from(canchas).where(eq(canchas.id, id)).get(), 201);
  });

  r.patch('/canchas/:id', soloAdmin, async (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const cambios = await leerCuerpo(c, CanchaParche);
    const antes = db.select().from(canchas).where(and(eq(canchas.id, id), isNull(canchas.eliminadoEn))).get();
    if (!antes) throw noEncontrado('La cancha');
    if (cambios.componentes) validarComponentes(db, cambios.componentes, id);
    db.update(canchas).set({ ...limpio(cambios), actualizadoEn: ahoraIso() }).where(eq(canchas.id, id)).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'cancha.modificar', entidad: 'cancha', entidadId: id, antes, despues: cambios });
    return c.json(db.select().from(canchas).where(eq(canchas.id, id)).get());
  });

  /** Posiciones del plano en un solo envío (después de arrastrar varias canchas). */
  r.put('/canchas/plano', soloAdmin, async (c) => {
    const { db } = c.get('app');
    const pos = await leerCuerpo(
      c,
      z.array(z.object({ id: z.string(), planoX: z.number().int().min(0).max(5000), planoY: z.number().int().min(0).max(5000), planoRotacion: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional() })).max(50),
    );
    db.transaction(() => {
      for (const p of pos) {
        const { id, ...resto } = p;
        db.update(canchas).set({ ...limpio(resto), actualizadoEn: ahoraIso() }).where(eq(canchas.id, id)).run();
      }
    });
    return c.json({ ok: true });
  });

  // ---------- Clientes ----------

  r.get('/clientes', (c) => {
    const { db } = c.get('app');
    const q = (c.req.query('q') ?? '').trim().replace(/[%_\\]/g, '').slice(0, 60);
    const digitos = q.replace(/\D/g, '');
    const filtro = q
      ? or(like(clientes.nombre, `%${q}%`), ...(digitos.length >= 3 ? [like(clientes.telefono, `%${digitos}%`)] : []))
      : undefined;
    const lista = db
      .select()
      .from(clientes)
      .where(filtro ? and(isNull(clientes.eliminadoEn), filtro) : isNull(clientes.eliminadoEn))
      .orderBy(asc(clientes.nombre))
      .limit(50)
      .all();
    return c.json(lista);
  });

  /** Autocompletar en mostrador: se tipea el teléfono y aparece el cliente. */
  r.get('/clientes/telefono/:tel', (c) => {
    const { db } = c.get('app');
    const p = leerPredio(db);
    const tel = telefonoNormalizado(c.req.param('tel'), p.caracteristica);
    const cl = db.select().from(clientes).where(and(eq(clientes.telefono, tel), isNull(clientes.eliminadoEn))).get();
    if (!cl) throw noEncontrado('El cliente');
    return c.json(cl);
  });

  r.get('/clientes/:id', (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const cl = db.select().from(clientes).where(eq(clientes.id, id)).get();
    if (!cl) throw noEncontrado('El cliente');
    const historial = db
      .select({ id: turnos.id, fecha: turnos.fecha, inicio: turnos.inicio, estado: turnos.estado, precio: turnos.precio, cancha: canchas.nombre })
      .from(turnos)
      .innerJoin(canchas, eq(canchas.id, turnos.canchaId))
      .where(and(eq(turnos.clienteId, id), isNull(turnos.eliminadoEn)))
      .orderBy(desc(turnos.fecha), desc(turnos.inicio))
      .limit(100)
      .all();
    return c.json({ ...cl, historial, totalTurnos: historial.length });
  });

  // ---------- Usuarios ----------

  /** Lista para la pantalla de ingreso (sin datos sensibles). */
  r.get('/usuarios', (c) => {
    const { db } = c.get('app');
    return c.json(
      db.select({ id: usuarios.id, nombre: usuarios.nombre, rol: usuarios.rol }).from(usuarios).where(eq(usuarios.activo, true)).orderBy(asc(usuarios.nombre)).all(),
    );
  });

  r.post('/usuarios', soloAdmin, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, UsuarioEntrada);
    const id = uuidv7();
    db.insert(usuarios).values({ id, nombre: e.nombre, rol: e.rol, pinHash: hashearPin(e.pin) }).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'usuario.crear', entidad: 'usuario', entidadId: id, despues: { nombre: e.nombre, rol: e.rol } });
    return c.json({ id, nombre: e.nombre, rol: e.rol }, 201);
  });

  r.patch('/usuarios/:id', soloAdmin, async (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const e = await leerCuerpo(c, UsuarioParche);
    const antes = db.select().from(usuarios).where(eq(usuarios.id, id)).get();
    if (!antes) throw noEncontrado('El usuario');
    const quedaSinAdmin =
      antes.rol === 'admin' &&
      (e.rol === 'empleado' || e.activo === false) &&
      (db.select({ n: sql<number>`count(*)` }).from(usuarios).where(and(eq(usuarios.rol, 'admin'), eq(usuarios.activo, true))).get()?.n ?? 0) <= 1;
    if (quedaSinAdmin) throw new ErrorApi(409, 'ultimo-admin', 'Tiene que quedar al menos un administrador activo');
    const { pin, ...resto } = e;
    db.update(usuarios)
      .set({ ...limpio(resto), ...(pin ? { pinHash: hashearPin(pin) } : {}), actualizadoEn: ahoraIso() })
      .where(eq(usuarios.id, id))
      .run();
    if (pin || e.activo === false) sesiones.cerrarDeUsuario(id);
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'usuario.modificar', entidad: 'usuario', entidadId: id, antes: { nombre: antes.nombre, rol: antes.rol, activo: antes.activo }, despues: { ...resto, pin: pin ? '(cambiado)' : undefined } });
    return c.json({ ok: true });
  });

  // ---------- Auditoría ----------

  r.get('/auditoria', soloAdmin, (c) => {
    const { db } = c.get('app');
    const limite = validar(z.coerce.number().int().min(1).max(500), c.req.query('limite') ?? 100);
    return c.json(
      db
        .select({ id: auditoria.id, accion: auditoria.accion, entidad: auditoria.entidad, entidadId: auditoria.entidadId, antes: auditoria.antes, despues: auditoria.despues, creadoEn: auditoria.creadoEn, usuario: usuarios.nombre })
        .from(auditoria)
        .leftJoin(usuarios, eq(usuarios.id, auditoria.usuarioId))
        .orderBy(desc(auditoria.id))
        .limit(limite)
        .all(),
    );
  });

  return r;
}
