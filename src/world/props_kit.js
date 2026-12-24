// Prop modelling kit: chunky primitives that bake into ONE vertex-coloured geometry with ONE shared material.
// Every vertex carries colour + (roughness, metalness, glow, pattern), so wood, brass, velvet and a lit screen share a draw call.
import * as THREE from 'three';
import { HOUSES } from '../data/houses.js';

export const TAU = Math.PI * 2, { sin, cos, PI, abs, min, max, floor, sqrt } = Math;
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export function rng(seed = 1) { let s = (seed * 2654435761 ^ 0x9e3779b9) >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- materials
const GLSL = `
float pH(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float pN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(pH(i), pH(i+vec2(1,0)), f.x), mix(pH(i+vec2(0,1)), pH(i+vec2(1,1)), f.x), f.y); }
vec3 propPattern(vec3 c, vec2 q, float id){
  float fw = clamp(1.0 - (fwidth(q.x) + fwidth(q.y)) * 9.0, 0.0, 1.0);
  if (id < 0.5) return c;
  if (id < 1.5) { // wood: long streaks with the odd knot
    float w = pN(vec2(q.x * 0.55, q.y * 1.3)) * 2.2, s = pN(vec2(q.x * 0.5 + w, q.y * 11.0 + w * 2.0)), l = smoothstep(0.62, 0.8, pN(vec2(q.x * 0.35 - w, q.y * 5.0 + w)));
    return c * (1.05 - 0.17 * s * (0.4 + 0.6 * fw) - 0.16 * l);
  }
  if (id < 2.5) { float a = sin(q.x * 62.0) * sin(q.y * 62.0); return c * (1.0 + 0.05 * a * fw - 0.10 * pN(q * 2.3)); } // woven cloth
  if (id < 3.5) { return c * (1.05 - 0.16 * pN(q * 3.1) - 0.12 * step(0.86, pN(q * 13.0)) * fw); } // stone / clay
  if (id < 4.5) { float d = fract((q.x + q.y) * 1.6); return mix(c, vec3(0.018, 0.018, 0.022), smoothstep(0.48, 0.5, d) * (1.0 - smoothstep(0.98, 1.0, d))); } // hazard stripes
  if (id < 5.5) { vec2 g = q * vec2(5.0, 9.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = abs(fract(g) - 0.5); return c * (1.06 - 0.38 * smoothstep(0.30, 0.5, max(f.x, f.y))); } // wicker
  if (id < 6.5) { float d = fract(q.y * 1.8); return mix(c, vec3(0.86, 0.80, 0.70), smoothstep(0.48, 0.5, d) * (1.0 - smoothstep(0.98, 1.0, d))); } // stripes
  if (id < 7.5) { vec2 f = fract(q * 1.7 + vec2(0.5 * mod(floor(q.y * 1.7), 2.0), 0.0)) - 0.5; return mix(c, vec3(0.88, 0.83, 0.74), 1.0 - smoothstep(0.2, 0.225, length(f))); } // polka dots
  float k = pN(q * 5.0) * 0.6 + pN(q * 13.0) * 0.4; return c * (0.82 + 0.34 * k); // fluff / soil
}`;
function patch(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute vec2 aQ; varying vec4 vM; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM; vQ = aQ;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM; varying vec2 vQ;' + GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = propPattern(diffuseColor.rgb, vQ, vM.w * 255.0);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y;')
      .replace('#include <emissivemap_fragment>', 'float pG = vM.z * 5.0; totalEmissiveRadiance += diffuseColor.rgb * pG * 1.5; diffuseColor.rgb *= 1.0 - 0.75 * min(1.0, pG * 2.0);');
  };
  m.customProgramCacheKey = () => 'prop'; return m;
}
/** The one opaque prop material and its see-through sister. Shared by everything in this folder. */
export const propMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true }));
export const propGlass = patch(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false }));

// ---------------------------------------------------------------- paints: { c:Color, ro, me, gl, pat, a(lpha => glass) }
const C = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));
const paint = (ro, me = 0, pat = 0) => (c, o) => ({ c: C(c), ro, me, gl: 0, pat, a: 1, ...o });
export const wood = paint(0.62, 0, 1), cloth = paint(0.92, 0, 2), clay = paint(0.85, 0, 3), hazard = paint(0.5, 0, 4), wicker = paint(0.8, 0, 5), striped = paint(0.9, 0, 6), dotted = paint(0.9, 0, 7), fluff = paint(0.95, 0, 8);
export const mat = paint(0.72), gloss = paint(0.26), steel = paint(0.3, 0.72);
export const lit = (c, i = 1) => ({ c: C(c), ro: 0.5, me: 0, gl: i, pat: 0, a: 1 });
export const glassy = (c, a = 0.3, gl = 0) => ({ c: C(c), ro: 0.06, me: 0, gl, pat: 0, a });
/** tint: k<1 darker, k>1 towards white */
export const sh = (p, k) => { const c = p.c.clone(); c.multiplyScalar(k); if (k > 1) c.lerp(new THREE.Color(1, 1, 1), (k - 1) ** 2); return { ...p, c }; };
export const mix = (p, q, t) => ({ ...p, c: p.c.clone().lerp(C(q.c || q), t) });

// ---------------------------------------------------------------- house palettes
// Hand-tuned companions to the wallpaper / floor / accent of each house: [theme, wood, cloth, cloth2, cabinet paint, metal]
const LOOK = [0,
  ['cottage', '#93502c', '#d9534f', '#6fae9f', '#7fbcab', 'brass'], ['bachelor', '#dba663', '#ee8427', '#37566e', '#f4efe2', 'steel'], ['bakery', '#93562f', '#e2725b', '#4fa39c', '#5fb0a6', 'copper'],
  ['toy', '#f4b545', '#ef476f', '#ffd166', '#ff8fa8', 'steel'], ['cat', '#5a2f4c', '#8e44ad', '#f2b3c6', '#f6d5e2', 'brass'], ['garden', '#a2622f', '#e4572e', '#f2c14e', '#3f7a55', 'steel'],
  ['laundry', '#d1935a', '#f4a259', '#2f80a8', '#f7b267', 'steel'], ['rock', '#b26a38', '#ff3f6c', '#2fc3c9', '#9a7fc0', 'steel'], ['library', '#c98946', '#2f7355', '#a2333f', '#3f7f69', 'brass'],
  ['grime', '#b39a70', '#a8604c', '#a3b18a', '#b7ad86', 'iron'], ['chef', '#8a4526', '#c8463c', '#3a3a42', '#aeb8c0', 'steel'], ['gym', '#cf9350', '#ff9f1c', '#5a90b8', '#93a3b3', 'steel'],
  ['lab', '#c47d3a', '#3ddbd9', '#f2b134', '#9db6c2', 'copper'], ['gallery', '#a55c40', '#c23a66', '#c9a964', '#e0d2b4', 'brass'], ['reptile', '#c98644', '#e9c46a', '#cf5a3e', '#e2d6a8', 'iron'],
  ['glam', '#c9836a', '#ff5d8f', '#8f7bd8', '#ee8fb1', 'copper'], ['ship', '#6b3a20', '#d62828', '#f2e8cf', '#f2e2bb', 'brass'], ['clinic', '#6fb0b8', '#20a4a8', '#f4a58c', '#58b7bd', 'steel'],
  ['mansion', '#b06a2f', '#2f63ad', '#e0b84c', '#f2e6d0', 'brass'], ['hq', '#9aa6ae', '#f2c500', '#e4572e', '#aab7bf', 'steel']];
