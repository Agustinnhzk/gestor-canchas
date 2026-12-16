import { useState } from 'react';
import { IconBrandWhatsapp, IconCheck, IconHourglass, IconTrash, IconX } from '@tabler/icons-react';
import { EsperaEntrada } from '@canchas/contracts';
import { Boton, Campo, Chip, Sello, Tarjeta } from '@canchas/ui';
import { get, post } from '../../api';
import type { Cancha, PedidoEspera } from '../../tipos';
import { fechaLarga, finTurno, telefono } from '../../util';

export interface PrefijoEspera {
  canchaId?: string;
  inicio: string;
  duracionMin: number;
  nombre?: string;
  telefono?: string;
}

/**
 * Lista de espera del día: gente que quería un horario que estaba ocupado.
 * Cuando se cancela un turno, el pedido muestra "¡Hay lugar!" y se le avisa por WhatsApp.
 */
export function PanelEspera(props: {
  fecha: string;
  lista: PedidoEspera[];
  canchas: Cancha[];
  prefijo?: PrefijoEspera | undefined;
  onCerrar: () => void;
  onCambio: () => Promise<void>;
  onReservar: (canchaId: string, inicio: string) => void;
}) {
  const [agregando, setAgregando] = useState(!!props.prefijo);
  const [error, setError] = useState('');

  const accion = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      await props.onCambio();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const avisar = (p: PedidoEspera) =>
    accion(async () => {
      const r = await get<{ link: string }>(`/espera/${p.id}/whatsapp`);
      window.open(r.link, '_blank', 'noopener');
      await post(`/espera/${p.id}/estado`, { estado: 'avisado' });
    });

  return (
    <Tarjeta lateral reflector className="panel">
      <div className="panel__cabecera">
        <h2 className="ptr-cond panel__titulo"><IconHourglass size={20} /> Lista de espera · {fechaLarga(props.fecha)}</h2>
        <button type="button" className="icono-boton" aria-label="Cerrar" onClick={props.onCerrar}><IconX /></button>
      </div>

      {props.lista.length === 0 && !agregando && <p className="ptr-suave">No hay nadie esperando para este día.</p>}
      {props.lista.length > 0 && (
        <table className="ptr-tabla">
          <tbody>
            {props.lista.map((p) => (
              <tr key={p.id}>
                <td className="ptr-cond">{p.inicio}–{finTurno(p.inicio, p.duracionMin)}</td>
                <td>{p.cancha ?? (p.tipoCancha ? `Cualquier ${p.tipoCancha}` : 'Cualquier cancha')}</td>
                <td>
                  {p.nombre}
                  <div className="ptr-suave" style={{ fontSize: 12 }}>{telefono(p.telefono)}{p.notas ? ` · ${p.notas}` : ''}</div>
                </td>
                <td>
                  {p.canchasLibres.length ? (
                    <Sello tono="libre" inclinado>¡Hay lugar! {p.canchasLibres.map((c) => c.nombre).join(', ')}</Sello>
                  ) : (
                    <Sello tono="reservada">Ocupado</Sello>
                  )}
                  {p.estado === 'avisado' && <> <Sello tono="pendiente">Avisado</Sello></>}
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {p.canchasLibres.length > 0 && (
                    <>
                      <Boton icono={<IconBrandWhatsapp size={16} />} onClick={() => void avisar(p)}>Avisar</Boton>{' '}
                      <Boton variante="secundario" icono={<IconCheck size={16} />} onClick={() => {
                        void post(`/espera/${p.id}/estado`, { estado: 'resuelto' }).then(() => props.onReservar(p.canchasLibres[0]!.id, p.inicio));
                      }}>Reservar</Boton>{' '}
                    </>
                  )}
                  <button type="button" className="icono-boton" aria-label="Quitar de la lista" title="Quitar de la lista" onClick={() => void accion(() => post(`/espera/${p.id}/estado`, { estado: 'descartado' }))}>
                    <IconTrash size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {agregando ? (
        <FormEspera
          fecha={props.fecha}
          canchas={props.canchas}
          prefijo={props.prefijo}
          onCancelar={() => setAgregando(false)}
          onListo={async () => {
            setAgregando(false);
            await props.onCambio();
          }}
        />
      ) : (
        <div className="acciones"><Boton variante="secundario" onClick={() => setAgregando(true)}>Anotar a alguien</Boton></div>
      )}
      {error && <div className="ptr-error" role="alert">{error}</div>}
    </Tarjeta>
  );
}

function FormEspera(props: { fecha: string; canchas: Cancha[]; prefijo?: PrefijoEspera | undefined; onCancelar: () => void; onListo: () => Promise<void> }) {
  const tipos = [...new Set(props.canchas.map((c) => c.tipo))];
  const [donde, setDonde] = useState(props.prefijo?.canchaId ?? `tipo:${tipos[0] ?? 'F5'}`);
  const [inicio, setInicio] = useState(props.prefijo?.inicio ?? '20:00');
  const [duracion, setDuracion] = useState(props.prefijo?.duracionMin ?? 60);
  const [nombre, setNombre] = useState(props.prefijo?.nombre ?? '');
  const [tel, setTel] = useState(props.prefijo?.telefono ?? '');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState('');

  const enviar = async () => {
    const datos = {
      fecha: props.fecha,
      inicio,
      duracionMin: duracion,
      ...(donde.startsWith('tipo:') ? { tipoCancha: donde.slice(5) } : { canchaId: donde }),
      nombre,
      telefono: tel,
      ...(notas ? { notas } : {}),
    };
    const v = EsperaEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Datos inválidos');
    try {
      await post('/espera', datos);
      await props.onListo();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const horas = Array.from({ length: 36 }, (_, k) => `${String(8 + Math.floor(k / 2)).padStart(2, '0')}:${k % 2 ? '30' : '00'}`).filter((h) => h < '24:00');

  return (
    <form className="formulario" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
      <div className="formulario__fila">
        <label>
          <span className="ptr-etiqueta">Cancha</span>
          <select className="ptr-campo" value={donde} onChange={(e) => setDonde(e.target.value)}>
            {tipos.map((t) => <option key={t} value={`tipo:${t}`}>Cualquier {t}</option>)}
            {props.canchas.map((c) => <option key={c.id} value={c.id}>{c.nombre} ({c.tipo})</option>)}
          </select>
        </label>
        <label>
          <span className="ptr-etiqueta">Hora</span>
          <select className="ptr-campo" value={inicio} onChange={(e) => setInicio(e.target.value)}>
            {horas.map((h) => <option key={h}>{h}</option>)}
          </select>
        </label>
        <div>
          <span className="ptr-etiqueta">Duración</span>
          <div className="chips">
            {[60, 90, 120].map((d) => <Chip key={d} activo={duracion === d} onClick={() => setDuracion(d)}>{d} min</Chip>)}
          </div>
        </div>
      </div>
      <div className="formulario__fila">
        <Campo id="esp-tel" etiqueta="Teléfono" inputMode="tel" placeholder="0341 15 555-1234" value={tel} onChange={(e) => setTel(e.target.value)} />
        <Campo id="esp-nombre" etiqueta="Nombre" placeholder="Nicolás Fernández" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo id="esp-notas" etiqueta="Notas (opcional)" placeholder="Le sirve hasta las 22" value={notas} onChange={(e) => setNotas(e.target.value)} />
      </div>
      {error && <div className="ptr-error" role="alert">{error}</div>}
      <div className="acciones">
        <Boton type="submit">Anotar en la lista</Boton>
        <Boton variante="secundario" onClick={props.onCancelar}>Cancelar</Boton>
      </div>
    </form>
  );
}
