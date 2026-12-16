import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@canchas/ui/fuentes.css';
import '@canchas/ui/potrero.css';
import './estilos.css';
import { App } from './App';
import { ProveedorEstado } from './estado';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <ProveedorEstado>
      <App />
    </ProveedorEstado>
  </StrictMode>,
);
