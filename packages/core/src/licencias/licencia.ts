/**
 * Licencias firmadas con Ed25519.
 *
 * Un solo programa para todos los predios: la licencia define el plan y los
 * módulos. La app solo trae la CLAVE PÚBLICA, así que puede verificar sin
 * internet pero no puede emitir licencias. La clave privada vive únicamente en
 * el servicio de licencias (ver docs/adr/0002-licencias.md).
 *
 * Formato del archivo/código: base64url(payload JSON) + '.' + base64url(firma)
 */

import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';

export type Plan = 'basico' | 'pro';
export type Modulo = 'torneos' | 'caja';
export type Soporte = 'pago-unico' | 'mensual';

export interface Licencia {
  /** Versión del formato, para poder evolucionarlo. */
  v: 1;
  id: string;
  predio: string;
  plan: Plan;
  modulos: Modulo[];
  soporte: Soporte;
  emitida: string; // YYYY-MM-DD
  /** Hasta cuándo recibe actualizaciones y soporte. La app sigue funcionando después. */
  soporteHasta: string; // YYYY-MM-DD
  /**
   * Código de la PC donde se puede usar (ver `codigoEquipo`). Si la licencia lo trae,
   * solo funciona en ese equipo: copiarla a otra PC no sirve.
   */
  equipo?: string;
}

/** Formato del código de equipo: XXXX-XXXX-XXXX (hex en mayúsculas). */
export const RE_EQUIPO = /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/;

/**
 * Código corto y legible que identifica una PC, a partir de un identificador del sistema
 * (en Windows, el MachineGuid). Se muestra en la pantalla de activación para que el
 * cliente te lo dicte; el identificador original nunca sale de la PC.
 */
