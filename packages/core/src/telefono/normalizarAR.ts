/**
 * Normalización de teléfonos argentinos.
 *
 * En mostrador se cargan de mil formas: "0341 15 555-1234", "341-5551234",
 * "+54 9 341 555 1234", "15 555 1234"... WhatsApp (wa.me) necesita un único
 * formato: 54 + 9 + código de área (sin 0) + número (sin 15) = 13 dígitos.
 *
 * Regla argentina: código de área + número local suman siempre 10 dígitos.
 * El código de área tiene 2, 3 o 4 dígitos.
 */

export interface OpcionesTelefono {
  /**
   * Característica (código de área sin 0) del predio, ej. '341' para Rosario.
   * Se usa cuando el número se carga sin código de área.
   */
  caracteristica?: string;
}

export type ResultadoTelefono =
  | {
      ok: true;
      /** 10 dígitos: área + número local, ej. '3415551234'. */
      nacional: string;
      /** Formato para wa.me: '5493415551234'. */
      whatsapp: string;
      /** E.164 para móviles: '+5493415551234'. */
      e164: string;
    }
  | { ok: false; motivo: MotivoTelefonoInvalido; entrada: string };

export type MotivoTelefonoInvalido =
  | 'vacio'
  | 'falta-caracteristica'
  | 'largo-invalido'
  | 'ambiguo';

const LARGO_NACIONAL = 10;

export function normalizarTelefonoAR(
  entrada: string,
  opciones: OpcionesTelefono = {},
): ResultadoTelefono {
  const car = opciones.caracteristica?.replace(/\D/g, '').replace(/^0/, '');
  let d = entrada.replace(/\D/g, '');
  if (d.length === 0) return { ok: false, motivo: 'vacio', entrada };

  // Prefijo internacional.
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54') && d.length >= 12) {
    d = d.slice(2);
    // El 9 de móvil va después del 54 y antes del área.
    if (d.startsWith('9') && d.length >= 11) d = d.slice(1);
  } else if (d.startsWith('0')) {
    d = d.slice(1); // 0 de discado nacional
  }

  // Área + 15 + número (12 dígitos): hay que encontrar y quitar el 15.
  if (d.length === LARGO_NACIONAL + 2) {
    if (car && d.startsWith(car) && d.slice(car.length, car.length + 2) === '15') {
      d = car + d.slice(car.length + 2);
    } else {
      const candidatos = [2, 3, 4].filter((n) => d.slice(n, n + 2) === '15');
      if (candidatos.length !== 1) return { ok: false, motivo: 'ambiguo', entrada };
      const n = candidatos[0]!;
      d = d.slice(0, n) + d.slice(n + 2);
    }
  }

  // Número local sin código de área (con o sin 15 adelante).
  if (d.length < LARGO_NACIONAL) {
    if (!car) return { ok: false, motivo: 'falta-caracteristica', entrada };
    if (d.startsWith('15') && d.length - 2 + car.length === LARGO_NACIONAL) d = d.slice(2);
    if (d.length + car.length === LARGO_NACIONAL) d = car + d;
  }

  if (d.length !== LARGO_NACIONAL) return { ok: false, motivo: 'largo-invalido', entrada };

  return { ok: true, nacional: d, whatsapp: `549${d}`, e164: `+549${d}` };
}

/** Formato legible para mostrar en pantalla: '341 555-1234'. */
export function formatearTelefonoAR(nacional: string, largoArea = 3): string {
  const area = nacional.slice(0, largoArea);
  const local = nacional.slice(largoArea);
  const corte = local.length - 4;
  return `${area} ${local.slice(0, corte)}-${local.slice(corte)}`;
}
