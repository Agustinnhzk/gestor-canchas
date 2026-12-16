import { useState } from 'react';
import { IconRefresh } from '@tabler/icons-react';
import { Boton, Chip, Sello } from '@canchas/ui';
import { post, put } from '../api';
import { useEstado } from '../estado';

/**
 * Barra del modo demo. Plegada por defecto (solo el sello "Demo"): se abre para
 * cambiar de plan en vivo frente al dueño del predio, o para reiniciar los datos.
 */
export function BarraDemo({ onReinicio }: { onReinicio: () => void }) {
  const { licencia, recargarLicencia, recargarPredio } = useEstado();
  const [abierta, setAbierta] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  if (!licencia?.demo || !licencia.licencia) return null;
  const { plan, modulos } = licencia.licencia;

  const cambiar = async (p: 'basico' | 'pro', m: ('torneos' | 'caja')[]) => {
    await put('/demo/plan', { plan: p, modulos: m });
    await recargarLicencia();
  };
  const alternar = (m: 'torneos' | 'caja') => cambiar(plan, modulos.includes(m) ? modulos.filter((x) => x !== m) : [...modulos, m]);

  return (
    <div className="barra-demo">
      <button type="button" className="barra-demo__sello" onClick={() => setAbierta((a) => !a)} aria-expanded={abierta}>
        <Sello tono="torneo">Demo</Sello>
      </button>
      {abierta && (
        <>
          <span className="ptr-etiqueta">Plan</span>
          <Chip activo={plan === 'basico'} onClick={() => void cambiar('basico', modulos)}>Básico (instalado)</Chip>
          <Chip activo={plan === 'pro'} onClick={() => void cambiar('pro', modulos)}>Pro (nube)</Chip>
          <span className="ptr-etiqueta">Módulos</span>
          <Chip activo={modulos.includes('torneos')} onClick={() => void alternar('torneos')}>Torneos</Chip>
          <Chip activo={modulos.includes('caja')} onClick={() => void alternar('caja')}>Caja y cantina</Chip>
          <Boton
            variante="secundario"
            icono={<IconRefresh size={16} />}
            disabled={trabajando}
            onClick={async () => {
              if (!window.confirm('¿Volver a los datos de ejemplo? Se borra todo lo cargado en la demo.')) return;
              setTrabajando(true);
              await post('/demo/reiniciar');
              await recargarPredio();
              setTrabajando(false);
              onReinicio();
            }}
          >
            Reiniciar datos
          </Boton>
        </>
      )}
    </div>
  );
}
