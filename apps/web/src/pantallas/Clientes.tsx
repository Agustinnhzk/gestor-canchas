import { useEffect, useState } from 'react';
import { IconSearch, IconX } from '@tabler/icons-react';
import { Importe, Sello, Tarjeta } from '@canchas/ui';
import { get } from '../api';
import type { Cliente, FichaCliente } from '../tipos';
import { fechaCorta, telefono, useDatos } from '../util';

export function Clientes() {
  const [q, setQ] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [elegido, setElegido] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setBusqueda(q), 250);
    return () => clearTimeout(id);
  }, [q]);

  const lista = useDatos(() => get<Cliente[]>(`/clientes?q=${encodeURIComponent(busqueda)}`), [busqueda]);
  const ficha = useDatos(() => (elegido ? get<FichaCliente>(`/clientes/${elegido}`) : Promise.resolve(null)), [elegido]);

  return (
    <div className="pantalla">
      <div className="titulo-fila">
        <h1 className="ptr-cond titulo">Clientes</h1>
        <label className="buscador">
          <IconSearch size={18} />
          <input className="ptr-campo" placeholder="Buscar por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <div className="dos-columnas">
        <Tarjeta className="movimientos">
          <table className="ptr-tabla">
            <thead><tr><th>Nombre</th><th>Teléfono</th><th className="ptr-num">Ausencias</th></tr></thead>
            <tbody>
              {lista.datos?.map((c) => (
                <tr key={c.id} className={`fila-clic${elegido === c.id ? ' activa' : ''}`} onClick={() => setElegido(c.id)}>
                  <td className="ptr-cond">{c.nombre}</td>
                  <td>{telefono(c.telefono)}</td>
                  <td className="ptr-num">{c.ausencias > 0 ? <Sello tono="pendiente">{c.ausencias}</Sello> : '0'}</td>
                </tr>
              ))}
              {lista.datos?.length === 0 && <tr><td colSpan={3} className="ptr-suave">No hay clientes que coincidan.</td></tr>}
            </tbody>
          </table>
        </Tarjeta>
        <div className="columna">
          {ficha.datos && (
            <Tarjeta lateral reflector className="panel">
              <div className="panel__cabecera">
                <h2 className="ptr-cond panel__titulo">{ficha.datos.nombre}</h2>
                <button type="button" className="icono-boton" aria-label="Cerrar" onClick={() => setElegido(null)}><IconX /></button>
              </div>
              <div className="ptr-suave">{telefono(ficha.datos.telefono)}{ficha.datos.email ? ` · ${ficha.datos.email}` : ''}</div>
              <div className="detalle__numeros" style={{ margin: '10px 0' }}>
                <div><span className="ptr-etiqueta">Turnos</span><span className="ptr-led" style={{ fontSize: 22 }}>{ficha.datos.totalTurnos}</span></div>
                <div><span className="ptr-etiqueta">Ausencias</span><span className="ptr-led" style={{ fontSize: 22 }}>{ficha.datos.ausencias}</span></div>
              </div>
              <table className="ptr-tabla">
                <tbody>
                  {ficha.datos.historial.slice(0, 15).map((h) => (
                    <tr key={h.id}>
                      <td>{fechaCorta(h.fecha)}</td>
                      <td className="ptr-cond">{h.inicio}</td>
                      <td>{h.cancha}</td>
                      <td className="ptr-num"><Importe valor={h.precio} /></td>
                      <td>{h.estado === 'ausente' ? <Sello tono="perdido">No vino</Sello> : h.estado === 'cancelado' ? <Sello tono="empatado">Cancelado</Sello> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Tarjeta>
          )}
        </div>
      </div>
    </div>
  );
}
