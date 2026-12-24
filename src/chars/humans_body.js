// Parametric cartoon body on top of the Kit: rig, torso, arms, hands, legs, shoes, head, face.
// Bind pose: arms and legs straight down, facing +Z. Limbs are separate sculpts (stop-motion joints), so nothing webs.
import * as THREE from 'three';
import { Kit, M, PAT } from './humans_kit.js';

export const DIM = { // metres at scale 1 (≈6.5 m human)
  hipY: 1.95, lx: 0.42, shY: 3.95, shX: 0.98, neckY: 4.2, nr: 0.3, headY: 5.2, headZ: 0.06, hs: 1, al: [0.98, 0.88], ua: 0.27, fa: 0.22, hand: 1, th: 0.4, sn: 0.29, ank: 0.38,
  chest: [0.86, 0.72, 0.6, 3.4, 0], belly: [0.8, 0.72, 0.66, 2.72, 0.04], pelvis: [0.76, 0.5, 0.6, 2.1, 0], ew: 0.36, hz: 0,
};
export function makeRig(d, dangles = []) {
  const hy = d.hipY, sy = hy + (d.shY - hy) * 0.22, cy = hy + (d.shY - hy) * 0.55, ey = d.shY - d.al[0], wy = ey - d.al[1], ky = d.ank + (hy - 0.05 - d.ank) / 2, h = d.hand, x = d.shX, z = d.headZ;
  const r = { root: { p: [0, 0, 0] }, hips: { parent: 'root', p: [0, hy, 0] }, spine: { parent: 'hips', p: [0, sy, 0] }, belly: { parent: 'spine', p: [0, sy + 0.25, 0] }, chest: { parent: 'spine', p: [0, cy, 0] }, neck: { parent: 'chest', p: [0, d.neckY, z * 0.3] }, head: { parent: 'neck', p: [0, d.headY - 0.72 * d.hs, z * 0.6] } };
  for (const [S, s] of [['L', 1], ['R', -1]]) Object.assign(r, {
    ['arm' + S]: { parent: 'chest', p: [s * x, d.shY, 0] }, ['fore' + S]: { parent: 'arm' + S, p: [s * x, ey, 0] }, ['hand' + S]: { parent: 'fore' + S, p: [s * x, wy, 0] },
    ['fing' + S]: { parent: 'hand' + S, p: [s * (x + 0.02), wy - 0.42 * h, 0] }, ['tip' + S]: { parent: 'fing' + S, p: [s * (x + 0.02), wy - 0.62 * h, 0] }, ['thumb' + S]: { parent: 'hand' + S, p: [s * (x - 0.05 * h), wy - 0.2 * h, 0.17 * h] },
    ['leg' + S]: { parent: 'hips', p: [s * d.lx, hy - 0.05, 0] }, ['shin' + S]: { parent: 'leg' + S, p: [s * d.lx, ky, 0] }, ['foot' + S]: { parent: 'shin' + S, p: [s * d.lx, d.ank, 0] },
    ['eye' + S]: { parent: 'head', p: [s * 0.35, d.headY, 0.8] }, ['lid' + S]: { parent: 'head', p: [s * 0.35, d.headY, 0.8] }, ['lo' + S]: { parent: 'head', p: [s * 0.35, d.headY, 0.8] }, ['brow' + S]: { parent: 'head', p: [s * 0.35, d.headY + 0.4, 0.9] },
  });
  dangles.forEach((g, i) => { r['d' + i] = { parent: g[0], p: g[1] }; });
  return r;
}

