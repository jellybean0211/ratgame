// Pests + the creature kit shared with bosses.js.
// A creature = one skinned geometry (sculpted blobs + tubes + crisp primitives, all vertex-coloured, with a per-vertex
// roughness/metal/glow attribute) = ONE draw call, a pose function writing into a blendable pose buffer, and planted-foot IK.
import * as THREE from 'three';
import { sculpt } from '../gfx/sdf.js';
import { charMat } from '../gfx/materials.js';

// ---------------------------------------------------------------- maths
export const { clamp, lerp } = THREE.MathUtils;
const { sin, cos, PI, abs, max, min, floor, sqrt, exp } = Math;
export const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const outBack = (x) => { x = clamp(x, 0, 1) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };
/** 0→1 fast between a..b (with overshoot), hold, 1→0 between c..d */
export const pulse = (t, a, b, c, d) => outBack((t - a) / (b - a)) * (t < a ? 0 : 1) * (1 - sm(c, d, t));
export const hash = (n) => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - floor(x); };
/** Smooth "look somewhere, hold, look elsewhere" signal, -1..1 */
export const gaze = (t, seed = 0, per = 1.7) => { const n = floor(t / per), f = sm(0, 0.16, t / per - n), g = (i) => hash(i + seed) * 2 - 1; return lerp(g(n - 1), g(n), f); };
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const mir = (p) => [-p[0], p[1], p[2]];

