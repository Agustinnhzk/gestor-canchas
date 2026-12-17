/** Gráficos SVG del sistema: pelota, escudo de equipo, trofeos y cancha. */

import { useId } from 'react';
import { geometriaPelota } from '../texturas.js';
import { fijos } from '../tokens.js';

const GEO = geometriaPelota();

export function Pelota({ tamano = 24, titulo }: { tamano?: number; titulo?: string }) {
  const id = useId();
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="0 0 100 100"
      role={titulo ? 'img' : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
    >
      <defs>
        <clipPath id={id}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="47" fill="#fff" stroke="#111" strokeWidth="4" />
      <g clipPath={`url(#${id})`}>
        {GEO.pentagonos.map((p, i) => (
          <polygon key={i} points={p} fill="#111" />
        ))}
        {GEO.costuras.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#111" strokeWidth="3" />
        ))}
      </g>
    </svg>
  );
}

const CONTORNO_ESCUDO = 'M1 1h14v7c0 5-4 8-7 9C5 16 1 13 1 8z';

/** Escudo de equipo con colores de camiseta: primario arriba, secundario en diagonal. */
export function Escudo({
  primario,
  secundario,
  tamano = 18,
  nombre,
}: {
  primario: string;
  secundario: string;
  tamano?: number;
  nombre?: string;
}) {
  const id = useId();
  return (
    <svg
      width={tamano}
      height={Math.round(tamano * 1.12)}
      viewBox="0 0 16 18"
      role={nombre ? 'img' : undefined}
      aria-label={nombre ? `Escudo de ${nombre}` : undefined}
      aria-hidden={nombre ? undefined : true}
      style={{ flex: 'none' }}
    >
      <defs>
        <clipPath id={id}>
          <path d={CONTORNO_ESCUDO} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="16" height="18" fill={primario} />
        <path d="M16 0V18H4z" fill={secundario} />
      </g>
      <path d={CONTORNO_ESCUDO} fill="none" stroke="rgba(0,0,0,.4)" strokeWidth="1" />
    </svg>
  );
}

export type TipoTrofeo = 'copa' | 'escudo' | 'medalla';
export const TROFEOS: readonly TipoTrofeo[] = ['copa', 'escudo', 'medalla'];

export function Trofeo({ tipo, tamano = 40, color = fijos.trofeo }: { tipo: TipoTrofeo; tamano?: number; color?: string }) {
  const etiqueta = { copa: 'Copa', escudo: 'Escudo', medalla: 'Medalla' }[tipo];
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 40 40" role="img" aria-label={etiqueta} style={{ color }}>
      {tipo === 'copa' && (
        <>
          <path d="M11 5h18v8a9 9 0 0 1-18 0z" fill="currentColor" />
          <path d="M11 8H6a5 5 0 0 0 5 8M29 8h5a5 5 0 0 1-5 8" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <rect x="18" y="21" width="4" height="7" fill="currentColor" />
          <rect x="12" y="28" width="16" height="6" rx="1" fill="currentColor" />
        </>
      )}
      {tipo === 'escudo' && (
        <>
          <path d="M6 4h28v13c0 10-8 16-14 19C14 33 6 27 6 17z" fill="currentColor" />
          <path d="M20 10l2.5 5.5 6 .6-4.5 4 1.3 6L20 23l-5.3 3.1 1.3-6-4.5-4 6-.6z" fill="#fff" />
        </>
      )}
      {tipo === 'medalla' && (
        <>
          <path d="M12 3h6l4 10h-6zM28 3h-6l-4 10h6z" fill="currentColor" opacity=".7" />
          <circle cx="20" cy="25" r="11" fill="currentColor" />
          <circle cx="20" cy="25" r="7" fill="none" stroke="#fff" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

export type EstadoCancha = 'libre' | 'reservada' | 'en-juego' | 'torneo';

const COLOR_ESTADO: Record<EstadoCancha, string> = {
  libre: 'var(--ptr-libre)',
  reservada: 'var(--ptr-reservada)',
  'en-juego': 'var(--ptr-en-juego)',
  torneo: 'var(--ptr-torneo)',
};

/**
 * Cancha dibujada con franjas de corte, líneas de cal y arcos.
 * Se usa dentro de un <svg> del plano (devuelve un <g>).
 */
export function CanchaSvg({
  x,
  y,
  ancho,
  alto,
  estado,
  etiqueta,
  vertical = false,
}: {
  x: number;
  y: number;
  /** Largo y ancho de la cancha acostada (arcos a izquierda y derecha). */
  ancho: number;
  alto: number;
  estado: EstadoCancha;
  etiqueta: string;
  /** Parada: arcos arriba y abajo. Ocupa `alto` de ancho y `ancho` de alto. */
  vertical?: boolean;
}) {
  const color = COLOR_ESTADO[estado];
  const franjas = 8;
  const arco = alto / 3.2;
  const [vw, vh] = vertical ? [alto, ancho] : [ancho, alto];
  // El cartel de abajo no puede ser más angosto que el texto cuando la cancha está parada.
  const cartel = Math.max(vw, 150);
  return (
    <g transform={`translate(${x},${y})`} data-estado={estado}>
      <rect
        x={-4}
        y={-4}
        width={vw + 8}
        height={vh + 8}
        rx={3}
        fill="none"
        style={{ stroke: color }}
        strokeWidth={3}
        strokeDasharray={estado === 'reservada' ? '7 4' : undefined}
      />
      <g transform={vertical ? `translate(${vw},0) rotate(90)` : undefined}>
        {Array.from({ length: franjas }, (_, k) => (
          <rect key={k} x={(k * ancho) / franjas} y={0} width={ancho / franjas} height={alto} fill={k % 2 ? fijos.pastoA : fijos.pastoB} />
        ))}
        <g fill="none" stroke={fijos.lineaCancha} strokeWidth={1.6} strokeOpacity={0.92}>
          <rect x={4} y={4} width={ancho - 8} height={alto - 8} />
          <line x1={ancho / 2} y1={4} x2={ancho / 2} y2={alto - 4} />
          <circle cx={ancho / 2} cy={alto / 2} r={alto / 6} />
          <rect x={4} y={alto / 2 - alto / 4} width={ancho / 8} height={alto / 2} />
          <rect x={ancho - 4 - ancho / 8} y={alto / 2 - alto / 4} width={ancho / 8} height={alto / 2} />
        </g>
        <rect x={0} y={alto / 2 - arco / 2} width={4} height={arco} fill="#fff" />
        <rect x={ancho - 4} y={alto / 2 - arco / 2} width={4} height={arco} fill="#fff" />
      </g>
      {estado === 'en-juego' && (
        <g transform={`translate(${vw / 2 - 9},${vh / 2 - 9})`}>
          <Pelota tamano={18} />
        </g>
      )}
      <rect x={0} y={vh + 8} width={cartel} height={22} rx={3} style={{ fill: color }} />
      <text
        x={cartel / 2}
        y={vh + 24}
        textAnchor="middle"
        style={{
          fontFamily: 'var(--ptr-fuente-condensada)',
          fill: estado === 'en-juego' ? 'var(--ptr-en-juego-texto)' : 'var(--ptr-texto-sobre-estado)',
        }}
        fontSize={13}
        fontWeight={600}
      >
        {etiqueta}
      </text>
    </g>
  );
}
