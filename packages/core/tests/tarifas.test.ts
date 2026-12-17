import { describe, expect, it } from 'vitest';
import { type ConfigTarifas, ErrorTarifa, cotizarTurno, franjaNocturnaDelDia } from '../src/index.js';

const tarifa = { precioHora: 24_000, precioHoraNocturna: 28_000 };

const config: ConfigTarifas = {
  nocturnaActiva: true,
  reglaCruce: 'prorrateo',
  franjasNocturnas: [
    // Verano cruza fin de año.
    { nombre: 'Verano', temporada: { desde: '11-01', hasta: '02-28' }, desde: '20:30' },
    { nombre: 'Invierno', temporada: { desde: '05-01', hasta: '08-31' }, desde: '18:00' },
    { nombre: 'Media estación', temporada: { desde: '03-01', hasta: '10-31' }, desde: '19:30' },
  ],
};

describe('franjaNocturnaDelDia', () => {
  it('elige la temporada correcta, incluso cruzando fin de año', () => {
    expect(franjaNocturnaDelDia(config, '2026-12-12')?.nombre).toBe('Verano');
    expect(franjaNocturnaDelDia(config, '2027-01-15')?.nombre).toBe('Verano');
    expect(franjaNocturnaDelDia(config, '2026-07-04')?.nombre).toBe('Invierno');
    expect(franjaNocturnaDelDia(config, '2026-04-10')?.nombre).toBe('Media estación');
  });

  it('respeta los días de la semana', () => {
    const c: ConfigTarifas = {
      ...config,
      franjasNocturnas: [
        { nombre: 'Finde', temporada: { desde: '01-01', hasta: '12-31' }, dias: [0, 6], desde: '19:00' },
      ],
    };
    expect(franjaNocturnaDelDia(c, '2026-12-12')).not.toBeNull(); // sábado
    expect(franjaNocturnaDelDia(c, '2026-12-14')).toBeNull(); // lunes
  });

  it('nocturna desactivada → nunca aplica', () => {
    expect(franjaNocturnaDelDia({ ...config, nocturnaActiva: false }, '2026-07-04')).toBeNull();
  });
});

describe('cotizarTurno', () => {
  it('predio sin tarifa nocturna: precio único, no exige precio nocturno', () => {
    const r = cotizarTurno({ precioHora: 20_000 }, { ...config, nocturnaActiva: false }, {
      fecha: '2026-07-04',
      inicio: '22:00',
      duracionMin: 60,
    });
    expect(r).toMatchObject({ total: 20_000, minutosNocturnos: 0, corte: null });
  });

  it('turno diurno y turno nocturno completos', () => {
    expect(cotizarTurno(tarifa, config, { fecha: '2026-12-12', inicio: '18:00', duracionMin: 60 }).total).toBe(24_000);
    expect(cotizarTurno(tarifa, config, { fecha: '2026-12-12', inicio: '21:00', duracionMin: 60 }).total).toBe(28_000);
  });

  it('el mismo horario cambia de tarifa según la temporada', () => {
    const turno = { inicio: '19:00', duracionMin: 60 };
    expect(cotizarTurno(tarifa, config, { ...turno, fecha: '2026-12-12' }).total).toBe(24_000);
    expect(cotizarTurno(tarifa, config, { ...turno, fecha: '2026-07-04' }).total).toBe(28_000);
  });

  it('prorrateo cuando el turno cruza el corte', () => {
    // 20:00–21:00 en verano: 30 min diurnos + 30 nocturnos.
    const r = cotizarTurno(tarifa, config, { fecha: '2026-12-12', inicio: '20:00', duracionMin: 60 });
    expect(r).toMatchObject({ total: 26_000, minutosDiurnos: 30, minutosNocturnos: 30, corte: '20:30' });
  });

  it('regla "hora de inicio" cuando el turno cruza el corte', () => {
    const c = { ...config, reglaCruce: 'hora-inicio' as const };
    expect(cotizarTurno(tarifa, c, { fecha: '2026-12-12', inicio: '20:00', duracionMin: 60 }).total).toBe(24_000);
    expect(cotizarTurno(tarifa, c, { fecha: '2026-12-12', inicio: '20:30', duracionMin: 60 }).total).toBe(28_000);
  });

  it('turnos después de medianoche siguen siendo nocturnos', () => {
    expect(cotizarTurno(tarifa, config, { fecha: '2026-12-13', inicio: '00:00', duracionMin: 60 }).total).toBe(28_000);
    expect(cotizarTurno(tarifa, config, { fecha: '2026-12-12', inicio: '23:30', duracionMin: 90 })).toMatchObject({
      total: 42_000,
      minutosNocturnos: 90,
    });
  });

  it('duraciones de 90 minutos', () => {
    expect(cotizarTurno(tarifa, config, { fecha: '2026-12-12', inicio: '16:00', duracionMin: 90 }).total).toBe(36_000);
  });

  it('errores de configuración', () => {
    expect(() =>
      cotizarTurno({ precioHora: 1000 }, config, { fecha: '2026-12-12', inicio: '22:00', duracionMin: 60 }),
    ).toThrow(ErrorTarifa);
    expect(() => cotizarTurno(tarifa, config, { fecha: '2026-12-12', inicio: '22:00', duracionMin: 0 })).toThrow(
      ErrorTarifa,
    );
    expect(() => cotizarTurno(tarifa, config, { fecha: '2026-02-30', inicio: '22:00', duracionMin: 60 })).toThrow(
      RangeError,
    );
  });
});

describe('precio por jugador', () => {
  it('divide entre los jugadores de los dos equipos', async () => {
    const { jugadoresEnCancha, precioPorJugador } = await import('../src/index.js');
    expect([5, 6, 7, 9, 11].map((n) => jugadoresEnCancha(`F${n}`))).toEqual([10, 12, 14, 18, 22]);
    expect(precioPorJugador(50_000, 'F5')).toBe(5_000);
    expect(precioPorJugador(70_000, 'F7')).toBe(5_000);
    expect(precioPorJugador(65_000, 'F6')).toBe(5_420); // redondea para arriba a $10
    expect(precioPorJugador(1000, 'X')).toBeNull();
  });
});
