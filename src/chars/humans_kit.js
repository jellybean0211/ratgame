// Tailor's kit for the human cast: soft sculpts, crisp prims and cloth patches that wrap onto
// sculpted surfaces, all merged into ONE skinned geometry (vertex colour + roughness/metal/glow/pattern).
import * as THREE from 'three';
import { sculpt } from '../gfx/sdf.js';
import { charMat } from '../gfx/materials.js';

/** Surface presets: [roughness, metalness, glow]. */
export const M = { cloth: [0.86, 0, 0], skin: [0.58, 0, 0], hair: [0.6, 0, 0], leather: [0.42, 0, 0], satin: [0.38, 0, 0], gloss: [0.16, 0, 0], rubber: [0.34, 0, 0], metal: [0.24, 0.85, 0], glow: [0.5, 0, 1.7] };
/** Printed fabrics, evaluated per pixel in bind space so they stay razor sharp. */
export const PAT = { none: 0, stripe: 1, pin: 2, dots: 3, plaid: 4, gingham: 5, argyle: 6, floral: 7, knit: 8, hearts: 9, hazard: 10, tweed: 11, rib: 12, scales: 13 };

const GLSL = `
  float pid = floor(vRM.w + 0.5);
  if (pid > 0.5) {
    vec2 uv = abs(vBN.x) > abs(vBN.z) ? vBP.zy : vBP.xy; float pw = clamp(fwidth(uv.x) + fwidth(uv.y), 0.004, 0.1), pm = 0.0;
    #define BAND(v, c, h) (1.0 - smoothstep((h) - pw, (h) + pw, abs(fract(v) - (c))))
    if (pid < 1.5) { float w = pw / 0.4; pm = 1.0 - smoothstep(0.25 - w, 0.25 + w, abs(fract(uv.y / 0.4) - 0.5)); }
    else if (pid < 2.5) { float w = pw / 0.17; pm = 1.0 - smoothstep(0.07 - w * 0.5, 0.07 + w, abs(fract(uv.x / 0.17) - 0.5)); }
    else if (pid < 3.5) { vec2 g = uv / 0.27; g.x += 0.5 * mod(floor(g.y), 2.0); pm = 1.0 - smoothstep(0.24 - pw * 2.0, 0.24 + pw * 2.0, length(fract(g) - 0.5)); }
    else if (pid < 4.5) { vec2 g = abs(fract(uv / 0.52) - 0.5); float w = pw * 2.0; vec2 s = 1.0 - smoothstep(0.13 - w, 0.13 + w, g), l = 1.0 - smoothstep(0.018, 0.018 + w, abs(g - 0.32)); pm = clamp((s.x + s.y) * 0.45 + max(l.x, l.y) * 0.4, 0.0, 1.0); }
    else if (pid < 5.5) { vec2 g = abs(fract(uv / 0.3) - 0.5); float w = pw * 3.0; vec2 s = 1.0 - smoothstep(0.25 - w, 0.25 + w, g); pm = (s.x + s.y) * 0.5; }
    else if (pid < 6.5) { vec2 g = abs(fract(uv / vec2(0.5, 0.7)) - 0.5); float w = pw * 2.0; pm = 1.0 - smoothstep(0.42 - w, 0.42 + w, g.x + g.y); }
    else if (pid < 7.5) { vec2 g = uv / 0.38; float ro = floor(g.y); g.x += 0.5 * mod(ro, 2.0); vec2 c = fract(g) - 0.5; float a = atan(c.y, c.x) + ro, r = length(c), w = pw * 2.0;
      pm = 1.0 - smoothstep(-w, w, r - 0.23 - 0.075 * cos(a * 5.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.66, 0.16), 1.0 - smoothstep(0.085 - w, 0.085 + w, r)); if (r < 0.095) pm = 0.0; }
    else if (pid < 8.5) { vec2 g = uv / vec2(0.13, 0.1); float z = abs(fract(g.x) - 0.5); pm = 0.55 * smoothstep(0.2, 0.6, abs(fract(g.y + z * 1.1) - 0.5) * 2.0) * (1.0 - smoothstep(0.02, 0.07, pw)); }
    else if (pid < 9.5) { vec2 g = uv / 0.4; g.x += 0.5 * mod(floor(g.y), 2.0); vec2 c = (fract(g) - 0.5) * vec2(1.0, 1.05); c.y -= abs(c.x) * 0.75; pm = 1.0 - smoothstep(0.2 - pw * 2.0, 0.2 + pw * 2.0, length(c)); }
    else if (pid < 10.5) { float w = pw * 1.6; pm = 1.0 - smoothstep(0.25 - w, 0.25 + w, abs(fract((uv.x + uv.y) / 0.42) - 0.5)); }
    else if (pid < 11.5) { vec2 g = uv / 0.085; float n = fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 43758.5); float h = step(0.5, fract((g.x + abs(fract(g.y * 0.25) - 0.5) * 4.0) * 0.5)); pm = (0.35 * n + 0.35 * h) * (1.0 - smoothstep(0.04, 0.1, pw)) + 0.33 * smoothstep(0.04, 0.1, pw); }
    else if (pid < 12.5) { pm = 0.5 + 0.5 * cos(uv.x * 42.0); pm = mix(pm, 0.5, smoothstep(0.02, 0.07, pw)); }
    else { vec2 g = uv / vec2(0.17, 0.12); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 c = fract(g) - vec2(0.5, 1.0); pm = smoothstep(0.55, 0.95, length(c)); }
    diffuseColor.rgb = mix(diffuseColor.rgb, vC2, pm);
  }`;
