import { useEffect, useState } from 'react';
import {
  IconCalendarEvent, IconCashRegister, IconLogout, IconMoon, IconSettings, IconSoccerField, IconSun, IconTrophy, IconUsers,
} from '@tabler/icons-react';
import { BotonEncabezado, EncabezadoClub, Navegacion, RaizPotrero, type ItemNav } from '@canchas/ui';
import { useEstado } from './estado';
import { BarraDemo } from './componentes/BarraDemo';
import { Agenda } from './pantallas/Agenda';
import { Ajustes } from './pantallas/Ajustes';
import { Caja } from './pantallas/Caja';
import { Canchas } from './pantallas/Canchas';
import { Clientes } from './pantallas/Clientes';
import { Ingreso } from './pantallas/Ingreso';
import { Activacion, Instalacion } from './pantallas/Inicio';
import { Torneo } from './pantallas/Torneo';
import { fechaCorta } from './util';

type Seccion = 'agenda' | 'canchas' | 'torneo' | 'caja' | 'clientes' | 'ajustes';
const SECCIONES: Seccion[] = ['agenda', 'canchas', 'torneo', 'caja', 'clientes', 'ajustes'];

const desdeHash = (): Seccion => {
  const h = location.hash.slice(1) as Seccion;
  return SECCIONES.includes(h) ? h : 'agenda';
};

export function App() {
  const { usuario, predio, salud, tema, cambiarTema, salir, instalacionPendiente, licencia } = useEstado();
  const [seccion, setSeccion] = useState<Seccion>(desdeHash);
  const [version, setVersion] = useState(0); // fuerza recarga de la pantalla tras reiniciar la demo

  useEffect(() => {
    const f = () => setSeccion(desdeHash());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  useEffect(() => {
    document.title = predio ? `${predio.nombre} · Gestor de canchas` : 'Gestor de canchas';
  }, [predio]);

  const ir = (s: Seccion) => {
    location.hash = s;
    setSeccion(s);
  };

  if (instalacionPendiente) {
    return (
      <RaizPotrero tema={tema} className="app">
        <Instalacion />
      </RaizPotrero>
    );
  }
  if (!usuario) {
    return (
      <RaizPotrero tema={tema} className="app">
        <Ingreso />
      </RaizPotrero>
    );
  }
  if (licencia && !licencia.demo && !licencia.licencia) {
    return (
      <RaizPotrero tema={tema} className="app">
        <Activacion />
      </RaizPotrero>
    );
  }

  const esAdmin = usuario.rol === 'admin';
  const items: ItemNav<Seccion>[] = [
    { id: 'agenda', etiqueta: 'Agenda', icono: <IconCalendarEvent size={18} /> },
    { id: 'canchas', etiqueta: 'Canchas', icono: <IconSoccerField size={18} /> },
    { id: 'torneo', etiqueta: 'Torneo', icono: <IconTrophy size={18} /> },
    { id: 'caja', etiqueta: 'Caja', icono: <IconCashRegister size={18} /> },
    { id: 'clientes', etiqueta: 'Clientes', icono: <IconUsers size={18} /> },
    ...(esAdmin ? [{ id: 'ajustes' as const, etiqueta: 'Ajustes', icono: <IconSettings size={18} /> }] : []),
  ];
  const actual = seccion === 'ajustes' && !esAdmin ? 'agenda' : seccion;

  return (
    <RaizPotrero tema={tema} className="app">
      <EncabezadoClub
        nombre={predio?.nombre ?? ''}
        subtitulo={predio?.subtitulo ?? undefined}
        logoUrl={predio?.logo ?? undefined}
        fecha={salud ? fechaCorta(salud.hoy) : ''}
        hora={salud?.hora ?? ''}
        acciones={
          <div className="encabezado__acciones">
            <span className="encabezado__usuario">{usuario.nombre}</span>
            <BotonEncabezado onClick={cambiarTema} aria-label={tema === 'dia' ? 'Modo noche' : 'Modo día'} title={tema === 'dia' ? 'Modo noche' : 'Modo día'}>
              {tema === 'dia' ? <IconMoon size={18} /> : <IconSun size={18} />}
            </BotonEncabezado>
            <BotonEncabezado onClick={() => void salir()} aria-label="Salir" title="Salir">
              <IconLogout size={18} />
            </BotonEncabezado>
          </div>
        }
      />
      <Navegacion items={items} activo={actual} onCambiar={ir} />
      <BarraDemo onReinicio={() => setVersion((v) => v + 1)} />
      <main key={`${actual}-${version}`} className="contenido">
        {actual === 'agenda' && <Agenda />}
        {actual === 'canchas' && <Canchas />}
        {actual === 'torneo' && <Torneo />}
        {actual === 'caja' && <Caja />}
        {actual === 'clientes' && <Clientes />}
        {actual === 'ajustes' && <Ajustes />}
      </main>
    </RaizPotrero>
  );
}
