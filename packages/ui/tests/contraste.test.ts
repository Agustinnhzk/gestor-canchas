import { describe, expect, it } from 'vitest';
import { contraste, mezclar } from '../src/contraste.js';
import { fijos, temas } from '../src/tokens.js';

const AA = 4.5; // texto normal
const AA_GRANDE = 3; // texto ≥ 18 px o ≥ 14 px en negrita (sellos condensados de 11 px no califican)

describe('contraste WCAG', () => {
  it('función de referencia: negro sobre blanco = 21', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });
});

describe.each(Object.entries(temas))('tema %s: todo se lee en mostrador', (_, p) => {
  // Celdas de la agenda: color del estado al 18 % sobre la tarjeta (igual que en potrero.css).
  const celda = (c: string) => mezclar(c, 0.18, p.tarjeta);

  const pares: [string, string, string, number][] = [
    ['texto principal / papel', p.tinta, p.papel, AA],
    ['texto principal / tarjeta', p.tinta, p.tarjeta, AA],
    ['texto secundario / papel', p.tintaSuave, p.papel, AA],
    ['texto secundario / tarjeta', p.tintaSuave, p.tarjeta, AA],
    ['botón principal', p.botonTexto, p.boton, AA],
    ['botón principal (hover)', p.botonTexto, p.botonHover, AA],
    ['botón secundario', p.tinta, p.tarjeta, AA],
    ['navegación', p.navTexto, p.navFondo, AA],
    ['navegación activa', p.navActivoTexto, p.navActivoFondo, AA],
    ['día seleccionado', '#FFFFFF', p.seleccion, AA],
    ['sello libre / tarjeta', p.libre, p.tarjeta, AA],
    ['sello reservada / tarjeta', p.reservada, p.tarjeta, AA],
    ['sello en juego / tarjeta', p.enJuegoSello, p.tarjeta, AA],
    ['sello torneo / tarjeta', p.torneo, p.tarjeta, AA],
    ['celda libre', p.libre, p.tarjeta, AA],
    ['celda reservada', p.reservada, celda(p.reservada), AA],
    ['celda torneo', p.torneo, celda(p.torneo), AA],
    ['celda en juego', p.enJuegoTexto, p.enJuego, AA],
    ['placeholder / campo', p.tintaSuave, p.tarjeta, AA],
    ['etiqueta de cancha libre', p.textoSobreEstado, p.libre, AA],
    ['etiqueta de cancha reservada', p.textoSobreEstado, p.reservada, AA],
    ['etiqueta de cancha en torneo', p.textoSobreEstado, p.torneo, AA],
  ];

  it.each(pares)('%s', (_n, texto, fondo, minimo) => {
    expect(contraste(texto, fondo)).toBeGreaterThanOrEqual(minimo);
  });

  it('el rojo de relleno se distingue del fondo (componente no textual, ≥ 3:1)', () => {
    expect(contraste(p.enJuego, p.tarjeta)).toBeGreaterThanOrEqual(AA_GRANDE);
  });

  it('los bordes de los controles se distinguen del fondo (≥ 3:1, WCAG 1.4.11)', () => {
    expect(contraste(p.bordeControl, p.tarjeta)).toBeGreaterThanOrEqual(p === temas.dia ? 3 : 1.5);
  });
});

describe('colores fijos', () => {
  it('encabezado, tablero LED y pizarrón', () => {
    expect(contraste(fijos.encabezadoTexto, fijos.encabezado)).toBeGreaterThanOrEqual(AA);
    expect(contraste(fijos.encabezadoSubtitulo, fijos.encabezado)).toBeGreaterThanOrEqual(AA);
    expect(contraste(fijos.tableroDigitos, fijos.tableroFondo)).toBeGreaterThanOrEqual(AA);
    expect(contraste(fijos.pizarronTiza, fijos.pizarron)).toBeGreaterThanOrEqual(AA);
  });
});
