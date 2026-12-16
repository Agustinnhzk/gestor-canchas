/**
 * Tokens del sistema visual "Potrero".
 *
 * Dos temas:
 * - dia:   papel de planilla, cal y césped. Por defecto.
 * - noche: estadio iluminado, para el turno de 19 a 00.
 *
 * Cada token se publica como variable CSS `--ptr-<nombre>` (ver scripts/generar-css.mjs).
 * Los pares de texto/fondo están verificados contra WCAG AA en tests/contraste.test.ts.
 */

export type NombreTema = 'dia' | 'noche';

export interface Paleta {
  /** Fondo general (papel de planilla / asfalto nocturno). */
  papel: string;
  /** Superficie de tarjetas, celdas y campos. */
  tarjeta: string;
  /** Texto principal. */
  tinta: string;
  /** Texto secundario (aclaraciones, etiquetas). */
  tintaSuave: string;
  /** Bordes de tarjetas. */
  linea: string;
  /** Líneas de cal en grillas y tablas. */
  cal: string;
  /** Borde de campos y botones secundarios. */
  bordeControl: string;
  cesped: string;
  verdeProfundo: string;
  /** Fondo del día seleccionado y chips activos. */
  seleccion: string;
  amarillo: string;

  // Estados
  libre: string;
  reservada: string;
  enJuego: string;
  /** Texto sobre una celda "en juego" (fondo sólido). */
  enJuegoTexto: string;
  /** Rojo para texto y sellos "en juego" sobre tarjeta (en noche, más claro que el relleno). */
  enJuegoSello: string;
  torneo: string;
  /** Texto sobre un relleno sólido de libre / reservada / torneo (etiquetas del plano). */
  textoSobreEstado: string;

  // Botones
  boton: string;
  botonHover: string;
  botonTexto: string;

  // Barra de navegación
  navFondo: string;
  navTexto: string;
  navActivoFondo: string;
  navActivoTexto: string;

  // Texturas
  redColor: string;
  redOpacidad: number;
  redGrosor: number;
  /** 0 = grano oscuro, 1 = grano claro. */
  granoTono: 0 | 1;
  granoOpacidad: number;
}

export const temas: Record<NombreTema, Paleta> = {
  dia: {
    papel: '#E4DDC9',
    tarjeta: '#FBF8EF',
    tinta: '#0F2016',
    tintaSuave: '#435047',
    linea: '#B3AA92',
    cal: '#B0A78E',
    bordeControl: '#7F7862',
    cesped: '#2F7D3A',
    verdeProfundo: '#10371E',
    seleccion: '#10371E',
    amarillo: '#E9B824',
    libre: '#236B2F',
    reservada: '#8A5208',
    enJuego: '#B3261E',
    enJuegoTexto: '#FFFFFF',
    enJuegoSello: '#B3261E',
    torneo: '#1B5394',
    textoSobreEstado: '#FFFFFF',
    boton: '#1D6531',
    botonHover: '#174F27',
    botonTexto: '#FFFFFF',
    navFondo: '#163F26',
    navTexto: '#DCE8DE',
    navActivoFondo: '#E9B824',
    navActivoTexto: '#10371E',
    redColor: '#10371E',
    redOpacidad: 0.16,
    redGrosor: 1.1,
    granoTono: 0,
    granoOpacidad: 0.12,
  },
  noche: {
    papel: '#0A110D',
    tarjeta: '#121D17',
    tinta: '#E9F0EA',
    tintaSuave: '#A2B4A7',
    linea: '#22382B',
    cal: 'rgba(255,255,255,0.16)',
    bordeControl: '#3A5444',
    cesped: '#2B7A3D',
    verdeProfundo: '#10371E',
    seleccion: '#1B4A2C',
    amarillo: '#F2C230',
    libre: '#62D27D',
    reservada: '#F2B84B',
    enJuego: '#D23F33',
    enJuegoTexto: '#FFFFFF',
    enJuegoSello: '#FF7B6E',
    torneo: '#82B8F7',
    textoSobreEstado: '#08100B',
    boton: '#23683A',
    botonHover: '#2B7A44',
    botonTexto: '#FFFFFF',
    navFondo: '#0F2418',
    navTexto: '#DCE8DE',
    navActivoFondo: '#F2C230',
    navActivoTexto: '#10371E',
    redColor: '#1F3D2B',
    redOpacidad: 0.95,
    redGrosor: 0.9,
    granoTono: 1,
    granoOpacidad: 0.05,
  },
};

/** Colores fijos que no cambian con el tema. */
export const fijos = {
  encabezado: '#10371E',
  encabezadoTexto: '#FFFFFF',
  encabezadoSubtitulo: '#CFE6D5',
  tableroFondo: '#050C08',
  tableroDigitos: '#F2C230',
  pizarron: '#1C3A28',
  pizarronMarco: '#6B4B2A',
  pizarronTiza: '#EEF2E8',
  pastoA: '#2F7D3A',
  pastoB: '#378B4B',
  lineaCancha: '#F4F1E8',
  trofeo: '#C79A12',
} as const;

export const tipografia = {
  /** Títulos, nombres de equipos, encabezados, navegación. */
  condensada: "'Barlow Condensed', 'Arial Narrow', sans-serif",
  /** Texto de interfaz. */
  texto: "'Barlow', system-ui, sans-serif",
  /** Reloj, importes de caja, puntos y DG: estética de tablero LED. */
  tablero: "'Share Tech Mono', ui-monospace, monospace",
} as const;

/** Convierte 'enJuegoTexto' → 'en-juego-texto'. */
export function aKebab(nombre: string): string {
  return nombre.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

/** Variables CSS de un tema (sin las de texturas). */
export function variablesCss(p: Paleta): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k.startsWith('red') || k.startsWith('grano')) continue;
    vars[`--ptr-${aKebab(k)}`] = String(v);
  }
  return vars;
}
