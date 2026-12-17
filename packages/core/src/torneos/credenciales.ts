/**
 * Credenciales QR de jugadores: `<jugadorId>.<firma>` con HMAC-SHA256 y la
 * clave secreta del predio. Se valida sin internet y no contiene datos personales:
 * el DNI nunca va en el QR.
 */

import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';

const enc = new TextEncoder();
const LARGO_FIRMA = 16; // bytes: suficiente para que no se pueda adivinar

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function firma(jugadorId: string, secretoHex: string): string {
  const clave = Uint8Array.from(secretoHex.match(/../g) ?? [], (h) => parseInt(h, 16));
  if (clave.length < 16) throw new Error('El secreto de credenciales es demasiado corto');
  return b64url(hmac(sha256, clave, enc.encode(`credencial:${jugadorId}`)).slice(0, LARGO_FIRMA));
}

export function credencialJugador(jugadorId: string, secretoHex: string): string {
  if (jugadorId.includes('.')) throw new Error('Id de jugador inválido');
  return `${jugadorId}.${firma(jugadorId, secretoHex)}`;
}

/** Devuelve el id del jugador si la credencial es auténtica, o null. */
export function verificarCredencial(codigo: string, secretoHex: string): string | null {
  const partes = codigo.trim().split('.');
  if (partes.length !== 2 || !partes[0] || !partes[1]) return null;
  const esperada = firma(partes[0], secretoHex);
  // Comparación en tiempo constante.
  if (esperada.length !== partes[1].length) return null;
  let dif = 0;
  for (let i = 0; i < esperada.length; i++) dif |= esperada.charCodeAt(i) ^ partes[1].charCodeAt(i);
  return dif === 0 ? partes[0] : null;
}

/** Letras y números sin los que se confunden al leer (0/O, 1/I/L). */
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Código corto que va impreso debajo del QR (ej. "K7QM-2XPA"): si la cámara no lo lee,
 * se tipea a mano. También está firmado con el secreto del predio, así que no se puede inventar.
 */
export function codigoCortoJugador(jugadorId: string, secretoHex: string): string {
  const clave = Uint8Array.from(secretoHex.match(/../g) ?? [], (h) => parseInt(h, 16));
  const bytes = hmac(sha256, clave, enc.encode(`corto:${jugadorId}`));
  let s = '';
  for (let i = 0; i < 8; i++) s += ALFABETO[bytes[i]! % ALFABETO.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/** "k7qm 2xpa", "K7QM2XPA" → "K7QM-2XPA"; null si no tiene forma de código corto. */
export function normalizarCodigoCorto(texto: string): string | null {
  const limpio = texto.toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (limpio.length !== 8 || [...limpio].some((c) => !ALFABETO.includes(c))) return null;
  return `${limpio.slice(0, 4)}-${limpio.slice(4)}`;
}