const METAL = { brass: '#e2ab45', copper: '#d98a5b', steel: '#cdd5dc', iron: '#8d918c' };
const lab = (c) => { const l = Math.cbrt(0.4122 * c.r + 0.5363 * c.g + 0.0515 * c.b), m = Math.cbrt(0.2119 * c.r + 0.6807 * c.g + 0.1074 * c.b), s = Math.cbrt(0.0883 * c.r + 0.2817 * c.g + 0.63 * c.b); return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; };
const far = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** Nudge a colour's lightness (whichever way is shorter) until it separates from the backgrounds: [[colour, distance], ...] */
function push(col, bgs) {
  const c = C(col), hsl = c.getHSL({}); bgs = bgs.map(([b, d]) => [C(b), d]);
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) { const l = hsl.l + s * i * 0.02; if (l < 0.08 || l > 0.95) continue; const t = new THREE.Color().setHSL(hsl.h, hsl.s, l); if (bgs.every(([b, d]) => far(t, b) >= d)) return t; }
  return c.clone();
}
const pals = new Map();
/** Prop palette of a house: P.wood, P.cloth, P.cloth2, P.paint, P.metal, P.trim, P.accent, P.books[], P.theme ... (all paints) */
export function palette(house) {
  const H = typeof house === 'number' ? HOUSES[house - 1] : house || HOUSES[0]; if (pals.has(H.id)) return pals.get(H.id);
  const L = LOOK[H.id] || ['cottage', H.floor.b, H.accent, H.wall2, H.trim, 'steel'], bg = (a, f) => [[H.wall, a], [H.floor.a, f], [H.floor.b, f]], dark = lab(C(H.wall))[0] < 0.55;
  const w = push(L[1], bg(0.13, 0.075)), acc = push(H.accent, bg(0.13, 0)), c1 = push(L[2], bg(0.13, 0.08)), c2 = push(L[3], bg(0.11, 0.05)), pt = push(L[4], bg(0.085, 0.06));
  const mt = steel(METAL[L[5]], L[5] === 'iron' ? { ro: 0.6, me: 0.4 } : undefined);
  const P = {
    H, id: H.id, theme: L[0], isDark: dark, fancy: ['cottage', 'cat', 'library', 'gallery', 'mansion', 'ship', 'bakery'].includes(L[0]),
    wood: wood(w), wood2: wood(w.clone().multiplyScalar(0.55)), woodL: wood(w.clone().lerp(C('#ffe2b0'), 0.42)), cloth: cloth(c1), cloth2: cloth(c2), clothD: cloth(c1.clone().multiplyScalar(0.62)),
    paint: { ...mat(pt), ro: 0.45 }, paintD: { ...mat(pt.clone().multiplyScalar(0.7)), ro: 0.5 }, paintL: { ...mat(pt.clone().lerp(C('#ffffff'), 0.45)), ro: 0.45 }, accent: { ...mat(acc), ro: 0.5 }, accentG: gloss(acc), wall: mat(H.wall), wall2: mat(H.wall2), trim: mat(H.trim),
    metal: mt, steel: steel('#cdd5dc'), iron: steel('#5b626b', { ro: 0.5, me: 0.55 }), brass: steel(METAL.brass), white: gloss('#f6f3ea'), cream: mat('#fbeecf'), paper: mat('#f5ecd8'), dark: mat('#2a2730'), black: gloss('#1d1b22'), rubber: { ...mat('#33323a'), ro: 0.9 },
    leaf: mat('#4f9e48'), leaf2: mat('#7cc254'), leafD: mat('#2f7440'), soil: fluff('#5a3825'), clay: clay('#cf6f45'), red: gloss('#e2403a'), yellow: gloss('#ffc93c'), blue: gloss('#3f8fdc'), green: gloss('#57b85a'), pink: gloss('#ff8fb0'), stone: clay(H.id === 10 ? '#9c987f' : '#cfc6b4'), card: mat('#c99a62'),
  };
  const ac = {}; acc.getHSL(ac);
  P.books = [c1, c2, C('#f3e3c0'), pt, C().setHSL((ac.h + 0.45) % 1, 0.42, 0.36), C().setHSL((ac.h + 0.08) % 1, 0.62, 0.55), C('#34506e'), C('#c9a14a')].map((c) => mat(c));
  P.fun = [P.red, P.yellow, P.blue, P.green, P.pink]; P.pots = [P.clay, { ...P.accentG }, { ...gloss(c2) }, gloss('#f4ead6')];
  pals.set(H.id, P); return P;
}

