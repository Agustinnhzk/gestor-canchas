// Genera demo/index.html: catálogo del sistema Potrero renderizado con los componentes reales.
// Uso: pnpm --filter @canchas/ui run demo  (después de build). Abrir el HTML en el navegador.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createElement as h, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as ui from '../dist/index.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = await readFile(join(raiz, 'dist/potrero.css'), 'utf8');
const pique = (await readFile(join(raiz, 'dist/pique.js'), 'utf8')).replace(/^export /m, '');

const sec = (titulo, ...hijos) =>
  h('section', { style: { marginBottom: 22 } }, h('div', { className: 'ptr-etiqueta' }, titulo), ...hijos);
const fila = (...hijos) => h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' } }, ...hijos);

const horas = [18, 19, 20, 21, 22, 23];
const agenda = [
  ['libre', 'reservada', 'libre', 'en-juego', 'libre', 'libre'],
  ['libre', 'reservada', 'libre', 'libre', 'reservada', 'libre'],
  ['torneo', 'torneo', 'libre', 'en-juego', 'libre', 'libre'],
];
const nombres = { reservada: 'García', 'en-juego': 'Ruiz', torneo: 'Liga' };

const equipos = [
  ['Los Pibes FC', '#C62828', '#FFFFFF', 4, 10, '+7', ['G', 'G', 'E', 'G']],
  ['La Vieja Escuela', '#1D5A9E', '#F2C230', 4, 9, '+4', ['G', 'P', 'G', 'G']],
  ['Deportivo Asado', '#94590C', '#FFFFFF', 4, 6, '0', ['P', 'G', 'P', 'G']],
];

