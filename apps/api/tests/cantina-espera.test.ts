import { describe, expect, it } from 'vitest';
import { HOY, entorno } from './ayuda.js';

describe('cantina (módulo Caja)', () => {
  it('sin el módulo, candado', async () => {
    const e = entorno();
    const admin = await e.ingresar('admin');
    await e.pedir('PUT', '/api/demo/plan', { plan: 'basico', modulos: [] }, admin);
    const r = await e.pedir('GET', '/api/productos', undefined, admin);
    expect(r.status).toBe(402);
    expect(r.cuerpo.error).toBe('plan');
  });

  it('vende, descuenta stock, no deja vender de más y al anular devuelve el stock', async () => {
    const e = entorno();
    const admin = await e.ingresar('admin');
    const sofia = await e.ingresar('empleada');
    await e.pedir('PUT', '/api/demo/plan', { plan: 'basico', modulos: ['caja'] }, admin);

    const productos = (await e.pedir<any[]>('GET', '/api/productos', undefined, sofia)).cuerpo;
    const agua = productos.find((p) => p.nombre === 'Agua 500 ml');
    const pecheras = productos.find((p) => p.nombre === 'Alquiler de pecheras');
    const cerveza = productos.find((p) => p.nombre === 'Cerveza lata');
    expect(agua).toMatchObject({ stock: 30, estadoStock: 'ok' });
    expect(pecheras).toMatchObject({ stock: null, estadoStock: 'sin-control' });
    expect(cerveza.estadoStock).toBe('agotado');

    const venta = await e.pedir<any>('POST', '/api/cantina/ventas', { medio: 'efectivo', items: [{ productoId: agua.id, cantidad: 2 }, { productoId: pecheras.id, cantidad: 1 }, { productoId: agua.id, cantidad: 1 }] }, sofia);
    expect(venta.status).toBe(201);
    expect(venta.cuerpo).toMatchObject({ total: 3 * 1200 + 3000 });
    expect(venta.cuerpo.ids).toHaveLength(2);

    const despues = (await e.pedir<any[]>('GET', '/api/productos', undefined, sofia)).cuerpo;
    expect(despues.find((p) => p.id === agua.id).stock).toBe(27);

    const sinStock = await e.pedir<any>('POST', '/api/cantina/ventas', { medio: 'efectivo', items: [{ productoId: agua.id, cantidad: 1 }, { productoId: cerveza.id, cantidad: 1 }] }, sofia);
    expect(sinStock.status).toBe(409);
    expect(sinStock.cuerpo.error).toBe('sin-stock');
    // Todo o nada: el agua no se descontó.
    expect((await e.pedir<any[]>('GET', '/api/productos', undefined, sofia)).cuerpo.find((p) => p.id === agua.id).stock).toBe(27);

    const caja = (await e.pedir<any>('GET', `/api/caja?fecha=${HOY}`, undefined, sofia)).cuerpo;
    const mov = caja.movimientos.find((m: any) => m.id === venta.cuerpo.ids[0]);
    expect(mov).toMatchObject({ concepto: '3 × Agua 500 ml', monto: 3600, cantidad: 3 });
    expect((await e.pedir('POST', `/api/pagos/${mov.id}/anular`, { motivo: 'Se equivocó de producto' }, sofia)).status).toBe(200);
    expect((await e.pedir<any[]>('GET', '/api/productos', undefined, sofia)).cuerpo.find((p) => p.id === agua.id).stock).toBe(30);

    const resumen = (await e.pedir<any>('GET', '/api/cantina/resumen', undefined, admin)).cuerpo;
    expect(resumen.vendidos.find((v: any) => v.nombre === 'Alquiler de pecheras').cantidad).toBe(2);
    expect(resumen.reponer.map((p: any) => p.nombre)).toEqual(expect.arrayContaining(['Cerveza lata', 'Gatorade']));
  });

  it('el admin administra productos y repone stock; la empleada no', async () => {
    const e = entorno();
    const admin = await e.ingresar('admin');
    const sofia = await e.ingresar('empleada');
    await e.pedir('PUT', '/api/demo/plan', { plan: 'pro', modulos: ['caja'] }, admin);
    expect((await e.pedir('POST', '/api/productos', { nombre: 'Turrón', precio: 700 }, sofia)).status).toBe(403);
    const nuevo = await e.pedir<any>('POST', '/api/productos', { nombre: 'Turrón', categoria: 'Kiosco', precio: 700, stock: 10, stockMinimo: 3 }, admin);
    expect(nuevo.status).toBe(201);
    const id = nuevo.cuerpo.id;
    expect((await e.pedir<any>('POST', `/api/productos/${id}/stock`, { cantidad: 24, motivo: 'Reposición' }, admin)).cuerpo.stock).toBe(34);
    expect((await e.pedir<any>('POST', `/api/productos/${id}/stock`, { cantidad: -40, motivo: 'Rotura' }, admin)).status).toBe(409);
    expect((await e.pedir<any>('PATCH', `/api/productos/${id}`, { controlarStock: false }, admin)).cuerpo.stock).toBeNull();
    expect((await e.pedir<any>('PATCH', `/api/productos/${id}`, { activo: false }, admin)).cuerpo.activo).toBe(false);
    expect((await e.pedir<any[]>('GET', '/api/productos', undefined, sofia)).cuerpo.some((p) => p.id === id)).toBe(false);
    expect((await e.pedir<any[]>('GET', '/api/productos?todos=1', undefined, admin)).cuerpo.some((p) => p.id === id)).toBe(true);
  });
});

