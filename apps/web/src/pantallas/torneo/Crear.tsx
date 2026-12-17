/** Crear torneo estilo "modo torneo" de FIFA / PES: formato, reglas, parrilla de equipos y vista previa. */

import { useMemo, useState } from 'react';
import { IconArrowLeft, IconLayoutGrid, IconListNumbers, IconMinus, IconPlayerPlay, IconPlus, IconTournament } from '@tabler/icons-react';
import { type Fixture, fixtureCopa, fixtureGrupos, fixtureLiga, nombreRonda } from '@canchas/core';
import { TorneoEntrada } from '@canchas/contracts';
import { Boton, Chip, Escudo, LineaPizarron, OpcionGrande, Pizarron, Tarjeta, Trofeo, type TipoTrofeo } from '@canchas/ui';
import { post } from '../../api';
import type { FormatoTorneo, VistaTorneo } from '../../tipos';

const BASE: [string, string, string][] = [
  ['Los Pibes FC', '#C62828', '#FFFFFF'], ['La Vieja Escuela', '#1D5A9E', '#F2C230'], ['Deportivo Asado', '#94590C', '#FFFFFF'],
  ['Rayo Barrial', '#33443A', '#62D27D'], ['Atlético Fernet', '#111111', '#B3261E'], ['Sacachispas del Sur', '#6A1B9A', '#FFFFFF'],
  ['Real Madrugada', '#0D47A1', '#FFFFFF'], ['Unión Vecinal', '#2F7D3A', '#FFFFFF'], ['Los Fantasmas', '#FFFFFF', '#111111'],
  ['Juventud Potrero', '#E9B824', '#10371E'], ['Defensores del Pasillo', '#B3261E', '#1D5A9E'], ['Racing de la Esquina', '#82B8F7', '#FFFFFF'],
  ['Sportivo Medialuna', '#F57C00', '#111111'], ['Estrella del Oeste', '#10371E', '#E9B824'], ['Club Tuerca', '#5D4037', '#F4F1E8'],
  ['Galácticos de Barrio', '#FFFFFF', '#6A1B9A'],
];

// Hasta 32 equipos: después de los 16 con nombre, se completan con "Equipo 17", "Equipo 18"…
while (BASE.length < 32) {
  const [, a, b] = BASE[BASE.length - 16]!;
  BASE.push([`Equipo ${BASE.length + 1}`, a, b]);
}
const DURACIONES = [20, 25, 30, 40, 50, 60, 80, 90];

interface EquipoForm { nombre: string; colorPrimario: string; colorSecundario: string; capitan: string }

