// Dollhouse room shells: floor slab, papered back wall, cutaway dividers with arched doorways.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wallTextures, floorTextures, windowViewTexture, shade, mix, rng, canvas, tex } from '../gfx/textures.js';

const H = 11, Z0 = -8, Z1 = 8, LIP = 8.5, T = 0.6; // ceiling, back, front, slab edge, divider thickness
// wain: panel|bead|tile|metal|plank|stone ; the rest feeds the wallpaper painter
const STYLE = {
  1: { wain: 'bead' }, 2: { wain: 'none' }, 3: { wain: 'panel' }, 4: { wain: 'bead', wainC: '#ffffff' }, 5: { wain: 'panel' }, 6: { wain: 'stone', botanical: true, wainC: '#a9a18d' },
  7: { wain: 'tile', wainC: '#8cc9e4' }, 8: { wain: 'none' }, 9: { wain: 'panel', wainC: '#4d3022' }, 10: { wain: 'plank', wainC: '#6b624a' }, 11: { wain: 'tile', soft: true, wainC: '#f6f3ec', trimC: '#c8463c' },
  12: { wain: 'metal', bold: 1, wainC: '#262d35' }, 13: { wain: 'metal', wainC: '#3a4c57' }, 14: { wain: 'panel', wainC: '#2a1830' }, 15: { wain: 'stone', organic: true, wainC: '#7d7056' }, 16: { wain: 'panel', wainC: '#fff7f8' },
  17: { wain: 'bead', wide: true, soft: true, wainC: '#e9dcbd', stripe2: 0.16 }, 18: { wain: 'tile', wainC: '#d8f0f4' }, 19: { wain: 'panel', wainC: '#5a2a22' }, 20: { wain: 'metal', bold: 2, wainC: '#3b4248', hazard: true },
};
const col = new THREE.Color(), M4 = new THREE.Matrix4();

/** Collects vertex-coloured trim pieces → one draw call. */
class Bag {
  constructor() { this.g = []; }
  add(g, c, m) { if (m) g.applyMatrix4(m); if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g.push(g); return this; }
  /** Chamfered box between two corners. */
  box(x0, y0, z0, x1, y1, z1, c, b = 0.05) { return this.add(chamfer(x1 - x0, y1 - y0, z1 - z0, b), c, M4.makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); }
  /** Moulding: profile [[out, y]...] swept from a to b (both [x,z]); `out` points to n [nx,nz]. */
  mould(prof, a, b, n, c) { const p = [], N = prof.length; for (let i = 0; i < N - 1; i++) { const [o0, y0] = prof[i], [o1, y1] = prof[i + 1], A = [a[0] + n[0] * o0, y0, a[1] + n[1] * o0], B = [b[0] + n[0] * o0, y0, b[1] + n[1] * o0], C = [b[0] + n[0] * o1, y1, b[1] + n[1] * o1], D = [a[0] + n[0] * o1, y1, a[1] + n[1] * o1]; p.push(...A, ...B, ...C, ...A, ...C, ...D); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.length / 3 * 2, 2)); return this.add(g, c); }
  mesh(mat, ao) { const g = mergeGeometries(this.g), p = g.attributes.position, c = g.attributes.color.array; if (ao) for (let i = 0; i < p.count; i++) { const v = ao(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] *= v; c[i * 3 + 1] *= v * 0.985 + 0.015 * v * v; c[i * 3 + 2] *= v; } const m = new THREE.Mesh(g, mat); m.receiveShadow = m.castShadow = true; return m; }
}
/** Box with softly shaded bevels: 24 verts, 44 tris. */
export function chamfer(w, h, d, b) {
  const H = [w / 2, h / 2, d / 2]; b = Math.min(b, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9); const p = [], n = [], u = [], ix = [], id = (sx, sy, sz, ax) => ((sx > 0 ? 1 : 0) | (sy > 0 ? 2 : 0) | (sz > 0 ? 4 : 0)) * 3 + ax;
  for (let c = 0; c < 8; c++) for (let ax = 0; ax < 3; ax++) { const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1], v = s.map((q, i) => q * (i === ax ? H[i] : H[i] - b)); p.push(...v); n.push(...s.map((q, i) => (i === ax ? q : 0))); u.push(ax === 0 ? v[2] : v[0], ax === 1 ? v[2] : v[1]); }
  const tri = (a, b, c) => { const g = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], A = g(a), B = g(b), C = g(c), e = B.map((q, i) => q - A[i]), f = C.map((q, i) => q - A[i]), m = A.map((q, i) => q + B[i] + C[i]); const d = (e[1] * f[2] - e[2] * f[1]) * m[0] + (e[2] * f[0] - e[0] * f[2]) * m[1] + (e[0] * f[1] - e[1] * f[0]) * m[2]; d > 0 ? ix.push(a, b, c) : ix.push(a, c, b); };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); }, S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const s of [-1, 1]) { quad(...S.map(([a, b]) => id(s, a, b, 0))); quad(...S.map(([a, b]) => id(a, s, b, 1))); quad(...S.map(([a, b]) => id(a, b, s, 2))); }
  for (const [a, c] of S) { quad(id(a, c, -1, 0), id(a, c, 1, 0), id(a, c, 1, 1), id(a, c, -1, 1)); quad(id(a, -1, c, 0), id(a, 1, c, 0), id(a, 1, c, 2), id(a, -1, c, 2)); quad(id(-1, a, c, 1), id(1, a, c, 1), id(1, a, c, 2), id(-1, a, c, 2)); }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
