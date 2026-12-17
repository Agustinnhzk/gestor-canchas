import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconBrandWhatsapp, IconCalendarEvent, IconCash, IconChevronLeft, IconChevronRight, IconHourglass, IconLock, IconPlayerPlay,
  IconQrcode, IconX,
} from '@tabler/icons-react';
import { canchasEnConflicto, horaAMinutos, minutosAHora } from '@canchas/core';
import { Boton, Campo, Chip, Importe, Pelota, Sello, Tarjeta } from '@canchas/ui';
import { ErrorApi, get, patch, post } from '../api';
import { useEstado } from '../estado';
import type { Agenda as TAgenda, Cancha, Cotizacion, PedidoEspera, Turno } from '../tipos';
import { PanelEspera, type PrefijoEspera } from './agenda/Espera';
import { MEDIOS, fechaCorta, fechaLarga, finTurno, pesos, porJugador, sumarDias, telefono, useDatos } from '../util';

const SLOT = 30; // minutos por columna

type Panel = { tipo: 'nuevo'; canchaId: string; inicio: string } | { tipo: 'turno'; id: string } | { tipo: 'recordatorios' } | { tipo: 'espera'; prefijo?: PrefijoEspera } | null;

const mensajeError = (e: unknown) => (e instanceof ErrorApi && e.codigo === 'validacion' ? e.message : (e as Error).message);

