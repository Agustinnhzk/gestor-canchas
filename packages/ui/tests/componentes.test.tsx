import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  Boton,
  CanchaSvg,
  Campo,
  EncabezadoClub,
  Escudo,
  Navegacion,
  Pelota,
  RaizPotrero,
  Racha,
  Sello,
  Trofeo,
} from '../src/index.js';

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe('RaizPotrero', () => {
  it('aplica la clase raíz y el tema', () => {
    const h = html(<RaizPotrero tema="noche">hola</RaizPotrero>);
    expect(h).toContain('class="ptr-root"');
    expect(h).toContain('data-tema="noche"');
  });
});

describe('EncabezadoClub', () => {
  it('sin logo muestra la pelota; con logo, la imagen con texto alternativo', () => {
    expect(html(<EncabezadoClub nombre="Complejo El Potrero" fecha="Lun 14/12" hora="16:55" />)).toContain('<svg');
    const conLogo = html(<EncabezadoClub nombre="La Redonda" logoUrl="/logo.png" fecha="Lun 14/12" hora="16:55" />);
    expect(conLogo).toContain('alt="Logo de La Redonda"');
    expect(conLogo).toContain('ptr-tablero__hora">16:55');
  });
});

describe('Navegacion', () => {
  it('marca la sección activa para lectores de pantalla y teclado', () => {
    const h = html(
      <Navegacion
        items={[
          { id: 'agenda', etiqueta: 'Agenda' },
          { id: 'caja', etiqueta: 'Caja' },
        ]}
        activo="caja"
        onCambiar={() => {}}
      />,
    );
    expect(h).toContain('role="tablist"');
    expect(h).toMatch(/aria-selected="true" tabindex="0" class="ptr-nav__item">\s*Caja/);
    expect(h).toMatch(/aria-selected="false" tabindex="-1"/);
  });
});

describe('Boton', () => {
  it('principal lleva costura; secundario no', () => {
    expect(html(<Boton>Reservar</Boton>)).toContain('class="ptr-boton ptr-costura"');
    expect(html(<Boton variante="secundario">Cobrar con QR</Boton>)).toContain('class="ptr-boton ptr-boton--secundario"');
  });
  it('por defecto es type="button" (no envía formularios sin querer)', () => {
    expect(html(<Boton>X</Boton>)).toContain('type="button"');
  });
});

describe('Campo', () => {
  it('vincula etiqueta y error accesibles', () => {
    const h = html(<Campo id="tel" etiqueta="Teléfono" error="Ingresá un teléfono válido" />);
    expect(h).toContain('for="tel"');
    expect(h).toContain('aria-invalid="true"');
    expect(h).toContain('aria-describedby="tel-error"');
    expect(h).toContain('role="alert"');
  });
});

describe('Sellos', () => {
  it('sello con tono e inclinación', () => {
    expect(html(<Sello tono="en-juego">En juego</Sello>)).toBe('<span class="ptr-sello" data-tono="en-juego">En juego</span>');
    expect(html(<Sello tono="pagado" inclinado>Pagado</Sello>)).toContain('ptr-sello--inclinado');
  });
  it('racha alterna inclinación y tiene título legible', () => {
    const h = html(<Racha resultados={['G', 'E', 'P']} />);
    expect(h).toContain('title="Ganado"');
    expect(h).toContain('data-tono="perdido"');
    expect((h.match(/ptr-sello--inclinado/g) ?? []).length).toBe(1);
  });
});

describe('Gráficos', () => {
  it('pelota decorativa queda oculta para lectores de pantalla', () => {
    expect(html(<Pelota />)).toContain('aria-hidden="true"');
    expect(html(<Pelota titulo="En juego" />)).toContain('aria-label="En juego"');
  });
  it('escudo con nombre accesible', () => {
    expect(html(<Escudo primario="#C62828" secundario="#FFFFFF" nombre="Los Pibes FC" />)).toContain('aria-label="Escudo de Los Pibes FC"');
  });
  it('trofeos', () => {
    for (const t of ['copa', 'escudo', 'medalla'] as const) expect(html(<Trofeo tipo={t} />)).toContain('role="img"');
  });
  it('cancha en juego muestra la pelota; reservada, borde punteado', () => {
    const enJuego = html(<svg><CanchaSvg x={0} y={0} ancho={140} alto={80} estado="en-juego" etiqueta="Cancha 1" /></svg>);
    expect(enJuego).toContain('data-estado="en-juego"');
    expect(enJuego.match(/<polygon/g)?.length).toBe(6);
    const reservada = html(<svg><CanchaSvg x={0} y={0} ancho={140} alto={80} estado="reservada" etiqueta="Cancha 2" /></svg>);
    expect(reservada).toContain('stroke-dasharray="7 4"');
  });
});
