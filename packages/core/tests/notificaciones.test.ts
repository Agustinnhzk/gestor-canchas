import { describe, expect, it } from 'vitest';
import {
  PLANTILLA_POR_DEFECTO,
  armarMensaje,
  cuandoEnPalabras,
  linkGoogleCalendar,
  linkWhatsapp,
} from '../src/index.js';

const datos = {
  nombreCliente: 'Pablo',
  nombrePredio: 'La Redonda',
  cancha: 'Cancha 3',
  fecha: '2026-12-15',
  inicio: '21:00',
  duracionMin: 60,
};

describe('cuandoEnPalabras', () => {
  it('hoy, mañana o día con fecha', () => {
    expect(cuandoEnPalabras('2026-12-11', '2026-12-11')).toBe('hoy');
    expect(cuandoEnPalabras('2026-12-12', '2026-12-11')).toBe('mañana');
    expect(cuandoEnPalabras('2026-12-15', '2026-12-11')).toBe('el martes 15/12');
  });
});

describe('linkGoogleCalendar', () => {
  it('arma la plantilla de evento con hora local del predio', () => {
    const url = new URL(linkGoogleCalendar(datos));
    expect(url.hostname).toBe('calendar.google.com');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('dates')).toBe('20261215T210000/20261215T220000');
    expect(url.searchParams.get('ctz')).toBe('America/Argentina/Buenos_Aires');
  });

  it('turno que termina después de medianoche pasa al día siguiente', () => {
    const url = new URL(linkGoogleCalendar({ ...datos, inicio: '23:30', duracionMin: 90 }));
    expect(url.searchParams.get('dates')).toBe('20261215T233000/20261216T010000');
  });
});

describe('mensaje de WhatsApp', () => {
  it('reemplaza las variables y deja intactas las desconocidas', () => {
    const msg = armarMensaje('Hola {nombre}, {cuando} a las {hora}. {otra}', datos, '2026-12-14');
    expect(msg).toBe('Hola Pablo, mañana a las 21:00. {otra}');
  });

  it('la plantilla por defecto incluye el link de calendario', () => {
    expect(armarMensaje(PLANTILLA_POR_DEFECTO, datos, '2026-12-11')).toContain('https://calendar.google.com/');
  });

  it('link wa.me con texto codificado', () => {
    const url = linkWhatsapp('5493415551234', '¡Hola! Cancha 3 & más');
    expect(url).toBe('https://wa.me/5493415551234?text=%C2%A1Hola!%20Cancha%203%20%26%20m%C3%A1s');
  });

  it('rechaza teléfonos sin normalizar', () => {
    expect(() => linkWhatsapp('0341155551234', 'hola')).toThrow(RangeError);
  });
});
