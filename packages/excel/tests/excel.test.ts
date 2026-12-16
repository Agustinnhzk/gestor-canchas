import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { leerFilas, libro, parsearCsv, plantillaClientes, validarClientes } from '../src/index.js';

describe('exportar', () => {
  it('arma un xlsx con encabezado, filas y formato de pesos', async () => {
    const buf = await libro<{ n: string; m: number }>('Caja', [{ titulo: 'Concepto', valor: (f) => f.n }, { titulo: 'Monto', valor: (f) => f.m, formato: 'pesos' }], [{ n: 'Turno', m: 28000 }]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet('Caja')!;
    expect(ws.getRow(1).values).toEqual([undefined, 'Concepto', 'Monto']);
    expect(ws.getCell('B2').value).toBe(28000);
    expect(ws.getColumn(2).numFmt).toBe('"$"#,##0');
  });
});

describe('importar clientes', () => {
  it('la plantilla se vuelve a leer y valida sin errores', async () => {
    const filas = await leerFilas(await plantillaClientes(), 'plantilla.xlsx');
    const r = validarClientes(filas, '341');
    expect(r.errores).toEqual([]);
    expect(r.validas.map((v) => v.telefono)).toEqual(['3415551234', '3415552201']);
  });

  it('CSV con ; (Excel en español), comillas y encabezados con tilde', () => {
    const filas = parsearCsv('Nombre y apellido;Celular;Mail\n"Ruiz; Pablo";0341 15 555-1234;\nAna;555 0000;ana@x.com\n');
    expect(filas[1]).toEqual(['Ruiz; Pablo', '0341 15 555-1234', '']);
    const r = validarClientes(filas, '341');
    expect(r.validas).toHaveLength(2);
  });

  it('reporta errores por fila: sin nombre, teléfono inválido, repetido y email', () => {
    const filas = parsearCsv('Nombre,Teléfono,Email\n,3415551234,\nJuan,12,\nAna,3415551234,\nBeto,3415551234,\nCaro,3415552222,mal-mail\n');
    const r = validarClientes(filas, '341');
    expect(r.errores).toEqual([
      { fila: 2, motivo: 'Falta el nombre' },
      { fila: 3, motivo: 'Teléfono inválido: "12"' },
      { fila: 5, motivo: 'Teléfono repetido en el archivo' },
      { fila: 6, motivo: 'Email inválido: "mal-mail"' },
    ]);
    expect(r.validas.map((v) => v.nombre)).toEqual(['Ana']);
  });

  it('archivo sin las columnas necesarias', () => {
    expect(validarClientes([['Apodo', 'Edad']], '341').errores[0]!.motivo).toMatch(/Faltan las columnas/);
  });

  it('formatos no soportados', async () => {
    await expect(leerFilas(Buffer.from('x'), 'clientes.pdf')).rejects.toThrow(/xlsx o .csv/);
  });
});
