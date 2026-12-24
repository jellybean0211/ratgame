// createHuman(id): the 20 homeowners of Crumb Street + 'exterminator'. API in docs/ARCHITECTURE.md.
//  humans_kit.js   merged skinned geometry: sculpts, prims, cloth patches, fabric prints
//  humans_body.js  parametric body, face     humans_cast.js  who is who (proportions, wardrobe, hair)
//  humans_items.js held items                humans_anim.js  poses and timing
import * as THREE from 'three';
import { Body, DIM } from './humans_body.js';
import { CAST } from './humans_cast.js';
import { createItem } from './humans_items.js';
import { humanMat } from './humans_kit.js';
import { ANIMS, FADE, KEYS, pose, stand } from './humans_anim.js';
import { glass } from '../gfx/materials.js';

export const HUMAN_IDS = Object.keys(CAST);
/** brow raise, brow angle (+ = furious), second-brow raise, lids, pupils, mouth width/open/curve, grit */
const MOODS = {
  calm: { by: 0, ba: 0, bd: 0, lid: 0.22, lo: 0.05, ps: 1, W: 0.27, O: 0, C: 0.3, gr: 0 },
  curious: { by: 0.06, ba: -0.05, bd: 0.13, lid: 0.12, lo: 0.12, ps: 1.08, W: 0.17, O: 0.1, C: 0, gr: 0 },
  angry: { by: -0.13, ba: 0.5, bd: 0, lid: 0.34, lo: 0.32, ps: 0.72, W: 0.38, O: 0.26, C: -0.3, gr: 1 },
  scared: { by: 0.16, ba: -0.45, bd: 0, lid: 0, lo: 0, ps: 0.5, W: 0.3, O: 0.42, C: -0.25, gr: 0 },
  dizzy: { by: 0.07, ba: -0.2, bd: 0.09, lid: 0.3, lo: 0.12, ps: 0.55, W: 0.24, O: 0.2, C: -0.15, gr: 0 },
};
const FK = Object.keys(MOODS.calm);
const { sin, cos, max, min, abs, exp, PI } = Math, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// ---------- build once per id ----------
const cache = new Map();
function build(id) {
  if (cache.has(id)) return cache.get(id);
  const spec = CAST[id], d = { ...DIM, ...spec.d }, B = new Body(d, spec.dangles ? spec.dangles(d) : []); B.skin = spec.f.skin; B.head(spec.f); spec.build(B);
  const hs = d.hs, f = spec.f, out = { spec, d, rig: B.rig, names: B.names, ix: B.ix };
  if (!f.noMouth) { // height field the mouth slides on
    const m = f.mouth, src = B.beard ? [B.headGeo, B.beard] : [B.headGeo], nx = 15, ny = 13, x0 = -0.62, y0 = m.y - 0.62, z = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = B.frontZ(src, (x0 + i / (nx - 1) * 1.24) * hs, d.headY + (y0 + j / (ny - 1) * 1.0) * hs); z[j * nx + i] = v === null ? 0.3 : (v - d.headZ) / hs; }
    out.field = { nx, ny, x0, y0, z };
  }
  if (B.lens) { const g = B.lens.flatMap(([x, y, z, rx, ry, one]) => (one ? [1] : [1, -1]).map((s) => new THREE.CircleGeometry(1, 20).scale(rx * hs, ry * hs, 1).translate(s * x * hs, y * hs + 0.72 * hs, z * hs + d.headZ * 0.4))); out.lensGeo = merge(g); }
  out.geo = B.finish(); out.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.2, 0), 7); out.browSlope = B.browSlope || 0; cache.set(id, out); return out;
}
function merge(gs) { const p = [], n = [], ix = []; for (const g of gs) { const o = p.length / 3; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); for (const i of g.index.array) ix.push(i + o); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g; }

