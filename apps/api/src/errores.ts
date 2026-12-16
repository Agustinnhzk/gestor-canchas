import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from '@canchas/contracts';

/** Error de negocio con código estable (la web lo usa para mostrar el mensaje correcto). */
export class ErrorApi extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly codigo: string,
    mensaje: string,
    readonly detalle?: unknown,
  ) {
    super(mensaje);
  }
}

export const noEncontrado = (que: string) => new ErrorApi(404, 'no-encontrado', `${que} no existe`);
export const prohibido = (mensaje = 'Tu usuario no tiene permiso para esta acción') => new ErrorApi(403, 'prohibido', mensaje);

/** Lee y valida el cuerpo JSON con un esquema de @canchas/contracts. */
export async function leerCuerpo<S extends z.ZodType>(c: Context, esquema: S): Promise<z.output<S>> {
  let datos: unknown;
  try {
    datos = await c.req.json();
  } catch {
    throw new ErrorApi(400, 'json-invalido', 'El cuerpo de la solicitud no es JSON válido');
  }
  return validar(esquema, datos);
}

export function validar<S extends z.ZodType>(esquema: S, datos: unknown): z.output<S> {
  const r = esquema.safeParse(datos);
  if (!r.success) {
    throw new ErrorApi(
      400,
      'validacion',
      r.error.issues[0]?.message ?? 'Datos inválidos',
      r.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    );
  }
  return r.data;
}

export function manejarError(err: Error, c: Context) {
  if (err instanceof ErrorApi) {
    return c.json({ error: err.codigo, mensaje: err.message, detalle: err.detalle }, err.status);
  }
  console.error(err);
  return c.json({ error: 'interno', mensaje: 'Ocurrió un error inesperado' }, 500);
}