describe('lista de espera', () => {
  it('anota, avisa cuando se libera la cancha y arma el WhatsApp', async () => {
    const e = entorno();
    const sofia = await e.ingresar('empleada');
    const agenda = (await e.pedir<any>('GET', `/api/agenda?fecha=${HOY}`, undefined, sofia)).cuerpo;
    const ocupado = agenda.turnos.find((t: any) => t.tipo === 'turno' && t.estado === 'reservado');
    expect(ocupado).toBeTruthy();

    const alta = await e.pedir<any>('POST', '/api/espera', { fecha: HOY, inicio: ocupado.inicio, duracionMin: ocupado.duracionMin, canchaId: ocupado.canchaId, nombre: 'Pedro Ruiz', telefono: '341 15 555-7788' }, sofia);
    expect(alta.status).toBe(201);
    const buscar = async () => (await e.pedir<any[]>('GET', `/api/espera?fecha=${HOY}`, undefined, sofia)).cuerpo.find((x) => x.id === alta.cuerpo.id);
    expect(await buscar()).toMatchObject({ nombre: 'Pedro Ruiz', telefono: '3415557788', canchasLibres: [] });

    await e.pedir('POST', `/api/turnos/${ocupado.id}/estado`, { estado: 'cancelado' }, sofia);
    expect((await buscar()).canchasLibres.map((c: any) => c.id)).toEqual([ocupado.canchaId]);

    const wa = (await e.pedir<any>('GET', `/api/espera/${alta.cuerpo.id}/whatsapp`, undefined, sofia)).cuerpo;
    expect(wa.mensaje).toContain('se liberó una cancha para hoy');
    expect(wa.link).toMatch(/^https:\/\/wa\.me\/5493415557788\?text=/);

    await e.pedir('POST', `/api/espera/${alta.cuerpo.id}/estado`, { estado: 'resuelto' }, sofia);
    expect(await buscar()).toBeUndefined();
  });

  it('valida cancha o tipo, no los dos', async () => {
    const e = entorno();
    const sofia = await e.ingresar('empleada');
    const r = await e.pedir('POST', '/api/espera', { fecha: HOY, inicio: '21:00', duracionMin: 60, canchaId: 'x', tipoCancha: 'F5', nombre: 'A', telefono: '3415550000' }, sofia);
    expect(r.status).toBe(400);
  });
});