// ---------------------------------------------------------------- geometry kit
/** Pillow-soft box */
export const rbox = (w, h, d, seg = 8) => { const g = new THREE.SphereGeometry(1, seg, 6), p = g.attributes.position, f = (v) => Math.sign(v) * Math.abs(v) ** 0.42 / 2; for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i)) * w, f(p.getY(i)) * h, f(p.getZ(i)) * d); return g; };
const SKIN = [0.72, 0, 0], GLOSS = [0.08, 0, 0];
/** Accumulates every piece of a creature into a single skinned geometry. m = [roughness, metalness, glow] */
export class Kit {
  constructor(rig) { this.rig = rig; this.ix = Object.fromEntries(Object.keys(rig).map((n, i) => [n, i])); this.P = []; this.N = []; this.C = []; this.SI = []; this.SW = []; this.M = []; this.I = []; this.solid = 0; this.edge = 0; }
  bone(n) { const i = this.ix[n]; if (i === undefined) throw new Error('kit: unknown bone ' + n); return i; }
  weights(spec) { // 'a' | 'a|b' | [['a',.7],['b',.3]]
    const w = typeof spec === 'string' ? spec.split('|').map((n, _, l) => [n, 1 / l.length]) : spec;
    const top = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), s = top.reduce((p, x) => p + x[1], 0) || 1;
    for (let i = 0; i < 4; i++) { this.SI.push(top[i] ? this.bone(top[i][0]) : 0); this.SW.push(top[i] ? top[i][1] / s : 0); }
  }
  vert(p, n, c, w, m) { this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.C.push(c.r, c.g, c.b); this.weights(w); this.M.push(m[0], m[1], m[2]); return this.P.length / 3 - 1; }
  /** Sculpted blobs. cav = crease darkening / edge lightening, floor = darken towards the ground, tuft = fur options */
  part(blobs, { cell = 0.04, k = 0.08, m = SKIN, cav = 0.5, shade = 0.18, tuft, flip } = {}) {
    const g = sculpt(blobs, { cell, k, bones: this.ix }), a = g.attributes, n = a.position.count, base = this.P.length / 3, id = g.index.array;
    const pos = a.position.array, nor = a.normal.array, col = a.color.array;
    this.edge = max(this.edge, cell); const cv = new Float32Array(n), ct = new Float32Array(n);
    for (let i = 0; i < id.length; i += 3) for (let e = 0; e < 3; e++) { // curvature = how far neighbours sit above the tangent plane
      const p = id[i + e], q = id[i + (e + 1) % 3], dx = pos[q * 3] - pos[p * 3], dy = pos[q * 3 + 1] - pos[p * 3 + 1], dz = pos[q * 3 + 2] - pos[p * 3 + 2], l = Math.hypot(dx, dy, dz) + 1e-6;
      cv[p] += (dx * nor[p * 3] + dy * nor[p * 3 + 1] + dz * nor[p * 3 + 2]) / l; cv[q] -= (dx * nor[q * 3] + dy * nor[q * 3 + 1] + dz * nor[q * 3 + 2]) / l; ct[p]++; ct[q]++;
    }
    for (let i = 0; i < n; i++) cv[i] /= ct[i] || 1;
    for (let r = 0; r < 2; r++) { const s = Float32Array.from(cv), c = new Float32Array(n).fill(1); for (let i = 0; i < id.length; i += 3) for (let e = 0; e < 3; e++) { const p = id[i + e], q = id[i + (e + 1) % 3]; s[p] += cv[q]; s[q] += cv[p]; c[p]++; c[q]++; } for (let i = 0; i < n; i++) cv[i] = s[i] / c[i]; }
    for (let i = 0; i < n; i++) {
      const y = nor[i * 3 + 1], f = clamp(1 - (cv[i] + 0.1) * 2.6 * cav, 0.45, 1.16) * (1 - shade * sm(0.1, -0.9, y));
      for (let j = 0; j < 3; j++) { this.P.push(pos[i * 3 + j]); this.N.push(nor[i * 3 + j]); this.C.push(min(1, col[i * 3 + j] * f)); this.M.push(m[j]); }
      for (let j = 0; j < 4; j++) { this.SI.push(a.skinIndex.array[i * 4 + j]); this.SW.push(a.skinWeight.array[i * 4 + j]); }
    }
    for (const i of id) this.I.push(base + i);
    if (flip) { // mirrored twin, bound to the R bones
      const nm = Object.keys(this.ix), off = this.P.length / 3 - base;
      for (let i = base; i < base + off; i++) { for (let j = 0; j < 3; j++) { this.P.push(this.P[i * 3 + j] * (j ? 1 : -1)); this.N.push(this.N[i * 3 + j] * (j ? 1 : -1)); this.C.push(this.C[i * 3 + j]); this.M.push(this.M[i * 3 + j]); } for (let j = 0; j < 4; j++) { this.SI.push(this.bone(nm[this.SI[i * 4 + j]].replace(/L(\d*)$/, 'R$1'))); this.SW.push(this.SW[i * 4 + j]); } }
      for (let i = 0; i < id.length; i += 3) this.I.push(base + off + id[i], base + off + id[i + 2], base + off + id[i + 1]);
    }
    g.dispose(); this.solid = this.I.length;
    if (tuft) this.tufts(base, n, tuft);
    return this;
  }
  /** Fur: chunky curved spikes scattered over vertices [base, base+n), shaded with the skin normal so they read as fluff.
   *  size(x,y,z,nx,ny,nz) → length (0 = none), gap = spacing, flow = comb direction, lift = 0 flat..1 straight out */
  tufts(base, n, { size, gap = 0.1, flow = [0, -1, -0.4], lift = 0.45, w = 0.42, tip = 1.18, bend = 0.35, segs = 2 }) {
    const cells = new Map(), key = (x, y, z) => `${floor(x / gap)},${floor(y / gap)},${floor(z / gap)}`;
    const p = new THREE.Vector3(), nn = new THREE.Vector3(), f = new THREE.Vector3(), d = new THREE.Vector3(), sd = new THREE.Vector3(), q = new THREE.Vector3(), rn = new THREE.Vector3(), c = new THREE.Color();
    const step = 7919 % n || 1;
    for (let j = 0, i = 0; j < n; j++, i = (i + step) % n) {
      const v = base + i; p.fromArray(this.P, v * 3); nn.fromArray(this.N, v * 3);
      let L = size(p.x, p.y, p.z, nn.x, nn.y, nn.z); if (!(L > 0)) continue;
      const X = floor(p.x / gap), Y = floor(p.y / gap), Z = floor(p.z / gap); let ok = true;
      for (let a = -1; a < 2 && ok; a++) for (let b = -1; b < 2 && ok; b++) for (let e = -1; e < 2 && ok; e++) { const o = cells.get(`${X + a},${Y + b},${Z + e}`); if (o) for (const t of o) if (t.distanceToSquared(p) < gap * gap) { ok = false; break; } }
      if (!ok) continue; const ky = key(p.x, p.y, p.z); if (!cells.has(ky)) cells.set(ky, []); cells.get(ky).push(p.clone());
      L *= 0.75 + 0.5 * hash(j); f.set(flow[0] + (hash(j + 9) - 0.5) * 0.7, flow[1], flow[2] + (hash(j + 5) - 0.5) * 0.5); if (typeof flow === 'function') f.set(...flow(p, nn));
      f.addScaledVector(nn, -f.dot(nn)).normalize(); d.copy(f).multiplyScalar(1 - lift).addScaledVector(nn, lift).normalize(); sd.crossVectors(d, nn).normalize();
      const si = this.SI.slice(v * 4, v * 4 + 4), sw = this.SW.slice(v * 4, v * 4 + 4), col = this.C.slice(v * 3, v * 3 + 3), mm = this.M.slice(v * 3, v * 3 + 3), st = this.P.length / 3;
      const put = (x, light) => { this.P.push(x.x, x.y, x.z); this.N.push(rn.x, rn.y, rn.z); this.C.push(...col.map((h) => min(1, h * light))); this.SI.push(...si); this.SW.push(...sw); this.M.push(...mm); };
      const up = new THREE.Vector3().crossVectors(sd, d).normalize(); if (up.dot(nn) < 0) up.negate();
      for (let r = 0; r < segs; r++) for (let e = 0; e < 3; e++) { // cross-section: ridge + two edges
        const t = r / segs, rad = L * w * (r ? 0.86 : 0.8), sx = e === 0 ? 0 : e === 1 ? 1 : -1, sy = e === 0 ? 0.55 : -0.12;
        q.copy(p).addScaledVector(nn, -L * 0.1).addScaledVector(d, L * t).addScaledVector(f, L * bend * t * t).addScaledVector(sd, sx * rad).addScaledVector(up, sy * rad);
        rn.copy(nn).addScaledVector(sd, sx * 0.22).normalize(); put(q, lerp(0.86, tip, t));
      }
      q.copy(p).addScaledVector(d, L).addScaledVector(f, L * bend); rn.copy(nn); put(q, tip);
      const flip = q.copy(sd).cross(up).dot(d) < 0;
      const tri = (a, b, e) => (flip ? this.I.push(st + a, st + e, st + b) : this.I.push(st + a, st + b, st + e));
      for (let r = 0; r < segs - 1; r++) for (let e = 0; e < 3; e++) { const a = r * 3 + e, b = r * 3 + (e + 1) % 3; tri(a, a + 3, b); tri(b, a + 3, b + 3); }
      const r = (segs - 1) * 3; for (let e = 0; e < 3; e++) tri(r + e, segs * 3, r + (e + 1) % 3);
    }
  }
  /** Any BufferGeometry, rigid on one bone (or weighted by w(v)). c2 = colour at the local +Y end */
  prim(geo, { p = [0, 0, 0], rot, s = 1, color = '#fff', c2, bone = 'root', w, m = SKIN, mirror } = {}) {
    const g = geo, S = Array.isArray(s) ? s : [s, s, s], pa = g.attributes.position; g.computeBoundingBox();
    const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y, a = new THREE.Color(color), b = c2 && new THREE.Color(c2), c = new THREE.Color();
    for (const sg of mirror ? [1, -1] : [1]) {
      const R = rot || [0, 0, 0], M = new THREE.Matrix4().compose(V(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...R)), V(S)); if (sg < 0) M.premultiply(new THREE.Matrix4().makeScale(-1, 1, 1));
      const nm = new THREE.Matrix3().getNormalMatrix(M), base = this.P.length / 3, pv = new THREE.Vector3(), nv = new THREE.Vector3(), flip = M.determinant() < 0;
      const bn = typeof bone === 'string' && sg < 0 ? bone.replace(/L(\d*)(\||$)/g, 'R$1$2') : bone;
      for (let i = 0; i < pa.count; i++) {
        pv.fromBufferAttribute(pa, i); nv.fromBufferAttribute(g.attributes.normal, i); c.copy(a); if (b) c.lerp(b, (pv.y - y0) / (y1 - y0 || 1));
        pv.applyMatrix4(M); nv.applyMatrix3(nm).normalize(); this.vert(pv, nv, c, w ? w(pv) : bn, m);
      }
      const id = g.index ? g.index.array : [...Array(pa.count).keys()];
      for (let i = 0; i < id.length; i += 3) flip ? this.I.push(base + id[i], base + id[i + 2], base + id[i + 1]) : this.I.push(base + id[i], base + id[i + 1], base + id[i + 2]);
    }
    return this;
  }
  ball(p, r, color, bone, o = {}) { return this.prim(new THREE.SphereGeometry(1, o.seg || 10, o.rows || 7), { p, s: Array.isArray(r) ? r : [r, r, r], color, bone, ...o }); }
  cone(p, r, h, color, bone, o = {}) { const g = new THREE.ConeGeometry(r, h, o.seg || 8, 1, !o.closed); g.translate(0, h / 2, 0); return this.prim(g, { p, color, bone, ...o }); }
  /** Rounded tube through pts with radii rad; bones per point ('a|b' = joint). bands(t) → colour gives crisp stripes */
  tube(pts, rad, { bones, bone = 'root', color = '#fff', colors, bands, seg = 7, sub = 3, m = SKIN, flat = 1, mirror, caps = true } = {}) {
    for (const sg of mirror ? [1, -1] : [1]) {
      const cur = new THREE.CatmullRomCurve3(pts.map((p) => V(sg < 0 ? mir(p) : p)), false, 'catmullrom', 0.5), rc = new THREE.CatmullRomCurve3(rad.map((r) => new THREE.Vector3(r, 0, 0)), false, 'catmullrom', 0.4);
      const fix = (b) => (sg < 0 ? b.replace(/L(\d*)(\||$)/g, 'R$1$2') : b), wp = (bones || pts.map(() => bone)).map((b) => fix(b).split('|')), cp = colors && colors.map((c) => new THREE.Color(c)), c0 = new THREE.Color(color);
      const N = (pts.length - 1) * sub, rings = [], T = new THREE.Vector3(), prev = new THREE.Vector3(), nrm = new THREE.Vector3(0, 1, 0), bi = new THREE.Vector3();
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = cur.getPoint(t); cur.getTangent(t, T).normalize();
        if (i === 0) { if (abs(T.y) > 0.9) nrm.set(0, 0, 1); } else nrm.addScaledVector(T, -nrm.dot(T));
        nrm.addScaledVector(T, -nrm.dot(T)).normalize(); bi.crossVectors(T, nrm); prev.copy(T);
        const u = t * (pts.length - 1), k = min(floor(u), pts.length - 2), f = u - k, bw = {};
        for (const [set, w] of [[wp[k], 1 - f], [wp[k + 1], f]]) for (const b of set) if (w > 0.001) bw[b] = (bw[b] || 0) + w / set.length;
        const slope = N ? (rc.getPoint(min(1, t + 0.02)).x - rc.getPoint(max(0, t - 0.02)).x) / max(1e-4, cur.getPoint(min(1, t + 0.02)).distanceTo(cur.getPoint(max(0, t - 0.02)))) : 0;
        rings.push({ p, r: max(0.0005, rc.getPoint(t).x), n: nrm.clone(), b: bi.clone(), t: T.clone(), tn: -clamp(slope, -1, 1) * 0.8, w: Object.entries(bw), c: cp ? cp[k].clone().lerp(cp[k + 1], f) : c0, u: t });
      }
      if (caps) { // round off both ends
        const end = (r, dir) => [0.55, 0.95].map((a) => ({ ...r, p: r.p.clone().addScaledVector(r.t, dir * r.r * sin(a * PI / 2)), r: max(0.0004, r.r * cos(a * PI / 2)), tn: dir * a * 1.6 }));
        rings.unshift(...end(rings[0], -1).reverse()); rings.push(...end(rings[rings.length - 1], 1));
      }
      const q = new THREE.Vector3(), nn = new THREE.Vector3();
      const ring = (R, c) => { const st = this.P.length / 3; for (let j = 0; j < seg; j++) { const a = j / seg * PI * 2, x = cos(a), y = sin(a); nn.set(0, 0, 0).addScaledVector(R.b, x).addScaledVector(R.n, y); q.copy(R.p).addScaledVector(R.b, x * R.r).addScaledVector(R.n, y * R.r * flat); nn.addScaledVector(R.t, R.tn).normalize(); this.vert(q, nn, c, R.w, m); } return st; };
      let a = bands ? 0 : ring(rings[0], rings[0].c);
      for (let i = 1; i < rings.length; i++) {
        let b; if (bands) { const c = new THREE.Color(bands((rings[i].u + rings[i - 1].u) / 2)); a = ring(rings[i - 1], c); b = ring(rings[i], c); } else b = ring(rings[i], rings[i].c);
        for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; this.I.push(a + j, b + j, a + k, a + k, b + j, b + k); }
        a = b;
      }
    }
    return this;
  }
  /** Ray against the sculpted parts: nearest hit { p, n, v (vertex to copy weights from) } or null */
  hit(o, d) {
    let best = 1e9, bv = -1; const P = this.P, I = this.I; const O = V(o), D = V(d).normalize(), a = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), h = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
    const R2 = (this.edge * 2.4) ** 2, dx = D.x, dy = D.y, dz = D.z;
    for (let i = 0; i < this.solid; i += 3) {
      const A = I[i] * 3, wx = P[A] - o[0], wy = P[A + 1] - o[1], wz = P[A + 2] - o[2], al = wx * dx + wy * dy + wz * dz; if (wx * wx + wy * wy + wz * wz - al * al > R2) continue;
      const B = I[i + 1] * 3, C = I[i + 2] * 3; a.set(P[A], P[A + 1], P[A + 2]); e1.set(P[B] - a.x, P[B + 1] - a.y, P[B + 2] - a.z); e2.set(P[C] - a.x, P[C + 1] - a.y, P[C + 2] - a.z);
      h.crossVectors(D, e2); const det = e1.dot(h); if (det < 1e-10) continue; s.subVectors(O, a); const u = s.dot(h) / det; if (u < -0.01 || u > 1.01) continue; q.crossVectors(s, e1); const v = D.dot(q) / det; if (v < -0.01 || u + v > 1.01) continue;
      const t = e2.dot(q) / det; if (t > 0 && t < best) { best = t; bv = i; const w = 1 - u - v; n.set(0, 0, 0); for (const [x, y] of [[A, w], [B, u], [C, v]]) { n.x += this.N[x] * y; n.y += this.N[x + 1] * y; n.z += this.N[x + 2] * y; } }
    }
    return bv < 0 ? null : { p: O.addScaledVector(D, best), n: n.normalize(), v: I[bv] };
  }
  on(x, y, lift = 0) { const h = this.hit([x, y, 9], [0, 0, -1]); return h ? [x, y, h.p.z + lift] : [x, y, 0]; }
  wOf(v) { const nm = Object.keys(this.ix), r = []; for (let j = 0; j < 4; j++) if (this.SW[v * 4 + j] > 0) r.push([nm[this.SI[v * 4 + j]], this.SW[v * 4 + j]]); return r; }
  /** Crisp marking glued onto the surface: a disc of radius r (or [rx,ry]) seen along ray o→d */
  spot(o, d, r, color, { m = SKIN, seg = 10, lift = 0.006, bump = 0, mirror, star = 0 } = {}) {
    for (const sg of mirror ? [1, -1] : [1]) {
      const O = sg < 0 ? mir(o) : o, D = sg < 0 ? mir(d) : d, h = this.hit(O, D); if (!h) continue;
      const [rx, ry] = Array.isArray(r) ? r : [r, r], up = abs(h.n.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), X = new THREE.Vector3().crossVectors(up, h.n).normalize(), Y = new THREE.Vector3().crossVectors(h.n, X), c = new THREE.Color(color), w = this.wOf(h.v), q = new THREE.Vector3(), back = h.n.clone().negate().toArray();
      const at = (x, y, l) => { q.copy(h.p).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(h.n, rx + ry); const g = this.hit(q.toArray(), back); const G = g && g.p.distanceTo(h.p) < (rx + ry) * 1.6 ? g : { p: q.addScaledVector(h.n, -(rx + ry)), n: h.n, v: h.v }; return this.vert(G.p.addScaledVector(G.n, l), G.n, c, g ? this.wOf(G.v) : w, m); };
      const c0 = at(0, 0, lift + bump); let first = this.P.length / 3;
      for (let j = 0; j < seg; j++) { const a = j / seg * PI * 2, k = star && j % 2 ? star : 1; at(cos(a) * rx * k * 0.62, sin(a) * ry * k * 0.62, lift + bump * 0.75); }
      for (let j = 0; j < seg; j++) { const a = j / seg * PI * 2, k = star && j % 2 ? star : 1; at(cos(a) * rx * k, sin(a) * ry * k, lift * 0.4); }
      for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; this.I.push(c0, first + j, first + k, first + j, first + seg + j, first + k, first + k, first + seg + j, first + seg + k); }
    }
    return this;
  }
  /** Cartoon eyes on the sock/eye/pup/lid/low bones made by eyeRig(). slit < 1 narrows the pupil */
  eyes(p, r, { iris = '#5b3a1e', iris2, white = '#fffdf6', pupil = '#17101a', lid = '#888', lidEdge, ir = 0.62, pr = 0.4, slit = 1, seg = 16, glint = 1, low = true, sides = 'LR' } = {}) {
    const ringC = (c) => new THREE.Color(c), edge = lidEdge || '#' + ringC(lid).multiplyScalar(0.45).getHexString(), v = new THREE.Vector3(), n = new THREE.Vector3();
    for (const S of sides) {
      const o = V(S === 'L' ? p : mir(p)), sph = (th, a, R) => { n.set(sin(th) * cos(a), sin(th) * sin(a), cos(th)); return v.copy(n).multiplyScalar(r * R).add(o); };
      const strip = (bands) => { for (const [t0, c0, t1, c1, b0, b1, m] of bands) { const st = this.P.length / 3, A = ringC(c0), B = ringC(c1);
        for (let j = 0; j <= seg; j++) { const a = j / seg * PI * 2; this.vert(sph(typeof t0 === 'function' ? t0(a) : t0, a, 1), n, A, b0 + S, m); this.vert(sph(typeof t1 === 'function' ? t1(a) : t1, a, 1), n, B, b1 + S, m); }
        for (let j = 0; j < seg; j++) { const a = st + j * 2; this.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } };
      const pu = (a) => pr / sqrt((cos(a) / slit) ** 2 + sin(a) ** 2), hi = iris2 || '#' + ringC(iris).multiplyScalar(1.6).getHexString(), dark = '#' + ringC(iris).multiplyScalar(0.35).getHexString();
      strip([[0.001, pupil, pu, pupil, 'pup', 'pup', GLOSS], [pu, hi, ir * 0.9, iris, 'pup', 'pup', [0.1, 0, 0.12]], [ir * 0.9, dark, ir, dark, 'pup', 'pup', GLOSS], [ir, white, 1.15, white, 'pup', 'eye', [0.1, 0, 0.05]], [1.15, white, 1.75, white, 'eye', 'eye', [0.1, 0, 0.05]], [1.75, white, 2.6, white, 'eye', 'eye', GLOSS]]);
      if (glint) for (const [x, y, q] of [[0.3, 0.36, 0.2], [-0.26, -0.24, 0.1]]) { const g = new THREE.SphereGeometry(r * 1.035, 8, 2, 0, PI * 2, 0, q * glint); g.rotateX(PI / 2); g.rotateY(x); g.rotateX(-y); this.prim(g, { p: o.toArray(), color: '#fff', bone: 'sock' + S, m: [0.2, 0, 1] }); }
      for (const [b, s, c] of low ? [['lid', 1, lid], ['low', -1, lid]] : [['lid', 1, lid]]) { // half-shell + dark lip
        const st = this.P.length / 3, th = [0.05, 0.5, 0.95, 1.4, 1.4, PI / 2, PI / 2], R = [1.1, 1.11, 1.12, 1.12, 1.125, 1.115, 0.98], L = th.length;
        for (let i = 0; i < L; i++) for (let j = 0; j <= 12; j++) { const a = j / 12 * PI * 2; n.set(sin(th[i]) * cos(a), cos(th[i]) * s, sin(th[i]) * sin(a)); v.copy(n).multiplyScalar(r * R[i] * (b === 'low' ? 0.965 : 1)).add(o); this.vert(v, n, ringC(i > 3 ? edge : c), b + S, SKIN); }
        for (let i = 0; i < L - 1; i++) for (let j = 0; j < 12; j++) { const a = st + i * 13 + j, d = a + 13; s > 0 ? this.I.push(a, a + 1, d, a + 1, d + 1, d) : this.I.push(a, d, a + 1, a + 1, d, d + 1); }
      }
    }
    return this;
  }
  /** A drawn-on mouth: a lens-shaped line that opens by moving the jaw bone; mcL/mcR bones lift the corners.
   *  p = [x,y] on the face, w = half width, curve = smile depth */
  mouth([x0, y0], w, { curve = 0.05, line = 0.012, inside = '#4a1420', deep = '#240812', tongue = '#ff8a94', lift = 0.01, bone = this.rig.jaw.parent, nu = 14 } = {}) {
    const st = this.P.length / 3, nv = 5, cs = [deep, deep, inside, inside, tongue, '#2a0c14'].map((c) => new THREE.Color(c)), vs = [0, 0.05, 0.5, 0.52, 0.93, 1], p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1, x = x0 + u * w, y = y0 + curve * u * u, z = this.on(x, y)[2], th = line * sqrt(max(0, 1 - u * u * 0.85));
      for (let j = 0; j <= nv; j++) {
        const f = vs[j], wj = f * pow(1 - u * u, 0.55), wc = (abs(u) ** 2.5) * (1 - wj); p.set(x, y + th * (0.5 - f), z + lift); n.set(u * 0.5, -0.1, 1).normalize(); c.copy(cs[j]); if (j > 2 && j < 5 && abs(u) > 0.62) c.copy(cs[2]);
        this.vert(p, n, c, [[bone, 1 - wj - wc], ['jaw', wj], [u > 0 ? 'mcL' : 'mcR', wc]], [0.45, 0, 0]);
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = st + i * (nv + 1) + j, b = a + nv + 1; this.I.push(a, a + 1, b, a + 1, b + 1, b); }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('color', f(this.C, 3)); g.setAttribute('aMat', f(this.M, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4)); g.setAttribute('skinWeight', f(this.SW, 4)); g.setIndex(this.I); return g;
  }
}
const pow = Math.pow;

