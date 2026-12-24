// Organic mesh modeller.
// Describe a creature as a handful of soft "blobs"; they are smooth-unioned as a signed
// distance field, polygonised with surface nets, vertex-coloured and auto-skinned.
import * as THREE from 'three';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

/**
 * Blob spec (all in model space, metres, feet at y=0, facing +Z):
 *  { s:'ball',  p:[x,y,z], r:0.4 | [rx,ry,rz], rot:[x,y,z] }         ellipsoid
 *  { s:'limb',  a:[x,y,z], b:[x,y,z], r:0.1, r2:0.06 }                tapered capsule
 *  { s:'box',   p, size:[x,y,z] (full), round:0.05, rot }             rounded box
 *  { s:'torus', p, R:0.3, r:0.05, rot }                               ring (axis = Y)
 *  { s:'cone',  p, h:0.4, r:0.2, r2:0.02, rot }                       soft cone up +Y from p
 * common: color:'#hex', bone:'name', k:0.08 (blend radius), op:'add'|'cut'|'paint',
 *         mirror:true (duplicates across X; bone 'armL' becomes 'armR'), cb: colour blend sharpness
 */
function compile(list, defK) {
  const out = [];
  for (const b0 of list) {
    const variants = [b0];
    if (b0.mirror) {
      const m = { ...b0, mirror: false };
      const f = (q) => q && [-q[0], q[1], q[2]];
      m.p = f(b0.p); m.a = f(b0.a); m.b = f(b0.b);
      if (b0.rot) m.rot = [b0.rot[0], -b0.rot[1], -b0.rot[2]];
      if (b0.bone && /L$/.test(b0.bone)) m.bone = b0.bone.replace(/L$/, 'R');
      else if (b0.bone && /L(\d+)$/.test(b0.bone)) m.bone = b0.bone.replace(/L(\d+)$/, 'R$1');
      variants.push(m);
    }
    for (const b of variants) {
      const c = { s: b.s || 'ball', op: b.op || 'add', k: b.k ?? defK, bone: b.bone || 'root', cb: b.cb ?? 1 };
      c.color = new THREE.Color(b.color || '#ffffff');
      if (c.s === 'limb') {
        c.a = V(b.a); c.ba = V(b.b).sub(c.a); c.r = b.r; c.r2 = b.r2 ?? b.r;
        c.len2 = Math.max(1e-9, c.ba.lengthSq());
        const R = Math.max(c.r, c.r2), e = V(b.b);
        c.min = c.a.clone().min(e).subScalar(R); c.max = c.a.clone().max(e).addScalar(R);
      } else {
        c.p = V(b.p);
        c.inv = b.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...b.rot)).invert() : null;
        let ext;
        if (c.s === 'ball') { c.r = Array.isArray(b.r) ? V(b.r) : new THREE.Vector3(b.r, b.r, b.r); ext = Math.max(c.r.x, c.r.y, c.r.z); }
        else if (c.s === 'box') { c.round = b.round ?? 0.04; c.h = V(b.size).multiplyScalar(0.5).subScalar(c.round); ext = V(b.size).length() / 2; }
        else if (c.s === 'torus') { c.R = b.R; c.r = b.r; ext = b.R + b.r; }
        else if (c.s === 'cone') { c.hh = b.h; c.r = b.r; c.r2 = b.r2 ?? 0.01; ext = b.h + b.r; }
        c.min = c.p.clone().subScalar(ext); c.max = c.p.clone().addScalar(ext);
      }
      out.push(c);
    }
  }
  return out;
}

