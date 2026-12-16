/**
 * Efecto "pique de pelota" al hacer click: una pelotita aparece en el puntero,
 * rebota y se desvanece. Se instala una sola vez sobre la raíz de la app.
 *
 * - Solo en clicks sobre elementos interactivos (no en texto suelto).
 * - Respeta prefers-reduced-motion (el CSS anula la animación).
 * - Devuelve una función para desinstalarlo.
 */

const INTERACTIVOS =
  'button, a[href], [role="button"], [role="tab"], select, summary, label[for], input[type="checkbox"], input[type="radio"], .ptr-clickeable';

export function instalarPique(raiz: HTMLElement, opciones: { duracionMs?: number } = {}): () => void {
  const duracion = opciones.duracionMs ?? 520;
  const doc = raiz.ownerDocument;

  const alPresionar = (ev: PointerEvent) => {
    if (ev.button !== 0) return;
    const objetivo = ev.target instanceof Element ? ev.target.closest(INTERACTIVOS) : null;
    if (!objetivo || !raiz.contains(objetivo) || (objetivo as HTMLButtonElement).disabled) return;

    const pelota = doc.createElement('span');
    pelota.className = 'ptr-pique';
    pelota.setAttribute('aria-hidden', 'true');
    pelota.style.left = `${ev.clientX}px`;
    pelota.style.top = `${ev.clientY}px`;
    raiz.appendChild(pelota);
    doc.defaultView?.setTimeout(() => pelota.remove(), duracion + 50);
  };

  raiz.addEventListener('pointerdown', alPresionar);
  return () => raiz.removeEventListener('pointerdown', alPresionar);
}