// ---------------------------------------------------------------- rig helpers
/** Adds sock/eye/pup/lid/low bones for both eyes. yaw turns them outwards, s stretches the whole eye */
export function eyeRig(rig, p, { yaw = 0, pitch = 0, s = [1, 1, 1], parent = 'head', roll = 0 } = {}) {
  for (const [S, q, y] of [['L', p, yaw], ['R', mir(p), -yaw]]) {
    rig['sock' + S] = { parent, p: q, rot: [pitch, y, S === 'L' ? roll : -roll], s };
    for (const b of ['eye', 'lid', 'low']) rig[b + S] = { parent: 'sock' + S, p: q }; rig['pup' + S] = { parent: 'eye' + S, p: q };
  }
}
export function mouthRig(rig, p, w, { parent = 'head', dir = [0, -1, 0] } = {}) { rig.jaw = { parent, p, dir }; rig.mcL = { parent, p: [p[0] + w, p[1], p[2]] }; rig.mcR = { parent, p: [p[0] - w, p[1], p[2]] }; }
/** Two-bone limb, both sides: bones h/k(/e)+L|R+n. plant: foot stays put on the ground while the body moves */
export function limbRig(rig, limbs, n, parent, hip, knee, foot, { end = false, plant = true } = {}) {
  for (const S of 'LR') {
    const f = S === 'L' ? (q) => q : mir, id = S + n;
    rig['h' + id] = { parent, p: f(hip) }; rig['k' + id] = { parent: 'h' + id, p: f(knee) }; if (end) rig['e' + id] = { parent: 'k' + id, p: f(foot) };
    limbs[id] = { parent, hip: f(hip), knee: f(knee), foot: f(foot), end, plant };
  }
}

// ---------------------------------------------------------------- creature runtime
function critterMat(o) {
  const m = charMat({ rim: 0.3, ...o }), first = m.onBeforeCompile, key = m.customProgramCacheKey(); m.userData.glow = { value: 1 };
  m.onBeforeCompile = (sh, r) => {
    first(sh, r); sh.uniforms.uGlow = m.userData.glow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMat; uniform float uGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vMat.z * uGlow;');
  };
  m.customProgramCacheKey = () => 'critter' + key; return m;
}
const geos = new Map(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), M1 = new THREE.Matrix4();
let serial = 0;
/**
 * def: { rig, limbs, build(kit), pose(P, F, c, anim), height, anims:{name: fadeSeconds}, chains:[[bone, gx, gz]...], wings(parent) , mat }
 * Bones rest at bind; pose functions ADD rotations/offsets and MULTIPLY scales through P, and set face values on F.
 */
export function createCreature(key, def) {
  const { rig, limbs = {} } = def, names = Object.keys(rig), NB = names.length, lnames = Object.keys(limbs), all = [...names, ...lnames], NC = all.length * 9;
  if (!geos.has(key)) { const k = new Kit(rig); def.build(k); geos.set(key, k.geometry()); }
  const mat = critterMat(def.mat), mesh = new THREE.SkinnedMesh(geos.get(key), mat), bones = {}, list = names.map((n) => {
    const b = bones[n] = new THREE.Bone(), d = rig[n], p = V(d.p); b.name = n; if (d.parent) { p.sub(V(rig[d.parent].p)); bones[d.parent].add(b); } b.position.copy(p); return b;
  });
  mesh.add(list[0]); list[0].updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list), new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, def.height * 0.5, 0), def.radius || def.height * 1.6);
  const rest = names.map((n, i) => ({ p: list[i].position.clone(), r: rig[n].rot || [0, 0, 0], s: rig[n].s || [1, 1, 1] }));
  for (const n of names) if (/^(lid|low)/.test(n)) bones[n].rotation.order = 'ZYX';
  const root = new THREE.Group(); root.name = key; root.add(mesh);
  const ix = Object.fromEntries(all.map((n, i) => [n, i * 9])), tgt = new Float64Array(NC), cur = new Float64Array(NC), from = new Float64Array(NC);
  const reset = (a) => { for (let i = 0; i < NC; i++) a[i] = i % 9 > 5 && i < NB * 9 ? 1 : 0; }; reset(cur); reset(from);
  const P = {
    p(n, x, y, z) { const i = ix[n]; if (i === undefined) return; tgt[i] += x; tgt[i + 1] += y; tgt[i + 2] += z; },
    r(n, x, y, z) { const i = ix[n]; if (i === undefined) return; tgt[i + 3] += x; tgt[i + 4] += y; tgt[i + 5] += z; },
    s(n, x, y, z) { const i = ix[n]; if (i === undefined) return; tgt[i + 6] *= x; tgt[i + 7] *= y; tgt[i + 8] *= z; },
    /** squash (<0) / stretch (>0) keeping volume */
    sq(n, v) { const k = 1 / sqrt(max(0.2, 1 + v)); P.s(n, k, 1 + v, k); },
    /** limb: 1 = foot follows the body instead of the ground */
    loose(n, v) { const i = ix[n]; if (i !== undefined) tgt[i + 6] = max(tgt[i + 6], v); },
    looseAll(v) { for (const n of lnames) P.loose(n, v); },
  };
  const F = {}, c = { t: 0, T: hash(++serial) * 40, ph: 0, sp: 0, s: null, seed: serial * 7.3, dt: 0, time: 0 };
  const lim = lnames.map((n) => {
    const l = limbs[n], H = V(l.hip), K = V(l.knee), E = V(l.foot), pp = V(rig[l.parent].p), dir = E.clone().sub(H), u = K.clone().sub(H), w = E.clone().sub(K);
    const pole = u.clone().addScaledVector(dir, -u.dot(dir) / dir.lengthSq()); if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1); pole.normalize();
    return { n, i: ix[n], foot: E, local: E.clone().sub(pp), hip: H.clone().sub(pp), l1: u.length(), l2: w.length(), u: u.clone().normalize(), w: w.clone().normalize(), pole, hb: bones['h' + n], kb: bones['k' + n], eb: l.end ? bones['e' + n] : null, par: l.parent, plant: l.plant };
  });
  const pars = [...new Set(lim.map((l) => l.par))].map((n) => { const ch = []; for (let b = n; b && b !== names[0]; b = rig[b].parent) ch.push(bones[b]); return { n, ch, m: new THREE.Matrix4(), inv: new THREE.Matrix4(), q: new THREE.Quaternion() }; });
  for (const l of lim) l.pr = pars.find((p) => p.n === l.par);
  const spring = { x: 0, vx: 0, z: 0, vz: 0, px: 0, pz: 0, py: 0, ry: 0, by: 0, bz: 0, init: false };
  const chains = (def.chains || []).map(([n, gx, gz]) => [ix[n] / 9, gx, gz]);
  let anim = '', w = 1, fade = 0.12, blink = 1 + hash(serial) * 3, flashV = 0;

  const face = () => {
    const bl = blink < 0.14 ? sin(clamp(blink / 0.14, 0, 1) * PI) : 0, lid = max(F.lid, bl), low = max(F.low, bl);
    for (const S of ['L', 'R']) {
      const g = S === 'L' ? 1 : -1;
      P.r('eye' + S, -F.ly * 0.45 + (F.roll ? sin(F.roll * g) * 0.35 : 0), F.lx * 0.36 - g * F.cross * 0.4 + (F.roll ? cos(F.roll * g) * 0.4 : 0), 0); P.s('pup' + S, F.pup, F.pup, 1 + (1 - F.pup) * 0.22);
      P.r('lid' + S, -1 + 1.95 * lid - 0.62 * lid * lid, 0, g * F.ang * 0.5 * (1 - bl)); P.r('low' + S, 1.25 - low, 0, -g * F.lowAng * 0.4); P.s('sock' + S, F.wide, F.wide, 1);
      P.p('brow' + S, 0, F.brow * (def.browUp || 0.05), 0); P.r('brow' + S, 0, 0, g * F.ang * 0.6);
      P.p('mc' + S, 0, F.smile * (def.lip || 0.04), 0);
    }
    const d = rig.jaw && rig.jaw.dir, j = F.jaw * (def.gape || 0.12); if (d) P.p('jaw', d[0] * j, d[1] * j, d[2] * j);
  };
  const api = {
    root, mesh, bones, height: def.height, mat, state: c, muzzle: new THREE.Object3D(),
    flash(a) { if (a !== flashV) { flashV = a; mat.userData.flash.value.w = clamp(a || 0, 0, 1); } },
    update(dt, s) {
      dt = dt > 0 && dt < 1e3 ? min(dt, 0.1) : 0; s = s || api; const a = s.anim in def.anims ? s.anim : 'idle';
      if (a !== anim) { from.set(cur); for (let i = 0; i < NB; i++) for (let j = 3; j < 6; j++) from[i * 9 + j] -= PI * 2 * Math.round(from[i * 9 + j] / (PI * 2)); // a full spin ends where it began
        w = anim ? 0 : 1; anim = a; fade = def.anims[a] || 0.12; c.time = 0; }
      c.s = s; c.dt = dt; c.T += dt; c.time += dt; c.t = Number.isFinite(s.t) ? s.t : 0; c.sp = clamp(Number.isFinite(s.speed) ? s.speed : 0.5, 0, 1.5); c.ph += dt * (def.pace || 2.2) * (0.35 + 0.65 * c.sp);
      blink -= dt; if (blink < 0) blink = 1.2 + hash(c.T) * 3.5;
      reset(tgt); F.lid = 0.14; F.low = 0; F.lowAng = 0; F.ang = 0.35; F.brow = 0; F.jaw = 0; F.smile = 0; F.lx = F.ly = 0; F.pup = 1; F.cross = 0; F.roll = 0; F.wide = 1; F.glow = 1;
      def.pose(P, F, c, a, api); face(); mat.userData.glow.value = F.glow;
      w = min(1, w + dt / fade); const k = w * w * (3 - 2 * w); for (let i = 0; i < NC; i++) { const v = from[i] + (tgt[i] - from[i]) * k; cur[i] = v === v ? v : 0; }
      if (dt > 1e-4) { // follow-through for ears, antennae, tails: a damped spring dragged around by the body's motion
        const o = root.position, S = spring, by = cur[1] + (ix.body !== undefined ? cur[ix.body + 1] : 0), bz = cur[2] + (ix.body !== undefined ? cur[ix.body + 2] : 0), cy = cos(root.rotation.y), sy = sin(root.rotation.y);
        if (!S.init) { S.init = true; S.px = o.x; S.pz = o.z; S.py = o.y; S.ry = root.rotation.y; S.by = by; S.bz = bz; }
        const wx = (o.x - S.px) / dt, wz = (o.z - S.pz) / dt; let ry = root.rotation.y - S.ry; ry -= PI * 2 * Math.round(ry / (PI * 2)); const H = def.height;
        const fz = clamp((wx * sy + wz * cy + (bz - S.bz) / dt) / H, -4, 4), fx = clamp(ry / dt * 0.5 + (wx * cy - wz * sy) / H * 0.5, -4, 4), fy = clamp((o.y - S.py + by - S.by) / dt / H, -5, 5);
        const tx = clamp(-fz * 0.1 - fy * 0.16, -0.7, 0.7), tz = clamp(fx * 0.14, -0.6, 0.6); S.px = o.x; S.pz = o.z; S.py = o.y; S.ry = root.rotation.y; S.by = by; S.bz = bz;
        for (let n = Math.ceil(dt / 0.009), h = dt / n; n > 0; n--) { S.vx += ((tx - S.x) * 260 - S.vx * 13) * h; S.x += S.vx * h; S.vz += ((tz - S.z) * 260 - S.vz * 13) * h; S.z += S.vz * h; }
      }
      for (let i = 0; i < NB; i++) { const b = list[i], r = rest[i], o = i * 9; b.position.set(r.p.x + cur[o], r.p.y + cur[o + 1], r.p.z + cur[o + 2]); b.rotation.set(r.r[0] + cur[o + 3], r.r[1] + cur[o + 4], r.r[2] + cur[o + 5]); b.scale.set(max(1e-3, r.s[0] * cur[o + 6]), max(1e-3, r.s[1] * cur[o + 7]), max(1e-3, r.s[2] * cur[o + 8])); }
      for (const [i, gx, gz] of chains) { list[i].rotation.x += spring.x * gx; list[i].rotation.z += spring.z * gz; }
      for (const p of pars) { p.m.identity(); for (const b of p.ch) { b.updateMatrix(); p.m.premultiply(b.matrix); } p.inv.copy(p.m).invert(); p.q.setFromRotationMatrix(M1.extractRotation(p.m)); }
      for (const l of lim) {
        const i = l.i, lo = l.plant ? clamp(cur[i + 6], 0, 1) : 1; v1.set(l.foot.x + cur[i], l.foot.y + cur[i + 1], l.foot.z + cur[i + 2]).applyMatrix4(l.pr.inv);
        v2.set(l.local.x + cur[i], l.local.y + cur[i + 1], l.local.z + cur[i + 2]); v1.lerp(v2, lo).sub(l.hip); // target relative to the hip, in the parent's space
        const L = l.l1 + l.l2; let d = v1.length(); if (d < 1e-4) { v1.set(0, -1e-3, 0); d = 1e-3; } v1.multiplyScalar(1 / d); d = clamp(d, abs(l.l1 - l.l2) + 0.02 * L, L * 0.998);
        const A = (l.l1 * l.l1 - l.l2 * l.l2 + d * d) / (2 * d), h = sqrt(max(0, l.l1 * l.l1 - A * A)); v3.copy(l.pole).addScaledVector(v1, -l.pole.dot(v1)); if (v3.lengthSq() < 1e-6) v3.set(0, 0, 1); v3.normalize();
        v4.copy(v1).multiplyScalar(A).addScaledVector(v3, h); v2.copy(v1).multiplyScalar(d).sub(v4).normalize(); v4.normalize();
        l.hb.quaternion.setFromUnitVectors(l.u, v4); Q.setFromUnitVectors(l.w, v2); l.kb.quaternion.copy(l.hb.quaternion).invert().multiply(Q);
        if (l.eb) { l.eb.rotation.set(cur[i + 3], cur[i + 4], cur[i + 5]); Q2.copy(l.pr.q).multiply(Q).invert(); if (l.plant) Q2.slerp(Q.invert(), lo); else Q2.copy(Q.invert()); l.eb.quaternion.premultiply(Q2); } // feet keep level
      }
      def.after?.(api, c, a, dt);
    },
    dispose() { mat.dispose(); mesh.skeleton.dispose(); },
  };
  if (def.muzzle) { const [b, p] = def.muzzle; api.muzzle.position.copy(V(p).sub(V(rig[b].p))); bones[b].add(api.muzzle); }
  def.setup?.(api); api.update(0, { anim: 'idle', t: 0, speed: 0 }); return api;
}
/** One leg's walk cycle: planted half, lifted half */
export function gait(P, n, ph, stride, lift, out = 0) { const u = ph - floor(ph), sw = u > 0.55; const z = sw ? lerp(-0.5, 0.5, sm(0.55, 1, u)) : 0.5 - u / 0.55, y = sw ? sin((u - 0.55) / 0.45 * PI) : 0; P.p(n, out * y, y * lift, z * stride); }