// ---------- elastic mouth: dark inside, teeth, tongue and a lip line, rebuilt when its shape changes ----------
const MU = 17, RS = 5, mouthIdx = (() => {
  const ix = [], strip = (o, r) => { for (let j = 0; j < r - 1; j++) for (let i = 0; i < MU - 1; i++) { const a = o + j * MU + i, b = a + 1, c = b + MU, d = a + MU; ix.push(a, b, c, a, c, d); } return o + r * MU; };
  let o = strip(0, 5); o = strip(o, 3); o = strip(o, 2); o = strip(o, 2); const n = (MU - 1) * 2; for (let i = 0; i < n; i++) for (let k = 0; k < RS; k++) { const a = o + i * RS + k, b = o + i * RS + (k + 1) % RS, c = o + (i + 1) % n * RS + (k + 1) % RS, d = o + (i + 1) % n * RS + k; ix.push(a, b, c, a, c, d); } return ix;
})(), MV = MU * 12 + (MU - 1) * 2 * RS;
class Mouth {
  constructor(b, mat) {
    const m = b.spec.f.mouth, g = this.geo = new THREE.BufferGeometry(); this.b = b; this.m = m; this.F = b.field; this.last = [9, 9, 9, 9]; this.pos = new Float32Array(MV * 3); this.nor = new Float32Array(MV * 3);
    const col = new Float32Array(MV * 3), rm = new Float32Array(MV * 4), c = new THREE.Color(), skin = new THREE.Color(b.spec.f.skin), lip = m.lip || skin.clone().multiplyScalar(0.42).lerp(new THREE.Color('#5a1f1a'), 0.35).getStyle();
    const fill = (a, n, hex, r) => { c.set(hex); for (let i = a; i < a + n; i++) { col.set([c.r, c.g, c.b], i * 3); rm.set([r, 0, 0, 0], i * 4); } };
    fill(0, MU * 5, '#3b0d12', 0.6); fill(MU * 5, MU * 3, '#d9566a', 0.4); fill(MU * 8, MU * 4, m.teeth || '#fffaf0', 0.25); fill(MU * 12, MV - MU * 12, lip, m.lip ? 0.35 : 0.6);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aC2', new THREE.BufferAttribute(new Float32Array(MV * 3), 3)); g.setAttribute('aRM', new THREE.BufferAttribute(rm, 4)); g.setIndex(mouthIdx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.name = 'mouth'; this.set(0.3, 0, 0.2, 0);
  }
  z(x, y) { const F = this.F, u = clamp((x - F.x0) / 1.24 * (F.nx - 1), 0, F.nx - 1.001), v = clamp((y - F.y0) * (F.ny - 1), 0, F.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * F.nx + i, z = F.z; return (z[k] * (1 - a) + z[k + 1] * a) * (1 - b) + (z[k + F.nx] * (1 - a) + z[k + F.nx + 1] * a) * b; }
  put(i, x, y, off, nx, ny, nz) { const h = this.b.d.hs, p = this.pos, n = this.nor; i *= 3; p[i] = x * h; p[i + 1] = y * h + 0.72 * h; p[i + 2] = (this.z(x, y) + off) * h + this.b.d.headZ * 0.4; const l = 1 / Math.hypot(nx, ny, nz); n[i] = nx * l; n[i + 1] = ny * l; n[i + 2] = nz * l; }
  set(W, O, C, gr) { // half width, opening, corner curve (+ smile), teeth grit 0..1
    const L = this.last; if (abs(L[0] - W) + abs(L[1] - O) + abs(L[2] - C) + abs(L[3] - gr) < 0.004) return; L[0] = W; L[1] = O; L[2] = C; L[3] = gr;
    const y0 = this.m.y, w = W * (this.m.w || 1) * (1 - 0.18 * clamp(O, 0, 1)); let o;
    const U = (i) => -1 + 2 * i / (MU - 1), mid = (u) => y0 + C * w * (u * u - 0.35), hh = (u) => O * Math.pow(max(0, 1 - u * u), 0.55), top = (u) => mid(u) + hh(u) * (C > 0 ? 0.3 : 0.5), bot = (u) => mid(u) - hh(u) * (C > 0 ? 0.7 : 0.5);
    for (let i = 0; i < MU; i++) {
      const u = U(i), x = u * w, a = top(u), b = bot(u), H = a - b;
      for (let j = 0; j < 5; j++) this.put(j * MU + i, x, b + H * j / 4, 0.012, u * 0.5, 0.1, 1);
      o = MU * 5; const th = H * (0.42 - 0.42 * gr) * (1 - u * u * 0.8); for (let j = 0; j < 3; j++) this.put(o + j * MU + i, x * 0.72, b + H * 0.04 + th * j / 2, 0.022 + 0.02 * sin(PI * j / 2), u * 0.5, 0.5, 1);
      o = MU * 8; const tt = min(H * 0.5, 0.11) * (1 - gr) + H * 0.46 * gr, tb = H * 0.42 * gr, k = 0.93; this.put(o + i, x * k, a - tt, 0.028, u * 0.5, 0.1, 1); this.put(o + MU + i, x * k, a, 0.028, u * 0.5, 0.1, 1); this.put(o + MU * 2 + i, x * k, b, 0.026, u * 0.5, 0, 1); this.put(o + MU * 3 + i, x * k, b + tb, 0.026, u * 0.5, 0, 1);
    }
    o = MU * 12; const n = (MU - 1) * 2, r0 = this.m.lip ? 0.04 : 0.028;
    for (let i = 0; i < n; i++) { const up = i < MU, u = up ? U(i) : U(n - i), x = u * w, y = up ? top(u) : bot(u), r = r0 * (0.45 + 0.55 * Math.sqrt(max(0, 1 - u * u * 0.96))) * (up ? 1 : 1.12); for (let k = 0; k < RS; k++) { const a = k / RS * 2 * PI, ca = cos(a), sa = sin(a); this.put(o + i * RS + k, x + ca * u * r * 0.4, y + ca * r * (up ? 1 : -1), 0.018 + sa * r * 0.9 * (up ? -1 : 1), u * 0.4, ca * (up ? 1 : -1), (up ? -1 : 1) * sa + 0.35); } }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}

// ---------- scratch (no per-frame allocation) ----------
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), m1 = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export function createHuman(id) {
  if (!CAST[id]) id = 'doug';
  const b = build(id), { spec, d } = b, sc = spec.scale, S = spec.S, mat = humanMat(), root = new THREE.Group(), inner = new THREE.Group(), bones = {}; root.name = 'human_' + id; root.add(inner);
  for (const n of b.names) { const r = b.rig[n], o = bones[n] = new THREE.Bone(); o.name = n; o.position.fromArray(r.p); if (r.parent) { o.position.sub(v1.fromArray(b.rig[r.parent].p)); bones[r.parent].add(o); } }
  const mesh = new THREE.SkinnedMesh(b.geo, mat); mesh.add(bones.root); bones.root.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(b.names.map((n) => bones[n])), new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = b.geo.boundingSphere; inner.add(mesh);
  const rest = {}; for (const n of ['hips', 'browL', 'browR', 'head']) rest[n] = bones[n].position.clone();
  const mouth = b.field ? new Mouth(b, mat) : null; if (mouth) bones.head.add(mouth.mesh); // head joint sits 0.72 head units below head centre
  if (b.lensGeo) { const l = new THREE.Mesh(b.lensGeo, glass('#eaf6ff', 0.2)); l.name = 'lens'; l.renderOrder = 2; bones.head.add(l); }

  // held things: grip frame has +Y along the item, +Z away from the holder
  const grip = (S2, s) => { const g = new THREE.Group(); g.position.set(-s * 0.19 * d.hand, -0.36 * d.hand, 0); g.rotation.order = 'XYZ'; g.rotation.x = PI / 2; bones['hand' + S2].add(g); return g; };
  const gripR = grip('R', -1), gripL = grip('L', 1), item = createItem(spec.item, mat); gripR.add(item);
  if (spec.left) gripL.add(createItem(spec.left, mat)); const phone = createItem('phone', mat); phone.visible = false; phone.rotation.set(0, 0, 0); gripL.add(phone);
  const hand = new THREE.Object3D(); hand.name = 'hand'; root.add(hand);
  const head = bones.head, tip = item.userData.tip, aim = item.userData.aim;

  // exterminator hose from tank to lance
  let hose = null; if (spec.cable) { const n = 14, k = 7, g = new THREE.BufferGeometry(), ix = [], P = new Float32Array((n + 1) * k * 3), N = new Float32Array(P.length), c = new Float32Array(P.length), rm = new Float32Array((n + 1) * k * 4); for (let i = 0; i <= n; i++) for (let j = 0; j < k; j++) { const v = i % 2 ? 0.035 : 0.012; c.set([v, v * 1.05, v * 1.1], (i * k + j) * 3); rm.set([0.4, 0, 0, 0], (i * k + j) * 4); if (i < n) { const a = i * k + j, b2 = i * k + (j + 1) % k; ix.push(a, b2 + k, b2, a, a + k, b2 + k); } } g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aC2', new THREE.BufferAttribute(new Float32Array(P.length), 3)); g.setAttribute('aRM', new THREE.BufferAttribute(rm, 4)); g.setIndex(ix); hose = { mesh: new THREE.Mesh(g, mat), P, N, n, k, g }; hose.mesh.frustumCulled = false; hose.mesh.castShadow = true; inner.add(hose.mesh); }

  // anim state
  const h = { S, time: 0, ph: 0, spd: 1, seed: id.length * 1.7 + id.charCodeAt(1) * 0.37, leg: (d.hipY - d.ank) / 1.55, hipY: d.hipY, seat: Math.max(0.55, d.pelvis[1] * 0.95 + 0.05), aim, left: !!spec.left };
  { // hand-to-ear reach for the phone pose, solved once per body
    const a = d.al[0], b2 = d.al[1] + 0.35 * d.hand, dx = d.hs * 1.12 - d.shX, dy = d.headY - d.shY - 0.1, D = clamp(Math.hypot(dx, dy), abs(a - b2) + 0.05, a + b2 - 0.05); h.earO = Math.atan2(dx, -dy) - Math.acos(clamp((a * a + D * D - b2 * b2) / (2 * a * D), -1, 1)); h.earB = PI - Math.acos(clamp((a * a + b2 * b2 - D * D) / (2 * a * b2), -1, 1));
  }
  const cur = pose(), from = pose(), tgt = pose(), l1 = (d.hipY - 0.05 - d.ank) / 2, legX = d.lx;
  let anim = '', fade = 1, fadeT = 0.2, mood = 'calm', blink = 1 + h.seed % 2, blinkV = 0, yaw = 0, pitch = 0, itemPop = 1, first = true;
  const face = { ...MOODS.calm }, goal = { ...MOODS.calm }, R = { lid: 0, lo: 0, by: 0, C: 0, ...spec.rest };
  const springs = [...(spec.dangles ? spec.dangles(d) : []).map((g, i) => ({ b: bones['d' + i], k: 90, c: 7, g: 0.55 })), { b: bones.belly, k: 210, c: 11, g: 0.0, belly: 1 }].map((s) => ({ ...s, p: new THREE.Vector3(), v: new THREE.Vector3() }));

  const setArm = (s, sg, P) => { // f = forward swing, o = out, t = twist
    const a = bones['arm' + s], f = bones['fore' + s], w = bones['hand' + s]; q1.setFromAxisAngle(X, -P[s + 'f']); q2.setFromAxisAngle(Z, sg * P[s + 'o']); q3.setFromAxisAngle(Y, sg * P[s + 't']); a.quaternion.copy(q1).multiply(q2).multiply(q3);
    f.quaternion.setFromAxisAngle(X, -max(0, P[s + 'b'])); w.quaternion.setFromAxisAngle(X, -P[s + 'w']);
    const c = P[s + 'c']; bones['fing' + s].rotation.z = -sg * (0.12 + 1.35 * c); bones['tip' + s].rotation.z = -sg * (0.15 + 1.6 * c); bones['thumb' + s].rotation.set(-0.15 + 0.25 * c, 0, -sg * 0.75 * c);
  };
  const tiltTip = (y, W, n) => { // swing the item about the grip until its tip is at height y (root space)
    let tilt = 0; const r0 = item.rotation.x;
    for (let i = 0; i < n; i++) { v1.setFromMatrixPosition(item.matrixWorld); v2.copy(tip); item.localToWorld(v2); root.worldToLocal(v1); root.worldToLocal(v2); const hd = max(0.5 * sc, Math.hypot(v2.x - v1.x, v2.z - v1.z)); tilt = clamp(tilt + (v2.y - y) / hd, -1.9, 1.2); item.rotation.x = r0 + tilt * W; item.updateMatrixWorld(true); }
  };
  const setLeg = (s, sg, P) => { // two-bone IK in character space, knee forward
    const k = s === 'L' ? 'l' : 'r', H = bones.hips, leg = bones['leg' + s], fy = P[k + 'w'];
    v1.set(sg * legX, -0.05, 0).applyQuaternion(H.quaternion).add(H.position); v2.set(sg * legX + P[k + 'x'], d.ank + max(P[k + 'y'], -0.25), P[k + 'z']); v3.subVectors(v2, v1); let D = v3.length(); const mx = l1 * 2 * 0.998; if (D > mx) { v3.multiplyScalar(mx / D); D = mx; } if (D < 0.3) D = 0.3; v3.normalize();
    const al = Math.acos(clamp(D / (2 * l1), -1, 1)); // equal bones
    // frame: -Y along the leg, +Z toward the foot's heading
    v2.set(sin(fy * 0.8 + sg * 0.12), 0.15, cos(fy * 0.8)); const dt = v2.dot(v3); v2.addScaledVector(v3, -dt).normalize(); v1.copy(v3).negate(); v3.crossVectors(v1, v2); m1.makeBasis(v3, v1, v2); q1.setFromRotationMatrix(m1); q2.setFromAxisAngle(X, -al); q1.multiply(q2); // thigh in char space
    leg.quaternion.copy(H.quaternion).invert().multiply(q1); bones['shin' + s].quaternion.setFromAxisAngle(X, 2 * al); q2.setFromAxisAngle(X, 2 * al); q1.multiply(q2); q2.setFromEuler(e1.set(P[k + 'p'], fy, 0)); bones['foot' + s].quaternion.copy(q1.invert()).multiply(q2);
  };

  const api = {
    root, height: (d.headY + 1.1 * d.hs) * sc, hand, head, item, bones, mesh, scale: sc,
    get mood() { return mood; },
    setMood(m) { if (MOODS[m]) mood = m; },
    flash(a) { mat.userData.flash.value.w = a; },
    /** A loose copy of the held item for projectiles (grip at origin, +Y up, world size). */
    makeItem() { const m = createItem(spec.item); m.scale.setScalar(sc); return m; },
    update(dt, s = {}) {
      dt = min(max(dt || 0, 0), 0.1); h.time += dt; const name = ANIMS[s.anim] ? s.anim : 'idle', t = Number.isFinite(s.t) ? s.t : 0, sp = clamp(s.speed ?? 1, 0, 1); h.spd = sp;
      if (name !== anim) { for (const k of KEYS) from[k] = cur[k]; fade = first ? 1 : 0; fadeT = FADE[name] ?? 0.2; if (anim === 'throw') itemPop = 0; anim = name; }
      const cad = (S.cad || 1) * (name === 'walk' ? L(0.45, 0.95, sp) : name === 'run' ? L(1.1, 1.75, sp) : name === 'charge' ? 2.0 : name === 'panic' ? 2.35 : 0);
      if (cad) h.ph = (h.ph + dt * (s.vel ? s.vel / sc / (h.leg * (name === 'walk' ? 2.07 : 4.5)) : cad)) % 1; // s.vel (m/s) locks feet to the ground
      stand(tgt, h); ANIMS[name](tgt, h, /^(idle|walk|run|look|spray|charge|grab|stunned|panic|phone)$/.test(name) ? t : clamp(t, 0, 1), s);
      fade = min(1, fade + dt / fadeT); const w = fade * fade * (3 - 2 * fade), P = cur; for (const k of KEYS) P[k] = from[k] + (tgt[k] - from[k]) * w;

      // --- torso
      const hp = bones.hips; hp.position.set(rest.hips.x + P.x, rest.hips.y + P.y, rest.hips.z + P.z); hp.rotation.set(P.hx, P.hy, P.hz, 'YXZ'); bones.spine.rotation.set(P.sx, P.sy, P.sz, 'YXZ'); bones.chest.rotation.set(P.cx, P.cy, P.cz, 'YXZ');
      setArm('L', 1, P); setArm('R', -1, P); item.rotation.x = aim ? 0 : P.ip;
      inner.scale.set(sc * (1 + P.sq * 0.6), sc * (1 - P.sq), sc * (1 + P.sq * 0.6)); inner.position.y = P.up * sc; inner.rotation.set(P.tx, 0, P.tz);

      // --- head tracking (eyes lead, neck follows)
      let ty = 0, tp = 0; const trk = P.trk; if (s.lookAt && trk > 0.01) { root.updateWorldMatrix(true, false); v1.copy(s.lookAt); root.worldToLocal(v1); const hy = d.headY * sc; ty = Math.atan2(v1.x, v1.z); tp = Math.atan2(hy - v1.y, Math.hypot(v1.x, v1.z)); if (abs(ty) > 2.2) ty = tp = 0; ty = clamp(ty, -1.15, 1.15); tp = clamp(tp, -0.5, 0.75); }
      const kt = 1 - exp(-dt * 7), wy = ty * trk, wp = tp * trk; yaw += (wy - yaw) * kt; pitch += (wp - pitch) * kt; if (first) { yaw = wy; pitch = wp; }
      const ny = P.ny + yaw, nx = P.nx + pitch; bones.neck.rotation.set(nx * 0.4, ny * 0.45, P.nz * 0.4, 'YXZ'); head.rotation.set(nx * 0.6, ny * 0.55, P.nz * 0.6, 'YXZ');

      // --- contact: hips (then elbow) bring the fist low, then the item tilts until its tip kisses the floor
      inner.updateMatrixWorld(true);
      if (P.gnd > 0.01) {
        const W = P.gnd, top = max(rest.hips.y - 0.3, hp.position.y), want = P.gh + 0.62; let bend = 0;
        for (let i = 0; i < 3; i++) {
          v1.setFromMatrixPosition(bones.fingR.matrixWorld); root.worldToLocal(v1); const e = v1.y / sc - want, y = clamp(hp.position.y - e * W, d.hipY * 0.42, top), rem = e + (y - hp.position.y); hp.position.y = y; bend = clamp(bend - rem * 0.8 * W, -0.1, 1.3); bones.foreR.quaternion.setFromAxisAngle(X, -max(0, P.Rb + bend)); hp.updateMatrixWorld(true);
        }
        if (item.visible) tiltTip((P.gh + 0.12) * sc, W, 4);
      }
      if (item.visible) { v2.copy(tip); item.localToWorld(v2); root.worldToLocal(v2); if (v2.y < 0.09 * sc) tiltTip(0.1 * sc, 1, 5); } // never poke through the floor
      setLeg('L', 1, P); setLeg('R', -1, P);

      // --- secondary motion: ponytails, snakes, bellies
      inner.updateMatrixWorld(true);
      for (const g of springs) {
        v1.setFromMatrixPosition(g.b.matrixWorld); if (first || v1.distanceToSquared(g.p) > 9) { g.p.copy(v1); g.v.set(0, 0, 0); }
        for (let left = dt; left > 1e-5;) { const e = min(left, 1 / 120); left -= e; v2.subVectors(v1, g.p); g.v.addScaledVector(v2, g.k * e).multiplyScalar(exp(-g.c * e)); g.p.addScaledVector(g.v, e); }
        v2.subVectors(g.p, v1); g.b.parent.getWorldQuaternion(q1); v2.applyQuaternion(q1.invert()); const l = v2.length(); if (l > 0.6) v2.multiplyScalar(0.6 / l);
        if (g.belly) g.b.position.set(clamp(v2.x, -0.16, 0.16) * 0.7, b.rig.belly.p[1] - b.rig.spine.p[1] + clamp(v2.y, -0.16, 0.16) * 0.7, clamp(v2.z, -0.1, 0.1) * 0.5);
        else g.b.rotation.set(clamp(-v2.z * 1.3, -0.9, 0.9) - clamp(nx + P.cx + P.sx + P.hx, -0.7, 0.9) * g.g, 0, clamp(v2.x * 1.3, -0.9, 0.9));
      }

      // --- hands: throw origin / where the rat dangles
      const G = name === 'grab' ? bones.fingL : bones.fingR; v1.setFromMatrixPosition(G.matrixWorld); if (name === 'grab') v1.y -= 0.12 * sc; else if (aim && item.visible) { v1.copy(tip); item.localToWorld(v1); } root.worldToLocal(v1); hand.position.copy(v1);
      if (name === 'throw' && t > 0.37) { item.visible = false; itemPop = 0; } else if (name !== 'throw') { itemPop = min(1, itemPop + dt * 2.6); const e = itemPop - 1; item.visible = itemPop > 0.02; item.scale.setScalar(max(0.01, 1 + 2.7 * e * e * e + 1.7 * e * e)); }
      phone.visible = name === 'phone' && w > 0.3; if (spec.left) gripL.children[0].visible = !(name === 'phone' || name === 'grab' || name === 'panic');

      // --- face
      const M = MOODS[mood]; for (const k of FK) goal[k] = M[k]; goal.lid = max(0, goal.lid + (R.lid - 0.15) * (mood === 'scared' ? 0 : 0.8)); goal.lo += R.lo * 0.6; goal.by += R.by; goal.C += R.C * (mood === 'calm' ? 1 : 0.4);
      if (P.mo > 0.01) { goal.O = max(goal.O, P.mo * (P.gr > 0.5 ? 0.3 : 0.5)); goal.gr = max(goal.gr * (P.mo > 0.8 ? 0 : 1), 0) * (1 - P.mo) + P.gr * P.mo; if (mood !== 'dizzy') goal.W = max(goal.W, 0.3 + 0.06 * P.mo); }
      if (name === 'look') { goal.lid = max(goal.lid, 0.42); goal.lo = max(goal.lo, 0.35); }
      const kf = first ? 1 : 1 - exp(-dt * 14); for (const k of FK) face[k] += (goal[k] - face[k]) * kf;
      blink -= dt; if (blink < 0) { blink = 1.6 + (sin(h.time * 91.7) * 0.5 + 0.5) * 3; blinkV = 0.17; } blinkV = max(0, blinkV - dt); const bl = mood === 'scared' ? 0 : sin(PI * blinkV / 0.17), dz = mood === 'dizzy';
      for (const g of ['L', 'R']) {
        const sg = g === 'L' ? 1 : -1, lid = max(clamp(face.lid + (dz ? 0.12 * sg : 0), 0, 1), bl), lo = max(face.lo, bl * 0.8), br = bones['brow' + g], eb = bones['eye' + g], by = face.by + (g === 'L' ? face.bd : 0) + 0.02 * P.mo;
        bones['lid' + g].rotation.set(-0.95 + lid * 1.5, 0, sg * face.ba * 0.42, 'ZXY'); bones['lo' + g].rotation.set(0.95 - lo * 0.75, 0, sg * -0.1, 'ZXY');
        br.position.set(rest['brow' + g].x - sg * 0.035 * max(0, face.ba), rest['brow' + g].y + by * d.hs, rest['brow' + g].z + (max(0, -by + 0.12 * face.ba) * b.browSlope + 0.02 * max(0, face.ba)) * d.hs); br.rotation.set(0, 0, sg * face.ba);
        const es = face.ps, ez = 1 / Math.sqrt(es * es * 0.27 + 0.73); eb.scale.set(es, es, ez);
        if (dz) { const a = h.time * 7 * sg; eb.rotation.set(0.35 * sin(a), 0.35 * cos(a), 0, 'YXZ'); } else { const ly = s.lookAt ? clamp((ty - yaw) * 0.9 + clamp(ty * trk - ny * 0.7, -0.4, 0.4) * 0.6, -0.5, 0.5) : name === 'look' ? 0.35 * cos(h.time * 1.15 + h.seed) : 0.22 * sin(h.time * 0.7 + h.seed) * (sin(h.time * 0.31) > 0 ? 1 : 0), lp = s.lookAt ? clamp(tp - pitch * 0.75, -0.35, 0.4) : 0.05; const e = first ? 1 : 1 - exp(-dt * 18); eb.rotation.y += (ly - eb.rotation.y) * e; eb.rotation.x += (lp - eb.rotation.x) * e; eb.rotation.z = 0; }
      }
      if (mouth) mouth.set(face.W + (dz ? 0.03 * sin(h.time * 6) : 0), face.O, face.C, face.gr);
      mat.userData.glow.value = spec.boss ? (mood === 'angry' ? 1.35 + 0.35 * sin(h.time * 9) : dz ? 0.6 + 0.5 * (sin(h.time * 23) > 0 ? 1 : 0) : 1) : 1 + 0.12 * sin(h.time * 13);

      if (hose) { // quadratic sag from tank to lance
        m1.copy(inner.matrixWorld).invert(); v1.fromArray(spec.cable.p).sub(v3.fromArray(b.rig.chest.p)).applyMatrix4(bones.chest.matrixWorld).applyMatrix4(m1); v2.set(0, -0.15, -0.35); item.localToWorld(v2).applyMatrix4(m1); v3.addVectors(v1, v2).multiplyScalar(0.5); v3.y -= 1.1 * clamp(1.6 - v1.distanceTo(v2) * 0.25, 0.3, 1.4); v3.x -= 0.55; v3.y = max(v3.y, 0.15); const { P: HP, N: HN, n, k } = hose;
        for (let i = 0; i <= n; i++) { const u = i / n, A = (1 - u) * (1 - u), Bq = 2 * u * (1 - u), C = u * u, px = v1.x * A + v3.x * Bq + v2.x * C, py = v1.y * A + v3.y * Bq + v2.y * C, pz = v1.z * A + v3.z * Bq + v2.z * C; let tx = (v3.x - v1.x) * (1 - u) + (v2.x - v3.x) * u, tyy = (v3.y - v1.y) * (1 - u) + (v2.y - v3.y) * u, tz = (v3.z - v1.z) * (1 - u) + (v2.z - v3.z) * u; const tl = Math.hypot(tx, tyy, tz) || 1; tx /= tl; tyy /= tl; tz /= tl; let ax = -tz, az = tx, al = Math.hypot(ax, az); if (al < 1e-3) { ax = 1; az = 0; al = 1; } ax /= al; az /= al; const bx = -az * tyy, by = az * tx - ax * tz, bz = ax * tyy, rr = i % 2 ? 0.115 : 0.095;
          for (let j = 0; j < k; j++) { const a = j / k * 2 * PI, c = cos(a), si = sin(a), o = (i * k + j) * 3, nx2 = ax * c + bx * si, ny2 = by * si, nz2 = az * c + bz * si; HN[o] = nx2; HN[o + 1] = ny2; HN[o + 2] = nz2; HP[o] = px + nx2 * rr; HP[o + 1] = py + ny2 * rr; HP[o + 2] = pz + nz2 * rr; } }
        hose.g.attributes.position.needsUpdate = hose.g.attributes.normal.needsUpdate = true;
      }
      first = false;
    },
    dispose() { mat.dispose(); mouth?.geo.dispose(); hose?.g.dispose(); mesh.skeleton.dispose(); }, // sculpted geometry stays cached for the next visit
  };
  api.update(0, { anim: 'idle', t: 0 }); first = true; return api;
}
const L = (a, b, x) => a + (b - a) * x;
/** Pre-sculpt a human during a loading screen. */
export const warmHuman = (id) => { build(CAST[id] ? id : 'doug'); };
