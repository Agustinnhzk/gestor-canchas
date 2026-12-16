/** Resolución de cruces de playoff y asignación de horarios de una jornada. */

import { buscarConflictos, type CanchaDisponibilidad, type Ocupacion } from '../turnos/disponibilidad.js';
import { type Fecha, type Hora, horaAMinutos, minutosAHora } from '../util/tiempo.js';
import type { Origen } from './fixture.js';

export interface PartidoEstado {
  fase: 'liga' | 'grupos' | 'playoff';
  ronda: number;
  llave: number;
  local: string | null;
  visitante: string | null;
  origenLocal: Origen | null;
  origenVisitante: Origen | null;
  jugado: boolean;
  golesLocal: number | null;
  golesVisitante: number | null;
  penalesLocal: number | null;
  penalesVisitante: number | null;
}

/** Ganador de un partido jugado (con penales si terminó empatado). null si no se puede saber. */
export function ganador(p: PartidoEstado): string | null {
  if (!p.jugado || !p.local || !p.visitante || p.golesLocal === null || p.golesVisitante === null) return null;
  if (p.golesLocal !== p.golesVisitante) return p.golesLocal > p.golesVisitante ? p.local : p.visitante;
  if (p.penalesLocal === null || p.penalesVisitante === null || p.penalesLocal === p.penalesVisitante) return null;
  return p.penalesLocal > p.penalesVisitante ? p.local : p.visitante;
}

/**
 * Completa los equipos de los cruces que ya se pueden saber.
 * @param posicionesGrupo grupo → ids ordenados por posición, solo de grupos terminados
 * @returns índices de los partidos que cambiaron
 */
export function resolverCruces<T extends PartidoEstado>(partidos: T[], posicionesGrupo: Map<string, string[]>): number[] {
  const cambiados: number[] = [];
  const buscar = (o: Origen): string | null => {
    if (o.tipo === 'grupo') return posicionesGrupo.get(o.grupo)?.[o.posicion - 1] ?? null;
    const p = partidos.find((x) => x.fase === 'playoff' && x.ronda === o.ronda && x.llave === o.llave);
    return p ? ganador(p) : null;
  };
  partidos.forEach((p, i) => {
    if (p.jugado) return;
    let cambio = false;
    if (p.origenLocal) {
      const e = buscar(p.origenLocal);
      if (e !== p.local) {
        p.local = e;
        cambio = true;
      }
    }
    if (p.origenVisitante) {
      const e = buscar(p.origenVisitante);
      if (e !== p.visitante) {
        p.visitante = e;
        cambio = true;
      }
    }
    if (cambio) cambiados.push(i);
  });
  return cambiados;
}

export interface Asignacion {
  partidoId: string;
  canchaId: string;
  inicio: Hora;
}

/**
 * Reparte los partidos de una jornada en las canchas y franja elegidas,
 * respetando lo que ya está ocupado en la agenda (turnos, escuelitas…).
 * Llena por horario: primero todas las canchas a la primera hora, después la siguiente.
 */
export function asignarHorarios(
  partidos: string[],
  opciones: { fecha: Fecha; canchas: string[]; desde: Hora; hasta: Hora; duracionMin: number },
  ocupadas: Ocupacion[],
  canchas: CanchaDisponibilidad[],
): { asignaciones: Asignacion[]; sinLugar: string[] } {
  const desde = horaAMinutos(opciones.desde);
  let hasta = horaAMinutos(opciones.hasta);
  if (hasta <= desde) hasta += 1440;
  const ocup = [...ocupadas];
  const asignaciones: Asignacion[] = [];
  const pendientes = [...partidos];
  for (let m = desde; m + opciones.duracionMin <= hasta && pendientes.length; m += opciones.duracionMin) {
    for (const canchaId of opciones.canchas) {
      if (!pendientes.length) break;
      const inicio = minutosAHora(m);
      const candidato = { canchaId, fecha: opciones.fecha, inicio, duracionMin: opciones.duracionMin };
      if (buscarConflictos(candidato, ocup, canchas).length) continue;
      const partidoId = pendientes.shift()!;
      asignaciones.push({ partidoId, canchaId, inicio });
      ocup.push({ ...candidato, id: `t-${partidoId}`, tipo: 'torneo', estado: 'reservado' });
    }
  }
  return { asignaciones, sinLugar: pendientes };
}
