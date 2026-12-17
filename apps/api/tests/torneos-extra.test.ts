import { beforeEach, describe, expect, it } from 'vitest';
import { HOY, entorno } from './ayuda.js';

let e: ReturnType<typeof entorno>;
let admin: string;
let sofia: string;
beforeEach(async () => {
  e = entorno();
  admin = await e.ingresar('admin');
  sofia = await e.ingresar('empleada');
});
const equipo = (nombre: string) => ({ nombre, colorPrimario: '#C62828', colorSecundario: '#FFFFFF', jugadores: [{ nombre: 'Uno', apellido: nombre, dorsal: 1 }] });
const liga = async () => (await e.pedir<any[]>('GET', '/api/torneos', undefined, sofia)).cuerpo[0].id as string;

describe('inscripción por equipo', () => {
  it('se cobra una vez, entra a la caja y al anular vuelve a figurar como pendiente', async () => {
    const id = await liga();
    let v = (await e.pedir<any>('GET', `/api/torneos/${id}`, undefined, sofia)).cuerpo;
    expect(v.torneo.precioInscripcion).toBe(60_000);
    const pendiente = v.equipos.find((x: any) => x.nombre === 'Real Madrugada');
    expect(pendiente.inscripcion).toBeNull();
    expect(v.equipos.filter((x: any) => x.inscripcion).length).toBe(5);

    const cobro = await e.pedir<any>('POST', `/api/equipos/${pendiente.id}/inscripcion`, { medio: 'efectivo' }, sofia);
    expect(cobro.status).toBe(201);
    expect((await e.pedir<any>('POST', `/api/equipos/${pendiente.id}/inscripcion`, { medio: 'efectivo' }, sofia)).status).toBe(409);
    const caja = (await e.pedir<any>('GET', `/api/caja?fecha=${HOY}`, undefined, sofia)).cuerpo;
    expect(caja.movimientos.find((m: any) => m.id === cobro.cuerpo.id)).toMatchObject({ monto: 60_000, concepto: 'Inscripción Real Madrugada · Liga de verano' });

    await e.pedir('POST', `/api/pagos/${cobro.cuerpo.id}/anular`, { motivo: 'Cobrado dos veces' }, sofia);
    v = (await e.pedir<any>('GET', `/api/torneos/${id}`, undefined, sofia)).cuerpo;
    expect(v.equipos.find((x: any) => x.id === pendiente.id).inscripcion).toBeNull();
  });

  it('sin precio de inscripción no se puede cobrar; el admin lo puede poner después', async () => {
    const r = await e.pedir<any>('POST', '/api/torneos', { nombre: 'Relámpago', formato: 'copa', modalidad: 'F11', duracionPartidoMin: 20, equipos: ['A', 'B'].map(equipo) }, admin);
    expect(r.status).toBe(201);
    let v = (await e.pedir<any>('GET', `/api/torneos/${r.cuerpo.torneo.id}`, undefined, admin)).cuerpo;
    expect(v.torneo).toMatchObject({ modalidad: 'F11', duracionPartidoMin: 20, usarCredenciales: false, precioInscripcion: null });
    expect((await e.pedir<any>('POST', `/api/equipos/${v.equipos[0].id}/inscripcion`, { medio: 'efectivo' }, admin)).status).toBe(409);
    expect((await e.pedir('PATCH', `/api/torneos/${r.cuerpo.torneo.id}`, { precioInscripcion: 25_000 }, sofia)).status).toBe(403);
    await e.pedir('PATCH', `/api/torneos/${r.cuerpo.torneo.id}`, { precioInscripcion: 25_000, usarCredenciales: true }, admin);
    v = (await e.pedir<any>('GET', `/api/torneos/${r.cuerpo.torneo.id}`, undefined, admin)).cuerpo;
    expect(v.torneo).toMatchObject({ precioInscripcion: 25_000, usarCredenciales: true });
    expect((await e.pedir<any>('POST', `/api/equipos/${v.equipos[0].id}/inscripcion`, { medio: 'transferencia' }, admin)).status).toBe(201);
  });
});