const smooth = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
/** Multiply a baked occlusion/age tint into a surface: f(x,y,z) → 0..1 */
function bakeAO(g, f, cool = '#241a33') { const p = g.attributes.position, a = new Float32Array(p.count * 3), k = col.set(cool).toArray(); for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i)); for (let c = 0; c < 3; c++) a[i * 3 + c] = k[c] + (1 - k[c]) * v; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }

// The divider's cut line, from the back wall to the front: tall at the back, swoops over the door, steps right down at the front.
const CUT = (() => { const p = [[Z0, H], [-6.6, H]], cz = (a, b, n) => { for (let i = 1; i <= n; i++) { const t = i / n, s = t * t * (3 - 2 * t); p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * s]); } }; cz([-6.6, H], [-3, 5.9], 18); p.push([2.55, 5.9]); cz([2.55, 5.9], [3.5, 1.2], 9); p.push([LIP - 0.02, 1.2]); return p; })();
const ARCH = (() => { const p = [[2, 0], [2, 3.1]]; for (let i = 1; i < 16; i++) { const a = i / 16 * Math.PI; p.push([Math.cos(a) * 2, 3.1 + Math.sin(a) * 1.15]); } p.push([-2, 3.1], [-2, 0]); return p; })();

const mats = new Map(); // per house (+dark): {wall, wallSide, floor, trim}
function materials(house, dark) {
  const key = house.id + (dark ? 'd' : ''), W = wallTextures(paper(house)), F = floorTextures(house.floor), k = house.floor.kind; let m = mats.get(key);
  if (!m) { const tint = dark ? '#c6c9ec' : '#ffffff', N = (v) => new THREE.Vector2(v, v), base = { vertexColors: true, color: tint };
    m = { wall: new THREE.MeshStandardMaterial({ ...base, normalScale: N(0.7), roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), floor: new THREE.MeshStandardMaterial({ ...base, normalScale: N(0.8), roughness: 1, metalness: k === 'metal' ? 0.35 : 0 }), trim: new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, metalness: 0.02, shadowSide: THREE.DoubleSide }) }; mats.set(key, m); }
  Object.assign(m.wall, { map: W.map, normalMap: W.normalMap, roughnessMap: W.roughnessMap }); Object.assign(m.floor, { map: F.map, normalMap: F.normalMap, roughnessMap: F.roughnessMap }); if (mats.size > 5) { const [k0, o] = mats.entries().next().value; if (k0 !== key) { mats.delete(k0); for (const q of Object.values(o)) q.dispose(); } } return m;
}
const paper = (h) => { const s = STYLE[h.id] || {}; return { pattern: h.pattern, wall: h.wall, wall2: s.stripe2 ? mix(h.wall, h.wall2, s.stripe2) : h.wall2, accent: h.accent, bold: s.bold, wide: s.wide, soft: s.soft, botanical: s.botanical, organic: s.organic }; };

