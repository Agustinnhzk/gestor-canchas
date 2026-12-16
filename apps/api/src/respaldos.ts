/**
 * Respaldos automáticos de la base: una copia consistente por día (API de backup de SQLite),
 * en la carpeta de datos y, si el predio configuró una, también en una carpeta extra
 * (pendrive, carpeta sincronizada con Google Drive…). Se conservan los últimos 30.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { type BaseDeDatos, predio, respaldar } from '@canchas/db';
import { ID_PREDIO } from './servicios.js';

const PREFIJO = 'predio-';
const CONSERVAR = 30;

export interface InfoRespaldo {
  archivo: string;
  bytes: number;
  creado: string;
}

export function listarRespaldos(carpeta: string): InfoRespaldo[] {
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .filter((f) => f.startsWith(PREFIJO) && f.endsWith('.sqlite'))
    .map((archivo) => {
      const s = statSync(join(carpeta, archivo));
      return { archivo, bytes: s.size, creado: s.mtime.toISOString() };
    })
    .sort((a, b) => b.archivo.localeCompare(a.archivo));
}

/** Nombre seguro para descargar: solo archivos de respaldo de esa carpeta. */
export function rutaRespaldo(carpeta: string, archivo: string): string | null {
  if (!/^predio-\d{4}-\d{2}-\d{2}_\d{4}(-\d+)?\.sqlite$/.test(archivo)) return null;
  const ruta = join(carpeta, archivo);
  return existsSync(ruta) ? ruta : null;
}

export async function crearRespaldo(db: BaseDeDatos, carpeta: string, ahora = new Date()): Promise<{ archivo: string; copiaExtra: string | null; errorCopiaExtra: string | null }> {
  mkdirSync(carpeta, { recursive: true });
  const p = (n: number) => String(n).padStart(2, '0');
  const base = `${PREFIJO}${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}_${p(ahora.getHours())}${p(ahora.getMinutes())}`;
  let archivo = `${base}.sqlite`;
  for (let i = 2; existsSync(join(carpeta, archivo)); i++) archivo = `${base}-${i}.sqlite`;
  await respaldar(db, join(carpeta, archivo));

  // Rotación: quedan los últimos CONSERVAR.
  for (const viejo of listarRespaldos(carpeta).slice(CONSERVAR)) rmSync(join(carpeta, viejo.archivo), { force: true });

  let copiaExtra: string | null = null;
  let errorCopiaExtra: string | null = null;
  const extra = db.select({ c: predio.carpetaRespaldo }).from(predio).where(eq(predio.id, ID_PREDIO)).get()?.c;
  if (extra) {
    try {
      mkdirSync(extra, { recursive: true });
      copiaExtra = join(extra, archivo);
      copyFileSync(join(carpeta, archivo), copiaExtra);
    } catch (e) {
      errorCopiaExtra = `No se pudo copiar a ${extra}: ${(e as Error).message}`;
      copiaExtra = null;
    }
  }
  return { archivo, copiaExtra, errorCopiaExtra };
}

/** Revisa cada hora y hace un respaldo si el último tiene más de `cadaHoras`. Devuelve una función para detenerlo. */
export function programarRespaldos(db: BaseDeDatos, carpeta: string, cadaHoras = 24, registrar: (m: string) => void = console.log): () => void {
  const revisar = async () => {
    const ultimo = listarRespaldos(carpeta)[0];
    const edadHoras = ultimo ? (Date.now() - new Date(ultimo.creado).getTime()) / 3_600_000 : Infinity;
    if (edadHoras < cadaHoras) return;
    try {
      const r = await crearRespaldo(db, carpeta);
      registrar(`Respaldo creado: ${r.archivo}${r.copiaExtra ? ` (copia en ${r.copiaExtra})` : ''}`);
      if (r.errorCopiaExtra) registrar(r.errorCopiaExtra);
    } catch (e) {
      registrar(`Error al respaldar: ${(e as Error).message}`);
    }
  };
  void revisar();
  const id = setInterval(() => void revisar(), 60 * 60 * 1000);
  return () => clearInterval(id);
}
