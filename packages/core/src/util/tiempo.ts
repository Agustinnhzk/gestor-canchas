/**
 * Utilidades de fecha y hora sin zona horaria.
 *
 * El dominio trabaja con fechas locales del predio ('YYYY-MM-DD') y horas
 * ('HH:mm') como texto. Así una reserva para "el sábado a las 21" significa
 * lo mismo en la PC de recepción, en la nube o en un test, sin sorpresas de
 * husos horarios ni de horario de verano.
 */

export type Fecha = string; // 'YYYY-MM-DD'
export type Hora = string; // 'HH:mm'

const RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function esFechaValida(f: string): f is Fecha {
  const m = RE_FECHA.exec(f);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function esHoraValida(h: string): h is Hora {
  return RE_HORA.test(h);
}

/** 'HH:mm' → minutos desde la medianoche (0–1439). */
export function horaAMinutos(h: Hora): number {
  if (!esHoraValida(h)) throw new RangeError(`Hora inválida: "${h}"`);
  const [hh, mm] = h.split(':').map(Number) as [number, number];
  return hh * 60 + mm;
}

/** Minutos desde la medianoche → 'HH:mm' (admite valores ≥ 1440 dando la vuelta). */
export function minutosAHora(min: number): Hora {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Días transcurridos desde 1970-01-01 para una fecha local. */
export function fechaADias(f: Fecha): number {
  if (!esFechaValida(f)) throw new RangeError(`Fecha inválida: "${f}"`);
  const [y, mo, d] = f.split('-').map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, mo - 1, d) / 86_400_000);
}

export function diasAFecha(dias: number): Fecha {
  return new Date(dias * 86_400_000).toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function diaDeSemana(f: Fecha): number {
  // 1970-01-01 fue jueves (4).
  return (((fechaADias(f) + 4) % 7) + 7) % 7;
}

/** Minuto absoluto (desde 1970) de una fecha + hora local. */
export function minutoAbsoluto(f: Fecha, h: Hora): number {
  return fechaADias(f) * 1440 + horaAMinutos(h);
}

/** 'MM-DD' de una fecha, para comparar temporadas que se repiten cada año. */
export function mesDia(f: Fecha): string {
  return f.slice(5);
}