/** Character material + per-vertex roughness/metal/glow and fabric prints. userData.glow.value scales emissive parts. */
export function humanMat() {
  const m = charMat({ rim: 0.42, rimPower: 2.8, roughness: 0.7 }), prev = m.onBeforeCompile;
  m.userData.glow = { value: 1 };
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r); sh.uniforms.uGlow = m.userData.glow;
    const vs = 'varying vec3 vBP, vBN, vC2; varying vec4 vRM;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aRM; attribute vec3 aC2; ${vs}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vBN = normal; vRM = aRM; vC2 = aC2;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uGlow; ${vs}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + GLSL)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vRM.z * uGlow;');
  };
  m.customProgramCacheKey = () => 'human1';
  return m;
}

// ---------- raw geometry ----------
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler();
const UPV = new THREE.Vector3(0, 1, 0);
function gridGeo(nu, nv, fn, wrap) { // (nu x nv) points; wrap closes u
  const pos = new Float32Array(nu * nv * 3), idx = [], o = [0, 0, 0];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { fn(i, j, o); pos.set(o, (j * nu + i) * 3); }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < (wrap ? nu : nu - 1); i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu, c = b + nu, d = a + nu; idx.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function outward(g) { // make sure a (near) closed shape faces out
  const p = g.attributes.position.array, ix = g.index.array, n = g.attributes.normal.array; let vol = 0, cx = 0, cy = 0, cz = 0; const N = p.length / 3;
  for (let i = 0; i < p.length; i += 3) { cx += p[i]; cy += p[i + 1]; cz += p[i + 2]; } cx /= N; cy /= N; cz /= N;
  for (let i = 0; i < ix.length; i += 3) { v1.fromArray(p, ix[i] * 3); v2.fromArray(p, ix[i + 1] * 3); v3.fromArray(p, ix[i + 2] * 3); v1.x -= cx; v1.y -= cy; v1.z -= cz; v2.x -= cx; v2.y -= cy; v2.z -= cz; v3.x -= cx; v3.y -= cy; v3.z -= cz; vol += v1.dot(v2.cross(v3)); }
  if (vol < 0) { for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } for (let i = 0; i < n.length; i++) n[i] = -n[i]; }
  return g;
}
function tubeGeo(pts, rad, o = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.closed, 'centripetal'), n = o.n || (pts.length - 1) * 3, sides = o.sides || 7, flat = o.flat ?? 1;
  const R = Array.isArray(rad) ? (t) => { const x = t * (rad.length - 1), i = Math.min(rad.length - 2, x | 0); return rad[i] + (rad[i + 1] - rad[i]) * (x - i); } : () => rad;
  const rings = []; // [t, offset along tangent, radius]
  if (!o.closed) rings.push([0, -0.98, 0.15], [0, -0.7, 0.7]); for (let i = 0; i < n + (o.closed ? 0 : 1); i++) rings.push([i / n, 0, 1]); if (!o.closed) rings.push([1, 0.7, 0.7], [1, 0.98, 0.15]);
  const P = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), O = new THREE.Vector3(), prev = new THREE.Vector3(...(o.out || [0.31, 0.2, 0.93])); let last = -1;
  const g = gridGeo(sides, rings.length + (o.closed ? 1 : 0), (i, j, out) => {
    if (j !== last) { last = j; const [t] = rings[j % rings.length]; c.getPoint(t, P); c.getTangent(t, T); O.copy(o.out ? v1.fromArray(o.out) : prev); O.addScaledVector(T, -O.dot(T)).normalize(); if (!o.out) prev.copy(O); B.crossVectors(T, O); }
    const [t, off, k] = rings[j % rings.length], r = R(t), a = i / sides * 6.2832, ca = Math.cos(a) * r * k, sa = Math.sin(a) * r * k * flat;
    out[0] = P.x + T.x * off * r + B.x * ca + O.x * sa; out[1] = P.y + T.y * off * r + B.y * ca + O.y * sa; out[2] = P.z + T.z * off * r + B.z * ca + O.z * sa;
  }, true);
  return outward(g);
}
function boxGeo(size, round = 0.05, seg = 3) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, n = g.attributes.normal, h = size.map((s) => Math.max(1e-3, s / 2 - round)); g.deleteAttribute('uv');
  const f = (t) => { const a = Math.abs(t) * 2, e = 1 - 2 / seg; return Math.sign(t) * (a >= 0.999 ? 1 : a / Math.max(e, 0.34) * 0.999); }; // push the loops out to the bevel
  for (let i = 0; i < p.count; i++) {
    v1.fromBufferAttribute(p, i); v2.set(Math.abs(v1.x) > 0.499 ? Math.sign(v1.x) : 0, Math.abs(v1.y) > 0.499 ? Math.sign(v1.y) : 0, Math.abs(v1.z) > 0.499 ? Math.sign(v1.z) : 0);
    const c = [Math.max(-1, Math.min(1, f(v1.x))) * h[0], Math.max(-1, Math.min(1, f(v1.y))) * h[1], Math.max(-1, Math.min(1, f(v1.z))) * h[2]];
    v2.normalize(); p.setXYZ(i, c[0] + v2.x * round, c[1] + v2.y * round, c[2] + v2.z * round); n.setXYZ(i, v2.x, v2.y, v2.z);
  }
  return g;
}

