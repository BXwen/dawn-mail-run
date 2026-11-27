import { clamp } from './config.js';

export class Input {
  constructor(onAction) {
    this.keys = new Set();
    this.mouse = 0;
    this.mouseActive = false;
    this.onAction = onAction;
    this.pointerDown = false;
    const handled = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    window.addEventListener('keydown', e => {
      if (handled.includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.onAction(e.code, e);
    });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('mousemove', e => {
      this.mouse = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
      this.mouseActive = true;
    });
    window.addEventListener('mouseout', e => { if (!e.relatedTarget) this.mouseActive = false; });
    window.addEventListener('blur', () => { this.clear(); this.onAction('Blur'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.clear(); this.onAction('Blur'); } });
    document.querySelectorAll('[data-control]').forEach(button => {
      const code = button.dataset.control;
      button.addEventListener('pointerdown', e => {
        e.preventDefault(); button.setPointerCapture(e.pointerId); this.keys.add(code);
        button.classList.add('pressed');
      });
      const up = () => { this.keys.delete(code); button.classList.remove('pressed'); };
      button.addEventListener('pointerup', up); button.addEventListener('pointercancel', up);
    });
  }
  clear() { this.keys.clear(); this.mouse = 0; this.mouseActive = false; }
  read() {
    const key = (...codes) => codes.some(k => this.keys.has(k)) ? 1 : 0;
    const turn = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
    return {
      turn: clamp(turn + (!turn && this.mouseActive ? this.mouse * 0.24 : 0), -1, 1),
      pitch: key('ArrowDown') - key('ArrowUp'),
      throttle: key('KeyW') - key('KeyS'),
      brake: !!key('Space'),
    };
  }
}
