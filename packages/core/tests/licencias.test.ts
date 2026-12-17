import { describe, expect, it } from 'vitest';
import {
  type Licencia,
  codigoEquipo,
  firmarLicencia,
  normalizarEquipo,
  generarClaves,
  puede,
  verificarLicencia,
} from '../src/index.js';

const claves = generarClaves();

const basicoConTorneos: Licencia = {
  v: 1,
  id: 'lic_001',
  predio: 'Complejo La Redonda',
  plan: 'basico',
  modulos: ['torneos'],
  soporte: 'mensual',
  emitida: '2026-12-11',
  soporteHasta: '2027-12-31',
};

describe('firma y verificación', () => {
  it('una licencia firmada se verifica con la clave pública', () => {
    const codigo = firmarLicencia(basicoConTorneos, claves.privada);
    const r = verificarLicencia(codigo, claves.publica, '2026-12-11');
    expect(r).toEqual({ ok: true, licencia: basicoConTorneos, soporteVigente: true });
  });

  it('editar el contenido para pasarse a Pro invalida la firma', () => {
    const codigo = firmarLicencia(basicoConTorneos, claves.privada);
    const [payload, firma] = codigo.split('.');
    const json = JSON.parse(atob(payload!.replaceAll('-', '+').replaceAll('_', '/')));
    json.plan = 'pro';
    const trucho = btoa(JSON.stringify(json)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    expect(verificarLicencia(`${trucho}.${firma}`, claves.publica, '2026-12-11')).toEqual({ ok: false, motivo: 'firma' });
  });

  it('una licencia firmada con otra clave no vale', () => {
    const otra = generarClaves();
    const codigo = firmarLicencia({ ...basicoConTorneos, plan: 'pro' }, otra.privada);
    expect(verificarLicencia(codigo, claves.publica, '2026-12-11')).toMatchObject({ ok: false, motivo: 'firma' });
  });

  it('el orden de las claves del objeto no cambia la firma', () => {
    const { soporteHasta, ...resto } = basicoConTorneos;
    const desordenada = { soporteHasta, ...resto } as Licencia;
    expect(firmarLicencia(desordenada, claves.privada)).toBe(firmarLicencia(basicoConTorneos, claves.privada));
  });

  it('códigos rotos no explotan', () => {
    for (const basura of ['', 'abc', 'a.b.c', '!!!.???', 'eyJ2IjoxfQ.AAAA']) {
      expect(verificarLicencia(basura, claves.publica, '2026-12-11').ok).toBe(false);
    }
  });

  it('una firma válida con contenido inesperado se rechaza', () => {
    const codigo = firmarLicencia({ ...basicoConTorneos, plan: 'premium' } as unknown as Licencia, claves.privada);
    expect(verificarLicencia(codigo, claves.publica, '2026-12-11')).toEqual({ ok: false, motivo: 'contenido' });
  });

  it('vencido el soporte, la licencia sigue funcionando pero sin soporte', () => {
    const codigo = firmarLicencia(basicoConTorneos, claves.privada);
    expect(verificarLicencia(codigo, claves.publica, '2028-01-01')).toMatchObject({ ok: true, soporteVigente: false });
  });
});

describe('puede (features por plan y módulos)', () => {
  const pro: Licencia = { ...basicoConTorneos, plan: 'pro', modulos: [] };

  it('Básico: lo esencial sí, lo de nube no', () => {
    expect(puede(basicoConTorneos, 'agenda')).toBe(true);
    expect(puede(basicoConTorneos, 'whatsapp-link')).toBe(true);
    expect(puede(basicoConTorneos, 'qr-posnet')).toBe(false);
    expect(puede(basicoConTorneos, 'reservas-web')).toBe(false);
  });

  it('módulos se suman a cualquier plan', () => {
    expect(puede(basicoConTorneos, 'torneos')).toBe(true);
    expect(puede(basicoConTorneos, 'cantina')).toBe(false);
    expect(puede(pro, 'torneos')).toBe(false);
    expect(puede({ ...pro, modulos: ['caja'] }, 'cantina')).toBe(true);
  });

  it('portal en vivo necesita Torneos y Pro', () => {
    expect(puede(basicoConTorneos, 'portal-exportable')).toBe(true);
    expect(puede(basicoConTorneos, 'portal-en-vivo')).toBe(false);
    expect(puede({ ...pro, modulos: ['torneos'] }, 'portal-en-vivo')).toBe(true);
  });

  it('Pro habilita cobro con QR en el posnet', () => {
    expect(puede(pro, 'qr-posnet')).toBe(true);
  });

  it('sin licencia no hay nada', () => {
    expect(puede(null, 'agenda')).toBe(false);
  });
});

describe('licencia atada a una PC', () => {
  const { privada, publica } = generarClaves();
  const base = { v: 1 as const, id: 'lic_eq', predio: 'Fulbo', plan: 'basico' as const, modulos: [], soporte: 'pago-unico' as const, emitida: '2026-12-16', soporteHasta: '2027-12-16' };

  it('código de equipo estable, corto y legible', () => {
    const a = codigoEquipo('6f1c2b3a-1111-2222-3333-444455556666');
    expect(a).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(codigoEquipo('6F1C2B3A-1111-2222-3333-444455556666 ')).toBe(a);
    expect(codigoEquipo('otra-pc')).not.toBe(a);
    expect(normalizarEquipo(a.toLowerCase().replaceAll('-', ' '))).toBe(a);
    expect(normalizarEquipo('ABC')).toBeNull();
  });

  it('solo funciona en la PC para la que se emitió', () => {
    const pc = codigoEquipo('pc-del-predio');
    const codigo = firmarLicencia({ ...base, equipo: pc }, privada);
    expect(verificarLicencia(codigo, publica, '2026-12-16', pc).ok).toBe(true);
    expect(verificarLicencia(codigo, publica, '2026-12-16', codigoEquipo('otra'))).toEqual({ ok: false, motivo: 'otro-equipo' });
    // Sin equipo (demo online) se acepta igual.
    expect(verificarLicencia(codigo, publica, '2026-12-16').ok).toBe(true);
  });

  it('en el programa instalado, una licencia sin equipo no sirve', () => {
    const codigo = firmarLicencia(base, privada);
    expect(verificarLicencia(codigo, publica, '2026-12-16', codigoEquipo('pc'))).toEqual({ ok: false, motivo: 'sin-equipo' });
  });

  it('no se puede cambiar el equipo a mano sin romper la firma', () => {
    const codigo = firmarLicencia({ ...base, equipo: codigoEquipo('a') }, privada);
    const [payload, firma] = codigo.split('.');
    const datos = JSON.parse(atob(payload!.replaceAll('-', '+').replaceAll('_', '/')));
    datos.equipo = codigoEquipo('b');
    const trucho = `${btoa(JSON.stringify(datos)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}.${firma}`;
    expect(verificarLicencia(trucho, publica, '2026-12-16', codigoEquipo('b'))).toEqual({ ok: false, motivo: 'firma' });
  });
});
