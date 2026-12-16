import { useEffect, useState } from 'react';
import { IconBackspace } from '@tabler/icons-react';
import { Boton, Pelota, Tarjeta } from '@canchas/ui';
import { get } from '../api';
import { useEstado } from '../estado';
import type { Usuario } from '../tipos';

/** Ingreso con usuario + PIN. Teclado numérico grande para pantalla táctil y soporte de teclado físico. */
export function Ingreso() {
  const { ingresar, salud, predio } = useEstado();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [elegido, setElegido] = useState<Usuario | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    get<Usuario[]>('/usuarios')
      .then((u) => {
        setUsuarios(u);
        if (u.length === 1) setElegido(u[0]!);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const enviar = async (valor = pin) => {
    if (!elegido) return;
    if (valor.length < 4) {
      setError('El PIN tiene al menos 4 números');
      return;
    }
    setEnviando(true);
    try {
      await ingresar(elegido.id, valor);
    } catch (e) {
      setError((e as Error).message);
      setPin('');
    } finally {
      setEnviando(false);
    }
  };

  const tecla = (t: string) => {
    setError('');
    if (t === '⌫') setPin((p) => p.slice(0, -1));
    else if (pin.length < 6) setPin((p) => p + t);
  };

  useEffect(() => {
    const alTeclado = (ev: KeyboardEvent) => {
      if (!elegido) return;
      if (/^\d$/.test(ev.key)) tecla(ev.key);
      else if (ev.key === 'Backspace') tecla('⌫');
      else if (ev.key === 'Enter') void enviar();
      else if (ev.key === 'Escape') setElegido(null);
    };
    window.addEventListener('keydown', alTeclado);
    return () => window.removeEventListener('keydown', alTeclado);
  });

  return (
    <div className="ingreso">
      <Tarjeta acento reflector className="ingreso__caja">
        <div className="ingreso__logo">
          {predio?.logo ? <img src={predio.logo} alt="" /> : <Pelota tamano={64} />}
        </div>
        <div className="ptr-cond" style={{ fontSize: 26, textAlign: 'center' }}>
          {predio?.nombre ?? 'Gestor de canchas'}
        </div>
        {!elegido ? (
          <>
            <div className="ptr-etiqueta" style={{ textAlign: 'center' }}>
              ¿Quién atiende?
            </div>
            <div className="ingreso__usuarios">
              {usuarios.map((u) => (
                <button key={u.id} type="button" className="ingreso__usuario ptr-costura" onClick={() => setElegido(u)}>
                  <span className="ingreso__inicial">{u.nombre[0]}</span>
                  <span className="ptr-cond" style={{ fontSize: 18 }}>
                    {u.nombre}
                  </span>
                  <span className="ptr-suave" style={{ fontSize: 12 }}>
                    {u.rol === 'admin' ? 'Administrador' : 'Empleado'}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="ptr-etiqueta" style={{ textAlign: 'center' }}>
              PIN de {elegido.nombre}
            </div>
            <div className="ingreso__puntos" aria-label={`${pin.length} números ingresados`}>
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className={i < pin.length ? 'lleno' : ''} />
              ))}
            </div>
            <div className="ingreso__teclado">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0'].map((t) => (
                <button key={t} type="button" className="ptr-chip ingreso__tecla" aria-label={t === '⌫' ? 'Borrar' : t} onClick={() => tecla(t)}>
                  {t === '⌫' ? <IconBackspace size={22} /> : t}
                </button>
              ))}
              <Boton onClick={() => void enviar()} disabled={enviando} className="ingreso__entrar">
                Entrar
              </Boton>
            </div>
            <button type="button" className="enlace" onClick={() => { setElegido(null); setPin(''); setError(''); }}>
              Cambiar de usuario
            </button>
          </>
        )}
        {error && (
          <div className="ptr-error" role="alert" style={{ textAlign: 'center' }}>
            {error}
          </div>
        )}
        {salud?.demo && (
          <div className="ptr-suave" style={{ fontSize: 12, textAlign: 'center', marginTop: 10 }}>
            Demo: Lucas (admin) PIN 1234 · Sofía (empleada) PIN 5678
          </div>
        )}
      </Tarjeta>
    </div>
  );
}
