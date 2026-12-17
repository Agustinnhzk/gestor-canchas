/** Detalle de un torneo: fixture, resultados, tabla, goleadores, planteles y acreditación. */

import { useEffect, useMemo, useState } from 'react';
import { IconArrowLeft, IconCalendarPlus, IconPrinter, IconQrcode, IconUserPlus, IconX } from '@tabler/icons-react';
import { diaDeSemana, fechaADias } from '@canchas/core';
import { Boton, Campo, Chip, Escudo, Importe, LineaPizarron, Pizarron, Racha, Sello, Tarjeta, Trofeo } from '@canchas/ui';
import { JugadorEntrada } from '@canchas/contracts';
import { get, post } from '../../api';
import { useEstado } from '../../estado';
import type { Cancha, Plantel, PartidoTorneo, TipoEvento, VistaTorneo } from '../../tipos';
import { MEDIOS, fechaCorta, fechaLarga, pesos, sumarDias, useDatos } from '../../util';
import { Acreditacion } from './Acreditacion';
import { AjustesTorneo, Arbitros } from './Arbitros';
import { Credenciales, Imprimir, generarQRs } from './Impresion';

type Pestana = 'fixture' | 'tabla' | 'goleadores' | 'equipos' | 'arbitros' | 'acreditacion' | 'ajustes';

