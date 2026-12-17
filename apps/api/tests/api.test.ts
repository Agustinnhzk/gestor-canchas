import { beforeEach, describe, expect, it } from 'vitest';
import { codigoEquipo, firmarLicencia, generarClaves } from '@canchas/core';
import { USUARIOS_DEMO } from '../src/app.js';
import { HOY, entorno } from './ayuda.js';

const LIBRE = '2026-12-28'; // fuera de la semana sembrada: la agenda está vacía

type E = ReturnType<typeof entorno>;
let e: E;
let admin: string;
let sofia: string;

async function cancha(nombre: string): Promise<string> {
  const r = await e.pedir<any[]>('GET', '/api/canchas', undefined, admin);
  return r.cuerpo.find((c) => c.nombre === nombre)!.id;
}

beforeEach(async () => {
  e = entorno();
  admin = await e.ingresar('admin');
  sofia = await e.ingresar('empleada');
});

describe('salud y modo demo', () => {
  it('responde con la fecha del predio y marca noindex en demo', async () => {
    const r = await e.pedir('GET', '/api/salud');
    expect(r.cuerpo).toMatchObject({ ok: true, demo: true, hoy: HOY, hora: '16:55' });
    expect(r.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  it('ruta inexistente → 404 en JSON (y 401 sin sesión, para no revelar rutas)', async () => {
    expect((await e.pedir('GET', '/api/nada', undefined, admin)).status).toBe(404);
    expect((await e.pedir('GET', '/api/nada')).status).toBe(401);
  });

  it('las rutas de licencia no quedan bloqueadas por el control de plan de la caja', async () => {
    const real = entorno({ demo: false });
    const tok = await real.ingresar('admin');
    expect((await real.pedir('GET', '/api/licencia', undefined, tok)).status).toBe(200);
  });
});

describe('sesión con PIN', () => {
  it('la lista de usuarios es pública y no expone el PIN', async () => {
    const r = await e.pedir<any[]>('GET', '/api/usuarios');
    expect(r.status).toBe(200);
    expect(r.cuerpo.map((u) => u.nombre)).toEqual(['Lucas', 'Sofía']);
    expect(JSON.stringify(r.cuerpo)).not.toContain('pin');
  });

  it('sin token no se puede operar', async () => {
    expect((await e.pedir('GET', '/api/agenda')).status).toBe(401);
  });

  it('PIN incorrecto → 401; cinco fallos seguidos bloquean el usuario', async () => {
    const mal = { usuarioId: USUARIOS_DEMO.empleada.id, pin: '0000' };
    expect((await e.pedir('POST', '/api/sesion', mal)).status).toBe(401);
    for (let i = 0; i < 4; i++) await e.pedir('POST', '/api/sesion', mal);
    const r = await e.pedir('POST', '/api/sesion', { usuarioId: USUARIOS_DEMO.empleada.id, pin: '5678' });
    expect(r.status).toBe(429);
  });

  it('cerrar sesión invalida el token', async () => {
    await e.pedir('DELETE', '/api/sesion', undefined, sofia);
    expect((await e.pedir('GET', '/api/sesion', undefined, sofia)).status).toBe(401);
  });
});

describe('agenda', () => {
  it('trae canchas ordenadas y los turnos del día sembrados', async () => {
    const r = await e.pedir<any>('GET', '/api/agenda', undefined, sofia);
    expect(r.status).toBe(200);
    expect(r.cuerpo.fecha).toBe(HOY);
    expect(r.cuerpo.canchas.map((c: any) => c.nombre)).toEqual(['Cancha 1', 'Cancha 2', 'Cancha 3', 'Cancha 4', 'Canchas 1 y 2 unidas']);
    expect(r.cuerpo.turnos.length).toBeGreaterThan(5);
    const inicios = r.cuerpo.turnos.map((t: any) => t.inicio);
    expect([...inicios].sort()).toEqual(inicios);
    expect(r.cuerpo.turnos[0]).toHaveProperty('saldo');
  });

  it('la demo es determinista: misma fecha, mismos datos', async () => {
    const otro = entorno();
    const t2 = await otro.ingresar();
    const a = await e.pedir<any>('GET', '/api/agenda', undefined, admin);
    const b = await otro.pedir<any>('GET', '/api/agenda', undefined, t2);
    const firma = (x: any) => x.cuerpo.turnos.map((t: any) => `${t.cancha} ${t.inicio} ${t.clienteNombre} ${t.precio}`);
    expect(firma(a)).toEqual(firma(b));
  });

  it('rango de más de dos meses → 400', async () => {
    const r = await e.pedir('GET', '/api/turnos?desde=2026-01-01&hasta=2026-12-31', undefined, admin);
    expect(r.status).toBe(400);
  });
});

describe('reservar turnos', () => {
  it('precio diurno, nocturno y prorrateado según la temporada', async () => {
    const c1 = await cancha('Cancha 1');
    const reservar = (inicio: string, telefono: string) =>
      e.pedir<any>('POST', '/api/turnos', { canchaId: c1, fecha: LIBRE, inicio, duracionMin: 60, cliente: { telefono, nombre: 'Test' } }, sofia);
    expect((await reservar('15:00', '3416000001')).cuerpo.precio).toBe(24000);
    expect((await reservar('20:00', '3416000002')).cuerpo.precio).toBe(26000); // corte de verano 20:30
    expect((await reservar('21:00', '3416000003')).cuerpo.precio).toBe(28000);
  });

  it('normaliza el teléfono, reutiliza el cliente y conserva su nombre', async () => {
    const c3 = await cancha('Cancha 3');
    const r = await e.pedir<any>(
      'POST',
      '/api/turnos',
      { canchaId: c3, fecha: LIBRE, inicio: '19:00', duracionMin: 60, cliente: { telefono: '0341 15 555-1234', nombre: 'Pablo' } },
      sofia,
    );
    expect(r.status).toBe(201);
    expect(r.cuerpo).toMatchObject({ clienteNombre: 'Pablo Ruiz', clienteTelefono: '3415551234', clienteNuevo: false });
  });

  it('crea el cliente si es nuevo', async () => {
    const c3 = await cancha('Cancha 3');
    const r = await e.pedir<any>('POST', '/api/turnos', { canchaId: c3, fecha: LIBRE, inicio: '18:00', duracionMin: 60, cliente: { telefono: '15 600-9999', nombre: 'Ana Gómez' } }, sofia);
    expect(r.cuerpo).toMatchObject({ clienteNombre: 'Ana Gómez', clienteTelefono: '3416009999', clienteNuevo: true });
  });

  it('teléfono imposible → 400 con mensaje para el mostrador', async () => {
    const c3 = await cancha('Cancha 3');
    const r = await e.pedir<any>('POST', '/api/turnos', { canchaId: c3, fecha: LIBRE, inicio: '18:00', duracionMin: 60, cliente: { telefono: '123456', nombre: 'X' } }, sofia);
    expect(r.status).toBe(400);
    expect(r.cuerpo.error).toBe('telefono-invalido');
  });

  it('validación: un turno sin cliente se rechaza indicando el campo', async () => {
    const c3 = await cancha('Cancha 3');
    const r = await e.pedir<any>('POST', '/api/turnos', { canchaId: c3, fecha: LIBRE, inicio: '18:00', duracionMin: 60 }, sofia);
    expect(r.status).toBe(400);
    expect(r.cuerpo.detalle).toContainEqual({ campo: 'cliente', mensaje: 'Un turno necesita teléfono y nombre del cliente' });
  });

  it('misma cancha y horario → 409 ocupado', async () => {
    const c4 = await cancha('Cancha 4');
    const datos = { canchaId: c4, fecha: LIBRE, inicio: '21:00', duracionMin: 60, cliente: { telefono: '3416000010', nombre: 'A' } };
    expect((await e.pedir('POST', '/api/turnos', datos, sofia)).status).toBe(201);
    const r = await e.pedir<any>('POST', '/api/turnos', { ...datos, inicio: '21:30' }, sofia);
    expect(r.status).toBe(409);
    expect(r.cuerpo.error).toBe('ocupado');
  });

  it('canchas compuestas: reservar las F5 unidas choca con un turno en la Cancha 1', async () => {
    const c1 = await cancha('Cancha 1');
    const c12 = await cancha('Canchas 1 y 2 unidas');
    await e.pedir('POST', '/api/turnos', { canchaId: c1, fecha: LIBRE, inicio: '22:00', duracionMin: 60, cliente: { telefono: '3416000011', nombre: 'B' } }, sofia);
    const r = await e.pedir<any>('POST', '/api/turnos', { canchaId: c12, fecha: LIBRE, inicio: '22:00', duracionMin: 60, cliente: { telefono: '3416000012', nombre: 'C' } }, sofia);
    expect(r.status).toBe(409);
    expect(r.cuerpo.mensaje).toMatch(/comparte el mismo espacio/);
  });

  it('cotización sin reservar', async () => {
    const c3 = await cancha('Cancha 3');
    const r = await e.pedir<any>('GET', `/api/cotizacion?canchaId=${c3}&fecha=${LIBRE}&inicio=21:00&duracionMin=90`, undefined, sofia);
    expect(r.cuerpo).toMatchObject({ total: 54000, minutosNocturnos: 90 });
  });
});

describe('modificar y cambiar estado', () => {
  async function crear(inicio = '18:00') {
    const c1 = await cancha('Cancha 1');
    return (await e.pedir<any>('POST', '/api/turnos', { canchaId: c1, fecha: LIBRE, inicio, duracionMin: 60, cliente: { telefono: '3416000020', nombre: 'Mover' } }, sofia)).cuerpo;
  }

  it('mover a un horario libre recalcula el precio', async () => {
    const t = await crear('18:00');
    const r = await e.pedir<any>('PATCH', `/api/turnos/${t.id}`, { inicio: '22:00' }, sofia);
    expect(r.cuerpo).toMatchObject({ inicio: '22:00', precio: 28000 });
  });

  it('mover a un horario ocupado → 409 y no cambia nada', async () => {
    const a = await crear('18:00');
    await crear('19:00');
    expect((await e.pedir('PATCH', `/api/turnos/${a.id}`, { inicio: '19:00' }, sofia)).status).toBe(409);
    expect((await e.pedir<any>('GET', `/api/turnos/${a.id}`, undefined, sofia)).cuerpo.inicio).toBe('18:00');
  });

  it('ausente suma al contador del cliente y es un estado final', async () => {
    const t = await crear();
    const r = await e.pedir<any>('POST', `/api/turnos/${t.id}/estado`, { estado: 'ausente' }, sofia);
    expect(r.cuerpo.estado).toBe('ausente');
    expect(r.cuerpo.clienteAusencias).toBe(1);
    expect((await e.pedir('POST', `/api/turnos/${t.id}/estado`, { estado: 'en-juego' }, sofia)).status).toBe(409);
  });

  it('cancelar libera la cancha', async () => {
    const t = await crear('20:00');
    await e.pedir('POST', `/api/turnos/${t.id}/estado`, { estado: 'cancelado' }, sofia);
    const otra = await crear('20:00');
    expect(otra.id).toBeDefined();
  });
});

describe('recordatorio por WhatsApp', () => {
  it('arma el link wa.me con fecha en palabras y link de calendario', async () => {
    const c1 = await cancha('Cancha 1');
    const t = (await e.pedir<any>('POST', '/api/turnos', { canchaId: c1, fecha: LIBRE, inicio: '21:00', duracionMin: 60, cliente: { telefono: '3416000030', nombre: 'Juan Pérez' } }, sofia)).cuerpo;
    const r = await e.pedir<any>('GET', `/api/turnos/${t.id}/whatsapp`, undefined, sofia);
    expect(r.cuerpo.link).toMatch(/^https:\/\/wa\.me\/5493416000030\?text=/);
    expect(r.cuerpo.mensaje).toContain('¡Hola Juan!');
    expect(r.cuerpo.mensaje).toContain('el lunes 28/12 a las 21:00 en Cancha 1 (Complejo El Potrero)');
    expect(r.cuerpo.mensaje).toContain('calendar.google.com');
    const marcado = await e.pedir<any>('POST', `/api/turnos/${t.id}/recordatorio`, undefined, sofia);
    expect(marcado.cuerpo.recordatorioEnviado).toBe(true);
  });
});

describe('cobros y caja', () => {
  async function turno() {
    const c3 = await cancha('Cancha 3');
    return (await e.pedir<any>('POST', '/api/turnos', { canchaId: c3, fecha: LIBRE, inicio: '21:00', duracionMin: 60, cliente: { telefono: '3416000040', nombre: 'Caja' } }, sofia)).cuerpo;
  }

  it('seña + saldo; no se puede cobrar de más', async () => {
    const t = await turno(); // 36.000
    const s = await e.pedir<any>('POST', `/api/turnos/${t.id}/pagos`, { monto: 10000, medio: 'transferencia' }, sofia);
    expect(s.cuerpo.turno).toMatchObject({ pagado: 10000, saldo: 26000 });
    const mas = await e.pedir<any>('POST', `/api/turnos/${t.id}/pagos`, { monto: 30000, medio: 'efectivo' }, sofia);
    expect(mas.status).toBe(422);
    expect(mas.cuerpo.detalle).toEqual({ saldo: 26000 });
    const resto = await e.pedir<any>('POST', `/api/turnos/${t.id}/pagos`, { monto: 26000, medio: 'mercado-pago' }, sofia);
    expect(resto.cuerpo.turno.saldo).toBe(0);
  });

  it('el empleado ve solo su caja; el admin ve la de todos', async () => {
    const t = await turno();
    await e.pedir('POST', `/api/turnos/${t.id}/pagos`, { monto: 5000, medio: 'efectivo' }, admin);
    const deSofia = await e.pedir<any>('GET', `/api/caja?usuarioId=${USUARIOS_DEMO.admin.id}`, undefined, sofia);
    expect(deSofia.cuerpo.usuarioId).toBe(USUARIOS_DEMO.empleada.id);
    expect(deSofia.cuerpo.movimientos.every((m: any) => m.usuario === 'Sofía')).toBe(true);
    const todos = await e.pedir<any>('GET', '/api/caja', undefined, admin);
    expect(new Set(todos.cuerpo.movimientos.map((m: any) => m.usuario))).toEqual(new Set(['Sofía', 'Lucas']));
  });

  it('totales por medio, sin contar anulados', async () => {
    const v = await e.pedir<any>('POST', '/api/ventas', { concepto: 'Gatorade', monto: 2500, medio: 'efectivo' }, sofia);
    const antes = (await e.pedir<any>('GET', '/api/caja', undefined, sofia)).cuerpo;
    await e.pedir('POST', `/api/pagos/${v.cuerpo.id}/anular`, { motivo: 'Se cargó dos veces' }, sofia);
    const despues = (await e.pedir<any>('GET', '/api/caja', undefined, sofia)).cuerpo;
    expect(despues.totales.efectivo).toBe(antes.totales.efectivo - 2500);
    expect(despues.total).toBe(antes.total - 2500);
    expect(despues.movimientos.find((m: any) => m.id === v.cuerpo.id)).toMatchObject({ anulado: true, motivoAnulacion: 'Se cargó dos veces' });
  });

  it('un empleado no puede anular cobros de otro; el admin sí', async () => {
    const v = await e.pedir<any>('POST', '/api/ventas', { concepto: 'Agua', monto: 1200, medio: 'efectivo' }, admin);
    expect((await e.pedir('POST', `/api/pagos/${v.cuerpo.id}/anular`, { motivo: 'error' }, sofia)).status).toBe(403);
    expect((await e.pedir('POST', `/api/pagos/${v.cuerpo.id}/anular`, { motivo: 'error' }, admin)).status).toBe(200);
  });
});

describe('clientes', () => {
  it('búsqueda por nombre o parte del teléfono, y autocompletar por teléfono', async () => {
    expect((await e.pedir<any[]>('GET', '/api/clientes?q=ruiz', undefined, sofia)).cuerpo.map((c) => c.nombre)).toEqual(['Pablo Ruiz']);
    expect((await e.pedir<any[]>('GET', '/api/clientes?q=5552201', undefined, sofia)).cuerpo[0].nombre).toBe('Martín García');
    expect((await e.pedir<any[]>('GET', '/api/clientes?q=%25', undefined, sofia)).status).toBe(200);
    const r = await e.pedir<any>('GET', `/api/clientes/telefono/${encodeURIComponent('0341 15 555-1234')}`, undefined, sofia);
    expect(r.cuerpo.nombre).toBe('Pablo Ruiz');
    expect((await e.pedir('GET', '/api/clientes/telefono/3419999999', undefined, sofia)).status).toBe(404);
  });

  it('ficha con historial de turnos', async () => {
    const id = (await e.pedir<any[]>('GET', '/api/clientes?q=ruiz', undefined, sofia)).cuerpo[0].id;
    const r = await e.pedir<any>('GET', `/api/clientes/${id}`, undefined, sofia);
    expect(r.cuerpo.totalTurnos).toBe(r.cuerpo.historial.length);
    expect(r.cuerpo.historial.length).toBeGreaterThan(0);
  });
});

describe('permisos y configuración', () => {
  it('solo el admin edita el predio; los cambios de tarifa se aplican al cotizar', async () => {
    expect((await e.pedir('PATCH', '/api/predio', { nombre: 'Otro' }, sofia)).status).toBe(403);
    const r = await e.pedir<any>('PATCH', '/api/predio', { tarifas: { nocturnaActiva: false, franjasNocturnas: [], reglaCruce: 'hora-inicio' } }, admin);
    expect(r.status).toBe(200);
    expect(r.cuerpo).not.toHaveProperty('licencia');
    const c1 = await cancha('Cancha 1');
    const q = await e.pedir<any>('GET', `/api/cotizacion?canchaId=${c1}&fecha=${LIBRE}&inicio=22:00&duracionMin=60`, undefined, sofia);
    expect(q.cuerpo.total).toBe(24000);
  });

  it('una cancha compuesta no puede formarse con otra compuesta', async () => {
    const c12 = await cancha('Canchas 1 y 2 unidas');
    const c3 = await cancha('Cancha 3');
    const r = await e.pedir<any>('POST', '/api/canchas', { nombre: 'Mega', tipo: 'F11', precioHora: 1, componentes: [c12, c3] }, admin);
    expect(r.status).toBe(400);
  });

  it('no se puede dejar el predio sin administrador', async () => {
    const r = await e.pedir<any>('PATCH', `/api/usuarios/${USUARIOS_DEMO.admin.id}`, { rol: 'empleado' }, admin);
    expect(r.status).toBe(409);
  });

  it('cambiar el PIN de un empleado cierra sus sesiones', async () => {
    await e.pedir('PATCH', `/api/usuarios/${USUARIOS_DEMO.empleada.id}`, { pin: '9999' }, admin);
    expect((await e.pedir('GET', '/api/agenda', undefined, sofia)).status).toBe(401);
  });

  it('la auditoría registra quién hizo cada cosa', async () => {
    const c1 = await cancha('Cancha 1');
    await e.pedir('POST', '/api/turnos', { canchaId: c1, fecha: LIBRE, inicio: '16:00', duracionMin: 60, cliente: { telefono: '3416000050', nombre: 'Audit' } }, sofia);
    expect((await e.pedir('GET', '/api/auditoria', undefined, sofia)).status).toBe(403);
    const log = await e.pedir<any[]>('GET', '/api/auditoria?limite=5', undefined, admin);
    expect(log.cuerpo[0]).toMatchObject({ accion: 'turno.crear', usuario: 'Sofía', entidad: 'turno' });
  });
});

describe('planes y licencias', () => {
  it('modo demo: el selector de plan cambia las funciones habilitadas', async () => {
    expect((await e.pedir<any>('GET', '/api/licencia', undefined, sofia)).cuerpo.features['qr-posnet']).toBe(true);
    await e.pedir('PUT', '/api/demo/plan', { plan: 'basico', modulos: ['torneos'] }, sofia);
    const r = await e.pedir<any>('GET', '/api/licencia', undefined, sofia);
    expect(r.cuerpo.licencia).toMatchObject({ plan: 'basico', modulos: ['torneos'] });
    expect(r.cuerpo.features).toMatchObject({ agenda: true, torneos: true, cantina: false, 'qr-posnet': false, 'portal-en-vivo': false });
  });

  it('reiniciar la demo borra lo cargado y mantiene la sesión', async () => {
    const c1 = await cancha('Cancha 1');
    const t = (await e.pedir<any>('POST', '/api/turnos', { canchaId: c1, fecha: LIBRE, inicio: '15:00', duracionMin: 60, cliente: { telefono: '3416000060', nombre: 'Borrar' } }, sofia)).cuerpo;
    expect((await e.pedir('POST', '/api/demo/reiniciar', undefined, sofia)).status).toBe(200);
    expect((await e.pedir('GET', `/api/turnos/${t.id}`, undefined, sofia)).status).toBe(404);
  });

  it('fuera de demo, sin licencia no se puede cobrar (402 plan)', async () => {
    const real = entorno({ demo: false });
    const tok = await real.ingresar('admin');
    expect((await real.pedir('GET', '/api/caja', undefined, tok)).status).toBe(402);
    // Sin licencia, todo lo demás pide activarla (incluido el selector de plan, que no existe fuera de la demo).
    const r = await real.pedir<any>('PUT', '/api/demo/plan', { plan: 'pro', modulos: [] }, tok);
    expect(r.status).toBe(402);
    expect(r.cuerpo.error).toBe('sin-licencia');
    expect((await real.pedir('GET', '/api/agenda', undefined, tok)).status).toBe(402);
  });

  it('instalar una licencia firmada habilita el plan; una inválida se rechaza', async () => {
    const claves = generarClaves();
    const real = entorno({ demo: false, clavePublica: claves.publica });
    const tok = await real.ingresar('admin');
    const codigo = firmarLicencia(
      { v: 1, id: 'lic_1', predio: 'Complejo El Potrero', plan: 'basico', modulos: [], soporte: 'pago-unico', emitida: HOY, soporteHasta: '2027-12-14' },
      claves.privada,
    );
    expect((await real.pedir<any>('PUT', '/api/licencia', { codigo: codigo.slice(0, -4) + 'AAAA' }, tok)).status).toBe(400);
    const ok = await real.pedir<any>('PUT', '/api/licencia', { codigo }, tok);
    expect(ok.cuerpo).toMatchObject({ plan: 'basico', soporteVigente: true });
    expect((await real.pedir('GET', '/api/caja', undefined, tok)).status).toBe(200);
  });

  it('programa instalado: la licencia tiene que ser de esta PC', async () => {
    const claves = generarClaves();
    const pc = codigoEquipo('pc-recepcion');
    const real = entorno({ demo: false, clavePublica: claves.publica, equipo: pc });
    const tok = await real.ingresar('admin');
    expect((await real.pedir<any>('GET', '/api/licencia', undefined, tok)).cuerpo.equipo).toBe(pc);
    const base = { v: 1 as const, id: 'lic_2', predio: 'El Potrero', plan: 'basico' as const, modulos: [], soporte: 'pago-unico' as const, emitida: HOY, soporteHasta: '2027-12-14' };

    const sinEquipo = await real.pedir<any>('PUT', '/api/licencia', { codigo: firmarLicencia(base, claves.privada) }, tok);
    expect(sinEquipo.status).toBe(400);
    expect(sinEquipo.cuerpo.mensaje).toContain('código de equipo');
    const deOtra = await real.pedir<any>('PUT', '/api/licencia', { codigo: firmarLicencia({ ...base, equipo: codigoEquipo('otra-pc') }, claves.privada) }, tok);
    expect(deOtra.cuerpo.mensaje).toContain('otra PC');

    const buena = firmarLicencia({ ...base, equipo: pc }, claves.privada);
    expect((await real.pedir('PUT', '/api/licencia', { codigo: buena }, tok)).status).toBe(200);
    expect((await real.pedir('GET', '/api/caja', undefined, tok)).status).toBe(200);
  });
});
