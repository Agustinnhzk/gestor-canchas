/**
 * Generación de fixtures: liga (todos contra todos), copa (eliminación directa)
 * y fase de grupos + playoff.
 *
 * Los equipos se identifican por id (string). Los cruces que dependen de
 * resultados todavía no jugados llevan `origenLocal` / `origenVisitante`
 * y el equipo en null hasta que se resuelven (ver resolverCruces).
 */

export type FormatoTorneo = 'liga' | 'copa' | 'grupos';
export type Fase = 'liga' | 'grupos' | 'playoff';

export type Origen =
  | { tipo: 'partido'; ronda: number; llave: number } // ganador de ese partido
  | { tipo: 'grupo'; grupo: string; posicion: number }; // puesto en la tabla del grupo

export interface PartidoPlan {
  /** Fecha (liga/grupos) o ronda de la llave (copa/playoff). Empieza en 1. */
  ronda: number;
  fase: Fase;
  grupo: string | null;
  /** Posición dentro de la ronda (orden de la llave en copa/playoff). */
  llave: number;
  local: string | null;
  visitante: string | null;
  origenLocal: Origen | null;
  origenVisitante: Origen | null;
}

export interface Fixture {
  partidos: PartidoPlan[];
  /** Equipo que queda libre en cada fecha (cantidad impar de equipos). */
  libres: { ronda: number; grupo: string | null; equipo: string }[];
}

export class ErrorFixture extends Error {
  override name = 'ErrorFixture';
}

const LIBRE = '__libre__';

/** Método del círculo: cada equipo juega una vez contra cada otro. */
function rondasTodosContraTodos(equipos: string[]): [string, string][][] {
  const lista = equipos.length % 2 ? [...equipos, LIBRE] : [...equipos];
  const n = lista.length;
  const rondas: [string, string][][] = [];
  const rot = lista.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const actual = [lista[0]!, ...rot];
    const cruces: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = actual[i]!;
      const b = actual[n - 1 - i]!;
      // Alternar localía para que nadie sea siempre local.
      cruces.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rondas.push(cruces);
    rot.unshift(rot.pop()!);
  }
  return rondas;
}

function ligaEnGrupo(equipos: string[], idaVuelta: boolean, fase: Fase, grupo: string | null, rondaInicial = 1): Fixture {
  const ida = rondasTodosContraTodos(equipos);
  const rondas = idaVuelta ? [...ida, ...ida.map((r) => r.map(([a, b]) => [b, a] as [string, string]))] : ida;
  const partidos: PartidoPlan[] = [];
  const libres: Fixture['libres'] = [];
  rondas.forEach((cruces, i) => {
    const ronda = rondaInicial + i;
    let llave = 1;
    for (const [a, b] of cruces) {
      if (a === LIBRE || b === LIBRE) {
        libres.push({ ronda, grupo, equipo: a === LIBRE ? b : a });
        continue;
      }
      partidos.push({ ronda, fase, grupo, llave: llave++, local: a, visitante: b, origenLocal: null, origenVisitante: null });
    }
  });
  return { partidos, libres };
}

export function fixtureLiga(equipos: string[], idaVuelta = false): Fixture {
  if (equipos.length < 2) throw new ErrorFixture('Hacen falta al menos 2 equipos');
  if (new Set(equipos).size !== equipos.length) throw new ErrorFixture('Hay equipos repetidos');
  return ligaEnGrupo(equipos, idaVuelta, 'liga', null);
}

type Entrada = { tipo: 'equipo'; id: string } | { tipo: 'origen'; origen: Origen } | { tipo: 'partido'; ronda: number; llave: number };

/**
 * Arma una llave de eliminación directa. Si la cantidad no es potencia de 2,
 * los primeros de la lista pasan directo a la segunda ronda (byes), intercalados
 * con los ganadores de la primera para que no se crucen entre ellos.
 */