// ---------------------------------------------------------------- shared pest acting
const ANIMS = { idle: 0.18, walk: 0.14, windup: 0.12, attack: 0.05, stunned: 0.15, inhaled: 0.1, hurt: 0.04, defeat: 0.06 };
/** o: legs [[limb, phase]], h body pivot height, top = pivot to back (rests on it when beaten), stride, lift, bob */
function act(P, F, c, a, { legs = [], h = 0.4, top = 0.35, stride = 0.22, lift = 0.1, bob = 0.03, gapeAttack = 1 }) {
  const { t, T, ph, sp } = c;
  const kick = (amp, f) => { for (let i = 0; i < legs.length; i++) { const n = legs[i][0]; P.loose(n, 1); P.p(n, sin(T * f + i * 2.1) * amp * 0.5, sin(T * f * 1.1 + i * 1.7) * amp, cos(T * f + i * 1.3) * amp); } };
  if (a === 'idle') {
    const b = sin(T * 2.6), g = gaze(T, c.seed); P.sq('root', b * 0.022); P.p('body', 0, b * 0.012, 0); P.r('head', 0.05 * sin(T * 1.3), g * 0.32, 0.07 * gaze(T, c.seed + 5, 2.3)); F.lx = g * 0.8; F.ly = gaze(T, c.seed + 3, 2.1) * 0.35; F.smile = 0.3; F.ang = 0.3;
  } else if (a === 'walk') {
    for (const [n, o] of legs) gait(P, n, ph + o, stride * (0.6 + 0.5 * sp), lift);
    const b = abs(sin(ph * PI * 2)); P.p('body', 0, bob * b, 0); P.r('body', 0.05 + 0.05 * sp, 0.05 * sin(ph * PI * 2), 0.06 * sin(ph * PI * 2)); P.r('head', -0.05 + 0.05 * cos(ph * PI * 4), -0.06 * sin(ph * PI * 2), -0.05 * sin(ph * PI * 2)); P.sq('root', 0.04 * (b - 0.5)); F.smile = 0.4; F.lid = 0.18;
  } else if (a === 'windup') {
    const e = outBack(t * 1.6), q = t * t, sh = sin(T * 70) * 0.014 * q; P.p('body', sh, -0.07 * e, -0.13 * e); P.r('body', -0.24 * e, 0, sh * 2); P.sq('root', -0.13 * e - 0.05 * q); P.r('head', 0.18 * e, 0, 0); F.ang = 1; F.lid = 0.3; F.low = 0.3; F.brow = -0.6; F.pup = 0.8; F.smile = -0.4; F.ly = 0.2;
  } else if (a === 'attack') {
    const k = pulse(t, 0, 0.16, 0.5, 1), z = 1 + 0.16 * k; P.p('body', 0, 0.04 * k, 0.2 * k); P.r('body', 0.2 * k, 0, 0); P.s('root', 1 - 0.07 * k, 1 - 0.07 * k, z); P.r('head', -0.22 * k, 0, 0); F.jaw = k * gapeAttack; F.ang = 0.9; F.lid = 0.2 * (1 - k); F.brow = 0.3; F.smile = 0.6 * k;
  } else if (a === 'stunned') {
    P.r('body', 0.1 * sin(T * 4), 0.1 * cos(T * 2.7), 0.14 * cos(T * 4)); P.p('body', 0.03 * sin(T * 4), -0.05, 0); P.r('head', 0.14 * cos(T * 4), 0.12 * sin(T * 3), 0.26 * sin(T * 4)); P.sq('root', -0.05 + 0.02 * sin(T * 8)); F.lid = 0.34; F.low = 0.1; F.ang = -0.5; F.roll = T * 7; F.pup = 0.72; F.jaw = 0.32 + 0.08 * sin(T * 5); F.smile = -0.5; F.brow = 0.4;
    for (const [n, o] of legs) P.p(n, 0.03 * sin(o * 9), 0, 0);
  } else if (a === 'inhaled') {
    const j = sin(T * 47) * 0.02; P.s('root', 0.8 + j, 0.84 - j, 1.42); P.p('root', j, 0.12, 0); P.r('body', -0.12 + 0.05 * sin(T * 31), 0.12 * sin(T * 23), 0.16 * sin(T * 27)); P.r('head', -0.2, 0.2 * sin(T * 19), 0); kick(0.14, 26); F.lid = -0.1; F.ang = -1; F.brow = 1.3; F.jaw = 0.9 + 0.15 * sin(T * 30); F.pup = 0.55; F.wide = 1.14; F.smile = -0.7;
  } else if (a === 'hurt') {
    const k = (1 - sm(0.25, 1, t)), r = sin(t * 22) * exp(-t * 4); P.s('root', 1 + 0.26 * k * cos(t * 9), 1 - 0.3 * k * cos(t * 9), 1 + 0.1 * k); P.p('body', 0.05 * r, 0, -0.12 * k); P.r('body', -0.45 * k, 0, 0.3 * r); P.r('head', 0.2 * k, 0.5 * r, 0); F.lid = k + 0.1 * (1 - k); F.low = k; F.ang = 0.8 * (1 - k) + 0.5 * k; F.lowAng = -0.62 * k; F.jaw = 0.75 * k; F.smile = -0.8 * k; F.brow = -0.6 * k;
  } else if (a === 'defeat') {
    const u = clamp(t / 0.42, 0, 1), up = 4 * u * (1 - u), b = t > 0.42 ? abs(sin((t - 0.42) * 16)) * exp(-(t - 0.42) * 13) : 0, land = sm(0.36, 0.44, t); P.p('body', 0, up * 0.75 + (top - h) * sm(0.1, 0.42, t) + b * 0.22, -0.12 * u); P.r('body', -PI * outBack(u * 0.94) * (0.98), 0, 0.12 * sin(t * 30) * land * (1 - t)); P.r('head', -0.25 * land, 0, 0.1 * sin(t * 26) * land);
    kick(0.09 * (1 - 0.6 * land), 24); F.roll = T * 9; F.lid = lerp(0, 0.5, land); F.ang = -0.8; F.pup = 0.6; F.jaw = 0.8 - 0.3 * land; F.smile = -0.8; F.brow = 0.8; const g = sm(0.86, 1, t), pf = 1 + 0.25 * sin(sm(0.76, 0.9, t) * PI); P.s('root', pf * (1 - g) + 0.001, pf * (1 - g) + 0.001, pf * (1 - g) + 0.001);
  }
}
const SIX = [['L1', 0], ['R1', 0.5], ['L2', 0.5], ['R2', 0], ['L3', 0], ['R3', 0.5]];
const EIGHT = [['L1', 0], ['R1', 0.5], ['L2', 0.5], ['R2', 0], ['L3', 0.05], ['R3', 0.55], ['L4', 0.55], ['R4', 0.05]];
const DEFS = {};
const HARD = [0.24, 0, 0], SATIN = [0.42, 0, 0], FUR = [0.95, 0, 0];

// ---------------------------------------------------------------- dust bunny
DEFS.dustbunny = () => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, 0.36, 0] }, ear1L: { parent: 'body', p: [0.14, 0.64, -0.02] }, ear1R: { parent: 'body', p: [-0.14, 0.64, -0.02] }, ear2L: { parent: 'ear1L', p: [0.21, 0.88, -0.05] }, ear2R: { parent: 'ear1R', p: [-0.21, 0.88, -0.05] }, ftL: { parent: 'root', p: [0.17, 0.06, 0.06] }, ftR: { parent: 'root', p: [-0.17, 0.06, 0.06] }, tail: { parent: 'body', p: [0, 0.3, -0.34] }, armL: { parent: 'body', p: [0.3, 0.32, 0.16] }, armR: { parent: 'body', p: [-0.3, 0.32, 0.16] }, browL: { parent: 'body', p: [0.13, 0.62, 0.32] }, browR: { parent: 'body', p: [-0.13, 0.62, 0.32] } };
  eyeRig(rig, [0.128, 0.46, 0.27], { yaw: 0.16, s: [0.95, 1.12, 0.8], parent: 'body' }); mouthRig(rig, [0, 0.29, 0.33], 0.09, { parent: 'body', dir: [0, -1, -0.38] });
  const G = '#8d81a3', D = '#6d6187', W = '#c4bad2';
  return {
    rig, height: 0.95, pace: 1.9, anims: ANIMS, gape: 0.11, lip: 0.025, browUp: 0.04, chains: [['ear1L', 1.5, 1], ['ear1R', 1.5, 1], ['ear2L', 1.8, 1.4], ['ear2R', 1.8, 1.4]], muzzle: ['body', [0, 0.32, 0.4]],
    build(k) {
      k.part([
        { p: [0, 0.38, 0], r: [0.37, 0.34, 0.33], color: G, bone: 'body' }, { p: [0.23, 0.24, 0.06], r: [0.17, 0.15, 0.18], color: D, bone: 'body', mirror: true }, { p: [0, 0.2, -0.05], r: [0.28, 0.14, 0.24], color: D, bone: 'body' },
        { p: [0, 0.62, 0.02], r: [0.2, 0.13, 0.18], color: G, bone: 'body' }, { p: [0.2, 0.32, 0.2], r: [0.13, 0.1, 0.1], color: W, bone: 'body', mirror: true }, { p: [0, 0.33, -0.33], r: 0.13, color: W, bone: 'tail', k: 0.05 },
        { s: 'limb', a: [0.13, 0.62, -0.02], b: [0.2, 0.86, -0.05], r: 0.07, r2: 0.095, color: G, bone: 'ear1L', mirror: true, k: 0.05 }, { s: 'limb', a: [0.21, 0.88, -0.05], b: [0.3, 1.03, 0.0], r: 0.09, r2: 0.045, color: G, bone: 'ear2L', mirror: true, k: 0.04 },
        { p: [0.17, 0.065, 0.08], r: [0.1, 0.065, 0.15], color: W, bone: 'ftL', mirror: true, k: 0.02 }, { p: [0.32, 0.31, 0.17], r: [0.07, 0.065, 0.075], color: W, bone: 'armL', mirror: true, k: 0.03 },
      ], { cell: 0.052, k: 0.07, m: FUR, cav: 0.7, tuft: { gap: 0.08, size: (x, y, z, nx, ny, nz) => (y < 0.1 || (nz > 0.45 && y > 0.18 && y < 0.6 && abs(x) < 0.24) || (y > 0.72 && nz > 0.3) ? 0 : y > 0.74 ? 0.065 : 0.12), flow: [0, -0.8, -0.5], lift: 0.34, segs: 2, w: 0.55, bend: 0.1, tip: 1.22 } });
      k.spot([0.205, 0.86, 1], [0, 0, -1], [0.042, 0.1], '#e9b7c6', { mirror: true, m: FUR });
      k.eyes([0.128, 0.46, 0.27], 0.125, { iris: '#7a4fa0', lid: D, ir: 0.86, pr: 0.66 });
      k.mouth([0, 0.295], 0.085, { curve: 0.03, line: 0.014 });
      for (const x of [0.021, -0.021]) k.prim(rbox(0.04, 0.06, 0.026), { p: [x, 0.272, k.on(x, 0.275)[2] + 0.018], color: '#fffaf0', bone: 'body', m: SATIN });
      k.tube([[0.03, 0.608, 0.33], [0.13, 0.65, 0.33], [0.22, 0.62, 0.28]], [0.018, 0.026, 0.01], { bone: 'browL', color: '#5d5270', mirror: true, seg: 5, sub: 2 });
      // things it has rolled over: a button, a paper clip, a crumb
      const b = k.hit([0.8, 0.9, 0.5], [-0.62, -0.6, -0.4]).p; k.prim(new THREE.CylinderGeometry(0.075, 0.075, 0.026, 14), { p: [b.x + 0.03, b.y + 0.03, b.z + 0.02], rot: [0.5, 0, -0.85], color: '#e0524d', bone: 'body', m: HARD }); k.prim(new THREE.TorusGeometry(0.066, 0.014, 5, 14).rotateX(PI / 2), { p: [b.x + 0.04, b.y + 0.042, b.z + 0.026], rot: [0.5, 0, -0.85], color: '#f0736a', bone: 'body', m: HARD });
      k.tube([[-0.42, 0.42, 0.08], [-0.43, 0.56, 0.02], [-0.4, 0.58, -0.05], [-0.42, 0.44, 0.0], [-0.42, 0.42, 0.05], [-0.42, 0.52, 0.03]], [0.011, 0.011, 0.011, 0.011, 0.011, 0.011], { bone: 'body', color: '#cfd8e6', m: [0.25, 0.9, 0], seg: 4, sub: 2 });
    },
    pose(P, F, c, a) {
      const { t, T } = c; act(P, F, c, a, { h: 0.36, top: 0.42 }); const hop = (u, H, s = 1) => { const air = clamp((u - 0.22) / 0.6, 0, 1), y = 4 * air * (1 - air), sq = u < 0.22 ? -sin(u / 0.22 * PI) * 0.2 : u > 0.82 ? -sin((u - 0.82) / 0.18 * PI) * 0.22 : 0.16 * (1 - y); P.p('root', 0, y * H, 0); P.sq('root', sq * s); P.r('body', 0.22 * cos(air * PI) * (air > 0 && air < 1 ? -1 : 0), 0, 0); for (const S of 'LR') { P.r('ft' + S, 0.9 * y, 0, 0); P.p('ft' + S, 0, -0.03 * y, 0); } const e = (air > 0 && air < 1 ? cos(air * PI) : 0) * 0.6; P.r('ear1L', -e, 0, 0); P.r('ear1R', -e, 0, 0); P.r('ear2L', -e, 0, 0); P.r('ear2R', -e, 0, 0); return y; };
      P.r('ear2L', 0, 0, 0.12 * sin(T * 2.1)); P.r('ear2R', 0, 0, 0.12 * sin(T * 2.4 + 1)); P.r('armL', 0, 0, 0.1 * sin(T * 3)); P.r('tail', 0, 0.25 * sin(T * 5), 0);
      if (a === 'walk') { hop(c.ph - floor(c.ph), 0.2 + 0.14 * c.sp); P.p('armL', 0, 0.02, 0); P.p('armR', 0, 0.02, 0); }
      if (a === 'windup') { P.r('ear1L', -0.7 * t, 0, -0.3 * t); P.r('ear1R', -0.7 * t, 0, 0.3 * t); }
      if (a === 'attack') { const u = clamp(t / 0.6, 0, 1); P.p('root', 0, 4 * u * (1 - u) * 0.35, 0); P.r('ear1L', -0.8 * (1 - t), 0, 0); P.r('ear1R', -0.8 * (1 - t), 0, 0); P.p('armL', 0, 0.06 * (1 - t), 0.05); P.p('armR', 0, 0.06 * (1 - t), 0.05); }
      if (a === 'inhaled' || a === 'defeat') for (const S of 'LR') { P.r('ft' + S, sin(T * 30 + (S === 'L' ? 0 : 2)) * 0.8, 0, 0); P.r('ear1' + S, a === 'defeat' ? -0.6 - 0.75 * sm(0.2, 0.45, t) : -0.6, 0, sin(T * 21) * 0.2); if (a === 'defeat') P.p('ft' + S, 0, sm(0.05, 0.3, t) * 0.62 + 4 * clamp(t / 0.42, 0, 1) * (1 - clamp(t / 0.42, 0, 1)) * 0.5, 0); }
      if (a === 'stunned') { P.r('ear1L', 0.3, 0, -0.9); P.r('ear1R', 0.3, 0, 0.9); }
    },
  };
};