// ---------- hidden-surface removal: drop triangles buried inside a layer that moves with them ----------
const GROUP = { chest: 1, spine: 1, belly: 1, hips: 1, head: 2, neck: 2 };
function solidOf(blobs, bone) { // light copy of the sculpt field; null when it spans moving joints
  const out = []; let grp = 0;
  for (const b of blobs) {
    if (b.op === 'paint') continue; if (b.op !== 'cut') { const g = GROUP[b.bone || bone]; if (!g || (grp && g !== grp)) return null; grp = g; }
    for (const s of b.mirror ? [1, -1] : [1]) { const c = { t: b.s || 'ball', cut: b.op === 'cut', k: b.k ?? 0.1 }, f = (a) => [a[0] * s, a[1], a[2]];
      if (c.t === 'limb') { c.a = f(b.a); const e = f(b.b); c.d = [e[0] - c.a[0], e[1] - c.a[1], e[2] - c.a[2]]; c.l = c.d[0] ** 2 + c.d[1] ** 2 + c.d[2] ** 2 || 1e-9; c.r = b.r; c.r2 = b.r2 ?? b.r; }
      else if (c.t === 'ball' || c.t === 'box') { c.p = f(b.p); c.q = b.rot && new THREE.Quaternion().setFromEuler(new THREE.Euler(b.rot[0], b.rot[1] * s, b.rot[2] * s)).invert(); c.r = c.t === 'box' ? b.size.map((v) => v / 2) : Array.isArray(b.r) ? b.r : [b.r, b.r, b.r]; }
      else { if (c.cut) return null; continue; } out.push(c); }
  }
  return { grp, cs: out };
}
function depth(cs, x, y, z) { // < 0 inside
  let d = 1e9;
  for (const c of cs) {
    let e; if (c.t === 'limb') { const px = x - c.a[0], py = y - c.a[1], pz = z - c.a[2], t = Math.max(0, Math.min(1, (px * c.d[0] + py * c.d[1] + pz * c.d[2]) / c.l)); e = Math.hypot(px - c.d[0] * t, py - c.d[1] * t, pz - c.d[2] * t) - (c.r + (c.r2 - c.r) * t); }
    else { v1.set(x - c.p[0], y - c.p[1], z - c.p[2]); if (c.q) v1.applyQuaternion(c.q); if (c.t === 'box') e = Math.max(Math.abs(v1.x) - c.r[0], Math.abs(v1.y) - c.r[1], Math.abs(v1.z) - c.r[2]); else { const k = Math.hypot(v1.x / c.r[0], v1.y / c.r[1], v1.z / c.r[2]); e = (k - 1) * Math.min(c.r[0], c.r[1], c.r[2]); } }
    d = c.cut ? Math.max(d, -e + c.k * 0.2) : Math.min(d, e);
  }
  return d;
}

