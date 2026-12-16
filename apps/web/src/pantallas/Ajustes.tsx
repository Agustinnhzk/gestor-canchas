import { useState } from 'react';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { Boton, Campo, Chip, Tarjeta } from '@canchas/ui';
import { PredioParche, UsuarioEntrada } from '@canchas/contracts';
import { descargar, get, patch, post, subirArchivo } from '../api';
import { FormLicencia } from './Inicio';
import { IconDownload, IconUpload, IconDatabase } from '@tabler/icons-react';
import { Sello } from '@canchas/ui';
import { fechaLarga, sumarDias } from '../util';
import { useEstado } from '../estado';
import type { FranjaNocturna, Predio, Usuario } from '../tipos';
import { leerImagen, useDatos } from '../util';

export function Ajustes() {
  const { predio } = useEstado();
  if (!predio) return null;
  return (
    <div className="pantalla">
      <h1 className="ptr-cond titulo">Ajustes del predio</h1>
      <div className="dos-columnas">
        <div className="columna">
          <DatosPredio predio={predio} />
          <WhatsApp predio={predio} />
        </div>
        <div className="columna">
          <Tarifas predio={predio} />
          <Usuarios />
          <DatosYRespaldos predio={predio} />
          <Licencia />
        </div>
      </div>
    </div>
  );
}

function useGuardar() {
  const { recargarPredio } = useEstado();
  const [estado, setEstado] = useState<{ ok?: string; error?: string }>({});
  const guardar = async (cambios: Partial<Predio>) => {
    const v = PredioParche.safeParse(cambios);
    if (!v.success) return setEstado({ error: v.error.issues[0]?.message ?? 'Datos inválidos' });
    try {
      await patch('/predio', cambios);
      await recargarPredio();
      setEstado({ ok: 'Cambios guardados' });
      setTimeout(() => setEstado({}), 2500);
    } catch (e) {
      setEstado({ error: (e as Error).message });
    }
  };
  const mensajes = (
    <>
      {estado.ok && <div className="ok" role="status">{estado.ok}</div>}
      {estado.error && <div className="ptr-error" role="alert">{estado.error}</div>}
    </>
  );
  return { guardar, mensajes, setEstado };
}

function DatosPredio({ predio }: { predio: Predio }) {
  const [nombre, setNombre] = useState(predio.nombre);
  const [subtitulo, setSubtitulo] = useState(predio.subtitulo ?? '');
  const [direccion, setDireccion] = useState(predio.direccion ?? '');
  const [caracteristica, setCaracteristica] = useState(predio.caracteristica);
  const [logo, setLogo] = useState<string | null>(predio.logo);
  const { guardar, mensajes, setEstado } = useGuardar();
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Datos del predio</h2>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void guardar({ nombre, subtitulo: subtitulo || null, direccion: direccion || null, caracteristica, logo }); }}>
        <div className="logo-editor">
          <div className="ptr-escudo-club">{logo ? <img src={logo} alt="Logo del predio" /> : <span className="ptr-suave" style={{ fontSize: 11 }}>Sin logo</span>}</div>
          <div>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              aria-label="Subir logo"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try { setLogo(await leerImagen(f)); } catch (err) { setEstado({ error: (err as Error).message }); }
              }}
            />
            {logo && <button type="button" className="enlace" onClick={() => setLogo(null)}>Quitar logo</button>}
          </div>
        </div>
        <Campo id="p-nombre" etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo id="p-sub" etiqueta="Subtítulo" placeholder="Fútbol 5 · 7" value={subtitulo} onChange={(e) => setSubtitulo(e.target.value)} />
        <Campo id="p-dir" etiqueta="Dirección (va en el link de calendario)" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
        <Campo id="p-car" etiqueta="Característica telefónica (sin 0)" inputMode="numeric" value={caracteristica} onChange={(e) => setCaracteristica(e.target.value.replace(/\D/g, ''))} />
        {mensajes}
        <div className="acciones"><Boton type="submit">Guardar</Boton></div>
      </form>
    </Tarjeta>
  );
}