/** Wainscot along a wall from a to b ([x,z], length on one axis), facing n. skip = [lo,hi] along the run to leave open. */
function wainscot(B, a, b, n, h, c, kind, seed) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2) return; const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], q = rng(seed), dk = shade(c, -0.2), lt = shade(c, 0.12);
  const slab = (s0, s1, y0, y1, o0, o1, cc, bv = 0.04) => { const x = [a[0] + d[0] * s0 + n[0] * o0, a[0] + d[0] * s1 + n[0] * o1], z = [a[1] + d[1] * s0 + n[1] * o0, a[1] + d[1] * s1 + n[1] * o1]; B.box(Math.min(...x), y0, Math.min(...z), Math.max(...x), y1, Math.max(...z), cc, bv); };
  const top = h, bot = 0.55;
  if (kind === 'none') return;
  if (kind === 'panel') { slab(0, L, bot, top, 0, 0.05, c); const k = Math.max(1, Math.round(L / 2.1)), w = L / k; for (let i = 0; i < k; i++) { const s = i * w + 0.24, e = (i + 1) * w - 0.24, y0 = bot + 0.3, y1 = top - 0.32; slab(s, e, y0, y1, 0.03, 0.062, dk, 0.01); slab(s + 0.14, e - 0.14, y0 + 0.14, y1 - 0.14, 0.03, 0.12, lt, 0.07); for (const [p, r, u, v] of [[s, e, y0, y0 + 0.08], [s, e, y1 - 0.08, y1], [s, s + 0.08, y0, y1], [e - 0.08, e, y0, y1]]) slab(p, r, u, v, 0.03, 0.1, c, 0.03); } }
  else if (kind === 'bead') { slab(0, L, bot, top, 0, 0.03, dk, 0.01); const k = Math.max(1, Math.round(L / 0.62)), w = L / k; for (let i = 0; i < k; i++) slab(i * w + 0.02, (i + 1) * w - 0.02, bot, top, 0, 0.1, shade(c, (q() - 0.5) * 0.1), 0.05); }
  else if (kind === 'plank') { slab(0, L, bot, top, 0, 0.02, '#2b261b', 0.01); const k = Math.max(1, Math.round(L / 0.95)), w = L / k; for (let i = 0; i < k; i++) { if (q() < 0.1 && k > 3) continue; slab(i * w + 0.03, (i + 1) * w - 0.03, bot, top - (q() < 0.25 ? q() * 0.7 : 0), 0, 0.07 + q() * 0.05, shade(c, (q() - 0.6) * 0.36), 0.03); } }
  else if (kind === 'metal') { const k = Math.max(1, Math.round(L / 3)), w = L / k; for (let i = 0; i < k; i++) { slab(i * w + 0.03, (i + 1) * w - 0.03, bot, top, 0, 0.08, shade(c, (q() - 0.5) * 0.12), 0.04); for (let e = 0; e < 5; e++) for (const y of [bot + 0.18, top - 0.18]) { const s = i * w + 0.2 + e * (w - 0.4) / 4; slab(s - 0.05, s + 0.05, y - 0.05, y + 0.05, 0.06, 0.13, shade(c, 0.25), 0.035); } } }
  else { const st = kind === 'stone', rows = st ? 3 : 4, rh = (top - bot) / rows, k = Math.max(1, Math.round(L / (st ? 1.3 : 0.6))), w = L / k; slab(0, L, bot, top, 0, 0.03, st ? shade(c, -0.5) : shade(c, -0.3), 0.01); for (let r = 0; r < rows; r++) for (let i = 0; i <= k; i++) { const o = st && r & 1 ? -0.5 : 0, s = Math.max(0, (i + o) * w), e = Math.min(L, (i + 1 + o) * w); if (e - s < 0.12) continue; slab(s + 0.02, e - 0.02, bot + r * rh + 0.02, bot + (r + 1) * rh - 0.02, 0, st ? 0.08 + q() * 0.08 : 0.08, shade(c, st ? (q() - 0.55) * 0.3 : (q() - 0.3) * 0.16), st ? 0.09 : 0.035); } }
}
const rail = (y, s = 1) => [[0, y - 0.16 * s], [0.1 * s, y - 0.12 * s], [0.12 * s, y - 0.02 * s], [0.2 * s, y + 0.04 * s], [0.2 * s, y + 0.12 * s], [0, y + 0.14 * s]];
const SKIRT = [[0.17, 0], [0.17, 0.42], [0.13, 0.5], [0.09, 0.54], [0.08, 0.64], [0, 0.66]];
const CROWN = [[0, 10], [0.1, 10.03], [0.12, 10.2], [0.3, 10.45], [0.52, 10.62], [0.55, 10.78], [0.66, 10.82], [0.66, 11], [0, 11]];

