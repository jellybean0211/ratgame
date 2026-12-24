// Procedural canvas textures: wallpapers, floors, window views. Everything tiles, is mipmapped and cached (LRU).
import * as THREE from 'three';

export const rng = (seed = 1) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const TAU = Math.PI * 2, rgb = (c) => { const n = parseInt(c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
/** shade('#abc', .2) lighter, shade('#abc', -.2) darker; mix(a, b, t). sRGB hex in and out. */
export const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (B[i] - v) * t))).toString(16).padStart(2, '0')).join(''); };
export const shade = (c, t) => (t > 0 ? mix(c, '#fff8ea', t) : mix(c, '#1a0f1e', -t));
export const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Tileable fbm in 0..1, n×n Float32Array. */
export function noiseField(n, cells, oct, seed) {
  const out = new Float32Array(n * n), r = rng(seed); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, cells *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: cells * cells }, r); sum += amp;
    for (let y = 0; y < n; y++) {
      const v = y / n * cells, j = v | 0, f = v - j, fy = f * f * (3 - 2 * f), j0 = j % cells * cells, j1 = (j + 1) % cells * cells;
      for (let x = 0; x < n; x++) { const u = x / n * cells, i = u | 0, e = u - i, fx = e * e * (3 - 2 * e), i1 = (i + 1) % cells; const a = g[j0 + i] + (g[j0 + i1] - g[j0 + i]) * fx, b = g[j1 + i] + (g[j1 + i1] - g[j1 + i]) * fx; out[y * n + x] += (a + (b - a) * fy) * amp; }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
const noises = {};
/** Greyscale tileable noise canvas for overlay blending. kind: soft | fine | stain */
export function noiseCanvas(kind) {
  if (noises[kind]) return noises[kind];
  const n = 512, [cells, oct, lo, hi] = { soft: [4, 4, 0.25, 0.75], fine: [64, 3, 0.2, 0.8], stain: [3, 6, 0.42, 0.62] }[kind], f = noiseField(n, cells, oct, cells * 7 + 3), c = canvas(n), x = c.getContext('2d'), im = x.createImageData(n, n);
  for (let i = 0; i < f.length; i++) { const v = THREE.MathUtils.clamp((f[i] - lo) / (hi - lo), 0, 1) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); return (noises[kind] = c);
}
/** Blend a noise canvas over a context. */
export function grain(x, kind, op, a, S = 1024, rep = 1) { x.save(); x.globalCompositeOperation = op; x.globalAlpha = a; const n = noiseCanvas(kind), d = S / rep; for (let i = 0; i < rep; i++) for (let j = 0; j < rep; j++) x.drawImage(n, i * d, j * d, d, d); x.restore(); }

/** Height canvas -> tangent-space normal map canvas (wraps at the edges). */
export function normalCanvas(src, k) {
  const n = src.width, s = src.getContext('2d').getImageData(0, 0, n, n).data, c = canvas(n), x = c.getContext('2d'), im = x.createImageData(n, n), o = im.data, m = n - 1;
  for (let y = 0; y < n; y++) { const yu = ((y - 1) & m) * n, yd = ((y + 1) & m) * n, y0 = y * n;
    for (let i = 0; i < n; i++) {
      const l = (i - 1) & m, r = (i + 1) & m, dx = (s[(y0 + l) * 4] - s[(y0 + r) * 4]) * k, dy = (s[(yd + i) * 4] - s[(yu + i) * 4]) * k, q = 127 / Math.sqrt(dx * dx + dy * dy + 65025), p = (y0 + i) * 4;
      o[p] = 128 + dx * q; o[p + 1] = 128 + dy * q; o[p + 2] = 128 + 255 * q; o[p + 3] = 255;
    } }
  x.putImageData(im, 0, 0); return c;
}
export function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// LRU of finished texture sets: evicted ones free their GPU memory (three re-uploads if something still uses them).
const cache = new Map(), MAX = 14;
function cached(key, make) {
  let v = cache.get(key); if (v) { cache.delete(key); cache.set(key, v); return v; }
  v = make(); cache.set(key, v);
  if (cache.size > MAX) { const [k, o] = cache.entries().next().value; cache.delete(k); for (const t of Object.values(o)) t?.dispose?.(); }
  return v;
}
/** draw(x, h, r, S, rnd): colour, height and roughness contexts, all in 0..S units. → {map, normalMap, roughnessMap, metres} */
function makeSet(key, metres, seed, draw, bump = 1) {
  return cached(key, () => {
    const S = 1024, c = canvas(S), hc = canvas(S / 2), rc = canvas(S / 4), x = c.getContext('2d'), h = hc.getContext('2d', { willReadFrequently: true }), r = rc.getContext('2d');
    h.scale(0.5, 0.5); r.scale(0.25, 0.25); h.fillStyle = '#808080'; h.fillRect(0, 0, S, S); r.fillStyle = '#c0c0c0'; r.fillRect(0, 0, S, S);
    draw(x, h, r, S, rng(seed));
    const set = { map: tex(c), normalMap: tex(normalCanvas(hc, bump * 2.2), { srgb: false, aniso: 4 }), roughnessMap: tex(rc, { srgb: false, aniso: 2 }) };
    Object.defineProperty(set, 'metres', { value: metres }); return set;
  });
}
const grey = (v) => { const n = Math.round(v * 255); return `rgb(${n},${n},${n})`; };
/** Run fn at (px,py) and every wrapped copy that could touch the tile. */
function wrap(S, px, py, rad, ctxs, fn) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = px + ox, Y = py + oy; if (X < -rad || Y < -rad || X > S + rad || Y > S + rad) continue; for (const c of ctxs) { c.save(); c.translate(X, Y); } fn(...ctxs); for (const c of ctxs) c.restore(); }
}
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
const wear = (x, a = 0.3) => { grain(x, 'soft', 'soft-light', a); grain(x, 'fine', 'soft-light', a * 0.45, 1024, 2); };

