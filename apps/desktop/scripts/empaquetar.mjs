// Arma build/app: la carpeta que electron-builder convierte en instalador.
//   main.mjs      proceso principal + API + base, todo en un archivo (esbuild)
//   preload.cjs   puente con la interfaz
//   web/          build de apps/web
//   migraciones/  SQL de packages/db
//   package.json  solo con las dependencias nativas (better-sqlite3) y el actualizador
// Requisito: haber corrido antes el build del monorepo (pnpm build).
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const desktop = join(aqui, '..');
const raiz = join(desktop, '..', '..');
const salida = join(desktop, 'build', 'app');

const web = join(raiz, 'apps', 'web', 'dist');
if (!existsSync(join(web, 'index.html'))) throw new Error('Falta la build de la web: corré "pnpm build" en la raíz primero.');

const archivoClave = join(raiz, 'config', 'clave-publica.txt');
const clavePublica = process.env.CANCHAS_CLAVE_PUBLICA ?? (existsSync(archivoClave) ? readFileSync(archivoClave, 'utf8').trim() : '');
if (!/^[0-9a-f]{64}$/.test(clavePublica)) {
  throw new Error('Falta la clave pública de licencias: corré "pnpm licencias claves" (crea config/clave-publica.txt) o definí CANCHAS_CLAVE_PUBLICA.');
}

rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });

const pkgRaiz = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8'));
const pkgDb = JSON.parse(readFileSync(join(raiz, 'packages', 'db', 'package.json'), 'utf8'));
const pkgDesktop = JSON.parse(readFileSync(join(desktop, 'package.json'), 'utf8'));

await build({
  entryPoints: [join(desktop, 'src', 'main.ts')],
  outfile: join(salida, 'main.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['electron', 'better-sqlite3', 'electron-updater'],
  define: { __CLAVE_PUBLICA__: JSON.stringify(clavePublica) },
  // Algunas dependencias usan require(): en un bundle ESM hace falta crearlo.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  legalComments: 'none',
  logLevel: 'warning',
});
await build({
  entryPoints: [join(desktop, 'src', 'preload.cts')],
  outfile: join(salida, 'preload.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['electron'],
  logLevel: 'warning',
});

cpSync(web, join(salida, 'web'), { recursive: true });
cpSync(join(raiz, 'packages', 'db', 'migraciones'), join(salida, 'migraciones'), { recursive: true });

writeFileSync(
  join(salida, 'package.json'),
  JSON.stringify(
    {
      name: 'gestor-canchas',
      productName: 'Gestor de canchas',
      version: pkgRaiz.version,
      description: 'Gestión de turnos, torneos y caja para predios de fútbol',
      author: 'RAM',
      main: 'main.mjs',
      type: 'module',
      dependencies: {
        'better-sqlite3': pkgDb.dependencies['better-sqlite3'],
        'electron-updater': pkgDesktop.dependencies['electron-updater'],
      },
    },
    null,
    2,
  ),
);
console.log(`Listo: ${salida}`);