// ---------------------------------------------------------------- roach
DEFS.roach = () => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, 0.34, -0.05] }, head: { parent: 'body', p: [0, 0.46, 0.2] }, elL: { parent: 'body', p: [0.06, 0.6, 0.08] }, elR: { parent: 'body', p: [-0.06, 0.6, 0.08] }, an1L: { parent: 'head', p: [0.1, 0.74, 0.3] }, an1R: { parent: 'head', p: [-0.1, 0.74, 0.3] }, an2L: { parent: 'an1L', p: [0.2, 0.96, 0.3] }, an2R: { parent: 'an1R', p: [-0.2, 0.96, 0.3] }, browL: { parent: 'head', p: [0.12, 0.7, 0.45] }, browR: { parent: 'head', p: [-0.12, 0.7, 0.45] } }, limbs = {};
  const LG = [[1, [0.18, 0.3, 0.14], [0.38, 0.34, 0.24], [0.42, 0.035, 0.34]], [2, [0.22, 0.28, -0.05], [0.46, 0.36, -0.06], [0.52, 0.035, -0.06]], [3, [0.18, 0.28, -0.22], [0.4, 0.38, -0.34], [0.44, 0.035, -0.46]]];
  for (const [n, h, kn, f] of LG) limbRig(rig, limbs, n, 'body', h, kn, f);
  eyeRig(rig, [0.115, 0.56, 0.4], { yaw: 0.14, s: [0.92, 1.12, 0.8] }); mouthRig(rig, [0, 0.36, 0.48], 0.13, { dir: [0, -1, -0.38] });
  const B = '#a0522d', DK = '#6b2f18', T1 = '#f0c08a';
  return {
    rig, limbs, height: 0.95, pace: 2.6, anims: ANIMS, gape: 0.13, lip: 0.045, browUp: 0.05, chains: [['an1L', 1.6, 1.2], ['an1R', 1.6, 1.2], ['an2L', 2, 1.6], ['an2R', 2, 1.6]], muzzle: ['head', [0, 0.36, 0.6]],
    build(k) {
      k.part([ // face + ribbed underside
        { p: [0, 0.47, 0.3], r: [0.26, 0.235, 0.2], color: T1, bone: 'head' }, { p: [0.12, 0.36, 0.36], r: [0.13, 0.1, 0.12], color: T1, bone: 'head', mirror: true }, { p: [0, 0.29, 0.36], r: [0.12, 0.07, 0.1], color: T1, bone: 'jaw', k: 0.05 },
        { p: [0, 0.29, -0.12], r: [0.25, 0.15, 0.36], color: '#c98650', bone: 'body', k: 0.05 },
      ], { cell: 0.054, k: 0.08, m: SATIN });
      const sh = { cell: 0.063, k: 0.03, m: HARD, cav: 0.6, shade: 0.3 };
      k.part([{ p: [0, 0.55, 0.14], r: [0.315, 0.25, 0.2], rot: [-0.35, 0, 0], color: DK, bone: 'head' }, { p: [0, 0.6, 0.18], r: [0.24, 0.2, 0.16], color: B, bone: 'head' }, { op: 'cut', p: [0, 0.4, 0.4], r: [0.3, 0.28, 0.24], k: 0.04 }], sh); // hood
      k.part([{ p: [0.09, 0.43, -0.18], r: [0.255, 0.25, 0.42], rot: [0.12, -0.05, -0.12], color: B, bone: 'elL' }, { p: [0.05, 0.34, -0.5], r: [0.14, 0.13, 0.2], rot: [0.2, 0, 0], color: DK, bone: 'elL', k: 0.1 }, { op: 'cut', p: [0, 0.08, -0.15], r: [0.5, 0.2, 0.8], k: 0.03 }, { op: 'cut', s: 'box', p: [-0.5, 0.4, -0.2], size: [1.012, 2, 2], round: 0.01, k: 0.035 }], { ...sh, flip: true });
      k.tube([[0.06, 0.27, -0.42], [0.09, 0.26, -0.6], [0.15, 0.31, -0.74]], [0.025, 0.02, 0.006], { bone: 'body', color: DK, mirror: true, seg: 5, sub: 1 });
      for (const [n, h, kn, f] of LG) k.tube([h, [(h[0] + kn[0]) / 2, (h[1] + kn[1]) / 2 + 0.03, (h[2] + kn[2]) / 2], kn, [(f[0] + kn[0]) / 2 + 0.01, 0.17, (f[2] + kn[2]) / 2], [f[0], 0.05, f[2]], [f[0] + 0.03, 0.035, f[2] + 0.07]], [0.05, 0.055, 0.05, 0.036, 0.045, 0.036], { bones: ['hL' + n, 'hL' + n, `hL${n}|kL${n}`, 'kL' + n, 'kL' + n, 'kL' + n], colors: [DK, DK, DK, B, '#4a2012', '#4a2012'], mirror: true, seg: 6, sub: 1, m: SATIN });
      k.tube([[0.09, 0.7, 0.3], [0.13, 0.84, 0.34], [0.2, 0.96, 0.3], [0.32, 1.06, 0.14], [0.42, 1.0, -0.06]], [0.026, 0.02, 0.018, 0.016, 0.026], { bones: ['an1L', 'an1L', 'an1L|an2L', 'an2L', 'an2L'], color: DK, mirror: true, seg: 5, sub: 2, m: SATIN });
      k.eyes([0.115, 0.56, 0.4], 0.12, { iris: '#7a3a12', iris2: '#e08a3a', lid: B, ir: 0.6, pr: 0.4 });
      k.mouth([0, 0.365], 0.14, { curve: 0.045, line: 0.016 });
      for (const [x, y] of [[0.05, 0.352], [-0.045, 0.352]]) k.prim(rbox(0.056, 0.056, 0.026), { p: [x, y, k.on(x, y)[2] + 0.016], color: '#fffaf0', bone: 'head', m: SATIN });
      k.tube([[0.02, 0.675, 0.485], [0.12, 0.72, 0.485], [0.23, 0.7, 0.4]], [0.022, 0.032, 0.014], { bone: 'browL', color: '#3c190c', mirror: true, seg: 6, sub: 2 });
    },
    pose(P, F, c, a) {
      const { t, T } = c; act(P, F, c, a, { legs: SIX, h: 0.34, top: 0.4, stride: 0.26 }); const w = (x, y) => { for (const [S, g] of [['L', 1], ['R', -1]]) { P.r('an1' + S, x + 0.08 * sin(T * 3 + g), 0, -g * y + 0.06 * sin(T * 2.2 + g * 2)); P.r('an2' + S, x * 0.8 + 0.12 * sin(T * 3.4 + g * 1.4), 0, 0); } }, el = (o, f = 0) => { for (const [S, g] of [['L', 1], ['R', -1]]) P.r('el' + S, -o * 0.55, g * o * 0.35, g * (o * 0.65 + f)); };
      if (a === 'windup') { w(-0.7 * t, -0.1); el(0.35 * t, 0.06 * sin(T * 60) * t); gait(P, 'L1', T * 3.2, 0.24, 0.1); gait(P, 'R1', T * 3.2 + 0.5, 0.24, 0.1); P.r('head', 0.12 * t, 0, 0); }
      else if (a === 'attack') { const k = 1 - sm(0.8, 1, t); for (const [n, o] of SIX) gait(P, n, T * 6 + o, 0.36 * k, 0.12 * k); w(-1.1 * k, 0); el(0.8 * k, 0.12 * sin(T * 70) * k); P.r('head', 0.3 * k, 0, 0); F.jaw = 0.35 * k; F.smile = k; F.lid = 0.25; }
      else if (a === 'inhaled') { w(-0.9, 0.2); el(0.7, 0.2 * sin(T * 50)); } else if (a === 'defeat') { w(-0.3 - 0.95 * sm(0.15, 0.42, t), 0.3); el(0.4 * (1 - t)); } else if (a === 'stunned') { w(0.6, 0.5); el(0.12); } else w(0, 0);
    },
  };
};