function llave(participantes: Entrada[], fase: Fase, rondaInicial: number): PartidoPlan[] {
  const n = participantes.length;
  if (n < 2) throw new ErrorFixture('Hacen falta al menos 2 equipos');
  let P = 1;
  while (P < n) P *= 2;
  const byes = P - n;
  const conBye = participantes.slice(0, byes);
  const juegan = participantes.slice(byes);
  const partidos: PartidoPlan[] = [];

  const resolver = (e: Entrada): Pick<PartidoPlan, 'local' | 'origenLocal'> =>
    e.tipo === 'equipo'
      ? { local: e.id, origenLocal: null }
      : e.tipo === 'origen'
        ? { local: null, origenLocal: e.origen }
        : { local: null, origenLocal: { tipo: 'partido', ronda: e.ronda, llave: e.llave } };

  const crear = (ronda: number, llaveN: number, a: Entrada, b: Entrada): PartidoPlan => {
    const la = resolver(a);
    const lb = resolver(b);
    return { ronda, fase, grupo: null, llave: llaveN, local: la.local, visitante: lb.local, origenLocal: la.origenLocal, origenVisitante: lb.origenLocal };
  };

  // Primera ronda: los que no tienen bye, primero contra último.
  let ronda = rondaInicial;
  const primera: Entrada[] = [];
  for (let i = 0; i < juegan.length / 2; i++) {
    const p = crear(ronda, i + 1, juegan[i]!, juegan[juegan.length - 1 - i]!);
    partidos.push(p);
    primera.push({ tipo: 'partido', ronda, llave: i + 1 });
  }

  // Entradas de la segunda ronda: byes intercalados con ganadores.
  let actuales: Entrada[] = [];
  if (byes === 0) {
    actuales = primera;
  } else {
    const a = [...conBye];
    const b = [...primera];
    while (a.length || b.length) {
      if (a.length) actuales.push(a.shift()!);
      if (b.length) actuales.push(b.shift()!);
    }
  }

  while (actuales.length > 1) {
    ronda++;
    const siguientes: Entrada[] = [];
    for (let i = 0; i < actuales.length / 2; i++) {
      partidos.push(crear(ronda, i + 1, actuales[2 * i]!, actuales[2 * i + 1]!));
      siguientes.push({ tipo: 'partido', ronda, llave: i + 1 });
    }
    actuales = siguientes;
  }
  return partidos;
}

export function fixtureCopa(equipos: string[]): Fixture {
  if (new Set(equipos).size !== equipos.length) throw new ErrorFixture('Hay equipos repetidos');
  return { partidos: llave(equipos.map((id) => ({ tipo: 'equipo', id })), 'playoff', 1), libres: [] };
}

export const LETRAS_GRUPO = 'ABCDEFGH';

export function fixtureGrupos(
  equipos: string[],
  cantidadGrupos: number,
  opciones: { clasificanPorGrupo?: number; idaVuelta?: boolean } = {},
): Fixture {
  const clasifican = opciones.clasificanPorGrupo ?? 2;
  if (cantidadGrupos < 2 || cantidadGrupos > LETRAS_GRUPO.length) throw new ErrorFixture('Entre 2 y 8 grupos');
  if (equipos.length < cantidadGrupos * 2) throw new ErrorFixture('Cada grupo necesita al menos 2 equipos');
  if (new Set(equipos).size !== equipos.length) throw new ErrorFixture('Hay equipos repetidos');

  const grupos: string[][] = Array.from({ length: cantidadGrupos }, () => []);
  equipos.forEach((e, i) => grupos[i % cantidadGrupos]!.push(e));
  if (grupos.some((g) => g.length < clasifican)) throw new ErrorFixture('Clasifican más equipos de los que tiene un grupo');

  const partidos: PartidoPlan[] = [];
  const libres: Fixture['libres'] = [];
  let ultimaRonda = 0;
  grupos.forEach((g, i) => {
    const f = ligaEnGrupo(g, !!opciones.idaVuelta, 'grupos', LETRAS_GRUPO[i]!);
    partidos.push(...f.partidos);
    libres.push(...f.libres);
    ultimaRonda = Math.max(ultimaRonda, ...f.partidos.map((p) => p.ronda));
  });

  // Playoff: primeros de cada grupo, luego segundos… (A1 B1 C1 … A2 B2 …) y cruce primero contra último.
  const clasificados: Entrada[] = [];
  for (let pos = 1; pos <= clasifican; pos++) {
    for (let gi = 0; gi < cantidadGrupos; gi++) clasificados.push({ tipo: 'origen', origen: { tipo: 'grupo', grupo: LETRAS_GRUPO[gi]!, posicion: pos } });
  }
  partidos.push(...llave(clasificados, 'playoff', ultimaRonda + 1));
  return { partidos, libres };
}

/** Nombre de la ronda de una llave según cuántos partidos tiene. */
export function nombreRonda(partidosEnRonda: number): string {
  return ({ 1: 'Final', 2: 'Semifinal', 4: 'Cuartos de final', 8: 'Octavos de final' } as Record<number, string>)[partidosEnRonda] ?? `Ronda de ${partidosEnRonda * 2}`;
}
