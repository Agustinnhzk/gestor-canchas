/** Tabla de posiciones, goleadores y suspensiones. */

export type Desempate = 'diferencia-gol' | 'goles-favor' | 'entre-si' | 'fair-play';
export const DESEMPATES_POR_DEFECTO: Desempate[] = ['diferencia-gol', 'goles-favor', 'entre-si', 'fair-play'];

export interface ReglasPuntos {
  victoria: number;
  empate: number;
  derrota: number;
  desempates: Desempate[];
}

export interface ResultadoPartido {
  local: string;
  visitante: string;
  golesLocal: number;
  golesVisitante: number;
}

export interface FilaTabla {
  equipo: string;
  pj: number;
  pg: number;
  pe: number;
  pp: number;
  gf: number;
  gc: number;
  dg: number;
  pts: number;
  /** Últimos 5 resultados, el más reciente al final. */
  forma: ('G' | 'E' | 'P')[];
}

/**
 * @param resultados partidos jugados en orden cronológico
 * @param fairPlay puntos de disciplina por equipo (amarilla 1, roja 3): menos es mejor
 * @param nombres para el último criterio (orden alfabético), así el resultado es estable
 */
export function calcularTabla(
  equipos: string[],
  resultados: ResultadoPartido[],
  reglas: ReglasPuntos,
  fairPlay: Map<string, number> = new Map(),
  nombres: Map<string, string> = new Map(),
): FilaTabla[] {
  const filas = new Map<string, FilaTabla>(
    equipos.map((e) => [e, { equipo: e, pj: 0, pg: 0, pe: 0, pp: 0, gf: 0, gc: 0, dg: 0, pts: 0, forma: [] }]),
  );
  const registrar = (eq: string, gf: number, gc: number) => {
    const f = filas.get(eq);
    if (!f) return;
    f.pj++;
    f.gf += gf;
    f.gc += gc;
    if (gf > gc) {
      f.pg++;
      f.pts += reglas.victoria;
      f.forma.push('G');
    } else if (gf === gc) {
      f.pe++;
      f.pts += reglas.empate;
      f.forma.push('E');
    } else {
      f.pp++;
      f.pts += reglas.derrota;
      f.forma.push('P');
    }
    f.dg = f.gf - f.gc;
    if (f.forma.length > 5) f.forma.shift();
  };
  for (const r of resultados) {
    registrar(r.local, r.golesLocal, r.golesVisitante);
    registrar(r.visitante, r.golesVisitante, r.golesLocal);
  }

  const entreSi = (a: string, b: string) => {
    let pa = 0;
    let pb = 0;
    for (const r of resultados) {
      const esAB = r.local === a && r.visitante === b;
      const esBA = r.local === b && r.visitante === a;
      if (!esAB && !esBA) continue;
      const ga = esAB ? r.golesLocal : r.golesVisitante;
      const gb = esAB ? r.golesVisitante : r.golesLocal;
      if (ga > gb) pa += reglas.victoria;
      else if (ga < gb) pb += reglas.victoria;
      else {
        pa += reglas.empate;
        pb += reglas.empate;
      }
    }
    return pb - pa;
  };

  return [...filas.values()].sort((x, y) => {
    if (y.pts !== x.pts) return y.pts - x.pts;
    for (const d of reglas.desempates) {
      const v =
        d === 'diferencia-gol'
          ? y.dg - x.dg
          : d === 'goles-favor'
            ? y.gf - x.gf
            : d === 'entre-si'
              ? entreSi(x.equipo, y.equipo)
              : (fairPlay.get(x.equipo) ?? 0) - (fairPlay.get(y.equipo) ?? 0);
      if (v !== 0) return v;
    }
    return (nombres.get(x.equipo) ?? x.equipo).localeCompare(nombres.get(y.equipo) ?? y.equipo, 'es');
  });
}

export type TipoEvento = 'gol' | 'amarilla' | 'roja';

export interface Evento {
  partidoId: string;
  jugadorId: string;
  equipoId: string;
  tipo: TipoEvento;
}

export function goleadores(eventos: Evento[]): { jugadorId: string; equipoId: string; goles: number }[] {
  const m = new Map<string, { jugadorId: string; equipoId: string; goles: number }>();
  for (const e of eventos) {
    if (e.tipo !== 'gol') continue;
    const g = m.get(e.jugadorId) ?? { jugadorId: e.jugadorId, equipoId: e.equipoId, goles: 0 };
    g.goles++;
    m.set(e.jugadorId, g);
  }
  return [...m.values()].sort((a, b) => b.goles - a.goles);
}

export function puntosFairPlay(eventos: Evento[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of eventos) {
    if (e.tipo === 'gol') continue;
    m.set(e.equipoId, (m.get(e.equipoId) ?? 0) + (e.tipo === 'roja' ? 3 : 1));
  }
  return m;
}

export interface ReglasSanciones {
  /** Amarillas acumuladas que generan suspensión (0 = no se acumulan). */
  amarillasParaSuspension: number;
  /** Partidos de suspensión por acumulación de amarillas. */
  partidosPorAcumulacion: number;
  /** Partidos de suspensión por roja directa. */
  partidosPorRoja: number;
}

export interface EstadoJugador {
  jugadorId: string;
  amarillasAcumuladas: number;
  /** Partidos que todavía tiene que cumplir. 0 = habilitado. */
  partidosSuspendido: number;
}

/**
 * Recorre los partidos jugados de cada equipo en orden: primero se descuenta una
 * fecha de suspensión pendiente (la cumple en ese partido) y después se aplican
 * las tarjetas que recibió en ese partido.
 *
 * @param partidosJugados en orden cronológico, con los dos equipos que jugaron
 * @param jugadores jugador → equipo
 */
export function estadoJugadores(
  partidosJugados: { id: string; local: string; visitante: string }[],
  eventos: Evento[],
  jugadores: Map<string, string>,
  reglas: ReglasSanciones,
): Map<string, EstadoJugador> {
  const estado = new Map<string, EstadoJugador>(
    [...jugadores.keys()].map((id) => [id, { jugadorId: id, amarillasAcumuladas: 0, partidosSuspendido: 0 }]),
  );
  const porPartido = new Map<string, Evento[]>();
  for (const e of eventos) porPartido.set(e.partidoId, [...(porPartido.get(e.partidoId) ?? []), e]);

  for (const p of partidosJugados) {
    for (const [jugadorId, equipo] of jugadores) {
      if (equipo !== p.local && equipo !== p.visitante) continue;
      const s = estado.get(jugadorId)!;
      if (s.partidosSuspendido > 0) s.partidosSuspendido--;
    }
    for (const e of porPartido.get(p.id) ?? []) {
      const s = estado.get(e.jugadorId);
      if (!s) continue;
      if (e.tipo === 'roja') s.partidosSuspendido += reglas.partidosPorRoja;
      if (e.tipo === 'amarilla' && reglas.amarillasParaSuspension > 0) {
        s.amarillasAcumuladas++;
        if (s.amarillasAcumuladas >= reglas.amarillasParaSuspension) {
          s.amarillasAcumuladas = 0;
          s.partidosSuspendido += reglas.partidosPorAcumulacion;
        }
      }
    }
  }
  return estado;
}
