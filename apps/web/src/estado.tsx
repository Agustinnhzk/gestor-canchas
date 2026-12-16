/** Estado global: sesión, licencia, predio, reloj del predio y tema. */

import { type ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { NombreTema } from '@canchas/ui';
import { get, post, siSePierdeLaSesion, token } from './api';
import type { EstadoLicencia, Predio, Salud, Usuario } from './tipos';

interface Estado {
  usuario: Usuario | null;
  licencia: EstadoLicencia | null;
  predio: Predio | null;
  salud: Salud | null;
  tema: NombreTema;
  cambiarTema: () => void;
  ingresar: (usuarioId: string, pin: string) => Promise<void>;
  salir: () => Promise<void>;
  recargarLicencia: () => Promise<void>;
  recargarPredio: () => Promise<void>;
  puede: (feature: string) => boolean;
  /** Instalación nueva: todavía no hay predio ni administrador. */
  instalacionPendiente: boolean;
  instalar: (datos: { predio: { nombre: string; caracteristica: string }; admin: { nombre: string; pin: string } }) => Promise<void>;
}

const Ctx = createContext<Estado | null>(null);

export function useEstado(): Estado {
  const e = useContext(Ctx);
  if (!e) throw new Error('useEstado fuera de ProveedorEstado');
  return e;
}

const CLAVE_TEMA = 'canchas.tema';

export function ProveedorEstado({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [licencia, setLicencia] = useState<EstadoLicencia | null>(null);
  const [predio, setPredio] = useState<Predio | null>(null);
  const [salud, setSalud] = useState<Salud | null>(null);
  const [listo, setListo] = useState(false);
  const [instalacionPendiente, setInstalacionPendiente] = useState(false);
  const [tema, setTema] = useState<NombreTema>(() => (localStorage.getItem(CLAVE_TEMA) === 'noche' ? 'noche' : 'dia'));

  const cambiarTema = useCallback(() => {
    setTema((t) => {
      const n = t === 'dia' ? 'noche' : 'dia';
      localStorage.setItem(CLAVE_TEMA, n);
      return n;
    });
  }, []);

  const recargarLicencia = useCallback(async () => setLicencia(await get<EstadoLicencia>('/licencia')), []);
  const recargarPredio = useCallback(async () => setPredio(await get<Predio>('/predio')), []);

  const cargarTodo = useCallback(async () => {
    await Promise.all([recargarLicencia(), recargarPredio()]);
  }, [recargarLicencia, recargarPredio]);

  // Al abrir: reloj del predio y, si hay token guardado, recuperar la sesión.
  useEffect(() => {
    siSePierdeLaSesion(() => setUsuario(null));
    void (async () => {
      try {
        setSalud(await get<Salud>('/salud'));
        const inst = await get<{ necesaria: boolean }>('/instalacion');
        setInstalacionPendiente(inst.necesaria);
        if (!inst.necesaria && token.leer()) {
          setUsuario(await get<Usuario>('/sesion'));
          await cargarTodo();
        }
      } catch {
        token.borrar();
      } finally {
        setListo(true);
      }
    })();
    // El reloj del encabezado se actualiza cada 30 s desde el servidor (hora del predio, no de la PC).
    const id = setInterval(() => void get<Salud>('/salud').then(setSalud).catch(() => {}), 30_000);
    return () => clearInterval(id);
  }, [cargarTodo]);

  const ingresar = useCallback(
    async (usuarioId: string, pin: string) => {
      const r = await post<{ token: string; usuario: Usuario }>('/sesion', { usuarioId, pin });
      token.guardar(r.token);
      setUsuario(r.usuario);
      await cargarTodo();
    },
    [cargarTodo],
  );

  const salir = useCallback(async () => {
    await fetch('/api/sesion', { method: 'DELETE', headers: { authorization: `Bearer ${token.leer()}` } }).catch(() => {});
    token.borrar();
    setUsuario(null);
  }, []);

  const puede = useCallback((f: string) => !!licencia?.features[f], [licencia]);

  const instalar = useCallback(
    async (datos: { predio: { nombre: string; caracteristica: string }; admin: { nombre: string; pin: string } }) => {
      const r = await post<{ token: string; usuario: Usuario }>('/instalacion', datos);
      token.guardar(r.token);
      setInstalacionPendiente(false);
      setUsuario(r.usuario);
      await cargarTodo();
    },
    [cargarTodo],
  );

  if (!listo) return null;
  return (
    <Ctx.Provider value={{ usuario, licencia, predio, salud, tema, cambiarTema, ingresar, salir, recargarLicencia, recargarPredio, puede, instalacionPendiente, instalar }}>
      {children}
    </Ctx.Provider>
  );
}
