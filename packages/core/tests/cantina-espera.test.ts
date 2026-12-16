import { describe, expect, it } from 'vitest';
import { armarTicket, canchasLibres, estadoStock, type CanchaDisponibilidad, type Ocupacion } from '../src/index.js';

describe('stock de la cantina', () => {
  it('estados', () => {
    expect(estadoStock(null, 5)).toBe('sin-control');
    expect(estadoStock(0, 5)).toBe('agotado');
    expect(estadoStock(5, 5)).toBe('bajo');
    expect(estadoStock(12, 5)).toBe('ok');
  });

  const productos = [
    { id: 'agua', nombre: 'Agua', precio: 1000, stock: 3 },
    { id: 'pech', nombre: 'Pecheras', precio: 2000, stock: null },
  ];

  it('junta repetidos y calcula el total', () => {
    const r = armarTicket([{ productoId: 'agua', cantidad: 1 }, { productoId: 'pech', cantidad: 1 }, { productoId: 'agua', cantidad: 2 }], productos);
    expect(r).toEqual({
      ok: true,
      total: 5000,
      lineas: [
        { productoId: 'agua', concepto: '3 × Agua', cantidad: 3, precioUnitario: 1000, monto: 3000 },
        { productoId: 'pech', concepto: 'Pecheras', cantidad: 1, precioUnitario: 2000, monto: 2000 },
      ],
    });
  });

  it('no vende más de lo que hay; sin control de stock no limita', () => {
    expect(armarTicket([{ productoId: 'agua', cantidad: 4 }], productos)).toEqual({ ok: false, motivo: 'sin-stock', productoId: 'agua', disponible: 3 });
    expect(armarTicket([{ productoId: 'pech', cantidad: 50 }], productos).ok).toBe(true);
    expect(armarTicket([{ productoId: 'nada', cantidad: 1 }], productos)).toMatchObject({ ok: false, motivo: 'producto-inexistente' });
    expect(armarTicket([{ productoId: 'agua', cantidad: 0 }], productos)).toMatchObject({ ok: false, motivo: 'cantidad-invalida' });
  });
});

describe('lista de espera: canchas libres', () => {
  const canchas: CanchaDisponibilidad[] = [
    { id: 'c1', nombre: 'C1' },
    { id: 'c2', nombre: 'C2' },
    { id: 'c12', nombre: 'C1+2', componentes: ['c1', 'c2'] },
  ];
  const ocup = (id: string, canchaId: string, inicio: string, estado: Ocupacion['estado'] = 'reservado'): Ocupacion => ({
    id, canchaId, fecha: '2026-12-19', inicio, duracionMin: 60, tipo: 'turno', estado,
  });

  it('respeta canchas compuestas y los cancelados liberan', () => {
    const pedido = { fecha: '2026-12-19', inicio: '21:00', duracionMin: 60 };
    expect(canchasLibres(pedido, ['c1', 'c2', 'c12'], [ocup('a', 'c1', '21:00')], canchas)).toEqual(['c2']);
    expect(canchasLibres(pedido, ['c1', 'c2', 'c12'], [ocup('a', 'c1', '21:00', 'cancelado')], canchas)).toEqual(['c1', 'c2', 'c12']);
    expect(canchasLibres(pedido, ['c1'], [ocup('a', 'c1', '20:30')], canchas)).toEqual([]);
  });
});