let hazardTex, cobTex, poolTex;
function hazard() { if (hazardTex) return hazardTex; const c = canvas(128, 64), x = c.getContext('2d'); x.fillStyle = '#f2c500'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#23272b'; for (const o of [-64, 0, 64, 128]) { x.beginPath(); x.moveTo(o, 64); x.lineTo(o + 32, 64); x.lineTo(o + 96, 0); x.lineTo(o + 64, 0); x.fill(); } return (hazardTex = new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.6 })); }
function cobweb() { if (cobTex) return cobTex; const c = canvas(256), x = c.getContext('2d'); x.strokeStyle = 'rgba(235,238,255,.75)'; x.lineCap = 'round'; const R = [0, 0.32, 0.66, 1, 1.28, Math.PI / 2], L = [230, 200, 235, 190, 225, 235]; R.forEach((a, i) => { x.lineWidth = 2.2; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * L[i], Math.sin(a) * L[i]); x.stroke(); }); x.lineWidth = 1.5; for (let k = 1; k < 8; k++) for (let i = 0; i < 5; i++) { if (k > 5 && (i * k) % 3 === 0) continue; const p = (j) => [Math.cos(R[j]) * L[j] * k / 8, Math.sin(R[j]) * L[j] * k / 8], [ax, ay] = p(i), [bx, by] = p(i + 1); x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo((ax + bx) * 0.44, (ay + by) * 0.44, bx, by); x.stroke(); } return (cobTex = new THREE.MeshBasicMaterial({ map: tex(c, { repeat: false }), transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide })); }
function pool() { if (poolTex) return poolTex; const c = canvas(256), x = c.getContext('2d'); x.filter = 'blur(9px)'; x.fillStyle = '#fff'; for (const [a, b] of [[40, 34], [134, 34], [40, 132], [134, 132]]) x.fillRect(a, b, 80, 84); return (poolTex = new THREE.MeshBasicMaterial({ map: tex(c, { repeat: false }), color: '#8ea6ff', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); }

/** One divider wall at local x = X. */
function divider(B, wallG, house, s, X, col3, wh, seed) {
  const { trim, wain } = col3, poly = [...ARCH.map(([z, y]) => [z, y]), [Z0, 0], ...CUT, [LIP - 0.02, 0]].map(([z, y]) => new THREE.Vector2(z, y));
  const tris = THREE.ShapeUtils.triangulateShape(poly, []), a0 = X - T / 2, a1 = X + T / 2;
  for (const [x, n] of [[a1, 1], [a0, -1]]) { // papered faces, finely split for baked shading
    const p = [], uv = [], push = (v) => { p.push(x, v.y, v.x); uv.push(-v.x * n / 8, v.y / 8); };
    const split = (a, b, c, d) => { const L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)); if (d === 0 || L < 1.6) { const w = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0; (w === n > 0 ? [a, b, c] : [a, c, b]).forEach(push); return; } const m = (u, v) => u.clone().add(v).multiplyScalar(0.5); if (L === a.distanceTo(b)) { split(a, m(a, b), c, d - 1); split(m(a, b), b, c, d - 1); } else if (L === b.distanceTo(c)) { split(a, b, m(b, c), d - 1); split(a, m(b, c), c, d - 1); } else { split(a, b, m(a, c), d - 1); split(m(a, c), b, c, d - 1); } };
    for (const t of tris) split(poly[t[0]], poly[t[1]], poly[t[2]], 9);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 ? 0 : n)), 3));
    wallG.push(bakeAO(g, (x, y, z) => (0.5 + 0.5 * smooth(-8, -5.6, z)) * (0.72 + 0.28 * smooth(0, 2.5, y))));
    const f = [n, 0], L = (z0, z1) => { if (z0 > 3) B.box(Math.min(x, x + n * 0.09), 0.6, z0, Math.max(x, x + n * 0.09), 1.08, z1, wain, 0.04); else wainscot(B, [x, z0], [x, z1], f, wh, wain, s.wain, seed + n); B.mould(SKIRT, n > 0 ? [x, z1] : [x, z0], n > 0 ? [x, z0] : [x, z1], f, trim); if (z0 < 3 && s.wain !== 'none') B.mould(rail(wh), n > 0 ? [x, z1] : [x, z0], n > 0 ? [x, z0] : [x, z1], f, trim); };
    L(Z0, -2.38); L(3.5, LIP - 0.04);
  }
  // poché cap over the cut line, door reveal and architrave
  const strip = (pts, w, y, c, flip) => { const p = []; for (let i = 0; i < pts.length - 1; i++) { let [z0, q0] = pts[i], [z1, q1] = pts[i + 1]; const v = [[X - w, q0 + y, z0], [X + w, q0 + y, z0], [X + w, q1 + y, z1], [X - w, q1 + y, z1]]; for (const k of flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) p.push(...v[k]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.length / 3 * 2, 2)); B.add(g, c); };
  const cap = col3.poche, w = T / 2 + 0.07, th = 0.16; { // thick rounded dark cap: offset the cut line along its normal
    const pts = [...CUT, [LIP + 0.06, 1.2], [LIP + 0.06, 0]], off = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy); return [p[0] - dy / l * th, p[1] + dz / l * th]; });
    const ring = (i) => [[X - w, pts[i]], [X - w, off[i], 0.6], [X + w, off[i], 0.6], [X + w, pts[i]]], P = []; for (let i = 0; i < pts.length - 1; i++) { const a = ring(i), b = ring(i + 1); for (let k = 0; k < 3; k++) { const v = [a[k], a[k + 1], b[k + 1], b[k]].map(([x, [z, y]]) => [x, y, z]); for (const e of [0, 2, 1, 0, 3, 2]) P.push(...v[e]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.length / 3 * 2, 2));
    const nn = g.attributes.normal, nv = pts.map((q, i) => [(off[i][1] - q[1]) / th, (off[i][0] - q[0]) / th]); for (let i = 0; i < pts.length - 1; i++) for (const [e, j] of [[0, i], [1, i + 1], [2, i], [3, i], [4, i + 1], [5, i + 1]]) nn.setXYZ(i * 18 + 6 + e, 0, nv[j][0], nv[j][1]); // smooth along the swoop
    B.add(g, cap); }
  strip([...ARCH].reverse(), T / 2 + 0.02, 0, shade(trim, -0.08), true);
  B.box(X - T / 2 - 0.02, 0, LIP - 0.03, X + T / 2 + 0.02, 1.2, LIP + 0.02, cap, 0.01);
  { const o = [[2.42, 0], [2.42, 3.1]]; for (let i = 1; i < 18; i++) { const a = i / 18 * Math.PI; o.push([Math.cos(a) * 2.42, 3.1 + Math.sin(a) * 1.55]); } o.push([-2.42, 3.1], [-2.42, 0]); const sh = new THREE.Shape([...o, ...[...ARCH].reverse()].map(([z, y]) => new THREE.Vector2(z, y)));
    for (const n of [1, -1]) { const g = new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 1 }); g.rotateY(-Math.PI / 2); g.scale(n > 0 ? -1 : 1, 1, 1); g.translate(X + n * (T / 2 - 0.02) , 0, 0); if (n > 0) { const ix = g.attributes.position, a = ix.array, nn = g.attributes.normal.array; for (let i = 0; i < a.length; i += 9) for (const r of [a, nn]) for (let k = 0; k < 3; k++) { const t = r[i + 3 + k]; r[i + 3 + k] = r[i + 6 + k]; r[i + 6 + k] = t; } } B.add(g, trim); }
    B.box(X - T / 2 - 0.17, 4.12, -0.24, X + T / 2 + 0.17, 4.8, 0.24, mix(trim, col3.accent, 0.55), 0.09); // keystone
    for (const z of [-2.21, 2.21]) B.box(X - T / 2 - 0.19, 0, z - 0.27, X + T / 2 + 0.19, 0.62, z + 0.27, shade(trim, -0.06), 0.06); } // plinth blocks
  B.box(X - T / 2 - 0.08, -0.03, -2, X + T / 2 + 0.08, 0.035, 2, shade(house.floor.b, -0.35), 0.03); // threshold
}

