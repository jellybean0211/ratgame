// Pip: the hero rat, his power costumes, and the baby-rat swarm.
// Body = one sculpted SkinnedMesh (tail tube merged in). The mouth is a live funnel: the skin shader opens a
// real hole where the mouth is, and a small morphing mesh (lips + dark interior) lines it. Eyes and lids are shaded.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpt, sculptSkinned } from '../gfx/sdf.js';
import { charMat } from '../gfx/materials.js';
import { POWERS } from '../data/houses.js';

const FUR = '#6c6e9e', DARK = '#444674', CREAM = '#ffeccb', PINK = '#fb8494', EAR = '#ff8fa2', RED = '#e3221f';
const { sin, cos, abs, min, max, PI, exp, sqrt, floor } = Math;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const bump = (a, b, c, x) => ss(a, b, x) * (1 - ss(b, c, x)); // 0 → 1 → 0
const hash = (n) => { const x = sin(n * 127.1) * 43758.5453; return x - floor(x); };

// ---------------------------------------------------------------- rig + sculpt
const TAIL = 9, TAIL_STEP = 0.122, TAIL_P = [0, 0.2, -0.27];
const RIG = {
  root: { p: [0, 0, 0] }, pivot: { parent: 'root', p: [0, 0.42, 0] }, hips: { parent: 'pivot', p: [0, 0.22, 0] },
  belly: { parent: 'hips', p: [0, 0.31, 0] }, chest: { parent: 'hips', p: [0, 0.42, 0.01] }, head: { parent: 'chest', p: [0, 0.52, 0.03] },
  muzzle: { parent: 'head', p: [0, 0.62, 0.24] }, jaw: { parent: 'head', p: [0, 0.55, 0.16] },
  cheekL: { parent: 'head', p: [0.17, 0.6, 0.17] }, cheekR: { parent: 'head', p: [-0.17, 0.6, 0.17] },
  earL: { parent: 'head', p: [0.215, 0.83, 0] }, earR: { parent: 'head', p: [-0.215, 0.83, 0] },
  tipL: { parent: 'earL', p: [0.33, 0.98, -0.01] }, tipR: { parent: 'earR', p: [-0.33, 0.98, -0.01] },
  tuft: { parent: 'head', p: [0, 0.9, 0.08] },
  armL: { parent: 'chest', p: [0.23, 0.43, 0.08] }, armR: { parent: 'chest', p: [-0.23, 0.43, 0.08] },
  handL: { parent: 'armL', p: [0.33, 0.31, 0.19] }, handR: { parent: 'armR', p: [-0.33, 0.31, 0.19] },
  footL: { parent: 'pivot', p: [0.15, 0.07, 0.05] }, footR: { parent: 'pivot', p: [-0.15, 0.07, 0.05] },
};
for (let i = 0; i < TAIL; i++) RIG['tail' + i] = { parent: i ? 'tail' + (i - 1) : 'hips', p: [0, TAIL_P[1], TAIL_P[2] - i * TAIL_STEP] };

const EAR_ROT = [-0.12, 0.42, -0.5];
const BLOBS = [
  { p: [0.235, 0.845, -0.025], r: [0.085, 0.055, 0.036], rot: [0, 0.3, -0.7], color: FUR, bone: 'earL', mirror: true, k: 0.06 }, // ear roots (the dishes are lofted in earGeo)
  // torso
  { p: [0, 0.31, 0], r: [0.285, 0.275, 0.27], color: FUR, bone: 'belly', k: 0.1 },
  { p: [0, 0.46, 0.02], r: [0.215, 0.13, 0.195], color: FUR, bone: 'chest', k: 0.1 },
  { p: [0, 0.23, -0.22], r: [0.1, 0.09, 0.12], color: FUR, bone: 'hips', k: 0.1 },
  // head
  { p: [0, 0.728, 0.05], r: [0.298, 0.245, 0.265], color: FUR, bone: 'head', k: 0.07 },
  { p: [0.165, 0.625, 0.16], r: [0.135, 0.115, 0.13], color: FUR, bone: 'cheekL', mirror: true, k: 0.08 },
  { p: [0, 0.545, 0.2], r: [0.15, 0.075, 0.14], color: CREAM, bone: 'jaw', k: 0.07 },
  { p: [0, 0.625, 0.335], r: [0.145, 0.105, 0.18], color: CREAM, bone: 'muzzle', k: 0.09 },
  { s: 'limb', a: [0, 0.68, 0.27], b: [0, 0.682, 0.445], r: 0.075, r2: 0.045, color: FUR, bone: 'muzzle', k: 0.05 },
  // arms + paws
  { s: 'limb', a: [0.215, 0.44, 0.07], b: [0.33, 0.315, 0.185], r: 0.062, r2: 0.057, color: FUR, bone: 'armL', mirror: true, k: 0.05 },
  // legs + long rat feet
  { p: [0.155, 0.17, 0.03], r: [0.125, 0.13, 0.14], color: FUR, bone: 'hips', mirror: true, k: 0.06 },
  // markings
  { op: 'paint', p: [0, 0.27, 0.2], r: [0.19, 0.225, 0.14], color: CREAM },
];

// paws are sculpted finer, on the left only, then mirrored
const HAND = [
  { p: [0.35, 0.288, 0.217], r: [0.055, 0.05, 0.056], color: PINK, bone: 'handL', k: 0.025 },
  { s: 'limb', a: [0.35, 0.285, 0.23], b: [0.385, 0.26, 0.265], r: 0.026, r2: 0.021, color: PINK, bone: 'handL', k: 0.012 },
  { s: 'limb', a: [0.35, 0.285, 0.23], b: [0.345, 0.25, 0.285], r: 0.026, r2: 0.021, color: PINK, bone: 'handL', k: 0.012 },
  { s: 'limb', a: [0.34, 0.29, 0.23], b: [0.3, 0.262, 0.275], r: 0.026, r2: 0.021, color: PINK, bone: 'handL', k: 0.012 },
  { s: 'limb', a: [0.33, 0.315, 0.185], b: [0.345, 0.295, 0.21], r: 0.036, r2: 0.044, color: PINK, bone: 'handL', k: 0.03 },
];
const FOOT = [
  { p: [0.16, 0.05, 0.1], r: [0.07, 0.048, 0.13], color: PINK, bone: 'footL', k: 0.03 },
  { s: 'limb', a: [0.2, 0.045, 0.18], b: [0.225, 0.034, 0.25], r: 0.034, r2: 0.028, color: PINK, bone: 'footL', k: 0.012 },
  { s: 'limb', a: [0.16, 0.045, 0.19], b: [0.165, 0.034, 0.275], r: 0.034, r2: 0.028, color: PINK, bone: 'footL', k: 0.012 },
  { s: 'limb', a: [0.12, 0.045, 0.18], b: [0.105, 0.034, 0.25], r: 0.034, r2: 0.028, color: PINK, bone: 'footL', k: 0.012 },
  { p: [0.155, 0.1, 0.045], r: [0.056, 0.06, 0.058], color: PINK, bone: 'footL', k: 0.05 },
];
const cache = {};
const memo = (k, f) => cache[k] || (cache[k] = f());
const _c = new THREE.Color(), _d = new THREE.Color();

/** One ear dish: smooth lofted disc, pink inside, the left one with a cheeky bite out of it. */
function earGeo(index, side) {
  const N = 38, rows = [[0, -0.05, 0], [0.42, -0.048, 0], [0.76, -0.034, 0], [0.94, -0.01, 0], [1, 0.016, 0], [0.985, 0.034, 0], [0.925, 0.04, 0], [0.855, 0.028, 0], [0.84, 0.024, 1], [0.62, -0.004, 1], [0.3, -0.018, 1], [0, -0.021, 1]], M = rows.length;
  const P = [], C = [], I = [], W = [], T = [], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...EAR_ROT)), v = new THREE.Vector3(), n = side > 0 ? 'L' : 'R';
  for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) {
    const a = i / N * PI * 2, d = (a - 0.62) / 0.2, bite = side > 0 ? 1 - 0.3 * exp(-d * d * d * d) * ss(0.5, 1, rows[j][0]) : 1, r = rows[j][0] * bite;
    v.set(cos(a) * 0.178 * r, sin(a) * 0.19 * r, rows[j][1]).applyQuaternion(q); P.push(side * (v.x + 0.335), v.y + 0.968, v.z - 0.01);
    _c.set(rows[j][2] ? EAR : FUR); if (rows[j][2]) _c.multiplyScalar(lerp(0.8, 1, rows[j][0])); else if (j < 3) _c.lerp(_d.set(DARK), 0.45); C.push(_c.r, _c.g, _c.b);
    const t = ss(0.86, 1.08, v.y + 0.968) * 0.85; I.push(index['ear' + n], index['tip' + n], 0, 0); W.push(1 - t, t, 0, 0);
    if (i < N && j < M - 1) { const k = i * M + j; if (side < 0) T.push(k, k + 1, k + M, k + 1, k + M + 1, k + M); else T.push(k, k + M, k + 1, k + 1, k + M, k + M + 1); }
  }
  return skinned(P, C, I, W, T, M, N);
}
/** BufferGeometry from raw skinned arrays; seam = [rows, segments] welds normals across a closed loft. */
function skinned(P, C, I, W, T, M, N) {
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', F(P, 3)); g.setAttribute('color', F(C, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', F(W, 4)); g.setIndex(T); g.computeVertexNormals();
  const n = g.attributes.normal; if (N) for (let j = 0; j < M; j++) { const k = N * M + j, v = new THREE.Vector3().fromBufferAttribute(n, j).add(_v.fromBufferAttribute(n, k)).normalize(); n.setXYZ(j, v.x, v.y, v.z); n.setXYZ(k, v.x, v.y, v.z); }
  return g;
}
const _v = new THREE.Vector3();
function tuftGeo(index) { // three soft licks of hair
  const L = [[[0, 0.93, 0.08], [0.005, 1.02, 0.1], [0.045, 1.09, 0.17], 0.045], [[0.035, 0.93, 0.05], [0.075, 1.0, 0.055], [0.13, 1.03, 0.1], 0.036], [[-0.035, 0.93, 0.05], [-0.06, 1.0, 0.05], [-0.07, 1.055, 0.095], 0.036]].map(([a, b, c, r]) => {
    const g = part(tube([a, b, c], r, 0.004, 9, 9), FUR), n = g.attributes.position.count; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4).map((_, i) => i % 4 ? 0 : index.tuft), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 ? 0 : 1), 4)); return g;
  });
  return mergeGeometries(L);
}

