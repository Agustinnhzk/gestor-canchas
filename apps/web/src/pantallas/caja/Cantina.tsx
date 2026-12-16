import { useMemo, useState } from 'react';
import { IconMinus, IconPlus, IconShoppingCart, IconTrash } from '@tabler/icons-react';
import { AjusteStock, ProductoEntrada } from '@canchas/contracts';
import { Boton, Campo, Chip, Importe, Sello, Tarjeta } from '@canchas/ui';
import { ErrorApi, get, patch, post } from '../../api';
import type { EstadoStock, Producto, ResumenCantina } from '../../tipos';
import { MEDIOS, pesos, useDatos } from '../../util';

const TONO_STOCK: Record<EstadoStock, 'libre' | 'pendiente' | 'perdido' | null> = { 'sin-control': null, ok: 'libre', bajo: 'pendiente', agotado: 'perdido' };
const textoStock = (p: Producto) => (p.stock === null ? '' : p.stock === 0 ? 'Agotado' : `Quedan ${p.stock}`);

function porCategoria(productos: Producto[]) {
  const m = new Map<string, Producto[]>();
  for (const p of productos) m.set(p.categoria, [...(m.get(p.categoria) ?? []), p]);
  return [...m];
}

/** Mostrador: tocar productos para armar el ticket y cobrar en un solo paso. */
export function MostradorCantina({ onVenta }: { onVenta: () => Promise<void> }) {
  const productos = useDatos(() => get<Producto[]>('/productos'), []);
  const [carrito, setCarrito] = useState<Map<string, number>>(new Map());
  const [medio, setMedio] = useState<string>('efectivo');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const lista = productos.datos ?? [];
  const lineas = useMemo(
    () => [...carrito].map(([id, cantidad]) => ({ p: lista.find((x) => x.id === id)!, cantidad })).filter((l) => l.p),
    [carrito, lista],
  );
  const total = lineas.reduce((a, l) => a + l.p.precio * l.cantidad, 0);

  const sumar = (p: Producto, n: number) => {
    setOk('');
    setCarrito((c) => {
      const m = new Map(c);
      const nueva = (m.get(p.id) ?? 0) + n;
      if (nueva <= 0) m.delete(p.id);
      else if (p.stock !== null && nueva > p.stock) {
        setError(`No hay más stock de ${p.nombre} (quedan ${p.stock})`);
        return c;
      } else m.set(p.id, nueva);
      setError('');
      return m;
    });
  };

  const cobrar = async () => {
    try {
      await post('/cantina/ventas', { medio, items: lineas.map((l) => ({ productoId: l.p.id, cantidad: l.cantidad })) });
      setCarrito(new Map());
      setOk(`Venta registrada: ${pesos(total)}`);
      await Promise.all([productos.recargar(), onVenta()]);
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : (e as Error).message);
      await productos.recargar();
    }
  };

  return (
    <div className="dos-columnas">
      <Tarjeta className="cantina">
        {lista.length === 0 && !productos.cargando && <p className="ptr-suave">Todavía no hay productos. El dueño los carga en "Productos".</p>}
        {porCategoria(lista).map(([cat, ps]) => (
          <section key={cat}>
            <h3 className="ptr-cond cantina__categoria">{cat}</h3>
            <div className="cantina__grilla">
              {ps.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`cantina__producto ptr-costura${p.estadoStock === 'agotado' ? ' agotado' : ''}`}
                  disabled={p.estadoStock === 'agotado'}
                  onClick={() => sumar(p, 1)}
                >
                  <span className="cantina__nombre">{p.nombre}</span>
                  <span className="ptr-led cantina__precio">{pesos(p.precio)}</span>
                  {TONO_STOCK[p.estadoStock] && p.estadoStock !== 'ok' ? (
                    <Sello tono={TONO_STOCK[p.estadoStock]!}>{textoStock(p)}</Sello>
                  ) : (
                    <span className="ptr-suave cantina__stock">{textoStock(p)}</span>
                  )}
                  {carrito.get(p.id) ? <span className="cantina__cuenta">{carrito.get(p.id)}</span> : null}
                </button>
              ))}
            </div>
          </section>
        ))}
      </Tarjeta>

      <Tarjeta lateral reflector className="panel">
        <h2 className="ptr-cond panel__titulo"><IconShoppingCart size={20} /> Ticket</h2>
        {lineas.length === 0 ? (
          <p className="ptr-suave">Tocá los productos para agregarlos.</p>
        ) : (
          <table className="ptr-tabla">
            <tbody>
              {lineas.map(({ p, cantidad }) => (
                <tr key={p.id}>
                  <td>{p.nombre}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="icono-boton" aria-label={`Uno menos de ${p.nombre}`} onClick={() => sumar(p, -1)}><IconMinus size={16} /></button>
                    <b className="ptr-led"> {cantidad} </b>
                    <button type="button" className="icono-boton" aria-label={`Uno más de ${p.nombre}`} onClick={() => sumar(p, 1)}><IconPlus size={16} /></button>
                  </td>
                  <td className="ptr-num">{pesos(p.precio * cantidad)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="cantina__total">
          <span className="ptr-etiqueta">Total</span>
          <Importe valor={total} className="cotizacion__monto" />
        </div>
        <div className="chips">
          {MEDIOS.map((m) => <Chip key={m.id} activo={medio === m.id} onClick={() => setMedio(m.id)}>{m.etiqueta}</Chip>)}
        </div>
        {error && <div className="ptr-error" role="alert">{error}</div>}
        {ok && <Sello tono="pagado" inclinado>{ok}</Sello>}
        <div className="acciones">
          <Boton disabled={!lineas.length} onClick={() => void cobrar()}>Cobrar {total ? pesos(total) : ''}</Boton>
          {lineas.length > 0 && <Boton variante="secundario" icono={<IconTrash size={16} />} onClick={() => setCarrito(new Map())}>Vaciar</Boton>}
        </div>
      </Tarjeta>
    </div>
  );
}

/** Lo vendido hoy por producto y lo que hay que reponer. */
export function ResumenDelDia({ fecha, version }: { fecha: string; version: unknown }) {
  const r = useDatos(() => get<ResumenCantina>(`/cantina/resumen?fecha=${fecha}`), [fecha, version]);
  if (!r.datos) return null;
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Cantina del día</h2>
      {r.datos.vendidos.length === 0 ? (
        <p className="ptr-suave">Sin ventas de cantina.</p>
      ) : (
        <table className="ptr-tabla">
          <tbody>
            {r.datos.vendidos.map((v) => (
              <tr key={v.productoId}><td>{v.nombre}</td><td className="ptr-num">{v.cantidad}</td><td className="ptr-num">{pesos(v.monto)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {r.datos.reponer.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <span className="ptr-etiqueta">Para reponer</span>
          <div className="chips">
            {r.datos.reponer.map((p) => <Sello key={p.id} tono={p.stock === 0 ? 'perdido' : 'pendiente'}>{p.nombre}: {p.stock}</Sello>)}
          </div>
        </div>
      )}
    </Tarjeta>
  );
}

/** Administración de productos (solo el dueño): precios, stock y reposición. */
export function AdminProductos() {
  const productos = useDatos(() => get<Producto[]>('/productos?todos=1'), []);
  const [error, setError] = useState('');
  const [ajustando, setAjustando] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);

  const hacer = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      setAjustando(null);
      setEditando(null);
      await productos.recargar();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="dos-columnas">
      <Tarjeta className="movimientos">
        <table className="ptr-tabla">
          <thead>
            <tr><th>Producto</th><th>Categoría</th><th className="ptr-num">Precio</th><th className="ptr-num">Stock</th><th /></tr>
          </thead>
          <tbody>
            {productos.datos?.map((p) => (
              <tr key={p.id} className={p.activo ? '' : 'anulado'}>
                <td>{p.nombre}{!p.activo && <span className="ptr-suave"> (desactivado)</span>}</td>
                <td>{p.categoria}</td>
                <td className="ptr-num">
                  {editando === p.id ? (
                    <FormPrecio p={p} onGuardar={(precio) => hacer(() => patch(`/productos/${p.id}`, { precio }))} />
                  ) : (
                    <button type="button" className="enlace" onClick={() => setEditando(p.id)}>{pesos(p.precio)}</button>
                  )}
                </td>
                <td className="ptr-num">
                  {p.stock === null ? <span className="ptr-suave">sin control</span> : TONO_STOCK[p.estadoStock] ? <Sello tono={TONO_STOCK[p.estadoStock]!}>{p.stock}</Sello> : p.stock}
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {ajustando === p.id ? (
                    <FormAjuste onGuardar={(d) => hacer(() => post(`/productos/${p.id}/stock`, d))} onCancelar={() => setAjustando(null)} />
                  ) : (
                    <>
                      {p.stock !== null && <><button type="button" className="enlace" onClick={() => setAjustando(p.id)}>Reponer / ajustar</button>{' · '}</>}
                      <button type="button" className="enlace" onClick={() => void hacer(() => patch(`/productos/${p.id}`, { controlarStock: p.stock === null }))}>
                        {p.stock === null ? 'Controlar stock' : 'Sin control'}
                      </button>{' · '}
                      <button type="button" className="enlace" onClick={() => void hacer(() => patch(`/productos/${p.id}`, { activo: !p.activo }))}>
                        {p.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {error && <div className="ptr-error" role="alert">{error}</div>}
      </Tarjeta>
      <FormProducto onCreado={productos.recargar} />
    </div>
  );
}

function FormPrecio({ p, onGuardar }: { p: Producto; onGuardar: (precio: number) => void }) {
  const [v, setV] = useState(String(p.precio));
  return (
    <form className="anular" onSubmit={(e) => { e.preventDefault(); if (Number(v) > 0) onGuardar(Number(v)); }}>
      <input className="ptr-campo ptr-led" style={{ width: 90 }} inputMode="numeric" aria-label="Precio nuevo" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} autoFocus />
      <Boton type="submit" variante="secundario">OK</Boton>
    </form>
  );
}

function FormAjuste({ onGuardar, onCancelar }: { onGuardar: (d: { cantidad: number; motivo: string }) => void; onCancelar: () => void }) {
  const [signo, setSigno] = useState<1 | -1>(1);
  const [cant, setCant] = useState('');
  const [motivo, setMotivo] = useState('Reposición');
  const [error, setError] = useState('');
  return (
    <form
      className="anular"
      onSubmit={(e) => {
        e.preventDefault();
        const d = { cantidad: signo * Number(cant || 0), motivo };
        const v = AjusteStock.safeParse(d);
        if (!v.success) return setError(v.error.issues[0]?.message ?? 'Datos inválidos');
        onGuardar(d);
      }}
    >
      <Chip activo={signo === 1} onClick={() => { setSigno(1); setMotivo('Reposición'); }}>Entra</Chip>
      <Chip activo={signo === -1} onClick={() => { setSigno(-1); setMotivo('Rotura'); }}>Sale</Chip>
      <input className="ptr-campo ptr-led" style={{ width: 70 }} inputMode="numeric" placeholder="0" aria-label="Cantidad" value={cant} onChange={(e) => setCant(e.target.value.replace(/\D/g, ''))} autoFocus />
      <input className="ptr-campo" style={{ width: 120 }} aria-label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <Boton type="submit" variante="secundario">Guardar</Boton>
      <button type="button" className="enlace" onClick={onCancelar}>Cancelar</button>
      {error && <span className="ptr-error">{error}</span>}
    </form>
  );
}

function FormProducto({ onCreado }: { onCreado: () => Promise<void> }) {
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('Bebidas');
  const [precio, setPrecio] = useState('');
  const [controla, setControla] = useState(true);
  const [stock, setStock] = useState('');
  const [minimo, setMinimo] = useState('');
  const [error, setError] = useState('');
  const enviar = async () => {
    const datos = { nombre, categoria, precio: Number(precio || 0), stock: controla ? Number(stock || 0) : null, stockMinimo: Number(minimo || 0) };
    const v = ProductoEntrada.safeParse(datos);
    if (!v.success) return setError(v.error.issues[0]?.message ?? 'Datos inválidos');
    try {
      await post('/productos', datos);
      setNombre('');
      setPrecio('');
      setStock('');
      setMinimo('');
      setError('');
      await onCreado();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Tarjeta lateral className="panel">
      <h2 className="ptr-cond panel__titulo">Producto nuevo</h2>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
        <Campo id="p-nombre" etiqueta="Nombre" placeholder="Agua 500 ml" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo id="p-categoria" etiqueta="Categoría" placeholder="Bebidas" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
        <Campo id="p-precio" etiqueta="Precio" inputMode="numeric" className="ptr-led" placeholder="0" value={precio} onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ''))} />
        <div className="chips">
          <Chip activo={controla} onClick={() => setControla(true)}>Controlar stock</Chip>
          <Chip activo={!controla} onClick={() => setControla(false)}>Sin stock (alquileres, servicios)</Chip>
        </div>
        {controla && (
          <div className="formulario__fila">
            <Campo id="p-stock" etiqueta="Stock inicial" inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ''))} />
            <Campo id="p-minimo" etiqueta="Avisar con menos de" inputMode="numeric" value={minimo} onChange={(e) => setMinimo(e.target.value.replace(/\D/g, ''))} />
          </div>
        )}
        {error && <div className="ptr-error" role="alert">{error}</div>}
        <div className="acciones"><Boton type="submit">Agregar</Boton></div>
      </form>
    </Tarjeta>
  );
}