export function DetalleTorneo({ id, onVolver }: { id: string; onVolver: () => void }) {
  const { predio, usuario } = useEstado();
  const vista = useDatos(() => get<VistaTorneo>(`/torneos/${id}`), [id]);
  const [pestana, setPestana] = useState<Pestana>('fixture');
  const [impresion, setImpresion] = useState<React.ReactNode>(null);
  const v = vista.datos;
  if (!v) return <div className="pantalla">{vista.error && <div className="ptr-error">{vista.error}</div>}</div>;
  const t = v.torneo;
  const color = (nombre: string | null) => v.equipos.find((e) => e.nombre === nombre);
  const esAdmin = usuario?.rol === 'admin';

  return (
    <div className="pantalla">
      <div className="titulo-fila">
        <Boton variante="secundario" icono={<IconArrowLeft size={16} />} onClick={onVolver}>Torneos</Boton>
      </div>
      <Tarjeta acento reflector className="panel crear__cabecera">
        <div style={{ color: 'var(--ptr-trofeo)' }}><Trofeo tipo={t.trofeo} tamano={60} /></div>
        <div style={{ flex: 1 }}>
          <h1 className="ptr-cond titulo">{t.nombre}</h1>
          <div className="ptr-suave">
            {{ liga: 'Liga', copa: 'Copa', grupos: 'Grupos + playoff' }[t.formato]} · {t.modalidad} · {t.duracionPartidoMin}′ · {t.puntosVictoria}/{t.puntosEmpate} pts{t.idaVuelta ? ' · ida y vuelta' : ''}
          </div>
          {t.premios && <div style={{ marginTop: 4 }}>🏆 {t.premios}</div>}
          {t.precioInscripcion && <div className="ptr-suave" style={{ marginTop: 4 }}>Inscripción: {pesos(t.precioInscripcion)} por equipo · {v.equipos.filter((e) => e.inscripcion).length} de {v.equipos.length} pagaron</div>}
        </div>
        <Sello tono={t.estado === 'finalizado' ? 'pagado' : 'torneo'}>{t.estado === 'finalizado' ? 'Finalizado' : 'En curso'}</Sello>
      </Tarjeta>

      <div className="chips" style={{ margin: '12px 0' }} role="tablist">
        {(
          [
            ['fixture', 'Fixture'],
            ['tabla', t.formato === 'copa' ? 'Llave' : 'Tabla'],
            ['goleadores', 'Goleadores y sanciones'],
            ['equipos', 'Equipos'],
            ['arbitros', 'Árbitros'],
            ...(t.usarCredenciales ? [['acreditacion', 'Acreditación QR']] : []),
            ...(esAdmin ? [['ajustes', 'Ajustes']] : []),
          ] as [Pestana, string][]
        ).map(([k, txt]) => <Chip key={k} activo={pestana === k} role="tab" aria-selected={pestana === k} onClick={() => setPestana(k)}>{txt}</Chip>)}
      </div>

      {pestana === 'fixture' && <Fixture vista={v} onCambio={vista.recargar} onImprimir={(n) => setImpresion(n)} color={color} />}
      {pestana === 'tabla' && <Tablas vista={v} onImprimir={(n) => setImpresion(n)} color={color} />}
      {pestana === 'goleadores' && <Goleadores vista={v} />}
      {pestana === 'equipos' && <Equipos vista={v} onImprimir={(n) => setImpresion(n)} predio={predio?.nombre ?? ''} esAdmin={esAdmin} onCambio={vista.recargar} />}
      {pestana === 'arbitros' && <Arbitros vista={v} esAdmin={esAdmin} onCambio={vista.recargar} />}
      {pestana === 'acreditacion' && t.usarCredenciales && <Acreditacion />}
      {pestana === 'ajustes' && esAdmin && <AjustesTorneo vista={v} onCambio={vista.recargar} />}

      {impresion && <Imprimir onListo={() => setImpresion(null)}>{impresion}</Imprimir>}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Partido({ p, color, onClick }: { p: PartidoTorneo; color: (n: string | null) => { colorPrimario: string; colorSecundario: string } | undefined; onClick?: (() => void) | undefined }) {
  const lado = (nombre: string | null, alinear: 'izq' | 'der') => {
    const c = color(nombre);
    return (
      <span className={`partido__equipo ${alinear}`}>
        {c && <Escudo primario={c.colorPrimario} secundario={c.colorSecundario} tamano={18} />}
        <span className="ptr-cond">{nombre ?? 'A definir'}</span>
      </span>
    );
  };
  return (
    <button type="button" className="partido" onClick={onClick} disabled={!onClick}>
      {lado(p.local, 'izq')}
      <span className="partido__marcador ptr-led">
        {p.jugado ? `${p.golesLocal} - ${p.golesVisitante}` : 'vs'}
        {p.jugado && p.penalesLocal !== null && <small> ({p.penalesLocal}-{p.penalesVisitante} pen.)</small>}
      </span>
      {lado(p.visitante, 'der')}
      <span className="partido__cuando ptr-suave">
        {p.jugado ? <Sello tono="pagado">Jugado</Sello> : p.fecha ? `${fechaCorta(p.fecha)} ${p.inicio} · ${p.cancha}` : 'Sin programar'}
      </span>
    </button>
  );
}

function Fixture({ vista, onCambio, onImprimir, color }: { vista: VistaTorneo; onCambio: () => Promise<void>; onImprimir: (n: React.ReactNode) => void; color: Parameters<typeof Partido>[0]['color'] }) {
  const [resultado, setResultado] = useState<PartidoTorneo | null>(null);
  const [programando, setProgramando] = useState<number | null>(null);
  const rondas = useMemo(() => [...new Set(vista.partidos.map((p) => p.ronda))].sort((a, b) => a - b), [vista]);
  const proxima = rondas.find((r) => vista.partidos.some((p) => p.ronda === r && !p.jugado)) ?? rondas[0];

  const imprimirRonda = (r: number) => {
    const ps = vista.partidos.filter((p) => p.ronda === r);
    onImprimir(
      <Pizarron titulo={`${vista.torneo.nombre.toUpperCase()} · ${ps[0]!.nombreRonda.toUpperCase()}`} detalle={vista.torneo.modalidad}>
        {ps.map((p) => (
          <LineaPizarron key={p.id}>
            <span>{p.local ?? 'A definir'}</span>
            <span className="ptr-led ptr-pizarron__resalte">{p.jugado ? `${p.golesLocal}-${p.golesVisitante}` : p.fecha ? `${fechaCorta(p.fecha)} ${p.inicio} · ${p.cancha}` : 'vs'}</span>
            <span>{p.visitante ?? 'A definir'}</span>
          </LineaPizarron>
        ))}
      </Pizarron>,
    );
  };

  return (
    <div className="fixture">
      {rondas.map((r) => {
        const ps = vista.partidos.filter((p) => p.ronda === r);
        const libres = vista.libres.filter((l) => l.ronda === r);
        const pendientes = ps.some((p) => !p.jugado && p.local && p.visitante);
        return (
          <Tarjeta key={r} className={`panel fixture__ronda${r === proxima ? ' proxima' : ''}`} style={{ marginTop: 0 }}>
            <div className="panel__cabecera">
              <h2 className="ptr-cond panel__titulo">{ps[0]!.nombreRonda}{ps[0]!.grupo && ps[0]!.fase === 'grupos' ? ' · fase de grupos' : ''}</h2>
              <div className="chips">
                {pendientes && <Boton variante="secundario" icono={<IconCalendarPlus size={16} />} onClick={() => setProgramando(programando === r ? null : r)}>Programar</Boton>}
                <button type="button" className="icono-boton" aria-label="Imprimir fecha" title="Imprimir o guardar en PDF" onClick={() => imprimirRonda(r)}><IconPrinter size={18} /></button>
              </div>
            </div>
            {programando === r && <Programar vista={vista} ronda={r} onListo={async () => { setProgramando(null); await onCambio(); }} />}
            {ps.map((p) => (
              <div key={p.id}>
                {p.grupo && p.fase === 'grupos' && <span className="ptr-etiqueta" style={{ margin: '4px 0 0' }}>Grupo {p.grupo}</span>}
                <Partido p={p} color={color} onClick={p.local && p.visitante ? () => setResultado(p) : undefined} />
                {resultado?.id === p.id && <CargarResultado vista={vista} partido={p} onCerrar={() => setResultado(null)} onListo={async () => { setResultado(null); await onCambio(); }} />}
              </div>
            ))}
            {libres.map((l) => <div key={l.nombre} className="ptr-suave" style={{ fontSize: 13, marginTop: 6 }}>Libre: {l.nombre}</div>)}
            {vista.designaciones.some((d) => d.ronda === r) && (
              <div className="ptr-suave" style={{ fontSize: 13, marginTop: 6 }}>Árbitros: {vista.designaciones.filter((d) => d.ronda === r).map((d) => d.nombre).join(', ')}</div>
            )}
          </Tarjeta>
        );
      })}
    </div>
  );
}

function Programar({ vista, ronda, onListo }: { vista: VistaTorneo; ronda: number; onListo: () => Promise<void> }) {
  const { salud } = useEstado();
  const canchas = useDatos(() => get<Cancha[]>('/canchas'), []);
  const hoy = salud?.hoy ?? '';
  const sabado = hoy ? sumarDias(hoy, (6 - diaDeSemana(hoy) + 7) % 7) : '';
  const [fecha, setFecha] = useState(sabado);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [desde, setDesde] = useState('18:00');
  const [hasta, setHasta] = useState('23:00');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const compatibles = (canchas.datos ?? []).filter((c) => c.tipo === vista.torneo.modalidad || c.componentes.length === 0);

  const enviar = async () => {
    setError('');
    try {
      const r = await post<{ programados: number; sinLugar: number }>(`/torneos/${vista.torneo.id}/programar`, { ronda, fecha, canchas: elegidas, desde, hasta });
      setMsg(`${r.programados} partidos programados${r.sinLugar ? ` · ${r.sinLugar} no entraron en la franja` : ''}`);
      await onListo();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <form className="formulario programar" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
      <div className="formulario__fila">
        <label><span className="ptr-etiqueta">Jornada</span><input type="date" className="ptr-campo" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        <label><span className="ptr-etiqueta">Desde</span><input type="time" className="ptr-campo" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label><span className="ptr-etiqueta">Hasta</span><input type="time" className="ptr-campo" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      <span className="ptr-etiqueta">Canchas para el torneo</span>
      <div className="chips">
        {compatibles.map((c) => <Chip key={c.id} activo={elegidas.includes(c.id)} onClick={() => setElegidas((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id]))}>{c.nombre} ({c.tipo})</Chip>)}
      </div>
      <p className="ptr-suave" style={{ fontSize: 12, margin: '4px 0' }}>
        Los partidos se reparten en esas canchas cada {vista.torneo.duracionPartidoMin} minutos, salteando lo que ya está reservado, y quedan bloqueados en la agenda.
        {fecha && fechaADias(fecha) < fechaADias(hoy) ? ' La fecha elegida ya pasó.' : ''}
      </p>
      {error && <div className="ptr-error" role="alert">{error}</div>}
      {msg && <div className="ok">{msg}</div>}
      <div className="acciones" style={{ marginTop: 4 }}><Boton type="submit" disabled={!elegidas.length || !fecha}>Programar {fecha ? fechaLarga(fecha) : ''}</Boton></div>
    </form>
  );
}

function CargarResultado({ vista, partido, onCerrar, onListo }: { vista: VistaTorneo; partido: PartidoTorneo; onCerrar: () => void; onListo: () => Promise<void> }) {
  const [gl, setGl] = useState(partido.golesLocal ?? 0);
  const [gv, setGv] = useState(partido.golesVisitante ?? 0);
  const [pl, setPl] = useState(partido.penalesLocal ?? 0);
  const [pv, setPv] = useState(partido.penalesVisitante ?? 0);
  const [eventos, setEventos] = useState<{ jugadorId: string; tipo: TipoEvento; jugador: string; equipoId: string }[]>(partido.eventos.map((e) => ({ ...e })));
  const [planteles, setPlanteles] = useState<Plantel[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([partido.localId!, partido.visitanteId!].map((eid) => get<Plantel>(`/torneos/${vista.torneo.id}/equipos/${eid}`))).then(setPlanteles);
  }, [partido, vista.torneo.id]);

  // Los goles cargados por jugador actualizan el marcador si lo superan.
  useEffect(() => {
    const g = (eid: string | null) => eventos.filter((e) => e.tipo === 'gol' && e.equipoId === eid).length;
    setGl((x) => Math.max(x, g(partido.localId)));
    setGv((x) => Math.max(x, g(partido.visitanteId)));
  }, [eventos, partido]);

  const playoff = partido.fase === 'playoff';
  const guardar = async () => {
    setError('');
    try {
      await post(`/torneos/${vista.torneo.id}/partidos/${partido.id}/resultado`, {
        golesLocal: gl, golesVisitante: gv,
        ...(playoff && gl === gv ? { penalesLocal: pl, penalesVisitante: pv } : {}),
        eventos: eventos.map((e) => ({ jugadorId: e.jugadorId, tipo: e.tipo })),
      });
      await onListo();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const marcador = (valor: number, set: (n: number) => void, etiqueta: string) => (
    <div className="marcador">
      <button type="button" className="ptr-chip" aria-label={`Restar a ${etiqueta}`} onClick={() => set(Math.max(0, valor - 1))}>−</button>
      <span className="ptr-led marcador__valor" aria-label={etiqueta}>{valor}</span>
      <button type="button" className="ptr-chip" aria-label={`Sumar a ${etiqueta}`} onClick={() => set(valor + 1)}>+</button>
    </div>
  );

  return (
    <Tarjeta lateral reflector className="panel resultado">
      <div className="panel__cabecera">
        <h3 className="ptr-cond panel__titulo">Resultado</h3>
        <button type="button" className="icono-boton" aria-label="Cerrar" onClick={onCerrar}><IconX /></button>
      </div>
      <div className="resultado__marcador">
        <span className="ptr-cond">{partido.local}</span>
        {marcador(gl, setGl, `goles de ${partido.local}`)}
        <span className="ptr-led">-</span>
        {marcador(gv, setGv, `goles de ${partido.visitante}`)}
        <span className="ptr-cond">{partido.visitante}</span>
      </div>
      {playoff && gl === gv && (
        <div className="resultado__marcador">
          <span className="ptr-etiqueta">Penales</span>
          {marcador(pl, setPl, 'penales local')}<span className="ptr-led">-</span>{marcador(pv, setPv, 'penales visitante')}
        </div>
      )}
      <div className="dos-columnas" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {planteles.map((pl_) => (
          <div key={pl_.equipo.id}>
            <span className="ptr-etiqueta">{pl_.equipo.nombre}</span>
            {pl_.jugadores.filter((j) => j.activo).length === 0 && <p className="ptr-suave" style={{ fontSize: 12 }}>Sin jugadores cargados: cargalos en Equipos para registrar goleadores y tarjetas.</p>}
            {pl_.jugadores.filter((j) => j.activo).map((j) => (
              <div key={j.id} className="jugador-eventos">
                <span>{j.dorsal != null && <span className="ptr-led">{j.dorsal} </span>}{j.nombre} {j.apellido}{j.partidosSuspendido > 0 && <Sello tono="perdido" inclinado>Susp.</Sello>}</span>
                <span className="chips">
                  {(['gol', 'amarilla', 'roja'] as const).map((tipo) => (
                    <button key={tipo} type="button" className={`evento-boton ${tipo}`} aria-label={`${tipo} de ${j.nombre} ${j.apellido}`} onClick={() => setEventos((es) => [...es, { jugadorId: j.id, tipo, jugador: `${j.nombre} ${j.apellido}`, equipoId: pl_.equipo.id }])}>
                      {tipo === 'gol' ? '⚽' : ''}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
      {eventos.length > 0 && (
        <div className="chips" style={{ marginTop: 8 }}>
          {eventos.map((e, i) => (
            <button key={i} type="button" className="ptr-chip" title="Quitar" onClick={() => setEventos((es) => es.filter((_, k) => k !== i))}>
              {e.tipo === 'gol' ? '⚽' : e.tipo === 'amarilla' ? '🟨' : '🟥'} {e.jugador} ✕
            </button>
          ))}
        </div>
      )}
      {error && <div className="ptr-error" role="alert">{error}</div>}
      <div className="acciones"><Boton onClick={() => void guardar()}>Guardar resultado</Boton></div>
    </Tarjeta>
  );
}

function Tablas({ vista, onImprimir, color }: { vista: VistaTorneo; onImprimir: (n: React.ReactNode) => void; color: Parameters<typeof Partido>[0]['color'] }) {
  const tabla = (filas: VistaTorneo['tablas'][number]['filas']) => (
    <table className="ptr-tabla tabla-posiciones">
      <thead><tr><th>#</th><th>Equipo</th><th className="ptr-num">PJ</th><th className="ptr-num">PG</th><th className="ptr-num">PE</th><th className="ptr-num">PP</th><th className="ptr-num">GF</th><th className="ptr-num">GC</th><th className="ptr-num">DG</th><th className="ptr-num">Pts</th><th>Últimos</th></tr></thead>
      <tbody>
        {filas.map((f, i) => {
          const c = color(f.nombre);
          return (
            <tr key={f.equipo}>
              <td className="ptr-cond">{i + 1}</td>
              <td><span className="equipo-chico ptr-cond">{c && <Escudo primario={c.colorPrimario} secundario={c.colorSecundario} tamano={18} />}{f.nombre}</span></td>
              <td className="ptr-num">{f.pj}</td><td className="ptr-num">{f.pg}</td><td className="ptr-num">{f.pe}</td><td className="ptr-num">{f.pp}</td>
              <td className="ptr-num">{f.gf}</td><td className="ptr-num">{f.gc}</td><td className="ptr-num">{f.dg > 0 ? `+${f.dg}` : f.dg}</td>
              <td className="ptr-num" style={{ fontSize: 18 }}>{f.pts}</td>
              <td>{f.forma.length ? <Racha resultados={f.forma} /> : <span className="ptr-suave">—</span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  const playoff = vista.partidos.filter((p) => p.fase === 'playoff');
  const rondas = [...new Set(playoff.map((p) => p.ronda))].sort((a, b) => a - b);
  return (
    <div className="columna">
      <div className="acciones" style={{ marginTop: 0 }}>
        <Boton variante="secundario" icono={<IconPrinter size={16} />} onClick={() => onImprimir(<div><h1 className="ptr-cond">{vista.torneo.nombre}</h1>{vista.tablas.map((t) => <div key={t.grupo ?? 'u'}>{t.grupo && <h2 className="ptr-cond">Grupo {t.grupo}</h2>}{tabla(t.filas)}</div>)}</div>)}>Imprimir o guardar PDF</Boton>
      </div>
      {vista.tablas.map((t) => (
        <Tarjeta key={t.grupo ?? 'unica'} className="panel" style={{ marginTop: 0 }}>
          {t.grupo && <h2 className="ptr-cond panel__titulo">Grupo {t.grupo}</h2>}
          {tabla(t.filas)}
        </Tarjeta>
      ))}
      {rondas.length > 0 && (
        <div className="llave" style={{ gridTemplateColumns: `repeat(${rondas.length}, minmax(180px, 1fr))` }}>
          {rondas.map((r) => (
            <div key={r} className="llave__ronda">
              <span className="ptr-etiqueta">{playoff.find((p) => p.ronda === r)!.nombreRonda}</span>
              {playoff.filter((p) => p.ronda === r).map((p) => (
                <Tarjeta key={p.id} className="llave__partido">
                  <div className={p.jugado && (p.golesLocal! > p.golesVisitante! || (p.penalesLocal ?? 0) > (p.penalesVisitante ?? 0)) ? 'gana' : ''}><span className="ptr-cond">{p.local ?? 'A definir'}</span><span className="ptr-led">{p.golesLocal ?? ''}</span></div>
                  <div className={p.jugado && (p.golesVisitante! > p.golesLocal! || (p.penalesVisitante ?? 0) > (p.penalesLocal ?? 0)) ? 'gana' : ''}><span className="ptr-cond">{p.visitante ?? 'A definir'}</span><span className="ptr-led">{p.golesVisitante ?? ''}</span></div>
                </Tarjeta>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Goleadores({ vista }: { vista: VistaTorneo }) {
  return (
    <div className="dos-columnas">
      <Tarjeta className="panel" style={{ marginTop: 0 }}>
        <h2 className="ptr-cond panel__titulo">Goleadores</h2>
        <table className="ptr-tabla">
          <tbody>
            {vista.goleadores.map((g, i) => (
              <tr key={g.jugadorId}><td className="ptr-cond">{i + 1}</td><td className="ptr-cond">{g.jugador}</td><td className="ptr-suave">{g.equipo}</td><td className="ptr-num" style={{ fontSize: 18 }}>{g.goles}</td></tr>
            ))}
            {vista.goleadores.length === 0 && <tr><td className="ptr-suave">Todavía no hay goles cargados.</td></tr>}
          </tbody>
        </table>
      </Tarjeta>
      <Tarjeta className="panel" style={{ marginTop: 0 }}>
        <h2 className="ptr-cond panel__titulo">Suspendidos para la próxima fecha</h2>
        <p className="ptr-suave" style={{ fontSize: 12, marginTop: 0 }}>{vista.torneo.amarillasParaSuspension} amarillas = 1 fecha · roja = {vista.torneo.partidosPorRoja} {vista.torneo.partidosPorRoja === 1 ? 'fecha' : 'fechas'}</p>
        {vista.suspendidos.map((s) => (
          <div key={s.jugadorId} className="jugador-eventos">
            <span><span className="tarjeta-roja chica" aria-hidden /> <b>{s.jugador}</b> · {s.equipo}</span>
            <Sello tono="perdido">{s.partidosSuspendido} {s.partidosSuspendido === 1 ? 'fecha' : 'fechas'}</Sello>
          </div>
        ))}
        {vista.suspendidos.length === 0 && <p className="ptr-suave">No hay jugadores suspendidos.</p>}
      </Tarjeta>
    </div>
  );
}

function Equipos({ vista, onImprimir, predio, esAdmin, onCambio }: { vista: VistaTorneo; onImprimir: (n: React.ReactNode) => void; predio: string; esAdmin: boolean; onCambio: () => Promise<void> }) {
  const [elegido, setElegido] = useState(vista.equipos[0]?.id ?? '');
  const plantel = useDatos(() => (elegido ? get<Plantel>(`/torneos/${vista.torneo.id}/equipos/${elegido}`) : Promise.resolve(null)), [elegido]);
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [dni, setDni] = useState('');
  const [dorsal, setDorsal] = useState('');
  const [error, setError] = useState('');
  const [cobrando, setCobrando] = useState(false);
  void esAdmin;
  const equipoElegido = vista.equipos.find((e) => e.id === elegido);
  const precioInscripcion = vista.torneo.precioInscripcion;
  const cobrar = async (medio: string) => {
    setError('');
    try {
      await post(`/equipos/${elegido}/inscripcion`, { medio });
      setCobrando(false);
      await onCambio();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const agregar = async () => {
    const datos = { nombre, apellido, ...(dni ? { dni } : {}), ...(dorsal ? { dorsal: Number(dorsal) } : {}) };
    const v = JugadorEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Datos inválidos');
    try {
      plantel.setDatos(await post<Plantel>(`/torneos/${vista.torneo.id}/equipos/${elegido}/jugadores`, datos));
      setNombre(''); setApellido(''); setDni(''); setDorsal(''); setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="dos-columnas" style={{ gridTemplateColumns: 'minmax(0, 0.7fr) minmax(0, 1.3fr)' }}>
      <Tarjeta className="panel" style={{ marginTop: 0 }}>
        {vista.equipos.map((e) => (
          <button key={e.id} type="button" className={`fila-equipo${e.id === elegido ? ' activa' : ''}`} onClick={() => setElegido(e.id)}>
            <Escudo primario={e.colorPrimario} secundario={e.colorSecundario} tamano={22} />
            <span className="ptr-cond">{e.nombre}</span>
            <span className="ptr-suave" style={{ marginLeft: 'auto', fontSize: 12 }}>{e.jugadores} jug.</span>
            {precioInscripcion ? (e.inscripcion ? <Sello tono="pagado">Pagó</Sello> : <Sello tono="pendiente">Debe</Sello>) : null}
          </button>
        ))}
      </Tarjeta>
      {plantel.datos && (
        <Tarjeta lateral className="panel" style={{ marginTop: 0 }}>
          <div className="panel__cabecera">
            <h2 className="ptr-cond panel__titulo"><Escudo primario={plantel.datos.equipo.colorPrimario} secundario={plantel.datos.equipo.colorSecundario} tamano={22} /> {plantel.datos.equipo.nombre}</h2>
            {vista.torneo.usarCredenciales && <Boton variante="secundario" icono={<IconQrcode size={16} />} disabled={!plantel.datos.jugadores.length} onClick={async () => { const p = plantel.datos!; onImprimir(<Credenciales plantel={p} predio={predio} qrs={await generarQRs(p)} />); }}>Imprimir credenciales</Boton>}
          </div>
          {precioInscripcion && equipoElegido && (
            <div className="inscripcion">
              <span className="ptr-etiqueta" style={{ margin: 0 }}>Inscripción {pesos(precioInscripcion)}</span>
              {equipoElegido.inscripcion ? (
                <Sello tono="pagado" inclinado>Pagada el {fechaCorta(equipoElegido.inscripcion.fecha)}</Sello>
              ) : cobrando ? (
                <span className="chips">
                  {MEDIOS.map((m) => <Boton key={m.id} variante="secundario" onClick={() => void cobrar(m.id)}>{m.etiqueta}</Boton>)}
                  <button type="button" className="enlace" onClick={() => setCobrando(false)}>Cancelar</button>
                </span>
              ) : (
                <Boton onClick={() => setCobrando(true)}>Cobrar inscripción</Boton>
              )}
            </div>
          )}
          {plantel.datos.equipo.capitan && <div className="ptr-suave">Capitán: {plantel.datos.equipo.capitan}</div>}
          <table className="ptr-tabla">
            <thead><tr><th className="ptr-num">#</th><th>Jugador</th><th>DNI</th><th>Estado</th></tr></thead>
            <tbody>
              {plantel.datos.jugadores.map((j) => (
                <tr key={j.id}>
                  <td className="ptr-num">{j.dorsal ?? ''}</td>
                  <td className="ptr-cond">{j.nombre} {j.apellido}</td>
                  <td className="ptr-suave">{j.dni ? `••••${j.dni.slice(-3)}` : '—'}</td>
                  <td>{j.partidosSuspendido > 0 ? <Sello tono="perdido">Suspendido {j.partidosSuspendido}</Sello> : <Sello tono="pagado" inclinado>Habilitado</Sello>}</td>
                </tr>
              ))}
              {plantel.datos.jugadores.length === 0 && <tr><td colSpan={4} className="ptr-suave">Todavía no hay jugadores.</td></tr>}
            </tbody>
          </table>
          <form className="formulario" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); void agregar(); }}>
            <span className="ptr-etiqueta">Agregar jugador</span>
            <div className="formulario__fila">
              <Campo id="j-nom" placeholder="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              <Campo id="j-ape" placeholder="Apellido" value={apellido} onChange={(e) => setApellido(e.target.value)} />
              <Campo id="j-dni" placeholder="DNI (opcional)" inputMode="numeric" value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))} />
              <Campo id="j-dor" placeholder="Dorsal" inputMode="numeric" value={dorsal} onChange={(e) => setDorsal(e.target.value.replace(/\D/g, '').slice(0, 2))} />
            </div>
            {error && <div className="ptr-error" role="alert">{error}</div>}
            <div className="acciones" style={{ marginTop: 4 }}><Boton type="submit" icono={<IconUserPlus size={16} />}>Agregar</Boton></div>
            <p className="ptr-suave" style={{ fontSize: 12 }}>El DNI es un dato personal: solo lo ve el predio, nunca aparece impreso ni va dentro del QR.</p>
          </form>
        </Tarjeta>
      )}
      <span hidden><Importe valor={0} /></span>
    </div>
  );
}