export function codigoEquipo(identificador: string): string {
  const hex = bytesAHex(sha256(new TextEncoder().encode(`gestor-canchas:${identificador.trim().toLowerCase()}`))).slice(0, 12).toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

/** Normaliza lo que dicta el cliente: "ab12cd34ef56", "AB12 CD34 EF56" → "AB12-CD34-EF56". */
export function normalizarEquipo(texto: string): string | null {
  const limpio = texto.toUpperCase().replace(/[^0-9A-F]/g, '');
  if (limpio.length !== 12) return null;
  return `${limpio.slice(0, 4)}-${limpio.slice(4, 8)}-${limpio.slice(8, 12)}`;
}

export type Feature =
  | 'agenda'
  | 'clientes'
  | 'plano'
  | 'whatsapp-link'
  | 'lista-espera'
  | 'excel'
  | 'backup'
  | 'caja-simple'
  | 'torneos'
  | 'portal-exportable'
  | 'cantina'
  | 'nube-sync'
  | 'panel-remoto'
  | 'reservas-web'
  | 'qr-posnet'
  | 'pago-dividido'
  | 'email-ics'
  | 'promos-email'
  | 'portal-en-vivo';

const BASICO: ReadonlySet<Feature> = new Set<Feature>([
  'agenda', 'clientes', 'plano', 'whatsapp-link', 'lista-espera', 'excel', 'backup', 'caja-simple',
]);
const SOLO_PRO: ReadonlySet<Feature> = new Set<Feature>([
  'nube-sync', 'panel-remoto', 'reservas-web', 'qr-posnet', 'pago-dividido', 'email-ics', 'promos-email',
]);

/** ¿La licencia habilita esta función? Sin licencia válida, nada está habilitado. */
export function puede(lic: Licencia | null, f: Feature): boolean {
  if (!lic) return false;
  if (BASICO.has(f)) return true;
  if (SOLO_PRO.has(f)) return lic.plan === 'pro';
  switch (f) {
    case 'torneos':
    case 'portal-exportable':
      return lic.modulos.includes('torneos');
    case 'portal-en-vivo':
      return lic.modulos.includes('torneos') && lic.plan === 'pro';
    case 'cantina':
      return lic.modulos.includes('caja');
    default:
      return false;
  }
}

// ---------- serialización ----------

const enc = new TextEncoder();
const dec = new TextDecoder();

function aBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function deBase64Url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('base64url inválido');
  const b64 = s.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** JSON con claves ordenadas: la misma licencia siempre produce los mismos bytes. */
function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(',')}]`;
  if (valor && typeof valor === 'object') {
    const obj = valor as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${jsonCanonico(obj[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(valor);
}

export function hexABytes(hex: string): Uint8Array {
  if (!/^([0-9a-f]{2})+$/i.test(hex)) throw new Error('Hex inválido');
  return Uint8Array.from(hex.match(/../g)!, (h) => parseInt(h, 16));
}

export function bytesAHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

// ---------- emisión (solo servicio de licencias) ----------

export function generarClaves(): { privada: string; publica: string } {
  const { secretKey, publicKey } = ed25519.keygen();
  return { privada: bytesAHex(secretKey), publica: bytesAHex(publicKey) };
}

export function firmarLicencia(lic: Licencia, clavePrivadaHex: string): string {
  const payload = enc.encode(jsonCanonico(lic));
  const firma = ed25519.sign(payload, hexABytes(clavePrivadaHex));
  return `${aBase64Url(payload)}.${aBase64Url(firma)}`;
}

// ---------- verificación (app del predio) ----------

export type ResultadoLicencia =
  | { ok: true; licencia: Licencia; soporteVigente: boolean }
  | { ok: false; motivo: 'formato' | 'firma' | 'contenido' | 'sin-equipo' | 'otro-equipo' };

const PLANES: readonly Plan[] = ['basico', 'pro'];
const MODULOS: readonly Modulo[] = ['torneos', 'caja'];
const SOPORTES: readonly Soporte[] = ['pago-unico', 'mensual'];
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function esLicencia(x: unknown): x is Licencia {
  if (!x || typeof x !== 'object') return false;
  const l = x as Record<string, unknown>;
  return (
    l.v === 1 &&
    typeof l.id === 'string' &&
    typeof l.predio === 'string' &&
    PLANES.includes(l.plan as Plan) &&
    Array.isArray(l.modulos) &&
    l.modulos.every((m) => MODULOS.includes(m as Modulo)) &&
    SOPORTES.includes(l.soporte as Soporte) &&
    typeof l.emitida === 'string' && RE_FECHA.test(l.emitida) &&
    typeof l.soporteHasta === 'string' && RE_FECHA.test(l.soporteHasta) &&
    (l.equipo === undefined || (typeof l.equipo === 'string' && RE_EQUIPO.test(l.equipo)))
  );
}

/**
 * Verifica firma y contenido. `hoy` se inyecta (sin reloj interno) para que
 * sea testeable y para que la app use la fecha de su propio reloj validado.
 *
 * `equipo`: el código de la PC donde corre el programa instalado. Si se pasa,
 * la licencia TIENE que haber sido emitida para ese equipo. El servidor de la
 * demo online no lo pasa.
 */
export function verificarLicencia(
  codigo: string,
  clavePublicaHex: string,
  hoy: string,
  equipo?: string,
): ResultadoLicencia {
  const partes = codigo.trim().split('.');
  if (partes.length !== 2) return { ok: false, motivo: 'formato' };
  let payload: Uint8Array;
  let firma: Uint8Array;
  try {
    payload = deBase64Url(partes[0]!);
    firma = deBase64Url(partes[1]!);
  } catch {
    return { ok: false, motivo: 'formato' };
  }
  let valida = false;
  try {
    valida = ed25519.verify(firma, payload, hexABytes(clavePublicaHex));
  } catch {
    valida = false;
  }
  if (!valida) return { ok: false, motivo: 'firma' };

  let datos: unknown;
  try {
    datos = JSON.parse(dec.decode(payload));
  } catch {
    return { ok: false, motivo: 'contenido' };
  }
  if (!esLicencia(datos)) return { ok: false, motivo: 'contenido' };
  if (equipo !== undefined) {
    if (!datos.equipo) return { ok: false, motivo: 'sin-equipo' };
    if (datos.equipo !== equipo) return { ok: false, motivo: 'otro-equipo' };
  }
  return { ok: true, licencia: datos, soporteVigente: hoy <= datos.soporteHasta };
}
