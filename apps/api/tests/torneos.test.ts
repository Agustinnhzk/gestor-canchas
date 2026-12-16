import { beforeEach, describe, expect, it } from 'vitest';
import { entorno } from './ayuda.js';

let e: ReturnType<typeof entorno>;
let admin: string;
let sofia: string;
beforeEach(async () => {
  e = entorno();
  admin = await e.ingresar('admin');
  sofia = await e.ingresar('empleada');
});

const equipo = (nombre: string, n = 5) => ({
  nombre,
  colorPrimario: '#C62828',
  colorSecundario: '#FFFFFF',
  jugadores: Array.from({ length: n }, (_, i) => ({ nombre: `J${i}`, apellido: nombre.slice(0, 3), dorsal: i + 1 })),
});

describe('torneo de demo', () => {
  it('Liga de verano: 3 fechas jugadas, tabla, goleador y un suspendido', async () => {
    const lista = await e.pedir<any[]>('GET', '/api/torneos', undefined, sofia);
    expect(lista.cuerpo).toHaveLength(1);
    expect(lista.cuerpo[0]).toMatchObject({ nombre: 'Liga de verano', equipos: 6, partidos: 15, jugados: 9 });
    const v = await e.pedir<any>('GET', `/api/torneos/${lista.cuerpo[0].id}`, undefined, sofia);
    expect(v.cuerpo.tablas[0].filas).toHaveLength(6);
    expect(v.cuerpo.tablas[0].filas.every((f: any) => f.pj === 3)).toBe(true);
    expect(v.cuerpo.goleadores[0].jugador).toBe('Juan Pérez');
    expect(v.cuerpo.suspendidos.map((s: any) => s.jugador)).toContain('Martín Gómez');
    const fecha4 = v.cuerpo.partidos.filter((p: any) => p.ronda === 4);
    expect(fecha4.every((p: any) => p.inicio && p.cancha)).toBe(true);
  });

  it('los partidos programados aparecen en la agenda como turnos de torneo', async () => {
    const v = (await e.pedir<any>('GET', `/api/torneos/${(await e.pedir<any[]>('GET', '/api/torneos', undefined, sofia)).cuerpo[0].id}`, undefined, sofia)).cuerpo;
    const fecha = v.partidos.find((p: any) => p.ronda === 4).fecha;
    const agenda = await e.pedir<any>('GET', `/api/agenda?fecha=${fecha}`, undefined, sofia);
    expect(agenda.cuerpo.turnos.filter((t: any) => t.tipo === 'torneo')).toHaveLength(3);
  });
});

describe('crear y jugar un torneo', () => {
  it('solo el admin crea torneos; valida nombres repetidos', async () => {
    const datos = { nombre: 'Copa', formato: 'copa', modalidad: 'F5', equipos: [equipo('A'), equipo('B')] };
    expect((await e.pedir('POST', '/api/torneos', datos, sofia)).status).toBe(403);
    const rep = await e.pedir<any>('POST', '/api/torneos', { ...datos, equipos: [equipo('A'), equipo('a')] }, admin);
    expect(rep.status).toBe(400);
    expect(rep.cuerpo.mensaje).toBe('Hay dos equipos con el mismo nombre');
  });

  it('copa de 4: semis, penales obligatorios en empate y el ganador pasa a la final', async () => {
    const r = await e.pedir<any>('POST', '/api/torneos', { nombre: 'Copa Relámpago', formato: 'copa', modalidad: 'F5', equipos: ['A', 'B', 'C', 'D'].map((n) => equipo(n)) }, admin);
    expect(r.status).toBe(201);
    const id = r.cuerpo.torneo.id;
    const semi = r.cuerpo.partidos.find((p: any) => p.ronda === 1 && p.llave === 1);
    expect(semi.nombreRonda).toBe('Semifinal');
    const final = () => e.pedir<any>('GET', `/api/torneos/${id}`, undefined, sofia).then((x) => x.cuerpo.partidos.find((p: any) => p.ronda === 2));
    expect((await final()).local).toBeNull();
    const empate = await e.pedir<any>('POST', `/api/torneos/${id}/partidos/${semi.id}/resultado`, { golesLocal: 1, golesVisitante: 1 }, sofia);
    expect(empate.status).toBe(400);
    expect(empate.cuerpo.error).toBe('penales');
    await e.pedir('POST', `/api/torneos/${id}/partidos/${semi.id}/resultado`, { golesLocal: 1, golesVisitante: 1, penalesLocal: 2, penalesVisitante: 4 }, sofia);
    expect((await final()).local).toBe(semi.visitante);
  });

  it('valida que los goleadores sean de los equipos y no superen los goles', async () => {
    const r = await e.pedir<any>('POST', '/api/torneos', { nombre: 'Liga', formato: 'liga', modalidad: 'F5', equipos: ['A', 'B', 'C'].map((n) => equipo(n)) }, admin);
    const id = r.cuerpo.torneo.id;
    const p = r.cuerpo.partidos[0];
    const plantelLocal = (await e.pedir<any>('GET', `/api/torneos/${id}/equipos/${p.localId}`, undefined, sofia)).cuerpo;
    const jl = plantelLocal.jugadores[0].id;
    const ajeno = (await e.pedir<any>('GET', `/api/torneos/${id}/equipos/${r.cuerpo.equipos.find((x: any) => x.id !== p.localId && x.id !== p.visitanteId).id}`, undefined, sofia)).cuerpo.jugadores[0].id;
    expect((await e.pedir<any>('POST', `/api/torneos/${id}/partidos/${p.id}/resultado`, { golesLocal: 1, golesVisitante: 0, eventos: [{ jugadorId: ajeno, tipo: 'gol' }] }, sofia)).cuerpo.error).toBe('jugador');
    expect((await e.pedir<any>('POST', `/api/torneos/${id}/partidos/${p.id}/resultado`, { golesLocal: 0, golesVisitante: 0, eventos: [{ jugadorId: jl, tipo: 'gol' }] }, sofia)).cuerpo.error).toBe('goles');
    const ok = await e.pedir<any>('POST', `/api/torneos/${id}/partidos/${p.id}/resultado`, { golesLocal: 2, golesVisitante: 0, eventos: [{ jugadorId: jl, tipo: 'gol' }, { jugadorId: jl, tipo: 'gol' }] }, sofia);
    expect(ok.cuerpo.tablas[0].filas[0]).toMatchObject({ equipo: p.localId, pts: 3, gf: 2 });
    expect(ok.cuerpo.libres).toHaveLength(3);
  });

  it('programar una fecha reparte los partidos en las canchas y franja elegidas', async () => {
    const r = await e.pedir<any>('POST', '/api/torneos', { nombre: 'Liga 4', formato: 'liga', modalidad: 'F5', duracionPartidoMin: 60, equipos: ['A', 'B', 'C', 'D'].map((n) => equipo(n)) }, admin);
    const canchas = (await e.pedir<any[]>('GET', '/api/canchas', undefined, sofia)).cuerpo;
    const c3 = canchas.find((c) => c.nombre === 'Cancha 3').id;
    const res = await e.pedir<any>('POST', `/api/torneos/${r.cuerpo.torneo.id}/programar`, { ronda: 1, fecha: '2027-01-09', canchas: [c3], desde: '14:00', hasta: '16:00' }, sofia);
    expect(res.cuerpo).toEqual({ programados: 2, sinLugar: 0 });
    const agenda = await e.pedir<any>('GET', '/api/agenda?fecha=2027-01-09', undefined, sofia);
    expect(agenda.cuerpo.turnos.map((t: any) => `${t.inicio} ${t.tipo}`)).toEqual(['14:00 torneo', '15:00 torneo']);
  });
});

