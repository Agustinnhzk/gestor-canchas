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
