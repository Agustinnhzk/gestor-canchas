import { useEffect, useRef, useState } from 'react';
import { horaAMinutos, minutosAHora } from '@canchas/core';
import { porJugador } from '../util';
import { Boton, CanchaSvg, Campo, Importe, Tarjeta, type EstadoCancha } from '@canchas/ui';
import { CanchaEntrada } from '@canchas/contracts';
import { get, patch, post, put } from '../api';
import { useEstado } from '../estado';
import type { Agenda, Cancha } from '../tipos';
import { useDatos } from '../util';

/** Tamaño de cada tipo en el plano: escala comprimida para que la F5 siga siendo legible. */
const TAMANO: Record<Cancha['tipo'], [number, number]> = {
  F5: [140, 80], F6: [155, 88], F7: [180, 104], F9: [215, 124], F11: [250, 145],
};
const GRILLA = 20;

export function Canchas() {
  const { salud, usuario } = useEstado();
  const esAdmin = usuario?.rol === 'admin';
  const hoy = salud?.hoy ?? '';
  const [hora, setHora] = useState(() => {
    const m = horaAMinutos(salud?.hora ?? '20:00');
    return minutosAHora(Math.floor(m / 60) * 60);
  });
  const agenda = useDatos(() => get<Agenda>(`/agenda?fecha=${hoy}`), [hoy]);
  const [pos, setPos] = useState<Record<string, [number, number]>>({});
  /** Canchas paradas (arcos arriba y abajo). */
  const [paradas, setParadas] = useState<Record<string, boolean>>({});
  const [cambios, setCambios] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [editando, setEditando] = useState<Cancha | 'nueva' | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const arrastre = useRef<{ id: string; dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (!agenda.datos) return;
    setPos(Object.fromEntries(agenda.datos.canchas.map((c) => [c.id, [c.planoX, c.planoY]])));
    setParadas(Object.fromEntries(agenda.datos.canchas.map((c) => [c.id, c.planoRotacion % 180 === 90])));
    setCambios(false);
  }, [agenda.datos]);

  if (!agenda.datos) return <div className="pantalla">{agenda.error && <div className="ptr-error">{agenda.error}</div>}</div>;
  const canchas = agenda.datos.canchas;
  /** Lo que ocupa en el plano (ancho, alto) según esté acostada o parada. */
  const medida = (c: Cancha): [number, number] => {
    const [w, h] = TAMANO[c.tipo];
    return paradas[c.id] ? [h, w] : [w, h];
  };
  const girar = (c: Cancha) => {
    const [x, y] = pos[c.id] ?? [c.planoX, c.planoY];
    const [w, h] = TAMANO[c.tipo];
    const nueva = !paradas[c.id];
    const [nw] = nueva ? [h, w] : [w, h];
    // Que no se salga del plano al girar.
    setPos((p) => ({ ...p, [c.id]: [Math.max(4, Math.min(900 - nw - 4, x)), y] }));
    setParadas((p) => ({ ...p, [c.id]: nueva }));
    setCambios(true);
  };

  const estadoA = (c: Cancha): { estado: EstadoCancha; quien: string } => {
    const m = horaAMinutos(hora);
    const t = agenda.datos!.turnos.find((x) => {
      const ini = horaAMinutos(x.inicio);
      return x.canchaId === c.id && m >= ini && m < ini + x.duracionMin;
    });
    if (!t) return { estado: 'libre', quien: 'Libre' };
    if (t.tipo !== 'turno') return { estado: 'torneo', quien: t.etiqueta ?? '' };
    return { estado: t.estado === 'en-juego' ? 'en-juego' : 'reservada', quien: t.clienteNombre?.split(' ').slice(-1)[0] ?? '' };
  };

  const punto = (ev: React.PointerEvent) => {
    const svg = svgRef.current!;
    const r = svg.getBoundingClientRect();
    const escala = 900 / r.width;
    return [(ev.clientX - r.left) * escala, (ev.clientY - r.top) * escala] as const;
  };

  const ancho = 900;
  const alto = Math.max(340, ...canchas.map((c) => (pos[c.id]?.[1] ?? 0) + medida(c)[1] + 50));

  const guardarPlano = async () => {
    await put('/canchas/plano', Object.entries(pos).map(([id, [x, y]]) => ({ id, planoX: x, planoY: y, planoRotacion: paradas[id] ? 90 : 0 })));
    setCambios(false);
    setMensaje('Plano guardado');
    setTimeout(() => setMensaje(''), 2500);
  };

  return (
    <div className="pantalla">
      <div className="titulo-fila">
        <h1 className="ptr-cond titulo">Canchas · hoy a las</h1>
        <select className="ptr-campo" value={hora} onChange={(e) => setHora(e.target.value)} aria-label="Hora">
          {Array.from({ length: 16 }, (_, i) => minutosAHora((9 + i) * 60)).map((h) => <option key={h}>{h}</option>)}
        </select>
        {esAdmin && <span className="ptr-suave">Arrastrá las canchas para armar el plano. Doble click en una cancha (o "Parar" / "Acostar" en la lista) la gira.</span>}
        {esAdmin && cambios && <Boton onClick={() => void guardarPlano()}>Guardar plano</Boton>}
        {mensaje && <span className="ok">{mensaje}</span>}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${ancho} ${alto}`}
        className="plano"
        onPointerMove={(ev) => {
          const a = arrastre.current;
          if (!a) return;
          const [x, y] = punto(ev);
          const c = canchas.find((k) => k.id === a.id)!;
          const [w, h] = medida(c);
          const nx = Math.max(4, Math.min(ancho - w - 4, Math.round((x - a.dx) / GRILLA) * GRILLA));
          const ny = Math.max(4, Math.min(alto - h - 34, Math.round((y - a.dy) / GRILLA) * GRILLA));
          setPos((p) => ({ ...p, [a.id]: [nx, ny] }));
          setCambios(true);
        }}
        onPointerUp={() => (arrastre.current = null)}
        onPointerLeave={() => (arrastre.current = null)}
      >
        {canchas.map((c) => {
          const [x, y] = pos[c.id] ?? [c.planoX, c.planoY];
          const [w, h] = TAMANO[c.tipo];
          const { estado, quien } = estadoA(c);
          const vertical = !!paradas[c.id];
          return (
            <g
              key={c.id}
              style={{ cursor: esAdmin ? 'grab' : 'default' }}
              onPointerDown={(ev) => {
                if (!esAdmin) return;
                const [px, py] = punto(ev);
                arrastre.current = { id: c.id, dx: px - x, dy: py - y };
                (ev.target as Element).setPointerCapture?.(ev.pointerId);
              }}
              onDoubleClick={() => esAdmin && girar(c)}
            >
              <CanchaSvg x={x} y={y} ancho={w} alto={h} vertical={vertical} estado={estado} etiqueta={`${c.nombre} · ${c.tipo} · ${quien}`} />
            </g>
          );
        })}
      </svg>

      <Tarjeta className="lista-canchas">
        <table className="ptr-tabla">
          <thead>
            <tr>
              <th>Cancha</th><th>Tipo</th><th className="ptr-num">Precio por hora</th><th className="ptr-num">Por jugador</th><th className="ptr-num">Con luz</th><th>Formada por</th>{esAdmin && <th />}
            </tr>
          </thead>
          <tbody>
            {canchas.map((c) => (
              <tr key={c.id}>
                <td className="ptr-cond">{c.nombre}</td>
                <td>{c.tipo}</td>
                <td className="ptr-num"><Importe valor={c.precioHora} /></td>
                <td className="ptr-num ptr-suave">{porJugador(c.precioHora, c.tipo)}</td>
                <td className="ptr-num">{c.precioHoraNocturna !== null ? <Importe valor={c.precioHoraNocturna} /> : '—'}</td>
                <td className="ptr-suave">{c.componentes.map((id) => canchas.find((k) => k.id === id)?.nombre).join(' + ') || '—'}</td>
                {esAdmin && (
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <Boton variante="secundario" onClick={() => girar(c)}>{paradas[c.id] ? 'Acostar' : 'Parar'}</Boton>{' '}
                    <Boton variante="secundario" onClick={() => setEditando(c)}>Editar</Boton>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {esAdmin && <div className="acciones"><Boton variante="secundario" onClick={() => setEditando('nueva')}>Agregar cancha</Boton></div>}
      </Tarjeta>

      {editando && (
        <FormCancha
          cancha={editando === 'nueva' ? null : editando}
          canchas={canchas}
          onCerrar={() => setEditando(null)}
          onGuardado={async () => { setEditando(null); await agenda.recargar(); }}
        />
      )}
    </div>
  );
}

function FormCancha(props: { cancha: Cancha | null; canchas: Cancha[]; onCerrar: () => void; onGuardado: () => Promise<void> }) {
  const c = props.cancha;
  const [nombre, setNombre] = useState(c?.nombre ?? '');
  const [tipo, setTipo] = useState<Cancha['tipo']>(c?.tipo ?? 'F5');
  const [precio, setPrecio] = useState(String(c?.precioHora ?? ''));
  const [precioLuz, setPrecioLuz] = useState(c?.precioHoraNocturna != null ? String(c.precioHoraNocturna) : '');
  const [componentes, setComponentes] = useState<string[]>(c?.componentes ?? []);
  const [error, setError] = useState('');
  const simples = props.canchas.filter((k) => k.componentes.length === 0 && k.id !== c?.id);

  const guardar = async () => {
    const datos = { nombre, tipo, precioHora: Number(precio || 0), precioHoraNocturna: precioLuz ? Number(precioLuz) : null, componentes };
    const v = CanchaEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Datos inválidos');
    try {
      if (c) await patch(`/canchas/${c.id}`, datos);
      else await post('/canchas', datos);
      await props.onGuardado();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">{c ? `Editar ${c.nombre}` : 'Nueva cancha'}</h2>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
        <div className="formulario__fila">
          <Campo id="c-nombre" etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <label>
            <span className="ptr-etiqueta">Tipo</span>
            <select className="ptr-campo" value={tipo} onChange={(e) => setTipo(e.target.value as Cancha['tipo'])}>
              {(['F5', 'F6', 'F7', 'F9', 'F11'] as const).map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <Campo id="c-precio" etiqueta="Precio por hora" inputMode="numeric" className="ptr-led" value={precio} onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ''))} />
          <Campo id="c-luz" etiqueta="Precio con luz (opcional)" inputMode="numeric" className="ptr-led" value={precioLuz} onChange={(e) => setPrecioLuz(e.target.value.replace(/\D/g, ''))} />
        </div>
        {simples.length >= 2 && (
          <div>
            <span className="ptr-etiqueta">Cancha compuesta: se arma uniendo</span>
            <div className="chips">
              {simples.map((k) => (
                <label key={k.id} className="check">
                  <input type="checkbox" checked={componentes.includes(k.id)} onChange={(e) => setComponentes((cs) => (e.target.checked ? [...cs, k.id] : cs.filter((x) => x !== k.id)))} />
                  {k.nombre}
                </label>
              ))}
            </div>
          </div>
        )}
        {error && <div className="ptr-error" role="alert">{error}</div>}
        <div className="acciones">
          <Boton type="submit">Guardar</Boton>
          <Boton variante="secundario" onClick={props.onCerrar}>Cancelar</Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
