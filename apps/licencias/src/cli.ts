#!/usr/bin/env node
/**
 * Uso (desde la raíz del proyecto):
 *   pnpm licencias claves
 *   pnpm licencias emitir --predio "Complejo La Redonda" --plan basico --modulos torneos --soporte mensual --hasta 2027-12-31 --telefono 3415551234
 *   pnpm licencias verificar <código>
 *   pnpm licencias lista
 *
 * La carpeta privada se puede cambiar con --carpeta o la variable CANCHAS_LICENCIAS.
 */

import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { verificarLicencia } from '@canchas/core';
import { crearClaves, emitir, leerClave, leerRegistro, rutas } from './emision.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    carpeta: { type: 'string' },
    predio: { type: 'string' },
    plan: { type: 'string', default: 'basico' },
    modulos: { type: 'string', default: '' },
    soporte: { type: 'string', default: 'pago-unico' },
    hasta: { type: 'string' },
    telefono: { type: 'string' },
    notas: { type: 'string' },
    equipo: { type: 'string' },
    /** Copia el código al portapapeles (Windows). Lo usa el kit del pendrive. */
    copiar: { type: 'boolean', default: false },
  },
});

const r = rutas(resolve(values.carpeta ?? process.env.CANCHAS_LICENCIAS ?? 'licencias-privado'));
const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
const [comando, arg] = positionals;

try {
  switch (comando) {
    case 'claves': {
      const { publica } = crearClaves(r);
      // La pública no es secreta: se guarda en el proyecto para que la usen el servidor y el instalador.
      mkdirSync(resolve('config'), { recursive: true });
      writeFileSync(resolve('config', 'clave-publica.txt'), publica + '\n');
      console.log(`Claves creadas en ${r.carpeta}`);
      console.log('Clave pública copiada a config/clave-publica.txt (esa sí se sube al repo).');
      console.log(`Clave pública (va en cada instalación como CANCHAS_CLAVE_PUBLICA):\n${publica}`);
      console.log('\nIMPORTANTE: hacé una copia de privada.key en un lugar seguro. Si la perdés, no vas a poder emitir más licencias para las instalaciones existentes.');
      break;
    }
    case 'emitir': {
      const plan = values.plan === 'pro' ? 'pro' : values.plan === 'basico' ? 'basico' : null;
      if (!plan) throw new Error('--plan tiene que ser basico o pro');
      const modulos = (values.modulos ?? '').split(/[,+]/).map((m) => m.trim()).filter(Boolean);
      for (const m of modulos) if (m !== 'torneos' && m !== 'caja') throw new Error(`Módulo desconocido: ${m} (opciones: torneos, caja)`);
      const soporte = values.soporte === 'mensual' ? 'mensual' : values.soporte === 'pago-unico' ? 'pago-unico' : null;
      if (!soporte) throw new Error('--soporte tiene que ser pago-unico o mensual');
      if (!values.predio?.trim()) throw new Error('Falta el nombre del predio');
      if (values.hasta && !/^\d{4}-\d{2}-\d{2}$/.test(values.hasta)) throw new Error('La fecha tiene que ser AAAA-MM-DD, por ejemplo 2027-12-31');
      const anioSiguiente = `${Number(hoy.slice(0, 4)) + 1}${hoy.slice(4)}`;
      const res = emitir(r, {
        predio: values.predio ?? '',
        plan,
        modulos: modulos as ('torneos' | 'caja')[],
        soporte,
        soporteHasta: values.hasta ?? anioSiguiente,
        telefono: values.telefono,
        notas: values.notas,
        equipo: values.equipo,
        hoy,
      });
      console.log(`Licencia ${res.licencia.id} para "${res.licencia.predio}" (${res.licencia.plan}${res.licencia.modulos.length ? ' + ' + res.licencia.modulos.join(', ') : ''})`);
      console.log(res.licencia.equipo ? `Solo funciona en la PC ${res.licencia.equipo}` : 'ATENCIÓN: esta licencia no tiene código de equipo y el programa instalado la va a rechazar.');
      console.log(`Guardada en ${res.archivo}\n`);
      console.log(res.codigo);
      if (values.copiar && process.platform === 'win32') {
        execSync('clip', { input: res.codigo });
        console.log('\n>> Código copiado. Pegalo con Ctrl+V en la pantalla de Activación o en Ajustes > Licencia.');
      }
      break;
    }
    case 'verificar': {
      if (!arg) throw new Error('Pasá el código: pnpm licencias verificar <código>');
      const v = verificarLicencia(arg, leerClave(r.publica), hoy);
      if (!v.ok) throw new Error(`Código inválido (${v.motivo})`);
      console.log(JSON.stringify({ ...v.licencia, soporteVigente: v.soporteVigente }, null, 2));
      break;
    }
    case 'lista': {
      const filas = leerRegistro(r);
      if (!filas.length) console.log('Todavía no emitiste licencias.');
      else console.table(filas.map(({ codigo: _c, ...resto }) => resto));
      break;
    }
    default:
      console.log('Comandos: claves | emitir | verificar <código> | lista');
      console.log('Ejemplo: pnpm licencias emitir --predio "Complejo La Redonda" --plan basico --modulos torneos --soporte mensual --hasta 2027-12-31');
  }
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exit(1);
}
