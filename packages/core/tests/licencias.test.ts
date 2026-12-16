import { describe, expect, it } from 'vitest';
import {
  type Licencia,
  firmarLicencia,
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
