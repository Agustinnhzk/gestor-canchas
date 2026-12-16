import { eq } from 'drizzle-orm';
import { type MotivoTelefonoInvalido, normalizarTelefonoAR } from '@canchas/core';
import { type BaseDeDatos, clientes, uuidv7 } from '@canchas/db';
import { ErrorApi } from './errores.js';
import { ahoraIso } from './servicios.js';

const MENSAJES: Record<MotivoTelefonoInvalido, string> = {
  vacio: 'Ingresá un teléfono',
  'falta-caracteristica': 'Cargá el teléfono con código de área',
  'largo-invalido': 'El teléfono no tiene la cantidad de números correcta',
  ambiguo: 'No se pudo interpretar el 15: cargá el teléfono con código de área',
};

/** Normaliza o lanza un error 400 con un mensaje claro para el mostrador. */
export function telefonoNormalizado(entrada: string, caracteristica: string): string {
  const r = normalizarTelefonoAR(entrada, { caracteristica });
  if (!r.ok) throw new ErrorApi(400, 'telefono-invalido', MENSAJES[r.motivo], { motivo: r.motivo });
  return r.nacional;
}

/**
 * Busca el cliente por teléfono o lo crea. Si ya existe, conserva su nombre
 * (el encargado puede tipear "Pablo" y el cliente estar como "Pablo Ruiz").
 */
export function obtenerOCrearCliente(
  db: BaseDeDatos,
  datos: { telefono: string; nombre: string; email?: string | undefined },
  caracteristica: string,
): { id: string; nombre: string; telefono: string; nuevo: boolean } {
  const telefono = telefonoNormalizado(datos.telefono, caracteristica);
  const existente = db.select().from(clientes).where(eq(clientes.telefono, telefono)).get();
  if (existente) {
    if (existente.eliminadoEn) {
      db.update(clientes).set({ eliminadoEn: null, actualizadoEn: ahoraIso() }).where(eq(clientes.id, existente.id)).run();
    }
    if (datos.email && !existente.email) {
      db.update(clientes).set({ email: datos.email, actualizadoEn: ahoraIso() }).where(eq(clientes.id, existente.id)).run();
    }
    return { id: existente.id, nombre: existente.nombre, telefono, nuevo: false };
  }
  const id = uuidv7();
  db.insert(clientes).values({ id, nombre: datos.nombre, telefono, email: datos.email ?? null }).run();
  return { id, nombre: datos.nombre, telefono, nuevo: true };
}
