import type { Licencia } from '@canchas/core';
import type { BaseDeDatos, RolUsuario } from '@canchas/db';
import type { Reloj } from './reloj.js';

export interface UsuarioSesion {
  id: string;
  nombre: string;
  rol: RolUsuario;
}

/** Dependencias de la app: se inyectan para poder testear con base en memoria y reloj fijo. */
export interface Dependencias {
  db: BaseDeDatos;
  reloj: Reloj;
  /** Modo demo: datos de ejemplo, selector de plan y reinicio. */
  demo: boolean;
  /** Clave pública Ed25519 (hex) para verificar licencias. */
  clavePublica: string;
  /**
   * Código de esta PC (solo en la app de escritorio). Si está, las licencias tienen que
   * haber sido emitidas para este equipo.
   */
  equipo?: string | undefined;
  /** Carpeta con la build de apps/web. Si se indica, la API también sirve la interfaz. */
  carpetaWeb?: string | undefined;
  /** Carpeta de respaldos automáticos. Sin ella, la sección de respaldos no está disponible. */
  carpetaRespaldos?: string | undefined;
}

export interface EstadoApp extends Dependencias {
  /** Licencia elegida en el selector de plan (solo modo demo). */
  licenciaDemo: Licencia;
}

export type Entorno = {
  Variables: {
    app: EstadoApp;
    usuario: UsuarioSesion;
  };
};
