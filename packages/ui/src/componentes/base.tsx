/** Componentes base del sistema Potrero. Solo presentación: sin lógica de negocio. */

import {
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  forwardRef,
  useEffect,
  useRef,
} from 'react';
import { instalarPique } from '../pique.js';
import type { NombreTema } from '../tokens.js';
import { Pelota } from './graficos.js';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ---------- Raíz ----------

export interface RaizPotreroProps extends HTMLAttributes<HTMLDivElement> {
  tema: NombreTema;
  /** Pelota que pica al hacer click. Activado por defecto. */
  pique?: boolean;
}

/** Envuelve la app: aplica tema, texturas, puntero con pelota y efecto de pique. */
export function RaizPotrero({ tema, pique = true, className, children, ...resto }: RaizPotreroProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pique || !ref.current) return;
    return instalarPique(ref.current);
  }, [pique]);
  return (
    <div ref={ref} className={cx('ptr-root', className)} data-tema={tema} {...resto}>
      {children}
    </div>
  );
}

// ---------- Superficies ----------

export interface TarjetaProps extends HTMLAttributes<HTMLDivElement> {
  /** Borde superior amarillo (tarjetas destacadas). */
  acento?: boolean;
  /** Borde lateral verde (paneles de detalle). */
  lateral?: boolean;
  costura?: boolean;
  /** Haz de luz de los reflectores en modo noche. */
  reflector?: boolean;
}

export function Tarjeta({ acento, lateral, costura, reflector, className, ...resto }: TarjetaProps) {
  return (
    <div
      className={cx(
        'ptr-tarjeta',
        acento && 'ptr-tarjeta--acento',
        lateral && 'ptr-tarjeta--lateral',
        costura && 'ptr-costura',
        reflector && 'ptr-reflector',
        className,
      )}
      {...resto}
    />
  );
}

// ---------- Botones y campos ----------

export interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'principal' | 'secundario' | 'grande';
  icono?: ReactNode;
}

export const Boton = forwardRef<HTMLButtonElement, BotonProps>(function Boton(
  { variante = 'principal', icono, className, children, type = 'button', ...resto },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'ptr-boton',
        variante === 'secundario' && 'ptr-boton--secundario',
        variante === 'grande' && 'ptr-boton--grande',
        variante !== 'secundario' && 'ptr-costura',
        className,
      )}
      {...resto}
    >
      {icono}
      {children}
    </button>
  );
});

export interface CampoProps extends InputHTMLAttributes<HTMLInputElement> {
  etiqueta?: string;
  error?: string;
}

export const Campo = forwardRef<HTMLInputElement, CampoProps>(function Campo(
  { etiqueta, error, id, className, ...resto },
  ref,
) {
  const campo = (
    <input
      ref={ref}
      id={id}
      className={cx('ptr-campo', className)}
      aria-invalid={error ? true : undefined}
      aria-describedby={error && id ? `${id}-error` : undefined}
      {...resto}
    />
  );
  if (!etiqueta && !error) return campo;
  return (
    <div>
      {etiqueta && (
        <label className="ptr-etiqueta" htmlFor={id}>
          {etiqueta}
        </label>
      )}
      {campo}
      {error && (
        <div className="ptr-error" id={id ? `${id}-error` : undefined} role="alert">
          {error}
        </div>
      )}
    </div>
  );
});

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  activo: boolean;
}

export function Chip({ activo, className, type = 'button', ...resto }: ChipProps) {
  return <button type={type} aria-pressed={activo} className={cx('ptr-chip', className)} {...resto} />;
}

// ---------- Sellos ----------

export type TonoSello =
  | 'libre'
  | 'reservada'
  | 'en-juego'
  | 'torneo'
  | 'pagado'
  | 'pendiente'
  | 'ganado'
  | 'empatado'
  | 'perdido';

/** Sello de tinta de planillero para estados y resultados. */
export function Sello({
  tono,
  inclinado,
  children,
  className,
}: {
  tono: TonoSello;
  inclinado?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cx('ptr-sello', inclinado && 'ptr-sello--inclinado', className)} data-tono={tono}>
      {children}
    </span>
  );
}

const RESULTADO: Record<'G' | 'E' | 'P', { tono: TonoSello; texto: string }> = {
  G: { tono: 'ganado', texto: 'Ganado' },
  E: { tono: 'empatado', texto: 'Empatado' },
  P: { tono: 'perdido', texto: 'Perdido' },
};

