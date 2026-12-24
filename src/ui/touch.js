// On-screen controls. The stick appears wherever the left thumb lands; buttons report held state (with a short latch so quick taps are never missed).
import { icon } from './icons.js';
export const touch = { x: 0, y: 0, jump: false, gulp: false, dodge: false, action: false, active: false };
const LATCH = 70;
export function buildTouch(root) {
  const el = document.createElement('div'); el.className = 'touch'; el.hidden = true;
  el.innerHTML = `<div class="t-zone"><div class="t-stick"><i></i></div></div><div class="t-btns">
    ${[['action', 'swallow', 'Swallow'], ['dodge', 'dodge', 'Dodge'], ['jump', 'jump', 'Jump'], ['gulp', 'gulp', 'Gulp']].map(([k, i, n]) => `<button class="t-btn t-${k}" data-k="${k}" tabindex="-1" aria-label="${n}">${icon(i)}<b>${n}</b></button>`).join('')}</div>`;
  root.append(el);
  const zone = el.querySelector('.t-zone'), stick = el.querySelector('.t-stick'), knob = stick.firstElementChild; let id = null, ox = 0, oy = 0, R = 50;
  const end = () => { id = null; touch.x = touch.y = 0; stick.classList.remove('on'); knob.style.transform = ''; stick.style.left = stick.style.top = ''; };
  zone.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; zone.setPointerCapture?.(id); const z = zone.getBoundingClientRect(); R = stick.offsetWidth * 0.42; ox = e.clientX; oy = e.clientY; stick.style.left = `${ox - z.x}px`; stick.style.top = `${oy - z.y}px`; stick.classList.add('on'); });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; let x = e.clientX - ox, y = e.clientY - oy; const m = Math.hypot(x, y); if (m > R) { const k = (m - R) / m; if (m > R * 1.5) { ox += x * k * 0.35; oy += y * k * 0.35; } x *= R / m; y *= R / m; }
    knob.style.transform = `translate(${x}px,${y}px)`; const n = Math.min(1, m / R), g = n < 0.16 ? 0 : (n - 0.16) / 0.84 / (n || 1); touch.x = (x / R) * g; touch.y = (y / R) * g; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, (e) => { if (e.pointerId === id) end(); });
  const offs = [];
  for (const b of el.querySelectorAll('.t-btn')) { const k = b.dataset.k; let t0 = 0, timer = 0;
    const off = () => { b.classList.remove('on'); clearTimeout(timer); timer = setTimeout(() => { touch[k] = false; }, Math.max(0, LATCH - (performance.now() - t0))); };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); clearTimeout(timer); t0 = performance.now(); touch[k] = true; b.classList.add('on'); });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, off); offs.push(() => { b.classList.remove('on'); clearTimeout(timer); touch[k] = false; }); }
  el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  return { el, show(b) { if (el.hidden === !b) return; el.hidden = !b; touch.active = b; if (!b) { end(); offs.forEach((f) => f()); } }, label(k, ic, name) { const b = el.querySelector(`.t-${k}`); if (b.dataset.s === name) return; b.dataset.s = name; b.innerHTML = `${icon(ic)}<b>${name}</b>`; } };
}
