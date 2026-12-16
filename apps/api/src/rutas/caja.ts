import { and, asc, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { AnulacionEntrada, MEDIOS_PAGO, VentaEntrada, zFecha } from '@canchas/contracts';
import { pagos, productos, usuarios, uuidv7 } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { ErrorApi, leerCuerpo, noEncontrado, prohibido, validar } from '../errores.js';
import { ahoraIso, registrarAuditoria, requiereFeature } from '../servicios.js';

export function rutasCaja() {
  const r = new Hono<Entorno>();
  // El middleware va en cada ruta: un r.use('*') se aplicaría a todo lo montado en el mismo prefijo.
  const caja = requiereFeature('caja-simple');

  /**
   * Caja del día. El empleado ve solo la suya; el admin ve la de todos
   * o la de un empleado con ?usuarioId=.
   */
  r.get('/caja', caja, (c) => {
    const { db, reloj } = c.get('app');
    const usuario = c.get('usuario');
    const fecha = validar(zFecha, c.req.query('fecha') ?? reloj.hoy());
    const pedido = c.req.query('usuarioId');
    const usuarioId = usuario.rol === 'admin' ? pedido : usuario.id;

    const movimientos = db
      .select({
        id: pagos.id,
        turnoId: pagos.turnoId,
        productoId: pagos.productoId,
        cantidad: pagos.cantidad,
        concepto: pagos.concepto,
        monto: pagos.monto,
        medio: pagos.medio,
        hora: pagos.hora,
        anulado: pagos.anulado,
        motivoAnulacion: pagos.motivoAnulacion,
        usuarioId: pagos.usuarioId,
        usuario: usuarios.nombre,
      })
      .from(pagos)
      .innerJoin(usuarios, eq(usuarios.id, pagos.usuarioId))
      .where(usuarioId ? and(eq(pagos.fecha, fecha), eq(pagos.usuarioId, usuarioId)) : eq(pagos.fecha, fecha))
      .orderBy(asc(pagos.hora), asc(pagos.id))
      .all();

    const totales = Object.fromEntries(MEDIOS_PAGO.map((m) => [m, 0])) as Record<(typeof MEDIOS_PAGO)[number], number>;
    for (const m of movimientos) if (!m.anulado) totales[m.medio] += m.monto;
    const total = Object.values(totales).reduce((a, b) => a + b, 0);
    return c.json({ fecha, usuarioId: usuarioId ?? null, movimientos, totales, total });
  });

  /** Venta suelta (bebidas, alquiler de pecheras, etc.). */
  r.post('/ventas', caja, async (c) => {
    const { db, reloj } = c.get('app');
    const usuario = c.get('usuario');
    const e = await leerCuerpo(c, VentaEntrada);
    const id = uuidv7();
    db.insert(pagos)
      .values({ id, turnoId: null, concepto: e.concepto, monto: e.monto, medio: e.medio, usuarioId: usuario.id, fecha: reloj.hoy(), hora: reloj.hora() })
      .run();
    registrarAuditoria(db, { usuarioId: usuario.id, accion: 'venta.crear', entidad: 'pago', entidadId: id, despues: e });
    return c.json({ id }, 201);
  });

  /** Anular nunca borra: el movimiento queda visible con motivo y usuario. */
  r.post('/pagos/:id/anular', caja, async (c) => {
    const { db, reloj } = c.get('app');
    const usuario = c.get('usuario');
    const id = c.req.param('id');
    const { motivo } = await leerCuerpo(c, AnulacionEntrada);
    const p = db.select().from(pagos).where(eq(pagos.id, id)).get();
    if (!p) throw noEncontrado('El movimiento');
    if (p.anulado) throw new ErrorApi(409, 'ya-anulado', 'El movimiento ya estaba anulado');
    if (usuario.rol !== 'admin' && (p.usuarioId !== usuario.id || p.fecha !== reloj.hoy())) {
      throw prohibido('Solo podés anular tus propios cobros del día');
    }
    db.transaction(() => {
      db.update(pagos).set({ anulado: true, motivoAnulacion: motivo, actualizadoEn: ahoraIso() }).where(eq(pagos.id, id)).run();
      // Venta de cantina anulada: la mercadería vuelve al stock.
      if (p.productoId && p.cantidad) {
        db.update(productos)
          .set({ stock: sql`case when ${productos.stock} is null then null else ${productos.stock} + ${p.cantidad} end`, actualizadoEn: ahoraIso() })
          .where(eq(productos.id, p.productoId))
          .run();
      }
    });
    registrarAuditoria(db, { usuarioId: usuario.id, accion: 'pago.anular', entidad: 'pago', entidadId: id, antes: p, despues: { anulado: true, motivo } });
    return c.json({ ok: true });
  });

  return r;
}
