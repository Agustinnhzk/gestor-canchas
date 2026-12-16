/**
 * Planillas del gestor de canchas.
 * - Exportar: clientes, turnos y caja a .xlsx con formato (encabezado verde, filtros, montos).
 * - Importar clientes desde .xlsx o .csv con validación fila por fila (vista previa antes de guardar).
 */

import ExcelJS from 'exceljs';
import { normalizarTelefonoAR } from '@canchas/core';

export interface Columna<T> {
  titulo: string;
  valor: (fila: T) => string | number | null;
  ancho?: number;
  /** 'pesos' aplica formato de moneda. */
  formato?: 'pesos';
}

const VERDE = 'FF10371E';

/** Arma un .xlsx de una hoja con encabezado, filtros y paneles congelados. */
export async function libro<T>(hoja: string, columnas: Columna<T>[], filas: T[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Gestor de canchas';
  wb.created = new Date();
  const ws = wb.addWorksheet(hoja, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columnas.map((c) => ({ header: c.titulo, width: c.ancho ?? Math.max(12, c.titulo.length + 4) }));
  for (const f of filas) ws.addRow(columnas.map((c) => c.valor(f)));
  const encabezado = ws.getRow(1);
  encabezado.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
  columnas.forEach((c, i) => {
    if (c.formato === 'pesos') ws.getColumn(i + 1).numFmt = '"$"#,##0';
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------------------------------------------------------------------
// Importación de clientes
// ---------------------------------------------------------------------------

export const COLUMNAS_CLIENTES = ['Nombre', 'Teléfono', 'Email'] as const;

export async function plantillaClientes(): Promise<Buffer> {
  return libro<[string, string, string]>(
    'Clientes',
    COLUMNAS_CLIENTES.map((titulo, i) => ({ titulo, valor: (f) => f[i]!, ancho: i === 1 ? 20 : 28 })),
    [
      ['Pablo Ruiz', '0341 15 555-1234', 'pablo@ejemplo.com'],
      ['Martín García', '341 555 2201', ''],
    ],
  );
}

export interface FilaCliente {
  fila: number;
  nombre: string;
  telefono: string; // normalizado, 10 dígitos
  email: string | null;
}

export interface ResultadoImportacion {
  validas: FilaCliente[];
  errores: { fila: number; motivo: string }[];
}

const normalizarEncabezado = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');

/** Lee filas crudas de un .xlsx o .csv (primera fila = encabezados). */
export async function leerFilas(datos: Buffer, nombreArchivo: string): Promise<string[][]> {
  if (/\.csv$/i.test(nombreArchivo)) return parsearCsv(datos.toString('utf8').replace(/^﻿/, ''));
  if (!/\.xlsx$/i.test(nombreArchivo)) throw new Error('Formato no soportado: usá .xlsx o .csv');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(datos as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const filas: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const valores = (row.values as unknown[]).slice(1).map((v) => {
      if (v === null || v === undefined) return '';
      if (typeof v === 'object' && 'text' in (v as object)) return String((v as { text: unknown }).text);
      if (typeof v === 'object' && 'result' in (v as object)) return String((v as { result: unknown }).result);
      return String(v);
    });
    filas.push(valores);
  });
  return filas;
}

/** CSV con separador , o ; (Excel en español usa ;) y comillas dobles. */
export function parsearCsv(texto: string): string[][] {
  const primera = texto.split(/\r?\n/, 1)[0] ?? '';
  const sep = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ';' : ',';
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]!;
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (ch === '"') comillas = false;
      else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) {
      fila.push(campo);
      campo = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo);
      if (fila.some((c) => c.trim())) filas.push(fila);
      fila = [];
      campo = '';
    } else campo += ch;
  }
  fila.push(campo);
  if (fila.some((c) => c.trim())) filas.push(fila);
  return filas;
}

/**
 * Valida filas de clientes: encabezados flexibles ("Teléfono", "telefono", "Celular"…),
 * teléfonos normalizados y duplicados dentro del mismo archivo.
 */
export function validarClientes(filas: string[][], caracteristica: string): ResultadoImportacion {
  const resultado: ResultadoImportacion = { validas: [], errores: [] };
  if (filas.length === 0) {
    resultado.errores.push({ fila: 1, motivo: 'El archivo está vacío' });
    return resultado;
  }
  const enc = filas[0]!.map(normalizarEncabezado);
  const col = (...nombres: string[]) => enc.findIndex((e) => nombres.includes(e));
  const iNombre = col('nombre', 'nombreyapellido', 'cliente');
  const iTel = col('telefono', 'celular', 'tel', 'whatsapp');
  const iEmail = col('email', 'mail', 'correo');
  if (iNombre < 0 || iTel < 0) {
    resultado.errores.push({ fila: 1, motivo: 'Faltan las columnas "Nombre" y "Teléfono" en la primera fila' });
    return resultado;
  }
  const vistos = new Set<string>();
  filas.slice(1).forEach((f, i) => {
    const fila = i + 2;
    const nombre = (f[iNombre] ?? '').trim();
    const telCrudo = (f[iTel] ?? '').trim();
    const email = iEmail >= 0 ? (f[iEmail] ?? '').trim() : '';
    if (!nombre && !telCrudo) return;
    if (!nombre) return void resultado.errores.push({ fila, motivo: 'Falta el nombre' });
    const tel = normalizarTelefonoAR(telCrudo, { caracteristica });
    if (!tel.ok) return void resultado.errores.push({ fila, motivo: `Teléfono inválido: "${telCrudo}"` });
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return void resultado.errores.push({ fila, motivo: `Email inválido: "${email}"` });
    if (vistos.has(tel.nacional)) return void resultado.errores.push({ fila, motivo: 'Teléfono repetido en el archivo' });
    vistos.add(tel.nacional);
    resultado.validas.push({ fila, nombre: nombre.slice(0, 80), telefono: tel.nacional, email: email || null });
  });
  return resultado;
}