/** Everything static about a room. → { root } in room-local space (x 0..w, floor y=0). */
export function buildRoomShell(house, room, { w = room.w, index = 0 } = {}) {
  const root = new THREE.Group(), s = STYLE[house.id] || {}, dark = !!room.dark, mat = materials(house, dark), B = new Bag(), wallG = [], q = rng(house.id * 31 + index), wh = [2.7, 2.9, 2.6][house.id % 3];
  root.name = 'roomShell';
  const trim = s.trimC || house.trim, c3 = { trim, wain: s.wainC || mix(trim, house.wall, 0.25), poche: mix('#241c28', house.wall, 0.08), accent: house.accent };
  // floor, uv in metres, offset per room so joints differ
  const fx = Math.ceil(w / 1.6), fg = new THREE.PlaneGeometry(w + T, LIP - Z0, fx, 12); fg.rotateX(-Math.PI / 2); fg.translate(w / 2, 0, (LIP + Z0) / 2); const p = fg.attributes.position, fu = fg.attributes.uv; for (let i = 0; i < p.count; i++) fu.setXY(i, p.getX(i) / 8 + index * 0.375, -p.getZ(i) / 8);
  const edge = (x) => Math.min(smooth(-0.2, 2.6, x), smooth(-0.2, 2.6, w - x)), vary = (x, z) => 0.94 + 0.06 * Math.sin(x * 0.47 + index) * Math.cos(z * 0.6 + x * 0.21);
  bakeAO(fg, (x, y, z) => (0.4 + 0.6 * smooth(-8, -4.6, z)) * (0.62 + 0.38 * edge(x)) * vary(x, z) * (dark ? 0.84 + 0.16 * smooth(3, 9, edge(x) * 9) : 1)); const floor = new THREE.Mesh(fg, mat.floor); floor.receiveShadow = true; floor.name = 'floor'; root.add(floor);
  // back wall
  const bg = new THREE.PlaneGeometry(w + T, H, fx, 14); bg.translate(w / 2, H / 2, Z0); const bp = bg.attributes.position, bu = bg.attributes.uv; for (let i = 0; i < bp.count; i++) bu.setXY(i, bp.getX(i) / 8 + index * 0.25, (bp.getY(i) - wh) / 8);
  bakeAO(bg, (x, y) => (0.55 + 0.45 * smooth(0, 3.4, y)) * (0.52 + 0.48 * smooth(H, dark ? 4 : 7, y)) * (0.55 + 0.45 * edge(x)) * vary(x, y)); wallG.push(bg.toNonIndexed());
  const F = [0, 1], x0 = T / 2, x1 = w - T / 2; wainscot(B, [x0, Z0], [x1, Z0], F, wh, c3.wain, s.wain, house.id + index * 9);
  B.mould(SKIRT, [x0, Z0], [x1, Z0], F, trim); if (s.wain !== 'none') B.mould(rail(wh, 1.1), [x0, Z0], [x1, Z0], F, trim); B.mould(rail(7.9, 0.9), [x0, Z0], [x1, Z0], F, trim); B.mould(CROWN, [x0, Z0], [x1, Z0], F, trim);
  if (/panel|bead/.test(s.wain) || house.id === 19) for (let x = x0 + 0.3; x < x1 - 0.2; x += 0.62) B.box(x, 10.18, Z0, x + 0.3, 10.42, Z0 + 0.34, trim, 0.04); // dentils
  B.box(-T / 2, H, Z0 - 0.7, w + T / 2, H + 0.18, Z0 + 0.12, c3.poche, 0.05); // cut top of the back wall
  divider(B, wallG, house, s, 0, c3, wh, house.id * 5 + index); if (index === 4) divider(B, wallG, house, s, w, c3, wh, house.id * 5 + 77);
  // slab section along the open front: finished floor, screed, joists with things lost between them, foundation
  const xa = -T / 2, xb = w + T / 2, fb = house.floor.b, soft = /wood|plank/.test(house.floor.kind); if (soft) for (let x = xa; x < xb; x += 0.98) B.box(x + 0.01, -0.2, LIP - 0.3, Math.min(xb, x + 0.97), -0.004, LIP + 0.06, shade(mix(house.floor.a, fb, q()), -0.1), 0.03); else B.box(xa, -0.2, LIP - 0.3, xb, -0.004, LIP + 0.05, shade(fb, -0.12), 0.04);
  B.box(xa, -0.34, LIP - 0.3, xb, -0.2, LIP, shade(house.floor.a, -0.45), 0.02); B.box(xa, -1.4, LIP - 0.62, xb, -0.3, LIP - 0.55, '#1a1420', 0.01); B.box(xa, -2.6, LIP - 0.6, xb, -1.36, LIP + 0.08, mix('#8b8178', house.wall, 0.18), 0.08); B.box(xa, -1.44, LIP - 0.5, xb, -1.28, LIP + 0.14, '#6d5138', 0.04);
  for (let x = xa + 0.1; x < xb - 0.4; x += 1.55) { B.box(x, -1.3, LIP - 0.5, x + 0.34, -0.32, LIP + 0.02, shade('#b98a58', (q() - 0.5) * 0.25), 0.04); const k = q(), cx = x + 0.95, z = LIP - 0.2; if (cx > xb - 0.5) continue; if (k < 0.45) for (let e = 0; e < 3; e++) B.add(new THREE.IcosahedronGeometry(0.2 + q() * 0.12, 1), '#d9a7a0', M4.makeTranslation(cx - 0.3 + e * 0.3, -1.1 + q() * 0.1, z)); else if (k < 0.6) B.add(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 14).rotateX(Math.PI / 2), house.accent, M4.makeTranslation(cx, -1.12, z)); else if (k < 0.7) B.box(cx - 0.2, -1.28, z - 0.1, cx + 0.25, -0.96, z + 0.15, '#ffc83d', 0.06); }
  B.add(new THREE.CylinderGeometry(0.09, 0.09, w, 8).rotateZ(Math.PI / 2), '#b87a4b', M4.makeTranslation(w / 2, -0.62, LIP - 0.3));
  const walls = new THREE.Mesh(mergeGeometries(wallG.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) o.deleteAttribute(k); return o; })), mat.wall); walls.receiveShadow = walls.castShadow = true; walls.name = 'walls';
  const t = B.mesh(mat.trim, (x, y, z) => (y < 0 ? 0.9 + y * 0.25 : z < -7 ? (0.5 + 0.5 * smooth(-0.3, 2.2, y)) * (0.5 + 0.5 * edge(x)) : 0.7 + 0.3 * smooth(-0.3, 1.6, y))); t.name = 'trim'; root.add(walls, t);
  if (s.hazard) { const g = new THREE.PlaneGeometry(w - T, 0.42); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, u.getX(i) * w / 0.84); g.translate(w / 2, wh + 0.42, Z0 + 0.03); const m = new THREE.Mesh(g, hazard()); m.receiveShadow = true; root.add(m); }
  if (dark || house.id === 10 || house.id === 14) { // cobwebs in the corners, and cold window light on the floor of dark rooms
    const web = []; for (const [x, sx] of [[x0 + 0.02, 1], [x1 - 0.02, -1]]) { const S = 1.7 + q() * 0.9, g = new THREE.PlaneGeometry(S, S); g.scale(sx, 1, 1); g.translate(x + sx * S / 2, 7.75 - S / 2, Z0 + 0.14); web.push(g); const L = 1 + q() * 0.5, e = new THREE.PlaneGeometry(L, L); e.scale(sx, -1, 1); e.translate(x + sx * L / 2, wh + 0.2 + L / 2, Z0 + 0.12); web.push(e); } root.add(new THREE.Mesh(mergeGeometries(web), cobweb())); }
  const wins = dark ? (room.props || []).filter((p) => p[0] === 'window') : []; if (wins.length) { // moonlight on the floor, one pool per real window
    const gs = wins.map(([, x]) => { const g = new THREE.PlaneGeometry(4.6, 6); g.rotateX(-Math.PI / 2); const pp = g.attributes.position; for (let i = 0; i < 4; i++) pp.setX(i, pp.getX(i) + pp.getZ(i) * 0.3); g.translate(Math.min(w - 3, Math.max(2.6, x + 1)), 0.02, -2.6); return g; }); const m = new THREE.Mesh(mergeGeometries(gs), pool()); m.renderOrder = 1; root.add(m); }
  root.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  return { root, dispose() { root.traverse((o) => o.isMesh && o.geometry.dispose()); root.removeFromParent(); } };
}
/** CanvasTexture of the outside world for window panes. act 0..3 (index into ACTS). */
export const windowView = windowViewTexture;
