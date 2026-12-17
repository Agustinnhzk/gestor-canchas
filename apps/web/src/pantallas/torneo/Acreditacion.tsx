/** Acreditación: escanear la credencial QR con la cámara (celular o webcam) o tipear el código. */

import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { IconAlertTriangle, IconCamera, IconCameraOff, IconCircleCheck } from '@tabler/icons-react';
import { Boton, Escudo, Sello, Tarjeta } from '@canchas/ui';
import { post } from '../../api';
import type { ResultadoAcreditacion } from '../../tipos';

export function Acreditacion() {
  const [resultado, setResultado] = useState<ResultadoAcreditacion | null>(null);
  const [codigo, setCodigo] = useState('');
  const [camara, setCamara] = useState(false);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ultimo = useRef<{ codigo: string; cuando: number } | null>(null);

  const verificar = async (c: string) => {
    const ahora = Date.now();
    // Evita registrar el mismo QR varias veces seguidas mientras sigue frente a la cámara.
    if (ultimo.current && ultimo.current.codigo === c && ahora - ultimo.current.cuando < 4000) return;
    ultimo.current = { codigo: c, cuando: ahora };
    setError('');
    try {
      setResultado(await post<ResultadoAcreditacion>('/torneos/acreditar', { codigo: c }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    if (!camara) return;
    let stream: MediaStream | null = null;
    let activo = true;
    let raf = 0;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!video.current || !activo) return;
        video.current.srcObject = stream;
        await video.current.play();
        const leer = () => {
          const v = video.current;
          const cv = canvas.current;
          if (!activo || !v || !cv) return;
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            cv.width = v.videoWidth;
            cv.height = v.videoHeight;
            const ctx = cv.getContext('2d', { willReadFrequently: true })!;
            ctx.drawImage(v, 0, 0, cv.width, cv.height);
            const img = ctx.getImageData(0, 0, cv.width, cv.height);
            const qr = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
            if (qr?.data) void verificar(qr.data);
          }
          raf = requestAnimationFrame(leer);
        };
        raf = requestAnimationFrame(leer);
      } catch {
        setError('No se pudo abrir la cámara. Revisá el permiso o tipeá el código de la credencial.');
        setCamara(false);
      }
    })();
    return () => {
      activo = false;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camara]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="dos-columnas">
      <Tarjeta lateral className="panel" style={{ marginTop: 0 }}>
        <h2 className="ptr-cond panel__titulo">Escanear credencial</h2>
        <div className="escaner">
          {camara ? <video ref={video} muted playsInline /> : <div className="escaner__apagado ptr-suave">Cámara apagada</div>}
          <canvas ref={canvas} hidden />
        </div>
        <div className="acciones">
          <Boton icono={camara ? <IconCameraOff size={18} /> : <IconCamera size={18} />} onClick={() => setCamara((c) => !c)}>{camara ? 'Apagar cámara' : 'Usar la cámara'}</Boton>
        </div>
        <form className="formulario" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); if (codigo.trim()) void verificar(codigo.trim()); }}>
          <label><span className="ptr-etiqueta">O tipeá / pegá el código</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="ptr-campo ptr-led" style={{ flex: 1 }} placeholder="El código de abajo del QR, ej. K7QM-2XPA" aria-label="Código de la credencial" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
              <Boton type="submit" variante="secundario">Verificar</Boton>
            </div>
          </label>
        </form>
        {error && <div className="ptr-error" role="alert">{error}</div>}
      </Tarjeta>

      <div className="columna">
        {resultado && (
          <Tarjeta reflector className={`panel acreditacion ${resultado.valida ? (resultado.habilitado ? 'si' : 'no') : 'falsa'}`} style={{ marginTop: 0 }} role="status">
            {!resultado.valida ? (
              <>
                <IconAlertTriangle size={44} color="var(--ptr-reservada)" />
                <div>
                  <div className="ptr-cond" style={{ fontSize: 22 }}>QR no válido</div>
                  <Sello tono="pendiente">Rechazado</Sello>
                  <p className="ptr-suave">{resultado.mensaje}</p>
                </div>
              </>
            ) : (
              <>
                {resultado.habilitado ? <IconCircleCheck size={48} color="var(--ptr-libre)" /> : <span className="tarjeta-roja" aria-hidden />}
                <div>
                  <div className="ptr-cond" style={{ fontSize: 24 }}>
                    {resultado.jugador!.dorsal != null && <span className="ptr-led">#{resultado.jugador!.dorsal} </span>}
                    {resultado.jugador!.nombre} {resultado.jugador!.apellido}
                  </div>
                  <div className="equipo-chico">
                    <Escudo primario={resultado.equipo!.colorPrimario} secundario={resultado.equipo!.colorSecundario} tamano={18} /> {resultado.equipo!.nombre} · {resultado.torneo}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <Sello tono={resultado.habilitado ? 'pagado' : 'perdido'}>{resultado.habilitado ? 'Habilitado' : 'No habilitado'}</Sello>
                  </div>
                  <p>{resultado.mensaje}</p>
                </div>
              </>
            )}
          </Tarjeta>
        )}
        <p className="ptr-suave" style={{ fontSize: 12 }}>La credencial se valida con la firma del predio: funciona sin internet y no contiene el DNI del jugador.</p>
      </div>
    </div>
  );
}
