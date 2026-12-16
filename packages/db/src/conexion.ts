import Database from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as schema from './schema.js';

export type BaseDeDatos = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

/** Carpeta de migraciones SQL generadas por drizzle-kit (va junto al paquete). */
export const CARPETA_MIGRACIONES = join(dirname(fileURLToPath(import.meta.url)), '..', 'migraciones');

/**
 * Abre la base y aplica las migraciones pendientes.
 * `ruta` = archivo .sqlite, o ':memory:' para tests.
 * `migraciones` permite indicar otra carpeta (la app de escritorio las lleva empaquetadas).
 */
export function abrirBase(ruta: string, opciones: { migraciones?: string } = {}): BaseDeDatos {
  const sqlite = new Database(ruta);
  // WAL: lecturas y escrituras concurrentes sin bloquear la agenda; FK siempre activas.
  if (ruta !== ':memory:') sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');
  const db = drizzle(sqlite, { schema }) as BaseDeDatos;
  migrate(db, { migrationsFolder: opciones.migraciones ?? CARPETA_MIGRACIONES });
  return db;
}

/** Copia de seguridad consistente aunque la app esté en uso (API de backup de SQLite). */
export async function respaldar(db: BaseDeDatos, destino: string): Promise<void> {
  await db.$client.backup(destino);
}
