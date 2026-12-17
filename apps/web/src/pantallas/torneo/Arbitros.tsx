/** Árbitros del torneo: la terna de cada fecha, lo que cobra cada uno y el pago (egreso de caja). */

import { useMemo, useState } from 'react';
import { IconCash, IconTrash, IconUserPlus } from '@tabler/icons-react';
import { ArbitroEntrada } from '@canchas/contracts';
import { Boton, Campo, Importe, Sello, Tarjeta } from '@canchas/ui';
import { api, patch, post, put } from '../../api';
import type { VistaTorneo } from '../../tipos';
import { MEDIOS, fechaCorta, pesos, telefono } from '../../util';

export function Arbitros({ vista, esAdmin, onCambio }: { vista: VistaTorneo; esAdmin: boolean; onCambio: () => Promise<void> }) {
  const [error, setError] = useState('');
  const [nombre, setNombre] = useState('');
  const [tel, setTel] = useState('');
  const rondas = useMemo(() => [...new Set(vista.partidos.map((p) => p.ronda))].sort((a, b) => a - b), [vista]);

  const hacer = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      await onCambio();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const agregar = () => {
    const datos = { nombre, ...(tel ? { telefono: tel } : {}) };
    const v = ArbitroEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Datos inválidos');
    void hacer(async () => {
      await post(`/torneos/${vista.torneo.id}/arbitros`, datos);
      setNombre('');
      setTel('');
    });
  };

  const totalPagado = vista.designaciones.filter((d) => d.pagado).reduce((a, d) => a + d.honorario, 0);
  const totalPendiente = vista.designaciones.filter((d) => !d.pagado).reduce((a, d) => a + d.honorario, 0);

  return (
    <div className="dos-columnas" style={{ gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 0.7fr)' }}>
      <div>
        <div className="totales" style={{ marginBottom: 12 }}>
          <Tarjeta className="total"><span className="ptr-etiqueta">Pagado a árbitros</span><Importe valor={totalPagado} /></Tarjeta>
          <Tarjeta className="total"><span className="ptr-etiqueta">Pendiente de pago</span><Importe valor={totalPendiente} className={totalPendiente ? 'debe' : ''} /></Tarjeta>
        </div>
        {rondas.map((r) => (
          <FechaArbitros key={r} vista={vista} ronda={r} esAdmin={esAdmin} onHacer={hacer} />
        ))}
        {error && <div className="ptr-error" role="alert">{error}</div>}
      </div>

      <Tarjeta lateral className="panel" style={{ marginTop: 0 }}>
        <h2 className="ptr-cond panel__titulo">Árbitros del torneo</h2>
        {vista.arbitros.length === 0 && <p className="ptr-suave">Todavía no cargaste árbitros.</p>}
        <table className="ptr-tabla">
          <tbody>
            {vista.arbitros.map((a) => (
              <tr key={a.id}>
                <td className="ptr-cond">{a.nombre}</td>
                <td className="ptr-suave">{a.telefono ? telefono(a.telefono) : ''}</td>
                {esAdmin && (
                  <td style={{ textAlign: 'right' }}>
                    <button type="button" className="icono-boton" aria-label={`Quitar a ${a.nombre}`} title="Quitar" onClick={() => void hacer(() => api('DELETE', `/arbitros/${a.id}`))}><IconTrash size={16} /></button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {esAdmin && (
          <form className="formulario" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); agregar(); }}>
            <Campo id="arb-nombre" etiqueta="Nombre" placeholder="Ricardo Benítez" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Campo id="arb-tel" etiqueta="Teléfono (opcional)" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} />
            <div className="acciones"><Boton type="submit" icono={<IconUserPlus size={16} />}>Agregar árbitro</Boton></div>
          </form>
        )}
      </Tarjeta>
    </div>
  );
}

function FechaArbitros({ vista, ronda, esAdmin, onHacer }: { vista: VistaTorneo; ronda: number; esAdmin: boolean; onHacer: (fn: () => Promise<unknown>) => Promise<void> }) {
  const ps = vista.partidos.filter((p) => p.ronda === ronda);
  const desig = vista.designaciones.filter((d) => d.ronda === ronda);
  const dia = ps.find((p) => p.fecha)?.fecha;
  const [editando, setEditando] = useState(false);
  const [pagando, setPagando] = useState<string | null>(null);

  // Borrador de la terna: árbitro → honorario. Arranca con la designación actual o la de la fecha anterior.
  const anterior = vista.designaciones.filter((d) => d.ronda === ronda - 1);
  const [borrador, setBorrador] = useState<Record<string, string>>({});
  const abrir = () => {
    const base = desig.length ? desig : anterior;
    setBorrador(Object.fromEntries(base.map((d) => [d.arbitroId, String(d.honorario)])));
    setEditando(true);
  };
  const guardar = () =>
    onHacer(async () => {
      await put(`/torneos/${vista.torneo.id}/fechas/${ronda}/arbitros`, {
        arbitros: Object.entries(borrador).map(([arbitroId, h]) => ({ arbitroId, honorario: Number(h || 0) })),
      });
      setEditando(false);
    });

  return (
    <Tarjeta className="panel" style={{ marginTop: 0, marginBottom: 10 }}>
      <div className="panel__cabecera">
        <h2 className="ptr-cond panel__titulo">{ps[0]?.nombreRonda ?? `Fecha ${ronda}`}{dia ? ` · ${fechaCorta(dia)}` : ''}</h2>
        {esAdmin && !editando && vista.arbitros.length > 0 && <Boton variante="secundario" onClick={abrir}>{desig.length ? 'Cambiar terna' : 'Designar árbitros'}</Boton>}
      </div>

      {editando ? (
        <div>
          {vista.arbitros.map((a) => {
            const elegido = a.id in borrador;
            const pagado = desig.find((d) => d.arbitroId === a.id)?.pagado;
            return (
              <div key={a.id} className="arbitro-fila">
                <label className="arbitro-fila__check">
                  <input
                    type="checkbox"
                    checked={elegido}
                    disabled={pagado}
                    onChange={(e) =>
                      setBorrador((b) => {
                        const n = { ...b };
                        if (e.target.checked) n[a.id] = Object.values(b)[0] ?? '';
                        else delete n[a.id];
                        return n;
                      })
                    }
                  />{' '}
                  {a.nombre}
                </label>
                {elegido && (
                  <input
                    className="ptr-campo ptr-led"
                    style={{ width: 110 }}
                    inputMode="numeric"
                    aria-label={`Honorario de ${a.nombre}`}
                    placeholder="$ por la fecha"
                    disabled={pagado}
                    value={borrador[a.id]}
                    onChange={(e) => setBorrador((b) => ({ ...b, [a.id]: e.target.value.replace(/\D/g, '') }))}
                  />
                )}
                {pagado && <span className="ptr-suave" style={{ fontSize: 12 }}>ya pagado</span>}
              </div>
            );
          })}
          <div className="acciones">
            <Boton onClick={() => void guardar()}>Guardar terna</Boton>
            <Boton variante="secundario" onClick={() => setEditando(false)}>Cancelar</Boton>
          </div>
        </div>
      ) : desig.length === 0 ? (
        <p className="ptr-suave">Sin árbitros designados.</p>
      ) : (
        <table className="ptr-tabla">
          <tbody>
            {desig.map((d) => (
              <tr key={d.id}>
                <td className="ptr-cond">{d.nombre}</td>
                <td className="ptr-num">{pesos(d.honorario)}</td>
                <td>{d.pagado ? <Sello tono="pagado" inclinado>Pagado</Sello> : <Sello tono="pendiente">A pagar</Sello>}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {esAdmin && !d.pagado && d.honorario > 0 &&
                    (pagando === d.id ? (
                      <span className="chips">
                        {MEDIOS.filter((m) => m.id === 'efectivo' || m.id === 'transferencia' || m.id === 'mercado-pago').map((m) => (
                          <Boton key={m.id} variante="secundario" onClick={() => void onHacer(async () => { await post(`/designaciones/${d.id}/pagar`, { medio: m.id }); setPagando(null); })}>{m.etiqueta}</Boton>
                        ))}
                        <button type="button" className="enlace" onClick={() => setPagando(null)}>Cancelar</button>
                      </span>
                    ) : (
                      <Boton variante="secundario" icono={<IconCash size={16} />} onClick={() => setPagando(d.id)}>Pagar</Boton>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Tarjeta>
  );
}

/** Ajustes del torneo que se pueden cambiar después de crearlo (solo el dueño). */
export function AjustesTorneo({ vista, onCambio }: { vista: VistaTorneo; onCambio: () => Promise<void> }) {
  const t = vista.torneo;
  const [precio, setPrecio] = useState(t.precioInscripcion ? String(t.precioInscripcion) : '');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const guardar = async (cambios: Record<string, unknown>) => {
    setError('');
    setOk('');
    try {
      await patch(`/torneos/${t.id}`, cambios);
      await onCambio();
      setOk('Guardado');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Tarjeta lateral className="panel" style={{ marginTop: 0, maxWidth: 560 }}>
      <h2 className="ptr-cond panel__titulo">Ajustes del torneo</h2>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void guardar({ precioInscripcion: Number(precio) > 0 ? Number(precio) : null }); }}>
        <span className="ptr-etiqueta">Inscripción por equipo</span>
        <div className="anular">
          <input className="ptr-campo ptr-led" inputMode="numeric" placeholder="Sin inscripción" aria-label="Precio de inscripción" value={precio} onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ''))} />
          <Boton type="submit" variante="secundario">Guardar</Boton>
        </div>
      </form>
      <span className="ptr-etiqueta" style={{ marginTop: 14 }}>Credenciales con QR</span>
      <p className="ptr-suave" style={{ fontSize: 13, marginTop: 0 }}>Para acreditar a los jugadores en cancha y que no juegue un suspendido. Debajo de cada QR va impreso un código para tipear si la cámara no lo lee.</p>
      <Boton variante={t.usarCredenciales ? 'secundario' : 'principal'} onClick={() => void guardar({ usarCredenciales: !t.usarCredenciales })}>
        {t.usarCredenciales ? 'Desactivar credenciales' : 'Activar credenciales'}
      </Boton>
      {error && <div className="ptr-error" role="alert">{error}</div>}
      {ok && <div className="ok" role="status">{ok}</div>}
    </Tarjeta>
  );
}