/** Grade: deeper, more saturated mid-tones so colours survive tone mapping. */
export function rich(r, g, b, k, out, o) { const l = r * 0.3 + g * 0.59 + b * 0.11, f = (v) => Math.pow(Math.max(0, l + (v - l) * 1.16), 1.16) * k; out[o] = f(r); out[o + 1] = f(g); out[o + 2] = f(b); }

// ---------- the kit ----------
export class Kit {
  /** rig: {bone:{parent,p}} in bind space; d: body dimensions (see humans_cast.js) */
  constructor(rig, d = {}) {
    this.rig = rig; this.d = d; this.names = Object.keys(rig); this.ix = Object.fromEntries(this.names.map((n, i) => [n, i])); this.ch = [];
    this.swap = this.names.map((n) => { const m = n.replace(/L(\d*)$/, 'R$1'); return this.ix[m] ?? this.ix[n]; });
  }
  // --- soft sculpts. o: {cell,k,color(default),m,pat,c2,mir,skirt}
  sculpt(blobs, o = {}) {
    const geo = sculpt(blobs.map((b) => ({ color: o.color, bone: o.bone, ...b })), { cell: (o.cell ?? 0.1) * (o.fixed ? 1 : this.d.res || 1), k: o.k ?? 0.12, bones: this.ix });
    const so = o.mir ? null : solidOf(blobs, o.bone); geo.userData.grp = so?.grp ?? (blobs.every((b) => GROUP[b.bone || o.bone]) ? GROUP[blobs[0].bone || o.bone] : 0); if (so) (this.solids ||= []).push({ ...so, geo });
    this.push(geo, { ...o, color: null }); return geo;
  }
  push(geo, o = {}) { this.ch.push([geo, o, 1]); if (o.mir) this.ch.push([geo, o, -1]); return geo; }
  /** Any BufferGeometry, rigid on o.bone. o: {p,rot,s,color,m,pat,c2,mir,bone, h:1 => head units} */
  prim(geo, o = {}) {
    const p = o.p || [0, 0, 0], s = o.s ?? 1; quat.setFromEuler(eul.set(...(o.rot || [0, 0, 0])));
    geo.applyMatrix4(mtx.compose(v1.set(...p), quat, Array.isArray(s) ? v2.set(...s) : v2.set(s, s, s)));
    if (o.h) { const h = this.d.hs; geo.applyMatrix4(mtx.makeScale(h, h, h)); geo.translate(0, this.d.headY, this.d.headZ || 0); if (!o.bone) o = { ...o, bone: 'head' }; }
    return this.push(geo, o);
  }
  ball(p, r, o = {}) { return this.prim(new THREE.SphereGeometry(1, o.seg || (Math.max(...[].concat(r)) > 0.2 ? 14 : 10), o.seg ? Math.ceil(o.seg * 0.6) : Math.max(...[].concat(r)) > 0.2 ? 9 : 7), { ...o, p, s: Array.isArray(r) ? r : [r, r, r] }); }
  cyl(p, r, h, o = {}) { const b = Math.min(o.bevel ?? 0.03, h / 2, r), r2 = o.r2 ?? r; return this.lathe([[0, 0], [r - b, 0], [r, b], [r2, h - b], [r2 - b, h], [0, h]], { ...o, p, sharp: 1 }); } // base at p, up +Y
  lathe(prof, o = {}) { let g = new THREE.LatheGeometry(prof.map((q) => new THREE.Vector2(Math.max(q[0], 1e-4), q[1])), o.seg || 16); if (o.sharp) { g = g.toNonIndexed(); g.computeVertexNormals(); g.setIndex([...Array(g.attributes.position.count).keys()]); smoothAround(g); } return this.prim(outward(g), o); }
  box(p, size, o = {}) { return this.prim(boxGeo(size, o.round, o.seg || 3), { ...o, p }); }
  torus(p, R, r, o = {}) { const g = new THREE.TorusGeometry(R, r, o.sides || 6, o.seg || 20, o.arc || 6.2832); if (!o.arc) return this.prim(g, { ...o, p }); return this.prim(g, { ...o, p }); } // ring in XY plane
  tube(pts, r, o = {}) { return this.prim(tubeGeo(pts, r, o), o); }