const pagina = h(
  ui.RaizPotrero,
  { tema: 'dia', id: 'app', pique: false, style: { minHeight: '100vh' } },
  h(ui.EncabezadoClub, {
    nombre: 'Complejo El Potrero',
    subtitulo: 'Fútbol 5 · 6 · 7 · 9 — Sistema de gestión',
    fecha: 'Lun 14/12',
    hora: '16:55',
    acciones: h(ui.BotonEncabezado, { id: 'tema' }, 'Modo noche'),
  }),
  h(ui.Navegacion, {
    items: [
      { id: 'agenda', etiqueta: 'Agenda' },
      { id: 'canchas', etiqueta: 'Canchas' },
      { id: 'torneo', etiqueta: 'Torneo' },
      { id: 'caja', etiqueta: 'Caja' },
    ],
    activo: 'agenda',
    onCambiar: () => {},
  }),
  h(
    'main',
    { style: { padding: 16, maxWidth: 980, margin: '0 auto' } },
    sec(
      'Botones (pasá el mouse: puntero con pelota · hacé click: la pelota pica)',
      fila(
        h(ui.Boton, null, 'Recordar por WhatsApp'),
        h(ui.Boton, { variante: 'secundario' }, 'Cobrar con QR en el posnet'),
        h(ui.Boton, { variante: 'grande' }, 'Iniciar campeonato'),
        h(ui.Chip, { activo: true }, 'F5'),
        h(ui.Chip, { activo: false }, 'F7'),
      ),
    ),
    sec(
      'Sellos de planilla',
      fila(
        ...['libre', 'reservada', 'en-juego', 'torneo', 'pagado', 'pendiente'].map((t, i) =>
          h(ui.Sello, { tono: t, inclinado: i % 2 === 1, key: t }, t.replace('-', ' ')),
        ),
        h(ui.Racha, { resultados: ['G', 'E', 'P', 'G'] }),
      ),
    ),
    sec(
      'Agenda',
      h(
        'div',
        { className: 'ptr-grilla', style: { gridTemplateColumns: '92px repeat(6, minmax(0, 1fr))' } },
        h('div'),
        ...horas.map((x) => h('div', { className: 'ptr-grilla__hora', key: x }, `${x}:00`)),
        ...agenda.flatMap((filaC, i) => [
          h('div', { className: 'ptr-cond', style: { padding: '0 6px', display: 'flex', alignItems: 'center' }, key: `c${i}` }, `Cancha ${i + 1}`),
          ...filaC.map((e, j) =>
            h(
              'button',
              { className: `ptr-celda${e === 'reservada' || e === 'en-juego' ? ' ptr-costura' : ''}${e === 'en-juego' ? ' ptr-reflector' : ''}`, 'data-estado': e, key: `${i}-${j}` },
              e === 'en-juego' ? h(ui.Pelota, { tamano: 14 }) : null,
              nombres[e] ?? '+',
            ),
          ),
        ]),
      ),
    ),
    sec(
      'Campos',
      h('div', { style: { display: 'flex', gap: 10, alignItems: 'flex-start' } }, h(ui.Campo, { id: 'tel', etiqueta: 'Teléfono', placeholder: '0341 15 555-1234' }), h(ui.Campo, { id: 'nom', etiqueta: 'Nombre', error: 'Ingresá un nombre' })),
    ),
    sec(
      'Tabla de posiciones',
      h(
        ui.Tarjeta,
        { style: { padding: '8px 12px' } },
        h(
          'table',
          { className: 'ptr-tabla' },
          h('thead', null, h('tr', null, ...['#', 'Equipo', 'PJ', 'Pts', 'DG', 'Últimos'].map((c) => h('th', { key: c, className: ['PJ', 'Pts', 'DG'].includes(c) ? 'ptr-num' : undefined }, c)))),
          h(
            'tbody',
            null,
            ...equipos.map(([n, a, b, pj, pts, dg, r], i) =>
              h(
                'tr',
                { key: n },
                h('td', { className: 'ptr-cond' }, i + 1),
                h('td', null, h('span', { className: 'ptr-cond', style: { display: 'inline-flex', gap: 7, alignItems: 'center', fontSize: 16 } }, h(ui.Escudo, { primario: a, secundario: b }), n)),
                h('td', { className: 'ptr-num' }, pj),
                h('td', { className: 'ptr-num', style: { fontSize: 18 } }, pts),
                h('td', { className: 'ptr-num' }, dg),
                h('td', null, h(ui.Racha, { resultados: r })),
              ),
            ),
          ),
        ),
      ),
    ),
    sec(
      'Crear torneo: formato y trofeo',
      h(
        'div',
        { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 } },
        h(ui.OpcionGrande, { activa: true, icono: h(ui.Trofeo, { tipo: 'escudo' }), titulo: 'Liga', descripcion: 'Todos contra todos', onElegir: () => {} }),
        h(ui.OpcionGrande, { activa: false, icono: h(ui.Trofeo, { tipo: 'copa' }), titulo: 'Copa', descripcion: 'Eliminación directa', onElegir: () => {} }),
        h(ui.OpcionGrande, { activa: false, icono: h(ui.Trofeo, { tipo: 'medalla' }), titulo: 'Grupos + Playoff', descripcion: 'Fase de grupos y llave', onElegir: () => {} }),
      ),
    ),
    sec(
      'Pizarrón (vista previa del fixture)',
      h(
        ui.Pizarron,
        { titulo: 'FECHA 1 DE 7', detalle: 'F5 · 50′ · 3/1 pts' },
        ...[[0, 3], [1, 2]].map(([x, y]) =>
          h(
            ui.LineaPizarron,
            { key: x },
            h(Fragment, null, h('span', null, equipos[x][0])),
            h('span', { className: 'ptr-led ptr-pizarron__resalte' }, 'vs'),
            h('span', null, equipos[y] ? equipos[y][0] : 'Rayo Barrial'),
          ),
        ),
      ),
    ),
    sec(
      'Plano',
      h(
        'svg',
        { viewBox: '0 0 520 150', width: '100%', style: { maxWidth: 640, display: 'block', background: 'color-mix(in srgb, var(--ptr-cesped) 22%, var(--ptr-papel))', borderRadius: 4 } },
        h(ui.CanchaSvg, { x: 14, y: 14, ancho: 140, alto: 80, estado: 'en-juego', etiqueta: 'Cancha 1 · F5 · Ruiz' }),
        h(ui.CanchaSvg, { x: 184, y: 14, ancho: 140, alto: 80, estado: 'reservada', etiqueta: 'Cancha 2 · F5 · García' }),
        h(ui.CanchaSvg, { x: 354, y: 14, ancho: 140, alto: 80, estado: 'libre', etiqueta: 'Cancha 3 · F7 · Libre' }),
      ),
    ),
    sec('Caja', fila(...[4000, 9000, 24000].map((v) => h(ui.Tarjeta, { costura: true, reflector: true, acento: true, key: v, style: { padding: 10, fontSize: 24 } }, h(ui.Importe, { valor: v }))))),
  ),
);

const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sistema visual Potrero</title>
<!-- En la app real las fuentes salen de @canchas/ui/fuentes.css (offline). Acá, para abrir el HTML suelto: -->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600&family=Barlow:wght@400;500&family=Share+Tech+Mono&display=swap">
<style>body{margin:0}${css}</style></head>
<body>${renderToStaticMarkup(pagina)}
<script>${pique}
const app=document.getElementById('app');instalarPique(app);
document.getElementById('tema').onclick=e=>{const n=app.dataset.tema==='dia'?'noche':'dia';app.dataset.tema=n;e.target.textContent=n==='dia'?'Modo noche':'Modo día'};
</script></body></html>`;

await writeFile(join(raiz, 'demo/index.html'), html);
console.log('demo/index.html generado');