// ---------------------------------------------------------------- gecko
DEFS.gecko = () => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, 0.3, -0.05] }, head: { parent: 'body', p: [0, 0.4, 0.16] }, tail1: { parent: 'body', p: [0, 0.3, -0.3] }, tail2: { parent: 'tail1', p: [0, 0.3, -0.5] }, tail3: { parent: 'tail2', p: [0, 0.42, -0.68] }, tail4: { parent: 'tail3', p: [0, 0.62, -0.68] }, tongue: { parent: 'head', p: [0, 0.37, 0.4] }, tip: { parent: 'tongue', p: [0, 0.37, 0.4] } }, limbs = {};
  const LG = [[1, [0.18, 0.3, 0.08], [0.36, 0.34, 0.06], [0.38, 0.05, 0.2]], [2, [0.17, 0.28, -0.22], [0.38, 0.34, -0.16], [0.4, 0.05, -0.3]]];
  for (const [n, h, kn, f] of LG) limbRig(rig, limbs, n, 'body', h, kn, f, { end: true });
  eyeRig(rig, [0.19, 0.61, 0.26], { yaw: 0.42, pitch: 0.04, s: [1, 1.05, 1] }); mouthRig(rig, [0, 0.4, 0.5], 0.22, { dir: [0, -1, -0.38] });
  const G = '#48b035', L = '#98dc62', C1 = '#fff0c4', O = '#ff9838';
  return {
    rig, limbs, height: 0.8, radius: 5, pace: 2.1, anims: ANIMS, gape: 0.15, lip: 0.05, chains: [['tail1', -0.8, 0.5], ['tail2', -1, 0.8], ['tail3', -1, 1], ['tail4', -1, 1.2]], muzzle: ['head', [0, 0.38, 0.6]],
    build(k) {
      k.part([
        { p: [0, 0.31, -0.08], r: [0.21, 0.18, 0.3], color: G, bone: 'body' }, { p: [0, 0.23, -0.02], r: [0.16, 0.13, 0.28], color: C1, bone: 'body' }, { p: [0, 0.35, 0.12], r: [0.17, 0.15, 0.14], color: G, bone: 'body|head'.split('|')[0] },
        { p: [0, 0.46, 0.26], r: [0.32, 0.17, 0.27], color: G, bone: 'head' }, { p: [0.18, 0.58, 0.23], r: [0.15, 0.13, 0.14], color: G, bone: 'head', mirror: true, k: 0.05 }, { p: [0, 0.33, 0.27], r: [0.27, 0.1, 0.23], color: C1, bone: 'jaw', k: 0.05 },
        { s: 'limb', a: [0.15, 0.31, 0.08], b: [0.36, 0.33, 0.07], r: 0.075, r2: 0.06, color: G, bone: 'hL1', mirror: true, k: 0.05 }, { s: 'limb', a: [0.36, 0.33, 0.07], b: [0.38, 0.09, 0.18], r: 0.06, r2: 0.05, color: G, bone: 'kL1', mirror: true, k: 0.03 },
        { s: 'limb', a: [0.15, 0.29, -0.22], b: [0.38, 0.33, -0.17], r: 0.085, r2: 0.066, color: G, bone: 'hL2', mirror: true, k: 0.05 }, { s: 'limb', a: [0.38, 0.33, -0.17], b: [0.4, 0.09, -0.3], r: 0.063, r2: 0.05, color: G, bone: 'kL2', mirror: true, k: 0.03 },
        { p: [0.38, 0.045, 0.21], r: [0.075, 0.045, 0.075], color: G, bone: 'eL1', mirror: true, k: 0.03 }, { p: [0.4, 0.045, -0.29], r: [0.075, 0.045, 0.075], color: G, bone: 'eL2', mirror: true, k: 0.03 },
      ], { cell: 0.046, k: 0.08, m: SATIN });
      for (const [n, , , f] of LG) for (const a of [-0.75, 0, 0.75]) k.ball([f[0] + sin(a) * 0.095, 0.034, f[2] + cos(a) * 0.1], [0.036, 0.03, 0.04], O, 'eL' + n, { mirror: true, seg: 7, rows: 5, m: SATIN });
      k.tube([[0, 0.32, -0.22], [0, 0.3, -0.36], [0, 0.29, -0.52], [0, 0.38, -0.68], [0, 0.55, -0.72], [0, 0.68, -0.62], [0, 0.65, -0.5], [0, 0.57, -0.52]], [0.13, 0.125, 0.105, 0.09, 0.075, 0.06, 0.045, 0.03], { bones: ['body', 'tail1', 'tail2', 'tail3', 'tail4', 'tail4', 'tail4', 'tail4'], bands: (t) => ((t * 21 | 0) % 6 > 3 ? O : G), seg: 9, sub: 3, m: SATIN });
      for (const [x, z, r] of [[0, -0.12, 0.05], [0.11, -0.02, 0.034], [-0.1, -0.24, 0.036], [0.09, -0.26, 0.026], [-0.11, 0.0, 0.03], [0.03, 0.2, 0.04], [-0.06, 0.32, 0.028]]) k.spot([x, 2, z], [0, -1, 0], r, x === 0 ? O : L, { m: SATIN, seg: 8 });
      k.eyes([0.19, 0.61, 0.26], 0.135, { iris: '#ff9a1c', iris2: '#ffe15a', lid: '#3f9a2f', lidEdge: '#1c4416', ir: 0.82, pr: 0.56, slit: 0.42 });
      k.mouth([0, 0.385], 0.24, { curve: 0.05, line: 0.016, nu: 18 });
      k.spot([0.045, 0.51, 1], [0, 0, -1], [0.014, 0.01], '#2f6a2a', { mirror: true, seg: 6 }); k.spot([0.235, 0.44, 1], [-0.2, 0, -1], [0.045, 0.028], '#ff9f8a', { mirror: true, seg: 8 });
      // tongue: stretches between two bones, reaches out in 'attack'
      const w = (v) => { const f = clamp((v.z - 0.4) / 0.1, 0, 1); return [['tongue', 1 - f], ['tip', f]]; }, g = new THREE.CylinderGeometry(0.034, 0.042, 0.1, 7, 1, true).rotateX(PI / 2);
      k.prim(g, { p: [0, 0.37, 0.45], color: '#ff6f86', w, m: [0.25, 0, 0] }); k.ball([0, 0.37, 0.5], [0.075, 0.055, 0.075], '#ff8fa0', 'tip', { m: [0.2, 0, 0] });
    },
    pose(P, F, c, a) {
      const { t, T } = c; act(P, F, c, a, { legs: [['L1', 0], ['R1', 0.5], ['L2', 0.5], ['R2', 0]], h: 0.3, top: 0.42, stride: 0.26, bob: 0.025, gapeAttack: 0.9 });
      let tw = 0.3, f = 2.2, tong = 0.001, out = 0; const w = c.ph * PI * 2;
      if (a === 'walk') { P.r('body', 0, 0.16 * sin(w), 0); P.r('head', 0, -0.2 * sin(w), 0); tw = 0.32; f = 0; }
      if (a === 'windup') { tw = 0.15; f = 9; P.r('head', -0.1 * t, 0, 0); F.pup = 0.8; F.jaw = 0.12 * t; F.ly = 0; }
      if (a === 'attack') { const k = sm(0.02, 0.2, t) * (1 - sm(0.42, 0.8, t)); out = k * (c.s.reach || 2.8); tong = k > 0.01 ? 1 : 0.001; F.jaw = max(0.55 * (1 - sm(0.8, 1, t)), k * 0.7); F.cross = k * 0.5; P.r('head', 0.12 * k, 0, 0); P.r('body', -0.1 * k, 0, 0); }
      if (a === 'stunned') { tong = 0.75; P.r('tongue', 0.9 + 0.1 * sin(T * 6), 0.4, 0); out = 0.06; } if (a === 'inhaled') { tong = 0.8; out = 0.16; P.r('tongue', 0, 0.3 * sin(T * 33), 0); f = 18; tw = 0.4; }
      P.s('tongue', tong, tong, tong); P.p('tip', 0, 0, out / max(tong, 0.05)); if (a === 'attack') P.s('tip', 1.25, 1.25, 1.25);
      for (let i = 1; i < 5; i++) P.r('tail' + i, a === 'windup' ? 0.16 * t : 0.05 * sin(T * 1.7 - i), tw * (f ? sin(T * f - i * 0.8) : sin(w - i * 0.9)) * (0.5 + i * 0.2), 0);
      if (a === 'idle') { F.lid = 0.12; F.ang = 0.15; }
    },
  };
};

// ---------------------------------------------------------------- spider
DEFS.spider = () => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, 0.44, 0] }, abd: { parent: 'body', p: [0, 0.48, -0.1] }, head: { parent: 'body', p: [0, 0.46, 0.08] }, fanL: { parent: 'head', p: [0.06, 0.32, 0.4] }, fanR: { parent: 'head', p: [-0.06, 0.32, 0.4] }, browL: { parent: 'head', p: [0.13, 0.64, 0.4] }, browR: { parent: 'head', p: [-0.13, 0.64, 0.4] } }, limbs = {};
  const LG = [[1, 0.62, 0.42, 0.6], [2, 0.16, 0.5, 0.72], [3, -0.35, 0.5, 0.74], [4, -0.95, 0.46, 0.68]].map(([n, a, kr, fr]) => [n, [cos(a) * 0.17, 0.42, sin(a) * 0.17 + 0.02], [cos(a) * kr, 0.66, sin(a) * kr], [cos(a) * fr, 0.03, sin(a) * fr]]);
  for (const [n, h, kn, f] of LG) limbRig(rig, limbs, n, 'body', h, kn, f);
  eyeRig(rig, [0.125, 0.48, 0.29], { yaw: 0.16, s: [0.98, 1.08, 0.85] }); mouthRig(rig, [0, 0.31, 0.38], 0.09, { dir: [0, -1, -0.38] });
  const U = '#7a67d6', D = '#4f3c9e', L = '#bfb0f6', K = '#3a2c70';
  return {
    rig, limbs, height: 0.95, radius: 1.8, pace: 2.5, anims: ANIMS, gape: 0.09, lip: 0.03, browUp: 0.04, muzzle: ['head', [0, 0.34, 0.55]],
    build(k) {
      k.part([{ p: [0, 0.6, -0.3], r: [0.3, 0.28, 0.31], color: U, bone: 'abd' }, { p: [0, 0.76, -0.38], r: [0.15, 0.12, 0.16], color: L, bone: 'abd', k: 0.1 }, { p: [0, 0.42, -0.42], r: [0.17, 0.14, 0.17], color: D, bone: 'abd', k: 0.1 }, { p: [0, 0.44, -0.02], r: [0.15, 0.13, 0.14], color: D, bone: 'body', k: 0.05 }],
        { cell: 0.05, m: FUR, tuft: { gap: 0.098, size: () => 0.11, flow: [0, -0.6, -1], lift: 0.32, w: 0.52, bend: 0.1, segs: 1, tip: 1.25 } });
      k.part([{ p: [0, 0.46, 0.14], r: [0.27, 0.235, 0.23], color: U, bone: 'head' }, { p: [0.12, 0.35, 0.21], r: [0.12, 0.09, 0.12], color: L, bone: 'head', mirror: true }, { p: [0, 0.29, 0.22], r: [0.08, 0.05, 0.09], color: L, bone: 'jaw', k: 0.05 }], { cell: 0.05, k: 0.08, m: [0.8, 0, 0] });
      for (const [n, h, kn, f] of LG) { const md = (a, b, t, up) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + up, lerp(a[2], b[2], t)]; k.tube([h, md(h, kn, 0.55, 0.05), kn, md(kn, f, 0.5, 0.03), [f[0], 0.045, f[2]]], [0.05, 0.05, 0.052, 0.042, 0.056], { bones: ['hL' + n, 'hL' + n, `hL${n}|kL${n}`, 'kL' + n, 'kL' + n], bands: (t) => (t > 0.84 ? K : t > 0.72 ? L : t > 0.6 ? D : t > 0.44 ? L : D), mirror: true, seg: 6, sub: 2, m: [0.6, 0, 0] }); }
      k.eyes([0.125, 0.48, 0.29], 0.125, { iris: '#c2347e', iris2: '#ff86c0', lid: D, ir: 0.72, pr: 0.48 });
      for (const [x, y, r] of [[0.055, 0.645, 0.036], [0.145, 0.632, 0.027]]) { const q = k.on(x, y); k.ball([x, y, q[2]], r, '#22143f', 'head', { mirror: true, seg: 8, rows: 6, m: GLOSS }); k.ball([x + 0.008, y + 0.014, q[2] + r * 0.8], r * 0.32, '#fff', 'head', { mirror: true, seg: 5, rows: 4, m: [0.2, 0, 1] }); }
      k.mouth([0, 0.325], 0.09, { curve: 0.022, line: 0.013 });
      k.cone([0.045, 0.325, k.on(0.045, 0.32)[2] + 0.004], 0.022, 0.07, '#fffaf0', 'fanL', { rot: [PI - 0.1, 0, 0], mirror: true, seg: 6, m: SATIN });
      k.tube([[0.03, 0.605, 0.4], [0.12, 0.64, 0.405], [0.22, 0.615, 0.33]], [0.018, 0.026, 0.01], { bone: 'browL', color: K, mirror: true, seg: 5, sub: 2 });
      for (const x of [-0.05, 0, 0.05]) k.tube([[x, 0.66, 0.1], [x * 2, 0.77, 0.1], [x * 3.2, 0.82, 0.05]], [0.026, 0.02, 0.004], { bone: 'head', color: K, seg: 5, sub: 1 }); // hairdo
    },
    pose(P, F, c, a) {
      const { t, T } = c; act(P, F, c, a, { legs: EIGHT, h: 0.44, top: 0.42, stride: 0.2, lift: 0.13, bob: 0.02 }); P.r('abd', 0.06 * sin(T * 2.6 + 1), 0.05 * sin(T * 1.9), 0); P.s('abd', 1, 1 + 0.02 * sin(T * 2.6), 1);
      if (a === 'windup') { const e = outBack(t * 1.5); P.r('abd', 0.5 * e, 0, 0); P.s('abd', 1 + 0.22 * t, 1 + 0.22 * t, 1 + 0.22 * t); for (const S of 'LR') P.p(S + '1', 0, 0.34 * e, 0.06 * e); P.r('body', -0.14 * e, 0, 0); }
      if (a === 'attack') { const k = pulse(t, 0, 0.14, 0.4, 0.95); P.r('abd', 0.9 * k, 0, 0); P.s('abd', 1 - 0.16 * k, 1 - 0.16 * k, 1.1); for (const S of 'LR') P.p(S + '1', 0, 0.24 * k, 0.2 * k); }
      if (a === 'idle') { const g = sm(0.86, 0.9, sin(T * 0.9 + c.seed)); P.p('L1', 0, 0.14 * g * abs(sin(T * 9)), 0.05 * g); }
      if (a === 'defeat') for (const [n] of EIGHT) { const l = sm(0.3, 0.5, t), S = n[0] === 'L' ? 1 : -1; P.p(n, -0.36 * l * S, 0.3 * l, 0); }
      for (const S of 'LR') P.r('fan' + S, 0, 0, (S === 'L' ? 1 : -1) * 0.14 * sin(T * (a === 'windup' ? 24 : 3)));
    },
  };
};

