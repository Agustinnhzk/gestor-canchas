// Puente mínimo entre la interfaz y la app de escritorio (contextIsolation + sandbox).
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('escritorio', {
  version: process.versions.electron,
  elegirCarpeta: (): Promise<string | null> => ipcRenderer.invoke('elegir-carpeta'),
  abrirCarpeta: (ruta: string): Promise<void> => ipcRenderer.invoke('abrir-carpeta', ruta),
});