/** Tail tube, skinned along the tail bones, tapering, softly ringed. */
function tailGeo(index) {
  const R = 40, S = 9, L = TAIL * TAIL_STEP, P = [], N = [], C = [], I = [], W = [], T = [];
  const a = new THREE.Color(PINK), b = new THREE.Color('#e0657a'), f = new THREE.Color(FUR);
  for (let r = 0; r <= R; r++) {
    const u = r / R, tip = u > 0.965 ? sqrt(max(0, 1 - ((u - 0.965) / 0.035) ** 2)) : 1, rad = lerp(0.06, 0.02, u ** 0.8) * tip * (1 + 0.045 * sin(u * 100));
    _c.copy(a).lerp(b, 0.5 + 0.5 * sin(u * 100)).lerp(f, 1 - ss(0.0, 0.05, u));
    const g = u * TAIL - 0.5, i0 = clamp(floor(g), 0, TAIL - 1), i1 = min(i0 + 1, TAIL - 1), w1 = g < 0 ? 0 : ss(0, 1, g - i0);
    for (let s = 0; s < S; s++) {
      const th = s / S * PI * 2, x = cos(th), y = sin(th);
      P.push(x * rad, TAIL_P[1] + y * rad, TAIL_P[2] + 0.03 - u * L); N.push(x, y, r === R ? -1 : 0); C.push(_c.r, _c.g, _c.b);
      I.push(index['tail' + i0], index['tail' + i1], 0, 0); W.push(1 - w1, w1, 0, 0);
      if (r < R) { const p = r * S + s, q = r * S + (s + 1) % S; T.push(p, p + S, q, q, p + S, q + S); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); g.setIndex(T); return g;
}

function paws(index) {
  const out = []; for (const b of [HAND, FOOT]) {
    const g = sculpt(b, { cell: 0.0195, k: 0.02, bones: index }), m = g.clone(), i = m.index.array; out.push(g, m);
    for (const n of ['position', 'normal']) { const a = m.attributes[n]; for (let k = 0; k < a.count; k++) a.setX(k, -a.getX(k)); }
    for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
    const si = m.attributes.skinIndex.array; for (let k = 0; k < si.length; k++) if (si[k] === index.handL) si[k] = index.handR; else if (si[k] === index.footL) si[k] = index.footR;
  }
  return out;
}

/** Shade the sculpt (dark back, soft underside), add ears, hair and tail, and a fur mask for tints. */
function finishBody(geo, index) {
  const p = geo.attributes.position, c = geo.attributes.color, n = geo.attributes.normal;
  const dark = new THREE.Color(DARK);
  for (let i = 0; i < p.count; i++) {
    _c.fromBufferAttribute(c, i); const x = p.getX(i), y = p.getY(i), z = p.getZ(i), fur = ss(-0.28, 0.02, _c.b - _c.r);
    const back = ss(0.05, -0.28, z) * 0.55 + ss(0.13, 0.0, abs(x)) * ss(0.5, 0.95, n.getY(i)) * ss(0.7, 0.95, y) * 0.5;
    _c.lerp(dark, clamp(back) * fur);
    _c.multiplyScalar(1 - 0.22 * ss(-0.2, -0.9, n.getY(i))); // baked underside shade
    c.setXYZ(i, _c.r, _c.g, _c.b);
  }
  const g = mergeGeometries([geo, ...paws(index), earGeo(index, 1), earGeo(index, -1), tuftGeo(index), tailGeo(index)]), col = g.attributes.color, m = new Float32Array(col.count);
  for (let i = 0; i < m.length; i++) m[i] = ss(-0.28, 0.02, col.getZ(i) - col.getX(i));
  g.setAttribute('aFur', new THREE.BufferAttribute(m, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.7, 0), 2.6); return g;
}

// ---------------------------------------------------------------- small part helpers (vertex-coloured, merged)
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), E3 = new THREE.Euler();
function part(g, color, p = [0, 0, 0], rot = [0, 0, 0], sc = [1, 1, 1]) {
  if (typeof sc === 'number') sc = [sc, sc, sc];
  g = g.index ? g : g.clone(); g.applyMatrix4(M4.compose(new THREE.Vector3(...p), Q4.setFromEuler(E3.set(...rot)), new THREE.Vector3(...sc)));
  _c.set(color); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([_c.r, _c.g, _c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g;
}
const sph = (w = 14, h = 10) => new THREE.SphereGeometry(1, w, h);
const dome = (a = PI / 2) => new THREE.SphereGeometry(1, 26, 12, 0, PI * 2, 0, a);
function tube(pts, r0, r1, seg = 14, rad = 7) { // tapered curve
  const cu = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), g = new THREE.TubeGeometry(cu, seg, 1, rad), p = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { cu.getPointAt(i / seg, c); const r = lerp(r0, r1, i / seg); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } }
  return g;
}
const merge = (list) => mergeGeometries(list);

// Neckerchief: a rolled collar whose lower edge drops to a point at the chest.
function scarfGeo() {
  const N = 48, prof = 9, P = [], C = [], T = [], a = new THREE.Color(RED), b = new THREE.Color('#fff3df'), d = new THREE.Color('#b81f26');
  for (let i = 0; i <= N; i++) {
    const th = i / N * PI * 2, sx = sin(th), cz = cos(th), front = ss(0.35, 1, cz), drop = 0.04 + 0.185 * max(0, 1 - abs(th > PI ? th - 2 * PI : th) / 0.95) ** 1.15, tilt = 0.035 * cz;
    const rx = 0.232, rz = 0.222, y0 = 0.535 - tilt;
    // [radius offset, y, colour]
    const ring = [[-0.03, 0.02, 0], [0.012, 0.038, 0], [0.045, 0.012, 0], [0.047, -0.02, 0], [0.034 + 0.03 * front, -drop * 0.55 - 0.012, 0], [0.03 + 0.055 * front, -drop, 0], [0.032 + 0.055 * front, -drop - 0.001, 1], [0.024 + 0.055 * front, -drop - 0.02, 1], [-0.03, -drop * 0.7, 2]];
    for (const [o, y, c] of ring) { P.push(sx * (rx + o), y0 + y, 0.02 + cz * (rz + o)); _c.copy(c === 0 ? a : c === 1 ? b : d); C.push(_c.r, _c.g, _c.b); }
    if (i < N) for (let j = 0; j < prof - 1; j++) { const k = i * prof + j; T.push(k, k + 1, k + prof, k + 1, k + prof + 1, k + prof); }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(T); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j < prof; j++) { const k = N * prof + j, x = n.getX(j) + n.getX(k), y = n.getY(j) + n.getY(k), z = n.getZ(j) + n.getZ(k), l = Math.hypot(x, y, z); n.setXYZ(j, x / l, y / l, z / l); n.setXYZ(k, x / l, y / l, z / l); }
  const dots = []; for (const [th, y] of [[0, -0.075], [0.28, -0.03], [-0.28, -0.03], [0.62, -0.012], [-0.62, -0.012], [1.0, 0.0], [-1.0, 0.0], [1.5, 0.0], [-1.5, 0.0], [2.05, 0], [-2.05, 0]]) {
    const f = ss(0.35, 1, cos(th)), r = 0.047 + (y < -0.05 ? 0.012 : 0) * f; dots.push(part(sph(10, 4), '#fff3df', [sin(th) * (0.232 + r), 0.535 - 0.035 * cos(th) + y, 0.02 + cos(th) * (0.222 + r)], [0, th, 0], [0.017, 0.017, 0.006]));
  }
  return merge([g, part(sph(), '#cf2628', [0, 0.56, -0.25], [0, 0, 0], [0.05, 0.042, 0.04]), ...dots]);
}
function scarfTailGeo() { // one knot tail, origin at the knot, hanging down-back; bent by rotation
  const g = new THREE.CylinderGeometry(0.018, 0.062, 0.2, 10, 3); g.translate(0, -0.1, 0); g.scale(1, 1, 0.32);
  const h = new THREE.CylinderGeometry(0.062, 0.055, 0.02, 10, 1); h.translate(0, -0.208, 0); h.scale(1, 1, 0.33);
  return merge([part(g, RED), part(h, '#fff3df')]);
}

// ---------------------------------------------------------------- costumes. Coordinates are model space; part of 'head' unless noted.
const HATS = {
  rush() { // roach-shell helmet
    const p = [part(dome(), '#8f3f1c', [0, 0.8, 0.02], [0.06, 0, 0], [0.235, 0.21, 0.27]), part(new THREE.TorusGeometry(1, 0.07, 8, 30), '#5b230e', [0, 0.803, 0.02], [PI / 2 + 0.06, 0, 0], [0.24, 0.275, 0.35]),
      part(tube([[0, 0.8, 0.3], [0, 0.94, 0.21], [0, 1.02, 0.03], [0, 0.95, -0.17], [0, 0.82, -0.25]], 0.014, 0.014, 18, 6), '#5b230e'), part(sph(16, 10), '#c4662c', [0, 0.88, 0.2], [-0.75, 0, 0], [0.13, 0.055, 0.05])];
    for (const s of [1, -1]) {
      p.push(part(tube([[s * 0.06, 0.93, 0.21], [s * 0.1, 1.12, 0.28], [s * 0.2, 1.25, 0.2], [s * 0.33, 1.27, 0.04]], 0.017, 0.008, 16, 6), '#4a1c0b'), part(sph(10, 8), '#ffb24d', [s * 0.33, 1.27, 0.04], [0, 0, 0], 0.024));
      p.push(part(tube([[s * 0.235, 0.82, 0.07], [s * 0.2, 0.92, 0.1], [s * 0.1, 1.0, 0.07], [0, 1.02, 0.05]], 0.009, 0.009, 12, 5), '#5b230e'));
    }
    return merge(p);
  },
  lash() { // gecko hood with goggly eyes and a crest
    const g = '#4cb548', l = '#a9e05c', p = [part(dome(PI * 0.52), g, [0, 0.79, 0.015], [-0.08, 0, 0], [0.25, 0.22, 0.275]), part(new THREE.TorusGeometry(1, 0.075, 8, 30), l, [0, 0.795, 0.015], [PI / 2 - 0.08, 0, 0], [0.25, 0.275, 0.35])];
    for (const s of [1, -1]) {
      p.push(part(sph(), g, [s * 0.115, 0.985, 0.14], [0, 0, 0], [0.085, 0.085, 0.08]), part(sph(), '#ffd84a', [s * 0.123, 0.995, 0.165], [0, 0, 0], [0.07, 0.07, 0.07]),
        part(sph(10, 8), '#17201a', [s * 0.13, 1.0, 0.222], [-0.2, s * 0.15, 0], [0.014, 0.044, 0.018]), part(sph(8, 6), '#ffffff', [s * 0.13 + 0.024, 1.03, 0.222], [0, 0, 0], 0.011));
      p.push(part(sph(8, 6), l, [s * 0.15, 0.93, -0.12], [0.5, 0, 0], [0.035, 0.02, 0.035]), part(sph(8, 6), l, [s * 0.075, 0.99, -0.1], [0.5, 0, 0], [0.026, 0.016, 0.026]));
    }
    for (let i = 0; i < 5; i++) { const a = -0.35 - i * 0.36; p.push(part(new THREE.ConeGeometry(0.034, 0.085 - i * 0.007, 8), '#ff9a3c', [0, 0.8 + cos(a) * 0.235, 0.015 + sin(a) * 0.29], [a, 0, 0])); }
    return merge(p);
  },
  web() { // spider beanie: a cluster of ruby eyes and eight curly legs for a pompom
    const v = '#5b4aa8', d = '#372a6e', p = [part(dome(PI * 0.52), v, [0, 0.8, 0.0], [-0.1, 0, 0], [0.24, 0.225, 0.265])];
    for (let i = 0; i < 22; i++) { const a = i / 22 * PI * 2; p.push(part(sph(6, 5), i % 2 ? '#8a7bd8' : '#7565c6', [sin(a) * 0.238, 0.822 + cos(a) * 0.027, cos(a) * 0.268], [0, a, 0], [0.036, 0.046, 0.03])); }
    for (const [x, y, z, r] of [[0.062, 0.925, 0.21, 0.052], [-0.062, 0.925, 0.21, 0.052], [0.145, 0.9, 0.175, 0.034], [-0.145, 0.9, 0.175, 0.034], [0.04, 0.99, 0.145, 0.028], [-0.04, 0.99, 0.145, 0.028]])
      p.push(part(sph(), '#e21d3d', [x, y, z], [0, 0, 0], r), part(sph(6, 5), '#ffffff', [x + r * 0.3, y + r * 0.5, z + r * 0.75], [0, 0, 0], r * 0.24));
    p.push(part(sph(), d, [0, 1.06, -0.02], [0, 0, 0], [0.075, 0.062, 0.075]));
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * PI * 2, x = sin(a), z = cos(a); p.push(part(tube([[x * 0.05, 1.07, z * 0.05 - 0.02], [x * 0.13, 1.145, z * 0.13 - 0.02], [x * 0.18, 1.07, z * 0.18 - 0.02], [x * 0.2, 1.025, z * 0.2 - 0.02]], 0.014, 0.007, 8, 4), d)); }
    return merge(p);
  },
  sting() { // flying goggles pushed up on the brow + feelers (the stinger rides on the tail tip)
    const p = [part(new THREE.TorusGeometry(1, 0.1, 6, 36), '#2f2633', [0, 0.87, 0.02], [PI / 2 - 0.12, 0, 0], [0.262, 0.262, 0.3])];
    for (const s of [1, -1]) {
      const r = [-0.32, s * 0.3, 0], o = (d) => [s * (0.105 + sin(0.3) * d), 0.915 + sin(0.32) * d, 0.255 + d * 0.9];
      p.push(part(new THREE.CylinderGeometry(0.098, 0.105, 0.07, 22), '#ffc21a', o(0), [PI / 2 - 0.32, 0, -s * 0.3]), part(new THREE.TorusGeometry(0.09, 0.018, 8, 24), '#2f2633', o(0.035), r), part(sph(18, 10), '#ff8a1f', o(0.028), r, [0.083, 0.083, 0.03]), part(sph(8, 6), '#fff1c9', o(0.052).map((v, i) => v + [0.032, 0.03, 0][i]), r, [0.02, 0.014, 0.008]));
      p.push(part(tube([[s * 0.06, 0.95, 0.12], [s * 0.09, 1.1, 0.17], [s * 0.17, 1.19, 0.15]], 0.014, 0.01, 10, 6), '#2f2633'), part(sph(10, 8), '#ffc21a', [s * 0.18, 1.2, 0.147], [0, 0, 0], 0.036));
    }
    return merge(p);
  },
  ember() { // a whole chilli pepper, worn with pride
    const p = [part(tube([[0, 0.86, 0.0], [0, 0.98, -0.005], [0.005, 1.1, -0.02], [0.03, 1.22, -0.06], [0.09, 1.315, -0.12]], 0.2, 0.022, 26, 20), '#e9281c'), part(sph(20, 8), '#e9281c', [0, 0.865, 0], [0, 0, 0], [0.2, 0.06, 0.2])];
    for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; p.push(part(sph(12, 8), i % 2 ? '#58b23c' : '#479c33', [sin(a) * 0.17, 0.862, cos(a) * 0.185], [0.35, a, 0], [0.1, 0.026, 0.1])); }
    p.push(part(sph(8, 6), '#ffd9c9', [0.085, 1.04, 0.13], [-0.2, 0.55, 0.12], [0.016, 0.055, 0.008]));
    return merge(p);
  },
  stink() { // floppy leaf cap: a serrated leaf draped over the head, tip curling up over the brow
    const g = sph(36, 18), q = g.attributes.position, col = []; const A = new THREE.Color('#9cc43a'), D = new THREE.Color('#6c8f28'), H = (r, a) => 1.0 - r * r * 1.55 + 0.05 * ss(0.2, 0.42, r) * max(0, cos(a)) ** 8;
    for (let i = 0; i < q.count; i++) {
      let x = q.getX(i), y = q.getY(i), z = q.getZ(i); const r = Math.hypot(x, z), a = Math.atan2(x, z), R = r * 0.285 * (1 + 0.34 * max(0, cos(a)) ** 5 + 0.045 * cos(a * 9) * r);
      q.setXYZ(i, sin(a) * R, H(R, a) + y * 0.03, cos(a) * R); _c.copy(D).lerp(A, ss(-0.5, 0.4, y)); col.push(_c.r, _c.g, _c.b);
    }
    g.computeVertexNormals(); const leaf = part(g, '#fff'); leaf.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const p = [leaf];
    const vein = (a, r0, r1, t) => { const L = []; for (let i = 0; i <= 5; i++) { const r = lerp(r0, r1, i / 5), b = a * (0.55 + 0.45 * i / 5); L.push([sin(b) * r, H(r, b) + 0.026, cos(b) * r]); } p.push(part(tube(L, t, t * 0.4, 9, 5), '#d9ec86')); };
    vein(0, 0.0, 0.34, 0.012); vein(PI, 0, 0.25, 0.012); for (const s of [1, -1]) { vein(s * 0.8, 0.03, 0.25, 0.008); vein(s * 1.6, 0.03, 0.25, 0.008); vein(s * 2.4, 0.03, 0.24, 0.008); }
    p.push(part(tube([[0, 0.98, 0], [0.0, 1.09, -0.02], [0.05, 1.17, -0.02], [0.11, 1.15, 0], [0.09, 1.1, 0.01]], 0.026, 0.013, 14, 7), '#6b7f2a'), part(sph(12, 8), '#b05fc4', [-0.075, 1.02, 0.08], [0, 0, 0], 0.042), part(sph(12, 8), '#cf82e0', [-0.125, 1.0, 0.03], [0, 0, 0], 0.032));
    return merge(p).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0.86, 0.02).multiply(new THREE.Matrix4().makeRotationX(-0.16)).multiply(new THREE.Matrix4().makeTranslation(0, -0.86, 0)));
  },
};
const HAT_GLOSS = { rush: 0.25, lash: 0.5, web: 0.75, sting: 0.3, ember: 0.28, stink: 0.6 };
const FUR_TINT = { rush: '#b0602f', lash: '#4fae3e', web: '#7f66dc', sting: '#f2a81a', ember: '#e2502c', stink: '#8aae2c' };