  // --- surface queries against sculpted geometry (bind space)
  frontZ(src, x, y, dir = 1) {
    let best = -1e9;
    for (const g of src) {
      const p = g.attributes.position.array, ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ay = p[a + 1], by = p[b + 1], cy = p[c + 1];
        if ((ay > y && by > y && cy > y) || (ay < y && by < y && cy < y)) continue;
        const ax = p[a], bx = p[b], cx = p[c]; if ((ax > x && bx > x && cx > x) || (ax < x && bx < x && cx < x)) continue;
        const D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(D) < 1e-12) continue;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, w = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D; if (u < -0.001 || w < -0.001 || u + w > 1.001) continue;
        const z = (u * p[a + 2] + w * p[b + 2] + (1 - u - w) * p[c + 2]) * dir; if (z > best) best = z;
      }
    }
    return best > -1e8 ? best * dir : null;
  }
  radial(src, y, th, cz = 0) { // outermost hit from the axis (0,y,cz) at angle th (0 = front, + = left)
    const dx = Math.sin(th), dz = Math.cos(th); let best = 0;
    for (const g of src) {
      const p = g.attributes.position.array, ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ay = p[a + 1], by = p[b + 1], cy = p[c + 1];
        if ((ay > y && by > y && cy > y) || (ay < y && by < y && cy < y)) continue;
        // project along the ray: s = side coordinate, r = along
        const as = p[a] * dz - (p[a + 2] - cz) * dx, bs = p[b] * dz - (p[b + 2] - cz) * dx, cs = p[c] * dz - (p[c + 2] - cz) * dx;
        if ((as > 0 && bs > 0 && cs > 0) || (as < 0 && bs < 0 && cs < 0)) continue;
        const D = (by - cy) * (as - cs) + (cs - bs) * (ay - cy); if (Math.abs(D) < 1e-12) continue;
        const u = ((by - cy) * -cs + (cs - bs) * (y - cy)) / D, w = ((cy - ay) * -cs + (as - cs) * (y - cy)) / D; if (u < -0.001 || w < -0.001 || u + w > 1.001) continue;
        const r = u * (p[a] * dx + (p[a + 2] - cz) * dz) + w * (p[b] * dx + (p[b + 2] - cz) * dz) + (1 - u - w) * (p[c] * dx + (p[c + 2] - cz) * dz); if (r > best) best = r;
      }
    }
    return best;
  }
  /** Cloth patch hugging a surface. fn(u -1..1, v 0..1) => [x,y]. o: {off,thick,nu,nv,dir,bone,color,...} */
  patch(src, fn, o = {}) {
    const nu = (o.nu || 8) + 3, nv = (o.nv || 8) + 3, dir = o.dir || 1, off = o.off ?? 0.05, th = o.thick ?? 0.05, memo = {};
    const g = gridGeo(nu, nv, (i, j, out) => {
      const a = Math.max(0, Math.min(nu - 3, i - 1)), b = Math.max(0, Math.min(nv - 3, j - 1)), k = a + b * nu, edge = i === 0 || j === 0 || i === nu - 1 || j === nv - 1;
      if (!memo[k]) { let [x, y] = fn(a / (nu - 3) * 2 - 1, b / (nv - 3)), z = null, x2 = x, y2 = y; for (let t = 0; t < 30 && z === null; t++) { z = this.frontZ(src, x2, y2, dir); if (z === null) { x2 *= 0.95; if (o.cy) y2 += (o.cy - y2) * 0.05; } } memo[k] = [x, y, z ?? 0]; }
      const m = memo[k]; out[0] = m[0]; out[1] = m[1]; out[2] = m[2] + dir * (edge ? off - th : off + (o.puff || 0) * (1 - (a / (nu - 3) * 2 - 1) ** 2));
    });
    const n = g.attributes.normal.array; let s = 0; for (let i = 2; i < n.length; i += 3) s += n[i] * dir;
    if (s < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } for (let i = 0; i < n.length; i++) n[i] = -n[i]; }
    return this.push(g, { near: o.bone ? null : src, ...o });
  }
  /** Band wrapped round a body at height y(th). o: {h,off,a0,a1,cz,n} */
  band(src, y, o = {}) {
    const full = o.a0 === undefined, n = o.n || 28, a0 = o.a0 ?? 0, a1 = o.a1 ?? 6.2832, h = o.h ?? 0.2, off = o.off ?? 0.05, Y = typeof y === 'function' ? y : () => y, sec = [[-0.5, -0.06], [-0.5, off * 0.7], [-0.36, off], [0.36, off], [0.5, off * 0.7], [0.5, -0.06]], memo = {};
    const g = gridGeo(full ? n : n + 1, sec.length, (i, j, out) => {
      const th = a0 + (a1 - a0) * i / n, r = memo[i] ??= this.radial(src, Y(th), th, o.cz || 0) || 0.3, q = sec[j]; out[0] = Math.sin(th) * (r + q[1]); out[1] = Y(th) + q[0] * h; out[2] = (o.cz || 0) + Math.cos(th) * (r + q[1]);
    }, full);
    // outward: compare a mid vertex normal with its direction
    const p = g.attributes.position.array, m = g.attributes.normal.array, k = 2 * (full ? n : n + 1) * 3; if (p[k] * m[k] + (p[k + 2] - (o.cz || 0)) * m[k + 2] < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } for (let i = 0; i < m.length; i++) m[i] = -m[i]; }
    return this.push(g, { near: o.bone ? null : src, ...o });
  }
  /** Skirt / coat tails: rings = [[y, rx, rz, z?],...] top→hem. o: {ripple,waves,open(front gap angle),n} swings with the legs */
  skirt(rings, o = {}) {
    const n = o.n || 36, L = rings.length, open = o.open || 0, all = [...rings], hem = rings[L - 1], t = o.thick ?? 0.07; all.push([hem[0] + 0.02 * Math.sign(rings[0][0] - hem[0]), hem[1] - t, hem[2] - t, hem[3]]); // then a lining back up inside
    for (let a = L - 2; a >= 0; a--) { const A = rings[a + 1], Q = rings[a], f = a ? 1 : 0.8, l = (k) => (A[k] || 0) + ((Q[k] || 0) - (A[k] || 0)) * f; all.push([l(0), l(1) - t * 1.6, l(2) - t * 1.6, l(3)]); }
    const nn = open ? n + 3 : n, g = gridGeo(nn, all.length, (i0, j, out) => {
      const i = open ? Math.max(0, Math.min(n, i0 - 1)) : i0, lip = i !== i0 - 1 && open ? t : 0, th = open ? open / 2 + (6.2832 - open) * i / n : i / n * 6.2832, q = all[j], f = (j < L ? j / (L - 1) : (all.length - 1 - j) / Math.max(1, all.length - 1 - L) ) ** 1.6, w = 1 + (o.ripple || 0) * f * Math.sin(th * (o.waves || 9) + 1);
      out[0] = Math.sin(th) * (q[1] * w - lip); out[1] = q[0] + (o.yf ? o.yf(th) * f : 0); out[2] = Math.cos(th) * (q[2] * w - lip) + (q[3] || 0);
    }, !open);
    const p = g.attributes.position.array, m = g.attributes.normal.array, k = (n / 4 | 0) * 3 + g.attributes.position.count / all.length * 3; if (p[k] * m[k] + p[k + 2] * m[k + 2] < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const c = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = c; } for (let i = 0; i < m.length; i++) m[i] = -m[i]; }
    if (o.bone) return this.push(g, o); g.userData.skirt = [rings[0][0], hem[0], o.follow ?? 0.6]; return this.push(g, { ...o, skirt: g.userData.skirt });
  }

  // --- merge everything
  finish(skinned = true) {
    const kept = this.ch.map(([g, o, side]) => { // visible triangles only
      const grp = g.userData.grp || (o.near ? o.near[0].userData.grp : GROUP[o.bone]), ix = g.index.array; if (!grp || !this.solids || o.skirt) return ix;
      const sol = this.solids.filter((s) => s.grp === grp && s.geo !== g); if (!sol.length) return ix; const p = g.attributes.position.array, n = p.length / 3, hid = new Uint8Array(n);
      for (let i = 0; i < n; i++) for (let k = 0; k < sol.length; k++) if (depth(sol[k].cs, p[i * 3] * side, p[i * 3 + 1], p[i * 3 + 2]) < -0.055) { hid[i] = 1; break; }
      return ix.filter((_, i) => { const t = i - i % 3; return !(hid[ix[t]] && hid[ix[t + 1]] && hid[ix[t + 2]]); });
    });
    let nv = 0, ni = 0; this.ch.forEach(([g], i) => { nv += g.attributes.position.count; ni += kept[i].length; });
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), C2 = new Float32Array(nv * 3), RM = new Float32Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), SI = skinned && new Uint8Array(nv * 4), SW = skinned && new Float32Array(nv * 4);
    let v = 0, t = 0, ci = 0; const col = new THREE.Color(), col2 = new THREE.Color();
    for (const [g, o, side] of this.ch) {
      const p = g.attributes.position.array, n = g.attributes.normal.array, c = o.color ? null : g.attributes.color?.array, count = p.length / 3, m = o.m || M.cloth, ix = kept[ci++], si = g.attributes.skinIndex?.array, sw = g.attributes.skinWeight?.array;
      if (o.color) col.set(o.color); if (o.c2) col2.set(o.c2); const bi = this.ix[o.bone] ?? 0; if (skinned && o.bone && !(o.bone in this.ix)) throw new Error('unknown bone ' + o.bone);
      for (let i = 0; i < count; i++) {
        const a = (v + i) * 3, b = i * 3, w = (v + i) * 4; P[a] = p[b] * side; P[a + 1] = p[b + 1]; P[a + 2] = p[b + 2]; N[a] = n[b] * side; N[a + 1] = n[b + 1]; N[a + 2] = n[b + 2];
        const ao = m[2] ? 1 : 0.8 + 0.2 * Math.min(1, n[b + 1] * 0.6 + 0.75); // baked soft shade underneath
        rich(c ? c[b] : col.r, c ? c[b + 1] : col.g, c ? c[b + 2] : col.b, ao, C, a); if (o.c2) rich(col2.r, col2.g, col2.b, ao, C2, a);
        RM[w] = m[0]; RM[w + 1] = m[1]; RM[w + 2] = m[2]; RM[w + 3] = o.pat || 0;
        if (!skinned) continue;
        const sway = ([y0, , fo]) => { // hips → thigh by the knee → shin by the hem; front follows the knees most
          const y = p[b + 1], f = this.rig.shinL.p[1], e = this.d.ank, k0 = Math.max(0, Math.min(1, (y0 - y) / (y0 - f))), k = k0 * k0 * (3 - 2 * k0) * fo * (p[b + 2] > 0 ? 1 : 0.8), sh = Math.max(0, Math.min(1, (f + 0.15 - y) / (f - e))) * 0.8, x = Math.max(0, Math.min(1, P[a] / 0.8 + 0.5)), xx = x * x * (3 - 2 * x), side2 = xx > 0.5;
          SI[w] = this.ix.hips; SI[w + 1] = this.ix.legL; SI[w + 2] = this.ix.legR; SI[w + 3] = side2 ? this.ix.shinL : this.ix.shinR; const sm = Math.abs(xx - 0.5) * 2 * sh; SW[w] = 1 - k; SW[w + 1] = k * xx * (side2 ? 1 - sm : 1); SW[w + 2] = k * (1 - xx) * (side2 ? 1 : 1 - sm); SW[w + 3] = k * (side2 ? xx : 1 - xx) * sm;
        };
        if (o.skirt) sway(o.skirt);
        else if (o.near) { // borrow weights from the closest cloth vertex underneath
          let bd = 1e9, bg = null, bk = 0; for (const s of o.near) { const q = s.attributes.position.array; for (let j = 0; j < q.length; j += 3) { const d = (q[j] - p[b]) ** 2 + (q[j + 1] - p[b + 1]) ** 2 + (q[j + 2] - p[b + 2]) ** 2; if (d < bd) { bd = d; bg = s; bk = j / 3 * 4; } } }
          const A = bg.attributes.skinIndex, B = bg.attributes.skinWeight; if (bg.userData.skirt) sway(bg.userData.skirt); else if (A) for (let j = 0; j < 4; j++) { SI[w + j] = side < 0 ? this.swap[A.array[bk + j]] : A.array[bk + j]; SW[w + j] = B.array[bk + j]; } else { SI[w] = this.ix.hips; SW[w] = 1; }
        } else if (si) for (let j = 0; j < 4; j++) { SI[w + j] = side < 0 ? this.swap[si[i * 4 + j]] : si[i * 4 + j]; SW[w + j] = sw[i * 4 + j]; } else { SI[w] = side < 0 ? this.swap[bi] : bi; SW[w] = 1; }
      }
      for (let i = 0; i < ix.length; i += 3) { I[t++] = v + ix[i]; I[t++] = v + ix[side < 0 ? i + 2 : i + 1]; I[t++] = v + ix[side < 0 ? i + 1 : i + 2]; }
      v += count;
    }
    const geo = new THREE.BufferGeometry(); const A = (k, a, s) => geo.setAttribute(k, new THREE.BufferAttribute(a, s));
    A('position', P, 3); A('normal', N, 3); A('color', C, 3); A('aC2', C2, 3); A('aRM', RM, 4); if (skinned) { A('skinIndex', SI, 4); A('skinWeight', SW, 4); }
    geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere(); this.ch = null; return geo;
  }
}
// weld normals of a faceted lathe around its axis but keep the profile edges crisp
function smoothAround(g) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) { // face normal → keep its (radial, y) mix, re-aim radially per vertex
    const ny = n.getY(i), h = Math.sqrt(Math.max(0, 1 - ny * ny)); const fx = n.getX(i), fz = n.getZ(i);
    for (let k = i; k < i + 3; k++) { let x = p.getX(k), z = p.getZ(k), l = Math.hypot(x, z); if (l < 1e-3) { x = fx; z = fz; l = Math.hypot(x, z) || 1; } const s = x * fx + z * fz < 0 ? -1 : 1; n.setXYZ(k, x / l * h * s, ny, z / l * h * s); }
  }
}