function WhatsApp({ predio }: { predio: Predio }) {
  const [texto, setTexto] = useState(predio.plantillaWhatsapp);
  const { guardar, mensajes } = useGuardar();
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Mensaje de recordatorio</h2>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void guardar({ plantillaWhatsapp: texto }); }}>
        <textarea className="ptr-campo area" rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Plantilla del mensaje" />
        <div className="ptr-suave" style={{ fontSize: 12 }}>
          Variables: {'{nombre}'} {'{cuando}'} {'{hora}'} {'{cancha}'} {'{predio}'} {'{calendario}'}
        </div>
        {mensajes}
        <div className="acciones"><Boton type="submit">Guardar</Boton></div>
      </form>
    </Tarjeta>
  );
}

function Tarifas({ predio }: { predio: Predio }) {
  const [activa, setActiva] = useState(predio.tarifas.nocturnaActiva);
  const [regla, setRegla] = useState(predio.tarifas.reglaCruce);
  const [franjas, setFranjas] = useState<FranjaNocturna[]>(predio.tarifas.franjasNocturnas);
  const { guardar, mensajes } = useGuardar();
  const cambiar = (i: number, f: Partial<FranjaNocturna>) => setFranjas((fs) => fs.map((x, k) => (k === i ? { ...x, ...f } : x)));
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Tarifa nocturna</h2>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void guardar({ tarifas: { nocturnaActiva: activa, reglaCruce: regla, franjasNocturnas: franjas } }); }}>
        <div className="chips">
          <Chip activo={activa} onClick={() => setActiva(true)}>Usamos tarifa con luz</Chip>
          <Chip activo={!activa} onClick={() => setActiva(false)}>Precio único</Chip>
        </div>
        {activa && (
          <>
            <span className="ptr-etiqueta">Desde qué hora rige, según la época del año</span>
            {franjas.map((f, i) => (
              <div key={i} className="franja">
                <input className="ptr-campo" aria-label="Nombre" value={f.nombre} onChange={(e) => cambiar(i, { nombre: e.target.value })} />
                <input className="ptr-campo" aria-label="Desde (MM-DD)" placeholder="11-01" value={f.temporada.desde} onChange={(e) => cambiar(i, { temporada: { ...f.temporada, desde: e.target.value } })} />
                <input className="ptr-campo" aria-label="Hasta (MM-DD)" placeholder="02-28" value={f.temporada.hasta} onChange={(e) => cambiar(i, { temporada: { ...f.temporada, hasta: e.target.value } })} />
                <input type="time" className="ptr-campo" aria-label="Hora de corte" value={f.desde} onChange={(e) => cambiar(i, { desde: e.target.value })} />
                <button type="button" className="icono-boton" aria-label="Quitar" onClick={() => setFranjas((fs) => fs.filter((_, k) => k !== i))}><IconTrash size={18} /></button>
              </div>
            ))}
            <button type="button" className="enlace" onClick={() => setFranjas((fs) => [...fs, { nombre: 'Nueva', temporada: { desde: '01-01', hasta: '12-31' }, desde: '19:00' }])}>
              <IconPlus size={14} /> Agregar temporada
            </button>
            <span className="ptr-etiqueta">Turno que cruza la hora de corte</span>
            <div className="chips">
              <Chip activo={regla === 'prorrateo'} onClick={() => setRegla('prorrateo')}>Prorratear por minutos</Chip>
              <Chip activo={regla === 'hora-inicio'} onClick={() => setRegla('hora-inicio')}>Según la hora de inicio</Chip>
            </div>
          </>
        )}
        {mensajes}
        <div className="acciones"><Boton type="submit">Guardar</Boton></div>
      </form>
    </Tarjeta>
  );
}