export function Agenda() {
  const { salud, predio, puede } = useEstado();
  const conEspera = puede('lista-espera');
  const hoy = salud?.hoy ?? new Date().toISOString().slice(0, 10);
  const [fecha, setFecha] = useState(hoy);
  const [semana, setSemana] = useState(hoy);
  const [panel, setPanel] = useState<Panel>(null);
  const agenda = useDatos(() => get<TAgenda>(`/agenda?fecha=${fecha}`), [fecha]);
  const resumen = useDatos(() => get<{ turnos: Turno[] }>(`/turnos?desde=${semana}&hasta=${sumarDias(semana, 6)}`), [semana, agenda.datos]);
  const espera = useDatos(() => (conEspera ? get<PedidoEspera[]>(`/espera?fecha=${fecha}`) : Promise.resolve([])), [fecha, agenda.datos, conEspera]);
  const conLugar = espera.datos?.filter((p) => p.canchasLibres.length > 0).length ?? 0;
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (panel) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [panel]);

  const elegirDia = (f: string) => {
    setFecha(f);
    setPanel(null);
  };

  const porDia = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of resumen.datos?.turnos ?? []) if (t.estado !== 'cancelado') m.set(t.fecha, (m.get(t.fecha) ?? 0) + 1);
    return m;
  }, [resumen.datos]);

  const recargar = async () => {
    await agenda.recargar();
  };

  return (
    <div className="pantalla">
      <div className="dias">
        <button type="button" className="icono-boton" aria-label="Semana anterior" onClick={() => setSemana(sumarDias(semana, -7))}>
          <IconChevronLeft />
        </button>
        <div className="dias__tira" role="tablist" aria-label="Días">
          {Array.from({ length: 7 }, (_, k) => {
            const f = sumarDias(semana, k);
            const n = porDia.get(f) ?? 0;
            return (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={f === fecha}
                className={`ptr-dia${f === fecha ? ' ptr-costura ptr-reflector' : ''}`}
                onClick={() => elegirDia(f)}
              >
                <span className="ptr-dia__detalle">
                  {fechaCorta(f).split(' ')[0]}
                  {f === hoy ? ' · hoy' : ''}
                </span>
                <span className="ptr-dia__numero">{Number(f.slice(8))}</span>
                <span className="ptr-dia__detalle">{n ? `${n} turnos` : 'libre'}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="icono-boton" aria-label="Semana siguiente" onClick={() => setSemana(sumarDias(semana, 7))}>
          <IconChevronRight />
        </button>
        <input
          type="date"
          className="ptr-campo"
          value={fecha}
          aria-label="Ir a una fecha"
          onChange={(e) => {
            if (!e.target.value) return;
            elegirDia(e.target.value);
            setSemana(e.target.value);
          }}
        />
        {fecha !== hoy && (
          <Boton variante="secundario" onClick={() => { elegirDia(hoy); setSemana(hoy); }}>
            Hoy
          </Boton>
        )}
      </div>

      <div className="titulo-fila">
        <h1 className="ptr-cond titulo">{fechaLarga(fecha)}</h1>
        {!!agenda.datos?.recordatoriosPendientes && (
          <Boton variante="secundario" icono={<IconBrandWhatsapp size={18} />} onClick={() => setPanel({ tipo: 'recordatorios' })}>
            Recordatorios pendientes: {agenda.datos.recordatoriosPendientes}
          </Boton>
        )}
        {conEspera && (
          <Boton variante="secundario" icono={<IconHourglass size={18} />} onClick={() => setPanel({ tipo: 'espera' })}>
            Lista de espera{espera.datos?.length ? `: ${espera.datos.length}` : ''}
            {conLugar > 0 && <Sello tono="libre" inclinado>¡{conLugar} con lugar!</Sello>}
          </Boton>
        )}
        <div className="leyenda">
          <Sello tono="libre">Libre</Sello>
          <Sello tono="reservada" inclinado>Reservada</Sello>
          <Sello tono="en-juego">En juego</Sello>
          <Sello tono="torneo" inclinado>Torneo</Sello>
        </div>
      </div>

      {agenda.error && <div className="ptr-error">{agenda.error}</div>}
      {agenda.datos && predio && (
        <Grilla
          agenda={agenda.datos}
          apertura={predio.aperturaDesde}
          cierre={predio.aperturaHasta}
          esHoy={fecha === hoy}
          horaActual={salud?.hora ?? '00:00'}
          seleccion={panel}
          onLibre={(canchaId, inicio) => setPanel({ tipo: 'nuevo', canchaId, inicio })}
          onTurno={(id) => setPanel({ tipo: 'turno', id })}
        />
      )}

      <div ref={panelRef}>
        {panel?.tipo === 'nuevo' && agenda.datos && (
          <PanelNuevo
            key={`${panel.canchaId}-${panel.inicio}-${fecha}`}
            fecha={fecha}
            canchas={agenda.datos.canchas}
            canchaInicial={panel.canchaId}
            inicioInicial={panel.inicio}
            duracionInicial={predio?.duracionTurnoMin ?? 60}
            onCerrar={() => setPanel(null)}
            {...(conEspera ? { onEspera: (p: PrefijoEspera) => setPanel({ tipo: 'espera', prefijo: p }) } : {})}
            onCreado={async (id) => {
              await recargar();
              setPanel({ tipo: 'turno', id });
            }}
          />
        )}
        {panel?.tipo === 'turno' && agenda.datos && (
          <PanelTurno key={panel.id} id={panel.id} canchas={agenda.datos.canchas} onCerrar={() => setPanel(null)} onCambio={recargar} />
        )}
        {panel?.tipo === 'espera' && agenda.datos && (
          <PanelEspera
            key={`espera-${fecha}-${panel.prefijo?.inicio ?? ''}`}
            fecha={fecha}
            lista={espera.datos ?? []}
            canchas={agenda.datos.canchas}
            prefijo={panel.prefijo}
            onCerrar={() => setPanel(null)}
            onCambio={espera.recargar}
            onReservar={(canchaId, inicio) => setPanel({ tipo: 'nuevo', canchaId, inicio })}
          />
        )}
        {panel?.tipo === 'recordatorios' && agenda.datos && (
          <PanelRecordatorios turnos={agenda.datos.turnos} onCerrar={() => setPanel(null)} onCambio={recargar} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Grilla: filas = canchas, columnas = medias horas. Los turnos largos ocupan varias columnas.
// ---------------------------------------------------------------------------

type Ocupacion = { clase: 'propio'; turno: Turno } | { clase: 'bloqueo'; por: string } | null;

function Grilla(props: {
  agenda: TAgenda;
  apertura: string;
  cierre: string;
  esHoy: boolean;
  horaActual: string;
  seleccion: Panel;
  onLibre: (canchaId: string, inicio: string) => void;
  onTurno: (id: string) => void;
}) {
  const { agenda } = props;
  const desde = horaAMinutos(props.apertura);
  let hasta = horaAMinutos(props.cierre);
  if (hasta <= desde) hasta += 1440;
  const slots = Math.ceil((hasta - desde) / SLOT);
  const ahora = horaAMinutos(props.horaActual);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Al abrir, mostrar desde las 17 (la franja que más se usa) o desde la hora actual.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const objetivo = Math.max(0, (Math.min(props.esHoy ? ahora - 60 : 17 * 60, hasta - 6 * 60) - desde) / SLOT);
    el.scrollLeft = objetivo * 40;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agenda.fecha]);

  const filas = useMemo(() => {
    const disp = agenda.canchas.map((c) => ({ id: c.id, nombre: c.nombre, componentes: c.componentes }));
    return agenda.canchas.map((cancha) => {
      const ocup: Ocupacion[] = Array.from({ length: slots }, () => null);
      const vecinas = canchasEnConflicto(cancha.id, disp);
      const marcar = (t: Turno, valor: Ocupacion, pisar: boolean) => {
        const ini = horaAMinutos(t.inicio);
        for (let m = ini; m < ini + t.duracionMin; m += SLOT) {
          const s = Math.floor((m - desde) / SLOT);
          if (s >= 0 && s < slots && (pisar || ocup[s] === null)) ocup[s] = valor;
        }
      };
      for (const t of agenda.turnos) {
        if (t.canchaId !== cancha.id && vecinas.has(t.canchaId)) marcar(t, { clase: 'bloqueo', por: t.cancha }, false);
      }
      for (const t of agenda.turnos) if (t.canchaId === cancha.id) marcar(t, { clase: 'propio', turno: t }, true);
      return { cancha, ocup };
    });
  }, [agenda, slots, desde]);

  const celdas: ReactElement[] = [];
  filas.forEach(({ cancha, ocup }, fila) => {
    const r = fila + 2;
    celdas.push(
      <div key={`n-${cancha.id}`} className="grilla__cancha" style={{ gridRow: r, gridColumn: 1 }}>
        <span className="grilla__tipo">{cancha.tipo}</span>
        <span className="grilla__nombre">{cancha.nombre}</span>
      </div>,
    );
    let s = 0;
    while (s < slots) {
      const o = ocup[s] ?? null;
      let span = 1;
      while (s + span < slots && igual(ocup[s + span] ?? null, o)) span++;
      const col = s + 2;
      const minuto = desde + s * SLOT;
      const hora = minutosAHora(minuto);
      if (o?.clase === 'propio') {
        const t = o.turno;
        const estado = t.tipo !== 'turno' ? 'torneo' : t.estado === 'reservado' ? 'reservada' : t.estado === 'en-juego' ? 'en-juego' : t.estado;
        const activo = props.seleccion?.tipo === 'turno' && props.seleccion.id === t.id;
        celdas.push(
          <button
            key={`t-${t.id}-${s}`}
            type="button"
            className={`ptr-celda grilla__turno${estado === 'reservada' || estado === 'en-juego' ? ' ptr-costura' : ''}${estado === 'en-juego' ? ' ptr-reflector' : ''}${activo ? ' activo' : ''}`}
            data-estado={estado}
            style={{ gridRow: r, gridColumn: `${col} / span ${span}` }}
            onClick={() => props.onTurno(t.id)}
            title={`${t.clienteNombre ?? t.etiqueta ?? ''} · ${t.inicio} a ${finTurno(t.inicio, t.duracionMin)}`}
          >
            {t.estado === 'en-juego' && <Pelota tamano={14} />}
            <span className="grilla__texto">{t.clienteNombre?.split(' ').slice(-1)[0] ?? t.etiqueta}</span>
            {t.tipo === 'turno' && t.saldo > 0 && t.estado !== 'ausente' && <span className="grilla__saldo" title={`Debe ${pesos(t.saldo)}`} />}
          </button>,
        );
      } else if (o?.clase === 'bloqueo') {
        celdas.push(
          <div key={`b-${cancha.id}-${s}`} className="ptr-celda grilla__bloqueo" style={{ gridRow: r, gridColumn: `${col} / span ${span}` }} title={`Ocupada por ${o.por}`}>
            <IconLock size={13} /> {span > 1 ? o.por : ''}
          </div>,
        );
      } else {
        // Libre: una celda por media hora.
        for (let k = 0; k < span; k++) {
          const m = minuto + k * SLOT;
          const h = minutosAHora(m);
          const pasado = props.esHoy && m + SLOT <= ahora;
          celdas.push(
            <button
              key={`l-${cancha.id}-${s + k}`}
              type="button"
              className={`ptr-celda grilla__libre${m % 60 === 0 ? ' en-punto' : ''}${pasado ? ' pasado' : ''}`}
              data-estado="libre"
              style={{ gridRow: r, gridColumn: col + k }}
              disabled={pasado}
              aria-label={`Reservar ${cancha.nombre} a las ${h}`}
              onClick={() => props.onLibre(cancha.id, h)}
            >
              {m % 60 === 0 && !pasado ? '+' : ''}
            </button>,
          );
        }
      }
      void hora;
      s += span;
    }
  });

  const lineaAhora = props.esHoy && ahora >= desde && ahora < hasta ? ((ahora - desde) / SLOT) * 40 : null;

  return (
    <div className="grilla-scroll" ref={scrollRef}>
      <div className="ptr-grilla grilla" style={{ gridTemplateColumns: `130px repeat(${slots}, 38px)` }}>
        <div className="grilla__esquina" style={{ gridRow: 1, gridColumn: 1 }} />
        {Array.from({ length: slots }, (_, s) => {
          const m = desde + s * SLOT;
          return m % 60 === 0 ? (
            <div key={`h-${s}`} className="ptr-grilla__hora" style={{ gridRow: 1, gridColumn: `${s + 2} / span 2` }}>
              {minutosAHora(m)}
            </div>
          ) : null;
        })}
        {celdas}
        {lineaAhora !== null && <div className="grilla__ahora" style={{ left: 130 + 4 + lineaAhora }} aria-hidden />}
      </div>
    </div>
  );
}

function igual(a: Ocupacion, b: Ocupacion) {
  if (a === null || b === null) return a === b;
  if (a.clase === 'propio' && b.clase === 'propio') return a.turno.id === b.turno.id;
  if (a.clase === 'bloqueo' && b.clase === 'bloqueo') return a.por === b.por;
  return false;
}

// ---------------------------------------------------------------------------
// Nuevo turno
// ---------------------------------------------------------------------------

function opcionesHora(desde = '08:00') {
  const lista: string[] = [];
  for (let m = horaAMinutos(desde); m < 24 * 60; m += SLOT) lista.push(minutosAHora(m));
  return lista;
}

function PanelNuevo(props: {
  fecha: string;
  canchas: Cancha[];
  canchaInicial: string;
  inicioInicial: string;
  duracionInicial: number;
  onCerrar: () => void;
  onCreado: (id: string) => void;
  /** Si el horario está ocupado, ofrece anotar al cliente en la lista de espera. */
  onEspera?: (p: PrefijoEspera) => void;
}) {
  const [canchaId, setCanchaId] = useState(props.canchaInicial);
  const [inicio, setInicio] = useState(props.inicioInicial);
  const [duracion, setDuracion] = useState(props.duracionInicial);
  const [tipo, setTipo] = useState<'turno' | 'escuelita' | 'torneo' | 'bloqueo'>('turno');
  const [tel, setTel] = useState('');
  const [nombre, setNombre] = useState('');
  const [etiqueta, setEtiqueta] = useState('');
  const [precioEspecial, setPrecioEspecial] = useState('');
  const [notas, setNotas] = useState('');
  const [conocido, setConocido] = useState<{ nombre: string; ausencias: number } | null>(null);
  const [cot, setCot] = useState<Cotizacion | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const telRef = useRef<HTMLInputElement>(null);

  useEffect(() => telRef.current?.focus(), []);

  useEffect(() => {
    if (tipo !== 'turno') return setCot(null);
    const id = setTimeout(() => {
      get<Cotizacion>(`/cotizacion?canchaId=${canchaId}&fecha=${props.fecha}&inicio=${inicio}&duracionMin=${duracion}`)
        .then(setCot)
        .catch(() => setCot(null));
    }, 150);
    return () => clearTimeout(id);
  }, [canchaId, inicio, duracion, tipo, props.fecha]);

  // Autocompletar: con el teléfono aparece el cliente y sus ausencias.
  useEffect(() => {
    const digitos = tel.replace(/\D/g, '');
    if (digitos.length < 7) return setConocido(null);
    const id = setTimeout(() => {
      get<{ nombre: string; ausencias: number }>(`/clientes/telefono/${encodeURIComponent(tel)}`)
        .then((c) => {
          setConocido(c);
          setNombre(c.nombre);
        })
        .catch(() => setConocido(null));
    }, 350);
    return () => clearTimeout(id);
  }, [tel]);

  const enviar = async () => {
    setError('');
    setEnviando(true);
    try {
      const cuerpo =
        tipo === 'turno'
          ? { canchaId, fecha: props.fecha, inicio, duracionMin: duracion, tipo, cliente: { telefono: tel, nombre }, ...(notas ? { notas } : {}) }
          : { canchaId, fecha: props.fecha, inicio, duracionMin: duracion, tipo, etiqueta, ...(precioEspecial ? { precio: Number(precioEspecial) } : {}), ...(notas ? { notas } : {}) };
      const t = await post<Turno>('/turnos', cuerpo);
      props.onCreado(t.id);
    } catch (e) {
      setError(mensajeError(e));
      setOcupado(e instanceof ErrorApi && e.codigo === 'ocupado');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Tarjeta lateral reflector className="panel">
      <div className="panel__cabecera">
        <h2 className="ptr-cond panel__titulo">
          <IconCalendarEvent size={20} /> Nuevo turno · {fechaLarga(props.fecha)}
        </h2>
        <button type="button" className="icono-boton" aria-label="Cerrar" onClick={props.onCerrar}>
          <IconX />
        </button>
      </div>
      <form
        className="formulario"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
      >
        <div className="formulario__fila">
          <label>
            <span className="ptr-etiqueta">Cancha</span>
            <select className="ptr-campo" value={canchaId} onChange={(e) => setCanchaId(e.target.value)}>
              {props.canchas.map((c) => (
                <option key={c.id} value={c.id}>{c.nombre} ({c.tipo})</option>
              ))}
            </select>
          </label>
          <label>
            <span className="ptr-etiqueta">Hora</span>
            <select className="ptr-campo" value={inicio} onChange={(e) => setInicio(e.target.value)}>
              {opcionesHora().map((h) => <option key={h}>{h}</option>)}
            </select>
          </label>
          <label>
            <span className="ptr-etiqueta">Duración</span>
            <select className="ptr-campo" value={duracion} onChange={(e) => setDuracion(Number(e.target.value))}>
              {[60, 90, 120, 180].map((d) => <option key={d} value={d}>{d} min</option>)}
            </select>
          </label>
          <div>
            <span className="ptr-etiqueta">Tipo</span>
            <div className="chips">
              {(['turno', 'escuelita', 'torneo', 'bloqueo'] as const).map((t) => (
                <Chip key={t} activo={tipo === t} onClick={() => setTipo(t)}>
                  {{ turno: 'Turno', escuelita: 'Escuelita', torneo: 'Torneo', bloqueo: 'Bloqueo' }[t]}
                </Chip>
              ))}
            </div>
          </div>
        </div>

        {tipo === 'turno' ? (
          <div className="formulario__fila">
            <Campo ref={telRef} id="tel" etiqueta="Teléfono" placeholder="0341 15 555-1234" value={tel} inputMode="tel" onChange={(e) => setTel(e.target.value)} />
            <Campo id="nombre" etiqueta="Nombre y apellido" placeholder="Pablo Ruiz" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <div className="cotizacion">
              <span className="ptr-etiqueta">Precio</span>
              <div className="cotizacion__fila">
                <Importe valor={cot?.total ?? 0} className="cotizacion__monto" />
                {!!cot?.total && <span className="cotizacion__cu">{porJugador(cot.total, props.canchas.find((c) => c.id === canchaId)?.tipo ?? '')}</span>}
              </div>
              <span className="ptr-suave" style={{ fontSize: 12 }}>{cot?.detalle}</span>
            </div>
          </div>
        ) : (
          <div className="formulario__fila">
            <Campo id="etiqueta" etiqueta={tipo === 'bloqueo' ? 'Motivo' : 'Nombre'} placeholder={tipo === 'escuelita' ? 'Escuelita Los Pibes' : tipo === 'torneo' ? 'Liga de verano' : 'Mantenimiento'} value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} />
            {tipo !== 'bloqueo' && (
              <Campo id="precio" etiqueta="Precio (opcional)" inputMode="numeric" placeholder="0" value={precioEspecial} onChange={(e) => setPrecioEspecial(e.target.value.replace(/\D/g, ''))} />
            )}
          </div>
        )}

        {conocido && tipo === 'turno' && (
          <div className="aviso">
            Cliente conocido: <b>{conocido.nombre}</b>
            {conocido.ausencias > 0 && (
              <> · <Sello tono="pendiente">Faltó {conocido.ausencias} {conocido.ausencias === 1 ? 'vez' : 'veces'} sin avisar</Sello></>
            )}
          </div>
        )}

        <Campo id="notas" etiqueta="Notas (opcional)" placeholder="Traen pelota propia" value={notas} onChange={(e) => setNotas(e.target.value)} />
        {error && <div className="ptr-error" role="alert">{error}</div>}
        <div className="acciones">
          <Boton type="submit" disabled={enviando}>Reservar</Boton>
          {ocupado && tipo === 'turno' && props.onEspera && (
            <Boton variante="secundario" icono={<IconHourglass size={16} />} onClick={() => props.onEspera!({ canchaId, inicio, duracionMin: duracion, nombre, telefono: tel })}>
              Anotar en lista de espera
            </Boton>
          )}
          <Boton variante="secundario" onClick={props.onCerrar}>Cancelar</Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------------
// Detalle de un turno: WhatsApp, cobro, estado y mover
// ---------------------------------------------------------------------------

function PanelTurno(props: { id: string; canchas: Cancha[]; onCerrar: () => void; onCambio: () => Promise<void> }) {
  const { puede, salud } = useEstado();
  const turno = useDatos(() => get<Turno>(`/turnos/${props.id}`), [props.id]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [modo, setModo] = useState<'ver' | 'cobrar' | 'mover'>('ver');
  const t = turno.datos;

  const accion = async (fn: () => Promise<unknown>, ok?: string) => {
    setError('');
    setAviso('');
    try {
      await fn();
      await Promise.all([turno.recargar(), props.onCambio()]);
      if (ok) setAviso(ok);
      setModo('ver');
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  const whatsapp = () =>
    accion(async () => {
      const r = await get<{ link: string }>(`/turnos/${props.id}/whatsapp`);
      window.open(r.link, '_blank', 'noopener');
      await post(`/turnos/${props.id}/recordatorio`);
    }, 'Recordatorio marcado como enviado');

  const estado = (e: 'en-juego' | 'finalizado' | 'cancelado' | 'ausente') => {
    if (e === 'cancelado' && !window.confirm('¿Cancelar el turno? La cancha queda libre.')) return;
    void accion(() => post(`/turnos/${props.id}/estado`, { estado: e }));
  };

  if (!t) return turno.error ? <div className="ptr-error">{turno.error}</div> : null;
  const esCliente = t.tipo === 'turno';
  const editable = t.estado === 'reservado';

  return (
    <Tarjeta lateral reflector className="panel">
      <div className="panel__cabecera">
        <h2 className="ptr-cond panel__titulo">
          {t.cancha} · {fechaLarga(t.fecha)} · {t.inicio} a {finTurno(t.inicio, t.duracionMin)}
        </h2>
        <button type="button" className="icono-boton" aria-label="Cerrar" onClick={props.onCerrar}>
          <IconX />
        </button>
      </div>

      <div className="detalle">
        <div>
          <div className="detalle__nombre ptr-cond">{t.clienteNombre ?? t.etiqueta}</div>
          {t.clienteTelefono && <div className="ptr-suave">{telefono(t.clienteTelefono)}</div>}
          {!!t.clienteAusencias && <div className="ptr-suave">Ausencias sin aviso: {t.clienteAusencias}</div>}
          {t.notas && <div className="ptr-suave">Notas: {t.notas}</div>}
        </div>
        <div className="detalle__numeros">
          <div>
            <span className="ptr-etiqueta">Precio</span><Importe valor={t.precio} />
            {t.precio > 0 && <div className="cotizacion__cu">{porJugador(t.precio, props.canchas.find((c) => c.id === t.canchaId)?.tipo ?? '')}</div>}
          </div>
          <div><span className="ptr-etiqueta">Pagado</span><Importe valor={t.pagado} /></div>
          <div><span className="ptr-etiqueta">Saldo</span><Importe valor={t.saldo} className={t.saldo > 0 ? 'debe' : ''} /></div>
        </div>
        <div className="detalle__sellos">
          <Sello tono={t.estado === 'en-juego' ? 'en-juego' : t.estado === 'reservado' ? 'reservada' : t.estado === 'cancelado' || t.estado === 'ausente' ? 'perdido' : 'empatado'}>
            {t.estado.replace('-', ' ')}
          </Sello>
          {t.precio > 0 && <Sello tono={t.saldo === 0 ? 'pagado' : 'pendiente'} inclinado>{t.saldo === 0 ? 'Pagado' : t.pagado ? 'Seña' : 'Pendiente'}</Sello>}
          {esCliente && t.recordatorioEnviado && <Sello tono="libre">Avisado</Sello>}
        </div>
      </div>

      {modo === 'ver' && (
        <div className="acciones">
          {esCliente && t.clienteTelefono && (
            <Boton icono={<IconBrandWhatsapp size={18} />} onClick={() => void whatsapp()}>
              {t.recordatorioEnviado ? 'Reenviar WhatsApp' : 'Recordar por WhatsApp'}
            </Boton>
          )}
          {t.saldo > 0 && t.estado !== 'cancelado' && (
            <Boton variante="secundario" icono={<IconCash size={18} />} onClick={() => setModo('cobrar')}>Cobrar</Boton>
          )}
          {t.estado === 'reservado' && t.fecha === salud?.hoy && (
            <Boton variante="secundario" icono={<IconPlayerPlay size={18} />} onClick={() => estado('en-juego')}>En juego</Boton>
          )}
          {(t.estado === 'reservado' || t.estado === 'en-juego') && (
            <Boton variante="secundario" onClick={() => estado('finalizado')}>Finalizar</Boton>
          )}
          {editable && <Boton variante="secundario" onClick={() => setModo('mover')}>Mover</Boton>}
          {editable && esCliente && <Boton variante="secundario" onClick={() => estado('ausente')}>No vino</Boton>}
          {(t.estado === 'reservado' || t.estado === 'en-juego') && (
            <Boton variante="secundario" onClick={() => estado('cancelado')}>Cancelar turno</Boton>
          )}
        </div>
      )}

      {modo === 'cobrar' && <FormCobro turno={t} qrPosnet={puede('qr-posnet')} onCancelar={() => setModo('ver')} onCobrar={(c) => accion(() => post(`/turnos/${t.id}/pagos`, c), 'Cobro registrado')} />}
      {modo === 'mover' && <FormMover turno={t} canchas={props.canchas} onCancelar={() => setModo('ver')} onMover={(c) => accion(() => patch(`/turnos/${t.id}`, c), 'Turno movido')} />}

      {aviso && <div className="ok" role="status">{aviso}</div>}
      {error && <div className="ptr-error" role="alert">{error}</div>}
    </Tarjeta>
  );
}

function FormCobro(props: {
  turno: Turno;
  qrPosnet: boolean;
  onCancelar: () => void;
  onCobrar: (c: { monto: number; medio: string }) => void;
}) {
  const [monto, setMonto] = useState(String(props.turno.saldo));
  const [medio, setMedio] = useState<string>('efectivo');
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); props.onCobrar({ monto: Number(monto), medio }); }}>
      <div className="formulario__fila">
        <Campo id="monto" etiqueta={`Monto (saldo ${pesos(props.turno.saldo)})`} inputMode="numeric" className="ptr-led" value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ''))} />
        <div>
          <span className="ptr-etiqueta">Medio de pago</span>
          <div className="chips">
            {MEDIOS.map((m) => <Chip key={m.id} activo={medio === m.id} onClick={() => setMedio(m.id)}>{m.etiqueta}</Chip>)}
          </div>
        </div>
      </div>
      <div className="acciones">
        <Boton type="submit">Registrar cobro</Boton>
        <Boton variante="secundario" onClick={props.onCancelar}>Volver</Boton>
        <span className="qr-posnet" title={props.qrPosnet ? 'Se activa al vincular la cuenta de Mercado Pago del predio' : 'Incluido en el plan Pro'}>
          <IconQrcode size={18} /> Cobrar con QR en el posnet
          {props.qrPosnet ? <Sello tono="torneo">Próximamente</Sello> : <Sello tono="pendiente"><IconLock size={10} /> Plan Pro</Sello>}
        </span>
      </div>
    </form>
  );
}

function FormMover(props: { turno: Turno; canchas: Cancha[]; onCancelar: () => void; onMover: (c: Record<string, unknown>) => void }) {
  const [canchaId, setCanchaId] = useState(props.turno.canchaId);
  const [fecha, setFecha] = useState(props.turno.fecha);
  const [inicio, setInicio] = useState(props.turno.inicio);
  const [duracion, setDuracion] = useState(props.turno.duracionMin);
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); props.onMover({ canchaId, fecha, inicio, duracionMin: duracion }); }}>
      <div className="formulario__fila">
        <label>
          <span className="ptr-etiqueta">Cancha</span>
          <select className="ptr-campo" value={canchaId} onChange={(e) => setCanchaId(e.target.value)}>
            {props.canchas.map((c) => <option key={c.id} value={c.id}>{c.nombre} ({c.tipo})</option>)}
          </select>
        </label>
        <label>
          <span className="ptr-etiqueta">Fecha</span>
          <input type="date" className="ptr-campo" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </label>
        <label>
          <span className="ptr-etiqueta">Hora</span>
          <select className="ptr-campo" value={inicio} onChange={(e) => setInicio(e.target.value)}>
            {opcionesHora().map((h) => <option key={h}>{h}</option>)}
          </select>
        </label>
        <label>
          <span className="ptr-etiqueta">Duración</span>
          <select className="ptr-campo" value={duracion} onChange={(e) => setDuracion(Number(e.target.value))}>
            {[60, 90, 120, 180].map((d) => <option key={d} value={d}>{d} min</option>)}
          </select>
        </label>
      </div>
      <div className="acciones">
        <Boton type="submit">Guardar cambios</Boton>
        <Boton variante="secundario" onClick={props.onCancelar}>Volver</Boton>
      </div>
    </form>
  );
}