export class Body extends Kit {
  constructor(d, dangles) { super(makeRig(d, dangles), d); this.src = []; }
  // ---- torso shells. o: {color, inf, y0 (cut below), cuts, extra, sh:shoulders radius}
  torsoBlobs(inf = 0) {
    const d = this.d, B = (a, bone, k) => ({ p: [0, a[3], a[4] || 0], r: [a[0] + inf, a[1] + inf, a[2] + inf], bone, k });
    return [B(d.chest, 'chest', 0.3), B(d.pelvis, 'hips', 0.3), B(d.belly, 'belly', 0.35), { s: 'limb', a: [d.shX - 0.12, d.shY - 0.06, 0], b: [0, d.neckY - 0.1, 0], r: (d.sr || d.ua + 0.03) + inf, r2: d.nr + 0.02 + inf, bone: 'chest', mirror: true, k: 0.22 }];
  }
  torso(o = {}) {
    const b = [...this.torsoBlobs(o.inf || 0), ...(o.extra || [])];
    if (o.y0) b.push({ s: 'box', op: 'cut', p: [0, o.y0 - 2, 0], size: [6, 4, 6], round: 0.02, k: 0.05 }); if (o.y1) b.push({ s: 'box', op: 'cut', p: [0, o.y1 + 2, 0], size: [6, 4, 6], round: 0.02, k: 0.05 });
    const g = this.sculpt([...b, ...(o.cuts || [])], { cell: 0.13, k: 0.12, ...o }); if (!o.hide) this.src.push(g); return g;
  }
  /** Open jacket: torso shell with a front gap. o: {gap:[halfTop, halfBottom], inf, y0, color} */
  jacket(o) {
    const [a, b] = o.gap || [0.3, 0.2], d = this.d, y0 = o.y0 ?? d.hipY - 0.1;
    return this.torso({ inf: 0.09, ...o, cuts: [{ s: 'limb', op: 'cut', a: [0, d.neckY + 0.3, 0.9], b: [0, y0 - 0.2, 1.1], r: a + 0.42, r2: b + 0.42, k: 0.05 }, ...(o.cuts || [])] });
  }
  // ---- arms. o: {color, len: 0 bare | 1 short | 1.6 rolled | 2 long, skin, r (extra girth), cuff:'#', pat,c2,m, extra:[blobs], glove:'#'}
  arms(o) {
    const d = this.d, x = d.shX, s = d.shY, e = s - d.al[0], w = e - d.al[1], inf = o.inf ?? 0.04, len = o.len ?? 2, base = { cell: 0.105, k: 0.12, mir: 1 };
    const limb = (y0, y1, r, r2, bone) => ({ s: 'limb', a: [x, y0, 0], b: [x, y1, 0], r, r2, bone });
    if (len < 2) this.sculpt([...(len < 1 ? [{ p: [x, s - 0.05, 0], r: d.ua * 1.03, bone: 'armL' }] : []), limb(s - 0.1, e, d.ua, d.fa * 1.05, 'armL'), limb(e, w + 0.02, d.fa * 1.05, d.fa * 0.78, 'foreL'), ...(o.muscle || [])], { ...base, color: o.skin, m: M.skin });
    if (len > 0) {
      const b = [{ p: [x, s - 0.06, 0], r: d.ua + inf, bone: 'armL' }];
      if (len >= 2) b.push(limb(s, e, d.ua + inf, d.fa + inf + 0.02, 'armL'), limb(e, w + 0.1, d.fa + inf + 0.02, (o.cuffR ?? d.fa * 0.85) + inf, 'foreL')); else if (len > 1) b.push(limb(s, e, d.ua + inf, d.fa + inf + 0.05, 'armL'), limb(e, e - 0.15, d.fa + inf + 0.06, d.fa + inf + 0.06, 'foreL')); else b.push(limb(s, s - d.al[0] * 0.5, d.ua + inf, d.ua + inf + 0.03, 'armL'));
      const yb = len >= 2 ? w + 0.02 : len > 1 ? e - 0.22 : s - d.al[0] * 0.58; b.push({ s: 'box', op: 'cut', p: [x, yb - 1, 0], size: [2, 2, 2], round: 0.02, k: 0.04 });
      this.armSrc = this.sculpt([...b, ...(o.extra || [])], { ...base, color: o.color, pat: o.pat, c2: o.c2, m: o.m });
      if (o.cuff) { const R = (len >= 2 ? (o.cuffR ?? d.fa * 0.85) + inf : len > 1 ? d.fa + inf + 0.06 : d.ua + inf + 0.03); this.cyl([x, yb - 0.03, 0], R + 0.035, 0.17, { color: o.cuff, bone: len > 1 ? 'foreL' : 'armL', mir: 1, m: o.cuffM || o.m, bevel: 0.05 }); }
    }
    this.hands(o.glove || o.skin, o.glove ? M.rubber : M.skin, o.glove && o.gloveCuff !== 0);
  }
  hands(color, m = M.skin, cuff) {
    const d = this.d, h = d.hand, x = d.shX, w = d.shY - d.al[0] - d.al[1], y = (v) => w + v * h, X = (v) => x + v * h;
    const b = [{ s: 'limb', a: [x, w + 0.06, 0], b: [x, y(-0.15), 0], r: d.fa * 0.74, r2: 0.15 * h, bone: 'handL', k: 0.12 }, { p: [X(0.01), y(-0.27), 0], r: [0.14 * h, 0.25 * h, 0.25 * h], bone: 'handL', k: 0.1 }];
    for (const [z, l] of [[0.17, 0.93], [0, 1.05], [-0.165, 0.9]]) { b.push({ s: 'limb', a: [X(0.02), y(-0.41), z * h], b: [X(0.02), y(-0.41 - 0.2 * l), z * 1.04 * h], r: 0.1 * h, r2: 0.098 * h, bone: 'fingL', k: 0.035 }, { s: 'limb', a: [X(0.02), y(-0.41 - 0.22 * l), z * 1.04 * h], b: [X(-0.02), y(-0.41 - 0.38 * l), z * 1.05 * h], r: 0.098 * h, r2: 0.085 * h, bone: 'tipL', k: 0.03 }); }
    b.push({ s: 'limb', a: [X(-0.03), y(-0.18), 0.17 * h], b: [X(-0.07), y(-0.4), 0.36 * h], r: 0.105 * h, r2: 0.09 * h, bone: 'thumbL', k: 0.06 });
    this.sculpt(b, { cell: 0.066 * h ** 0.5, k: 0.05, color, m, mir: 1 });
    if (cuff) this.cyl([x, w - 0.02, 0], d.fa * 0.92 + 0.07, 0.42, { r2: d.fa * 1.25 + 0.07, color, m, bone: 'foreL', mir: 1, bevel: 0.05 });
  }
  // ---- legs. o: {color, len: 2 long | 1.4 capri | 1 shorts | 0 bare, skin, r, flare, cuff, sock}
  legs(o) {
    const d = this.d, x = d.lx, h = d.hipY - 0.05, k = d.ank + (h - d.ank) / 2, inf = o.inf ?? 0.04, len = o.len ?? 2, base = { cell: 0.115, k: 0.12, mir: 1 };
    const limb = (y0, y1, r, r2, bone) => ({ s: 'limb', a: [x, y0, 0], b: [x, y1, 0], r, r2, bone });
    if (len < 2) { const c = len < 1 ? [] : [{ s: 'box', op: 'cut', p: [x, k + 1.4, 0], size: [2, 2, 2], k: 0.02 }]; this.sculpt([limb(h, k, d.th * 0.9, d.sn * 1.02, 'legL'), limb(k, d.ank - 0.05, d.sn * 1.02, d.sn * 0.66, 'shinL'), { p: [x, k - 0.22, -0.06], r: [d.sn * 1.02, 0.3, d.sn * 1.08], bone: 'shinL' }, ...c], { ...base, color: o.skin, m: M.skin }); }
    if (len > 0) {
      const fl = (o.flare ?? 0) + d.sn * 0.86 + inf, b = [limb(h, k, d.th + inf, d.sn + inf + 0.03, 'legL')], yb = len >= 2 ? d.ank - 0.06 : len > 1 ? k - 0.28 : k + 0.04;
      b.push(limb(k, len >= 2 ? d.ank + 0.1 : k - 0.2, d.sn + inf + 0.03, len >= 2 ? fl : d.sn + inf + 0.08, 'shinL')); if (len === 1) b.push(limb(k + 0.2, k, d.sn + 0.16, d.sn + 0.2, 'legL'));
      b.push({ s: 'box', op: 'cut', p: [x, yb - 1, 0], size: [2, 2, 2], round: 0.02, k: 0.04 }); const g = this.sculpt([...b, ...(o.extra || [])], { ...base, color: o.color, pat: o.pat, c2: o.c2, m: o.m });
      if (o.cuff) this.cyl([x, yb - 0.02, 0], (len >= 2 ? fl : d.sn + inf + 0.08) + 0.04, 0.2, { color: o.cuff, bone: 'shinL', mir: 1, bevel: 0.05 }); this.legSrc = g;
    }
    if (o.sock) this.cyl([x, d.ank - 0.05, 0], d.sn * 0.8 + 0.03, o.sockH || 0.4, { color: o.sock, c2: o.sock2, pat: o.sock2 ? PAT.stripe : 0, r2: d.sn * 1.04 + 0.04, bone: 'shinL', mir: 1, bevel: 0.05 });
  }
  /** kind: shoe|boot|sneaker|slipper|heel|wellie. o: {color, sole, w, l, trim} */
  shoes(kind, o = {}) {
    const d = this.d, x = d.lx, w = (o.w || 0.33), l = o.l || 1, zt = 0.52 * l, zh = -0.16 * l, sole = o.sole || '#2a211c', m = o.m || (kind === 'slipper' ? M.cloth : M.leather);
    const floor = { s: 'box', op: 'cut', p: [x, -0.88, 0], size: [4, 2, 4], round: 0.02, k: 0.03, bone: 'footL' }, B = (b) => ({ bone: 'footL', ...b }), S = (b, e = {}) => this.sculpt(b.map(B), { cell: 0.095, k: 0.12, color: o.color, m, mir: 1, ...e });
    const last = [{ s: 'limb', a: [x, 0.3, zh], b: [x + 0.02, 0.24, zt], r: w * 0.86, r2: w * 0.92 }, { p: [x + 0.02, 0.26, zt], r: [w * 1.1, 0.3, w * 1.12] }];
    if (kind === 'boot' || kind === 'wellie') S([...last, { s: 'limb', a: [x, 0.35, -0.05], b: [x, o.top || 0.95, -0.02], r: d.sn + 0.1, r2: d.sn + 0.21, bone: 'shinL' }, { s: 'box', op: 'cut', p: [x, (o.top || 0.95) + 1.04, 0], size: [2, 2, 2], round: 0.02, k: 0.04 }, floor]), this.torus([x, (o.top || 0.95) + 0.02, -0.02], d.sn + 0.2, 0.05, { color: o.trim || o.color, m, mir: 1, bone: 'shinL', rot: [1.5708, 0, 0], sides: 6, seg: 16 });
    else if (kind === 'slipper') { S([...last, floor, { s: 'box', op: 'cut', p: [x, 1.36, zh - 0.05], size: [2, 2, 0.75], k: 0.06 }]); this.torus([x, 0.36, 0.17], w * 0.85, 0.11, { color: o.trim || '#fff4ea', rot: [1.15, 0, 0], mir: 1, bone: 'footL', s: [1, 1.1, 1], sides: 7, seg: 16 }); }
    else if (kind === 'heel') { S([{ s: 'limb', a: [x, 0.34, -0.12], b: [x + 0.02, 0.18, 0.5 * l], r: w * 0.74, r2: w * 0.62 }, { p: [x + 0.03, 0.15, 0.62 * l], r: [w * 0.62, 0.15, 0.3] }, { ...floor, p: [x, -0.95, 0] }, { s: 'box', op: 'cut', p: [x, 1.4, 0.0], size: [w, 2, 0.5], round: 0.1, k: 0.05 }]); this.cyl([x, 0, -0.2], 0.09, 0.3, { r2: 0.17, color: sole, mir: 1, bone: 'footL' }); return; }
    else S([...last, { s: 'limb', a: [x, 0.35, -0.06], b: [x, 0.5, -0.06], r: w * 0.72, r2: w * 0.75 }, { s: 'box', op: 'cut', p: [x, 1.55, 0], size: [2, 2, 2], round: 0.02, k: 0.04 }, floor]);
    // sole: a rounded bean
    this.prim(new THREE.CapsuleGeometry(w * 1.08, Math.max(0.05, zt - zh - w * 0.1), 6, 16).rotateX(Math.PI / 2).scale(1, (o.plat || 0.17) / (w * 2.16), 1), { p: [x + 0.01, (o.plat || 0.17) / 2, (zt + zh) / 2 + 0.03], color: sole, mir: 1, bone: 'footL', m: M.rubber });
    if (kind === 'sneaker') { S([{ p: [x + 0.02, 0.2, zt + 0.12], r: [w * 1.12, 0.25, w * 1.0] }, floor, { s: 'box', op: 'cut', p: [x, 0.3, zt - 0.36], size: [2, 2, 0.7], k: 0.05 }], { color: '#ffffff', m: M.rubber }); }
    if (kind === 'sneaker' || o.laces) for (let i = 0; i < 3; i++) this.tube([[x - 0.17, 0.42 + i * 0.07, 0.38 - i * 0.12], [x, 0.52 + i * 0.065, 0.4 - i * 0.12], [x + 0.17, 0.42 + i * 0.07, 0.38 - i * 0.12]], 0.035, { color: o.laces || '#ffffff', mir: 1, bone: 'footL', sides: 5, n: 6 });
  }

