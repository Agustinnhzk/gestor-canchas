import type { Fecha, Hora } from '@canchas/core';

/** Reloj del predio: fecha y hora locales de Argentina, sin depender de la zona de la PC o del servidor. */
export interface Reloj {
  hoy(): Fecha;
  hora(): Hora;
}

export function relojPredio(zona = 'America/Argentina/Buenos_Aires'): Reloj {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const partes = () => Object.fromEntries(fmt.formatToParts(new Date()).map((p) => [p.type, p.value]));
  return {
    hoy: () => {
      const p = partes();
      return `${p.year}-${p.month}-${p.day}`;
    },
    hora: () => {
      const p = partes();
      return `${p.hour}:${p.minute}`;
    },
  };
}

/** Reloj fijo para tests y demos grabadas. */
export function relojFijo(fecha: Fecha, hora: Hora): Reloj {
  return { hoy: () => fecha, hora: () => hora };
}