// ---------------------------------------------------------------- wasp
DEFS.wasp = () => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, 0.55, 0] }, head: { parent: 'body', p: [0, 0.62, 0.12] }, ab1: { parent: 'body', p: [0, 0.48, -0.1] }, ab2: { parent: 'ab1', p: [0, 0.3, -0.24] }, wgL: { parent: 'body', p: [0.09, 0.72, -0.08] }, wgR: { parent: 'body', p: [-0.09, 0.72, -0.08] }, an1L: { parent: 'head', p: [0.09, 0.84, 0.22] }, an1R: { parent: 'head', p: [-0.09, 0.84, 0.22] }, browL: { parent: 'head', p: [0.13, 0.8, 0.42] }, browR: { parent: 'head', p: [-0.13, 0.8, 0.42] } }, limbs = {};
  const LG = [[1, [0.15, 0.48, 0.08], [0.3, 0.42, 0.12], [0.3, 0.3, 0.3]], [2, [0.13, 0.42, -0.02], [0.24, 0.32, 0.02], [0.2, 0.17, 0.05]]]; for (const [n, h, kn, f] of LG) limbRig(rig, limbs, n, 'body', h, kn, f, { plant: false });
  eyeRig(rig, [0.125, 0.655, 0.3], { yaw: 0.18, s: [0.95, 1.12, 0.85] }); mouthRig(rig, [0, 0.49, 0.38], 0.1, { dir: [0, -1, -0.38] });
  const Y = '#ffb50a', K = '#2e2320', W = '#fff3cf';
  return {
    rig, limbs, height: 1.0, radius: 2, pace: 1.6, anims: ANIMS, gape: 0.1, lip: 0.035, browUp: 0.04, chains: [['an1L', 1.6, 1.2], ['an1R', 1.6, 1.2], ['ab1', -0.9, 0.7], ['ab2', -0.9, 0.7]], muzzle: ['ab2', [0, 0.02, -0.12]],
    build(k) {
      k.part([{ p: [0, 0.53, 0], r: [0.19, 0.18, 0.18], color: K, bone: 'body' }, { p: [0, 0.62, 0.17], r: [0.27, 0.24, 0.22], color: Y, bone: 'head', k: 0.03 }, { p: [0.12, 0.53, 0.24], r: [0.12, 0.09, 0.12], color: Y, bone: 'head', mirror: true }, { p: [0, 0.47, 0.25], r: [0.09, 0.05, 0.1], color: Y, bone: 'jaw', k: 0.05 }], { cell: 0.046, k: 0.07, m: [0.5, 0, 0] });
      k.part([{ s: 'torus', p: [0, 0.56, 0.0], R: 0.13, r: 0.09, rot: [1.35, 0, 0], color: W, bone: 'body' }], { cell: 0.055, m: FUR, tuft: { gap: 0.075, size: () => 0.13, flow: [0, -0.5, -0.6], lift: 0.6, segs: 1, tip: 1.1 } });
      k.tube([[0, 0.52, -0.08], [0, 0.47, -0.17], [0, 0.36, -0.25], [0, 0.22, -0.26], [0, 0.11, -0.2], [0, 0.05, -0.14]], [0.12, 0.205, 0.235, 0.19, 0.095, 0.035], { bones: ['body', 'ab1', 'ab1|ab2', 'ab2', 'ab2', 'ab2'], bands: (t) => ((t * 15 | 0) % 4 < 2 ? Y : K), seg: 14, sub: 3, m: [0.35, 0, 0] });
      k.cone([0, 0.075, -0.17], 0.042, 0.2, '#4a3a34', 'ab2', { rot: [PI - 0.62, 0, 0], seg: 8, m: [0.15, 0.4, 0], c2: '#fff6d8' });
      k.prim(new THREE.SphereGeometry(1, 12, 5, 0, PI * 2, 0, 1.15), { p: [0, 0.63, 0.15], s: [0.295, 0.262, 0.25], rot: [-0.3, 0, 0], color: K, bone: 'head', m: [0.4, 0, 0] }); // dark cap
      for (const [n, h, kn, f] of LG) k.tube([h, kn, f], [0.032, 0.03, 0.03], { bones: ['hL' + n, `hL${n}|kL${n}`, 'kL' + n], color: K, mirror: true, seg: 5, sub: 2 });
      k.ball(LG[0][3], [0.068, 0.062, 0.072], W, 'kL1', { mirror: true, seg: 8, rows: 6 }); k.ball(LG[1][3], [0.05, 0.035, 0.065], K, 'kL2', { mirror: true, seg: 7, rows: 5 });
      k.eyes([0.125, 0.655, 0.3], 0.128, { iris: '#1f7a8c', iris2: '#6fe0e6', lid: '#e39a10', ir: 0.66, pr: 0.42 });
      k.mouth([0, 0.505], 0.1, { curve: 0.028, line: 0.014 });
      for (const x of [0.04, -0.04]) k.prim(rbox(0.04, 0.04, 0.022), { p: [x, 0.497, k.on(x, 0.5)[2] + 0.015], color: '#fffaf0', bone: 'head', m: SATIN });
      k.tube([[0.02, 0.775, 0.4], [0.12, 0.825, 0.4], [0.23, 0.8, 0.32]], [0.022, 0.034, 0.012], { bone: 'browL', color: '#fff6df', mirror: true, seg: 6, sub: 2 });
      k.tube([[0.08, 0.82, 0.2], [0.12, 0.96, 0.24], [0.21, 1.02, 0.34]], [0.02, 0.016, 0.02], { bone: 'an1L', color: K, mirror: true, seg: 5, sub: 2 }); k.ball([0.22, 1.02, 0.35], 0.045, Y, 'an1L', { mirror: true, seg: 8, rows: 6 });
    },
    setup(api) { // see-through wings: second skinned mesh on the same skeleton
      if (!geos.has('waspwings')) { const k = new Kit(rig); for (const [a, l, w, z] of [[0.5, 0.62, 0.2, -0.12], [-0.15, 0.44, 0.15, -0.16]]) { const g = new THREE.CircleGeometry(1, 16); g.translate(1, 0, 0); g.scale(l / 2, w, 1); g.rotateZ(a); g.rotateY(0.5); for (const sd of [0, 1]) k.prim(sd ? g.clone().scale(1, 1, 1) : g, { p: [0.09, 0.72, z], color: '#cdefff', bone: 'wgL', mirror: true }); } geos.set('waspwings', k.geometry()); }
      wingMat ||= new THREE.MeshStandardMaterial({ color: '#d8f4ff', transparent: true, opacity: 0.5, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false, emissive: '#7fc8e8', emissiveIntensity: 0.25 });
      const m = new THREE.SkinnedMesh(geos.get('waspwings'), wingMat); m.bind(api.mesh.skeleton, new THREE.Matrix4()); m.boundingSphere = api.mesh.boundingSphere; api.root.add(m);
    },
    pose(P, F, c, a) {
      const { t, T } = c; act(P, F, c, a, { legs: [['L1', 0], ['R1', 0.5], ['L2', 0.5], ['R2', 0]], h: 0.55, top: 0.46, bob: 0 }); const dead = a === 'defeat' ? sm(0.3, 0.5, t) : 0, fl = sin(T * 82) * (1 - dead), tired = a === 'stunned' ? 0.35 : 0;
      for (const [S, g] of [['L', 1], ['R', -1]]) { P.r('wg' + S, 0, g * 0.25 * cos(T * 82), g * (0.15 + 0.75 * fl * (1 - tired) - dead * 0.8 - tired)); P.r('an1' + S, 0.1 * sin(T * 5 + g) - 1.1 * dead, 0, 0.08 * sin(T * 4)); }
      if (a !== 'defeat') P.p('root', 0.02 * sin(T * 2.3), 0.05 * sin(T * 3.7), 0);
      if (a === 'walk') { P.r('body', 0.18 * c.sp, 0, 0); P.r('ab1', 0.2, 0, 0); for (const S of 'LR') { P.p(S + '1', 0, -0.02, 0.02 * sin(T * 9)); } }
      if (a === 'windup') { const e = outBack(t * 1.4); P.p('body', 0, 0.2 * e, 0); P.r('ab1', -0.5 * e, 0, 0); P.r('ab2', -0.4 * e, 0, 0); for (const S of 'LR') P.p(S + '1', (S === 'L' ? 1 : -1) * 0.06 * e, 0.16 * e, -0.12 * e); }
      if (a === 'attack') { const k = pulse(t, 0, 0.12, 0.6, 1); P.r('body', -0.55 * k, 0, 0); P.r('ab1', -0.75 * k, 0, 0); P.r('ab2', -0.8 * k, 0, 0); P.r('head', 0.5 * k, 0, 0); F.jaw = 0.6 * k; }
      if (a === 'idle' || a === 'walk') { P.r('ab1', 0.08 * sin(T * 3.7 + 1), 0.05 * sin(T * 2.3), 0); for (const [S, g] of [['L', 0], ['R', 2]]) P.p(S + '1', 0, 0.015 * sin(T * 6 + g), 0); }
    },
  };
};
let wingMat;

// ---------------------------------------------------------------- ember bug (chilli beetle)
DEFS.emberbug = () => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, 0.34, -0.05] }, head: { parent: 'body', p: [0, 0.44, 0.12] }, t1: { parent: 'body', p: [0, 0.36, -0.22] }, t2: { parent: 't1', p: [0, 0.42, -0.5] }, t3: { parent: 't2', p: [0, 0.62, -0.62] }, flame: { parent: 't3', p: [0, 0.8, -0.56] }, stem: { parent: 'head', p: [0, 0.8, 0.12] }, chkL: { parent: 'head', p: [0.2, 0.42, 0.26] }, chkR: { parent: 'head', p: [-0.2, 0.42, 0.26] }, browL: { parent: 'head', p: [0.13, 0.68, 0.38] }, browR: { parent: 'head', p: [-0.13, 0.68, 0.38] } }, limbs = {};
  const LG = [[1, [0.15, 0.26, 0.1], [0.31, 0.27, 0.18], [0.32, 0.03, 0.24]], [2, [0.18, 0.25, -0.06], [0.36, 0.28, -0.06], [0.39, 0.03, -0.06]], [3, [0.15, 0.26, -0.2], [0.33, 0.3, -0.3], [0.35, 0.03, -0.36]]]; for (const [n, h, kn, f] of LG) limbRig(rig, limbs, n, 'body', h, kn, f);
  eyeRig(rig, [0.125, 0.53, 0.3], { yaw: 0.16, s: [0.95, 1.1, 0.85] }); mouthRig(rig, [0, 0.36, 0.37], 0.12, { dir: [0, -1, -0.38] });
  const R = '#e8301c', O = '#ff5a2a', H = '#ff8a3a', G = '#4f9a35', DK = '#5a1420';
  return {
    rig, limbs, height: 0.95, radius: 1.7, pace: 2.3, anims: ANIMS, gape: 0.12, lip: 0.04, browUp: 0.04, chains: [['t1', -0.4, 0.4], ['t2', -0.6, 0.6], ['t3', -0.8, 0.8], ['stem', 1.4, 1.2]], muzzle: ['head', [0, 0.36, 0.55]],
    build(k) {
      k.part([{ p: [0, 0.47, 0.14], r: [0.28, 0.25, 0.23], color: O, bone: 'head' }, { p: [0.17, 0.38, 0.22], r: [0.13, 0.11, 0.13], color: H, bone: 'chkL', mirror: true }, { p: [0, 0.33, 0.24], r: [0.12, 0.06, 0.1], color: H, bone: 'jaw', k: 0.05 }], { cell: 0.046, k: 0.08, m: [0.3, 0, 0] });
      k.tube([[0, 0.36, 0.06], [0, 0.35, -0.1], [0, 0.35, -0.3], [0, 0.4, -0.5], [0, 0.54, -0.64], [0, 0.7, -0.63], [0, 0.8, -0.55]], [0.17, 0.235, 0.225, 0.175, 0.12, 0.07, 0.025], { bones: ['body', 'body', 't1', 't2', 't2|t3', 't3', 't3'], colors: ['#c21c18', R, R, R, O, H, '#ffd24a'], seg: 13, sub: 3, m: [0.14, 0, 0] });
      for (const [z, r] of [[0.0, 0.13], [-0.13, 0.15], [-0.26, 0.13]]) k.ball([0, 0.215 + (z < -0.2 ? 0.015 : 0), z], [r, 0.075, 0.06], '#ffc24a', 'body', { m: [0.5, 0, 0.75], seg: 10, rows: 6 }); // glowing belly plates
      k.ball([0.12, 0.52, -0.2], [0.05, 0.07, 0.05], R, 't1', { mirror: true, m: [0.14, 0, 0], seg: 8 });
      // calyx beret + stem
      k.part([{ p: [0, 0.69, 0.1], r: [0.19, 0.075, 0.17], rot: [-0.12, 0, 0], color: G, bone: 'head', k: 0.03 }, ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i / 6 * PI * 2 + 0.52; return { s: 'limb', a: [cos(a) * 0.12, 0.7, 0.1 + sin(a) * 0.11], b: [cos(a) * 0.255, 0.615 + (sin(a) > 0.2 ? 0.045 : 0), 0.1 + sin(a) * 0.225], r: 0.055, r2: 0.022, color: G, bone: 'head', k: 0.04 }; })], { cell: 0.042, m: SATIN });
      k.tube([[0, 0.72, 0.1], [0, 0.83, 0.09], [0.05, 0.91, 0.04], [0.13, 0.94, 0.0]], [0.048, 0.034, 0.03, 0.045], { bone: 'stem', color: '#6fb84a', seg: 7, sub: 2, m: SATIN });
      for (const [n, h, kn, f] of LG) k.tube([h, kn, [f[0], 0.05, f[2]], [f[0] + 0.03, 0.035, f[2] + 0.06]], [0.045, 0.048, 0.045, 0.036], { bones: ['hL' + n, `hL${n}|kL${n}`, 'kL' + n, 'kL' + n], color: DK, mirror: true, seg: 6, sub: 2, m: SATIN });
      k.eyes([0.125, 0.53, 0.3], 0.125, { iris: '#ff8c00', iris2: '#ffe45a', white: '#fff8dc', lid: '#d8401c', ir: 0.66, pr: 0.4 });
      k.mouth([0, 0.375], 0.125, { curve: 0.035, line: 0.015, inside: '#ff7a1a', deep: '#7a1208', tongue: '#ffd84a' });
      k.cone([0.06, 0.385, k.on(0.06, 0.37)[2] + 0.004], 0.022, 0.06, '#fffaf0', 'head', { rot: [PI - 0.1, 0, 0], mirror: true, seg: 6, m: SATIN });
      k.tube([[0.025, 0.65, 0.4], [0.125, 0.69, 0.4], [0.225, 0.665, 0.33]], [0.02, 0.032, 0.012], { bone: 'browL', color: DK, mirror: true, seg: 6, sub: 2 });
      const fl = (r, h, c, c2, z) => k.tube([[0, 0.77, z], [0, 0.77 + h * 0.25, z], [0, 0.77 + h * 0.6, z], [0, 0.77 + h, z]], [r * 0.6, r, r * 0.62, 0.002], { bone: 'flame', colors: [c2, c, c, c2], seg: 9, sub: 3, m: [0.8, 0, 0.8] }); fl(0.09, 0.3, '#ff5a0a', '#ff9a14', -0.56); fl(0.058, 0.17, '#ffe27a', '#ffb81a', -0.505);
    },
    pose(P, F, c, a) {
      const { t, T } = c; act(P, F, c, a, { legs: SIX, h: 0.34, top: 0.46, stride: 0.2, lift: 0.09 }); const fk = 1 + 0.14 * sin(T * 23) + 0.1 * sin(T * 37 + 1); let fs = 1, ck = 1; F.glow = 0.8 + 0.2 * sin(T * 4);
      if (a === 'windup') { fs = 1 + t; ck = 1 + 0.42 * outBack(t * 1.3); F.glow = 1 + 1.6 * t; F.lid = 0.12; F.ly = 0; P.r('t1', 0.25 * t, 0, 0); P.r('t2', 0.3 * t, 0, 0); P.r('t3', 0.3 * t, 0, 0); P.r('stem', -0.3 * t, 0, 0); }
      if (a === 'attack') { const k = 1 - sm(0.82, 1, t); fs = 0.7; F.glow = 1 + 1.2 * k; F.jaw = k * (0.95 + 0.08 * sin(T * 40)); F.smile = 0; P.r('body', 0, 0.16 * sin(t * PI * 3) * k, 0); P.r('t1', -0.2 * k, 0, 0); P.r('stem', 0.5 * k, 0, 0); ck = 1 - 0.1 * k; }
      if (a === 'stunned' || a === 'hurt') fs = 0.45; if (a === 'defeat') { const l = sm(0.15, 0.42, t); P.r('t2', -0.45 * l, 0, 0); P.r('t3', -0.7 * l, 0, 0); P.r('stem', -1.1 * l, 0, 0); fs = max(0.02, 1 - t * 2.4); F.glow = max(0.05, 1 - t * 2); } if (a === 'inhaled') { fs = 1.2; P.r('t2', 0.3 * sin(T * 29), 0.4 * sin(T * 25), 0); }
      P.s('flame', fs * (2 - fk), fs * fk, fs); P.r('flame', 0.1 * sin(T * 9), 0, 0.12 * sin(T * 13)); for (const S of 'LR') P.s('chk' + S, ck, ck, ck); P.r('t2', 0.04 * sin(T * 2.2), 0.07 * sin(T * 2.7), 0); P.r('t3', 0.06 * sin(T * 2.2 - 0.6), 0.1 * sin(T * 2.7 - 0.7), 0);
    },
  };
};

