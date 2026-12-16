/**
 * Links de notificación que funcionan sin backend ni OAuth:
 * - wa.me con el mensaje prearmado del recordatorio.
 * - "Agregar a Google Calendar" con plantilla de evento.
 */

import { type Fecha, type Hora, diaDeSemana, fechaADias, horaAMinutos } from '../util/tiempo.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export interface DatosRecordatorio {
  nombreCliente: string;
  nombrePredio: string;
  cancha: string;
  fecha: Fecha;
  inicio: Hora;
  duracionMin: number;
  direccion?: string;
}

/** "hoy", "mañana" o "el martes 15/12", relativo a la fecha de envío. */
export function cuandoEnPalabras(fecha: Fecha, hoy: Fecha): string {
  const diff = fechaADias(fecha) - fechaADias(hoy);
  if (diff === 0) return 'hoy';
  if (diff === 1) return 'mañana';
  const [, m, d] = fecha.split('-').map(Number);
  return `el ${DIAS[diaDeSemana(fecha)]} ${d}/${m}`;
}

/** Variables disponibles en la plantilla que edita el admin. */
export const VARIABLES_PLANTILLA = ['nombre', 'cuando', 'hora', 'cancha', 'predio', 'calendario'] as const;

export const PLANTILLA_POR_DEFECTO =
  '¡Hola {nombre}! Te recordamos tu turno {cuando} a las {hora} en {cancha} ({predio}). ' +
  'Agregalo a tu calendario: {calendario}';

export function linkGoogleCalendar(datos: DatosRecordatorio): string {
  const [y, mo, d] = datos.fecha.split('-');
  const ini = horaAMinutos(datos.inicio);
  const fin = ini + datos.duracionMin;
  const fechaFin = fin >= 1440 ? sumarDias(datos.fecha, Math.floor(fin / 1440)) : datos.fecha;
  const fmt = (f: Fecha, min: number) => {
    const m = ((min % 1440) + 1440) % 1440;
    return `${f.replaceAll('-', '')}T${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`;
  };
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Fútbol - ${datos.cancha} (${datos.nombrePredio})`,
    dates: `${fmt(`${y}-${mo}-${d}`, ini)}/${fmt(fechaFin, fin)}`,
    // Hora local del predio: evita que el evento se corra si el celular está en otra zona.
    ctz: 'America/Argentina/Buenos_Aires',
  });
  if (datos.direccion) params.set('location', datos.direccion);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function sumarDias(f: Fecha, n: number): Fecha {
  return new Date((fechaADias(f) + n) * 86_400_000).toISOString().slice(0, 10);
}

export function armarMensaje(plantilla: string, datos: DatosRecordatorio, hoy: Fecha): string {
  const valores: Record<(typeof VARIABLES_PLANTILLA)[number], string> = {
    nombre: datos.nombreCliente,
    cuando: cuandoEnPalabras(datos.fecha, hoy),
    hora: datos.inicio,
    cancha: datos.cancha,
    predio: datos.nombrePredio,
    calendario: linkGoogleCalendar(datos),
  };
  return plantilla.replace(/\{(\w+)\}/g, (todo, clave: string) =>
    clave in valores ? valores[clave as keyof typeof valores] : todo,
  );
}

/** Link wa.me. `telefonoWhatsapp` es el formato normalizado: '5493415551234'. */
export function linkWhatsapp(telefonoWhatsapp: string, mensaje: string): string {
  if (!/^549\d{10}$/.test(telefonoWhatsapp)) {
    throw new RangeError('Usá el teléfono normalizado con normalizarTelefonoAR (549 + 10 dígitos)');
  }
  return `https://wa.me/${telefonoWhatsapp}?text=${encodeURIComponent(mensaje)}`;
}
