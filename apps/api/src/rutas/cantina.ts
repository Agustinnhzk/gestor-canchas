import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { armarTicket, estadoStock } from '@canchas/core';
import { AjusteStock, ProductoEntrada, ProductoParche, VentaCantinaEntrada, zFecha } from '@canchas/contracts';
import { type BaseDeDatos, pagos, productos, uuidv7 } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { ErrorApi, leerCuerpo, noEncontrado, validar } from '../errores.js';
import { soloAdmin } from '../sesion.js';
import { ahoraIso, registrarAuditoria, requiereFeature } from '../servicios.js';

function listar(db: BaseDeDatos, todos: boolean) {
  return db
    .select()
    .from(productos)
    .where(todos ? isNull(productos.eliminadoEn) : and(isNull(productos.eliminadoEn), eq(productos.activo, true)))
    .orderBy(asc(productos.categoria), asc(productos.orden), asc(productos.nombre))
    .all()
    .map((p) => ({ ...p, estadoStock: estadoStock(p.stock, p.stockMinimo) }));
}

function producto(db: BaseDeDatos, id: string) {
  const p = db.select().from(productos).where(and(eq(productos.id, id), isNull(productos.eliminadoEn))).get();
  if (!p) throw noEncontrado('El producto');
  return p;
}

/** Cantina con stock (módulo Caja). La venta suelta libre sigue en /ventas. */
export function rutasCantina() {
  const r = new Hono<Entorno>();
  const cantina = requiereFeature('cantina');

  /** Productos activos (para vender) o todos con ?todos=1 (para administrar). */
  r.get('/productos', cantina, (c) => c.json(listar(c.get('app').db, c.req.query('todos') === '1')));

  r.post('/productos', cantina, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const e = await leerCuerpo(c, ProductoEntrada);
    const id = uuidv7();
    db.insert(productos).values({ id, ...e }).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'producto.crear', entidad: 'producto', entidadId: id, despues: e });
    return c.json(producto(db, id), 201);
  });

  r.patch('/productos/:id', cantina, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const antes = producto(db, id);
    const { controlarStock, ...e } = await leerCuerpo(c, ProductoParche);
    const stock = controlarStock === undefined ? {} : { stock: controlarStock ? (antes.stock ?? 0) : null };
    db.update(productos).set({ ...e, ...stock, actualizadoEn: ahoraIso() }).where(eq(productos.id, id)).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'producto.editar', entidad: 'producto', entidadId: id, antes, despues: { ...e, ...stock } });
    return c.json(producto(db, id));
  });

  r.delete('/productos/:id', cantina, soloAdmin, (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const antes = producto(db, id);
    db.update(productos).set({ eliminadoEn: ahoraIso(), activo: false }).where(eq(productos.id, id)).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'producto.borrar', entidad: 'producto', entidadId: id, antes });
    return c.json({ ok: true });
  });

  /** Reposición o ajuste de stock, con motivo (queda en auditoría). */
  r.post('/productos/:id/stock', cantina, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const id = c.req.param('id');
    const p = producto(db, id);
    if (p.stock === null) throw new ErrorApi(409, 'sin-control', 'Este producto no lleva control de stock');
    const { cantidad, motivo } = await leerCuerpo(c, AjusteStock);
    if (p.stock + cantidad < 0) throw new ErrorApi(409, 'sin-stock', `No se pueden descontar ${-cantidad}: hay ${p.stock}`);
    db.update(productos).set({ stock: p.stock + cantidad, actualizadoEn: ahoraIso() }).where(eq(productos.id, id)).run();
    registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'producto.stock', entidad: 'producto', entidadId: id, antes: { stock: p.stock }, despues: { stock: p.stock + cantidad, cantidad, motivo } });
    return c.json(producto(db, id));
  });

  /** Venta de mostrador: un movimiento de caja por producto, descuenta stock, todo o nada. */
  r.post('/cantina/ventas', cantina, async (c) => {
    const { db, reloj } = c.get('app');
    const usuario = c.get('usuario');
    const { items, medio } = await leerCuerpo(c, VentaCantinaEntrada);
    const ids: string[] = [];
    let total = 0;
    // better-sqlite3 es sincrónico: todo lo de adentro corre en la misma transacción.
    db.transaction(() => {
      const ticket = armarTicket(items, listar(db, false));
      if (!ticket.ok) {
        if (ticket.motivo === 'sin-stock') {
          const p = producto(db, ticket.productoId);
          throw new ErrorApi(409, 'sin-stock', `No alcanza el stock de ${p.nombre}: quedan ${ticket.disponible}`, { productoId: ticket.productoId, disponible: ticket.disponible });
        }
        throw new ErrorApi(400, 'validacion', 'Hay un producto que no existe o está desactivado', { productoId: ticket.productoId });
      }
      total = ticket.total;
      for (const l of ticket.lineas) {
        const id = uuidv7();
        ids.push(id);
        db.insert(pagos)
          .values({ id, turnoId: null, concepto: l.concepto, monto: l.monto, medio, usuarioId: usuario.id, fecha: reloj.hoy(), hora: reloj.hora(), productoId: l.productoId, cantidad: l.cantidad })
          .run();
        db.update(productos)
          .set({ stock: sql`case when ${productos.stock} is null then null else ${productos.stock} - ${l.cantidad} end`, actualizadoEn: ahoraIso() })
          .where(eq(productos.id, l.productoId))
          .run();
      }
      registrarAuditoria(db, { usuarioId: usuario.id, accion: 'cantina.vender', entidad: 'pago', entidadId: ids[0] ?? null, despues: { items, medio, total } });
    });
    return c.json({ ids, total }, 201);
  });

  /** Lo vendido en el día por producto y lo que hay que reponer. */
  r.get('/cantina/resumen', cantina, (c) => {
    const { db, reloj } = c.get('app');
    const fecha = validar(zFecha, c.req.query('fecha') ?? reloj.hoy());
    const vendidos = db
      .select({
        productoId: pagos.productoId,
        nombre: productos.nombre,
        cantidad: sql<number>`sum(${pagos.cantidad})`.mapWith(Number),
        monto: sql<number>`sum(${pagos.monto})`.mapWith(Number),
      })
      .from(pagos)
      .innerJoin(productos, eq(productos.id, pagos.productoId))
      .where(and(eq(pagos.fecha, fecha), eq(pagos.anulado, false), isNotNull(pagos.productoId)))
      .groupBy(pagos.productoId, productos.nombre)
      .orderBy(sql`sum(${pagos.monto}) desc`)
      .all();
    const reponer = listar(db, false).filter((p) => p.estadoStock === 'bajo' || p.estadoStock === 'agotado');
    return c.json({ fecha, vendidos, reponer });
  });

  return r;
}