const stingerGeo = () => merge([part(sph(), '#ffc21a', [0, 0, 0.0], [0, 0, 0], [0.075, 0.075, 0.07]), part(sph(), '#2f2633', [0, 0, -0.045], [0, 0, 0], [0.079, 0.079, 0.036]), part(sph(), '#ffc21a', [0, 0, -0.085], [0, 0, 0], [0.069, 0.069, 0.045]), part(sph(), '#2f2633', [0, 0, -0.12], [0, 0, 0], [0.053, 0.053, 0.032]), part(new THREE.ConeGeometry(0.036, 0.15, 10), '#fff0c8', [0, 0, -0.2], [-PI / 2, 0, 0])]);
const flameGeo = () => {
  const g = part(new THREE.LatheGeometry([[0.001, 0], [0.62, 0.06], [0.95, 0.2], [1, 0.33], [0.82, 0.5], [0.52, 0.68], [0.24, 0.85], [0.001, 1]].map(([x, y]) => new THREE.Vector2(x * 0.09, y * 0.27)), 14), '#fff'), p = g.attributes.position, c = g.attributes.color, S = ['#fff6bf', '#ffd23a', '#ff8a1c', '#f2400f'].map((q) => new THREE.Color(q));
  for (let i = 0; i < p.count; i++) { const y = clamp(p.getY(i) / 0.27) ** 0.8 * 2.99, k = floor(y); _c.copy(S[k]).lerp(S[min(3, k + 1)], y - k); c.setXYZ(i, _c.r, _c.g, _c.b); } return g;
};
const whiskerGeo = () => { const p = []; for (const s of [1, -1]) for (let i = 0; i < 3; i++) p.push(part(tube([[s * 0.095, 0.625 - i * 0.022, 0.41 - i * 0.012], [s * 0.2, 0.645 - i * 0.035, 0.43 - i * 0.01], [s * 0.31, 0.655 - i * 0.06, 0.39 - i * 0.01]], 0.0055, 0.002, 8, 4), '#4a4568')); return merge(p); };
const noseGeo = () => merge([part(sph(16, 12), '#ff6f86', [0, 0.69, 0.508], [0.1, 0, 0], [0.05, 0.038, 0.036]), part(sph(8, 6), '#ffd5da', [0.014, 0.711, 0.53], [0, 0, 0], [0.013, 0.008, 0.007])]);
const teethGeo = () => { const p = []; for (const s of [1, -1]) { const g = new THREE.CapsuleGeometry(0.0215, 0.03, 4, 10); g.scale(1, 1, 0.55); p.push(part(g, '#fffbea', [s * 0.0215, -0.018, 0], [0, 0, s * 0.03])); } return merge(p); };
const browGeo = () => { const g = part(new THREE.SphereGeometry(1, 12, 8), DARK, [0, 0, 0], [0, 0, 0], [0.052, 0.0165, 0.014]), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.05; p.setY(i, p.getY(i) - x * x * 0.013); p.setZ(i, p.getZ(i) - x * x * 0.01); } return g; };

// ---------------------------------------------------------------- eyes
const EYE = { p: [0.145, 0.76, 0.222], r: [0.095, 0.118, 0.074], rot: [-0.14, 0.52, -0.05] };
function eyeGeo() {
  const L = [];
  for (const s of [1, -1]) {
    const g = new THREE.SphereGeometry(1, 22, 14), p = g.attributes.position, a = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) a.set([p.getX(i), p.getY(i), p.getZ(i), s], i * 4);
    g.applyMatrix4(M4.compose(new THREE.Vector3(s * EYE.p[0], EYE.p[1], EYE.p[2]), Q4.setFromEuler(E3.set(EYE.rot[0], s * EYE.rot[1], s * EYE.rot[2])), new THREE.Vector3(...EYE.r)));
    g.setAttribute('aEye', new THREE.BufferAttribute(a, 4)); g.deleteAttribute('uv'); L.push(g);
  }
  return merge(L).translate(-RIG.head.p[0], -RIG.head.p[1], -RIG.head.p[2]);
}
const TINT_GLSL = 'uniform vec4 uTint; uniform float uGold; vec3 tintFur(vec3 c, float m){ float l = dot(c, vec3(.25,.6,.15)); vec3 t = mix(c, uTint.rgb * (l * 3.1), uTint.a * m); return mix(t, vec3(1.0,.62,.13) * (.35 + l * 1.5), uGold * max(m, .72)); }\n';
function patch(mat, key, fn) { const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey(); mat.onBeforeCompile = (sh) => { prev(sh); fn(sh); }; mat.customProgramCacheKey = () => pk + key; return mat; }

