/**
 * Sesiones con PIN. Cada empleado entra con su usuario y PIN de 4–6 dígitos:
 * así cada turno, cobro y anulación queda a nombre de quien lo hizo.
 */

import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createMiddleware } from 'hono/factory';
import type { Entorno, UsuarioSesion } from './contexto.js';
import { ErrorApi, prohibido } from './errores.js';

export function hashearPin(pin: string): string {
  const sal = randomBytes(16);
  const hash = scryptSync(pin, sal, 32);
  return `${sal.toString('hex')}:${hash.toString('hex')}`;
}

export function verificarPin(pin: string, guardado: string): boolean {
  const [salHex, hashHex] = guardado.split(':');
  if (!salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, 'hex');
  const calculado = scryptSync(pin, Buffer.from(salHex, 'hex'), esperado.length);
  return timingSafeEqual(esperado, calculado);
}

const DURACION_MS = 12 * 60 * 60 * 1000; // un turno de trabajo largo

interface Sesion {
  usuario: UsuarioSesion;
  expira: number;
}

/** Sesiones en memoria: la API corre en un solo proceso (local) o detrás de un único servidor (demo). */
export class Sesiones {
  private readonly mapa = new Map<string, Sesion>();
  private readonly intentos = new Map<string, { fallos: number; bloqueadoHasta: number }>();

  crear(usuario: UsuarioSesion, ahora = Date.now()): string {
    const token = randomBytes(32).toString('hex');
    this.mapa.set(token, { usuario, expira: ahora + DURACION_MS });
    return token;
  }

  obtener(token: string, ahora = Date.now()): UsuarioSesion | null {
    const s = this.mapa.get(token);
    if (!s) return null;
    if (s.expira < ahora) {
      this.mapa.delete(token);
      return null;
    }
    return s.usuario;
  }

  cerrar(token: string): void {
    this.mapa.delete(token);
  }

  cerrarDeUsuario(usuarioId: string): void {
    for (const [t, s] of this.mapa) if (s.usuario.id === usuarioId) this.mapa.delete(t);
  }

  /** 5 PIN incorrectos seguidos bloquean ese usuario 5 minutos. */
  verificarBloqueo(usuarioId: string, ahora = Date.now()): void {
    const i = this.intentos.get(usuarioId);
    if (i && i.bloqueadoHasta > ahora) {
      const min = Math.ceil((i.bloqueadoHasta - ahora) / 60000);
      throw new ErrorApi(429, 'bloqueado', `Demasiados intentos. Probá de nuevo en ${min} min`);
    }
  }

  registrarFallo(usuarioId: string, ahora = Date.now()): void {
    const i = this.intentos.get(usuarioId) ?? { fallos: 0, bloqueadoHasta: 0 };
    i.fallos += 1;
    if (i.fallos >= 5) {
      i.bloqueadoHasta = ahora + 5 * 60 * 1000;
      i.fallos = 0;
    }
    this.intentos.set(usuarioId, i);
  }

  registrarExito(usuarioId: string): void {
    this.intentos.delete(usuarioId);
  }
}

export function requiereSesion(sesiones: Sesiones) {
  return createMiddleware<Entorno>(async (c, next) => {
    const auth = c.req.header('authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const usuario = token ? sesiones.obtener(token) : null;
    if (!usuario) throw new ErrorApi(401, 'sin-sesion', 'Iniciá sesión para continuar');
    c.set('usuario', usuario);
    await next();
  });
}

export const soloAdmin = createMiddleware<Entorno>(async (c, next) => {
  if (c.get('usuario').rol !== 'admin') throw prohibido('Solo el administrador puede hacer esto');
  await next();
});