// ---------- wallpaper motifs ----------
function rose(x, R, c, dark, light) { // cabbage rose out of overlapping petals
  x.fillStyle = c; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; x.beginPath(); x.ellipse(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, R * 0.5, R * 0.44, a, 0, TAU); x.fill(); }
  x.lineCap = 'round';
  for (let k = 0; k < 3; k++) { const q = R * (0.72 - k * 0.22); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + k * 0.7; x.strokeStyle = k & 1 ? light : dark; x.globalAlpha = 0.55; x.lineWidth = R * 0.09; x.beginPath(); x.arc(0, 0, q, a, a + 0.95); x.stroke(); } }
  x.globalAlpha = 1; x.fillStyle = dark; x.beginPath(); x.arc(0, 0, R * 0.13, 0, TAU); x.fill();
}
function leaf(x, a, L, W, c, vein) { x.save(); x.rotate(a); x.fillStyle = c; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.45, -W, L, 0); x.quadraticCurveTo(L * 0.45, W, 0, 0); x.fill(); if (vein) { x.strokeStyle = vein; x.lineWidth = Math.max(2, W * 0.13); x.beginPath(); x.moveTo(L * 0.08, 0); x.lineTo(L * 0.88, 0); x.stroke(); } x.restore(); }
function star(x, R, r = 0.5, n = 5) { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI - Math.PI / 2, q = i & 1 ? R * r : R; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); }
const W = {
  floral(x, h, r, S, q, o) {
    x.fillStyle = o.wall; x.fillRect(0, 0, S, S); const g = mix(o.wall, '#6f9460', 0.55), g2 = mix(o.wall, '#8fb07c', 0.42), pk = o.wall2, dk = shade(mix(pk, o.accent, 0.3), -0.12), lt = shade(pk, 0.4);
    x.fillStyle = shade(o.wall, 0.35); for (let i = 0; i < 4; i++) x.fillRect(i * 256 + 122, 0, 12, S); // faint ticking stripe
    const bot = o.botanical;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = i * 256 + (j & 1 ? 128 : 0) + 64, Y = j * 256 + 128, f = (i + j) & 1 ? 1 : -1;
      wrap(S, X, Y, 170, [x, h], (x, h) => {
        if (bot) { x.scale(f, 1); x.strokeStyle = g; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(-10, 112); x.quadraticCurveTo(34, 10, -6, -108); x.stroke();
          for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { x.save(); x.translate(8 - Math.abs(k - 2.5) * 5, 84 - k * 34); leaf(x, -Math.PI / 2 + s * 0.95, 74 - k * 7, 17, k & 1 ? pk : g, o.wall); x.restore(); }
          x.save(); x.translate(-6, -112); rose(x, 24, mix(o.accent, o.wall, 0.35), mix(o.accent, o.wall, 0.1), shade(o.wall, 0.4)); x.restore(); return; }
        for (const [a, l] of [[0.5, 84], [2.5, 84], [-1.1, 74], [3.9, 76]]) leaf(x, a * f, l, 21, g, o.wall);
        x.strokeStyle = g2; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(-20, 34); x.bezierCurveTo(-90 * f, 60, -20 * f, 128, -104 * f, 118); x.stroke(); x.save(); x.translate(-104 * f, 118); leaf(x, 0.6, 30, 9, g2); leaf(x, 2.6, 30, 9, g2); x.fillStyle = dk; x.beginPath(); x.arc(0, 0, 11, 0, TAU); x.fill(); x.restore();
        rose(x, 46, pk, dk, lt); h.fillStyle = '#8c8c8c'; h.beginPath(); h.arc(0, 0, 44, 0, TAU); h.fill(); }); }
  },
  stripes(x, h, r, S, q, o) {
    x.fillStyle = o.wall; x.fillRect(0, 0, S, S);
    if (o.bold) { // big riveted panels with a painted graphic band. The tile is 8 m tall and starts at the dado, so height is meaningful here
      for (let i = 0; i < 4; i++) { const g = x.createLinearGradient(i * 256, 0, i * 256 + 256, 0); g.addColorStop(0, shade(o.wall, 0.1)); g.addColorStop(1, shade(o.wall, -0.06)); x.fillStyle = g; x.fillRect(i * 256, 0, 256, S); }
      const Y = S - 420, band = (y, H, c) => { x.fillStyle = c; x.fillRect(0, y, S, H); }; if (o.bold === 1) { band(Y, 74, o.wall2); band(Y + 88, 20, o.wall2); band(Y + 122, 8, shade(o.wall, 0.3)); x.fillStyle = shade(o.wall, -0.3); for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * 128, Y); x.lineTo(i * 128 + 46, Y + 37); x.lineTo(i * 128, Y + 74); x.lineTo(i * 128 + 22, Y + 74); x.lineTo(i * 128 + 68, Y + 37); x.lineTo(i * 128 + 22, Y); x.fill(); } }
      else { band(Y + 20, 14, o.wall2); x.fillStyle = shade(o.wall, 0.2); x.font = '900 92px "Arial Black", Impact, sans-serif'; x.textBaseline = 'middle'; x.save(); x.translate(256, Y + 140); x.textAlign = 'center'; x.fillText('PEST-AWAY', 0, 0, 420); x.translate(512, 0); x.font = '900 130px "Arial Black", Impact, sans-serif'; x.fillText('20', 0, 0); x.restore(); x.fillStyle = o.wall; for (const X of [90, 200, 330, 420, 722, 800]) x.fillRect(X, Y + 60, 7, 160); }
      for (let i = 0; i < 4; i++) for (const y of [0, S / 2 - 120]) { x.fillStyle = shade(o.wall, -0.5); x.fillRect(i * 256 - 3, 0, 6, S); x.fillRect(0, y - 3, S, 6); h.fillStyle = '#383838'; h.fillRect(i * 256 - 4, 0, 8, S); h.fillRect(0, y - 4, S, 8); for (const u of [24, 232]) for (const v of [24, 200]) { x.fillStyle = shade(o.wall, 0.25); x.beginPath(); x.arc(i * 256 + u, y + v, 7, 0, TAU); x.fill(); h.fillStyle = '#d0d0d0'; h.beginPath(); h.arc(i * 256 + u, y + v, 8, 0, TAU); h.fill(); } }
      r.fillStyle = '#8a8a8a'; r.fillRect(0, 0, S, S); return; }
    const n = o.wide ? 8 : 16, w = S / n; for (let i = 0; i < n; i += 2) { x.fillStyle = o.wall2; x.globalAlpha = o.wide ? 0.9 : 1; x.fillRect(i * w, 0, w, S); x.globalAlpha = 1; x.fillStyle = shade(o.wall, 0.28); x.fillRect(i * w - 9, 0, 4, S); x.fillRect((i + 1) * w + 5, 0, 4, S); h.fillStyle = '#868686'; h.fillRect(i * w, 0, w, S); }
  },
  check(x, h, r, S, q, o) { // gingham with a tiny motif in the clear squares
    x.fillStyle = o.wall; x.fillRect(0, 0, S, S); const n = 16, w = S / n; x.fillStyle = o.wall2; x.globalAlpha = o.soft ? 0.2 : 0.42;
    for (let i = 0; i < n; i += 2) { x.fillRect(i * w, 0, w, S); x.fillRect(0, i * w, S, w); } x.globalAlpha = 1;
    for (let i = 1; i < n; i += 4) for (let j = 1; j < n; j += 4) for (const k of [0, 2]) { const X = (i + k + 0.5) * w, Y = (j + k + 0.5) * w; x.save(); x.translate(X, Y); x.strokeStyle = mix(o.wall2, o.accent, 0.5); x.fillStyle = x.strokeStyle; x.lineWidth = 4; x.lineCap = 'round';
      if (o.soft) { star(x, 13, 0.36, 4); x.fill(); } else { x.beginPath(); x.moveTo(0, 20); x.lineTo(0, -8); x.stroke(); for (let e = 0; e < 3; e++) { leaf(x, -0.7, 15, 5, x.fillStyle); leaf(x, Math.PI + 0.7, 15, 5, x.fillStyle); x.translate(0, -9); } leaf(x, -Math.PI / 2, 15, 5, x.fillStyle); } x.restore(); }
    grain(h, 'fine', 'overlay', 0.35);
  },
  star(x, h, r, S, q, o) {
    x.fillStyle = o.wall; x.fillRect(0, 0, S, S); x.fillStyle = shade(o.wall, 0.4); for (let i = 0; i < 70; i++) wrap(S, q() * S, q() * S, 9, [x], (x) => { x.beginPath(); x.arc(0, 0, 4 + (i % 3) * 2, 0, TAU); x.fill(); });
    const cs = [o.wall2, '#ffffff', mix(o.accent, '#ffffff', 0.25), '#7cc4e8'];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const R = [50, 30, 40, 26][(i + j * 3) & 3], a = q() * 1.2 - 0.6, k = (i + j * 2) & 3; wrap(S, (i + 0.5 + (j & 1 ? 0.5 : 0)) * 256 + q() * 40 - 20, (j + 0.5) * 256 + q() * 50 - 25, 70, [x, h], (x, h) => { x.rotate(a); h.rotate(a); x.lineJoin = 'round'; star(x, R * 0.86); x.fillStyle = x.strokeStyle = cs[k]; x.lineWidth = R * 0.42; x.stroke(); x.fill(); star(h, R); h.fillStyle = '#9a9a9a'; h.fill(); }); }
  },
  diamond(x, h, r, S, q, o) { // harlequin damask
    x.fillStyle = o.wall; x.fillRect(0, 0, S, S); const n = 4, w = S / n, H = S / 2; const lit = mix(o.wall, o.wall2, 0.75), gold = mix(o.accent, o.wall, 0.25);
    const dia = (x, X, Y, a, b) => { x.beginPath(); x.moveTo(X, Y - b); x.lineTo(X + a, Y); x.lineTo(X, Y + b); x.lineTo(X - a, Y); x.closePath(); };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= 2; j++) { x.fillStyle = lit; dia(x, i * w, j * H, w / 2, H / 2); x.fill(); h.fillStyle = '#8a8a8a'; dia(h, i * w, j * H, w / 2, H / 2); h.fill(); }
    x.strokeStyle = gold; x.globalAlpha = 0.55; x.lineWidth = 4; for (let i = -1; i <= n; i++) for (let j = 0; j < 4; j++) { const X = (i + (j & 1 ? 0.5 : 0)) * w, Y = j * H / 2; dia(x, X + w / 2, Y, w / 2, H / 2); x.stroke(); } x.globalAlpha = 1;
    for (let i = 0; i <= n * 2; i++) for (let j = 0; j <= 4; j++) { const on = (i + j) & 1; wrap(S, i * w / 2, j * H / 2, 60, [x], (x) => { if (on) { x.fillStyle = gold; dia(x, 0, 0, 11, 15); x.fill(); return; } if (i === n * 2 || j === 4) return; x.fillStyle = (j & 1) ? lit : o.wall; x.globalAlpha = 0.95; for (const s of [-1, 1]) { x.save(); x.scale(1, s); leaf(x, -Math.PI / 2, 66, 16, x.fillStyle); leaf(x, -Math.PI / 2 - 0.75, 40, 11, x.fillStyle); leaf(x, -Math.PI / 2 + 0.75, 40, 11, x.fillStyle); leaf(x, 0, 30, 9, x.fillStyle); leaf(x, Math.PI, 30, 9, x.fillStyle); x.restore(); } x.fillStyle = gold; x.beginPath(); x.arc(0, 0, 7, 0, TAU); x.fill(); }); }
  },
  tile(x, h, r, S, q, o) {
    const n = 8, w = S / n, g = shade(o.wall2, -0.06); x.fillStyle = g; x.fillRect(0, 0, S, S); h.fillStyle = '#303030'; h.fillRect(0, 0, S, S); r.fillStyle = '#d8d8d8'; r.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = q(), acc = (i * 3 + j * 5) % 11 === 0; x.fillStyle = acc ? mix(o.wall2, o.wall, 0.25) : mix(shade(o.wall, v * 0.4), o.wall2, v * 0.12); rr(x, i * w + 4, j * w + 4, w - 8, w - 8, 10); x.fill(); x.fillStyle = 'rgba(255,255,255,.5)'; rr(x, i * w + 12, j * w + 11, w - 24, 7, 3); x.fill();
      if (acc) { x.save(); x.translate((i + 0.5) * w, (j + 0.5) * w); x.fillStyle = shade(o.wall, 0.2); star(x, 34, 0.42, 4); x.fill(); x.fillStyle = mix(o.accent, o.wall2, 0.35); x.beginPath(); x.arc(0, 0, 9, 0, TAU); x.fill(); x.restore(); }
      h.fillStyle = '#707070'; rr(h, i * w + 4, j * w + 4, w - 8, w - 8, 12); h.fill(); h.fillStyle = '#a8a8a8'; rr(h, i * w + 10, j * w + 10, w - 20, w - 20, 9); h.fill(); r.fillStyle = grey(0.2 + v * 0.12); rr(r, i * w + 4, j * w + 4, w - 8, w - 8, 10); r.fill(); }
  },
  brick(x, h, r, S, q, o) {
    x.fillStyle = shade(o.wall, -0.35); x.fillRect(0, 0, S, S); h.fillStyle = '#383838'; h.fillRect(0, 0, S, S); const n = 16, bh = S / n, bw = S / 8;
    for (let j = 0; j < n; j++) for (let i = 0; i < 8; i++) { const X = (i + (j & 1 ? 0.5 : 0)) * bw, v = q(), c = v > 0.93 ? mix(o.wall2, o.accent, 0.22) : mix(o.wall, o.wall2, v * 0.75), hv = grey(0.5 + q() * 0.22); for (const ox of [0, -S]) { if (X + ox + bw < 0) continue; x.fillStyle = c; rr(x, X + ox + 4, j * bh + 4, bw - 8, bh - 8, 7); x.fill(); x.fillStyle = 'rgba(255,240,255,.09)'; x.fillRect(X + ox + 9, j * bh + 7, bw - 18, 5); h.fillStyle = hv; rr(h, X + ox + 5, j * bh + 5, bw - 10, bh - 10, 8); h.fill(); } }
    grain(h, 'fine', 'overlay', 0.6); grain(x, 'fine', 'overlay', 0.3, S, 2);
  },
  panel(x, h, r, S, q, o) { woodFill(x, h, S, q, o.wall, 4, 0.5); // book-matched timber panelling
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const X = i * 256, Y = j * 512; x.fillStyle = shade(o.wall, -0.12); h.fillStyle = '#a0a0a0'; for (const c of [x, h]) { c.globalAlpha = c === x ? 0.5 : 1; c.fillRect(X, Y, 256, 512); c.globalAlpha = 1; }
      h.fillStyle = '#404040'; h.fillRect(X + 34, Y + 34, 188, 444); x.fillStyle = 'rgba(15,5,0,.55)'; x.fillRect(X + 32, Y + 32, 192, 448); const g = x.createLinearGradient(X, Y + 44, X, Y + 468); g.addColorStop(0, shade(o.wall2, 0.1)); g.addColorStop(1, o.wall2); x.fillStyle = g; x.fillRect(X + 44, Y + 44, 168, 424); h.fillStyle = '#909090'; h.fillRect(X + 48, Y + 48, 160, 416);
      x.save(); x.beginPath(); x.rect(X + 44, Y + 44, 168, 424); x.clip(); x.strokeStyle = 'rgba(30,12,4,.2)'; for (let k = 0; k < 14; k++) { x.lineWidth = 1.5 + q() * 3; const X0 = X + 44 + q() * 168; x.beginPath(); x.moveTo(X0, Y); x.bezierCurveTo(X0 + q() * 40 - 20, Y + 170, X0 + q() * 40 - 20, Y + 340, X0, Y + 512); x.stroke(); } x.restore();
      x.fillStyle = 'rgba(255,220,170,.16)'; x.fillRect(X + 44, Y + 462, 168, 6); x.fillRect(X + 206, Y + 44, 6, 424); }
    r.fillStyle = '#7c7c7c'; r.fillRect(0, 0, S, S); },
  grime(x, h, r, S, q, o) { // once-nice wallpaper, now peeling off damp plaster and lath
    x.fillStyle = o.wall; x.fillRect(0, 0, S, S); for (let i = 0; i < 8; i++) { x.fillStyle = mix(o.wall, o.wall2, 0.6); x.fillRect(i * 128, 0, 56, S); x.fillStyle = shade(o.wall, 0.1); x.fillRect(i * 128 + 88, 0, 5, S); }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.save(); x.translate(i * 128 + 91, j * 128 + 32 + (i & 1) * 64); x.fillStyle = mix(o.wall2, '#7a4a4a', 0.28); star(x, 15, 0.45, 5); x.fill(); x.restore(); }
    for (let i = 0; i < 9; i++) { const R = 40 + q() * 95, X = q() * S, Y = q() * S, sd = 1 + (q() * 1e4 | 0), n = 13;
      const path = (c, k) => { const z = rng(sd); c.beginPath(); for (let e = 0; e < n; e++) { const a = e / n * TAU, d = R * k * (0.6 + z() * 0.55); c.lineTo(Math.cos(a) * d * 0.75, Math.sin(a) * d * 1.2); } c.closePath(); };
      wrap(S, X, Y, R * 1.6, [x, h], (x, h) => { x.fillStyle = shade(o.wall, 0.35); path(x, 1.1); x.fill(); x.fillStyle = 'rgba(30,25,10,.4)'; path(x, 1.03); x.fill(); x.save(); path(x, 1); x.fillStyle = '#a39a84'; x.fill(); x.clip(); if (R > 70) { x.fillStyle = '#4c4030'; x.fillRect(-R, -R * 0.5, R * 2, R); for (let e = -4; e < 5; e++) { x.fillStyle = e & 1 ? '#8a6d4a' : '#7a5f40'; x.fillRect(-R * 2, e * 24, R * 4, 18); } } x.restore(); h.fillStyle = '#b0b0b0'; path(h, 1.12); h.fill(); h.fillStyle = '#404040'; path(h, 1); h.fill(); }); }
    grain(x, 'stain', 'multiply', 0.5); x.globalAlpha = 0.22; for (let i = 0; i < 22; i++) { const X = q() * S, Y = q() * S, L = 120 + q() * 380, w = 8 + q() * 26; wrap(S, X, Y, 520, [x], (x) => { const g = x.createLinearGradient(0, 0, 0, L); g.addColorStop(0, '#3c351c'); g.addColorStop(1, 'rgba(60,53,28,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(-w / 2, 0); x.lineTo(w / 2, 0); x.lineTo(2, L); x.lineTo(-2, L); x.fill(); }); } x.globalAlpha = 1; grain(h, 'soft', 'overlay', 0.8);
  },
  hex(x, h, r, S, q, o) {
    x.fillStyle = o.organic ? shade(o.wall, -0.32) : shade(o.wall, -0.28); x.fillRect(0, 0, S, S); h.fillStyle = '#303030'; h.fillRect(0, 0, S, S); const nx = 6, w = S / nx, ny = 8, vh = S / ny, R = w / Math.sqrt(3);
    const hx = (c, R) => { c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(Math.sin(k * TAU / 6) * R, Math.cos(k * TAU / 6) * R * (vh * 1.5 / 1.5) / (R0 * 1.5) ); c.closePath(); }, R0 = R;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = q(), X = (i + (j & 1 ? 0.5 : 0)) * w, Y = j * vh, sel = v > 0.88, sx = 1, sy = vh / (R * 1.5);
      wrap(S, X, Y, R * 1.2, [x, h, r], (x, h, r) => { for (const c of [x, h, r]) { c.scale(sx, sy); c.lineJoin = 'round'; } const P = (c, k) => { c.beginPath(); for (let e = 0; e < 6; e++) c.lineTo(Math.sin(e * TAU / 6) * R * k, Math.cos(e * TAU / 6) * R * k); c.closePath(); };
        x.fillStyle = mix(o.wall, o.wall2, sel ? 1 : v * 0.6); P(x, 0.92); x.fill(); h.fillStyle = '#808080'; P(h, 0.94); h.fill(); h.fillStyle = o.organic ? '#b8b8b8' : '#989898'; P(h, 0.72); h.fill();
        if (o.organic) { x.fillStyle = shade(mix(o.wall, o.wall2, 0.5 + v * 0.5), 0.05); P(x, 0.66); x.fill(); } else { x.strokeStyle = shade(o.wall2, 0.12); x.globalAlpha = 0.5; x.lineWidth = 3; P(x, 0.8); x.stroke(); x.globalAlpha = 1; if (sel) { x.fillStyle = o.accent; x.globalAlpha = 0.5; P(x, 0.3); x.fill(); x.globalAlpha = 1; } for (let e = 0; e < 6; e += 2) { x.fillStyle = shade(o.wall2, 0.25); x.beginPath(); x.arc(Math.sin(e * TAU / 6) * R * 0.7, Math.cos(e * TAU / 6) * R * 0.7, 5, 0, TAU); x.fill(); } }
        r.fillStyle = o.organic ? '#a0a0a0' : '#686868'; P(r, 0.92); r.fill(); }); }
  },
  dots(x, h, r, S, q, o) { x.fillStyle = o.wall; x.fillRect(0, 0, S, S); x.fillStyle = o.wall2; for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) { x.beginPath(); x.arc((i + (j & 1 ? 0.5 : 0)) * 128, (j + 0.5) * 128, 22, 0, TAU); x.fill(); } },
  plain(x, h, r, S, q, o) { // silk with big soft deco arches
    x.fillStyle = o.wall; x.fillRect(0, 0, S, S); const n = 4, w = S / n; for (let j = -1; j < 19; j++) for (let i = -1; i <= n; i++) { const X = (i + (j & 1 ? 0.5 : 0) + 0.5) * w, Y = j * 64 + 64; for (let k = 0; k < 5; k++) { x.fillStyle = [mix(o.wall, o.wall2, 0.75), shade(o.wall, 0.5), mix(o.wall, o.wall2, 0.34), shade(o.wall, 0.5), mix(o.wall, o.wall2, 0.6)][k]; x.beginPath(); x.arc(X, Y, w * 0.5 * [1, 0.965, 0.7, 0.62, 0.3][k], 0, TAU); x.fill(); } }
    x.fillStyle = o.wall; r.fillStyle = '#909090'; r.fillRect(0, 0, S, S);
  },
};
export function wallTextures(o) { const key = ['w', o.pattern, o.wall, o.wall2, o.accent, o.bold, o.wide, o.soft, o.botanical, o.organic].join(); return makeSet(key, 8, 11, (x, h, r, S, q) => { (W[o.pattern] || W.plain)(x, h, r, S, q, o); wear(x, o.pattern === 'tile' ? 0.14 : 0.3); if (o.pattern !== 'tile') grain(h, 'fine', 'overlay', /panel|hex|stripes/.test(o.pattern) ? 0.07 : 0.2, S, 2); }, { brick: 1.3, tile: 1.1, panel: 1.6, hex: 1.2, grime: 1.6 }[o.pattern] || 0.7); }

