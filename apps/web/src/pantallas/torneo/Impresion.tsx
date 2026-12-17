/**
 * Impresión: credenciales QR, fixture y tabla. Se renderiza en un contenedor aparte
 * y se llama a window.print(); con "Guardar como PDF" sirve para compartir por WhatsApp.
 */

import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Escudo, Pelota } from '@canchas/ui';
import type { Plantel } from '../../tipos';

export function Imprimir({ children, onListo }: { children: ReactNode; onListo: () => void }) {
  useEffect(() => {
    document.body.classList.add('imprimiendo');
    const fin = () => {
      document.body.classList.remove('imprimiendo');
      onListo();
    };
    window.addEventListener('afterprint', fin, { once: true });
    return () => {
      window.removeEventListener('afterprint', fin);
      document.body.classList.remove('imprimiendo');
    };
  }, [onListo]);
  useEffect(() => {
    // Un instante para que el navegador cargue las imágenes antes de abrir el diálogo.
    const id = setTimeout(() => window.print(), 300);
    return () => clearTimeout(id);
  }, []);
  return createPortal(
    <div className="area-impresion ptr-root" data-tema="dia">
      {children}
    </div>,
    document.body,
  );
}

/** Genera las imágenes QR antes de imprimir. */
export async function generarQRs(plantel: Plantel): Promise<Record<string, string>> {
  const pares = await Promise.all(
    plantel.jugadores.map(async (j) => [j.id, await QRCode.toDataURL(j.credencial, { margin: 1, width: 220, errorCorrectionLevel: 'M' })] as const),
  );
  return Object.fromEntries(pares);
}

export function Credenciales({ plantel, predio, qrs }: { plantel: Plantel; predio: string; qrs: Record<string, string> }) {
  const e = plantel.equipo;
  return (
    <div className="credenciales">
      {plantel.jugadores.filter((j) => j.activo).map((j) => (
        <div key={j.id} className="credencial" style={{ borderColor: e.colorPrimario }}>
          <div className="credencial__franja" style={{ background: e.colorPrimario, color: e.colorSecundario }}>
            <Escudo primario={e.colorPrimario} secundario={e.colorSecundario} tamano={18} />
            <span className="ptr-cond">{e.nombre}</span>
          </div>
          <img src={qrs[j.id]} alt={`QR de ${j.nombre} ${j.apellido}`} />
          <div className="ptr-led credencial__codigo" title="Si el QR no se lee, tipear este código">{j.codigoCorto}</div>
          <div className="ptr-cond credencial__nombre">{j.dorsal != null ? `#${j.dorsal} ` : ''}{j.nombre} {j.apellido}</div>
          <div className="credencial__pie"><Pelota tamano={12} /> {plantel.torneo.nombre} · {predio}</div>
        </div>
      ))}
    </div>
  );
}