const q = new THREE.Vector3();
function dist(c, x, y, z) {
  if (c.s === 'limb') {
    const px = x - c.a.x, py = y - c.a.y, pz = z - c.a.z;
    let t = (px * c.ba.x + py * c.ba.y + pz * c.ba.z) / c.len2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - c.ba.x * t, dy = py - c.ba.y * t, dz = pz - c.ba.z * t;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (c.r + (c.r2 - c.r) * t);
  }
  q.set(x - c.p.x, y - c.p.y, z - c.p.z); if (c.inv) q.applyQuaternion(c.inv);
  if (c.s === 'ball') {
    const ax = q.x / c.r.x, ay = q.y / c.r.y, az = q.z / c.r.z;
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    if (k0 < 1e-6) return -Math.min(c.r.x, c.r.y, c.r.z);
    const bx = ax / c.r.x, by = ay / c.r.y, bz = az / c.r.z;
    return k0 * (k0 - 1) / Math.sqrt(bx * bx + by * by + bz * bz);
  }
  if (c.s === 'box') {
    const dx = Math.abs(q.x) - c.h.x, dy = Math.abs(q.y) - c.h.y, dz = Math.abs(q.z) - c.h.z;
    const mx = Math.max(dx, 0), my = Math.max(dy, 0), mz = Math.max(dz, 0);
    return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(dx, dy, dz), 0) - c.round;
  }
  if (c.s === 'torus') { const a = Math.sqrt(q.x * q.x + q.z * q.z) - c.R; return Math.sqrt(a * a + q.y * q.y) - c.r; }
  // cone
  let t = q.y / c.hh; t = t < 0 ? 0 : t > 1 ? 1 : t; const dy = q.y - t * c.hh;
  return Math.sqrt(q.x * q.x + q.z * q.z + dy * dy) - (c.r + (c.r2 - c.r) * t);
}
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

function field(cs, x, y, z) {
  let d = 1e9;
  for (const c of cs) {
    if (c.op === 'paint') continue;
    const e = dist(c, x, y, z);
    d = c.op === 'cut' ? smax(d, -e, c.k) : smin(d, e, c.k);
  }
  return d;
}

