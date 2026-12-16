/** Cliente de la API. Guarda el token y traduce los errores a mensajes para el mostrador. */

const CLAVE_TOKEN = 'canchas.token';

export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalle?: unknown,
  ) {
    super(mensaje);
  }
}

let alPerderSesion: (() => void) | null = null;
export function siSePierdeLaSesion(fn: () => void) {
  alPerderSesion = fn;
}

export const token = {
  leer: () => localStorage.getItem(CLAVE_TOKEN),
  guardar: (t: string) => localStorage.setItem(CLAVE_TOKEN, t),
  borrar: () => localStorage.removeItem(CLAVE_TOKEN),
};

export async function api<T>(metodo: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', ruta: string, cuerpo?: unknown): Promise<T> {
  const t = token.leer();
  let res: Response;
  try {
    res = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: {
        ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(t ? { authorization: `Bearer ${t}` } : {}),
      },
      ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}),
    });
  } catch {
    throw new ErrorApi(0, 'sin-conexion', 'No se pudo conectar con el sistema. ¿Está abierto el programa?');
  }
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && datos.error === 'sin-sesion') {
      token.borrar();
      alPerderSesion?.();
    }
    throw new ErrorApi(res.status, datos.error ?? 'desconocido', datos.mensaje ?? 'Ocurrió un error', datos.detalle);
  }
  return datos as T;
}

export const get = <T>(ruta: string) => api<T>('GET', ruta);
export const post = <T>(ruta: string, cuerpo?: unknown) => api<T>('POST', ruta, cuerpo ?? {});
export const patch = <T>(ruta: string, cuerpo: unknown) => api<T>('PATCH', ruta, cuerpo);
export const put = <T>(ruta: string, cuerpo: unknown) => api<T>('PUT', ruta, cuerpo);

/** Descarga un archivo de la API (con sesión) y lo guarda en la PC. */
export async function descargar(ruta: string, nombreSugerido: string): Promise<void> {
  const t = token.leer();
  const res = await fetch(`/api${ruta}`, { headers: t ? { authorization: `Bearer ${t}` } : {} });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new ErrorApi(res.status, d.error ?? 'desconocido', d.mensaje ?? 'No se pudo descargar');
  }
  const nombre = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? nombreSugerido;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Sube un archivo crudo (importaciones). */
export async function subirArchivo<T>(ruta: string, archivo: File): Promise<T> {
  const t = token.leer();
  const res = await fetch(`/api${ruta}`, {
    method: 'POST',
    headers: { 'x-nombre-archivo': archivo.name, ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: archivo,
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new ErrorApi(res.status, d.error ?? 'desconocido', d.mensaje ?? 'No se pudo subir el archivo', d.detalle);
  return d as T;
}