function Usuarios() {
  const usuarios = useDatos(() => get<Usuario[]>('/usuarios'), []);
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<'admin' | 'empleado'>('empleado');
  const [pin, setPin] = useState('');
  const [estado, setEstado] = useState<{ ok?: string; error?: string }>({});
  const crear = async () => {
    const v = UsuarioEntrada.safeParse({ nombre, rol, pin });
    if (!v.success) return setEstado({ error: v.error.issues[0]?.message ?? 'Datos inválidos' });
    try {
      await post('/usuarios', { nombre, rol, pin });
      setNombre('');
      setPin('');
      setEstado({ ok: 'Usuario creado' });
      await usuarios.recargar();
    } catch (e) {
      setEstado({ error: (e as Error).message });
    }
  };
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Usuarios</h2>
      <table className="ptr-tabla">
        <tbody>
          {usuarios.datos?.map((u) => (
            <tr key={u.id}><td className="ptr-cond">{u.nombre}</td><td>{u.rol === 'admin' ? 'Administrador' : 'Empleado'}</td></tr>
          ))}
        </tbody>
      </table>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void crear(); }}>
        <div className="formulario__fila">
          <Campo id="u-nombre" etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <Campo id="u-pin" etiqueta="PIN (4 a 6 números)" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </div>
        <div className="chips">
          <Chip activo={rol === 'empleado'} onClick={() => setRol('empleado')}>Empleado</Chip>
          <Chip activo={rol === 'admin'} onClick={() => setRol('admin')}>Administrador</Chip>
        </div>
        {estado.ok && <div className="ok">{estado.ok}</div>}
        {estado.error && <div className="ptr-error">{estado.error}</div>}
        <div className="acciones"><Boton type="submit">Agregar usuario</Boton></div>
      </form>
    </Tarjeta>
  );
}

declare global {
  interface Window {
    /** API que expone la app de escritorio (preload de Electron). En el navegador no existe. */
    escritorio?: { elegirCarpeta: () => Promise<string | null>; abrirCarpeta: (ruta: string) => Promise<void>; version: string };
  }
}

