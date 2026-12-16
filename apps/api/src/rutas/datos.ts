/** Exportar / importar planillas y respaldos. */

import { readFileSync } from 'node:fs';
import { and, asc, eq, gte, isNull, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { fechaADias } from '@canchas/core';
import { RangoFechas } from '@canchas/contracts';
import { leerFilas, libro, plantillaClientes, validarClientes } from '@canchas/excel';
import { canchas, clientes, pagos, turnos, usuarios, uuidv7 } from '@canchas/db';
import type { Entorno } from '../contexto.js';
import { ErrorApi, validar } from '../errores.js';
import { crearRespaldo, listarRespaldos, rutaRespaldo } from '../respaldos.js';
import { leerPredio, registrarAuditoria, requiereFeature } from '../servicios.js';
import { soloAdmin } from '../sesion.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function descargar(c: Context, datos: Buffer, nombre: string, tipo = XLSX) {
  return c.body(new Uint8Array(datos), 200, {
    'Content-Type': tipo,
    'Content-Disposition': `attachment; filename="${nombre}"`,
  });
}

function rango(c: Context) {
  const r = validar(RangoFechas, { desde: c.req.query('desde'), hasta: c.req.query('hasta') });
  if (fechaADias(r.hasta) - fechaADias(r.desde) > 366) throw new ErrorApi(400, 'rango-grande', 'Exportá como máximo un año por vez');
  return r;
}

const MEDIOS: Record<string, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia', 'mercado-pago': 'Mercado Pago', tarjeta: 'Tarjeta', 'cuenta-corriente': 'Cuenta corriente' };