function eyeMat(U) {
  return patch(charMat({ vertexColors: false, roughness: 0.12, rim: 0.12, color: '#ffffff' }), '_pipEye', (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aEye; varying vec4 vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = aEye;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vEye; uniform vec4 uLidA; uniform vec4 uLidB; uniform vec4 uGaze; uniform vec3 uLidC; ${TINT_GLSL}`)
      .replace('#include <color_fragment>', `
      vec3 e = normalize(vEye.xyz); float sd = vEye.w, ox = e.x * sd; // ox: + = outer corner
      float aa = fwidth(e.y) + 1e-4;
      // uLidA: upper, lower, angle, curve(+happy arc, -sleepy)   uLidB: squint, wink(+L -R), dizzy
      float wk = uLidB.y * sd > 0. ? abs(uLidB.y) : 0.; float up = max(uLidA.x, wk), lo = max(uLidA.y, wk);
      float cv = uLidA.w, mid = mix(-.12 - .0 * cv, .28, max(cv, 0.)) - cv * .62 * e.x * e.x - max(-cv, 0.) * .22;
      float yU = mix(1.12, mid, up) + uLidA.z * ox * smoothstep(0., .12, up + abs(uLidA.z)) * (1. - lo * up), yL = mix(-1.12, mid - .02, lo) + .25 * lo * (1. - up) * -e.x * e.x;
      vec2 c = uGaze.xy + vec2(-sd * .16, .0); vec2 pd = (e.xy - c) * vec2(1., .92); float d = length(pd), pr = uGaze.z;
      float ap = fwidth(d) + 1e-4;
      vec3 white = mix(vec3(1.), vec3(.74,.8,.95), smoothstep(.15, .95, e.y) * .75);
      vec3 iris = mix(vec3(.62,.23,.05), vec3(.16,.045,.02), smoothstep(-.55, .45, pd.y));
      vec3 ec = mix(white, vec3(.05,.02,.025), 1. - smoothstep(pr + .13 - ap, pr + .13 + ap, d)); ec = mix(ec, iris, 1. - smoothstep(pr + .075 - ap, pr + .075 + ap, d));
      ec = mix(ec, vec3(.012,.008,.016), 1. - smoothstep(pr - ap - .05, pr + ap + .02, d));
      float spi = atan(e.y, e.x) * sd + length(e.xy) * 13. - uGaze.w; ec = mix(ec, mix(vec3(1.), vec3(.05,.03,.07), smoothstep(-.25, .25, sin(spi))), uLidB.z);
      float hl = max(1. - smoothstep(.17 - ap, .17 + ap, length((e.xy - c - vec2(.2, .3)) * vec2(1., .85))), 1. - smoothstep(.085 - ap, .085 + ap, length(e.xy - c - vec2(-.22, -.24)))) * (1. - uLidB.z);
      float lid = max(smoothstep(yU - aa, yU + aa, e.y), 1. - smoothstep(yL - aa, yL + aa, e.y));
      float shut = up * lo, line = max((1. - smoothstep(.055, .055 + aa * 2., abs(e.y - yU))) * smoothstep(.02, .1, up + abs(uLidA.z)), (1. - smoothstep(.04, .04 + aa * 2., abs(e.y - yL))) * smoothstep(.05, .15, lo));
      line = max(line, (1. - smoothstep(.1, .1 + aa * 2., abs(e.y - mid))) * smoothstep(.8, 1., shut) * step(abs(e.x), .86));
      float sq = uLidB.x, vee = 1. - smoothstep(.1, .1 + aa * 2., abs(abs(e.y) - .42 * (ox + .62))); vee *= step(-.74, ox) * step(ox, .62);
      lid = mix(lid, 1., step(.5, sq)); line = mix(line, vee, step(.5, sq));
      vec3 lc = tintFur(uLidC, 1.); lc *= .96 + .08 * e.y; vec3 ink = vec3(.028,.022,.05);
      float edge = smoothstep(.12, .3, e.z);
      ec *= 1. - .35 * smoothstep(.28, .0, yU - e.y) * smoothstep(.0, .2, up); // lid shadow
      diffuseColor.rgb = mix(mix(ink, ec, edge), lc, lid); diffuseColor.rgb = mix(diffuseColor.rgb, ink, line);
      float skinny = max(lid, line);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .75, skinny);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.15) * hl * edge * (1. - skinny) + ec * .12 * (1. - skinny);');
  });
}
/** Cuts the mouth opening out of whatever is drawn with this material (uMouthM: object space → mouth space). */
function hole(sh, chunk) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMth; uniform mat4 uMouthM;').replace(`#include <${chunk}>`, `#include <${chunk}>\nvMth = (uMouthM * vec4(transformed, 1.)).xyz;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMth; uniform vec4 uMouth; uniform vec2 uMouth2;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { vec3 m = vMth; float nx = m.x / uMouth.x; m.y -= uMouth.z * (nx * nx - .4); m.z += uMouth.w * m.x * m.x; m.y /= uMouth.y * (m.y > 0. ? uMouth2.x : 1.);
        if (nx * nx + m.y * m.y < 1. && m.z < .035 && m.z > -.3) discard; }`);
}
function bodyMat(U) {
  return patch(charMat({ roughness: 0.8, rim: 0.42, sheen: 0.12, sheenColor: '#cdd6ff' }), '_pipBody', (sh) => {
    Object.assign(sh.uniforms, U); hole(sh, 'skinning_vertex');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFur; varying float vFur;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFur = aFur;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vFur; ${TINT_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = tintFur(diffuseColor.rgb, vFur);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .28, uGold);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .55, uGold);');
  });
}

// ---------------------------------------------------------------- mouth: a morphing funnel
const MN = 32, MR = 11;
// per row: [radial factor, lip offset, z (lip units), depth factor, colour]
const MROW = [[1, 1.0, -9, 0, 0], [1, 1.4, -5, 0, 0], [1, 1.7, -2, 0, 0], [1, 1.75, -0.2, 0, 0], [1, 1.05, 0.85, 0, 0], [1, 0.2, 0.55, 0, 1], [1, -0.15, -0.4, 0, 2], [0.97, 0, -0.5, -0.25, 3], [0.88, 0, 0, -0.6, 4], [0.55, 0, 0, -0.92, 5], [0, 0, 0, -1, 5]];
const MCOL = [CREAM, '#f0c3b4', '#a3283c', '#7d1630', '#560d24', '#2c0615'];
function mouthGeo() {
  const g = new THREE.BufferGeometry(), n = MN * MR, col = new Float32Array(n * 3), T = [];
  for (let j = 0; j < MR; j++) for (let i = 0; i < MN; i++) { _c.set(MCOL[MROW[j][4]]); col.set([_c.r, _c.g, _c.b], (j * MN + i) * 3); if (j < MR - 1) { const a = j * MN + i, b = j * MN + (i + 1) % MN; T.push(a, b, a + MN, b, b + MN, a + MN); } }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(T);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); return g;
}
function shapeMouth(g, w, h, bend, curv, dee, depth, lip, funnel) {
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  for (let j = 0; j < MR; j++) {
    const R = MROW[j], f = j < 3 ? lerp(1, j === 2 ? 1.05 : j === 1 ? 1.0 : 0.7, funnel) : R[0], back = j === 0 ? lerp(1, 1.5, funnel) : j === 1 ? lerp(1, 1.25, funnel) : 1;
    for (let i = 0; i < MN; i++) {
      const a = i / MN * PI * 2, c = cos(a), s = sin(a), hh = s > 0 ? h * dee : h;
      const x = c * w * f + c * R[1] * lip, y = s * hh * f + s * R[1] * lip, nx = clamp(x / w, -1.15, 1.15), k = (j * MN + i) * 3;
      P[k] = x; P[k + 1] = y + bend * (nx * nx - 0.4); P[k + 2] = R[2] * lip * back + R[3] * depth - curv * x * x;
    }
  }
  for (let j = 0; j < MR; j++) for (let i = 0; i < MN; i++) { // grid normals
    const a = (min(j + 1, MR - 1) * MN + i) * 3, b = (max(j - 1, 0) * MN + i) * 3, c = (j * MN + (i + 1) % MN) * 3, d = (j * MN + (i + MN - 1) % MN) * 3, k = (j * MN + i) * 3;
    const ux = P[c] - P[d], uy = P[c + 1] - P[d + 1], uz = P[c + 2] - P[d + 2], vx = P[a] - P[b], vy = P[a + 1] - P[b + 1], vz = P[a + 2] - P[b + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = sqrt(x * x + y * y + z * z);
    if (l < 1e-9) { x = 0; y = 0; z = 1; } else { x /= l; y /= l; z /= l; } N[k] = x; N[k + 1] = y; N[k + 2] = z;
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
}

// ---------------------------------------------------------------- pose space. Every anim writes targets; channels chase them.
// Hands are given as an offset from the shoulder (x = outwards, y = up, z = forwards), feet as offsets from rest.
const DEF = {
  x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, hy: 0, hx: 0, hw: 0, hz: 0, cx: 0, cw: 0, cz: 0, nx: 0, nw: 0, nz: 0,
  lx: 0.1, ly: -0.13, lz: 0.09, rx: 0.1, ry: -0.13, rz: 0.09, as: 1,
  fx: 0, fy: 0, fz: 0, fp: 0, gx: 0, gy: 0, gz: 0, gp: 0,
  ep: 0, es: 0, el: 0, er: 0,
  gape: 0, mw: 0.088, mh: 0.007, mb: 0.034, md: 1, mx: 0, teeth: 1, lick: 0,
  lu: 0, ll: 0, la: 0, lc: 0, wink: 0, dz: 0, ex: 0, ey: 0, pup: 0.5, bh: 0, ba: 0,
  ck: 0, suck: 0, pf: 0, bl: 0, sq: 0, sniff: 0,
  tb: -0.18, tc: 0.16, tt: 0.3, tw: 0, ts: 0.12, tf: 2.2, tl: 1, hang: 0,
};
const KEYS = Object.keys(DEF);
const SNAP = { px: 1, py: 1, pz: 1 }; // follow fast even right after an anim change
const ONE = { spit: 0.3, swallow: 0.6, dodge: 0.45, hurt: 0.5, attack_rush: 0.5, attack_lash: 0.4, attack_web: 0.35, attack_sting: 0.25, attack_stink: 0.5 };
const hands = (T, x, y, z) => { T.lx = T.rx = x; T.ly = T.ry = y; T.lz = T.rz = z; };
const smile = (T, a = 1) => { T.mw = 0.095; T.mh = 0.05 * a + 0.007; T.mb = 0.04; T.md = 0.35; };
const grit = (T) => { T.mw = 0.085; T.mh = 0.02; T.mb = -0.02; };
const angry = (T, a = 1) => { T.lu = 0.24 * a; T.la = 0.4 * a; T.ba = 0.45 * a; T.bh = -0.02 * a; };
const happy = (T) => { T.lu = T.ll = 1; T.lc = 1; T.bh = 0.03; };

const ANIMS = {
  idle(T, c) {
    const b = sin(c.st * 2.6), loop = c.st % 9, n = floor(c.st / 9);
    T.sq = b * 0.018; T.hy = b * 0.004; T.cx = -b * 0.02; T.ly += b * 0.012; T.ry += b * 0.012; T.hz = sin(c.st * 1.3) * 0.02;
    const look = bump(1.5, 1.8, 3.6, loop) * (hash(n) > 0.5 ? 1 : -1) - bump(3.7, 3.95, 5.4, loop) * (hash(n) > 0.5 ? 1 : -1) * 0.8;
    T.nw = look * 0.5; T.ex = look * 0.22; T.nz = -look * 0.1; T.nx = -0.05 - abs(look) * 0.05; T.el = max(0, look) * 0.35; T.er = max(0, -look) * 0.35;
    const sn = bump(6.0, 6.4, 8.2, loop); T.sniff = 0.25 + sn; T.nx -= sn * 0.28; T.ep -= sn * 0.15; T.hy += sn * 0.02; if (sn > 0.3) { T.lu = 0.3; T.ey = 0.1; T.mb = 0.045; hands(T, 0.045, -0.06, 0.17); }
    T.tb = -0.1; T.tc = 0.2; T.tt = 0.32; T.ts = 0.16; T.tf = 1.9;
  },
  run(T, c, s) {
    const v = clamp(s.speed ?? 1), a = c.phase, S = sin(a), C = cos(a), k = 0.35 + 0.65 * v;
    T.fz = S * 0.27 * k; T.gz = -S * 0.27 * k; T.fy = max(0, C) * 0.17 * k; T.gy = max(0, -C) * 0.17 * k; T.fp = -S * 0.55 * k + max(0, C) * 0.7 * k; T.gp = S * 0.55 * k + max(0, -C) * 0.7 * k;
    T.y = abs(C) * 0.1 * k; T.hy = 0.035 * k; T.sq = (abs(C) - 0.55) * 0.16 * k;
    T.hx = 0.27 * v; T.hz = S * 0.09 * k; T.hw = -S * 0.16 * k; T.cw = S * 0.22 * k; T.nw = -S * 0.06; T.nx = -0.2 * v; T.nz = -S * 0.05 * k;
    T.lx = 0.12; T.lz = 0.02 - S * 0.16 * k; T.ly = -0.07 + 0.05 * max(0, -S); T.rx = 0.12; T.rz = 0.02 + S * 0.16 * k; T.ry = -0.07 + 0.05 * max(0, S);
    T.ep = 0.28 * v + abs(C) * 0.12 * k; T.es = 0.1 * v; T.tb = 0.12 * v; T.tc = 0.1; T.tt = 0.12 + 0.06 * S; T.ts = 0.22; T.tf = 9 * k; T.tw = S * 0.05;
    if (v > 0.6) { smile(T, 0.75); T.ba = 0.18; T.lu = 0.05; }
  },
  jump(T, c, s) {
    const k = ss(0, 0.12, c.st); T.sq = 0.2 * (1 - ss(0.05, 0.45, c.st)); T.hx = 0.1; T.nx = -0.32; hands(T, 0.15, 0.13 * k, 0.05); T.rz = 0.1; T.rx = 0.1; T.ry = 0.17;
    T.fy = 0.07; T.fz = 0.07; T.fp = 0.3; T.gy = -0.03; T.gz = -0.12; T.gp = 0.9; T.ep = 0.35; T.es = 0.15; smile(T); T.bh = 0.03; T.ey = 0.18; T.pup = 0.53; T.tb = -0.5; T.tc = 0.06; T.tt = 0.12; T.ts = 0.1;
  },
  fall(T, c) {
    const f = c.time * 26; T.sq = 0.08; T.hx = 0.06; T.nx = 0.12; hands(T, 0.17, 0.1, 0.0); T.ly += sin(f) * 0.07; T.ry += sin(f + 2.2) * 0.07; T.fy = -0.02; T.gy = -0.02; T.fx = 0.035; T.gx = 0.035; T.fz = 0.04 + sin(f * 0.7) * 0.05; T.gz = 0.04 - sin(f * 0.7) * 0.05; T.fp = T.gp = -0.25;
    T.ep = -0.42; T.es = -0.18; T.ey = -0.2; T.pup = 0.42; T.bh = 0.045; T.mw = 0.045; T.mh = 0.032; T.mb = 0; T.tb = 0.55; T.tc = 0.12; T.tt = 0.1; T.ts = 0.14; T.tf = 9;
  },
  puff(T, c, s) {
    const f = c.time * 9; T.pf = max(s.puff ?? 0, 0.8) + 0.05 * sin(f); T.ck = 0.75; T.nx = -0.1; T.hz = sin(c.time * 3.1) * 0.07; hands(T, 0.17, 0.02 + sin(f) * 0.08, 0.03); T.fx = T.gx = 0.05; T.fy = T.gy = -0.01 + 0.02 * sin(f + 1); T.fz = 0.05 + 0.03 * sin(f * 0.5); T.gz = 0.05 - 0.03 * sin(f * 0.5); T.fp = T.gp = -0.35;
    T.mw = 0.028; T.mh = 0.02; T.mb = 0; T.mx = 0.012; T.pup = 0.46; T.bh = 0.04; T.ba = -0.15; T.ey = 0.1; T.ep = 0.12; T.es = 0.35 + 0.1 * sin(f); T.tb = -0.35; T.tc = -0.02; T.tt = 0.28; T.ts = 0.16; T.tf = 5;
  },
  inhale(T, c, s) {
    const g = clamp(s.inhale ?? 1), j = sin(c.time * 60) * 0.012 * g; T.gape = max(0.15, g); T.suck = g; T.sq = 0.03 + sin(c.time * 22) * 0.02; T.hx = 0.1 * g + j; T.nx = -0.1 * g; T.nz = j; T.x = j * 0.4; T.z = 0.03 * g;
    hands(T, 0.155, -0.02, -0.09); T.ly += j * 3; T.ry -= j * 3; T.fx = T.gx = 0.05; T.fz = 0.09; T.gz = -0.06;
    T.lu = 0.05; T.la = 0.2; T.ba = 0.38; T.bh = 0.035; T.pup = 0.44; T.ep = -0.42; T.es = -0.1; T.tb = -0.05; T.tc = 0.02; T.tt = 0.04; T.ts = 0.07; T.tf = 26;
  },
  full(T, c, s) {
    const v = clamp(s.speed ?? 0), a = c.phase * 0.72, S = sin(a); T.ck = 1; T.bl = 0.35; T.nx = -0.1; T.sq = -0.035 + sin(c.time * 3) * 0.015;
    if (v > 0.05) { T.pz = S * 0.13; T.hw = S * 0.14; T.fy = max(0, S) * 0.1; T.gy = max(0, -S) * 0.1; T.fz = cos(a) * 0.1; T.gz = -cos(a) * 0.1; T.fp = max(0, S) * -0.3; T.gp = max(0, -S) * -0.3; T.y = abs(S) * 0.03; T.nz = -S * 0.1; }
    hands(T, 0.075, 0.03, 0.13); T.fx = T.gx = 0.025; T.mw = 0.032; T.mh = 0.008; T.mb = -0.012; T.pup = 0.46; T.ba = -0.25; T.bh = 0.045; T.ey = 0.06; T.ep = 0.18; T.es = 0.3; T.tb = -0.1; T.tc = 0.12; T.tt = 0.4; T.ts = 0.18; T.tf = 4;
  },
  spit(T, c, s, t) {
    const w = 1 - ss(0.12, 0.3, t), o = bump(0.12, 0.32, 1, t); T.ck = w * 1.15; T.hx = -0.22 * w + 0.3 * o; T.nx = -0.15 * w + 0.05 * o; T.sq = -0.12 * w + 0.1 * o; T.z = 0.1 * o; T.gape = o * 0.62; T.mx = 0.03 * o; T.mw = 0.05; T.mh = 0.03; T.mb = 0;
    hands(T, 0.12, -0.02, -0.12 * o + 0.08 * w); T.lu = T.ll = w > 0.5 ? 0.85 : 0; angry(T, 0.8 * (1 - w)); if (w > 0.5) T.lu = T.ll = 1; T.ep = 0.5 * o - 0.2 * w; T.fz = 0.1; T.gz = -0.09; T.tb = 0.35 * o; T.tc = 0.05; T.tt = 0.05;
  },
  swallow(T, c, s, t) {
    const up = bump(0, 0.22, 0.5, t), gulp = bump(0.3, 0.5, 0.95, t), after = ss(0.6, 0.78, t); T.ck = 1.1 * (1 - ss(0.25, 0.42, t)); T.nx = -0.5 * up + 0.2 * gulp; T.bl = 1.15 * bump(0.32, 0.5, 1.3, t); T.sq = 0.17 * up - 0.18 * gulp; T.hy = -0.01;
    hands(T, 0.05, -0.12, 0.17); T.lu = T.ll = 1; T.lc = after > 0.5 ? 1 : 0; T.mw = 0.05; T.mh = 0.008; T.mb = 0.01; if (after > 0) { smile(T, 0.9 * after); T.lick = after; } T.ep = 0.25 * up - 0.2 * gulp; T.es = 0.2 * gulp; T.fx = T.gx = 0.03; T.tc = 0.2; T.tt = 0.45 * gulp + 0.2; T.nz = after * 0.14;
  },
  dodge(T, c, s, t) {
    const a = ss(0.04, 0.88, t); T.px = a * PI * 2; const k = bump(0, 0.22, 1, t); T.y = -0.1 * k + 0.13 * sin(t * PI); T.hx = 0.3 * k; T.cx = 0.5 * k; T.nx = 0.75 * k; T.bl = 0.2 * k; hands(T, 0.02, -0.1, 0.17); T.fy = T.gy = 0.2 * k; T.fz = T.gz = 0.12 * k; T.ep = 0.8 * k; T.sq = -0.06 * k;
    T.lu = T.ll = 0.96; T.mb = 0.02; T.tb = -0.35 * k; T.tc = lerp(0.1, -0.42, k); T.tt = lerp(0.2, -0.42, k); T.ts = 0; if (t > 0.86) { T.lu = T.ll = 0; T.sq = -0.1; }
  },
  hurt(T, c, s, t) {
    const k = 1 - ss(0.55, 1, t), j = sin(t * 34) * k; T.hx = -0.42 * k; T.nx = 0.25 * k; T.nz = j * 0.16; T.sq = 0.1 * j; T.y = 0.05 * k; hands(T, 0.17, 0.09, 0.05); T.fy = T.gy = 0.07 * k; T.fz = T.gz = 0.13 * k; T.fx = T.gx = 0.05; T.fp = T.gp = -0.6 * k; T.wink = 0; T.squ = 1;
    T.mw = 0.085; T.mh = 0.05; T.mb = -0.035; T.md = 0.9; T.ep = 0.55 * k; T.es = 0.45 * k; T.ba = -0.4; T.tb = 0.5; T.tc = 0.3 * j; T.tt = -0.4 * j; T.ts = 0.1;
  },
  caught(T, c) {
    const q = c.time, kick = sin(q * 17), burst = 0.45 + 0.55 * ss(-0.2, 0.5, sin(q * 1.9)); T.hang = 1; T.px = 1.42; T.pz = sin(q * 3.1) * 0.16; T.py = sin(q * 1.7) * 0.16; T.hw = sin(q * 8.5) * 0.24 * burst; T.cw = -sin(q * 8.5 + 0.6) * 0.3 * burst; T.cx = -0.25; T.nx = -0.95; T.nz = sin(q * 8.5) * 0.12 * burst;
    T.lx = 0.13; T.ly = 0.12 + kick * 0.09 * burst; T.lz = 0.1 + cos(q * 17) * 0.08 * burst; T.rx = 0.13; T.ry = 0.12 - kick * 0.09 * burst; T.rz = 0.1 - cos(q * 17) * 0.08 * burst;
    T.fz = 0.06 + kick * 0.11 * burst; T.gz = 0.06 - kick * 0.11 * burst; T.fy = 0.03 + cos(q * 17) * 0.06 * burst; T.gy = 0.03 - cos(q * 17) * 0.06 * burst; T.fp = kick * 0.6; T.gp = -kick * 0.6;
    T.sq = 0.07; T.mw = 0.075; T.mh = 0.05; T.mb = -0.03; T.md = 0.8; T.ba = -0.55; T.bh = 0.05; T.pup = 0.36; T.la = -0.28; T.lu = 0.1; T.ex = sin(q * 2.3) * 0.2; T.ep = 0.25; T.es = 0.35; T.tb = 0; T.tc = 0; T.tt = 0; T.ts = 0.035; T.tf = 6;
  },
  nest(T, c) {
    const q = c.time * 15, S = sin(q); T.hx = 0.5; T.y = 0.015 + abs(S) * 0.012; T.hz = sin(q * 0.5) * 0.17; T.hw = sin(q * 0.5) * 0.24; T.cw = -sin(q * 0.5) * 0.2; T.cx = 0.12; T.nx = -0.25; T.nw = S * 0.05; T.lx = 0.05; T.rx = 0.05; T.ly = -0.13 + S * 0.09; T.ry = -0.13 - S * 0.09; T.lz = 0.16 + cos(q) * 0.08; T.rz = 0.16 - cos(q) * 0.08; T.as = 1.15;
    T.fz = T.gz = -0.06; T.fx = T.gx = 0.05; T.sq = -0.03 + S * 0.025; happy(T); smile(T, 0.7); T.lick = 0.8; T.ep = 0.15 + S * 0.08; T.tb = 0.5; T.tc = 0.16; T.tt = 0.26; T.ts = 0.42; T.tf = 13;
  },
  victory(T, c) {
    const q = c.st, sp = ss(0.12, 0.62, q); T.py = sp * PI * 2; const hop = q < 0.75 ? sin(clamp((q - 0.1) / 0.6) * PI) * 0.42 : abs(sin((q - 0.75) * 7)) * 0.11, land = q > 0.75 ? abs(cos((q - 0.75) * 7)) : 0;
    T.y = hop; T.sq = q < 0.1 ? -0.25 : q < 0.72 ? 0.12 : 0.05 - land * 0.14; const w = sin(q * 7);
    hands(T, 0.13, 0.17, 0.05); if (q > 0.75) { T.hz = w * 0.09; T.nz = -w * 0.13; T.lx = 0.12 + w * 0.03; T.rx = 0.12 - w * 0.03; T.ly += w * 0.02; T.ry -= w * 0.02; } T.fx = T.gx = 0.04; T.fp = T.gp = hop > 0.12 ? 0.5 : 0; T.fy = T.gy = hop > 0.12 ? 0.04 : 0; T.nx = -0.24; happy(T); smile(T, 1.35); T.mw = 0.105; T.ep = -0.12 + land * 0.15; T.tb = 0.3; T.tc = 0.2; T.tt = 0.36; T.ts = 0.24; T.tf = 7;
  },
  sleep(T, c) {
    const b = sin(c.st * 1.7); T.hy = -0.095; T.hx = 0.24; T.cx = 0.1; T.nx = 0.18; T.nz = 0.2; T.sq = -0.05 + b * 0.045; T.bl = 0.12 + b * 0.12; T.lu = T.ll = 1; T.lc = -0.8; T.bh = -0.01; T.ba = -0.1; hands(T, 0.02, -0.09, 0.19); T.fx = T.gx = 0.06; T.fz = T.gz = 0.07; T.mb = 0.022; T.mw = 0.04; T.mh = 0.012 + max(0, b) * 0.012; T.ep = 0.35 + b * 0.03; T.es = 0.35;
    T.tb = -0.32; T.tc = 0.05; T.tt = 0.03; T.tw = 0.4; T.ts = 0.015; T.tf = 1.2;
  },
  attack_rush(T, c, s, t) {
    const w = 1 - ss(0.0, 0.14, t), k = ss(0.05, 0.2, t) * (1 - ss(0.85, 1, t)), a = c.time * 42; T.hx = -0.2 * w + 0.72 * k; T.nx = 0.0 - 0.18 * k; T.y = 0.06 * k; T.sq = -0.16 * w; T.z = -0.06 * w + 0.05 * k; T.fz = sin(a) * 0.2 * k; T.gz = -T.fz; T.fy = 0.05 * k + max(0, cos(a)) * 0.11 * k; T.gy = 0.05 * k + max(0, -cos(a)) * 0.11 * k; T.fp = sin(a) * 0.9; T.gp = -sin(a) * 0.9;
    hands(T, 0.11, 0.0, -0.13); T.ep = 0.95 * k; T.es = 0.3; angry(T, 1.1); grit(T); T.tb = 0.05 - 0.4 * k; T.tc = 0.02; T.tt = 0.03; T.ts = 0.1; T.tf = 24; T.hz = sin(a * 0.5) * 0.05 * k;
  },
  attack_lash(T, c, s, t) {
    const w = 1 - ss(0.05, 0.2, t), o = bump(0.08, 0.28, 1, t); T.hx = -0.16 * w + 0.22 * o; T.nx = -0.12; T.py = ss(0.12, 0.8, t) * PI * 2; T.gape = 0.3 * o + 0.05; T.sq = -0.08 * w + 0.08 * o; T.fx = T.gx = 0.05; hands(T, 0.17, 0.0, -0.03); T.lu = 0.1; T.la = 0.25; T.ba = 0.3; T.bh = 0.02; T.ep = 0.3; T.es = 0.3 * o; T.tb = 0.1; T.tc = 0.05; T.tt = 0.1; T.tw = -0.12; T.lick = 1;
  },
  attack_web(T, c, s, t) {
    const w = 1 - ss(0.08, 0.26, t), o = bump(0.1, 0.3, 1.05, t); T.hx = -0.18 * w + 0.16 * o; T.z = 0.07 * o; T.sq = -0.08 * w + 0.07 * o; hands(T, lerp(0.02, 0.08, o), lerp(-0.03, 0.05, o), lerp(0.06, 0.2, o)); T.as = 1 + 0.25 * o; T.nx = -0.1; T.nz = 0.08 * o; T.fz = 0.11; T.gz = -0.1; angry(T, 0.7); smile(T, 0.7 * o); T.ep = 0.35 * o - 0.1; T.tb = 0.2; T.tt = 0.35;
  },
  attack_sting(T, c, s, t) { // scorpion! the tail whips over his head and jabs
    const o = bump(0, 0.3, 1.1, t); T.hx = 0.34 + 0.08 * o; T.nx = -0.32; T.hy = -0.03; T.sq = -0.05 + 0.08 * o; hands(T, 0.13, -0.09, 0.12); T.fx = T.gx = 0.055; T.fz = 0.07; T.gz = -0.05; angry(T, 0.9); smile(T, 0.5); T.ep = 0.55; T.es = 0.35; T.tb = lerp(0.95, 1.1, o); T.tc = lerp(0.42, 0.3, o); T.tt = lerp(0.36, 0.22, o); T.ts = 0.01; T.tl = 1.22 + 0.12 * o; T.z = 0.05 * o;
  },
  attack_ember(T, c) {
    const j = sin(c.time * 55), r = ss(0, 0.12, c.st); T.hx = 0.2 * r - 0.1 * (1 - r) + j * 0.01; T.nx = -0.14 + j * 0.012; T.gape = 0.5 * r + 0.03 * j; T.mx = 0.02; T.sq = 0.04 + j * 0.012; T.ck = 0.25 + 0.08 * j; hands(T, 0.14, -0.04, -0.1); T.fz = 0.11; T.gz = -0.1; T.fx = T.gx = 0.035; angry(T, 1); T.lu = 0.2; T.ep = 0.5 + 0.06 * j; T.es = 0.12; T.tb = 0.15; T.tc = 0.12; T.tt = 0.2; T.ts = 0.1; T.tf = 22; T.pup = 0.42;
  },
  attack_stink(T, c, s, t) {
    const w = 1 - ss(0.2, 0.42, t), o = bump(0.22, 0.46, 1.1, t); T.hx = -0.24 * w + 0.34 * o; T.hw = -0.4 * w + 0.35 * o; T.rx = lerp(0.12, 0.03, o); T.ry = lerp(0.18, 0.0, o); T.rz = lerp(-0.1, 0.2, o); T.lx = lerp(0.09, 0.14, o); T.ly = lerp(0.07, -0.04, o); T.lz = lerp(0.13, -0.09, o); T.as = 1.1; T.nx = -0.12; T.sq = -0.05 * w + 0.07 * o; T.fz = 0.05 + 0.1 * o; T.fy = 0.07 * w; T.gz = -0.07; T.nw = 0.25 * w - 0.2 * o; if (t > 0.35) T.wink = 1; smile(T, 0.9); T.ba = 0.25; T.tb = 0.2 * o; T.tt = 0.36; T.y = 0.03 * o;
  },
  ride(T, c, s) {
    const b = sin(c.time * 11); T.hy = -0.085 + b * 0.008; T.hx = -0.1; T.sq = b * 0.022; T.fz = T.gz = 0.17; T.fx = T.gx = 0.055; T.fy = T.gy = 0.02 + b * 0.012; T.fp = T.gp = -0.45; T.pz = sin(c.time * 2.1) * 0.05; T.lx = 0.13; T.ly = 0.16 + b * 0.02; T.lz = 0.07; T.rx = 0.05; T.ry = -0.1; T.rz = 0.15; smile(T, 1.1); T.nx = -0.08; T.nz = -sin(c.time * 2.1) * 0.07; T.ep = 0.28 + b * 0.05; T.bh = 0.03; T.tb = 0.05; T.tc = 0.16; T.tt = 0.3; T.ts = 0.22; T.tf = 6;
  },
};
const MOODS = {
  happy(T) { smile(T); T.bh = 0.03; }, joy(T) { happy(T); smile(T, 1.3); }, angry(T) { angry(T); grit(T); }, smug(T) { T.lu = 0.38; T.ll = 0.15; T.bh = 0.02; T.mb = 0.045; T.ba = 0.12; },
  sad(T) { T.la = -0.35; T.lu = 0.22; T.ba = -0.5; T.mb = -0.03; T.mw = 0.06; T.ep = 0.5; T.es = 0.45; T.ey = -0.12; }, scared(T) { T.pup = 0.3; T.bh = 0.055; T.ba = -0.4; T.mw = 0.075; T.mh = 0.022; T.mb = -0.018; T.ep = 0.5; T.es = 0.3; },
  shock(T) { T.pup = 0.3; T.bh = 0.06; T.mw = 0.05; T.mh = 0.055; T.mb = 0; T.ep = -0.35; }, dizzy(T) { T.dz = 1; T.mb = -0.02; T.mh = 0.02; },
};

// ---------------------------------------------------------------- Pip
const GRIP = 1.85; // while 'caught' the pinched tail tip sits exactly at local (0, GRIP, 0)
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), ONEV = new THREE.Vector3(1, 1, 1);
const REST = new THREE.Vector3(0.1, -0.12, 0.11).normalize(), RESTR = new THREE.Vector3(-0.1, -0.12, 0.11).normalize(), REACH = 0.187;
const rel = (o, b) => { o.position.set(-RIG[b].p[0], -RIG[b].p[1], -RIG[b].p[2]); return o; };

export function createRat() {
  const names = Object.keys(RIG), index = Object.fromEntries(names.map((n, i) => [n, i]));
  const flash = { value: new THREE.Vector4(1, 1, 1, 0) }, share = (m) => { m.userData.flash = flash; return m; };
  const tint = { value: new THREE.Vector4(1, 1, 1, 0) }, gold = { value: 0 };
  const uMouthM = { value: new THREE.Matrix4() }, uScarfM = { value: new THREE.Matrix4() }, uMouth = { value: new THREE.Vector4(0.1, 0.01, 0, 0) }, uMouth2 = { value: new THREE.Vector2(1, 0) };
  const uLidA = { value: new THREE.Vector4() }, uLidB = { value: new THREE.Vector4() }, uGaze = { value: new THREE.Vector4(0, 0, 0.5, 0) }, uLidC = { value: new THREE.Color(FUR) };
  const matB = share(bodyMat({ uTint: tint, uGold: gold, uMouthM, uMouth, uMouth2 })), matE = share(eyeMat({ uTint: tint, uGold: gold, uLidA, uLidB, uGaze, uLidC }));
  const matP = share(charMat({ roughness: 0.6, rim: 0.35 })), matG = share(charMat({ roughness: 0.22, rim: 0.3 })), matW = share(charMat({ vertexColors: false, color: DARK, roughness: 0.8, rim: 0.3 })), matM = share(charMat({ roughness: 0.55, rim: 0.12, side: THREE.DoubleSide }));

  const { mesh, bones: B, rest } = sculptSkinned('pip', BLOBS, RIG, matB, { cell: 0.0325, k: 0.06 });
  mesh.geometry = memo('body', () => finishBody(mesh.geometry, index)); mesh.name = 'pip';
  const root = new THREE.Group(); root.name = 'Pip'; root.add(mesh);
  const add = (geo, mat, bone, shadow) => { const m = new THREE.Mesh(geo, mat); rel(m, bone); m.castShadow = !!shadow; m.receiveShadow = true; B[bone].add(m); return m; };
  const eyes = new THREE.Mesh(memo('eyes', eyeGeo), matE); B.head.add(eyes);
  const nose = add(memo('nose', noseGeo), matG, 'muzzle'), whisk = add(memo('whisk', whiskerGeo), matP, 'muzzle');
  const matS = share(patch(charMat({ roughness: 0.62, rim: 0.35 }), '_pipHole', (sh) => { Object.assign(sh.uniforms, { uMouthM: uScarfM, uMouth, uMouth2 }); hole(sh, 'project_vertex'); }));
  const scarf = add(memo('scarf', scarfGeo), matS, 'chest', true), knots = [1, -1].map((s) => { const m = new THREE.Mesh(memo('knot', scarfTailGeo), matP); m.position.set(s * 0.02, 0.555 - RIG.chest.p[1], -0.265 - RIG.chest.p[2]); m.castShadow = true; B.chest.add(m); return m; });
  const brows = [1, -1].map((s) => { const m = new THREE.Mesh(memo('brow', browGeo), matW); B.head.add(m); return m; });
  // mouth
  const mouth = new THREE.Object3D(); B.head.add(mouth);
  const mGeo = mouthGeo(), lips = new THREE.Mesh(mGeo, matM); lips.receiveShadow = true; mouth.add(lips);
  const teeth = new THREE.Mesh(memo('teeth', teethGeo), matG); mouth.add(teeth);
  const tongue = new THREE.Mesh(memo('tongue', () => { const g = part(sph(18, 12), '#f7768c'), p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const k = exp(-(p.getX(i) ** 2) * 30) * max(0, p.getY(i)); c.setXYZ(i, c.getX(i) * (1 - 0.3 * k), c.getY(i) * (1 - 0.5 * k), c.getZ(i) * (1 - 0.45 * k)); p.setY(i, p.getY(i) - 0.16 * k); } return g; }), matG); mouth.add(tongue);
  const whip = new THREE.Mesh(memo('whip', () => { const g = part(new THREE.CylinderGeometry(1, 1, 1, 12, 14, true), '#f7768c'); g.translate(0, 0.5, 0).rotateX(PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), r = 0.05 - 0.016 * sin(z * PI); p.setX(i, p.getX(i) * r); p.setY(i, p.getY(i) * r); } return g; }), matG), whipTip = new THREE.Mesh(memo('whipTip', () => part(sph(16, 12), '#ff8fa1')), matG);
  whip.visible = whipTip.visible = false; whip.frustumCulled = whipTip.frustumCulled = false; mouth.add(whip, whipTip);

  // costume slots
  const hat = new THREE.Group(); B.head.add(hat); let hatMesh = null, power = null, hatS = 0, hatV = 0, goldT = 0;
  const stinger = new THREE.Mesh(memo('stinger', stingerGeo), matG); stinger.position.z = -TAIL_STEP * 0.95; stinger.castShadow = true; stinger.visible = false; B['tail' + (TAIL - 1)].add(stinger);
  const flameMat = memo('flameMat', () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), flame = new THREE.Mesh(memo('flame', flameGeo), flameMat); flame.visible = false; hat.add(flame);
  const fumeMat = memo('fumeMat', () => new THREE.MeshStandardMaterial({ color: '#b98ad6', emissive: '#7a4f9c', emissiveIntensity: 0.35, transparent: true, opacity: 0.55, roughness: 0.9, depthWrite: false }));
  const fumes = [0, 1, 2].map(() => { const m = new THREE.Mesh(memo('fume', () => sph(10, 8)), fumeMat); m.visible = false; hat.add(m); return m; });
  const hatMats = {};

  scarf.onBeforeRender = () => { uScarfM.value.copy(mouth.matrixWorld).invert().multiply(scarf.matrixWorld); };
  mesh.onBeforeRender = () => { uMouthM.value.copy(mouth.matrixWorld).invert().multiply(mesh.matrixWorld); };

  // state
  const browC = new THREE.Color(DARK);
  const T = { ...DEF, squ: 0 }, P = { ...DEF, squ: 0 }; T.squ = 0;
  const c = { time: Math.random() * 9, st: 0, phase: 0 };
  let anim = 'idle', blend = 1, blink = 1.5, blinkT = -1, prevX = 0, prevZ = 0, prevYaw = 0, first = true, grounded = true, sq = 0, sqV = 0;
  const ta = new Float32Array(TAIL * 2), tv = new Float32Array(TAIL * 2); // tail angles (pitch, yaw) + velocities
  let ear = 0, earV = 0, earY = 0, earYV = 0, kn = 0, knV = 0, tf = 0, tuV = 0, lagYaw = 0, jig = 0, jigV = 0;
  const lash = new THREE.Vector3(); let lashOn = false, lashK = 0;

  function step(dt, s) {
    const name = ANIMS[s.anim] ? s.anim : 'idle';
    if (name !== anim) { anim = name; c.st = 0; blend = 0; for (const k of ['px', 'py']) { P[k] = ((P[k] + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; } }
    c.time += dt; c.st += dt; blend = min(1, blend + dt * 5);
    const v = s.speed ?? (name === 'run' ? 1 : 0); c.phase += dt * (7 + 15 * clamp(v));
    for (const k of KEYS) T[k] = DEF[k]; T.squ = 0;
    const vy = Number.isFinite(s.vy) ? s.vy : 0, t = ONE[name] ? clamp(s.t ?? c.st / ONE[name]) : c.st;
    ANIMS[name](T, c, s, t);
    // ---- overlays that combine with any anim
    if (s.full && name !== 'full' && name !== 'spit' && name !== 'swallow') { T.ck = 1; T.bl = 0.35; T.mw = 0.032; T.mh = 0.008; T.mb = -0.012; T.md = 1; T.ba = -0.2; T.bh = 0.035; T.ly = min(T.ly, -0.01); T.ry = min(T.ry, -0.01); T.lx = max(T.lx, 0.14); T.rx = max(T.rx, 0.14); }
    if (s.inhale > 0 && name !== 'inhale') { const g = clamp(s.inhale); T.gape = max(T.gape, g); T.suck = g; T.ba = 0.3; T.lu = 0.12; T.la = 0.2; }
    if (s.puff > 0 && name !== 'puff') { T.pf = clamp(s.puff, 0, 1.2); T.ck = max(T.ck, 0.7 * T.pf); }
    if (s.sneak && (name === 'idle' || name === 'run' || name === 'full')) {
      const S = sin(c.phase * 0.7), m = name === 'idle' ? 0 : 1; T.hy = -0.075; T.sq = -0.04 + 0.02 * abs(S) * m; T.hx = 0.34; T.nx = -0.36; T.y *= 0.2; hands(T, 0.04, -0.03 + 0.02 * S * m, 0.17); T.fy *= 1.3; T.gy *= 1.3; T.fx = T.gx = 0.02; T.ep = 0.75; T.es = 0.3; T.lu = 0.2; T.ll = 0.12; T.la = 0.12; T.lc = 0; T.ex = sin(c.time * 1.7) * 0.3; T.mh = 0.007; T.md = 1; T.mw = 0.055; T.mb = 0.02; T.tb = -0.18; T.tc = 0.06; T.tt = 0.1; T.ts = 0.14; T.tf = 3; if (m) T.pz = S * 0.05;
    }
    if (s.hurt && name !== 'hurt') { T.squ = 1; T.ba = -0.3; T.ep += 0.2; }
    if (s.mood && MOODS[s.mood]) MOODS[s.mood](T);
    if (s.talk > 0) { const k = clamp(s.talk) * (0.35 + 0.65 * abs(sin(c.time * 13) * sin(c.time * 7.3 + 1))); T.mw = 0.075; T.mh = 0.012 + 0.05 * k; T.md = 0.55; T.nx += sin(c.time * 6.5) * 0.04 * s.talk; }
    if (s.look) { T.nw += s.look.yaw || 0; T.nx += s.look.pitch || 0; T.ex += clamp(s.look.yaw || 0, -0.3, 0.3) * 0.6; }
    if (lashK > 0.02) T.gape = max(T.gape, 0.32);

    // ---- chase
    for (let i = 0; i < 2; i++) { const k = i ? 'py' : 'px'; if (P[k] - T[k] > 4) P[k] -= PI * 2; } // a re-triggered spin starts afresh instead of unwinding
    const k1 = 1 - exp(-dt * lerp(16, 48, blend * blend)), k2 = 1 - exp(-dt * 60), kf = 1 - exp(-dt * 24);
    for (const k of KEYS) P[k] += (T[k] - P[k]) * (SNAP[k] ? k2 : k === 'pf' || k === 'bl' ? kf * 0.7 : k1); P.squ = T.squ;

    // ---- blink
    blink -= dt; if (blink < 0) { blink = 1.2 + hash(c.time) * 3.4; blinkT = 0; if (hash(c.time + 3) > 0.75) blink = 0.22; }
    let bl = 0; if (blinkT >= 0) { blinkT += dt; bl = blinkT < 0.05 ? blinkT / 0.05 : blinkT < 0.09 ? 1 : 1 - (blinkT - 0.09) / 0.09; if (bl <= 0) { blinkT = -1; bl = 0; } }

    // ---- springs: landing squash, ears, scarf, tail
    const g1 = s.grounded ?? !(name === 'jump' || name === 'fall' || name === 'puff'); if (g1 && !grounded) sqV -= 4.6; else if (!g1 && grounded && vy > 1) sqV += 2.6; grounded = g1;
    sqV += ((P.sq + (g1 ? 0 : clamp(abs(vy) * 0.008, 0, 0.1)) - sq) * 420 - sqV * 20) * dt; sq = clamp(sq + sqV * dt, -0.42, 0.42);
    jigV += ((sq * 0.8 - jig) * 260 - jigV * 9) * dt; jig = clamp(jig + jigV * dt, -0.3, 0.3);
    let dyaw = 0, spd = 0; { const yaw = root.rotation.y, dx = root.position.x - prevX, dz = root.position.z - prevZ; dyaw = ((yaw - prevYaw + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; spd = min(sqrt(dx * dx + dz * dz) / dt, 14); if (first || abs(dyaw) > 2.4) dyaw = 0; if (first || spd >= 14) spd = 0; prevX = root.position.x; prevZ = root.position.z; prevYaw = yaw; first = false; }
    if (!Number.isFinite(dyaw)) dyaw = 0; if (!Number.isFinite(spd)) spd = 0;
    lagYaw += (clamp(dyaw / dt, -9, 9) - lagYaw) * (1 - exp(-dt * 18));
    const air = clamp(vy, -12, 12);
    earV += ((P.ep + air * 0.035 + sq * -1.0 - ear) * 300 - earV * 15) * dt; ear = clamp(ear + earV * dt, -1.1, 1.3); earYV += ((-lagYaw * 0.05 - earY) * 260 - earYV * 13) * dt; earY = clamp(earY + earYV * dt, -0.8, 0.8);
    knV += ((0.35 + spd * 0.11 - air * 0.07 + (name === 'run' && !spd ? 0.7 * v : 0) + sin(c.time * 17) * 0.04 * v - kn) * 150 - knV * 11) * dt; kn = clamp(kn + knV * dt, -0.3, 2.4);
    tuV += ((-P.nx * 0.5 - sq * 2.2 - air * 0.03 - spd * 0.02 - tf) * 330 - tuV * 12) * dt; tf = clamp(tf + tuV * dt, -0.9, 0.9);
    const live = 1 - P.hang;
    for (let i = 0; i < TAIL; i++) {
      const u = i / (TAIL - 1), wave = sin(c.time * P.tf - i * 0.62) * P.ts * (0.35 + u), stiff = lerp(260, 95, u), damp = lerp(24, 11, u);
      const tp = i === 0 ? P.tb : i < 5 ? P.tc : P.tt, pitch = tp - air * 0.02 * live * (i < 6 ? 1 : 0.4) + sin(c.time * P.tf * 0.63 - i * 0.5) * P.ts * 0.3;
      const yaw = P.tw + wave - lagYaw * 0.03 * live;
      const a = i * 2, b = a + 1; tv[a] += ((pitch - ta[a]) * stiff - tv[a] * damp) * dt; tv[b] += ((yaw - ta[b]) * stiff - tv[b] * damp) * dt;
      ta[a] = clamp(ta[a] + tv[a] * dt, -1.2, 1.4); ta[b] = clamp(ta[b] + tv[b] * dt, -0.95, 0.95);
    }
    hatV += (((power ? 1 : 0) - hatS) * 380 - hatV * 17) * dt; hatS = clamp(hatS + hatV * dt, 0, 1.4);
    gold.value += (goldT - gold.value) * (1 - exp(-dt * 6)); matW.color.lerp(browC, 1 - exp(-dt * 9)); tint.value.w += ((power ? 0.9 : 0) - tint.value.w) * (1 - exp(-dt * 9));
    lashK += ((lashOn ? 1 : 0) - lashK) * (1 - exp(-dt * (lashOn ? 40 : 22)));
    return bl;
  }

  function pose(bl) {
    const p = P, pf = p.pf, y = 1 + sq, xz = 1 / sqrt(max(0.4, y)), g = p.gape;
    B.root.position.set(p.x, p.y, p.z); B.root.scale.set(xz, y, xz);
    B.pivot.rotation.set(p.px, p.py, p.pz); B.pivot.position.y = 0.42 + pf * 0.05;
    B.hips.position.y = rest.hips.pos.y + p.hy; B.hips.rotation.set(p.hx, p.hw, p.hz);
    const b1 = 1 + pf * 0.62 + p.bl * 0.17 - jig * 0.5; B.belly.scale.set(b1 + jig * 0.3, 1 + pf * 0.55 + p.bl * 0.12 + jig, b1 + p.bl * 0.06); B.belly.position.y = rest.belly.pos.y + pf * 0.03;
    B.chest.rotation.set(p.cx, p.cw, p.cz); B.chest.scale.setScalar(1 + pf * 0.22); B.chest.position.set(0, rest.chest.pos.y + pf * 0.12, rest.chest.pos.z + pf * 0.02);
    B.head.rotation.set(p.nx, p.nw, p.nz, 'YXZ'); B.head.position.set(0, rest.head.pos.y + pf * 0.0, rest.head.pos.z + pf * 0.05); B.head.scale.setScalar(1 - pf * 0.04);
    const ck = p.ck, suck = p.suck;
    for (let i = 0; i < 2; i++) {
      const L = i === 0, s = L ? 1 : -1, n = L ? 'L' : 'R';
      const ch = B['cheek' + n], r = rest['cheek' + n].pos; ch.scale.set(1 + ck * 0.75 - suck * 0.22, 1 + ck * 0.55 - suck * 0.05, 1 + ck * 0.5 + suck * 0.05); ch.position.set(r.x + s * (ck * 0.045 - suck * 0.02), r.y - ck * 0.03 - g * 0.03, r.z + ck * 0.015);
      const wob = L ? p.el : p.er; B['ear' + n].rotation.set(-ear * 0.75 + wob * 0.5, s * (0.12 * ear) + earY - s * wob * 0.3, -s * (p.es * 0.7 + max(0, ear) * 0.12)); B['tip' + n].rotation.set(-ear * 0.5 - earV * 0.012, earY * 0.6, -s * p.es * 0.4);
      const arm = B['arm' + n]; V0.set((L ? p.lx : p.rx) * s, L ? p.ly : p.ry, L ? p.lz : p.rz); const len = V0.length(); V0.divideScalar(max(len, 1e-4)); arm.quaternion.setFromUnitVectors(L ? REST : RESTR, V0);
      arm.scale.setScalar(clamp(len / REACH, 0.8, 1.2) * p.as); const ar = rest['arm' + n].pos; arm.position.set(ar.x * (1 + pf * 0.42), ar.y - pf * 0.12, ar.z + pf * 0.02);
      const f = B['foot' + n], fr = rest['foot' + n].pos; f.position.set(fr.x + s * ((L ? p.fx : p.gx) + pf * 0.03), fr.y + (L ? p.fy : p.gy) - pf * 0.035, fr.z + (L ? p.fz : p.gz) + pf * 0.05); f.rotation.x = L ? p.fp : p.gp; f.rotation.y = s * 0.14;
      const br = brows[i]; br.position.set(s * 0.138, 0.893 - RIG.head.p[1] + p.bh + g * 0.05 - bl * 0.012, 0.205 - RIG.head.p[2] - p.bh * 1.1); br.rotation.set(-0.5, s * 0.45, s * (p.ba * 0.9 + 0.2));
      knots[i].rotation.set(kn * (L ? 1 : 0.88) + 0.0, 0, s * (0.3 + 0.12 * sin(c.time * 6 + i * 2) + kn * 0.06)); 
    }
    scarf.scale.setScalar(1 + pf * 0.24); scarf.position.set(0, -RIG.chest.p[1] - pf * 0.115, -RIG.chest.p[2] + pf * 0.045);
    B.tuft.scale.setScalar(max(0.05, 1 - hatS)); B.tuft.rotation.set(tf, 0, -earY * 0.8);
    const sn = p.sniff * max(0, sin(c.time * 26)) * 0.045; // nose wiggle
    B.muzzle.scale.set(1 + g * 0.16, 1 - g * 0.32 + sn * 0.7, 1 - g * 0.42 + sn); B.muzzle.position.set(0, rest.muzzle.pos.y + g * 0.115 + sn * 0.2, rest.muzzle.pos.z + g * 0.0); B.muzzle.rotation.x = -g * 0.35 - sn * 0.8;
    B.jaw.position.set(0, rest.jaw.pos.y - g * 0.105 - p.mh * 0.35 * (1 - g), rest.jaw.pos.z + g * 0.0); B.jaw.scale.set(1 + g * 0.75, 1 + g * 1.35, 1 + g * 0.2);
    whisk.rotation.x = -g * 0.2; nose.visible = true;
    eyes.position.y = g * 0.045; eyes.scale.set(1, 1 - g * 0.04, 1); eyes.position.z = 0;
    for (let i = 0; i < TAIL; i++) { const t = B['tail' + i]; t.rotation.set(ta[i * 2], ta[i * 2 + 1], 0); t.scale.setScalar(i === 0 ? p.tl : 1); }

    // mouth funnel
    const w = lerp(p.mw, 0.235, g), h = lerp(p.mh, 0.225, g), bend = p.mb * (1 - g), curv = lerp(lerp(4.4, 2.2, ss(0.02, 0.1, p.mh)), 0.35, ss(0, 0.7, g)), dee = lerp(p.md, 1, g), depth = lerp(0.03 + p.mh * 1.6, 0.27, g), lip = lerp(0.0085 + p.mh * 0.04, 0.022, g);
    mouth.position.set(0, lerp(0.572, 0.468, g) - RIG.head.p[1] - (p.mh * 0.55) * (1 - g), lerp(0.491, 0.405, ss(0, 0.6, g)) - RIG.head.p[2] + p.mx - p.mh * 0.12 * (1 - g)); mouth.rotation.x = lerp(0.3, 0.02, g);
    shapeMouth(mGeo, w, h, bend, curv, dee, depth, lip, g); uMouth.value.set(w + lip * 0.1, h + lip * 0.1, bend, curv); uMouth2.value.set(dee, 0);
    const tk = p.teeth * (1 + g * 1.0); teeth.scale.set(tk, tk * (1 + g * 0.1), tk); teeth.position.set(0, h * dee - bend * 0.4 - 0.002 - g * 0.004, 0.006 + lip * 0.4 - g * 0.025);
    const lk = p.lick, op = ss(0.012, 0.03, h); tongue.visible = op > 0.01 || lk > 0.05; tongue.scale.set(w * 0.62 * (1 - lk * 0.25), max(0.012, h * 0.4) * lerp(1, 0.6, lk), depth * lerp(0.55, 0.45, lk) + lk * 0.05); tongue.position.set(0, -h * lerp(0.66, 0.82, lk) - bend * 0.4, -depth * 0.45 + lk * 0.05); tongue.rotation.x = 0.2 + lk * 0.5;
    if (g > 0.3) tongue.position.y += sin(c.time * 40) * 0.01 * p.suck;

    // eyes
    const up = max(p.lu, bl), lo = max(p.ll, bl * 0.75); uLidA.value.set(up, lo, p.la, p.lc); uLidB.value.set(p.squ, p.wink, p.dz, 0); uGaze.value.set(p.ex, p.ey, p.pup, c.time * 7);

    // costume
    if (hatMesh) {
      const k = max(0.001, hatS); hat.scale.set(k, k * (1 - sq * 0.5 + hatV * 0.01), k); hat.position.y = (1 - k) * 0.35 + max(0, -sq) * 0.03; hat.rotation.x = tf * 0.1;
      if (power === 'ember') { const q = c.time * 14, big = 1 + p.gape * 0.8; flame.position.set(0.095, 1.29 - RIG.head.p[1], -0.13 - RIG.head.p[2]); flame.scale.set(big * (1 + sin(q) * 0.1), big * (1.05 + sin(q * 1.7) * 0.18), big * (1 + sin(q) * 0.1)); flame.rotation.set(-tf * 0.5 - 0.1, sin(q * 0.4) * 0.3, sin(q * 0.7) * 0.12); }
      if (power === 'stink') for (let i = 0; i < 3; i++) { const u = (c.time * 0.45 + i / 3) % 1, m = fumes[i]; m.position.set(sin(u * 7 + i * 2.1) * 0.12, 1.05 - RIG.head.p[1] + u * 0.42, cos(u * 5 + i * 2.1) * 0.1 - 0.03); m.scale.setScalar(0.075 * sin(u * PI) + 0.001); }
    }
    if (p.hang > 0.01) { // pin the tail tip to the grip point
      mesh.updateMatrixWorld(true); const tip = B['tail' + (TAIL - 1)]; V0.set(0, 0, -TAIL_STEP * 0.6); tip.localToWorld(V0); root.worldToLocal(V0); const k = ss(0, 1, p.hang); B.root.position.x -= V0.x * k; B.root.position.y += (GRIP - V0.y) * k; B.root.position.z -= V0.z * k;
    }
    if (lashK > 0.02) { mouth.updateWorldMatrix(true, false); V0.copy(lash); mouth.worldToLocal(V0); const d = max(0.02, V0.length() * lashK); V0.normalize(); whip.visible = whipTip.visible = true; whip.quaternion.setFromUnitVectors(FWD, V0); whip.position.set(0, -h * 0.25, -0.04); whip.scale.set(1, 1, d); whipTip.position.copy(V0).multiplyScalar(d).add(whip.position); whipTip.quaternion.copy(whip.quaternion); const sw = 1 + sin(c.time * 50) * 0.05; whipTip.scale.set(0.085 * sw, 0.07, 0.1); } else whip.visible = whipTip.visible = false;
  }

  const api = {
    root, height: 1.12, mouth, bones: B, mesh, gripY: GRIP,
    update(dt, s = {}) {
      dt = Number.isFinite(dt) ? clamp(dt, 0.0005, 0.1) : 1 / 60; const n = Math.ceil(dt / 0.0125); let bl = 0; for (let i = 0; i < n; i++) bl = step(dt / n, s); pose(bl);
    },
    setPower(id) {
      id = HATS[id] ? id : null; if (id === power) return; power = id; if (hatMesh) hat.remove(hatMesh); hatMesh = null; hatS = 0; hatV = 0; browC.set(id ? FUR_TINT[id] : DARK); if (id) browC.multiplyScalar(0.3);
      stinger.visible = id === 'sting'; flame.visible = id === 'ember'; for (const f of fumes) f.visible = id === 'stink';
      if (!id) return; const geo = memo('hat_' + id, HATS[id]); hatMats[id] ||= share(charMat({ roughness: HAT_GLOSS[id], rim: 0.4 }));
      hatMesh = rel(new THREE.Mesh(geo, hatMats[id]), 'head'); hatMesh.castShadow = hatMesh.receiveShadow = true; hat.add(hatMesh);
      _c.set(FUR_TINT[id] || POWERS[id].color); tint.value.set(_c.r, _c.g, _c.b, tint.value.w);
    },
    get power() { return power; },
    setGolden(b) { goldT = b ? 1 : 0; browC.set(b ? '#a86a12' : power ? FUR_TINT[power] : DARK); if (power && !b) browC.multiplyScalar(0.3); },
    tongueTo(p) { lashOn = !!p; if (p) lash.copy(p); },
    flash(a) { flash.value.w = a; },
    dispose() { mGeo.dispose(); for (const m of [matB, matE, matP, matG, matW, matM, matS, ...Object.values(hatMats)]) m.dispose(); mesh.skeleton.dispose(); },
  };
  api.update(1 / 60, { anim: 'idle' });
  return api;
}

// ---------------------------------------------------------------- baby rats: one InstancedMesh, limbs animated in the vertex shader
const BABY_FUR = ['#8b8dbb', '#c98f62', '#f4ead9', '#6b5a63'];
function babyGeo() { // fur is white so instance colour can tint it; aPart: 1/-1 = left/right foot, 2+u = tail, 4/-4 = ears, 0 = body; aFur = tint mask
  const L = [], add = (g, col, id, fur) => { const n = g.attributes.position.count; part(g, col); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(id), 1)); g.setAttribute('aFur', new THREE.Float32BufferAttribute(new Float32Array(n).fill(fur), 1)); L.push(g); return g; };
  const ball = (w, h, r, p, rot = [0, 0, 0]) => new THREE.SphereGeometry(1, w, h).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...r)));
  add(ball(9, 6, [0.105, 0.1, 0.125], [0, 0.115, -0.03]), '#ffffff', 0, 1); add(ball(10, 6, [0.112, 0.095, 0.108], [0, 0.205, 0.055]), '#ffffff', 0, 1);
  add(ball(6, 4, [0.055, 0.042, 0.06], [0, 0.18, 0.145]), '#ffeedd', 0, 0); add(ball(5, 3, [0.023, 0.018, 0.018], [0, 0.198, 0.2]), '#ff6f86', 0, 0);
  for (const s of [1, -1]) {
    add(ball(9, 4, [0.075, 0.078, 0.018], [s * 0.105, 0.295, 0.02], [-0.1, s * 0.35, -s * 0.5]), '#ffffff', s * 4, 1); add(new THREE.CircleGeometry(0.056, 10).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(s * 0.1115, 0.294, 0.0385), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, s * 0.35, -s * 0.5)), new THREE.Vector3(1, 1, 1))), '#ff9fb0', s * 4, 0);
    add(ball(6, 4, [0.024, 0.032, 0.016], [s * 0.052, 0.225, 0.142], [-0.1, s * 0.4, 0]), '#120c16', 0, 0); add(ball(4, 2, [0.009, 0.01, 0.006], [s * 0.05 + 0.008, 0.238, 0.156]), '#ffffff', 0, 0);
    add(ball(5, 3, [0.036, 0.026, 0.055], [s * 0.055, 0.024, 0.02]), '#ff97a6', s, 0);
  }
  const t = add(tube([[0, 0.08, -0.13], [0, 0.07, -0.21], [0, 0.1, -0.29], [0, 0.17, -0.34]], 0.02, 0.007, 5, 3), '#ff97a6', 2, 0), p = t.attributes.position, a = t.attributes.aPart; for (let i = 0; i < p.count; i++) a.setX(i, 2 + clamp((-0.13 - p.getZ(i)) / 0.21));
  const g = merge(L); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.15, 0), 0.5); return g;
}
function babyMat() {
  return patch(charMat({ roughness: 0.75, rim: 0.4 }), '_babyRat', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart, aFur; attribute vec2 aGait;')
      .replace('#include <color_vertex>', 'vColor = vec4(color, 1.); vColor.rgb = mix(vColor.rgb, vColor.rgb * instanceColor.rgb, aFur);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = aGait.x, am = aGait.y, k = abs(aPart);
        if (k == 1.) { float a = ph + (aPart > 0. ? 0. : 3.14159); transformed.z += sin(a) * .06 * am; transformed.y += max(0., cos(a)) * .05 * am; }
        else if (k >= 2. && k <= 3.) { float u = k - 2.; transformed.x += sin(ph * .7 - u * 2.5) * .09 * u * (.35 + am); transformed.y += u * .04 * am; }
        else { transformed.y += abs(cos(ph)) * .018 * am; transformed.x += sin(ph) * .008 * am; if (k == 4.) { transformed.z -= (transformed.y - .23) * (.25 * am + .25 * am * abs(sin(ph))); } } }`);
  });
}
/** Swarm of tiny scurrying babies. spawn() recycles the oldest when full. */
export function createBabyRats(scene, max = 120) {
  const geo = memo('baby', babyGeo).clone(), mat = babyMat(), gait = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aGait', gait);
  const mesh = new THREE.InstancedMesh(geo, mat, max); mesh.name = 'babyRats'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const col = BABY_FUR.map((q) => new THREE.Color(q)); for (let i = 0; i < max; i++) mesh.setColorAt(i, col[i % 4]);
  const F = 14, d = new Float32Array(max * F); // x y z vx vy vz yaw phase scale mode timer goalX goalZ size
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), eul = new THREE.Euler(), scl = new THREE.Vector3(); let n = 0, next = 0, time = 0;
  scene?.add(mesh);
  return {
    root: mesh, get count() { return n; },
    spawn(x, y, z, vx = 0, vy = 3, vz = 0) {
      const i = n < max ? n++ : next++ % max, o = i * F; mesh.count = n; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = Math.atan2(vx, vz || 1e-3); d[o + 7] = Math.random() * 6; d[o + 8] = 0.05; d[o + 9] = 0; d[o + 10] = 0.5 + Math.random(); d[o + 11] = x; d[o + 12] = z; d[o + 13] = 0.85 + Math.random() * 0.35;
      mesh.setColorAt(i, col[floor(Math.random() * 4)]); mesh.instanceColor.needsUpdate = true;
    },
    update(dt, { target = null, bounds = null } = {}) {
      dt = clamp(dt || 0, 0, 0.05); time += dt;
      for (let i = 0; i < n; i++) {
        const o = i * F, air = d[o + 1] > 0.001 || d[o + 4] > 0; d[o + 10] -= dt;
        if (d[o + 10] < 0) { // choose what to do next: follow, dart off, or stop and look cute
          const r = Math.random(), m = target ? (r < 0.5 ? 1 : r < 0.8 ? 2 : 0) : (r < 0.65 ? 2 : 0), a = Math.random() * PI * 2, R = m === 1 ? 0.7 + Math.random() * 1.8 : 1.5 + Math.random() * 3; d[o + 9] = m; d[o + 10] = m ? 0.5 + Math.random() * 1.3 : 0.3 + Math.random() * 0.9;
          d[o + 11] = (m === 1 ? target.x : d[o]) + cos(a) * R; d[o + 12] = (m === 1 ? target.z : d[o + 2]) + sin(a) * R; if (!air && Math.random() < 0.4) d[o + 4] = 2 + Math.random() * 2;
        }
        if (!air) {
          const m = d[o + 9], gx = d[o + 11] - d[o], gz = d[o + 12] - d[o + 2], L = Math.hypot(gx, gz) || 1, sp = m && L > 0.25 ? min(L * 3, 3.2 + hash(i) * 2.6) : 0; let ax = gx / L * sp, az = gz / L * sp;
          const j = (i + 1 + floor(time * 7) % max) % n * F; if (j !== o) { const qx = d[o] - d[j], qz = d[o + 2] - d[j + 2], q = qx * qx + qz * qz; if (q < 0.12) { ax += qx * 9; az += qz * 9; } } // cheap elbow room
          const k = 1 - exp(-dt * 9); d[o + 3] += (ax - d[o + 3]) * k; d[o + 5] += (az - d[o + 5]) * k;
        }
        d[o] += d[o + 3] * dt; d[o + 2] += d[o + 5] * dt; if (air) { d[o + 4] -= 16 * dt; d[o + 1] += d[o + 4] * dt; if (d[o + 1] <= 0) { d[o + 1] = 0; d[o + 4] = d[o + 4] < -3 ? -d[o + 4] * 0.35 : 0; } }
        if (bounds) { if (d[o] < bounds.x0) { d[o] = bounds.x0; d[o + 11] = d[o] + 2; d[o + 3] = abs(d[o + 3]); } if (d[o] > bounds.x1) { d[o] = bounds.x1; d[o + 11] = d[o] - 2; d[o + 3] = -abs(d[o + 3]); } if (d[o + 2] < bounds.z0) { d[o + 2] = bounds.z0; d[o + 12] = d[o + 2] + 2; d[o + 5] = abs(d[o + 5]); } if (d[o + 2] > bounds.z1) { d[o + 2] = bounds.z1; d[o + 12] = d[o + 2] - 2; d[o + 5] = -abs(d[o + 5]); } }
        const v = Math.hypot(d[o + 3], d[o + 5]), am = clamp(v / 2.5); if (v > 0.3) { let dy = Math.atan2(d[o + 3], d[o + 5]) - d[o + 6]; dy -= PI * 2 * Math.round(dy / (PI * 2)); d[o + 6] += dy * (1 - exp(-dt * 12)); }
        d[o + 7] += dt * (3 + v * 7); d[o + 8] += (1 - d[o + 8]) * (1 - exp(-dt * 7)); const S = d[o + 8] * d[o + 13], st = clamp(d[o + 4] * 0.05, -0.15, 0.25), sit = (1 - am) * sin(time * 5 + i) * 0.03;
        gait.array[i * 2] = d[o + 7]; gait.array[i * 2 + 1] = air ? 0.7 : am; pos.set(d[o], d[o + 1], d[o + 2]); quat.setFromEuler(eul.set(air ? -d[o + 4] * 0.08 : 0, d[o + 6] + (1 - am) * sin(time * 1.7 + i * 2.4) * 0.25, 0, 'YXZ')); scl.set(S * (1 - st * 0.5), S * (1 + st + sit), S * (1 - st * 0.5)); M4.compose(pos, quat, scl); mesh.setMatrixAt(i, M4);
      }
      mesh.instanceMatrix.needsUpdate = gait.needsUpdate = true;
    },
    clear() { n = next = 0; mesh.count = 0; },
    dispose() { scene?.remove(mesh); mesh.dispose(); geo.dispose(); mat.dispose(); },
  };
}