/** Build a BufferGeometry from blobs. opts: { cell:0.04 (smaller = finer), k:0.08, bones:{name:index} } */
export function sculpt(blobs, opts = {}) {
  const cs = compile(blobs, opts.k ?? 0.08), cell = opts.cell ?? 0.04, pad = cell * 2.5;
  const min = new THREE.Vector3(1e9, 1e9, 1e9), max = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (const c of cs) if (c.op === 'add') { min.min(c.min); max.max(c.max); }
  min.subScalar(pad); max.addScalar(pad);
  const nx = Math.ceil((max.x - min.x) / cell) + 1, ny = Math.ceil((max.y - min.y) / cell) + 1, nz = Math.ceil((max.z - min.z) / cell) + 1;
  const F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  // coarse-to-fine: skip far blocks (field is ~1-Lipschitz)
  const B = 4, lim = cell * B * 0.9 + (opts.k ?? 0.08);
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const ei = Math.min(i + B, nx), ej = Math.min(j + B, ny), ek = Math.min(k + B, nz);
    const d = field(cs, min.x + (i + B / 2) * cell, min.y + (j + B / 2) * cell, min.z + (k + B / 2) * cell);
    const far = Math.abs(d) > lim * 1.8;
    for (let c = k; c < ek; c++) for (let b = j; b < ej; b++) for (let a = i; a < ei; a++)
      F[at(a, b, c)] = far ? d : field(cs, min.x + a * cell, min.y + b * cell, min.z + c * cell);
  }
  const idx = new Int32Array(nx * ny * nz).fill(-1), pos = [], tri = [];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = F[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) if ((m >> a & 1) !== (m >> b & 1)) {
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    idx[at(i, j, k)] = pos.length / 3;
    pos.push(min.x + (i + sx / n) * cell, min.y + (j + sy / n) * cell, min.z + (k + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? tri.push(a, c, b, a, d, c) : tri.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[at(i, j, k)] < 0;
    if (s !== F[at(i + 1, j, k)] < 0) quad(idx[at(i, j - 1, k - 1)], idx[at(i, j, k - 1)], idx[at(i, j, k)], idx[at(i, j - 1, k)], !s);
    if (s !== F[at(i, j + 1, k)] < 0) quad(idx[at(i - 1, j, k - 1)], idx[at(i - 1, j, k)], idx[at(i, j, k)], idx[at(i, j, k - 1)], !s);
    if (s !== F[at(i, j, k + 1)] < 0) quad(idx[at(i - 1, j - 1, k)], idx[at(i, j - 1, k)], idx[at(i, j, k)], idx[at(i - 1, j, k)], !s);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const e = cell * 0.4, bones = opts.bones, si = bones && new Uint16Array(N * 4), sw = bones && new Float32Array(N * 4);
  const adds = cs.filter((c) => c.op !== 'cut'), tmp = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    for (let it = 0; it < 2; it++) { // project onto the true surface
      const d = field(cs, x, y, z);
      tmp.set(field(cs, x + e, y, z) - field(cs, x - e, y, z), field(cs, x, y + e, z) - field(cs, x, y - e, z), field(cs, x, y, z + e) - field(cs, x, y, z - e)).normalize();
      const st = Math.max(-cell, Math.min(cell, d)) * 0.8; x -= tmp.x * st; y -= tmp.y * st; z -= tmp.z * st;
    }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[i * 3] = tmp.x; nor[i * 3 + 1] = tmp.y; nor[i * 3 + 2] = tmp.z;
    let r = 0, g = 0, b = 0, w = 0; const bw = {};
    for (const c of adds) {
      if (c.op === 'paint') continue;
      const d = Math.max(0, dist(c, x, y, z)), soft = Math.max(cell * 0.6, c.k * 0.3) / c.cb;
      const ww = Math.exp(-(d * d) / (soft * soft)) + 1e-6 / (1 + d * d * 100); r += c.color.r * ww; g += c.color.g * ww; b += c.color.b * ww; w += ww;
      if (bones) { const s2 = Math.max(cell, c.k * 0.55), kk = Math.exp(-(d * d) / (s2 * s2)) + 1e-7; bw[c.bone] = (bw[c.bone] || 0) + kk; }
    }
    r /= w; g /= w; b /= w;
    for (const c of adds) if (c.op === 'paint') { // markings: colour only
      const d = dist(c, x, y, z), f = 1 - THREE.MathUtils.smoothstep(d, -cell * 0.5 / c.cb, cell * 0.5 / c.cb);
      r += (c.color.r - r) * f; g += (c.color.g - g) * f; b += (c.color.b - b) * f;
    }
    col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    if (bones) {
      const top = Object.entries(bw).sort((p, q2) => q2[1] - p[1]).slice(0, 4), s = top.reduce((p, t) => p + t[1], 0);
      top.forEach(([name, ww], j) => { if (!(name in bones)) throw new Error('sculpt: unknown bone ' + name); si[i * 4 + j] = bones[name]; sw[i * 4 + j] = ww / s; });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (bones) { geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  geo.setIndex(tri);
  geo.computeBoundingSphere(); geo.boundingSphere.radius *= 1.6; // room for animation
  return geo;
}

const cache = new Map();
/**
 * Sculpt a skinned creature. Geometry is cached by `key`, skeletons are per-instance.
 *  rig: { root:{p:[0,0,0]}, hips:{parent:'root', p:[0,.4,0]}, ... }  p = WORLD position of the joint in the bind pose
 *  returns { mesh, bones:{name:THREE.Bone}, rest:{name:{pos,quat}} }.
 *  Bones have identity rotation at bind, so bone.rotation is simply the pose offset. Attach hats/eyes to bones with bones.head.add(obj)
 *  (child position = worldPos - joint worldPos).
 */
export function sculptSkinned(key, blobs, rig, material, opts = {}) {
  const names = Object.keys(rig), index = Object.fromEntries(names.map((n, i) => [n, i]));
  if (!cache.has(key)) cache.set(key, sculpt(blobs, { ...opts, bones: index }));
  const bones = {}, rest = {};
  for (const n of names) {
    const b = bones[n] = new THREE.Bone(); b.name = n; const d = rig[n], p = V(d.p);
    if (d.parent) { p.sub(V(rig[d.parent].p)); bones[d.parent].add(b); }
    b.position.copy(p); rest[n] = { pos: p.clone() };
  }
  const mesh = new THREE.SkinnedMesh(cache.get(key), material);
  const rootBone = bones[names[0]]; mesh.add(rootBone); rootBone.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(names.map((n) => bones[n])), new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, bones, rest };
}
/** Static sculpt with the same cache. */
export function sculptMesh(key, blobs, material, opts = {}) {
  if (!cache.has(key)) cache.set(key, sculpt(blobs, opts));
  const m = new THREE.Mesh(cache.get(key), material); m.castShadow = m.receiveShadow = true; return m;
}