// ---------------------------------------------------------------- builder
const M4 = new THREE.Matrix4(), E = new THREE.Euler(), v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
class Bucket { constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.q = []; this.i = []; } get size() { return this.p.length / 3; } }
export class Builder {
  constructor(seed = 1) { this.R = rng(seed); this.parts = {}; this.stack = []; this.M = new THREE.Matrix4(); this.N = new THREE.Matrix3(); this.part('main'); }
  /** following geometry goes to a separately movable child mesh, pivoting at (x,y,z) */
  part(name, piv = [0, 0, 0]) { this.cur = this.parts[name] ||= { piv, solid: new Bucket(), glass: new Bucket() }; return this; }
  r(a = 0, b = 1) { return a + this.R() * (b - a); }
  pick(a) { return a[floor(this.R() * a.length)]; }
  /** run fn inside a local frame */
  at(x, y, z, rot, fn, s = 1) {
    this.stack.push(this.M.clone()); const [a, b, c] = typeof rot === 'number' ? [0, rot, 0] : rot || [0, 0, 0];
    this.M.multiply(M4.makeRotationFromEuler(E.set(a, b, c)).scale(new THREE.Vector3(...(s.length ? s : [s, s, s]))).setPosition(x, y, z)); this.N.getNormalMatrix(this.M); fn(this); this.M.copy(this.stack.pop()); this.N.getNormalMatrix(this.M); return this;
  }
  begin(p) { this.b = p.a < 1 ? this.cur.glass : this.cur.solid; this.k = p; this.ox = this.R() * 7; this.oy = this.R() * 7; this.base = this.b.size; this.tone = p.pat === 1 ? 0.94 + this.R() * 0.12 : 1; }
  vert(x, y, z, nx, ny, nz, u, v, p = this.k) {
    const e = this.M.elements, n = this.N.elements, b = this.b, t = this.tone;
    b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12] - this.cur.piv[0], e[1] * x + e[5] * y + e[9] * z + e[13] - this.cur.piv[1], e[2] * x + e[6] * y + e[10] * z + e[14] - this.cur.piv[2]);
    const a = n[0] * nx + n[3] * ny + n[6] * nz, c = n[1] * nx + n[4] * ny + n[7] * nz, d = n[2] * nx + n[5] * ny + n[8] * nz, l = 1 / (sqrt(a * a + c * c + d * d) || 1);
    b.n.push(a * l, c * l, d * l); b.c.push(p.c.r * t, p.c.g * t, p.c.b * t, p.a); b.m.push(p.ro, p.me, p.gl / 5, p.pat / 255); b.q.push(u + this.ox, v + this.oy); return b.size - 1;
  }
  tri(a, b, c) { // winding follows the vertex normals
    const { p, n, i } = this.b, ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az, vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * x + y * y + z * z < 1e-14) return;
    const d = x * (n[a * 3] + n[b * 3] + n[c * 3]) + y * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) + z * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2]);
    d >= 0 ? i.push(a, b, c) : i.push(a, c, b);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** bevelled box; y = bottom. o: r bevel, t taper (top scale, number|[x,z]), rot [x,y,z] about its centre, top: paint of the top face */
  box(x, y, z, w, h, d, p, o = {}) {
    if (o.rot) { const { rot, ...q } = o; return this.at(x, y + h / 2, z, rot, () => this.box(0, -h / 2, 0, w, h, d, p, q)); }
    this.begin(p); const H = [w / 2, h / 2, d / 2], r = o.r ?? min(0.07, 0.24 * min(w, h, d)), [tx, tz] = o.t?.length ? o.t : [o.t ?? 1, o.t ?? 1], L = w >= h && w >= d ? 0 : h >= d ? 1 : 2, id = [];
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      for (let a = 0; a < 3; a++) {
        const q = s.map((e, k) => e * (H[k] - (k === a ? 0 : r))), n = [0, 0, 0]; n[a] = s[a]; const kx = s[1] > 0 ? tx : 1, kz = s[1] > 0 ? tz : 1, o1 = a === L ? (L + 1) % 3 : L, o2 = 3 - a - o1;
        id.push(this.vert(x + q[0] * kx, y + H[1] + q[1], z + q[2] * kz, ...n, q[o1], q[o2] + a * 3.7, o.top && a === 1 && s[1] > 0 ? o.top : p));
      }
    }
    const V = (i, a) => id[i * 3 + a], bit = [1, 2, 4];
    for (let a = 0; a < 3; a++) {
      const b = bit[(a + 1) % 3], c = bit[(a + 2) % 3];
      for (const s of [0, bit[a]]) if (!(o.nb && a === 1 && !s) && !(o.nk && a === 2 && !s)) this.quad(V(s, a), V(s | b, a), V(s | b | c, a), V(s | c, a));
      if (r > 0) for (const s of [0, bit[a]]) for (const t of [0, b]) this.quad(V(s | t, a), V(s | t | c, a), V(s | t | c, (a + 1) % 3), V(s | t, (a + 1) % 3));
    }
    if (r > 0) for (let i = 0; i < 8; i++) this.tri(V(i, 0), V(i, 1), V(i, 2)); return this;
  }
  /** puffy upholstered block (192 tris). o: r corner radius, b bulge, rot */
  puff(x, y, z, w, h, d, p, o = {}) {
    if (o.rot) { const { rot, ...q } = o; return this.at(x, y + h / 2, z, rot, () => this.puff(0, -h / 2, 0, w, h, d, p, q)); }
    const bl = min(o.b ?? 0.05, h * 0.2, w * 0.2, d * 0.2), H = [w / 2 - bl, h / 2 - bl, d / 2 - bl], r = min(o.r ?? 0.16, ...H.map((e) => e * 0.98)); this.begin(p);
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (o.nb && a === 1 && s < 0) continue; const b = (a + 1) % 3, c = (a + 2) % 3, g = [];
      const line = (k) => [-H[k], r - H[k], 0, H[k] - r, H[k]], U = line(b), W = line(c);
      for (const u of U) for (const v of W) {
        const q = [0, 0, 0]; q[a] = s * H[a]; q[b] = u; q[c] = v; const i = q.map((e, k) => clamp(e, r - H[k], H[k] - r)), n = q.map((e, k) => e - i[k]), l = 1 / Math.hypot(...n);
        const fu = 1 - (u / H[b]) ** 2, fv = 1 - (v / H[c]) ** 2, k = [0, 1, 2].map((j) => i[j] + n[j] * l * r); for (let j = 0; j < 3; j++) n[j] *= l;
        k[a] += s * bl * fu * fu * fv * fv; n[b] += bl * 4 * fu * fv * fv * u / H[b] ** 2; n[c] += bl * 4 * fv * fu * fu * v / H[c] ** 2;
        g.push(this.vert(x + k[0], y + h / 2 + k[1], z + k[2], ...n, u, v));
      }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) this.quad(g[i * 5 + j], g[i * 5 + j + 1], g[i * 5 + j + 6], g[i * 5 + j + 5]);
    } return this;
  }
  /** surface of revolution about Y. pts: [[radius, y, paint?], ...] bottom to top (paint applies to the band above). o: seg, rot, axis, sx/sz squash, a0,a1 arc */
  lathe(x, y, z, pts, p, o = {}) {
    if (o.rot || o.axis) { const { rot, axis, ...q } = o; return this.at(x, y, z, rot || (axis === 'x' ? [0, 0, -PI / 2] : axis === 'z' ? [PI / 2, 0, 0] : 0), () => this.lathe(0, 0, 0, pts, p, q)); }
    const S = o.seg ?? 12, a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, N = [], sx = o.sx ?? 1, sz = o.sz ?? 1; this.begin(p); let k = p, len = 0;
    for (let i = 0; i < pts.length - 1; i++) { const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
    const at = (i, j) => { const a = N[i], b = N[j]; if (!b || a[0] * b[0] + a[1] * b[1] < (o.crease ?? 0.6)) return a; return [a[0] + b[0], a[1] + b[1]]; };
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i][2]) k = pts[i][2]; const A = pts[i], B = pts[i + 1], na = at(i, i - 1), nb = at(i, i + 1), f = this.b.size, R = max(A[0], B[0], 0.05), dl = Math.hypot(B[0] - A[0], B[1] - A[1]);
      for (let s = 0; s <= S; s++) { const t = a0 + (a1 - a0) * s / S, c = cos(t), d = sin(t), pl = N[i][1] > 0.8; this.vert(x + A[0] * c * sx, y + A[1], z + A[0] * d * sz, na[0] * c / sx, na[1], na[0] * d / sz, pl ? A[0] * d : len, pl ? A[0] * c : t * R, k); this.vert(x + B[0] * c * sx, y + B[1], z + B[0] * d * sz, nb[0] * c / sx, nb[1], nb[0] * d / sz, pl ? B[0] * d : len + dl, pl ? B[0] * c : t * R, k); }
      for (let s = 0; s < S; s++) { const q = f + s * 2; this.quad(q, q + 1, q + 3, q + 2); } len += dl;
    } return this;
  }
  /** like lathe, but around a rounded rectangle w x d (corner radius r). pts: [[inset, y, paint?], ...]; a final inset >= half the depth closes it */
  loft(x, y, z, w, d, r, pts, p, o = {}) {
    if (o.rot) { const { rot, ...q } = o; return this.at(x, y, z, rot, () => this.loft(0, 0, 0, w, d, r, pts, p, q)); }
    this.begin(p); const n = o.n ?? 3, N = [], half = min(w, d) / 2; let k = p, len = 0;
    for (let i = 0; i < pts.length - 1; i++) { const dr = pts[i][0] - pts[i + 1][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
    const at = (i, j) => { const a = N[i], b = N[j]; return !b || a[0] * b[0] + a[1] * b[1] < (o.crease ?? 0.6) ? a : [a[0] + b[0], a[1] + b[1]]; };
    const loop = (ins) => { const e = min(ins, half - 1e-3), R = max(r - e, 0.001), out = [], W = w / 2 - e - R, D = d / 2 - e - R; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([a, b], i) => { for (let j = 0; j <= n; j++) { const t = (i + j / n) * PI / 2; out.push([a * W + cos(t) * R, b * D + sin(t) * R, cos(t), sin(t)]); } }); out.push(out[0]); return out; };
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i][2]) k = pts[i][2]; const A = loop(pts[i][0]), B = loop(pts[i + 1][0]), na = at(i, i - 1), nb = at(i, i + 1), f = this.b.size, dl = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); let per = 0;
      A.forEach((a, j) => { const c = B[j]; if (j) per += Math.hypot(a[0] - A[j - 1][0], a[1] - A[j - 1][1]); this.vert(x + a[0], y + pts[i][1], z + a[1], na[0] * a[2], na[1], na[0] * a[3], per, len, k); this.vert(x + c[0], y + pts[i + 1][1], z + c[1], nb[0] * c[2], nb[1], nb[0] * c[3], per, len + dl, k); });
      for (let j = 0; j < A.length - 1; j++) { const q = f + j * 2; this.quad(q, q + 1, q + 3, q + 2); } len += dl;
    }
    const L = pts[pts.length - 1]; if (L[0] < half && !o.open) { const l = loop(L[0]), c = this.vert(x, y + L[1], z, 0, 1, 0, 0, 0, k), g = l.map((a) => this.vert(x + a[0], y + L[1], z + a[1], 0, 1, 0, a[0], a[1], k)); for (let j = 0; j < g.length - 1; j++) this.tri(c, g[j], g[j + 1]); } return this;
  }
  /** pleated hanging cloth facing +Z between x0..x1. o: waves, amp, tie:{y, x (gather towards), k} */
  drape(x0, x1, y0, y1, z, p, o = {}) {
    const cols = o.cols ?? 24, rows = o.rows ?? (o.tie ? 7 : 1), wv = o.waves ?? 4, amp = o.amp ?? 0.1, P0 = (i, j) => { const u = i / cols, y = lerp(y0, y1, j / rows); let x = lerp(x0, x1, u); if (o.tie) { const g = Math.exp(-(((y - o.tie.y) / 1.3) ** 2)) * o.tie.k; x = lerp(x, o.tie.x, g); } return [x, y, z + sin(u * wv * TAU) * amp]; };
    for (const s of o.two ? [1, -1] : [1]) { this.begin(p); const f = this.b.size; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const a = P0(max(0, i - 1), j), c = P0(min(cols, i + 1), j), q = P0(i, j), dx = c[0] - a[0] || 1e-3, dz = c[2] - a[2], l = Math.hypot(dx, dz) * Math.sign(dx); this.vert(...q, -dz / l * s, 0.05, dx / l * s, q[1], i / cols * (x1 - x0)); }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = f + j * (cols + 1) + i; this.quad(q, q + 1, q + cols + 2, q + cols + 1); } } return this;
  }
  /** capped cylinder with bevelled rims; y = bottom (centre when axis is x/z). o: r2 top radius, bev, seg, axis */
  cyl(x, y, z, r, h, p, o = {}) {
    const r2 = o.r2 ?? r, b = o.bev ?? min(0.05, h * 0.25, r * 0.4, r2 * 0.4), o0 = o.axis ? -h / 2 : 0;
    const pts = [[0, o0], [max(0, r - b), o0], [r, o0 + b], [r2, o0 + h - b], [max(0, r2 - b), o0 + h], [0, o0 + h]]; if (o.top) pts[4][2] = o.top; if (o.nb) pts.splice(0, 1);
    return this.lathe(x, y, z, pts, p, { crease: 0.3, ...o });
  }
  ball(x, y, z, r, p, o = {}) {
    const [a, b, c] = r.length ? r : [r, r, r], H = o.h ?? 7, pts = [], lo = o.lo ?? -1, hi = o.hi ?? 1; for (let i = 0; i <= H; i++) { const t = lerp(lo, hi, i / H) * PI / 2; pts.push([cos(t), sin(t)]); }
    return this.at(x, y, z, o.rot, () => this.lathe(0, 0, 0, pts, p, { seg: o.seg ?? 10, crease: -1 }), [a, b, c]);
  }
  /** round tube through points (Catmull-Rom). r number or [r0,...] along it. o: seg, n samples per span, closed, flat (squash) */
  tube(pts, r, p, o = {}) {
    this.begin(p); const S = o.seg ?? 6, closed = !!o.closed, curve = new THREE.CatmullRomCurve3(pts.map(v3), closed, 'catmullrom', o.tension ?? 0.5), L = (o.n ?? 4) * (closed ? pts.length : pts.length - 1), n = pts.length === 2 ? 1 : L;
    const T = [], Pn = [], Rr = Array.isArray(r) ? (t) => { const f = t * (r.length - 1), i = min(floor(f), r.length - 2); return lerp(r[i], r[i + 1], f - i); } : () => r;
    for (let i = 0; i <= n; i++) { Pn.push(curve.getPoint(i / n)); T.push(curve.getTangent(i / n)); }
    let U = new THREE.Vector3(0, 1, 0); if (abs(T[0].y) > 0.9) U.set(0, 0, 1); let len = 0; U.addScaledVector(T[0], -U.dot(T[0])).normalize(); const f = this.b.size, W = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      U.addScaledVector(T[i], -U.dot(T[i])).normalize(); W.crossVectors(T[i], U); const R = Rr(i / n); if (i) len += Pn[i].distanceTo(Pn[i - 1]);
      for (let s = 0; s <= S; s++) { const a = s / S * TAU, c = cos(a), d = sin(a) * (o.flat ?? 1), x = U.x * c + W.x * d, y = U.y * c + W.y * d, z = U.z * c + W.z * d; this.vert(Pn[i].x + x * R, Pn[i].y + y * R, Pn[i].z + z * R, x, y, z, len, a * R); }
      if (i) for (let s = 0; s < S; s++) { const q = f + (i - 1) * (S + 1) + s; this.quad(q, q + 1, q + S + 2, q + S + 1); }
    }
    if (!closed && !o.open) for (const i of [0, n]) { // rounded caps
      const R = Rr(i / n), d = i ? 1 : -1, c = Pn[i], t = T[i], k = this.vert(c.x + t.x * d * R * 0.6, c.y + t.y * d * R * 0.6, c.z + t.z * d * R * 0.6, t.x * d, t.y * d, t.z * d, 0, 0), g = f + i * (S + 1); for (let s = 0; s < S; s++) this.tri(k, g + s, g + s + 1);
    } return this;
  }
  /** flat panel facing +Z with a vertical blend from paint a (bottom) to c (top) */
  grad(x, y, z, w, h, a, c) { this.begin(a); const q = [[-1, 0, a], [1, 0, a], [1, h, c], [-1, h, c]].map(([s, v, p]) => this.vert(x + s * w / 2, y + v, z, 0, 0, 1, s, v, p)); this.quad(...q); return this; }
  /** straight rod between two points */
  rod(a, b, r, p, o) { return this.tube([a, b], r, p, o); }
  torus(x, y, z, R, r, p, o = {}) { const n = o.n ?? 14, a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, full = a1 - a0 > 6.28, pts = [];
    for (let i = 0; i < (full ? n : n + 1); i++) { const a = a0 + (a1 - a0) * i / n, c = cos(a) * R, d = sin(a) * R; pts.push(o.axis === 'x' ? [x, y + d, z + c] : o.axis === 'z' ? [x + c, y + d, z] : [x + c, y, z + d]); }
    return this.tube(pts, r, p, { seg: 5, ...o, closed: full, n: 1 }); }
  /** extruded 2D outline [[x,y],...] centred on z, bevelled. o: rot, bev, sharp */
  slab(pts, x, y, z, d, p, o = {}) {
    if (o.rot || o.s) { const { rot, s, ...q } = o; return this.at(x, y, z, rot, () => this.slab(pts, 0, 0, 0, d, p, q), s); }
    this.begin(p); const n = pts.length, b = o.bev ?? min(0.05, d * 0.35), F = o.face || p; let ar = 0; pts.forEach((a, i) => { const c = pts[(i + 1) % n]; ar += a[0] * c[1] - c[0] * a[1]; }); if (ar < 0) pts = pts.slice().reverse();
    const en = pts.map((a, i) => { const c = pts[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]; });
    const vn = pts.map((a, i) => { const e = en[(i + n - 1) % n], f = en[i], m = [e[0] + f[0], e[1] + f[1]], k = max(0.4, (m[0] * m[0] + m[1] * m[1]) / 2); return [m[0] / k, m[1] / k]; });
    const inner = pts.map((a, i) => [a[0] - vn[i][0] * b, a[1] - vn[i][1] * b]), tr = THREE.ShapeUtils.triangulateShape(inner.map((a) => new THREE.Vector2(a[0], a[1])), []);
    for (const s of o.nk ? [1] : [1, -1]) { const f = this.b.size; for (const a of inner) this.vert(x + a[0], y + a[1], z + s * d / 2, 0, 0, s, a[0], a[1], F); for (const t of tr) this.tri(f + t[0], f + t[1], f + t[2]); }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, e = en[i], sm = (q) => { const w = en[q === i ? (i + n - 1) % n : j]; return !o.sharp && w[0] * e[0] + w[1] * e[1] > 0.6 ? [e[0] + w[0], e[1] + w[1]] : e; }, na = sm(i), nb = sm(j), row = (q, nn) => {
        const a = pts[q], c = inner[q]; return [this.vert(x + c[0], y + c[1], z + d / 2, 0, 0, 1, c[0], c[1]), this.vert(x + a[0], y + a[1], z + d / 2 - b, nn[0], nn[1], 0, a[0], a[1]), this.vert(x + a[0], y + a[1], z - d / 2 + b, nn[0], nn[1], 0, a[0], a[1] + d), this.vert(x + c[0], y + c[1], z - d / 2, 0, 0, -1, c[0], c[1])]; };
      const A = row(i, na), B = row(j, nb); for (let k = 0; k < (o.nk ? 2 : 3); k++) this.quad(A[k], B[k], B[k + 1], A[k + 1]);
    } return this;
  }
  /** inflated outline (balloon heart, cushion star): domed on both sides, d = total depth */
  balloon(pts, x, y, z, d, p, o = {}) {
    if (o.rot) { const { rot, ...q } = o; return this.at(x, y, z, rot, () => this.balloon(pts, 0, 0, 0, d, p, q)); }
    this.begin(p); const n = pts.length, K = o.k ?? 5, cx = pts.reduce((a, q) => a + q[0], 0) / n, cy = pts.reduce((a, q) => a + q[1], 0) / n, nn = pts.map((a, i) => { const c = pts[(i + 1) % n], e = pts[(i + n - 1) % n], l = Math.hypot(c[0] - e[0], c[1] - e[1]) || 1; const u = [(c[1] - e[1]) / l, -(c[0] - e[0]) / l]; return u[0] * (a[0] - cx) + u[1] * (a[1] - cy) < 0 ? [-u[0], -u[1]] : u; });
    for (const s of [1, -1]) { let prev; for (let k = 0; k <= K; k++) { const t = k / K * PI / 2, c = cos(t), q = sin(t), row = k === K ? null : pts.map((a, i) => this.vert(x + cx + (a[0] - cx) * c, y + cy + (a[1] - cy) * c, z + s * q * d / 2, nn[i][0] * c, nn[i][1] * c, s * (q + 0.02), a[0] * c, a[1] * c)); if (row && prev) for (let i = 0; i < n; i++) this.quad(prev[i], prev[(i + 1) % n], row[(i + 1) % n], row[i]); if (!row) { const m = this.vert(x + cx, y + cy, z + s * d / 2, 0, 0, s, 0, 0); for (let i = 0; i < n; i++) this.tri(m, prev[i], prev[(i + 1) % n]); } prev = row; } } return this;
  }
  /** creased, curved leaf from a via b to c */
  leaf(a, b, c, w, p, o = {}) {
    const n = o.n ?? 4, A = v3(a), B = v3(b), D = v3(c), q = [], up = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), S = new THREE.Vector3(), Nn = new THREE.Vector3();
    for (let i = 0; i <= n; i++) { const t = i / n, m = (1 - t) * (1 - t), k = 2 * t * (1 - t), l = t * t, P0 = new THREE.Vector3().addScaledVector(A, m).addScaledVector(B, k).addScaledVector(D, l);
      T.copy(B).sub(A).multiplyScalar(1 - t).add(S.copy(D).sub(B).multiplyScalar(t)).normalize(); S.crossVectors(T, up); if (S.lengthSq() < 1e-3) S.set(1, 0, 0); S.normalize(); Nn.crossVectors(S, T).normalize(); q.push([P0, S.clone(), Nn.clone(), w / 2 * (o.shape ? o.shape(t) : sin(PI * Math.pow(min(1, t * 0.96 + 0.04), 0.7)))]); }
    for (const s of [1, -1]) { this.begin(s > 0 ? p : sh(p, 0.7)); const f = this.b.size, k2 = sh(this.k, 1.12);
      for (const [P0, sd, nn, ww] of q) for (const e of [-1, 0, 1]) { const u = e * 0.35; this.vert(P0.x + sd.x * ww * e + nn.x * ww * 0.3 * abs(e), P0.y + sd.y * ww * e + nn.y * ww * 0.3 * abs(e), P0.z + sd.z * ww * e + nn.z * ww * 0.3 * abs(e), s * (nn.x - sd.x * u), s * (nn.y - sd.y * u), s * (nn.z - sd.z * u), 0, 0, e ? this.k : k2); }
      for (let i = 0; i < n; i++) for (const e of [0, 1]) this.quad(f + i * 3 + e, f + i * 3 + e + 1, f + i * 3 + e + 4, f + i * 3 + e + 3); } return this;
  }
  /** stroke letters / icons facing +Z, centred at x, y = bottom. o: t thickness, d depth, round -> tubes */
  text(str, x, y, z, s, p, o = {}) {
    const adv = 0.86 * s, x0 = x - (str.length * adv - 0.2 * s) / 2; [...str].forEach((ch, i) => { for (const l of FONT[ch] || []) {
      if (o.round) this.tube(l.map(([a, b]) => [x0 + i * adv + a * 0.6 * s, y + b * s, z]), o.t ?? 0.05 * s, p, { n: 2, seg: 5, tension: 0.2 });
      else for (let k = 0; k < l.length - 1; k++) { const [a, b] = l[k], [c, d] = l[k + 1], dx = (c - a) * 0.6 * s, dy = (d - b) * s, t = o.t ?? 0.15 * s, L = Math.hypot(dx, dy) + t; this.at(x0 + i * adv + (a + c) * 0.3 * s, y + (b + d) / 2 * s, z, [0, 0, Math.atan2(dy, dx)], () => this.box(0, -t / 2, 0, L, t, o.d ?? 0.04, p, { r: 0, nk: 1 })); } } }); return this;
  }
  /** finish -> { name: {piv, solid?, glass?} } with contact shading baked in */
  build({ ao = 0, wonk = 0, H = 3 } = {}) {
    const out = {}; for (const [name, q] of Object.entries(this.parts)) { const e = out[name] = { piv: q.piv };
      for (const kind of ['solid', 'glass']) { const b = q[kind]; if (!b.i.length) continue; const n = b.size, col = new Uint16Array(n * 4), m = new Uint8Array(n * 4), g = new THREE.BufferGeometry();
        for (let i = 0; i < n; i++) {
          const y = b.p[i * 3 + 1] + q.piv[1], gl = b.m[i * 4 + 2] > 0; let k = 1; if (!gl && kind === 'solid') { const t = clamp(y / min(1.6, H * 0.7)); k = (1 - ao * (1 - t) * (1 - t)) * (1 - 0.3 * max(0, -b.n[i * 3 + 1])); }
          if (wonk) { b.p[i * 3] += wonk * sin(y * 0.55 + wonk * 40) * 0.6 - wonk * sin(wonk * 40) * 0.6; }
          for (let j = 0; j < 3; j++) col[i * 4 + j] = clamp(b.c[i * 4 + j] * k) * 65535; col[i * 4 + 3] = b.c[i * 4 + 3] * 65535; for (let j = 0; j < 4; j++) m[i * 4 + j] = Math.round(clamp(b.m[i * 4 + j]) * 255);
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(m, 4, true)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(b.q, 2));
        g.setIndex(b.i); g.computeBoundingBox(); g.computeBoundingSphere(); e[kind] = g; } }
    return out;
  }
}
const o0 = [[0, 0.2], [0.2, 0], [0.8, 0], [1, 0.2], [1, 0.8], [0.8, 1], [0.2, 1], [0, 0.8], [0, 0.2]];
const FONT = { A: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.38], [0.8, 0.38]]], B: [[[0, 0], [0, 1], [0.75, 1], [0.95, 0.76], [0.7, 0.52], [0, 0.52]], [[0.7, 0.52], [1, 0.27], [0.75, 0], [0, 0]]], C: [[[1, 0.85], [0.7, 1], [0.25, 1], [0, 0.75], [0, 0.25], [0.25, 0], [0.7, 0], [1, 0.15]]], D: [[[0, 0], [0, 1], [0.6, 1], [1, 0.7], [1, 0.3], [0.6, 0], [0, 0]]], E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.8, 0.5]]], F: [[[0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.8, 0.5]]], G: [[[1, 0.85], [0.7, 1], [0.25, 1], [0, 0.75], [0, 0.25], [0.25, 0], [0.8, 0], [1, 0.4], [0.55, 0.4]]], H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]], I: [[[0.5, 0], [0.5, 1]]], J: [[[1, 1], [1, 0.25], [0.75, 0], [0.25, 0], [0, 0.25]]], K: [[[0, 0], [0, 1]], [[1, 1], [0, 0.45], [1, 0]]], L: [[[0, 1], [0, 0], [1, 0]]], M: [[[0, 0], [0, 1], [0.5, 0.4], [1, 1], [1, 0]]], N: [[[0, 0], [0, 1], [1, 0], [1, 1]]], O: [o0], P: [[[0, 0], [0, 1], [0.8, 1], [1, 0.75], [0.8, 0.48], [0, 0.48]]], R: [[[0, 0], [0, 1], [0.8, 1], [1, 0.75], [0.8, 0.5], [0, 0.5]], [[0.5, 0.5], [1, 0]]], S: [[[1, 0.85], [0.75, 1], [0.2, 1], [0, 0.78], [0.2, 0.55], [0.8, 0.45], [1, 0.22], [0.8, 0], [0.2, 0], [0, 0.15]]], T: [[[0, 1], [1, 1]], [[0.5, 0], [0.5, 1]]], U: [[[0, 1], [0, 0.2], [0.25, 0], [0.75, 0], [1, 0.2], [1, 1]]], V: [[[0, 1], [0.5, 0], [1, 1]]], W: [[[0, 1], [0.25, 0], [0.5, 0.6], [0.75, 0], [1, 1]]], X: [[[0, 0], [1, 1]], [[0, 1], [1, 0]]], Y: [[[0, 1], [0.5, 0.5], [1, 1]], [[0.5, 0.5], [0.5, 0]]], Z: [[[0, 1], [1, 1], [0, 0], [1, 0]]], '!': [[[0.5, 0.32], [0.5, 1]], [[0.5, 0], [0.5, 0.05]]], '1': [[[0.2, 0.8], [0.5, 1], [0.5, 0]]], '2': [[[0, 0.8], [0.3, 1], [0.8, 1], [1, 0.75], [0, 0], [1, 0]]], '3': [[[0, 0.9], [0.3, 1], [0.8, 1], [1, 0.76], [0.5, 0.52], [1, 0.26], [0.8, 0], [0.2, 0], [0, 0.12]]] };