/** Racha de últimos resultados como sellos G / E / P alternando inclinación. */
export function Racha({ resultados }: { resultados: ('G' | 'E' | 'P')[] }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      {resultados.map((r, i) => (
        <span key={i} title={RESULTADO[r].texto}>
          <Sello tono={RESULTADO[r].tono} inclinado={i % 2 === 1}>
            {r}
          </Sello>
        </span>
      ))}
    </span>
  );
}

// ---------- Encabezado y navegación ----------

export interface EncabezadoClubProps {
  nombre: string;
  subtitulo?: string | undefined;
  /** URL del logo del predio. Sin logo, se muestra la pelota. */
  logoUrl?: string | undefined;
  /** Texto corto de fecha, ej. 'Lun 14/12'. */
  fecha: string;
  /** Hora en 'HH:mm'. */
  hora: string;
  acciones?: ReactNode;
}

export function EncabezadoClub({ nombre, subtitulo, logoUrl, fecha, hora, acciones }: EncabezadoClubProps) {
  return (
    <header className="ptr-encabezado">
      <div className="ptr-escudo-club">{logoUrl ? <img src={logoUrl} alt={`Logo de ${nombre}`} /> : <Pelota tamano={44} />}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="ptr-encabezado__titulo">{nombre}</div>
        {subtitulo && <div className="ptr-encabezado__subtitulo">{subtitulo}</div>}
      </div>
      <div className="ptr-tablero" aria-label={`${fecha}, ${hora}`}>
        <div className="ptr-tablero__fecha">{fecha}</div>
        <div className="ptr-tablero__hora">{hora}</div>
      </div>
      {acciones}
    </header>
  );
}

export function BotonEncabezado(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { className, type = 'button', ...resto } = props;
  return <button type={type} className={cx('ptr-boton-encabezado', className)} {...resto} />;
}

export interface ItemNav<T extends string> {
  id: T;
  etiqueta: string;
  icono?: ReactNode;
}

/** Barra principal (Agenda, Canchas, Torneo, Caja). Navegable con teclado (flechas). */
export function Navegacion<T extends string>({
  items,
  activo,
  onCambiar,
}: {
  items: readonly ItemNav<T>[];
  activo: T;
  onCambiar: (id: T) => void;
}) {
  const alTeclado = (ev: React.KeyboardEvent, i: number) => {
    const delta = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    ev.preventDefault();
    const sig = items[(i + delta + items.length) % items.length]!;
    onCambiar(sig.id);
    (ev.currentTarget.parentElement?.children[(i + delta + items.length) % items.length] as HTMLElement | undefined)?.focus();
  };
  return (
    <nav className="ptr-nav" role="tablist" aria-label="Secciones">
      {items.map((it, i) => (
        <button
          key={it.id}
          type="button"
          role="tab"
          aria-selected={it.id === activo}
          tabIndex={it.id === activo ? 0 : -1}
          className="ptr-nav__item"
          onClick={() => onCambiar(it.id)}
          onKeyDown={(e) => alTeclado(e, i)}
        >
          {it.icono} {it.etiqueta}
        </button>
      ))}
    </nav>
  );
}

// ---------- Torneo ----------

/** Tarjeta grande seleccionable (formato de torneo, estilo FIFA / PES). */
export function OpcionGrande({
  activa,
  icono,
  titulo,
  descripcion,
  onElegir,
}: {
  activa: boolean;
  icono: ReactNode;
  titulo: string;
  descripcion: string;
  onElegir: () => void;
}) {
  return (
    <button type="button" aria-pressed={activa} className={cx('ptr-opcion', activa && 'ptr-costura ptr-reflector')} onClick={onElegir}>
      {icono}
      <span className="ptr-cond" style={{ fontSize: 19 }}>
        {titulo}
      </span>
      <span className="ptr-suave" style={{ fontSize: 12 }}>
        {descripcion}
      </span>
    </button>
  );
}

/** Pizarrón táctico para la vista previa del fixture. */
export function Pizarron({ titulo, detalle, children }: { titulo: string; detalle?: string; children: ReactNode }) {
  return (
    <div className="ptr-pizarron">
      <div className="ptr-cond" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, letterSpacing: '0.08em' }}>
        <span>{titulo}</span>
        {detalle && <span className="ptr-pizarron__resalte">{detalle}</span>}
      </div>
      {children}
    </div>
  );
}

export function LineaPizarron({ children }: { children: ReactNode }) {
  return <div className="ptr-pizarron__linea">{children}</div>;
}

// ---------- Números ----------

/** Importe en pesos con tipografía de tablero LED. */
export function Importe({ valor, className }: { valor: number; className?: string }) {
  return <span className={cx('ptr-led', className)}>{'$' + valor.toLocaleString('es-AR')}</span>;
}