// ---------------------------------------------------------------- stink bug
DEFS.stinkbug = () => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, 0.34, -0.05] }, head: { parent: 'body', p: [0, 0.36, 0.22] }, gl1: { parent: 'body', p: [0, 0.66, -0.1] }, gl2L: { parent: 'body', p: [0.17, 0.58, -0.26] }, gl2R: { parent: 'body', p: [-0.17, 0.58, -0.26] }, peg: { parent: 'head', p: [0, 0.42, 0.52] }, an1L: { parent: 'head', p: [0.1, 0.56, 0.36] }, an1R: { parent: 'head', p: [-0.1, 0.56, 0.36] } }, limbs = {};
  const LG = [[1, [0.2, 0.24, 0.14], [0.38, 0.26, 0.24], [0.4, 0.035, 0.3]], [2, [0.26, 0.22, -0.08], [0.46, 0.26, -0.08], [0.5, 0.035, -0.08]], [3, [0.2, 0.22, -0.28], [0.4, 0.27, -0.38], [0.42, 0.035, -0.46]]]; for (const [n, h, kn, f] of LG) limbRig(rig, limbs, n, 'body', h, kn, f);
  eyeRig(rig, [0.13, 0.475, 0.37], { yaw: 0.2, s: [1, 1.02, 0.85] }); mouthRig(rig, [0, 0.27, 0.46], 0.12, { dir: [0, -1, -0.38] });
  const S0 = '#7da626', DK = '#54701f', E = '#e3d14a', FC = '#cfe08a', PU = '#b04fc0';
  return {
    rig, limbs, height: 0.85, radius: 1.5, pace: 1.8, anims: ANIMS, gape: 0.1, lip: 0.035, chains: [['an1L', 1.6, 1.2], ['an1R', 1.6, 1.2]], muzzle: ['body', [0, 0.85, -0.2]],
    build(k) {
      k.part([{ p: [0, 0.37, 0.26], r: [0.25, 0.205, 0.2], color: FC, bone: 'head' }, { p: [0.12, 0.29, 0.31], r: [0.12, 0.085, 0.12], color: FC, bone: 'head', mirror: true }, { p: [0, 0.24, 0.32], r: [0.12, 0.05, 0.1], color: FC, bone: 'jaw', k: 0.05 }, { p: [0, 0.25, -0.12], r: [0.3, 0.12, 0.36], color: '#c7b45a', bone: 'body', k: 0.04 }], { cell: 0.05, k: 0.07, m: SATIN });
      const sh = [{ s: 'box', p: [0, 0.44, -0.06], size: [0.8, 0.16, 0.42], round: 0.08, color: S0, bone: 'body' }, { p: [0, 0.45, -0.16], r: [0.36, 0.23, 0.42], color: S0, bone: 'body' }, { s: 'limb', a: [0.3, 0.44, 0.02], b: [0.52, 0.52, 0.1], r: 0.1, r2: 0.028, color: S0, bone: 'body', mirror: true }, { s: 'limb', a: [0, 0.4, -0.45], b: [0, 0.38, -0.66], r: 0.12, r2: 0.04, color: S0, bone: 'body' }, { op: 'cut', p: [0, 0.12, -0.1], r: [0.8, 0.22, 0.9], k: 0.04 }];
      k.part([...sh], { cell: 0.071, k: 0.07, m: [0.3, 0, 0], shade: 0.35 });
      for (const [x, z, r] of [[0.13, 0.06, 0.05], [0.32, 0.05, 0.055], [0.3, -0.16, 0.05], [0.24, -0.4, 0.045], [0.09, -0.5, 0.035]]) k.spot([x, 2, z], [0, -1, 0], r, DK, { mirror: true, m: [0.3, 0, 0], seg: 9 });
      const rim = [1.57, 1.1, 0.66, 0.4, 0.22, -0.2, -0.65, -1.1, -1.57].map((a) => { const h = k.hit([cos(a) * 2, 0.4, sin(a) * 2 - 0.12], [-cos(a), a > 0.1 && a < 0.7 ? 0.03 : 0, -sin(a)]); return h ? h.p.addScaledVector(h.n, -0.008).toArray() : [cos(a) * 0.4, 0.4, sin(a) * 0.4]; });
      k.tube(rim, rim.map(() => 0.03), { bone: 'body', color: E, seg: 5, sub: 2, mirror: true, m: SATIN }); // piping
      for (const [p, r, b, mi] of [[[0, 0.68, -0.12], 0.1, 'gl1', false], [[0.17, 0.6, -0.27], 0.075, 'gl2L', true]]) { k.ball(p, [r, r * 0.95, r], PU, b, { mirror: mi, m: [0.18, 0, 0.12], seg: 9, rows: 6 }); k.prim(new THREE.TorusGeometry(r * 0.42, r * 0.2, 5, 9).rotateX(PI / 2), { p: [p[0], p[1] + r * 0.86, p[2]], color: '#e58ff0', bone: b, mirror: mi, m: SATIN }); k.prim(new THREE.CircleGeometry(r * 0.4, 9).rotateX(-PI / 2), { p: [p[0], p[1] + r * 0.97, p[2]], color: '#4b1a58', bone: b, mirror: mi }); }
      for (const [n, h, kn, f] of LG) k.tube([h, kn, [f[0], 0.05, f[2]], [f[0] + 0.03, 0.035, f[2] + 0.06]], [0.055, 0.055, 0.05, 0.04], { bones: ['hL' + n, `hL${n}|kL${n}`, 'kL' + n, 'kL' + n], color: DK, mirror: true, seg: 6, sub: 2, m: SATIN });
      k.eyes([0.13, 0.475, 0.37], 0.12, { iris: '#7a3a9a', iris2: '#d98cf0', white: '#fffbe0', lid: '#a9c456', ir: 0.62, pr: 0.4 });
      k.mouth([0, 0.265], 0.125, { curve: 0.03, line: 0.014 });
      k.ball([0, 0.4, 0.475], [0.05, 0.042, 0.045], '#a7bf57', 'head', { seg: 9, m: SATIN });
      for (const sd of [1, -1]) k.prim(rbox(0.048, 0.075, 0.27), { p: [sd * 0.034, 0.455, 0.6], rot: [-0.55, sd * 0.09, 0], color: sd > 0 ? '#e9b06a' : '#d99a52', bone: 'peg', m: [0.65, 0, 0] }); for (const y of [0.031, -0.031]) k.prim(new THREE.TorusGeometry(0.03, 0.012, 5, 9).rotateX(PI / 2), { p: [0, 0.44 + y * 1.15, 0.575 - y * 0.6], rot: [-0.55, 0, 0], color: '#dbe3ec', bone: 'peg', m: [0.25, 0.9, 0] }); // clothes peg on the nose
      k.tube([[0.09, 0.53, 0.34], [0.15, 0.66, 0.42], [0.25, 0.7, 0.5]], [0.022, 0.018, 0.028], { bone: 'an1L', color: DK, mirror: true, seg: 5, sub: 2 });
    },
    pose(P, F, c, a) {
      const { t, T } = c; act(P, F, c, a, { legs: SIX, h: 0.34, top: 0.4, stride: 0.18, lift: 0.07 }); const g = (v, w = v) => { P.s('gl1', v, v, v); P.s('gl2L', w, w, w); P.s('gl2R', w, w, w); };
      if (a === 'idle' || a === 'walk') { F.lid = 0.4; F.ang = 0.2; F.smile = 0.8; F.ly = -0.05; g(1 + 0.07 * sin(T * 3), 1 + 0.07 * sin(T * 3 + 1.5)); P.r('body', 0, 0, a === 'walk' ? 0.08 * sin(c.ph * PI * 2) : 0); }
      if (a === 'windup') { const e = outBack(t * 1.4); P.r('body', 0.62 * e, 0, 0); P.p('body', 0, 0.1 * e, 0.16 * e); P.r('head', -0.62 * e, 0, 0); g(1 + 0.55 * t + 0.06 * sin(T * 40) * t, 1 + 0.4 * t); }
      if (a === 'attack') { const k = pulse(t, 0, 0.12, 0.35, 0.9); P.r('body', -0.55 * k, 0, 0); P.p('body', 0, -0.12 * k, -0.2 * k); P.r('head', 0.25 * k, 0, 0); g(1.45 - 0.95 * sm(0, 0.12, t) + 0.5 * sm(0.4, 1, t), 1.35 - 0.8 * sm(0, 0.16, t) + 0.45 * sm(0.4, 1, t)); F.lid = 0.3; F.jaw *= 0.5; }
      P.r('peg', a === 'inhaled' || a === 'hurt' ? 0.3 * sin(T * 44) : 0.02 * sin(T * 3), 0, 0); for (const [S, s] of [['L', 1], ['R', -1]]) P.r('an1' + S, 0.1 * sin(T * 2.4 + s), 0, 0.08 * sin(T * 2 + s));
    },
  };
};

const defs = {};
/** Make one pest. Extra: .muzzle (Object3D at tongue / mouth / vents for FX), s.reach (gecko tongue length, metres) */
export function createPest(kind) { const k = DEFS[kind] ? kind : 'dustbunny'; return createCreature('pest_' + k, defs[k] ||= DEFS[k]()); }
export const PEST_KINDS = Object.keys(DEFS);
