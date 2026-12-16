// Genera dist/potrero.css (variables + texturas + clases base) y dist/fuentes.css.
// Corre después de tsc: importa los módulos ya compilados en dist/.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { aKebab, fijos, temas, tipografia, variablesCss } from '../dist/tokens.js';
import { cursorPelota, svgADataUri, svgDesgaste, svgPelota, variablesTexturas } from '../dist/texturas.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const bloque = (sel, vars) => `${sel} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n`;

const comunes = {
  ...Object.fromEntries(Object.entries(fijos).map(([k, v]) => [`--ptr-${aKebab(k)}`, v])),
  '--ptr-fuente-condensada': tipografia.condensada,
  '--ptr-fuente-texto': tipografia.texto,
  '--ptr-fuente-tablero': tipografia.tablero,
  '--ptr-cursor': cursorPelota(24),
  '--ptr-pelota': svgADataUri(svgPelota(44)),
  '--ptr-desgaste': svgADataUri(svgDesgaste()),
};

const css = [
  '/* Generado por scripts/generar-css.mjs — no editar a mano. */',
  bloque('.ptr-root', { ...comunes, ...variablesCss(temas.dia), ...variablesTexturas(temas.dia) }),
  bloque(".ptr-root[data-tema='noche']", { ...variablesCss(temas.noche), ...variablesTexturas(temas.noche) }),
  await readFile(join(raiz, 'src/css/potrero.base.css'), 'utf8'),
].join('\n');

// Fuentes empaquetadas (sin Google Fonts): la versión instalada funciona sin internet.
const fuentes = [
  '/* Fuentes locales del sistema Potrero. Importar una vez en la app. */',
  "@import '@fontsource/barlow/400.css';",
  "@import '@fontsource/barlow/500.css';",
  "@import '@fontsource/barlow-condensed/500.css';",
  "@import '@fontsource/barlow-condensed/600.css';",
  "@import '@fontsource/share-tech-mono/400.css';",
  '',
].join('\n');

await writeFile(join(raiz, 'dist/potrero.css'), css);
await writeFile(join(raiz, 'dist/fuentes.css'), fuentes);
console.log(`potrero.css: ${(css.length / 1024).toFixed(1)} KB`);
