/**
 * Emisión de licencias. Todo vive en una carpeta privada del vendedor
 * (por defecto `licencias-privado/` en la raíz del proyecto, fuera de git):
 *
 *   licencias-privado/
 *   ├── privada.key     clave para firmar (NO compartir, NO subir a GitHub)
 *   ├── publica.key     va dentro de cada instalación para verificar
 *   ├── registro.csv    un renglón por licencia emitida (tu registro de clientes)
 *   └── emitidas/       un .txt por licencia con el código para pasarle al predio
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { type Licencia, type Modulo, type Plan, type Soporte, firmarLicencia, generarClaves, normalizarEquipo, verificarLicencia } from '@canchas/core';

export interface Rutas {
  carpeta: string;
  privada: string;
  publica: string;
  registro: string;
  emitidas: string;
}

export function rutas(carpeta: string): Rutas {
  return {
    carpeta,
    privada: join(carpeta, 'privada.key'),
    publica: join(carpeta, 'publica.key'),
    registro: join(carpeta, 'registro.csv'),
    emitidas: join(carpeta, 'emitidas'),
  };
}

export function crearClaves(r: Rutas): { publica: string } {
  if (existsSync(r.privada)) {
    throw new Error(`Ya existe una clave en ${r.privada}. Si la reemplazás, las licencias ya emitidas dejan de valer.`);
  }
  mkdirSync(r.carpeta, { recursive: true });
  const { privada, publica } = generarClaves();
  writeFileSync(r.privada, privada + '\n', { mode: 0o600 });
  writeFileSync(r.publica, publica + '\n');
  return { publica };
}

export function leerClave(ruta: string): string {
  if (!existsSync(ruta)) throw new Error(`No encuentro ${ruta}. Corré primero: pnpm licencias claves`);
  return readFileSync(ruta, 'utf8').trim();
}

// "equipo" va al final para que los registros viejos (sin esa columna) se sigan leyendo bien.
const ENCABEZADO = 'emitida,id,predio,plan,modulos,soporte,soporte_hasta,telefono,notas,codigo,equipo\n';
const csv = (v: string) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

export interface DatosEmision {
  predio: string;
  plan: Plan;
  modulos: Modulo[];
  soporte: Soporte;
  soporteHasta: string;
  telefono?: string | undefined;
  notas?: string | undefined;
  /** Código de la PC del cliente (lo ve en la pantalla de activación). */
  equipo?: string | undefined;
  hoy: string;
}

export function emitir(r: Rutas, d: DatosEmision): { codigo: string; archivo: string; licencia: Licencia } {
  if (!d.predio.trim()) throw new Error('Falta el nombre del predio');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.soporteHasta)) throw new Error('La fecha de soporte va como AAAA-MM-DD');
  if (d.soporteHasta < d.hoy) throw new Error('El soporte no puede vencer antes de hoy');
  const equipo = d.equipo ? normalizarEquipo(d.equipo) : undefined;
  if (d.equipo && !equipo) throw new Error('El código de equipo tiene que tener 12 letras/números, como AB12-CD34-EF56');
  const licencia: Licencia = {
    v: 1,
    id: `lic_${randomUUID().slice(0, 8)}`,
    predio: d.predio.trim(),
    plan: d.plan,
    modulos: [...new Set(d.modulos)],
    soporte: d.soporte,
    emitida: d.hoy,
    soporteHasta: d.soporteHasta,
    ...(equipo ? { equipo } : {}),
  };
  const privada = leerClave(r.privada);
  const codigo = firmarLicencia(licencia, privada);
  // Control: se verifica con la pública antes de entregarlo.
  const control = verificarLicencia(codigo, leerClave(r.publica), d.hoy);
  if (!control.ok) throw new Error('La licencia no se pudo verificar con la clave pública: revisá que privada.key y publica.key sean del mismo par');

  mkdirSync(r.emitidas, { recursive: true });
  const nombre = `${d.hoy}_${licencia.predio.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}_${licencia.id}.txt`;
  const archivo = join(r.emitidas, nombre);
  writeFileSync(
    archivo,
    [
      `Licencia del gestor de canchas`,
      `Predio: ${licencia.predio}`,
      `Plan: ${licencia.plan === 'pro' ? 'Pro' : 'Básico'}${licencia.modulos.length ? ` + ${licencia.modulos.join(', ')}` : ''}`,
      `Soporte: ${licencia.soporte === 'mensual' ? 'mantenimiento mensual' : 'pago único'} hasta ${licencia.soporteHasta}`,
      `PC: ${licencia.equipo ?? 'cualquiera (sin atar a un equipo)'}`,
      '',
      'Código (pegarlo en Ajustes → Licencia, o en la pantalla de activación):',
      codigo,
      '',
    ].join('\n'),
  );
  if (!existsSync(r.registro)) writeFileSync(r.registro, ENCABEZADO);
  else {
    const actual = readFileSync(r.registro, 'utf8');
    if (!actual.startsWith(ENCABEZADO)) writeFileSync(r.registro, ENCABEZADO + actual.slice(actual.indexOf('\n') + 1));
  }
  appendFileSync(
    r.registro,
    [licencia.emitida, licencia.id, licencia.predio, licencia.plan, licencia.modulos.join('+'), licencia.soporte, licencia.soporteHasta, d.telefono ?? '', d.notas ?? '', codigo, licencia.equipo ?? ''].map(csv).join(',') + '\n',
  );
  return { codigo, archivo, licencia };
}

export function leerRegistro(r: Rutas): Record<string, string>[] {
  if (!existsSync(r.registro)) return [];
  const [enc, ...filas] = readFileSync(r.registro, 'utf8').trim().split('\n');
  const cols = enc!.split(',');
  return filas.map((f) => {
    const valores: string[] = [];
    let actual = '';
    let comillas = false;
    for (let i = 0; i < f.length; i++) {
      const ch = f[i]!;
      if (comillas && ch === '"' && f[i + 1] === '"') { actual += '"'; i++; }
      else if (ch === '"') comillas = !comillas;
      else if (ch === ',' && !comillas) { valores.push(actual); actual = ''; }
      else actual += ch;
    }
    valores.push(actual);
    return Object.fromEntries(cols.map((c, i) => [c, valores[i] ?? '']));
  });
}
