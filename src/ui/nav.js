// Menu input: a stack of modal layers, driven by keyboard, gamepad, mouse and touch. While a layer is open the game hears no keydowns.
import { audio } from '../audio/audio.js';
const stack = [], eaten = new Set();
export const device = { kind: matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'keyboard', onchange: null };
const setDevice = (k) => { if (device.kind !== k) { device.kind = k; device.onchange?.(k); } };
export const isOpen = () => stack.length > 0;
export const hooks = { layers: null }; // called when a layer opens or closes
const items = (el) => [...el.querySelectorAll('[data-nav]')].filter((b) => !b.disabled && b.getClientRects().length);
const top = () => stack[stack.length - 1];

/** open(el, {back, ok, focus, guard}): ok() replaces "click the focused item"; guard = ms in which confirm presses are ignored (mashing!) */
export function open(el, opt = {}) {
  const prev = document.activeElement; if (top()) top().el.inert = true;
  const layer = { el, ...opt, t: performance.now(), prev }; stack.push(layer);
  el.addEventListener('pointerdown', stop); el.addEventListener('mousedown', stop); el.addEventListener('touchstart', stop, { passive: true });
  el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const b = e.target.closest('[data-nav]'); if (b && b !== document.activeElement && !b.disabled) { b.focus({ preventScroll: true }); audio.sfx('ui_move', { vol: 0.5 }); } });
  el.addEventListener('click', (e) => { if (e.detail > 0 && guarded(layer)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // stray mouse mashing
  if (opt.focus !== false) focusFirst(layer); else { el.tabIndex = -1; el.focus({ preventScroll: true }); }
  startPad(); hooks.layers?.(); return layer;
}
export function close(layer) {
  const i = stack.indexOf(layer); if (i < 0) return; stack.splice(i, 1);
  if (top()) { top().el.inert = false; top().t = performance.now(); if (layer.prev?.isConnected) layer.prev.focus({ preventScroll: true }); else focusFirst(top()); } else document.activeElement?.blur?.();
  hooks.layers?.();
}
const stop = (e) => e.stopPropagation();
export function focusFirst(layer) { const l = items(layer.el), f = l.find((b) => b.hasAttribute('data-first')) || l[0]; (f || layer.el).focus({ preventScroll: true }); }
export const guarded = (layer) => performance.now() - layer.t < (layer.guard ?? 180);

function move(dx, dy) {
  const layer = top(), list = items(layer.el), cur = document.activeElement;
  if (layer.move?.(dx, dy)) return;
  if (dx && cur?._adj && layer.el.contains(cur)) { cur._adj(dx); return; }
  if (!list.length) return; if (!list.includes(cur)) { focusFirst(layer); return; }
  const a = cur.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2; let best = null, bs = 1e9;
  for (const b of list) { if (b === cur) continue; const r = b.getBoundingClientRect(), x = r.x + r.width / 2 - ax, y = r.y + r.height / 2 - ay;
    const along = dx ? x * dx : y * dy, off = dx ? Math.max(0, Math.abs(y) - (a.height + r.height) / 2) + Math.abs(y) * 0.3 : Math.max(0, Math.abs(x) - (a.width + r.width) / 2) + Math.abs(x) * 0.3;
    if (along > 4 && along + off * 3 < bs) { bs = along + off * 3; best = b; } }
  if (!best && dy) { const s = [...list].sort((p, q) => p.getBoundingClientRect().y - q.getBoundingClientRect().y); best = dy > 0 ? s[0] : s[s.length - 1]; } // wrap
  if (best && best !== cur) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); audio.sfx('ui_move'); }
}
export function confirm() {
  const layer = top(); if (!layer || guarded(layer)) return;
  if (layer.ok) { layer.ok(); return; }
  const c = document.activeElement; if (c?.matches?.('[data-nav]') && layer.el.contains(c)) c.click(); else focusFirst(layer);
}
export function back() { const layer = top(); if (layer?.back && !guarded(layer)) layer.back(); }

const DIR = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
const OK = new Set(['Enter', 'NumpadEnter', 'Space', 'KeyJ', 'KeyE', 'KeyZ']), BACK = new Set(['Escape', 'KeyP', 'Backspace']);
addEventListener('keydown', (e) => {
  if (e.isTrusted || e.code) setDevice('keyboard');
  if (!stack.length) { if (e.repeat && eaten.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); } return; } // a key held through a closing menu stays quiet
  if (e.metaKey || e.altKey || (e.ctrlKey && e.code !== 'ControlLeft') || /^F\d+$/.test(e.code)) return;
  eaten.add(e.code); e.stopImmediatePropagation();
  if (e.code === 'Tab') { const l = items(top().el); e.preventDefault(); if (l.length) { const i = l.indexOf(document.activeElement); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); audio.sfx('ui_move'); } return; }
  if (DIR[e.code]) { e.preventDefault(); move(...DIR[e.code]); } else if (OK.has(e.code)) { e.preventDefault(); if (!e.repeat) confirm(); } else if (BACK.has(e.code)) { e.preventDefault(); if (!e.repeat) back(); }
}, true);
addEventListener('keyup', (e) => { if (eaten.delete(e.code) && stack.length) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
addEventListener('pointerdown', (e) => setDevice(e.pointerType === 'mouse' ? 'keyboard' : 'touch'), true);

// Gamepad polling runs only while a menu is open. Buttons already held when it opens do not count.
let raf = 0, was = null, rep = 0, dirWas = '';
function pads() { const s = { ok: false, back: false, start: false, x: 0, y: 0 }; for (const g of navigator.getGamepads?.() || []) { if (!g?.connected) continue; const b = (i) => !!g.buttons[i]?.pressed;
  s.ok ||= b(0) || b(2); s.back ||= b(1); s.start ||= b(9); const x = (b(15) ? 1 : 0) - (b(14) ? 1 : 0) || (Math.abs(g.axes[0] || 0) > 0.55 ? Math.sign(g.axes[0]) : 0), y = (b(13) ? 1 : 0) - (b(12) ? 1 : 0) || (Math.abs(g.axes[1] || 0) > 0.55 ? Math.sign(g.axes[1]) : 0); s.x ||= x; s.y ||= y; } return s; }
function startPad() { if (!raf) { was = pads(); dirWas = `${was.x},${was.y}`; raf = requestAnimationFrame(tick); } }
function tick(t) {
  if (!stack.length) { raf = 0; return; } raf = requestAnimationFrame(tick);
  const s = pads(), d = `${s.x},${s.y}`; if (s.ok || s.back || s.start || s.x || s.y) setDevice('gamepad');
  if ((s.x || s.y) && (d !== dirWas || t > rep)) { rep = t + (d !== dirWas ? 380 : 130); if (s.y) move(0, s.y); else move(s.x, 0); } dirWas = d;
  if (s.ok && !was.ok) confirm(); else if (s.back && !was.back) back(); else if (s.start && !was.start) (top()?.start || confirm)(); was = s;
}
