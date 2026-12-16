// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { instalarPique } from '../src/pique.js';

function presionar(el: Element, x = 100, y = 50, button = 0) {
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, button }));
}

describe('pelota que pica al hacer click', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('aparece en la posición del puntero al tocar un botón y después se va', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"><button id="b"><span id="txt">Reservar</span></button></div>';
    const raiz = document.getElementById('app')!;
    instalarPique(raiz);
    presionar(document.getElementById('txt')!, 120, 80);
    const p = raiz.querySelector<HTMLElement>('.ptr-pique');
    expect(p).not.toBeNull();
    expect(p!.style.left).toBe('120px');
    expect(p!.style.top).toBe('80px');
    expect(p!.getAttribute('aria-hidden')).toBe('true');
    vi.advanceTimersByTime(600);
    expect(raiz.querySelector('.ptr-pique')).toBeNull();
  });

  it('no aparece en texto suelto, botones deshabilitados ni click derecho', () => {
    document.body.innerHTML = '<div id="app"><p id="t">texto</p><button id="d" disabled>X</button><button id="b">Y</button></div>';
    const raiz = document.getElementById('app')!;
    instalarPique(raiz);
    presionar(document.getElementById('t')!);
    presionar(document.getElementById('d')!);
    presionar(document.getElementById('b')!, 0, 0, 2);
    expect(raiz.querySelectorAll('.ptr-pique')).toHaveLength(0);
  });

  it('se puede desinstalar', () => {
    document.body.innerHTML = '<div id="app"><button id="b">Y</button></div>';
    const raiz = document.getElementById('app')!;
    const quitar = instalarPique(raiz);
    quitar();
    presionar(document.getElementById('b')!);
    expect(raiz.querySelectorAll('.ptr-pique')).toHaveLength(0);
  });
});
