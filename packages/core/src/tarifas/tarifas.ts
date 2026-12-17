/**
 * Cálculo del precio de un turno.
 *
 * - Montos en pesos enteros (ver docs/adr/0003-montos.md).
 * - La tarifa nocturna es opcional: cada predio la activa o no desde su panel.
 * - Si está activa, la hora de corte depende de la temporada y del día de la
 *   semana (en invierno oscurece antes que en verano).
 * - Para un turno que cruza el corte, el predio elige la regla: cobrar según
 *   la hora de inicio o prorratear por minutos.
 */

import {
  type Fecha,
  type Hora,
  diaDeSemana,
  horaAMinutos,
  mesDia,
} from '../util/tiempo.js';

export interface TarifaCancha {
  /** Precio por hora en horario diurno (o único, si no hay nocturna). */
  precioHora: number;
  /** Precio por hora con luz. Obligatorio solo si el predio usa nocturna. */
  precioHoraNocturna?: number;
}

export interface FranjaNocturna {
  nombre: string;
  /** Temporada en formato 'MM-DD'. Puede cruzar fin de año (ej. 11-01 → 02-28). */
  temporada: { desde: string; hasta: string };
  /** Días de la semana a los que aplica (0 = domingo). Vacío/ausente = todos. */
  dias?: number[];
  /** Hora desde la que rige la tarifa nocturna. */
  desde: Hora;
  /**
   * Hora de la madrugada hasta la que sigue rigiendo (turnos después de las 00).
   * Por defecto '06:00'.
   */
  hastaMadrugada?: Hora;
}

export type ReglaCruce = 'hora-inicio' | 'prorrateo';

export interface ConfigTarifas {
  nocturnaActiva: boolean;
  franjasNocturnas: FranjaNocturna[];
  reglaCruce: ReglaCruce;
}

export interface TurnoACotizar {
  fecha: Fecha;
  inicio: Hora;
  duracionMin: number;
}

export interface Cotizacion {
  total: number;
  minutosDiurnos: number;
  minutosNocturnos: number;
  /** Hora de corte aplicada ese día, o null si no hubo nocturna. */
  corte: Hora | null;
  detalle: string;
}

export class ErrorTarifa extends Error {
  override name = 'ErrorTarifa';
}

function enTemporada(md: string, t: { desde: string; hasta: string }): boolean {
  return t.desde <= t.hasta ? md >= t.desde && md <= t.hasta : md >= t.desde || md <= t.hasta;
}

/** Devuelve la franja nocturna que rige en una fecha, o null. La primera que coincide gana. */
export function franjaNocturnaDelDia(config: ConfigTarifas, fecha: Fecha): FranjaNocturna | null {
  if (!config.nocturnaActiva) return null;
  const md = mesDia(fecha);
  const dow = diaDeSemana(fecha);
  return (
    config.franjasNocturnas.find(
      (f) => enTemporada(md, f.temporada) && (!f.dias || f.dias.length === 0 || f.dias.includes(dow)),
    ) ?? null
  );
}

export function cotizarTurno(
  tarifa: TarifaCancha,
  config: ConfigTarifas,
  turno: TurnoACotizar,
): Cotizacion {
  if (!Number.isInteger(turno.duracionMin) || turno.duracionMin <= 0) {
    throw new ErrorTarifa('La duración del turno debe ser un número entero de minutos mayor a 0');
  }
  if (tarifa.precioHora < 0) throw new ErrorTarifa('El precio por hora no puede ser negativo');

  const franja = franjaNocturnaDelDia(config, turno.fecha);
  const inicio = horaAMinutos(turno.inicio);
  const fin = inicio + turno.duracionMin;

  if (!franja) {
    return {
      total: Math.round((tarifa.precioHora * turno.duracionMin) / 60),
      minutosDiurnos: turno.duracionMin,
      minutosNocturnos: 0,
      corte: null,
      detalle: 'Tarifa diurna',
    };
  }

  if (tarifa.precioHoraNocturna === undefined) {
    throw new ErrorTarifa('La tarifa nocturna está activa pero la cancha no tiene precio nocturno');
  }

  const corte = horaAMinutos(franja.desde);
  const madrugada = horaAMinutos(franja.hastaMadrugada ?? '06:00');
  // Tramos nocturnos del día: [00:00, madrugada) y [corte, 24:00 + madrugada).
  const solape = (a: number, b: number) => Math.max(0, Math.min(fin, b) - Math.max(inicio, a));
  const nocturnos = solape(0, madrugada) + solape(corte, 1440 + madrugada);
  const diurnos = turno.duracionMin - nocturnos;

  if (config.reglaCruce === 'hora-inicio') {
    const esNoche = inicio >= corte || inicio < madrugada;
    const precio = esNoche ? tarifa.precioHoraNocturna : tarifa.precioHora;
    return {
      total: Math.round((precio * turno.duracionMin) / 60),
      minutosDiurnos: esNoche ? 0 : turno.duracionMin,
      minutosNocturnos: esNoche ? turno.duracionMin : 0,
      corte: franja.desde,
      detalle: esNoche ? `Tarifa nocturna (${franja.nombre})` : 'Tarifa diurna',
    };
  }

  const total = Math.round(
    (tarifa.precioHora * diurnos + tarifa.precioHoraNocturna * nocturnos) / 60,
  );
  return {
    total,
    minutosDiurnos: diurnos,
    minutosNocturnos: nocturnos,
    corte: franja.desde,
    detalle:
      nocturnos === 0
        ? 'Tarifa diurna'
        : diurnos === 0
          ? `Tarifa nocturna (${franja.nombre})`
          : `Prorrateo: ${diurnos} min diurnos + ${nocturnos} min nocturnos (${franja.nombre})`,
  };
}

/** Jugadores en cancha (los dos equipos) según el tipo: F5 = 10, F7 = 14, F11 = 22… */
export function jugadoresEnCancha(tipo: string): number | null {
  const n = Number(/^F(\d+)$/.exec(tipo)?.[1]);
  return Number.isInteger(n) && n > 0 ? n * 2 : null;
}

/** Cuánto pone cada jugador: el total dividido entre todos los que juegan, redondeado a $10. */
export function precioPorJugador(total: number, tipo: string): number | null {
  const n = jugadoresEnCancha(tipo);
  return n ? Math.ceil(total / n / 10) * 10 : null;
}