// ---------- floors ----------
function woodFill(x, h, S, q, base, n, contrast) { const w = S / n; for (let i = 0; i < n; i++) { x.fillStyle = shade(base, (q() - 0.5) * 0.2 * contrast); x.fillRect(i * w, 0, w, S); } }
/** One board (grain along x), clipped, with wavy grain, knots and a bevelled highlight. */
function board(x, h, r, X, Y, L, w, c, q, rough, S) {
  const off = X + L > S ? [0, -S] : [0]; const sd = q() * 1e6 | 0;
  for (const o of off) { const z = rng(sd + 1), X0 = X + o; x.save(); rr(x, X0 + 2, Y + 2, L - 4, w - 4, 5); x.fillStyle = c; x.fill(); x.clip();
    for (let k = 0; k < 11; k++) { const y = Y + (k + z()) / 11 * w; x.strokeStyle = z() > 0.35 ? shade(c, -0.22 - z() * 0.12) : shade(c, 0.14); x.globalAlpha = 0.28 + z() * 0.3; x.lineWidth = 1.5 + z() * 3.5; x.beginPath(); x.moveTo(X0, y); for (let e = 1; e <= 5; e++) x.quadraticCurveTo(X0 + L * (e - 0.5) / 5, y + (z() - 0.5) * w * 0.2, X0 + L * e / 5, y + (z() - 0.5) * w * 0.12); x.stroke(); }
    if (z() > 0.45) { const kx = X0 + L * (0.15 + z() * 0.7), ky = Y + w * (0.3 + z() * 0.4); x.globalAlpha = 0.5; for (let k = 3; k > 0; k--) { x.fillStyle = shade(c, k & 1 ? -0.42 : -0.18); x.beginPath(); x.ellipse(kx, ky, k * 7 * (1 + rough), k * 3.6 * (1 + rough), 0, 0, TAU); x.fill(); } }
    x.globalAlpha = 0.22; x.fillStyle = '#fff2d8'; x.fillRect(X0, Y + 3, L, 4); x.globalAlpha = 0.3; x.fillStyle = '#140800'; x.fillRect(X0, Y + w - 8, L, 6); x.restore(); x.globalAlpha = 1;
    const lift = 0.52 + z() * 0.2 * (1 + rough); h.fillStyle = grey(lift - 0.12); rr(h, X0 + 3, Y + 3, L - 6, w - 6, 6); h.fill(); h.fillStyle = grey(lift); rr(h, X0 + 7, Y + 7, L - 14, w - 14, 6); h.fill(); r.fillStyle = grey(rough ? 0.82 : 0.42 + z() * 0.14); r.fillRect(X0, Y, L, w); }
}
const F = {
  wood(x, h, r, S, q, a, b, rough = 0) {
    const n = rough ? 7 : 8, w = S / n; x.fillStyle = shade(b, -0.62); x.fillRect(0, 0, S, S); h.fillStyle = '#202020'; h.fillRect(0, 0, S, S);
    for (let j = 0; j < n; j++) { let X = (j * 0.37 % 1) * S * 0.5 + 20, end = X + S; const cuts = rough ? [0.62, 0.38] : [0.56, 0.44]; for (const c of (j & 1 ? cuts : [...cuts].reverse())) { const L = c * S, v = q(); board(x, h, r, X % S, j * w, L, w - (rough ? 5 : 0), shade(mix(a, b, v), (q() - 0.45) * (rough ? 0.3 : 0.18)), q, rough, S);
      for (const e of [18, L - 18]) for (const f of [0.24, 0.76]) wrap(S, (X + e) % S, (j + f) * w, 8, [x, h], (x, h) => { x.fillStyle = shade(b, -0.6); x.beginPath(); x.arc(0, 0, rough ? 6 : 4, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,240,210,.35)'; x.beginPath(); x.arc(-1, -1.5, 2, 0, TAU); x.fill(); h.fillStyle = '#404040'; h.beginPath(); h.arc(0, 0, 5, 0, TAU); h.fill(); }); X += L; } }
    if (rough) { grain(x, 'stain', 'multiply', 0.16); x.strokeStyle = 'rgba(20,10,0,.35)'; for (let i = 0; i < 26; i++) { x.lineWidth = 1 + q() * 3; const X = q() * S, Y = (q() * n | 0) * w + 20 + q() * 80, L = 40 + q() * 130; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + L * 0.5, Y + q() * 8 - 4); x.lineTo(X + L, Y); x.stroke(); } }
  },
  plank(x, h, r, S, q, a, b) { F.wood(x, h, r, S, q, a, b, 0.6); },
  tile(x, h, r, S, q, a, b) {
    const n = 8, w = S / n; x.fillStyle = mix(shade(a, -0.3), shade(b, -0.3), 0.5); x.fillRect(0, 0, S, S); h.fillStyle = '#303030'; h.fillRect(0, 0, S, S); r.fillStyle = '#e0e0e0'; r.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = q(), c = (i + j) & 1 ? b : a, X = i * w, Y = j * w; const g = x.createLinearGradient(X, Y, X + w, Y + w); g.addColorStop(0, shade(c, 0.1 + v * 0.12)); g.addColorStop(1, shade(c, -0.04 - v * 0.06)); x.fillStyle = g; rr(x, X + 3, Y + 3, w - 6, w - 6, 9); x.fill();
      h.fillStyle = '#787878'; rr(h, X + 3, Y + 3, w - 6, w - 6, 10); h.fill(); h.fillStyle = grey(0.62 + v * 0.08); rr(h, X + 9, Y + 9, w - 18, w - 18, 8); h.fill(); r.fillStyle = grey(0.2 + q() * 0.14); rr(r, X + 3, Y + 3, w - 6, w - 6, 9); r.fill(); }
    grain(r, 'soft', 'soft-light', 0.7);
  },
  carpet(x, h, r, S, q, a, b) {
    x.fillStyle = a; x.fillRect(0, 0, S, S); const n = 8, w = S / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.save(); x.translate((i + 0.5) * w, (j + 0.5) * w); x.fillStyle = b; if ((i + j) & 1) { x.rotate(Math.PI / 4); rr(x, -30, -30, 60, 60, 12); x.fill(); x.fillStyle = shade(a, 0.13); rr(x, -13, -13, 26, 26, 6); x.fill(); } else { x.fillStyle = shade(a, 0.07); x.beginPath(); x.arc(0, 0, 9, 0, TAU); x.fill(); } x.restore(); }
    for (let i = 0; i < 26000; i++) { const X = q() * S, Y = q() * S, L = 5 + q() * 6, v = q(), e = q() * 1.4 + 0.9; x.strokeStyle = v > 0.5 ? 'rgba(255,248,235,.14)' : 'rgba(20,10,25,.15)'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(e) * L, Y + Math.sin(e) * L); x.stroke(); if (i & 1) { h.strokeStyle = v > 0.5 ? 'rgba(230,230,230,.5)' : 'rgba(30,30,30,.5)'; h.lineWidth = 3.4; h.beginPath(); h.moveTo(X, Y); h.lineTo(X + Math.cos(e) * L, Y + Math.sin(e) * L); h.stroke(); } }
    r.fillStyle = '#f4f4f4'; r.fillRect(0, 0, S, S);
  },
  stone(x, h, r, S, q, a, b) { // crazy-paved flagstones on a jittered grid
    x.fillStyle = shade(b, -0.5); x.fillRect(0, 0, S, S); grain(x, 'fine', 'overlay', 0.5); h.fillStyle = '#282828'; h.fillRect(0, 0, S, S); const n = 5, w = S / n, P = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P[i + j * n] = [(q() - 0.5) * w * 0.42, (q() - 0.5) * w * 0.42]; const at = (i, j) => { const p = P[(i + n) % n + ((j + n) % n) * n]; return [i * w + p[0], j * w + p[1]]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = shade(mix(a, b, q()), (q() - 0.45) * 0.22), hv = 0.55 + q() * 0.22, pts = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], cx = pts.reduce((s, p) => s + p[0], 0) / 4, cy = pts.reduce((s, p) => s + p[1], 0) / 4, pp = q() > 0.62 && 0;
      wrap(S, cx, cy, w, [x, h, r], (x, h, r) => { const poly = (c, k) => { c.beginPath(); const m = pts.map((p) => [(p[0] - cx) * k, (p[1] - cy) * k]); for (let e = 0; e < 4; e++) { const [ax, ay] = m[e], [bx, by] = m[(e + 1) % 4], [zx, zy] = m[(e + 3) % 4], t = 0.16; if (!e) c.moveTo(ax + (zx - ax) * t, ay + (zy - ay) * t); else c.lineTo(ax + (zx - ax) * t, ay + (zy - ay) * t); c.quadraticCurveTo(ax, ay, ax + (bx - ax) * t, ay + (by - ay) * t); } c.closePath(); };
        poly(x, 0.94); x.fillStyle = c; x.fill(); x.save(); x.clip(); x.fillStyle = 'rgba(255,245,220,.14)'; x.fillRect(-w, -w * 0.5 - 6, w * 2, 26); x.fillStyle = 'rgba(20,12,0,.16)'; x.fillRect(-w, w * 0.4, w * 2, 40); x.restore(); h.fillStyle = grey(hv - 0.18); poly(h, 0.95); h.fill(); h.fillStyle = grey(hv); poly(h, 0.87); h.fill(); r.fillStyle = '#b8b8b8'; poly(r, 0.94); r.fill(); }); }
    grain(x, 'fine', 'soft-light', 0.3, S, 3); grain(x, 'soft', 'soft-light', 0.5, S, 2); grain(h, 'soft', 'overlay', 0.4); grain(h, 'fine', 'overlay', 0.16, S, 3);
    for (let i = 0; i < 90; i++) { const p = at(q() * n | 0, q() * n | 0), t = q(), o = q() > 0.5 ? [w * t, 0] : [0, w * t]; wrap(S, p[0] + o[0], p[1] + o[1], 14, [x], (x) => { x.fillStyle = 'rgba(94,128,62,.5)'; x.beginPath(); x.arc(0, 0, 4 + t * 8, 0, TAU); x.fill(); }); }
  },
  rubber(x, h, r, S, q, a, b) {
    const n = 4, w = S / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) & 1 ? b : a; x.fillRect(i * w, j * w, w, w); } for (let i = 0; i < 2600; i++) { x.fillStyle = q() > 0.8 ? '#ff9f1c' : shade(a, 0.35); x.globalAlpha = 0.6; const s = 2 + q() * 4; x.fillRect(q() * S, q() * S, s, s); } x.globalAlpha = 1;
    x.strokeStyle = shade(b, -0.6); h.strokeStyle = '#303030'; for (const c of [x, h]) { c.lineWidth = 5; c.lineJoin = 'round'; for (let i = 0; i <= n; i++) for (const v of [0, 1]) { c.save(); if (v) { c.translate(S, 0); c.rotate(Math.PI / 2); } c.beginPath(); c.moveTo(i * w, 0); for (let j = 0; j < n; j++) for (let k = 0; k < 2; k++) { const y = (j + k * 0.5 + 0.17) * w; c.lineTo(i * w, y); c.lineTo(i * w + (k ? 24 : -24), y - 10); c.lineTo(i * w + (k ? 24 : -24), y + 52); c.lineTo(i * w, y + 42); } c.lineTo(i * w, S); c.stroke(); c.restore(); } } grain(h, 'fine', 'overlay', 0.5, S, 2); r.fillStyle = '#c8c8c8'; r.fillRect(0, 0, S, S);
  },
  metal(x, h, r, S, q, a, b) { // tread plate
    const n = 4, w = S / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = shade(mix(a, b, q()), (q() - 0.5) * 0.12), X = i * w, Y = j * w; x.fillStyle = c; x.fillRect(X, Y, w, w); r.fillStyle = grey(0.36 + q() * 0.16); r.fillRect(X, Y, w, w);
      for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { const s = (u + v) & 1 ? 1 : -1; for (const g of [x, h]) { g.save(); g.translate(X + (u + 0.5) * 32, Y + (v + 0.5) * 32); g.rotate(s * Math.PI / 4); if (g === x) { g.fillStyle = shade(c, -0.25); g.beginPath(); g.ellipse(1, 2, 13, 5, 0, 0, TAU); g.fill(); g.fillStyle = shade(c, 0.24); } else g.fillStyle = '#d8d8d8'; g.beginPath(); g.ellipse(0, 0, 12, 3.8, 0, 0, TAU); g.fill(); g.restore(); } }
      x.strokeStyle = shade(b, -0.5); x.lineWidth = 5; x.strokeRect(X, Y, w, w); x.strokeStyle = shade(a, 0.2); x.lineWidth = 2; x.strokeRect(X + 5, Y + 5, w - 10, w - 10); h.strokeStyle = '#303030'; h.lineWidth = 7; h.strokeRect(X, Y, w, w);
      for (const e of [20, w - 20]) for (const f of [20, w - 20]) { x.fillStyle = shade(b, -0.35); x.beginPath(); x.arc(X + e, Y + f, 11, 0, TAU); x.fill(); x.fillStyle = shade(a, 0.3); x.beginPath(); x.arc(X + e - 1, Y + f - 2, 7.5, 0, TAU); x.fill(); h.fillStyle = '#e8e8e8'; h.beginPath(); h.arc(X + e, Y + f, 9, 0, TAU); h.fill(); } }
    grain(r, 'soft', 'overlay', 0.6); grain(x, 'stain', 'multiply', 0.12);
  },
  marble(x, h, r, S, q, a, b) {
    const n = 4, w = S / n, dk = new THREE.Color(b).getHSL({}).l < 0.4;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = dk && (i + j) & 1 ? mix(b, a, 0.12) : shade(a, (q() - 0.5) * 0.06), X = i * w, Y = j * w, vein = dk && (i + j) & 1 ? a : dk ? shade(b, 0.3) : shade(b, -0.32); x.save(); x.beginPath(); x.rect(X, Y, w, w); x.clip(); x.fillStyle = c; x.fillRect(X, Y, w, w);
      const g = x.createRadialGradient(X + q() * w, Y + q() * w, 0, X + w / 2, Y + w / 2, w); g.addColorStop(0, shade(c, dk ? 0.1 : 0.05)); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(X, Y, w, w);
      for (let k = 0; k < 6; k++) { let px = X + q() * w, py = Y - 10, an = 0.6 + q() * 1.6; x.strokeStyle = vein; x.globalAlpha = 0.18 + q() * 0.4; x.lineWidth = 1 + q() * 4; x.beginPath(); x.moveTo(px, py); for (let e = 0; e < 9; e++) { an += (q() - 0.5) * 1.1; an = Math.max(0.2, Math.min(2.9, an)); px += Math.cos(an) * 38; py += Math.sin(an) * 38; x.lineTo(px, py); } x.stroke(); } x.globalAlpha = 1; x.restore(); x.strokeStyle = 'rgba(90,60,50,.4)'; x.lineWidth = 3; x.strokeRect(X, Y, w, w); h.strokeStyle = '#484848'; h.lineWidth = 5; h.strokeRect(X, Y, w, w); }
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { x.save(); x.translate(i * w, j * w); x.rotate(Math.PI / 4); x.fillStyle = dk ? '#b98a35' : mix(b, '#d6a3a8', 0.5); x.fillRect(-26, -26, 52, 52); x.strokeStyle = 'rgba(60,35,30,.5)'; x.lineWidth = 3; x.strokeRect(-26, -26, 52, 52); x.restore(); }
    r.fillStyle = '#2c2c2c'; r.fillRect(0, 0, S, S); grain(r, 'soft', 'overlay', 0.5);
  },
};
export function floorTextures(f) { return makeSet(['f', f.kind, f.a, f.b].join(), 8, 5, (x, h, r, S, q) => { (F[f.kind] || F.wood)(x, h, r, S, q, f.a, f.b); if (f.kind !== 'marble') wear(x, f.kind === 'tile' ? 0.16 : 0.28); }, { carpet: 0.9, stone: 1.5, marble: 0.5, metal: 1.2, tile: 0.9 }[f.kind] || 1.3); }

