import { describe, expect, it } from 'vitest';
import {
  type CanchaDisponibilidad,
  type Ocupacion,
  buscarConflictos,
  canchasEnConflicto,
  huecosLibres,
} from '../src/index.js';

// C1 y C2 son F5; C3 es la F7 que se arma uniendo C1 + C2. C4 es independiente.
const canchas: CanchaDisponibilidad[] = [
  { id: 'C1', nombre: 'Cancha 1' },
  { id: 'C2', nombre: 'Cancha 2' },
  { id: 'C3', nombre: 'Cancha 3 (F7)', componentes: ['C1', 'C2'] },
  { id: 'C4', nombre: 'Cancha 4' },
];

const turno = (id: string, canchaId: string, inicio: string, extra: Partial<Ocupacion> = {}): Ocupacion => ({
  id,
  canchaId,
  fecha: '2026-12-12',
  inicio,
  duracionMin: 60,
  tipo: 'turno',
  estado: 'reservado',
  ...extra,
});

describe('canchasEnConflicto', () => {
  it('una F5 bloquea la F7 que la contiene, pero no a su vecina', () => {
    expect([...canchasEnConflicto('C1', canchas)].sort()).toEqual(['C1', 'C3']);
  });
  it('la F7 bloquea sus dos F5', () => {
    expect([...canchasEnConflicto('C3', canchas)].sort()).toEqual(['C1', 'C2', 'C3']);
  });
  it('una cancha simple solo choca consigo misma', () => {
    expect([...canchasEnConflicto('C4', canchas)]).toEqual(['C4']);
  });
});

describe('buscarConflictos', () => {
  const existentes = [turno('t1', 'C1', '20:00'), turno('t2', 'C4', '21:00')];

  it('detecta solapamiento en la misma cancha', () => {
    const r = buscarConflictos({ canchaId: 'C1', fecha: '2026-12-12', inicio: '20:30', duracionMin: 60 }, existentes, canchas);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ motivo: 'misma-cancha', ocupacion: { id: 't1' } });
  });

  it('turnos pegados (uno termina cuando empieza el otro) no chocan', () => {
    expect(buscarConflictos({ canchaId: 'C1', fecha: '2026-12-12', inicio: '21:00', duracionMin: 60 }, existentes, canchas)).toEqual([]);
  });

  it('reservar la F7 choca con un turno en una de sus F5', () => {
    const r = buscarConflictos({ canchaId: 'C3', fecha: '2026-12-12', inicio: '20:00', duracionMin: 60 }, existentes, canchas);
    expect(r).toMatchObject([{ motivo: 'cancha-compuesta', ocupacion: { id: 't1' } }]);
  });

  it('la cancha vecina queda libre', () => {
    expect(buscarConflictos({ canchaId: 'C2', fecha: '2026-12-12', inicio: '20:00', duracionMin: 60 }, existentes, canchas)).toEqual([]);
  });

  it('los turnos cancelados liberan la cancha', () => {
    const conCancelado = [turno('t3', 'C4', '19:00', { estado: 'cancelado' })];
    expect(buscarConflictos({ canchaId: 'C4', fecha: '2026-12-12', inicio: '19:00', duracionMin: 60 }, conCancelado, canchas)).toEqual([]);
  });

  it('al editar un turno no choca consigo mismo', () => {
    expect(buscarConflictos({ id: 't1', canchaId: 'C1', fecha: '2026-12-12', inicio: '20:30', duracionMin: 60 }, existentes, canchas)).toEqual([]);
  });

  it('un turno que pasa la medianoche choca con el de las 00 del día siguiente', () => {
    const madrugada = [turno('t4', 'C4', '00:00', { fecha: '2026-12-13' })];
    const r = buscarConflictos({ canchaId: 'C4', fecha: '2026-12-12', inicio: '23:30', duracionMin: 60 }, madrugada, canchas);
    expect(r).toHaveLength(1);
  });

  it('los bloqueos de torneo también ocupan', () => {
    const torneo = [turno('tor', 'C4', '18:00', { tipo: 'torneo', duracionMin: 120 })];
    expect(buscarConflictos({ canchaId: 'C4', fecha: '2026-12-12', inicio: '19:00', duracionMin: 60 }, torneo, canchas)).toHaveLength(1);
  });
});

describe('huecosLibres', () => {
  it('devuelve las franjas libres respetando canchas compuestas', () => {
    const existentes = [turno('t1', 'C1', '19:00'), turno('t2', 'C2', '21:00', { duracionMin: 90 })];
    // Para la F7 (C3) ocupan los turnos de C1 y C2.
    expect(huecosLibres('C3', '2026-12-12', { desde: '18:00', hasta: '00:00' }, existentes, canchas)).toEqual([
      { inicio: '18:00', fin: '19:00' },
      { inicio: '20:00', fin: '21:00' },
      { inicio: '22:30', fin: '00:00' },
    ]);
    // Para la F5 C4 (independiente) está todo libre.
    expect(huecosLibres('C4', '2026-12-12', { desde: '18:00', hasta: '00:00' }, existentes, canchas)).toEqual([
      { inicio: '18:00', fin: '00:00' },
    ]);
  });

  it('apertura que cruza medianoche', () => {
    const existentes = [turno('t1', 'C4', '20:00'), turno('t2', 'C4', '22:00')];
    expect(huecosLibres('C4', '2026-12-12', { desde: '18:00', hasta: '01:00' }, existentes, canchas)).toEqual([
      { inicio: '18:00', fin: '20:00' },
      { inicio: '21:00', fin: '22:00' },
      { inicio: '23:00', fin: '01:00' },
    ]);
  });
});