export function rutasDatos() {
  const r = new Hono<Entorno>();
  const excel = requiereFeature('excel');

  r.get('/exportar/clientes.xlsx', excel, async (c) => {
    const { db } = c.get('app');
    const lista = db.select().from(clientes).where(isNull(clientes.eliminadoEn)).orderBy(asc(clientes.nombre)).all();
    const buf = await libro('Clientes', [
      { titulo: 'Nombre', valor: (x) => x.nombre, ancho: 28 },
      { titulo: 'Teléfono', valor: (x) => x.telefono, ancho: 16 },
      { titulo: 'Email', valor: (x) => x.email, ancho: 28 },
      { titulo: 'Ausencias', valor: (x) => x.ausencias },
      { titulo: 'Acepta promos', valor: (x) => (x.aceptaPromos ? 'Sí' : 'No') },
      { titulo: 'Alta', valor: (x) => x.creadoEn.slice(0, 10) },
    ], lista);
    return descargar(c, buf, 'clientes.xlsx');
  });

  r.get('/exportar/turnos.xlsx', excel, async (c) => {
    const { db } = c.get('app');
    const { desde, hasta } = rango(c);
    const lista = db
      .select({ fecha: turnos.fecha, inicio: turnos.inicio, duracion: turnos.duracionMin, cancha: canchas.nombre, tipo: turnos.tipo, estado: turnos.estado, precio: turnos.precio, cliente: clientes.nombre, telefono: clientes.telefono, etiqueta: turnos.etiqueta })
      .from(turnos)
      .innerJoin(canchas, eq(canchas.id, turnos.canchaId))
      .leftJoin(clientes, eq(clientes.id, turnos.clienteId))
      .where(and(gte(turnos.fecha, desde), lte(turnos.fecha, hasta), isNull(turnos.eliminadoEn)))
      .orderBy(asc(turnos.fecha), asc(turnos.inicio))
      .all();
    const buf = await libro('Turnos', [
      { titulo: 'Fecha', valor: (x) => x.fecha },
      { titulo: 'Hora', valor: (x) => x.inicio },
      { titulo: 'Minutos', valor: (x) => x.duracion },
      { titulo: 'Cancha', valor: (x) => x.cancha, ancho: 22 },
      { titulo: 'Tipo', valor: (x) => x.tipo },
      { titulo: 'Estado', valor: (x) => x.estado },
      { titulo: 'Cliente / detalle', valor: (x) => x.cliente ?? x.etiqueta, ancho: 30 },
      { titulo: 'Teléfono', valor: (x) => x.telefono },
      { titulo: 'Precio', valor: (x) => x.precio, formato: 'pesos' },
    ], lista);
    return descargar(c, buf, `turnos_${desde}_a_${hasta}.xlsx`);
  });

  r.get('/exportar/caja.xlsx', excel, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const { desde, hasta } = rango(c);
    const lista = db
      .select({ fecha: pagos.fecha, hora: pagos.hora, concepto: pagos.concepto, medio: pagos.medio, monto: pagos.monto, usuario: usuarios.nombre, anulado: pagos.anulado, motivo: pagos.motivoAnulacion })
      .from(pagos)
      .innerJoin(usuarios, eq(usuarios.id, pagos.usuarioId))
      .where(and(gte(pagos.fecha, desde), lte(pagos.fecha, hasta)))
      .orderBy(asc(pagos.fecha), asc(pagos.hora))
      .all();
    const buf = await libro('Caja', [
      { titulo: 'Fecha', valor: (x) => x.fecha },
      { titulo: 'Hora', valor: (x) => x.hora },
      { titulo: 'Concepto', valor: (x) => x.concepto, ancho: 40 },
      { titulo: 'Medio', valor: (x) => MEDIOS[x.medio] ?? x.medio, ancho: 16 },
      { titulo: 'Monto', valor: (x) => (x.anulado ? 0 : x.monto), formato: 'pesos' },
      { titulo: 'Cobró', valor: (x) => x.usuario },
      { titulo: 'Anulado', valor: (x) => (x.anulado ? `Sí: ${x.motivo ?? ''}` : '') , ancho: 30 },
    ], lista);
    return descargar(c, buf, `caja_${desde}_a_${hasta}.xlsx`);
  });

  r.get('/importar/plantilla-clientes.xlsx', excel, async (c) => descargar(c, await plantillaClientes(), 'plantilla-clientes.xlsx'));

  /**
   * Importar clientes. El cuerpo es el archivo (.xlsx o .csv) y el nombre va en
   * el encabezado `x-nombre-archivo`. Con ?confirmar=1 guarda los nuevos; si no, solo valida (vista previa).
   * Es idempotente: un teléfono que ya existe no se duplica.
   */
  r.post('/importar/clientes', excel, soloAdmin, async (c) => {
    const { db } = c.get('app');
    const nombre = c.req.header('x-nombre-archivo') ?? 'clientes.xlsx';
    const datos = Buffer.from(await c.req.arrayBuffer());
    if (!datos.length) throw new ErrorApi(400, 'archivo-vacio', 'No llegó ningún archivo');
    let filas: string[][];
    try {
      filas = await leerFilas(datos, nombre);
    } catch (e) {
      throw new ErrorApi(400, 'archivo-invalido', (e as Error).message);
    }
    const { validas, errores } = validarClientes(filas, leerPredio(db).caracteristica);
    const existentes = new Set(db.select({ t: clientes.telefono }).from(clientes).all().map((x) => x.t));
    const nuevos = validas.filter((v) => !existentes.has(v.telefono));
    const confirmar = c.req.query('confirmar') === '1';
    if (confirmar) {
      db.transaction(() => {
        for (const v of nuevos) db.insert(clientes).values({ id: uuidv7(), nombre: v.nombre, telefono: v.telefono, email: v.email }).run();
      });
      registrarAuditoria(db, { usuarioId: c.get('usuario').id, accion: 'clientes.importar', entidad: 'cliente', despues: { archivo: nombre, nuevos: nuevos.length } });
    }
    return c.json({
      confirmado: confirmar,
      nuevos: nuevos.length,
      yaExistian: validas.length - nuevos.length,
      errores,
      muestra: nuevos.slice(0, 10),
    });
  });

  // ---------- Respaldos ----------

  const carpeta = (c: Context<Entorno>) => {
    const ruta = c.get('app').carpetaRespaldos;
    if (!ruta) throw new ErrorApi(409, 'sin-respaldos', 'Los respaldos no están disponibles en esta instalación');
    return ruta;
  };

  r.get('/respaldos', soloAdmin, (c) => c.json(listarRespaldos(carpeta(c))));

  r.post('/respaldos', soloAdmin, async (c) => {
    const res = await crearRespaldo(c.get('app').db, carpeta(c));
    registrarAuditoria(c.get('app').db, { usuarioId: c.get('usuario').id, accion: 'respaldo.crear', entidad: 'respaldo', despues: res });
    return c.json(res, 201);
  });

  r.get('/respaldos/:archivo', soloAdmin, (c) => {
    const ruta = rutaRespaldo(carpeta(c), c.req.param('archivo'));
    if (!ruta) throw new ErrorApi(404, 'no-encontrado', 'Ese respaldo no existe');
    return descargar(c, readFileSync(ruta), c.req.param('archivo'), 'application/octet-stream');
  });

  return r;
}
