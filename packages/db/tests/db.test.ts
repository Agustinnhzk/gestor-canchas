import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { abrirBase, canchas, clientes, respaldar, turnos, usuarios, uuidv7 } from '../src/index.js';

const dir = mkdtempSync(join(tmpdir(), 'canchas-db-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('uuidv7', () => {
  it('formato válido de versión 7 y variante RFC', () => {
    expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('ordenables por momento de creación, incluso en el mismo milisegundo', () => {
    const ids = [uuidv7(1000), uuidv7(1000), uuidv7(1000), uuidv7(2000)];
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(4);
  });
});

describe('abrirBase', () => {
  it('aplica migraciones y crea las tablas', () => {
    const db = abrirBase(':memory:');
    const tablas = db.$client
      .prepare("select name from sqlite_master where type='table' and name not like '\\_\\_%' escape '\\' and name != 'sqlite_sequence' order by name")
      .all()
      .map((r) => (r as { name: string }).name);
    expect(tablas).toEqual(['acreditaciones', 'arbitros', 'auditoria', 'canchas', 'clientes', 'designaciones', 'equipos', 'espera', 'eventos', 'jugadores', 'pagos', 'partidos', 'predio', 'productos', 'torneos', 'turnos', 'usuarios']);
  });

  it('las claves foráneas están activas', () => {
    const db = abrirBase(':memory:');
    expect(() =>
      db.insert(turnos).values({ id: uuidv7(), canchaId: 'no-existe', fecha: '2026-12-14', inicio: '20:00', duracionMin: 60, tipo: 'turno', estado: 'reservado', precio: 1 }).run(),
    ).toThrow(/FOREIGN KEY/);
  });

  it('el teléfono de cliente es único', () => {
    const db = abrirBase(':memory:');
    db.insert(clientes).values({ id: uuidv7(), nombre: 'A', telefono: '3415551234' }).run();
    expect(() => db.insert(clientes).values({ id: uuidv7(), nombre: 'B', telefono: '3415551234' }).run()).toThrow(/UNIQUE/);
  });

  it('JSON y booleanos se guardan y leen tipados', () => {
    const db = abrirBase(':memory:');
    const id = uuidv7();
    db.insert(canchas).values({ id, nombre: 'Cancha 3', tipo: 'F7', precioHora: 30000, componentes: ['a', 'b'] }).run();
    const c = db.select().from(canchas).where(eq(canchas.id, id)).get()!;
    expect(c.componentes).toEqual(['a', 'b']);
    expect(c.activa).toBe(true);
    expect(c.creadoEn).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('archivo en disco con WAL y respaldo consistente', async () => {
    const ruta = join(dir, 'predio.sqlite');
    const db = abrirBase(ruta);
    expect(db.$client.pragma('journal_mode', { simple: true })).toBe('wal');
    db.insert(usuarios).values({ id: uuidv7(), nombre: 'Lucas', rol: 'admin', pinHash: 'x:y' }).run();
    const copia = join(dir, 'respaldo.sqlite');
    await respaldar(db, copia);
    const restaurada = abrirBase(copia);
    expect(restaurada.select().from(usuarios).all()).toHaveLength(1);
    // En Windows un archivo abierto no se puede borrar: se cierran antes de limpiar.
    restaurada.$client.close();
    db.$client.close();
  });
});
