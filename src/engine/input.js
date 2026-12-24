// Keyboard + mouse + gamepad + touch merged into one state. `bot` can override everything.
const KEYS = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], jump: ['Space'], gulp: ['KeyJ', 'KeyZ', 'Mouse0'], action: ['KeyK', 'KeyE', 'KeyX', 'Mouse2'], dodge: ['ShiftLeft', 'ShiftRight', 'KeyL'], sneak: ['KeyC', 'KeyV'], pause: ['Escape', 'KeyP'] };
const BTN = ['jump', 'gulp', 'action', 'dodge', 'sneak', 'pause'];
export const input = {
  x: 0, z: 0, held: {}, pressed: {}, released: {}, any: 0, enabled: true, touch: null, bot: null, _down: new Set(), _prev: {}, _queue: new Set(),
  init(canvas) {
    const dn = (c) => { if (!this._down.has(c)) { this._down.add(c); this._queue.add(c); this.any++; } }, up = (c) => this._down.delete(c);
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea')) return; if (/^(Space|Arrow|Tab)/.test(e.code) && this.enabled) e.preventDefault(); if (!e.repeat) dn(e.code); });
    addEventListener('keyup', (e) => up(e.code));
    const ms = (e) => { if (e.pointerType !== 'mouse') return; for (const [b, m] of [[0, 1], [2, 2]]) if (e.buttons & m) { if (e.target === canvas) dn('Mouse' + b); } else up('Mouse' + b); }; for (const t of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(t, ms); // chords only fire move events
    canvas.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('blur', () => this._down.clear());
  },
  poll() {
    const d = (k) => KEYS[k].some((c) => this._down.has(c) || this._queue.has(c)), now = {};
    let x = d('right') - d('left'), z = d('down') - d('up'); for (const b of BTN) now[b] = d(b); this._queue.clear();
    const gp = navigator.getGamepads?.().find?.((p) => p && p.connected && p.axes.length >= 2);
    if (gp) {
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v), b = (i) => gp.buttons[i]?.pressed;
      x += dz(gp.axes[0]) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0); z += dz(gp.axes[1]) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
      now.jump ||= b(0); now.gulp ||= b(2) || b(7); now.action ||= b(1); now.dodge ||= b(5) || b(3); now.sneak ||= b(6) || b(4); now.pause ||= b(9);
    }
    const t = this.touch; if (t) { x += t.x || 0; z += t.y || 0; for (const b of ['jump', 'gulp', 'action', 'dodge', 'sneak', 'pause']) now[b] ||= !!t[b]; const m = Math.hypot(t.x || 0, t.y || 0); if (t.active && m > 0.05 && m < 0.55) { now.sneak = true; const k = 0.9 / m; x *= k; z *= k; } }
    if (this.bot) { x = this.bot.x || 0; z = this.bot.z || 0; for (const b of BTN) now[b] = !!this.bot[b]; }
    const m = Math.hypot(x, z); if (m > 1) { x /= m; z /= m; } this.x = x; this.z = z;
    for (const b of BTN) { const h = !!now[b], p = !!this._prev[b]; this.held[b] = h; this.pressed[b] = h && !p; this.released[b] = !h && p; this._prev[b] = h; }
  },
};