/** built parts -> { root, kids:{name:Group} }. Geometry stays shared; only the nodes are new. */
export function assemble(parts, name, cast) {
  const root = new THREE.Group(), kids = {}; root.name = name;
  for (const [n, p] of Object.entries(parts)) {
    let g = root; if (n !== 'main') { g = kids[n] = new THREE.Group(); g.position.set(...p.piv); root.add(g); }
    if (p.solid) { const m = new THREE.Mesh(p.solid, propMat); m.castShadow = cast; m.receiveShadow = true; g.add(m); }
    if (p.glass) { const m = new THREE.Mesh(p.glass, propGlass); m.renderOrder = 2; g.add(m); }
  }
  return { root, kids };
}

// ---------------------------------------------------------------- outlines
export const ring = (n, r = 1, a0 = 0, f) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU, k = f ? f(a, i) * r : r; return [cos(a) * k, sin(a) * k]; });
export const star = (n, r, r2) => ring(n * 2, 1, PI / 2, (a, i) => (i % 2 ? r2 : r));
export const heart = (s, n = 18) => Array.from({ length: n }, (_, i) => { const t = i / n * TAU; return [16 * sin(t) ** 3 / 17 * s, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t) + 2) / 17 * s]; });
export const rrect = (w, h, r, n = 3) => { const o = []; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([a, b], i) => { for (let k = 0; k <= n; k++) { const t = (i + k / n) * PI / 2; o.push([a * (w / 2 - r) + cos(t) * r, b * (h / 2 - r) + sin(t) * r]); } }); return o; };
export const smooth = (pts, n = 3) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true); return c.getPoints(pts.length * n).slice(0, -1).map((p) => [p.x, p.y]); };