  // ---- head, all in head units (1 ≈ head half-width), origin = head centre
  H(blobs, o = {}) { // sculpt in head units
    const d = this.d, h = d.hs, P = (a) => a && [a[0] * h, a[1] * h + d.headY, a[2] * h + d.headZ], S = (a) => Array.isArray(a) ? a.map((v) => v * h) : a === undefined ? a : a * h;
    return this.sculpt(blobs.map((b) => ({ bone: 'head', ...b, p: P(b.p), a: P(b.a), b: P(b.b), r: S(b.r), r2: S(b.r2), R: S(b.R), h: S(b.h), size: S(b.size), round: S(b.round), k: b.k === undefined ? undefined : b.k * h })).map((b) => { for (const k in b) if (b[k] === undefined) delete b[k]; return b; }), { bone: 'head', ...o, cell: (o.cell || 0.095) * h, k: (o.k ?? 0.1) * h });
  }
  hp(a) { const d = this.d; return [a[0] * d.hs, a[1] * d.hs + d.headY, a[2] * d.hs + d.headZ]; }
  hz(x, y) { const d = this.d, z = this.frontZ([this.headGeo], x * d.hs, y * d.hs + d.headY); return z === null ? 0.7 : (z - d.headZ) / d.hs; } // face surface in head units
  hprim(fn, o = {}) { return { ...o, h: 1, bone: o.bone || 'head' }; }
  /** f: face spec, see humans_cast.js */
  head(f) {
    const d = this.d, h = d.hs, sk = f.skull || [0.92, 0.95, 0.88], j = f.jaw || [0.7, 0.5, 0.66, -0.5, 0.1], c = f.cheek || [0.3, 0.44, -0.3, 0.46], n = f.nose || {}, e = f.eye = { x: 0.35, y: 0.05, r: 0.27, iris: '#5a3a22', ...f.eye }, skin = f.skin, bl = new THREE.Color(skin).lerp(new THREE.Color(f.blush || '#e58e78'), 0.6).getStyle();
    const y0 = (d.neckY - 0.2 - d.headY) / h, b = [{ p: [0, f.sy ?? 0.15, -0.02], r: sk, k: 0.2 }, { p: [0, j[3], j[4]], r: [j[0], j[1], j[2]], k: 0.35 }, { p: [c[1], c[2], c[3]], r: c[0], mirror: true, k: 0.25 }, { s: 'limb', a: [0, y0, -0.05], b: [0, -0.55, -0.08], r: d.nr / h, r2: d.nr / h * 1.02, bone: 'neck', k: 0.12 }];
    if (f.chin) b.push({ p: [0, f.chin[1], f.chin[2]], r: f.chin[0], k: 0.18 });
    if (f.ear !== 0) { const er = f.ear || 1, ex = sk[0] * 0.98; b.push({ p: [ex, -0.02, -0.08], r: [0.13 * er, 0.27 * er, 0.19 * er], rot: [0, 0.35, -0.12], mirror: true, k: 0.06 }, { op: 'paint', p: [ex + 0.08, -0.02, -0.02], r: [0.1, 0.17 * er, 0.12 * er], color: bl, mirror: true }); }
    b.push({ op: 'paint', p: [c[1] + 0.12, c[2] + 0.02, c[3] + c[0] * 0.95], r: [0.2, 0.15, 0.24], color: bl, mirror: true, cb: 0.35 }, ...(f.extra || []));
    this.headGeo = this.H(b, { color: skin, m: M.skin, cell: 0.088 });
    // nose is its own crisp little sculpt so it stays round
    const nr = n.r || [0.17, 0.15, 0.17], ny = n.y ?? -0.13, nz = this.hz(0, ny), np = { color: n.color || new THREE.Color(skin).lerp(new THREE.Color(f.blush || '#e58e78'), 0.35).getStyle(), h: 1, m: M.skin };
    if (n.long) this.tube([[0, ny + n.long * 0.75, nz - 0.1], [0, ny + n.long * 0.3, nz + 0.08], [0, ny, nz + nr[2] * 0.7]], [nr[0] * 0.45, nr[0] * 0.65, nr[0]], np); else this.ball([0, ny, nz + nr[2] * 0.35], nr, np);
    if (n.wings) this.ball([nr[0] * 0.8, ny - 0.03, nz + 0.02], nr.map((v) => v * 0.6), { ...np, mir: 1 });
    this.faceF = f; if (!f.noEyes) this.eyes(f); return this.headGeo;
  }
  eyes(f) {
    const e = f.eye, r = e.r, skin = new THREE.Color(f.skin), z = e.z ?? this.hz(e.x, e.y) - r * (e.sink ?? 0.4), C = [e.x, e.y, z], q = { h: 1, mir: 1 }, lidC = e.lid || skin.clone().multiplyScalar(0.86).getStyle();
    const W = this.hp(C); for (const [S, s] of [['L', 1], ['R', -1]]) for (const b of ['eye', 'lid', 'lo']) this.rig[b + S].p = [W[0] * s, W[1], W[2]];
    const cap = (rad, th) => new THREE.SphereGeometry(rad, 16, 5, 0, 6.2832, 0, th).rotateX(Math.PI / 2);
    if (e.lens) { // gas-mask goggles
      this.ball(C, [r, r, r * 0.8], { ...q, color: e.iris, m: [0.12, 0, 1.5] }); this.prim(cap(r * 1.02, 0.5).scale(1, 1, 0.82), { ...q, p: C, bone: 'eyeL', color: e.hot || '#f4ffd0', m: [0.12, 0, 2.6] }); this.torus([C[0], C[1], C[2] + r * 0.12], r * 1.12, r * 0.24, { ...q, color: '#23282d', m: M.rubber, seg: 26 }); this.torus([C[0], C[1], C[2] + r * 0.36], r * 1.04, r * 0.09, { ...q, color: '#cfd5da', m: M.metal, seg: 26 });
    } else {
      this.ball(C, r, { ...q, color: '#fffdf6', m: M.gloss, seg: 18 }); this.prim(cap(r * 1.012, 0.62), { ...q, p: C, bone: 'eyeL', color: new THREE.Color(e.iris).multiplyScalar(0.55).getStyle(), m: M.gloss }); this.prim(cap(r * 1.02, 0.54), { ...q, p: C, bone: 'eyeL', color: e.iris, m: M.gloss });
      this.prim(cap(r * 1.034, 0.36), { ...q, p: C, bone: 'eyeL', color: '#120c0a', m: M.gloss });
      for (const [a, b2, s] of [[-0.24, 0.26, 0.17], [0.22, -0.2, 0.08]]) for (const sd of [1, -1]) this.ball([sd * C[0] + Math.sin(a) * r * 1.02, C[1] + Math.sin(b2) * r * 1.02, C[2] + Math.cos(a) * Math.cos(b2) * r * 1.0], [r * s, r * s, r * 0.07], { h: 1, color: '#ffffff', bone: sd > 0 ? 'eyeL' : 'eyeR', m: [0.3, 0, 0.8], seg: 8 });
    }
    const lr = r * 1.09;
    this.prim(new THREE.SphereGeometry(lr, 16, 7, 0, 6.2832, 0, Math.PI / 2), { ...q, p: C, bone: 'lidL', color: lidC, m: e.lens ? M.rubber : M.skin }); this.prim(new THREE.TorusGeometry(lr, r * (e.lash ? 0.085 : 0.06), 5, 18, Math.PI).rotateX(Math.PI / 2), { ...q, p: C, bone: 'lidL', color: e.lash || new THREE.Color(lidC).multiplyScalar(0.7).getStyle(), m: M.skin });
    this.prim(new THREE.SphereGeometry(lr, 16, 6, 0, 6.2832, Math.PI / 2, Math.PI / 2), { ...q, p: C, bone: 'loL', color: e.lens ? lidC : skin.clone().multiplyScalar(0.93).getStyle(), m: e.lens ? M.rubber : M.skin });
    if (e.lash) for (const [a, l] of [[0.45, 1], [0.1, 1.15], [-0.25, 0.9]]) this.tube([[C[0] + Math.cos(a) * lr * 0.96, C[1], C[2] + Math.sin(a) * lr * 0.96], [C[0] + Math.cos(a) * lr * (1.12 + 0.1 * l), C[1] + 0.02, C[2] + Math.sin(a) * lr * 1.15], [C[0] + Math.cos(a) * lr * (1.2 + 0.2 * l), C[1] + r * 0.32 * l, C[2] + Math.sin(a) * lr * 1.2]], [r * 0.1, r * 0.08, r * 0.02], { ...q, bone: 'lidL', color: e.lash, sides: 5, n: 5 });
    // brows
    const w = { x: e.x, y: e.y + r + 0.17, len: 0.27, t: 0.075, arch: 0.05, color: '#4a3020', ...f.brow }; w.t = Math.max(w.t, 0.06); const bz = (x, y) => Math.max(this.hz(Math.max(0.02, x), y), y < e.y + r ? z + r * 0.9 : 0) + w.t * 0.35 + 0.025;
    const bc = this.hp([w.x, w.y, bz(w.x, w.y)]); this.rig.browL.p = bc; this.rig.browR.p = [-bc[0], bc[1], bc[2]];
    this.browSlope = Math.max(0, (this.hz(w.x * 0.6, w.y - 0.16) - this.hz(w.x * 0.6, w.y)) / 0.16); // how far the face comes forward below the brow
    const pts = [-1, -0.4, 0.25, 1].map((u) => { const x = w.x + u * w.len, y = w.y + w.arch * (1 - u * u) - 0.02 * u; return [x, y, bz(x, y)]; });
    this.tube(pts, w.taper || [w.t * 0.95, w.t * 1.15, w.t, w.t * 0.45], { ...q, bone: 'browL', color: w.color, m: M.hair, flat: 0.75, out: [0, 0, 1], n: 10 });
  }
  /** Spectacles. o: {r, color, shape:[sx,sy], lens:bool, y, dz, shade:'#'} */
  glasses(o = {}) {
    const e = this.faceF.eye, r = o.r || e.r * 1.25, y = e.y + (o.y || 0), z = (o.z ?? this.hz(e.x, e.y) + e.r * 0.62) + (o.dz || 0), s = o.shape || [1, 1], c = o.color || '#2b2b2b', m = o.m || M.gloss, t = o.t || 0.035;
    this.torus([e.x, y, z], r, t, { color: c, m, h: 1, mir: 1, s: [s[0], s[1], 1], seg: 24, rot: o.rot || [0, 0.12, 0] });
    if (o.shade) this.ball([e.x, y, z - 0.01], [r * s[0], r * s[1], 0.05], { color: o.shade, m: M.gloss, h: 1, mir: 1, seg: 18 });
    this.tube([[-(e.x - r * s[0]), y + 0.03, z + 0.02], [0, y + 0.09, z + 0.05], [e.x - r * s[0], y + 0.03, z + 0.02]], t, { color: c, m, h: 1, sides: 6 });
    this.tube([[e.x + r * s[0], y + 0.05, z - 0.04], [0.92, y + 0.08, 0.35], [0.98, y + 0.02, -0.12]], t * 0.9, { color: c, m, h: 1, mir: 1, sides: 5 });
    if (!o.shade) (this.lens ||= []).push([e.x, y, z, r * s[0], r * s[1]]);
  }
  /** Close-fitting hair with a hairline. line = height of the hairline (head units). */
  hairCap(o = {}) {
    const f = this.faceF, s = f.skull || [0.92, 0.95, 0.88], i = o.inf ?? 0.07, L = o.line ?? 0.55, sy = f.sy ?? 0.15;
    return this.H([{ p: [0, sy + 0.02, -0.05], r: [s[0] + i, s[1] + i, s[2] + i] }, ...(o.add || []), { op: 'cut', p: [0, L - 0.95, 0.95], r: [o.w || 0.86, 0.95, 0.95], k: 0.08 }, { op: 'cut', s: 'box', p: [0, (o.low ?? -0.35) - 1, 0], size: [4, 2, 4], k: 0.08 }, ...(o.post || [])], { color: o.color, m: M.hair, cell: 0.105, k: o.k ?? 0.12, ...o.o });
  }
  /** Hair ring round the back of a bald head. */
  fringe(color, o = {}) { const s = this.faceF.skull || [0.92, 0.95, 0.88], y = o.y ?? 0; return this.H([{ p: [0, y, -0.1], r: [s[0] + 0.13, o.h || 0.36, s[2] + 0.12] }, ...(o.tufts || []), { op: 'cut', s: 'box', p: [0, y, 1.0 + (o.z ?? 0.02)], size: [4, 4, 2], k: 0.12 }, { op: 'cut', p: [s[0] + 0.1, y - 0.02, 0.06], r: [0.3, 0.3, 0.2], mirror: true, k: 0.05 }], { color, m: M.hair, cell: 0.1 }); }
  /** Point on the skull (head units), pushed out by `off`. */
  skullY(x, z, off = 0.04) { const f = this.faceF, s = f.skull || [0.92, 0.95, 0.88]; return (f.sy ?? 0.15) + s[1] * Math.sqrt(Math.max(0, 1 - (x / s[0]) ** 2 - ((z + 0.02) / s[2]) ** 2)) + off; }
  /** Brace / strap that hugs front, goes over the shoulder and down the back. F,Bk = [[x,y],...] top→down. */
  strap(F, Bk, r, o = {}) {
    const P = (l, dir) => l.map(([x, y]) => [x, y, (this.frontZ(this.src, x, y, dir) ?? 0) + dir * r * 0.4]), f = P(F, 1), b = P(Bk, -1), x = (F[0][0] + Bk[0][0]) / 2; let y = this.d.neckY + 0.5; while (y > 2 && this.frontZ(this.src, x, y) === null) y -= 0.03;
    for (const mir of o.one ? [0] : [1]) this.tube([...f.reverse(), [x, y + r * 0.3, 0], ...b], r, { bone: 'chest', flat: 0.45, n: 18, sides: 6, ...o, mir });
  }
  pants(y1, o) { this.torso({ inf: 0.05, y1, hide: 1, ...o }); }
  /** Buttons / studs on the front. */
  button(x, y, r = 0.07, o = {}) { const z = this.frontZ(this.src, x, y) ?? 0.6; this.ball([x, y, z + (o.off ?? 0.02)], [r, r, r * 0.5], { color: '#fff', m: M.gloss, bone: y > this.rig.chest.p[1] ? 'chest' : 'belly', seg: 10, ...o }); }
}
