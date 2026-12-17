/** Primer inicio (instalación nueva) y activación de la licencia. */

import { useState } from 'react';
import { IconCopy, IconKey } from '@tabler/icons-react';
import { Boton, Campo, Pelota, Tarjeta } from '@canchas/ui';
import { InstalacionEntrada } from '@canchas/contracts';
import { put } from '../api';
import { useEstado } from '../estado';

export function Instalacion() {
  const { instalar } = useEstado();
  const [predio, setPredio] = useState('');
  const [caracteristica, setCaracteristica] = useState('341');
  const [nombre, setNombre] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    const datos = { predio: { nombre: predio, caracteristica }, admin: { nombre, pin } };
    const v = InstalacionEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Revisá los datos');
    if (pin !== pin2) return setError('Los dos PIN no coinciden');
    setEnviando(true);
    try {
      await instalar(datos);
    } catch (e) {
      setError((e as Error).message);
      setEnviando(false);
    }
  };

  return (
    <div className="ingreso">
      <Tarjeta acento reflector className="ingreso__caja" style={{ width: 'min(520px, 100%)' }}>
        <div className="ingreso__logo"><Pelota tamano={56} /></div>
        <h1 className="ptr-cond" style={{ fontSize: 26, textAlign: 'center', margin: '0 0 4px' }}>Bienvenido al gestor de canchas</h1>
        <p className="ptr-suave" style={{ textAlign: 'center', marginTop: 0 }}>Configuremos tu predio. Después vas a poder cambiar todo desde Ajustes.</p>
        <form className="formulario" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
          <Campo id="i-predio" etiqueta="Nombre del predio" placeholder="Complejo La Redonda" value={predio} onChange={(e) => setPredio(e.target.value)} />
          <Campo id="i-car" etiqueta="Característica telefónica (sin 0)" inputMode="numeric" value={caracteristica} onChange={(e) => setCaracteristica(e.target.value.replace(/\D/g, ''))} />
          <div className="ptr-etiqueta" style={{ marginTop: 14 }}>Tu usuario de administrador</div>
          <Campo id="i-nombre" etiqueta="Tu nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <div className="formulario__fila">
            <Campo id="i-pin" etiqueta="PIN (4 a 6 números)" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            <Campo id="i-pin2" etiqueta="Repetí el PIN" type="password" inputMode="numeric" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </div>
          {error && <div className="ptr-error" role="alert">{error}</div>}
          <div className="acciones"><Boton type="submit" variante="grande" disabled={enviando}>Empezar</Boton></div>
        </form>
      </Tarjeta>
    </div>
  );
}

/** Formulario para pegar el código de licencia (se usa en la pantalla de activación y en Ajustes). */
export function FormLicencia({ onListo }: { onListo?: () => void }) {
  const { recargarLicencia, licencia } = useEstado();
  const [codigo, setCodigo] = useState('');
  const [copiado, setCopiado] = useState(false);
  const equipo = licencia?.equipo ?? null;
  const copiar = async () => {
    if (!equipo) return;
    try {
      await navigator.clipboard.writeText(equipo);
      setCopiado(true);
    } catch {
      /* si el portapapeles no está disponible, el código igual se ve en pantalla */
    }
  };
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const activar = async () => {
    setError('');
    try {
      const r = await put<{ plan: string; modulos: string[] }>('/licencia', { codigo: codigo.trim() });
      setOk(`Licencia activada: plan ${r.plan === 'pro' ? 'Pro' : 'Básico'}${r.modulos.length ? ` + ${r.modulos.join(' y ')}` : ''}`);
      setCodigo('');
      await recargarLicencia();
      onListo?.();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <form className="formulario" onSubmit={(e) => { e.preventDefault(); void activar(); }}>
      {equipo && (
        <div className="equipo">
          <span className="ptr-etiqueta">Código de esta PC</span>
          <div className="equipo__fila">
            <b className="ptr-led equipo__codigo">{equipo}</b>
            <Boton variante="secundario" icono={<IconCopy size={16} />} onClick={() => void copiar()}>{copiado ? 'Copiado' : 'Copiar'}</Boton>
          </div>
          <p className="ptr-suave equipo__ayuda">Pasale este código a RAM: la licencia se arma para esta PC y no sirve en otra.</p>
        </div>
      )}
      <label>
        <span className="ptr-etiqueta">Código de licencia</span>
        <textarea className="ptr-campo area ptr-led" rows={3} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Pegá acá el código que te dieron al instalar" />
      </label>
      {error && <div className="ptr-error" role="alert">{error}</div>}
      {ok && <div className="ok" role="status">{ok}</div>}
      <div className="acciones"><Boton type="submit" icono={<IconKey size={18} />}>Activar</Boton></div>
    </form>
  );
}

export function Activacion() {
  const { usuario, predio, salir } = useEstado();
  return (
    <div className="ingreso">
      <Tarjeta acento reflector className="ingreso__caja" style={{ width: 'min(520px, 100%)' }}>
        <h1 className="ptr-cond" style={{ fontSize: 24, margin: '0 0 6px' }}>Activá {predio?.nombre ?? 'el sistema'}</h1>
        {usuario?.rol === 'admin' ? (
          <>
            <p className="ptr-suave">Para empezar a cargar turnos, pegá el código de licencia de tu plan.</p>
            <FormLicencia />
          </>
        ) : (
          <p>El sistema todavía no tiene una licencia activa. Pedile al administrador que la active.</p>
        )}
        <button type="button" className="enlace" onClick={() => void salir()}>Salir</button>
      </Tarjeta>
    </div>
  );
}
