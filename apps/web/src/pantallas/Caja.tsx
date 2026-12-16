import { useState } from 'react';
import { IconBuildingBank, IconCash, IconCreditCard, IconQrcode } from '@tabler/icons-react';
import { Boton, Campo, Chip, Importe, Sello, Tarjeta } from '@canchas/ui';
import { VentaEntrada } from '@canchas/contracts';
import { get, post } from '../api';
import { useEstado } from '../estado';
import type { Caja as TCaja, Usuario } from '../tipos';
import { MEDIOS, fechaLarga, pesos, useDatos } from '../util';
import { AdminProductos, MostradorCantina, ResumenDelDia } from './caja/Cantina';

const ICONO = { efectivo: IconCash, transferencia: IconBuildingBank, 'mercado-pago': IconQrcode, tarjeta: IconCreditCard };

export function Caja() {
  const { usuario, salud, puede } = useEstado();
  const esAdmin = usuario?.rol === 'admin';
  const conCantina = puede('cantina');
  const [vista, setVista] = useState<'caja' | 'cantina' | 'productos'>('caja');
  const [fecha, setFecha] = useState(salud?.hoy ?? '');
  const [quien, setQuien] = useState('');
  const usuarios = useDatos(() => (esAdmin ? get<Usuario[]>('/usuarios') : Promise.resolve([])), [esAdmin]);
  const caja = useDatos(() => get<TCaja>(`/caja?fecha=${fecha}${quien ? `&usuarioId=${quien}` : ''}`), [fecha, quien]);
  const [anulando, setAnulando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [contado, setContado] = useState('');

  const anular = async (id: string) => {
    try {
      await post(`/pagos/${id}/anular`, { motivo });
      setAnulando(null);
      setMotivo('');
      await caja.recargar();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const c = caja.datos;
  const diferencia = contado && c ? Number(contado) - c.totales.efectivo : null;
  const titulo = esAdmin ? (quien ? `Caja de ${usuarios.datos?.find((u) => u.id === quien)?.nombre ?? ''}` : 'Caja de todos') : `Caja de ${usuario?.nombre}`;

  return (
    <div className="pantalla">
      <div className="titulo-fila">
        <h1 className="ptr-cond titulo">{titulo} · {fecha ? fechaLarga(fecha) : ''}</h1>
        <input type="date" className="ptr-campo" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} aria-label="Fecha" />
        {esAdmin && (
          <select className="ptr-campo" value={quien} onChange={(e) => setQuien(e.target.value)} aria-label="Empleado">
            <option value="">Todos</option>
            {usuarios.datos?.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        )}
      </div>

      {conCantina && (
        <div className="chips" role="tablist" aria-label="Secciones de caja" style={{ marginBottom: 14 }}>
          <Chip activo={vista === 'caja'} onClick={() => setVista('caja')}>Movimientos</Chip>
          {fecha === salud?.hoy && <Chip activo={vista === 'cantina'} onClick={() => setVista('cantina')}>Cantina</Chip>}
          {esAdmin && <Chip activo={vista === 'productos'} onClick={() => setVista('productos')}>Productos y stock</Chip>}
        </div>
      )}

      {conCantina && vista === 'cantina' && fecha === salud?.hoy && <MostradorCantina onVenta={caja.recargar} />}
      {conCantina && vista === 'productos' && esAdmin && <AdminProductos />}

      {c && vista === 'caja' && (
        <>
          <div className="totales">
            {MEDIOS.map((m) => {
              const Icono = ICONO[m.id];
              return (
                <Tarjeta key={m.id} costura reflector className="total">
                  <span className="ptr-suave"><Icono size={16} /> {m.etiqueta}</span>
                  <Importe valor={c.totales[m.id]} className="total__monto" />
                </Tarjeta>
              );
            })}
            <Tarjeta acento costura reflector className="total">
              <span className="ptr-suave">Total del día</span>
              <Importe valor={c.total} className="total__monto" />
            </Tarjeta>
          </div>

          <div className="dos-columnas">
            <Tarjeta className="movimientos">
              <table className="ptr-tabla">
                <thead>
                  <tr><th>Hora</th><th>Concepto</th><th>Medio</th>{esAdmin && !quien && <th>Cobró</th>}<th className="ptr-num">Monto</th><th /></tr>
                </thead>
                <tbody>
                  {c.movimientos.length === 0 && (
                    <tr><td colSpan={6} className="ptr-suave">Todavía no hay movimientos en este día.</td></tr>
                  )}
                  {c.movimientos.map((m) => (
                    <tr key={m.id} className={m.anulado ? 'anulado' : ''}>
                      <td className="ptr-led">{m.hora}</td>
                      <td>
                        {m.concepto}
                        {m.anulado && <div className="ptr-suave" style={{ fontSize: 12 }}>Anulado: {m.motivoAnulacion}</div>}
                      </td>
                      <td>{MEDIOS.find((x) => x.id === m.medio)?.etiqueta ?? m.medio}</td>
                      {esAdmin && !quien && <td>{m.usuario}</td>}
                      <td className="ptr-num">{pesos(m.monto)}</td>
                      <td style={{ textAlign: 'right' }}>
                        {m.anulado ? (
                          <Sello tono="perdido">Anulado</Sello>
                        ) : anulando === m.id ? (
                          <form className="anular" onSubmit={(e) => { e.preventDefault(); void anular(m.id); }}>
                            <input className="ptr-campo" placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
                            <Boton type="submit" variante="secundario">Anular</Boton>
                          </form>
                        ) : (
                          (esAdmin || (m.usuarioId === usuario?.id && fecha === salud?.hoy)) && (
                            <button type="button" className="enlace" onClick={() => { setAnulando(m.id); setError(''); }}>Anular</button>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {error && <div className="ptr-error">{error}</div>}
            </Tarjeta>

            <div className="columna">
              {fecha === salud?.hoy && <FormVenta onListo={caja.recargar} />}
              {conCantina && <ResumenDelDia fecha={fecha} version={c} />}
              <Tarjeta lateral className="panel">
                <h2 className="ptr-cond panel__titulo">Arqueo de efectivo</h2>
                <Campo id="contado" etiqueta="Efectivo contado en caja" inputMode="numeric" className="ptr-led" placeholder="0" value={contado} onChange={(e) => setContado(e.target.value.replace(/\D/g, ''))} />
                {diferencia !== null && (
                  <div style={{ marginTop: 8 }}>
                    {diferencia === 0 ? (
                      <Sello tono="pagado">Sin diferencias</Sello>
                    ) : (
                      <>
                        <Sello tono="pendiente" inclinado>{diferencia > 0 ? 'Sobrante' : 'Faltante'}</Sello> <Importe valor={Math.abs(diferencia)} />
                      </>
                    )}
                    <div className="ptr-suave" style={{ fontSize: 12, marginTop: 4 }}>Según el sistema: {pesos(c.totales.efectivo)} en efectivo</div>
                  </div>
                )}
              </Tarjeta>
            </div>
          </div>
        </>
      )}
      {caja.error && <div className="ptr-error">{caja.error}</div>}
    </div>
  );
}

function FormVenta({ onListo }: { onListo: () => Promise<void> }) {
  const [concepto, setConcepto] = useState('');
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState('efectivo');
  const [error, setError] = useState('');
  const enviar = async () => {
    const datos = { concepto, monto: Number(monto || 0), medio };
    const v = VentaEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Datos inválidos');
    try {
      await post('/ventas', datos);
      setConcepto('');
      setMonto('');
      setError('');
      await onListo();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Venta suelta</h2>
      <p className="ptr-suave" style={{ fontSize: 13, marginTop: -4 }}>Para algo que no está en la lista de productos.</p>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <Campo id="v-concepto" etiqueta="Qué se vendió" placeholder="Gaseosas x6" value={concepto} onChange={(e) => setConcepto(e.target.value)} />
        <Campo id="v-monto" etiqueta="Monto" inputMode="numeric" className="ptr-led" placeholder="0" value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ''))} />
        <div className="chips">
          {MEDIOS.map((m) => <Chip key={m.id} activo={medio === m.id} onClick={() => setMedio(m.id)}>{m.etiqueta}</Chip>)}
        </div>
        {error && <div className="ptr-error" role="alert">{error}</div>}
        <div className="acciones"><Boton type="submit">Registrar venta</Boton></div>
      </form>
    </Tarjeta>
  );
}
