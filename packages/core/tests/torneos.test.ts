import { describe, expect, it } from 'vitest';
import {
  DESEMPATES_POR_DEFECTO, type CanchaDisponibilidad, type Evento, type PartidoEstado,
  asignarHorarios, calcularTabla, credencialJugador, estadoJugadores, fixtureCopa, fixtureGrupos, fixtureLiga,
  ganador, goleadores, nombreRonda, puntosFairPlay, resolverCruces, verificarCredencial,
} from '../src/index.js';

const eq = (n: number) => Array.from({ length: n }, (_, i) => `E${i + 1}`);
const reglas = { victoria: 3, empate: 1, derrota: 0, desempates: DESEMPATES_POR_DEFECTO };

describe('fixture de liga', () => {
  it('par: todos contra todos una vez, n-1 fechas, nadie juega dos veces por fecha', () => {
    const f = fixtureLiga(eq(8));
    expect(f.partidos).toHaveLength(28);
    expect(Math.max(...f.partidos.map((p) => p.ronda))).toBe(7);
    for (let r = 1; r <= 7; r++) {
      const enFecha = f.partidos.filter((p) => p.ronda === r).flatMap((p) => [p.local, p.visitante]);
      expect(new Set(enFecha).size).toBe(8);
    }
    const pares = new Set(f.partidos.map((p) => [p.local, p.visitante].sort().join('-')));
    expect(pares.size).toBe(28);
    expect(f.libres).toEqual([]);
  });

  it('impar: un equipo libre por fecha, cada uno libre una sola vez', () => {
    const f = fixtureLiga(eq(5));
    expect(f.partidos).toHaveLength(10);
    expect(f.libres).toHaveLength(5);
    expect(new Set(f.libres.map((l) => l.equipo)).size).toBe(5);
  });

  it('ida y vuelta invierte la localía', () => {
    const f = fixtureLiga(eq(4), true);
    expect(f.partidos).toHaveLength(12);
    const ida = f.partidos.find((p) => p.ronda === 1)!;
    expect(f.partidos.some((p) => p.ronda > 3 && p.local === ida.visitante && p.visitante === ida.local)).toBe(true);
  });

  it('la localía se reparte', () => {
    const f = fixtureLiga(eq(6));
    const locales = eq(6).map((e) => f.partidos.filter((p) => p.local === e).length);
    expect(Math.max(...locales) - Math.min(...locales)).toBeLessThanOrEqual(2);
  });

  it('rechaza equipos repetidos o insuficientes', () => {
    expect(() => fixtureLiga(['A'])).toThrow();
    expect(() => fixtureLiga(['A', 'A'])).toThrow();
  });
});

describe('copa', () => {
  it('8 equipos: cuartos, semis y final con cruces a definir', () => {
    const f = fixtureCopa(eq(8));
    expect(f.partidos.map((p) => p.ronda)).toEqual([1, 1, 1, 1, 2, 2, 3]);
    expect(f.partidos[0]).toMatchObject({ local: 'E1', visitante: 'E8' });
    expect(f.partidos.at(-1)).toMatchObject({ local: null, origenLocal: { tipo: 'partido', ronda: 2, llave: 1 } });
    expect(nombreRonda(4)).toBe('Cuartos de final');
  });

  it('6 equipos: los 2 primeros pasan directo y no se cruzan entre sí en semis', () => {
    const f = fixtureCopa(eq(6));
    const primera = f.partidos.filter((p) => p.ronda === 1);
    expect(primera.map((p) => [p.local, p.visitante])).toEqual([['E3', 'E6'], ['E4', 'E5']]);
    const semis = f.partidos.filter((p) => p.ronda === 2);
    expect(semis).toHaveLength(2);
    expect(semis.map((p) => p.local)).toEqual(['E1', 'E2']);
  });
});