function PanelRecordatorios(props: { turnos: Turno[]; onCerrar: () => void; onCambio: () => Promise<void> }) {
  const [error, setError] = useState('');
  const pendientes = props.turnos.filter((t) => t.tipo === 'turno' && t.estado === 'reservado' && !t.recordatorioEnviado);
  const enviar = async (t: Turno) => {
    try {
      const r = await get<{ link: string }>(`/turnos/${t.id}/whatsapp`);
      window.open(r.link, '_blank', 'noopener');
      await post(`/turnos/${t.id}/recordatorio`);
      await props.onCambio();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Tarjeta lateral reflector className="panel">
      <div className="panel__cabecera">
        <h2 className="ptr-cond panel__titulo"><IconBrandWhatsapp size={20} /> Recordatorios pendientes</h2>
        <button type="button" className="icono-boton" aria-label="Cerrar" onClick={props.onCerrar}><IconX /></button>
      </div>
      {pendientes.length === 0 ? (
        <p className="ptr-suave">Ya avisaste a todos los turnos del día.</p>
      ) : (
        <table className="ptr-tabla">
          <tbody>
            {pendientes.map((t) => (
              <tr key={t.id}>
                <td className="ptr-cond">{t.inicio}</td>
                <td>{t.cancha}</td>
                <td>{t.clienteNombre}</td>
                <td className="ptr-suave">{telefono(t.clienteTelefono)}</td>
                <td style={{ textAlign: 'right' }}>
                  <Boton icono={<IconBrandWhatsapp size={16} />} onClick={() => void enviar(t)}>Enviar</Boton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {error && <div className="ptr-error">{error}</div>}
    </Tarjeta>
  );
}