describe('acreditación con QR', () => {
  async function demo() {
    const id = (await e.pedir<any[]>('GET', '/api/torneos', undefined, sofia)).cuerpo[0].id;
    const v = (await e.pedir<any>('GET', `/api/torneos/${id}`, undefined, sofia)).cuerpo;
    return { id, v };
  }

  it('jugador habilitado, suspendido y credencial falsa', async () => {
    const { id, v } = await demo();
    const pibes = v.equipos.find((x: any) => x.nombre === 'Los Pibes FC').id;
    const asado = v.equipos.find((x: any) => x.nombre === 'Deportivo Asado').id;
    const perez = (await e.pedir<any>('GET', `/api/torneos/${id}/equipos/${pibes}`, undefined, sofia)).cuerpo.jugadores.find((j: any) => j.apellido === 'Pérez');
    const gomez = (await e.pedir<any>('GET', `/api/torneos/${id}/equipos/${asado}`, undefined, sofia)).cuerpo.jugadores.find((j: any) => j.apellido === 'Gómez');
    expect(perez.dni ?? null).toBeNull();
    expect(perez.credencial).not.toContain('dni');

    const ok = await e.pedir<any>('POST', '/api/torneos/acreditar', { codigo: perez.credencial }, sofia);
    expect(ok.cuerpo).toMatchObject({ valida: true, habilitado: true, jugador: { apellido: 'Pérez' } });
    const susp = await e.pedir<any>('POST', '/api/torneos/acreditar', { codigo: gomez.credencial }, sofia);
    expect(susp.cuerpo).toMatchObject({ valida: true, habilitado: false });
    expect(susp.cuerpo.mensaje).toMatch(/Suspendido/);
    const falsa = await e.pedir<any>('POST', '/api/torneos/acreditar', { codigo: perez.credencial.slice(0, -3) + 'AAA' }, sofia);
    expect(falsa.cuerpo).toEqual({ valida: false, mensaje: 'Credencial no válida para este predio' });
    const log = await e.pedir<any[]>('GET', `/api/torneos/${id}/acreditaciones`, undefined, sofia);
    expect(log.cuerpo.map((a) => a.habilitado)).toEqual([true, false]);
  });

  it('sin el módulo Torneos en el plan, no se puede usar', async () => {
    await e.pedir('PUT', '/api/demo/plan', { plan: 'basico', modulos: [] }, sofia);
    const r = await e.pedir<any>('GET', '/api/torneos', undefined, sofia);
    expect(r.status).toBe(402);
    expect(r.cuerpo.error).toBe('plan');
  });
});