export function CrearTorneo({ onVolver, onCreado }: { onVolver: () => void; onCreado: (v: VistaTorneo) => void }) {
  const [nombre, setNombre] = useState('Copa del Potrero');
  const [trofeo, setTrofeo] = useState<TipoTrofeo>('copa');
  const [formato, setFormato] = useState<FormatoTorneo>('liga');
  const [n, setN] = useState(8);
  const [modalidad, setModalidad] = useState<'F5' | 'F6' | 'F7' | 'F9' | 'F11'>('F5');
  const [idaVuelta, setIdaVuelta] = useState(false);
  const [pv, setPv] = useState(3);
  const [pe, setPe] = useState(1);
  const [duracion, setDuracion] = useState(50);
  const [grupos, setGrupos] = useState(2);
  const [amarillas, setAmarillas] = useState(5);
  const [porRoja, setPorRoja] = useState(1);
  const [premios, setPremios] = useState('');
  const [inscripcion, setInscripcion] = useState('');
  const [credenciales, setCredenciales] = useState(false);
  const [otraDuracion, setOtraDuracion] = useState(false);
  const [equipos, setEquipos] = useState<EquipoForm[]>(() => BASE.map(([nombre, colorPrimario, colorSecundario]) => ({ nombre, colorPrimario, colorSecundario, capitan: '' })));
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const activos = equipos.slice(0, n);
  const opcionesGrupos = [2, 4, 8].filter((g) => n / g >= 2);
  const cambiarN = (x: number) => {
    const nuevo = Math.max(2, Math.min(32, x));
    setN(nuevo);
    if (grupos > 2 && nuevo / grupos < 2) setGrupos(2);
  };

  const vista = useMemo((): { fixture: Fixture | null; error: string } => {
    const ids = activos.map((_, i) => String(i));
    try {
      return { fixture: formato === 'liga' ? fixtureLiga(ids, idaVuelta) : formato === 'copa' ? fixtureCopa(ids) : fixtureGrupos(ids, grupos, { idaVuelta }), error: '' };
    } catch (e) {
      return { fixture: null, error: (e as Error).message };
    }
  }, [activos.length, formato, idaVuelta, grupos]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiarEquipo = (i: number, cambio: Partial<EquipoForm>) => setEquipos((es) => es.map((e, k) => (k === i ? { ...e, ...cambio } : e)));
  const eq = (id: string | null) => (id === null ? null : activos[Number(id)]);

  const iniciar = async () => {
    const datos = {
      nombre, formato, trofeo, modalidad, idaVuelta, duracionPartidoMin: duracion,
      puntos: { victoria: pv, empate: pe, derrota: 0 },
      sanciones: { amarillasParaSuspension: amarillas, partidosPorAcumulacion: 1, partidosPorRoja: porRoja },
      ...(formato === 'grupos' ? { cantidadGrupos: grupos, clasificanPorGrupo: 2 } : {}),
      ...(premios ? { premios } : {}),
      ...(Number(inscripcion) > 0 ? { precioInscripcion: Number(inscripcion) } : {}),
      usarCredenciales: credenciales,
      equipos: activos.map((e) => ({ nombre: e.nombre.trim(), colorPrimario: e.colorPrimario, colorSecundario: e.colorSecundario, ...(e.capitan ? { capitan: e.capitan } : {}), jugadores: [] })),
    };
    const v = TorneoEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Revisá los datos');
    setEnviando(true);
    try {
      onCreado(await post<VistaTorneo>('/torneos', datos));
    } catch (e) {
      setError((e as Error).message);
      setEnviando(false);
    }
  };

  const linea = (local: string | null, visitante: string | null, k: string, texto?: [string, string]) => {
    const a = eq(local);
    const b = eq(visitante);
    return (
      <LineaPizarron key={k}>
        <span className="equipo-chico">{a ? <><Escudo primario={a.colorPrimario} secundario={a.colorSecundario} tamano={15} />{a.nombre}</> : texto?.[0]}</span>
        <span className="ptr-led ptr-pizarron__resalte">vs</span>
        <span className="equipo-chico">{b ? <><Escudo primario={b.colorPrimario} secundario={b.colorSecundario} tamano={15} />{b.nombre}</> : texto?.[1]}</span>
      </LineaPizarron>
    );
  };

  const f = vista.fixture;
  const describirOrigen = (o: { tipo: string; grupo?: string; posicion?: number; llave?: number } | null) =>
    !o ? '' : o.tipo === 'grupo' ? `${o.posicion}.º grupo ${o.grupo}` : `Ganador llave ${o.llave}`;

  return (
    <div className="pantalla">
      <div className="titulo-fila">
        <Boton variante="secundario" icono={<IconArrowLeft size={16} />} onClick={onVolver}>Volver</Boton>
        <span className="ptr-etiqueta" style={{ margin: 0 }}>Modo torneo · nueva competición</span>
      </div>

      <Tarjeta acento reflector className="panel crear__cabecera">
        <div style={{ color: 'var(--ptr-trofeo)' }}><Trofeo tipo={trofeo} tamano={72} /></div>
        <label style={{ flex: 1 }}>
          <span className="ptr-etiqueta">Nombre del torneo</span>
          <input className="ptr-campo ptr-cond crear__nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <div>
          <span className="ptr-etiqueta">Trofeo</span>
          <div className="chips">
            {(['copa', 'escudo', 'medalla'] as const).map((t) => <Chip key={t} activo={trofeo === t} onClick={() => setTrofeo(t)} aria-label={t}><Trofeo tipo={t} tamano={22} color="currentColor" /></Chip>)}
          </div>
        </div>
      </Tarjeta>

      <div className="crear__formatos">
        <OpcionGrande activa={formato === 'liga'} icono={<IconListNumbers size={30} />} titulo="Liga" descripcion="Todos contra todos" onElegir={() => setFormato('liga')} />
        <OpcionGrande activa={formato === 'copa'} icono={<IconTournament size={30} />} titulo="Copa" descripcion="Eliminación directa" onElegir={() => setFormato('copa')} />
        <OpcionGrande activa={formato === 'grupos'} icono={<IconLayoutGrid size={30} />} titulo="Grupos + Playoff" descripcion="Fase de grupos y llave" onElegir={() => setFormato('grupos')} />
      </div>

      <div className="dos-columnas" style={{ gridTemplateColumns: 'minmax(0, 0.9fr) minmax(0, 1.1fr)', marginTop: 12 }}>
        <Tarjeta className="panel" style={{ marginTop: 0 }}>
          <h2 className="ptr-cond panel__titulo">Reglas del campeonato</h2>
          <span className="ptr-etiqueta">Cantidad de equipos</span>
          <div className="contador">
            <Boton variante="secundario" icono={<IconMinus size={16} />} aria-label="Un equipo menos" onClick={() => cambiarN(n - 1)} disabled={n <= 2} />
            <input className="ptr-campo ptr-led contador__valor" inputMode="numeric" aria-label="Cantidad de equipos" value={n} onChange={(e) => cambiarN(Number(e.target.value.replace(/\D/g, '')) || 2)} />
            <Boton variante="secundario" icono={<IconPlus size={16} />} aria-label="Un equipo más" onClick={() => cambiarN(n + 1)} disabled={n >= 32} />
            <span className="ptr-suave">de 2 a 32</span>
          </div>
          <span className="ptr-etiqueta">Modalidad</span>
          <div className="chips">{(['F5', 'F6', 'F7', 'F9', 'F11'] as const).map((x) => <Chip key={x} activo={modalidad === x} onClick={() => setModalidad(x)}>{x}</Chip>)}</div>
          {formato !== 'copa' && (
            <>
              <span className="ptr-etiqueta">Ida y vuelta</span>
              <div className="chips"><Chip activo={!idaVuelta} onClick={() => setIdaVuelta(false)}>No</Chip><Chip activo={idaVuelta} onClick={() => setIdaVuelta(true)}>Sí</Chip></div>
            </>
          )}
          {formato === 'grupos' && (
            <>
              <span className="ptr-etiqueta">Grupos (clasifican 2 por grupo)</span>
              <div className="chips">{opcionesGrupos.map((g) => <Chip key={g} activo={grupos === g} onClick={() => setGrupos(g)}>{g} grupos</Chip>)}</div>
            </>
          )}
          <div className="formulario__fila">
            <label><span className="ptr-etiqueta">Puntos por victoria</span><input type="number" min={1} max={5} className="ptr-campo ptr-led" value={pv} onChange={(e) => setPv(Number(e.target.value))} /></label>
            <label><span className="ptr-etiqueta">Por empate</span><input type="number" min={0} max={3} className="ptr-campo ptr-led" value={pe} onChange={(e) => setPe(Number(e.target.value))} /></label>
            <label><span className="ptr-etiqueta">Duración</span>
              {otraDuracion ? (
                <input type="number" min={20} max={120} className="ptr-campo ptr-led" aria-label="Minutos por partido" value={duracion} onChange={(e) => setDuracion(Number(e.target.value))} />
              ) : (
                <select className="ptr-campo" value={duracion} onChange={(e) => (e.target.value === 'otra' ? setOtraDuracion(true) : setDuracion(Number(e.target.value)))}>
                  {DURACIONES.map((d) => <option key={d} value={d}>{d} min</option>)}
                  <option value="otra">Otra…</option>
                </select>
              )}
            </label>
          </div>
          <div className="formulario__fila">
            <label><span className="ptr-etiqueta">Amarillas para suspensión</span><input type="number" min={0} max={10} className="ptr-campo ptr-led" value={amarillas} onChange={(e) => setAmarillas(Number(e.target.value))} /></label>
            <label><span className="ptr-etiqueta">Fechas por roja</span><input type="number" min={0} max={10} className="ptr-campo ptr-led" value={porRoja} onChange={(e) => setPorRoja(Number(e.target.value))} /></label>
          </div>
          <div className="formulario__fila">
            <label><span className="ptr-etiqueta">Inscripción por equipo (opcional)</span><input className="ptr-campo ptr-led" inputMode="numeric" placeholder="$ 0" value={inscripcion} onChange={(e) => setInscripcion(e.target.value.replace(/\D/g, ''))} /></label>
            <div>
              <span className="ptr-etiqueta">Credenciales con QR</span>
              <div className="chips"><Chip activo={!credenciales} onClick={() => setCredenciales(false)}>No</Chip><Chip activo={credenciales} onClick={() => setCredenciales(true)}>Sí</Chip></div>
            </div>
          </div>
          <label><span className="ptr-etiqueta">Premios (opcional)</span><input className="ptr-campo" style={{ width: '100%' }} placeholder="Juego de camisetas + 4 horas de cancha" value={premios} onChange={(e) => setPremios(e.target.value)} /></label>
        </Tarjeta>

        <Tarjeta className="panel" style={{ marginTop: 0 }}>
          <h2 className="ptr-cond panel__titulo">Parrilla de equipos <span className="ptr-suave" style={{ fontSize: 14 }}>({n})</span></h2>
          <div className="parrilla">
            {activos.map((e, i) => (
              <div key={i} className="parrilla__equipo">
                <Escudo primario={e.colorPrimario} secundario={e.colorSecundario} tamano={26} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <input className="ptr-campo ptr-cond" style={{ width: '100%', height: 28, fontSize: 15 }} value={e.nombre} aria-label={`Equipo ${i + 1}`} onChange={(ev) => cambiarEquipo(i, { nombre: ev.target.value })} />
                  <input className="ptr-campo" style={{ width: '100%', height: 26, fontSize: 12, marginTop: 3 }} placeholder="Capitán" value={e.capitan} onChange={(ev) => cambiarEquipo(i, { capitan: ev.target.value })} />
                </div>
                <div className="parrilla__colores">
                  <input type="color" value={e.colorPrimario} aria-label="Color primario" onChange={(ev) => cambiarEquipo(i, { colorPrimario: ev.target.value })} />
                  <input type="color" value={e.colorSecundario} aria-label="Color secundario" onChange={(ev) => cambiarEquipo(i, { colorSecundario: ev.target.value })} />
                </div>
              </div>
            ))}
          </div>
          <p className="ptr-suave" style={{ fontSize: 12 }}>Los jugadores se cargan después en cada equipo (también con su DNI y dorsal).</p>
        </Tarjeta>
      </div>

      <h2 className="ptr-cond panel__titulo" style={{ marginTop: 14 }}>Vista previa</h2>
      {f ? (
        formato === 'liga' ? (
          <Pizarron titulo={`FECHA 1 DE ${Math.max(...f.partidos.map((p) => p.ronda))}`} detalle={`${modalidad} · ${duracion}′ · ${pv}/${pe} pts${idaVuelta ? ' · ida y vuelta' : ''}`}>
            {f.partidos.filter((p) => p.ronda === 1).map((p) => linea(p.local, p.visitante, `${p.llave}`))}
            {f.libres.filter((l) => l.ronda === 1).map((l) => <LineaPizarron key="libre"><span>Libre: {eq(l.equipo)?.nombre}</span></LineaPizarron>)}
          </Pizarron>
        ) : formato === 'copa' ? (
          <Pizarron titulo={nombreRonda(f.partidos.filter((p) => p.ronda === 1).length).toUpperCase()} detalle={`${modalidad} · ${duracion}′`}>
            {f.partidos.filter((p) => p.ronda <= 2).map((p) => linea(p.local, p.visitante, `${p.ronda}-${p.llave}`, [describirOrigen(p.origenLocal), describirOrigen(p.origenVisitante)]))}
          </Pizarron>
        ) : (
          <Pizarron titulo={`FASE DE GRUPOS · ${grupos} GRUPOS`} detalle="Clasifican 2 por grupo">
            <div className="pizarron__grupos" style={{ gridTemplateColumns: `repeat(${grupos}, minmax(0, 1fr))` }}>
              {Array.from({ length: grupos }, (_, g) => (
                <div key={g}>
                  <div className="ptr-cond ptr-pizarron__resalte">Grupo {'ABCDEFGH'[g]}</div>
                  {activos.map((e, i) => (i % grupos === g ? <LineaPizarron key={i}><span className="equipo-chico"><Escudo primario={e.colorPrimario} secundario={e.colorSecundario} tamano={15} />{e.nombre}</span></LineaPizarron> : null))}
                </div>
              ))}
            </div>
          </Pizarron>
        )
      ) : (
        <div className="ptr-error">{vista.error}</div>
      )}

      {error && <div className="ptr-error" role="alert">{error}</div>}
      <div className="acciones" style={{ justifyContent: 'flex-end' }}>
        <Boton variante="grande" icono={<IconPlayerPlay size={20} />} disabled={enviando || !f} onClick={() => void iniciar()}>Iniciar campeonato</Boton>
      </div>
    </div>
  );
}
