/**
 * Disponibilidad de canchas y detección de solapamientos.
 *
 * Contempla canchas compuestas: si la F7 "C3" está formada por las F5 "C1" y
 * "C2", reservar C3 bloquea C1 y C2, y reservar C1 bloquea C3 (pero no C2).
 */

import { type Fecha, type Hora, minutoAbsoluto, minutosAHora } from '../util/tiempo.js';

export interface CanchaDisponibilidad {
  id: string;
  nombre: string;
  /** IDs de las canchas físicas que forman esta cancha (vacío = cancha simple). */
  componentes?: string[];
}

export type EstadoTurno = 'reservado' | 'en-juego' | 'finalizado' | 'cancelado' | 'ausente';
export type TipoOcupacion = 'turno' | 'torneo' | 'escuelita' | 'bloqueo';

export interface Ocupacion {
  id: string;
  canchaId: string;
  fecha: Fecha;
  inicio: Hora;
  duracionMin: number;
  tipo: TipoOcupacion;
  estado: EstadoTurno;
}

/** Estados que liberan la cancha. */
const NO_OCUPAN: ReadonlySet<EstadoTurno> = new Set(['cancelado']);

export interface Conflicto {
  ocupacion: Ocupacion;
  motivo: 'misma-cancha' | 'cancha-compuesta';
}

/**
 * Conjunto de canchas que entran en conflicto con `canchaId`:
 * ella misma, sus componentes, y cualquier otra cancha que comparta componentes.
 */
export function canchasEnConflicto(
  canchaId: string,
  canchas: readonly CanchaDisponibilidad[],
): Set<string> {
  const porId = new Map(canchas.map((c) => [c.id, c]));
  const fisicas = (id: string): string[] => {
    const c = porId.get(id);
    return c?.componentes?.length ? c.componentes : [id];
  };
  const propias = new Set(fisicas(canchaId));
  const resultado = new Set<string>([canchaId]);
  for (const c of canchas) {
    if (fisicas(c.id).some((f) => propias.has(f))) resultado.add(c.id);
  }
  return resultado;
}

function intervalo(o: { fecha: Fecha; inicio: Hora; duracionMin: number }): [number, number] {
  const ini = minutoAbsoluto(o.fecha, o.inicio);
  return [ini, ini + o.duracionMin];
}

export function buscarConflictos(
  nueva: Omit<Ocupacion, 'id' | 'estado' | 'tipo'> & { id?: string },
  existentes: readonly Ocupacion[],
  canchas: readonly CanchaDisponibilidad[],
): Conflicto[] {
  if (!Number.isInteger(nueva.duracionMin) || nueva.duracionMin <= 0) {
    throw new RangeError('La duración debe ser un número entero de minutos mayor a 0');
  }
  const afectadas = canchasEnConflicto(nueva.canchaId, canchas);
  const [a0, a1] = intervalo(nueva);
  const conflictos: Conflicto[] = [];
  for (const o of existentes) {
    if (o.id === nueva.id || NO_OCUPAN.has(o.estado) || !afectadas.has(o.canchaId)) continue;
    const [b0, b1] = intervalo(o);
    if (a0 < b1 && b0 < a1) {
      conflictos.push({
        ocupacion: o,
        motivo: o.canchaId === nueva.canchaId ? 'misma-cancha' : 'cancha-compuesta',
      });
    }
  }
  return conflictos;
}

export interface Hueco {
  inicio: Hora;
  fin: Hora;
}

/**
 * Franjas libres de una cancha en un día, dentro del horario de apertura.
 * Útil para la lista de espera y para sugerir horarios alternativos.
 */
export function huecosLibres(
  canchaId: string,
  fecha: Fecha,
  apertura: { desde: Hora; hasta: Hora },
  existentes: readonly Ocupacion[],
  canchas: readonly CanchaDisponibilidad[],
  duracionMinima = 60,
): Hueco[] {
  const afectadas = canchasEnConflicto(canchaId, canchas);
  let desde = minutoAbsoluto(fecha, apertura.desde);
  let hasta = minutoAbsoluto(fecha, apertura.hasta);
  if (hasta <= desde) hasta += 1440; // cierra después de medianoche

  const ocupados = existentes
    .filter((o) => !NO_OCUPAN.has(o.estado) && afectadas.has(o.canchaId))
    .map(intervalo)
    .filter(([b0, b1]) => b0 < hasta && b1 > desde)
    .sort((x, y) => x[0] - y[0]);

  const huecos: Hueco[] = [];
  for (const [b0, b1] of ocupados) {
    if (b0 - desde >= duracionMinima) {
      huecos.push({ inicio: minutosAHora(desde), fin: minutosAHora(b0) });
    }
    desde = Math.max(desde, b1);
  }
  if (hasta - desde >= duracionMinima) {
    huecos.push({ inicio: minutosAHora(desde), fin: minutosAHora(hasta) });
  }
  return huecos;
}

/**
 * De las canchas candidatas, cuáles están libres para ese horario.
 * Lo usa la lista de espera para avisar cuando se libera un lugar.
 */
export function canchasLibres(
  pedido: { fecha: Fecha; inicio: Hora; duracionMin: number },
  candidatas: readonly string[],
  existentes: readonly Ocupacion[],
  canchas: readonly CanchaDisponibilidad[],
): string[] {
  return candidatas.filter((canchaId) => buscarConflictos({ ...pedido, canchaId }, existentes, canchas).length === 0);
}