describe('grupos + playoff', () => {
  it('16 equipos en 4 grupos: 24 partidos de grupo y cuartos A1-?, cruzados', () => {
    const f = fixtureGrupos(eq(16), 4);
    const grupos = f.partidos.filter((p) => p.fase === 'grupos');
    expect(grupos).toHaveLength(24);
    const playoff = f.partidos.filter((p) => p.fase === 'playoff');
    expect(playoff).toHaveLength(7);
    expect(playoff[0]).toMatchObject({ origenLocal: { tipo: 'grupo', grupo: 'A', posicion: 1 }, origenVisitante: { tipo: 'grupo', grupo: 'D', posicion: 2 } });
    expect(Math.min(...playoff.map((p) => p.ronda))).toBe(4);
  });

  it('se resuelven los cruces cuando termina un grupo y cuando hay ganador', () => {
    const f = fixtureGrupos(eq(8), 2);
    const ps: PartidoEstado[] = f.partidos.map((p) => ({ ...p, jugado: false, golesLocal: null, golesVisitante: null, penalesLocal: null, penalesVisitante: null }));
    resolverCruces(ps, new Map([['A', ['E1', 'E3']], ['B', ['E2', 'E4']]]));
    const semis = ps.filter((p) => p.fase === 'playoff' && p.local && p.visitante);
    expect(semis.map((p) => [p.local, p.visitante])).toEqual([['E1', 'E4'], ['E2', 'E3']]);
    Object.assign(semis[0]!, { jugado: true, golesLocal: 1, golesVisitante: 1, penalesLocal: 3, penalesVisitante: 4 });
    Object.assign(semis[1]!, { jugado: true, golesLocal: 2, golesVisitante: 0 });
    resolverCruces(ps, new Map());
    expect(ps.at(-1)).toMatchObject({ local: 'E4', visitante: 'E2' });
  });

  it('ganador: empate sin penales no define', () => {
    const base = { fase: 'playoff' as const, ronda: 1, llave: 1, local: 'A', visitante: 'B', origenLocal: null, origenVisitante: null, jugado: true, penalesLocal: null, penalesVisitante: null };
    expect(ganador({ ...base, golesLocal: 2, golesVisitante: 2 })).toBeNull();
    expect(ganador({ ...base, golesLocal: 0, golesVisitante: 1 })).toBe('B');
  });
});

describe('tabla de posiciones', () => {
  const res = [
    { local: 'A', visitante: 'B', golesLocal: 2, golesVisitante: 0 },
    { local: 'C', visitante: 'D', golesLocal: 1, golesVisitante: 1 },
    { local: 'B', visitante: 'C', golesLocal: 3, golesVisitante: 1 },
    { local: 'D', visitante: 'A', golesLocal: 0, golesVisitante: 0 },
  ];
  it('puntos, goles y forma', () => {
    const t = calcularTabla(['A', 'B', 'C', 'D'], res, reglas);
    expect(t[0]).toMatchObject({ equipo: 'A', pj: 2, pts: 4, gf: 2, gc: 0, dg: 2, forma: ['G', 'E'] });
    expect(t.map((f) => f.equipo)).toEqual(['A', 'B', 'D', 'C']);
  });

  it('desempates en el orden configurado', () => {
    // B y C terminan con 4 puntos: B hizo más goles, pero C le ganó el partido entre ellos.
    const r = [
      { local: 'B', visitante: 'X', golesLocal: 5, golesVisitante: 0 },
      { local: 'C', visitante: 'B', golesLocal: 1, golesVisitante: 0 },
      { local: 'B', visitante: 'Y', golesLocal: 0, golesVisitante: 0 },
      { local: 'C', visitante: 'X', golesLocal: 0, golesVisitante: 0 },
    ];
    const equipos = ['B', 'C', 'X', 'Y'];
    const conEntreSi = calcularTabla(equipos, r, { ...reglas, desempates: ['entre-si'] });
    expect(conEntreSi.slice(0, 2).map((f) => [f.equipo, f.pts])).toEqual([['C', 4], ['B', 4]]);
    const conGoles = calcularTabla(equipos, r, { ...reglas, desempates: ['goles-favor'] });
    expect(conGoles.slice(0, 2).map((f) => f.equipo)).toEqual(['B', 'C']);
  });

  it('fair play: menos tarjetas va primero', () => {
    const r = [{ local: 'A', visitante: 'B', golesLocal: 1, golesVisitante: 1 }];
    const ev: Evento[] = [{ partidoId: 'p', jugadorId: 'j', equipoId: 'A', tipo: 'roja' }];
    const t = calcularTabla(['A', 'B'], r, { ...reglas, desempates: ['fair-play'] }, puntosFairPlay(ev));
    expect(t[0]!.equipo).toBe('B');
  });

  it('puntos configurables (ej. 2 por victoria)', () => {
    const t = calcularTabla(['A', 'B'], [res[0]!], { ...reglas, victoria: 2 });
    expect(t[0]!.pts).toBe(2);
  });
});

