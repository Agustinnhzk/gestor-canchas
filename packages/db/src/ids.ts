import { randomBytes } from 'node:crypto';

let ultimoMs = 0;
let secuencia = 0;

/**
 * UUIDv7 (RFC 9562): 48 bits de timestamp en ms + aleatorio.
 * Ordenable por fecha de creación y seguro para generar en varios dispositivos offline.
 * Dentro del mismo milisegundo usa un contador para mantener el orden.
 */
export function uuidv7(ahoraMs: number = Date.now()): string {
  if (ahoraMs === ultimoMs) {
    secuencia = (secuencia + 1) & 0xfff;
  } else {
    ultimoMs = ahoraMs;
    secuencia = randomBytes(2).readUInt16BE() & 0x7ff;
  }
  const b = randomBytes(16);
  b.writeUIntBE(ahoraMs, 0, 6);
  b[6] = 0x70 | (secuencia >> 8); // versión 7 + 4 bits altos de la secuencia
  b[7] = secuencia & 0xff;
  b[8] = (b[8]! & 0x3f) | 0x80; // variante RFC
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