// ---------------------------------------------------------------- shared furniture bits. z = front face of the carcass
export const F = {
  knob(b, x, y, z, p, r = 0.09) { b.lathe(x, y, z, [[r * 0.5, -0.02], [r * 0.5, r * 0.6], [r, r * 0.9], [r * 0.8, r * 1.7], [0, r * 1.9]], p, { seg: 8, axis: 'z' }); },
  pull(b, x, y, z, w, p, vert) { const f = (a, d) => (vert ? [x, y + a, z + d] : [x + a, y, z + d]); b.tube([f(-w / 2, -0.02), f(-w / 2 + 0.03, 0.12), f(w / 2 - 0.03, 0.12), f(w / 2, -0.02)], 0.045, p, { n: 2, seg: 5, tension: 0.2 }); },
  /** raised door with inset panel. y = bottom; hand -1|1|0 = side of the knob */
  door(b, x, y, z, w, h, p, m, o = {}) {
    b.box(x, y, z + 0.05, w, h, 0.14, p, { r: 0.045, nk: 1, rot: [0, 0, b.r(-0.006, 0.006)] }); const e = min(0.28, w * 0.2), q = o.panel || sh(p, 0.82);
    b.box(x, y + e, z + 0.1, w - e * 2, h - e * 2, 0.08, q, { r: 0.03, nk: 1 }); if (!o.flat) b.box(x, y + e + 0.1, z + 0.14, w - e * 2 - 0.2, h - e * 2 - 0.2, 0.07, o.inner || p, { r: 0.03, nk: 1 });
    const s = o.hand ?? 1; if (s) (o.knob ? F.knob(b, x + s * (w / 2 - 0.14), y + h * (o.ky ?? 0.5), z + 0.12, m) : F.pull(b, x + s * (w / 2 - 0.14), y + h * (o.ky ?? 0.5), z + 0.12, min(0.5, h * 0.35), m, 1));
  },
  drawer(b, x, y, z, w, h, p, m, o = {}) {
    b.box(x, y, z + 0.05, w, h, 0.14, p, { r: 0.045, nk: 1, rot: [0, 0, b.r(-0.008, 0.008)] }); if (h > 0.45) b.box(x, y + 0.1, z + 0.09, w - 0.2, h - 0.2, 0.09, sh(p, 1.1), { r: 0.03, nk: 1 });
    if (o.cup) b.ball(x, y + h / 2, z + 0.12, [0.2, 0.1, 0.1], m, { h: 4, seg: 8 }); else if (w > 1.6) for (const s of [-1, 1]) F.knob(b, x + s * w * 0.28, y + h / 2, z + 0.12, m); else F.pull(b, x, y + h / 2, z + 0.14, min(0.55, w * 0.4), m);
  },
  /** turned or tapered leg filling a t x t column */
  leg(b, x, z, h, t, p, P, y = 0) {
    if (P.fancy) b.lathe(x, y, z, [[t * 0.2, 0], [t * 0.4, h * 0.05], [t * 0.32, h * 0.13], [t * 0.22, h * 0.17], [t * 0.36, h * 0.42], [t * 0.44, h * 0.62], [t * 0.26, h * 0.74], [t * 0.46, h * 0.77], [t * 0.46, h * 0.81], [t * 0.3, h * 0.83], [t * 0.46, h * 0.86], [t * 0.46, h]], p, { seg: 9 });
    else { b.box(x, y, z, t * 0.62, h, t * 0.62, p, { t: 1.5, r: 0.05 }); b.box(x, y, z, t * 0.66, h * 0.1, t * 0.66, sh(p, 0.6), { r: 0.03 }); }
  },
  legs(b, w, h, d, t, p, P, y = 0) { for (const i of [-1, 1]) for (const j of [-1, 1]) F.leg(b, i * (w / 2 - t / 2), j * (d / 2 - t / 2), h, t, p, P, y); },
  /** framed panels on a flat carcass face; call inside a local frame whose +Z points out of it */
  panels(b, w, y0, h, rows, p, o = {}) {
    const t = o.t ?? 0.16, d = o.d ?? 0.04, rh = (h - t) / rows, n = o.cols ?? 1, cw = (w - t) / n, f = o.frame || p, q = { r: 0, nk: 1 };
    for (let i = 0; i <= n; i++) b.box(-w / 2 + t / 2 + i * cw, y0, d / 2, t, h, d, f, q); for (let j = 0; j <= rows; j++) b.box(0, y0 + j * rh, d / 2, w - 0.01, t, d * 0.98, f, q);
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const x = -w / 2 + t / 2 + (i + 0.5) * cw, y = y0 + j * rh + t; b.box(x, y, 0.002, cw - t, rh - t, 0.008, sh(p, 0.72), q); b.box(x, y + 0.1, d * 0.4, cw - t - 0.2, rh - t - 0.2, d * 0.8, sh(p, 1.08), { r: 0.012, nk: 1 }); }
  },
  /** stubby bun feet */
  feet(b, w, d, h, p, r = 0.16) { for (const i of [-1, 1]) for (const j of [-1, 1]) b.lathe(i * w / 2, 0, j * d / 2, [[r * 0.6, 0], [r, h * 0.45], [r * 0.7, h]], p, { seg: 8 }); },
  /** book standing on a shelf, spine to +Z. 36 tris */
  spine(b, x, y, z, w, h, d, p, band) {
    b.begin(p); const e = min(0.05, w * 0.28), ys = [0, 0.12, 0.2, 0.74, 0.82, 1]; let prev;
    ys.forEach((t, i) => { const q = i === 1 || i === 3 ? band : p, k = i ? (i === 2 || i === 4 ? band : p) : p; const row = (pp) => [[-w / 2, z - e, -1, 0], [-w / 2 + e, z, 0, 1], [w / 2 - e, z, 0, 1], [w / 2, z - e, 1, 0]].map(([a, c, nx, nz]) => b.vert(x + a, y + h * t, c, nx, 0, nz, a, t, pp)); const lo = i && row(k); if (i) for (let j = 0; j < 3; j++) b.quad(prev[j], prev[j + 1], lo[j + 1], lo[j]); prev = row(q); });
    for (const s of [-1, 1]) b.quad(...[[0, z - e], [0, z - d], [h, z - d], [h, z - e]].map(([a, c]) => b.vert(x + s * w / 2, y + a, c, s, 0, 0, 0, 0)));
    b.quad(...[[-1, z - e], [1, z - e], [1, z - d], [-1, z - d]].map(([s, c]) => b.vert(x + s * w / 2, y + h, c, 0, 1, 0, 0, 0, p)));
  },
  /** a row of varied books between x0..x1 */
  row(b, x0, x1, y, z, hmax, P, dmax = 0.68) {
    let x = x0; while (x < x1 - 0.12) { const w = min(b.r(0.14, 0.32), x1 - x), h = hmax * b.r(0.62, 0.98), p = b.pick(P.books); if (b.R() < 0.09 && x > x0 + 0.4) { x += w * 1.6; continue; }
      if (b.R() < 0.12 && x + h * 0.4 < x1) { b.at(x + 0.12, y, 0, [0, 0, -0.22], () => F.spine(b, w / 2, 0.01, z - b.r(0, 0.1), w, h * 0.92, dmax * 0.8, p, sh(p, 1.45))); x += w + h * 0.24; } else { F.spine(b, x + w / 2, y, z - b.r(0, 0.12), w - 0.012, h, dmax * 0.85, p, b.R() < 0.5 ? P.brass : sh(p, b.R() < 0.5 ? 1.5 : 0.55)); x += w; } }
  },
  /** closed book lying flat: cover, pages, spine */
  flat(b, x, y, z, w, h, d, p, ry = 0, P) { b.at(x, y, z, ry, () => { const t = min(0.05, h * 0.2); b.box(0, 0, 0, w, t, d, p, { r: 0.015 }); b.box(0, h - t, 0, w, t, d, p, { r: 0.015 }); b.box(0.02, t, 0, w - 0.08, h - t * 2, d - 0.1, P.paper, { r: 0 }); b.box(-w / 2 + 0.03, 0, 0, 0.09, h, d, sh(p, 0.85), { r: 0.03 }); b.box(0, h - 0.012, 0, w * 0.45, 0.02, d * 0.3, sh(p, 1.5), { r: 0 }); }); },
  /** rope of piping around a rectangle in the XZ plane (or XY when up) */
  piping(b, x, y, z, w, d, p, o = {}) { const e = o.e ?? 0.1, W = w / 2, D = d / 2, c = [[W, -D + e], [W, D - e], [W - e, D], [-W + e, D], [-W, D - e], [-W, -D + e], [-W + e, -D], [W - e, -D]]; b.tube(c.map(([i, j]) => (o.up ? [x + i, y + j, z] : [x + i, y, z + j])), o.r ?? 0.03, p, { closed: true, n: 1, seg: 4, tension: 0 }); },
  /** leafy tuft */
  bush(b, x, y, z, n, len, w, up, cols, o = {}) { for (let i = 0; i < n; i++) { const a = i / n * TAU * (o.turn ?? 1) + b.r(-0.25, 0.25), l = len * b.r(0.75, 1.05), u = up * b.r(0.7, 1.05), c = cos(a), s = sin(a); b.leaf([x + c * 0.05, y, z + s * 0.05], [x + c * l * 0.35, y + u * 1.1, z + s * l * 0.35], [x + c * l, y + u * (o.droop ?? 0.55), z + s * l], w * b.r(0.85, 1.1), b.pick(cols), { n: o.n ?? 4 }); } },
};
