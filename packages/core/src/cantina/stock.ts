/**
 * Cantina: estado del stock y armado del ticket.
 * `stock = null` significa "sin control de stock" (por ejemplo, el alquiler de pecheras).
 */

export type EstadoStock = 'sin-control' | 'ok' | 'bajo' | 'agotado';

export function estadoStock(stock: number | null, minimo: number): EstadoStock {
  if (stock === null) return 'sin-control';
  if (stock <= 0) return 'agotado';
  return stock <= minimo ? 'bajo' : 'ok';
}

export interface ProductoVenta {
  id: string;
  nombre: string;
  precio: number;
  stock: number | null;
}

export interface LineaTicket {
  productoId: string;
  concepto: string;
  cantidad: number;
  precioUnitario: number;
  monto: number;
}

export type ResultadoTicket =
  | { ok: true; lineas: LineaTicket[]; total: number }
  | { ok: false; motivo: 'producto-inexistente' | 'sin-stock' | 'cantidad-invalida'; productoId: string; disponible?: number };

/**
 * Arma el ticket de una venta: junta productos repetidos, calcula montos y
 * verifica que alcance el stock. No modifica nada.
 */
export function armarTicket(items: readonly { productoId: string; cantidad: number }[], productos: readonly ProductoVenta[]): ResultadoTicket {
  const porId = new Map(productos.map((p) => [p.id, p]));
  const cantidades = new Map<string, number>();
  for (const it of items) {
    if (!Number.isInteger(it.cantidad) || it.cantidad <= 0) return { ok: false, motivo: 'cantidad-invalida', productoId: it.productoId };
    cantidades.set(it.productoId, (cantidades.get(it.productoId) ?? 0) + it.cantidad);
  }
  const lineas: LineaTicket[] = [];
  for (const [productoId, cantidad] of cantidades) {
    const p = porId.get(productoId);
    if (!p) return { ok: false, motivo: 'producto-inexistente', productoId };
    if (p.stock !== null && p.stock < cantidad) return { ok: false, motivo: 'sin-stock', productoId, disponible: p.stock };
    lineas.push({
      productoId,
      concepto: cantidad > 1 ? `${cantidad} × ${p.nombre}` : p.nombre,
      cantidad,
      precioUnitario: p.precio,
      monto: p.precio * cantidad,
    });
  }
  return { ok: true, lineas, total: lineas.reduce((a, l) => a + l.monto, 0) };
}