// ---------- what you see out of a window, per act ----------
const views = {};
/** act 0..3 → 512² CanvasTexture of the view outside: use as map + emissiveMap on a window pane. */
export function windowViewTexture(act) {
  act = Math.max(0, Math.min(3, act | 0)); if (views[act]) return views[act];
  const S = 512, c = canvas(S), x = c.getContext('2d'), q = rng(act + 3), P = [['#79c4f5', '#fdf0cf', '#9ccf8a', '#6fae68', '#5b9660'], ['#73899d', '#cfc4b4', '#92a3a0', '#6e8584', '#556c6c'], ['#121a42', '#574b94', '#2c2f66', '#1e2150', '#14163a'], ['#41142c', '#ff8347', '#8a3448', '#5c2038', '#3a1428']][act];
  const g = x.createLinearGradient(0, 0, 0, S * 0.7); g.addColorStop(0, P[0]); g.addColorStop(1, P[1]); x.fillStyle = g; x.fillRect(0, 0, S, S);
  if (act === 2) { x.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { x.globalAlpha = 0.4 + q() * 0.6; x.beginPath(); x.arc(q() * S, q() * 280, 0.8 + q() * 2, 0, TAU); x.fill(); } x.globalAlpha = 1; x.fillStyle = '#fdf3cf'; x.shadowColor = '#cfd4ff'; x.shadowBlur = 50; x.beginPath(); x.arc(370, 110, 46, 0, TAU); x.fill(); x.shadowBlur = 0; x.fillStyle = 'rgba(200,190,150,.5)'; for (const [a, b, r] of [[355, 100, 9], [385, 122, 13], [378, 88, 6]]) { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); } }
  if (act === 0 || act === 3) { x.fillStyle = act ? '#ffd08a' : '#fff6d0'; x.shadowColor = x.fillStyle; x.shadowBlur = 70; x.beginPath(); x.arc(act ? 330 : 120, act ? 270 : 110, 40, 0, TAU); x.fill(); x.shadowBlur = 0; }
  x.fillStyle = ['#ffffff', '#a9b2b8', '#3a3a78', '#6d2438'][act]; for (let i = 0; i < 6; i++) { const X = q() * S, Y = 60 + q() * 170, w = 40 + q() * 50; x.globalAlpha = 0.8; for (const [a, b, r] of [[0, 0, 0.5], [-0.6, 0.1, 0.34], [0.6, 0.1, 0.36], [0.2, -0.2, 0.4]]) { x.beginPath(); x.arc(X + a * w, Y + b * w, r * w, 0, TAU); x.fill(); } x.globalAlpha = 1; }
  for (let k = 0; k < 3; k++) { const y0 = 300 + k * 60; x.fillStyle = P[2 + k]; x.beginPath(); x.moveTo(0, S); for (let i = 0; i <= 32; i++) x.lineTo(i * 16, y0 + Math.sin(i * 0.28 + k * 2.1) * 26 + Math.sin(i * 0.61 + k) * 9); x.lineTo(S, S); x.fill();
    for (let i = 0; i < 5; i++) { const X = 30 + i * 105 + q() * 40 + k * 20, w = 34 + k * 12, H = 30 + q() * 22 + k * 10, Y = y0 + 34 - H + Math.sin(X / 16 * 0.28 + k * 2.1) * 26; if (q() > 0.45) { x.fillStyle = shade(P[2 + k], act < 2 ? 0.25 : -0.15); x.fillRect(X, Y, w, H + 60); x.fillStyle = act < 2 ? mix(P[2 + k], '#c96a4e', 0.6) : shade(P[2 + k], -0.4); x.beginPath(); x.moveTo(X - 7, Y); x.lineTo(X + w / 2, Y - w * 0.7); x.lineTo(X + w + 7, Y); x.fill(); x.fillStyle = act ? '#ffd27a' : '#e8f6ff'; x.fillRect(X + w * 0.2, Y + 9, w * 0.22, w * 0.26); x.fillRect(X + w * 0.58, Y + 9, w * 0.22, w * 0.26); } else { x.fillStyle = shade(P[2 + k], -0.14); x.beginPath(); x.arc(X + w / 2, Y + 8, w * 0.62, 0, TAU); x.arc(X + w * 0.1, Y + 24, w * 0.45, 0, TAU); x.arc(X + w * 0.9, Y + 24, w * 0.45, 0, TAU); x.fill(); } } }
  if (act === 1) { x.strokeStyle = 'rgba(235,245,255,.45)'; x.lineWidth = 2; for (let i = 0; i < 90; i++) { const X = q() * S, Y = q() * S, L = 14 + q() * 26; x.beginPath(); x.moveTo(X, Y); x.lineTo(X - L * 0.25, Y + L); x.stroke(); } x.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(q() * S, q() * S, 2 + q() * 4, 0, TAU); x.fill(); } }
  return (views[act] = tex(c, { repeat: false }));
}
