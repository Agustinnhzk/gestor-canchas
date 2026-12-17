import { useState } from 'react';
import { IconLock, IconPlus, IconQrcode } from '@tabler/icons-react';
import { Boton, Sello, Tarjeta, Trofeo } from '@canchas/ui';
import { get } from '../api';
import { useEstado } from '../estado';
import type { ResumenTorneo } from '../tipos';
import { useDatos } from '../util';
import { Acreditacion } from './torneo/Acreditacion';
import { CrearTorneo } from './torneo/Crear';
import { DetalleTorneo } from './torneo/Detalle';

type Vista = { tipo: 'lista' } | { tipo: 'crear' } | { tipo: 'detalle'; id: string } | { tipo: 'acreditar' };

export function Torneo() {
  const { puede, usuario } = useEstado();
  const [vista, setVista] = useState<Vista>({ tipo: 'lista' });
  const lista = useDatos(() => (puede('torneos') ? get<ResumenTorneo[]>('/torneos') : Promise.resolve([])), [vista]);

  if (!puede('torneos')) {
    return (
      <div className="pantalla">
        <Tarjeta acento reflector className="panel aviso-modulo">
          <Trofeo tipo="copa" tamano={64} />
          <div>
            <h1 className="ptr-cond titulo">Torneos</h1>
            <p>Ligas, copas y fase de grupos con fixture por jornadas, tabla, goleadores, sanciones y acreditación con QR. Este módulo no está incluido en el plan actual del predio.</p>
            <Sello tono="pendiente"><IconLock size={10} /> Módulo Torneos</Sello>
          </div>
        </Tarjeta>
      </div>
    );
  }

  if (vista.tipo === 'crear') return <CrearTorneo onVolver={() => setVista({ tipo: 'lista' })} onCreado={(v) => setVista({ tipo: 'detalle', id: v.torneo.id })} />;
  if (vista.tipo === 'detalle') return <DetalleTorneo id={vista.id} onVolver={() => setVista({ tipo: 'lista' })} />;
  if (vista.tipo === 'acreditar')
    return (
      <div className="pantalla">
        <div className="titulo-fila"><Boton variante="secundario" onClick={() => setVista({ tipo: 'lista' })}>Torneos</Boton><h1 className="ptr-cond titulo">Acreditación</h1></div>
        <Acreditacion />
      </div>
    );

  return (
    <div className="pantalla">
      <div className="titulo-fila">
        <h1 className="ptr-cond titulo">Torneos</h1>
        {lista.datos?.some((t) => t.usarCredenciales && t.estado === 'en-curso') && (
          <Boton variante="secundario" icono={<IconQrcode size={18} />} onClick={() => setVista({ tipo: 'acreditar' })}>Acreditar jugadores</Boton>
        )}
        {usuario?.rol === 'admin' && <Boton icono={<IconPlus size={18} />} onClick={() => setVista({ tipo: 'crear' })}>Crear nuevo torneo</Boton>}
      </div>
      <div className="torneos">
        {lista.datos?.map((t) => (
          <button key={t.id} type="button" className="ptr-tarjeta ptr-costura ptr-reflector torneo-tarjeta" onClick={() => setVista({ tipo: 'detalle', id: t.id })}>
            <span style={{ color: 'var(--ptr-trofeo)' }}><Trofeo tipo={t.trofeo} tamano={48} /></span>
            <span className="ptr-cond" style={{ fontSize: 20 }}>{t.nombre}</span>
            <span className="ptr-suave">{{ liga: 'Liga', copa: 'Copa', grupos: 'Grupos + playoff' }[t.formato]} · {t.modalidad} · {t.equipos} equipos</span>
            <span className="progreso" aria-label={`${t.jugados} de ${t.partidos} partidos jugados`}><span style={{ width: `${t.partidos ? (t.jugados / t.partidos) * 100 : 0}%` }} /></span>
            <span className="ptr-suave" style={{ fontSize: 12 }}>{t.jugados} de {t.partidos} partidos</span>
            <Sello tono={t.estado === 'finalizado' ? 'pagado' : 'torneo'}>{t.estado === 'finalizado' ? 'Finalizado' : 'En curso'}</Sello>
          </button>
        ))}
        {lista.datos?.length === 0 && <p className="ptr-suave">Todavía no hay torneos. {usuario?.rol === 'admin' ? 'Creá el primero con el botón de arriba.' : ''}</p>}
      </div>
    </div>
  );
}
