import { precioPorJugador } from '@canchas/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { diaDeSemana, diasAFecha, fechaADias, formatearTelefonoAR, horaAMinutos, minutosAHora } from '@canchas/core';

export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export const sumarDias = (f: string, n: number) => diasAFecha(fechaADias(f) + n);
export const fechaLarga = (f: string) => {
  const [, m, d] = f.split('-').map(Number);
  return `${DIAS[diaDeSemana(f)]} ${d}/${m}`;
};
export const fechaCorta = (f: string) => {
  const [, m, d] = f.split('-').map(Number);
  return `${DIAS_CORTOS[diaDeSemana(f)]} ${d}/${m}`;
};
export const pesos = (n: number) => '$' + n.toLocaleString('es-AR');
export const telefono = (t: string | null) => (t ? formatearTelefonoAR(t, t.startsWith('11') ? 2 : 3) : '');
export const finTurno = (inicio: string, duracion: number) => minutosAHora(horaAMinutos(inicio) + duracion);

export const MEDIOS: { id: 'efectivo' | 'transferencia' | 'mercado-pago' | 'tarjeta'; etiqueta: string }[] = [
  { id: 'efectivo', etiqueta: 'Efectivo' },
  { id: 'transferencia', etiqueta: 'Transferencia' },
  { id: 'mercado-pago', etiqueta: 'Mercado Pago' },
  { id: 'tarjeta', etiqueta: 'Tarjeta' },
];

/** Carga datos de la API con estado de carga, error y recarga. */
export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[]) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const vigente = useRef(0);
  const recargar = useCallback(async () => {
    const n = ++vigente.current;
    setCargando(true);
    try {
      const d = await cargar();
      if (n === vigente.current) {
        setDatos(d);
        setError(null);
      }
    } catch (e) {
      if (n === vigente.current) setError((e as Error).message);
    } finally {
      if (n === vigente.current) setCargando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    void recargar();
  }, [recargar]);
  return { datos, error, cargando, recargar, setDatos };
}

/** Lee un archivo de imagen como data URL (el logo se guarda dentro de la base: funciona offline). */
export function leerImagen(archivo: File, maxBytes = 220_000): Promise<string> {
  return new Promise((ok, mal) => {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(archivo.type)) return mal(new Error('Elegí una imagen PNG, JPG, WEBP o SVG'));
    if (archivo.size > maxBytes) return mal(new Error('La imagen es muy pesada: usá una de menos de 220 KB'));
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(new Error('No se pudo leer la imagen'));
    r.readAsDataURL(archivo);
  });
}

/** "$5.000 c/u": el total dividido entre los jugadores de los dos equipos (F5 = 10, F7 = 14…). */
export function porJugador(total: number, tipo: string): string {
  const c = precioPorJugador(total, tipo);
  return c === null ? '' : `${pesos(c)} c/u`;
}