function DatosYRespaldos({ predio }: { predio: Predio }) {
  const { salud, puede, recargarPredio } = useEstado();
  const hoy = salud?.hoy ?? '';
  const [desde, setDesde] = useState(sumarDias(hoy, -30));
  const [hasta, setHasta] = useState(hoy);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [importacion, setImportacion] = useState<{ archivo: File; nuevos: number; yaExistian: number; errores: { fila: number; motivo: string }[] } | null>(null);
  const respaldos = useDatos(() => get<{ archivo: string; bytes: number; creado: string }[]>('/respaldos').catch(() => null), []);
  const [carpeta, setCarpeta] = useState(predio.carpetaRespaldo ?? '');

  const intentar = async (fn: () => Promise<unknown>, mensaje?: string) => {
    setError('');
    setOk('');
    try {
      await fn();
      if (mensaje) setOk(mensaje);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const previsualizar = (archivo: File) =>
    intentar(async () => {
      const r = await subirArchivo<{ nuevos: number; yaExistian: number; errores: { fila: number; motivo: string }[] }>('/importar/clientes', archivo);
      setImportacion({ archivo, ...r });
    });

  if (!puede('excel')) return null;
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo"><IconDatabase size={20} /> Datos y respaldos</h2>

      <span className="ptr-etiqueta">Exportar a Excel</span>
      <div className="formulario__fila">
        <label><span className="ptr-etiqueta">Desde</span><input type="date" className="ptr-campo" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label><span className="ptr-etiqueta">Hasta</span><input type="date" className="ptr-campo" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>
      <div className="acciones" style={{ marginTop: 6 }}>
        <Boton variante="secundario" icono={<IconDownload size={16} />} onClick={() => void intentar(() => descargar('/exportar/clientes.xlsx', 'clientes.xlsx'))}>Clientes</Boton>
        <Boton variante="secundario" icono={<IconDownload size={16} />} onClick={() => void intentar(() => descargar(`/exportar/turnos.xlsx?desde=${desde}&hasta=${hasta}`, 'turnos.xlsx'))}>Turnos</Boton>
        <Boton variante="secundario" icono={<IconDownload size={16} />} onClick={() => void intentar(() => descargar(`/exportar/caja.xlsx?desde=${desde}&hasta=${hasta}`, 'caja.xlsx'))}>Caja</Boton>
      </div>

      <span className="ptr-etiqueta" style={{ marginTop: 14 }}>Importar clientes (.xlsx o .csv)</span>
      <div className="acciones" style={{ marginTop: 0 }}>
        <label className="ptr-boton ptr-boton--secundario">
          <IconUpload size={16} /> Elegir archivo
          <input type="file" accept=".xlsx,.csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void previsualizar(f); e.target.value = ''; }} />
        </label>
        <button type="button" className="enlace" onClick={() => void intentar(() => descargar('/importar/plantilla-clientes.xlsx', 'plantilla-clientes.xlsx'))}>Descargar plantilla</button>
      </div>
      {importacion && (
        <div className="aviso" style={{ flexDirection: 'column', alignItems: 'flex-start', marginTop: 8 }}>
          <div><b>{importacion.archivo.name}</b>: {importacion.nuevos} clientes nuevos · {importacion.yaExistian} ya estaban cargados · {importacion.errores.length} filas con errores</div>
          {importacion.errores.slice(0, 6).map((er) => <div key={er.fila} className="ptr-suave" style={{ fontSize: 12 }}>Fila {er.fila}: {er.motivo}</div>)}
          <div className="acciones" style={{ marginTop: 4 }}>
            <Boton disabled={!importacion.nuevos} onClick={() => void intentar(async () => {
              await subirArchivo(`/importar/clientes?confirmar=1`, importacion.archivo);
              setImportacion(null);
            }, `Se importaron ${importacion.nuevos} clientes`)}>Importar {importacion.nuevos} clientes</Boton>
            <Boton variante="secundario" onClick={() => setImportacion(null)}>Cancelar</Boton>
          </div>
        </div>
      )}

      {respaldos.datos && (
        <>
          <span className="ptr-etiqueta" style={{ marginTop: 14 }}>Respaldos automáticos (uno por día, se guardan los últimos 30)</span>
          <table className="ptr-tabla">
            <tbody>
              {respaldos.datos.slice(0, 5).map((r) => (
                <tr key={r.archivo}>
                  <td>{fechaLarga(r.creado.slice(0, 10))} {r.creado.slice(11, 16)}</td>
                  <td className="ptr-num">{(r.bytes / 1024).toFixed(0)} KB</td>
                  <td style={{ textAlign: 'right' }}><button type="button" className="enlace" onClick={() => void intentar(() => descargar(`/respaldos/${r.archivo}`, r.archivo))}>Descargar</button></td>
                </tr>
              ))}
              {respaldos.datos.length === 0 && <tr><td className="ptr-suave">Todavía no hay respaldos.</td></tr>}
            </tbody>
          </table>
          <div className="acciones">
            <Boton variante="secundario" onClick={() => void intentar(async () => { await post('/respaldos'); await respaldos.recargar(); }, 'Respaldo creado')}>Respaldar ahora</Boton>
          </div>
          <label style={{ marginTop: 10 }}>
            <span className="ptr-etiqueta">Copiar también a otra carpeta (pendrive, Google Drive)</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="ptr-campo" style={{ flex: 1 }} value={carpeta} placeholder="D:\\Respaldos" onChange={(e) => setCarpeta(e.target.value)} />
              {window.escritorio && <Boton variante="secundario" onClick={async () => { const c = await window.escritorio!.elegirCarpeta(); if (c) setCarpeta(c); }}>Elegir…</Boton>}
              <Boton variante="secundario" onClick={() => void intentar(async () => { await patch('/predio', { carpetaRespaldo: carpeta || null }); await recargarPredio(); }, 'Carpeta guardada')}>Guardar</Boton>
            </div>
          </label>
        </>
      )}
      {ok && <div className="ok" role="status">{ok}</div>}
      {error && <div className="ptr-error" role="alert">{error}</div>}
    </Tarjeta>
  );
}

function Licencia() {
  const { licencia } = useEstado();
  const [cambiar, setCambiar] = useState(false);
  if (!licencia || licencia.demo) return null;
  const l = licencia.licencia;
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Licencia</h2>
      {l && (
        <div className="detalle__sellos" style={{ marginBottom: 8 }}>
          <Sello tono="pagado">Plan {l.plan === 'pro' ? 'Pro' : 'Básico'}</Sello>
          {l.modulos.map((m) => <Sello key={m} tono="torneo" inclinado>{m === 'torneos' ? 'Torneos' : 'Caja y cantina'}</Sello>)}
          <span className="ptr-suave" style={{ fontSize: 12 }}>{l.soporte === 'mensual' ? 'Con mantenimiento' : 'Pago único'} · soporte hasta {l.soporteHasta}</span>
        </div>
      )}
      {cambiar ? <FormLicencia onListo={() => setCambiar(false)} /> : <button type="button" className="enlace" onClick={() => setCambiar(true)}>Cambiar código de licencia</button>}
    </Tarjeta>
  );
}