describe('árbitros por fecha', () => {
  it('terna por fecha, pago como egreso de caja y no se cambia lo ya pagado', async () => {
    const id = await liga();
    let v = (await e.pedir<any>('GET', `/api/torneos/${id}`, undefined, admin)).cuerpo;
    expect(v.arbitros).toHaveLength(3);
    expect(v.designaciones.filter((d: any) => d.ronda === 1).every((d: any) => d.pagado)).toBe(true);
    const f4 = v.designaciones.filter((d: any) => d.ronda === 4);
    expect(f4).toHaveLength(3);
    expect(f4.some((d: any) => d.pagado)).toBe(false);

    // Cambio la terna de la fecha 5 con un árbitro nuevo.
    const nuevo = (await e.pedir<any>('POST', `/api/torneos/${id}/arbitros`, { nombre: 'Laura Díaz', telefono: '3415550000' }, admin)).cuerpo.id;
    const designar = await e.pedir<any[]>('PUT', `/api/torneos/${id}/fechas/5/arbitros`, { arbitros: [{ arbitroId: nuevo, honorario: 20_000 }, { arbitroId: v.arbitros[0].id, honorario: 15_000 }] }, admin);
    expect(designar.cuerpo.map((d: any) => d.nombre).sort()).toEqual(['Laura Díaz', v.arbitros[0].nombre].sort());

    const pagar = await e.pedir<any>('POST', `/api/designaciones/${f4[0].id}/pagar`, { medio: 'efectivo' }, admin);
    expect(pagar.status).toBe(201);
    const caja = (await e.pedir<any>('GET', `/api/caja?fecha=${HOY}`, undefined, admin)).cuerpo;
    expect(caja.movimientos.find((m: any) => m.id === pagar.cuerpo.id).monto).toBe(-f4[0].honorario);
    expect((await e.pedir<any>('POST', `/api/designaciones/${f4[0].id}/pagar`, { medio: 'efectivo' }, admin)).status).toBe(409);

    // Ya pagado: no se puede sacar de la fecha 4.
    const quitar = await e.pedir<any>('PUT', `/api/torneos/${id}/fechas/4/arbitros`, { arbitros: [] }, admin);
    expect(quitar.status).toBe(409);
    expect(quitar.cuerpo.error).toBe('ya-pagado');
    expect((await e.pedir('POST', `/api/designaciones/${f4[1].id}/pagar`, { medio: 'efectivo' }, sofia)).status).toBe(403);
    v = (await e.pedir<any>('GET', `/api/torneos/${id}`, undefined, admin)).cuerpo;
    expect(v.designaciones.find((d: any) => d.id === f4[0].id).pagado).toBe(true);
  });
});

describe('credenciales opcionales y código corto', () => {
  it('se acredita con el código corto tipeado, y un torneo sin credenciales las rechaza', async () => {
    const id = await liga();
    const v = (await e.pedir<any>('GET', `/api/torneos/${id}`, undefined, sofia)).cuerpo;
    const pl = (await e.pedir<any>('GET', `/api/torneos/${id}/equipos/${v.equipos[0].id}`, undefined, sofia)).cuerpo;
    const j = pl.jugadores[0];
    expect(j.codigoCorto).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    const r = (await e.pedir<any>('POST', '/api/torneos/acreditar', { codigo: j.codigoCorto.toLowerCase().replace('-', ' ') }, sofia)).cuerpo;
    expect(r).toMatchObject({ valida: true, jugador: { id: j.id } });

    await e.pedir('PATCH', `/api/torneos/${id}`, { usarCredenciales: false }, admin);
    expect((await e.pedir<any>('POST', '/api/torneos/acreditar', { codigo: j.credencial }, sofia)).cuerpo).toMatchObject({ valida: false });
  });
});