describe('goleadores y sanciones', () => {
  const ev: Evento[] = [
    { partidoId: 'p1', jugadorId: 'j1', equipoId: 'A', tipo: 'gol' },
    { partidoId: 'p1', jugadorId: 'j1', equipoId: 'A', tipo: 'gol' },
    { partidoId: 'p2', jugadorId: 'j2', equipoId: 'A', tipo: 'gol' },
  ];
  it('goleadores ordenados', () => {
    expect(goleadores(ev)).toEqual([{ jugadorId: 'j1', equipoId: 'A', goles: 2 }, { jugadorId: 'j2', equipoId: 'A', goles: 1 }]);
  });

  const jugadores = new Map([['j1', 'A'], ['j2', 'A'], ['j3', 'B']]);
  const partidos = ['p1', 'p2', 'p3', 'p4'].map((id) => ({ id, local: 'A', visitante: 'B' }));
  const r = { amarillasParaSuspension: 3, partidosPorAcumulacion: 1, partidosPorRoja: 2 };

  it('tercera amarilla: suspendido el próximo partido y después vuelve', () => {
    const am = (p: string): Evento => ({ partidoId: p, jugadorId: 'j1', equipoId: 'A', tipo: 'amarilla' });
    const tras3 = estadoJugadores(partidos.slice(0, 3), [am('p1'), am('p2'), am('p3')], jugadores, r);
    expect(tras3.get('j1')).toMatchObject({ partidosSuspendido: 1, amarillasAcumuladas: 0 });
    const tras4 = estadoJugadores(partidos, [am('p1'), am('p2'), am('p3')], jugadores, r);
    expect(tras4.get('j1')!.partidosSuspendido).toBe(0);
  });

  it('roja directa: 2 partidos', () => {
    const roja: Evento = { partidoId: 'p1', jugadorId: 'j3', equipoId: 'B', tipo: 'roja' };
    expect(estadoJugadores(partidos.slice(0, 1), [roja], jugadores, r).get('j3')!.partidosSuspendido).toBe(2);
    expect(estadoJugadores(partidos.slice(0, 2), [roja], jugadores, r).get('j3')!.partidosSuspendido).toBe(1);
    expect(estadoJugadores(partidos.slice(0, 3), [roja], jugadores, r).get('j3')!.partidosSuspendido).toBe(0);
  });
});

describe('jornada: asignar horarios', () => {
  const canchas: CanchaDisponibilidad[] = [{ id: 'C1', nombre: '1' }, { id: 'C2', nombre: '2' }];
  it('reparte por horario en las canchas elegidas y respeta lo ocupado', () => {
    const ocupada = { id: 'x', canchaId: 'C2', fecha: '2026-12-19', inicio: '14:00', duracionMin: 60, tipo: 'turno' as const, estado: 'reservado' as const };
    const r = asignarHorarios(['p1', 'p2', 'p3', 'p4'], { fecha: '2026-12-19', canchas: ['C1', 'C2'], desde: '14:00', hasta: '17:00', duracionMin: 50 }, [ocupada], canchas);
    expect(r.asignaciones).toEqual([
      { partidoId: 'p1', canchaId: 'C1', inicio: '14:00' },
      { partidoId: 'p2', canchaId: 'C1', inicio: '14:50' },
      { partidoId: 'p3', canchaId: 'C1', inicio: '15:40' },
      { partidoId: 'p4', canchaId: 'C2', inicio: '15:40' },
    ]);
    expect(r.sinLugar).toEqual([]);
  });
  it('avisa los partidos que no entran', () => {
    const r = asignarHorarios(['p1', 'p2', 'p3'], { fecha: '2026-12-19', canchas: ['C1'], desde: '14:00', hasta: '15:00', duracionMin: 50 }, [], canchas);
    expect(r.sinLugar).toEqual(['p2', 'p3']);
  });
});

describe('credenciales QR', () => {
  const secreto = 'a1'.repeat(32);
  it('firma y verifica sin internet; no contiene el DNI', () => {
    const c = credencialJugador('jug-123', secreto);
    expect(c.startsWith('jug-123.')).toBe(true);
    expect(verificarCredencial(c, secreto)).toBe('jug-123');
  });
  it('rechaza credenciales adulteradas o de otro predio', () => {
    const c = credencialJugador('jug-123', secreto);
    expect(verificarCredencial(c.replace('jug-123', 'jug-124'), secreto)).toBeNull();
    expect(verificarCredencial(c, 'b2'.repeat(32))).toBeNull();
    expect(verificarCredencial('basura', secreto)).toBeNull();
  });
});

describe('código corto de credencial', () => {
  it('8 caracteres legibles, estable, distinto por jugador y por predio', async () => {
    const { codigoCortoJugador, normalizarCodigoCorto } = await import('../src/index.js');
    const s1 = 'ab'.repeat(32);
    const a = codigoCortoJugador('jug-1', s1);
    expect(a).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(codigoCortoJugador('jug-1', s1)).toBe(a);
    expect(codigoCortoJugador('jug-2', s1)).not.toBe(a);
    expect(codigoCortoJugador('jug-1', 'cd'.repeat(32))).not.toBe(a);
    expect(normalizarCodigoCorto(a.toLowerCase().replace('-', ' '))).toBe(a);
    expect(normalizarCodigoCorto('O0I1-ABCD')).toBeNull();
  });
});
