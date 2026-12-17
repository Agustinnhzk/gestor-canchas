/**
 * Proceso principal de Electron: arranca el servidor local y abre la ventana.
 * Datos en %APPDATA%\Gestor de canchas\datos (o datos-demo con --demo).
 */

import { BrowserWindow, Menu, app, dialog, ipcMain, shell } from 'electron';
import electronUpdater from 'electron-updater';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { hostname } from 'node:os';
import { codigoEquipo } from '@canchas/core';
import { iniciarServidorLocal } from './servidor-local.js';

declare const __CLAVE_PUBLICA__: string;
const aqui = fileURLToPath(new URL('.', import.meta.url));
const demo = process.argv.includes('--demo');

if (!app.requestSingleInstanceLock()) app.quit();

let ventana: BrowserWindow | null = null;
let cerrarServidor: (() => Promise<void>) | null = null;
let carpetaDatos = '';

/**
 * Identificador de la PC. En Windows: el MachineGuid (cambia solo si se reinstala Windows;
 * en ese caso se emite una licencia nueva). En otros sistemas, el nombre del equipo.
 */
function identificadorEquipo(): string {
  if (process.platform === 'win32') {
    try {
      const salida = execFileSync('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], { encoding: 'utf8', windowsHide: true });
      const guid = /MachineGuid\s+REG_SZ\s+([0-9a-f-]+)/i.exec(salida)?.[1];
      if (guid) return guid;
    } catch {
      /* sigue con el nombre del equipo */
    }
  }
  return hostname();
}

async function arrancar() {
  carpetaDatos = join(app.getPath('userData'), demo ? 'datos-demo' : 'datos');
  let servidor;
  try {
    servidor = await iniciarServidorLocal({
      carpetaDatos,
      carpetaWeb: join(aqui, 'web'),
      migraciones: join(aqui, 'migraciones'),
      clavePublica: __CLAVE_PUBLICA__,
      equipo: codigoEquipo(identificadorEquipo()),
      demo,
    });
  } catch (e) {
    dialog.showErrorBox('No se pudo abrir el sistema', `${(e as Error).message}\n\nCarpeta de datos: ${carpetaDatos}`);
    app.quit();
    return;
  }
  cerrarServidor = servidor.cerrar;

  ventana = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: demo ? 'Gestor de canchas · DEMO' : 'Gestor de canchas',
    backgroundColor: '#10371E',
    show: false,
    webPreferences: { preload: join(aqui, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  ventana.once('ready-to-show', () => ventana?.show());
  ventana.maximize();

  // Solo se navega dentro del sistema; WhatsApp, Google Calendar, etc. se abren en el navegador.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  ventana.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith(servidor.url)) {
      ev.preventDefault();
      if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    }
  });
  await ventana.loadURL(servidor.url);

  if (!demo && app.isPackaged) {
    try {
      await electronUpdater.autoUpdater.checkForUpdatesAndNotify();
    } catch {
      /* sin internet: se vuelve a intentar en el próximo inicio */
    }
  }
}

ipcMain.handle('elegir-carpeta', async () => {
  if (!ventana) return null;
  const r = await dialog.showOpenDialog(ventana, { properties: ['openDirectory', 'createDirectory'], title: 'Carpeta para copiar los respaldos' });
  return r.canceled ? null : (r.filePaths[0] ?? null);
});
ipcMain.handle('abrir-carpeta', async (_e, ruta: string) => {
  await shell.openPath(ruta);
});

Menu.setApplicationMenu(
  Menu.buildFromTemplate([
    {
      label: 'Archivo',
      submenu: [
        { label: 'Abrir carpeta de datos y respaldos', click: () => void shell.openPath(carpetaDatos) },
        { type: 'separator' },
        { label: 'Salir', role: 'quit' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { label: 'Recargar', role: 'reload' },
        { label: 'Pantalla completa', role: 'togglefullscreen' },
        { type: 'separator' },
        { label: 'Agrandar', role: 'zoomIn' },
        { label: 'Achicar', role: 'zoomOut' },
        { label: 'Tamaño normal', role: 'resetZoom' },
      ],
    },
    {
      label: 'Ayuda',
      submenu: [
        demo
          ? { label: 'Volver al sistema real', click: () => { app.relaunch({ args: [] }); app.exit(0); } }
          : { label: 'Abrir la demo de ventas', click: () => { app.relaunch({ args: ['--demo'] }); app.exit(0); } },
        { label: `Versión ${app.getVersion()}`, enabled: false },
      ],
    },
  ]),
);

app.on('second-instance', () => {
  if (ventana) {
    if (ventana.isMinimized()) ventana.restore();
    ventana.focus();
  }
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', (ev) => {
  if (!cerrarServidor) return;
  ev.preventDefault();
  const cerrar = cerrarServidor;
  cerrarServidor = null;
  void cerrar().finally(() => app.quit());
});
void app.whenReady().then(arrancar);
