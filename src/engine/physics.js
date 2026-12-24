// Axis-separated AABB character movement. Boxes: {x0,y0,z0,x1,y1,z1, off?}. Bodies: {pos,vel,r,h,grounded,ground}
const hit = (p, r, h, b) => !b.off && p.x + r > b.x0 && p.x - r < b.x1 && p.z + r > b.z0 && p.z - r < b.z1 && p.y + h > b.y0 && p.y < b.y1;
export const overlaps = (b, box) => hit(b.pos, b.r, b.h, box);
export const mkBox = (min, max, extra) => ({ x0: min[0], y0: min[1], z0: min[2], x1: max[0], y1: max[1], z1: max[2], ...extra });
const EPS = 0.001;
export function moveBody(b, dt, boxes, { step = 0.38, mantle = 0, zMin = -7.6, zMax = 7.6 } = {}) {
  const p = b.pos, v = b.vel; b.wall = null; const near = [];
  const R = b.r + Math.abs(v.x) * dt + Math.abs(v.z) * dt + 0.3;
  for (const q of boxes) if (!q.off && p.x + R > q.x0 && p.x - R < q.x1 && p.z + R > q.z0 && p.z - R < q.z1) near.push(q);
  // already inside something (moved into us): shove out along the least axis
  for (const q of near) if (hit(p, b.r - 0.02, b.h, q) && p.y < q.y1 - 0.06) {
    const o = [q.x1 + b.r - p.x, p.x - q.x0 + b.r, q.z1 + b.r - p.z, p.z - q.z0 + b.r, q.y1 - p.y], m = o.indexOf(Math.min(...o));
    if (m === 0) p.x = q.x1 + b.r + EPS; else if (m === 1) p.x = q.x0 - b.r - EPS; else if (m === 2) p.z = q.z1 + b.r + EPS; else if (m === 3) p.z = q.z0 - b.r - EPS; else p.y = q.y1;
  }
  const slide = (ax, lo, hi) => {
    if (!v[ax]) return; p[ax] += v[ax] * dt;
    for (const q of near) if (hit(p, b.r, b.h, q) && p.y < q.y1 - 0.02) {
      const rise = q.y1 - p.y;
      if (b.grounded ? rise <= step : rise <= mantle && v.y < 6) { const y = p.y; p.y = q.y1 + EPS; if (!near.some((n) => n !== q && hit(p, b.r, b.h, n))) { if (!b.grounded) v.y = Math.max(v.y, 0); continue; } p.y = y; }
      p[ax] = v[ax] > 0 ? q[lo] - b.r - EPS : q[hi] + b.r + EPS; b.wall = q; v[ax] = 0;
    }
  };
  slide('x', 'x0', 'x1'); slide('z', 'z0', 'z1');
  if (p.z < zMin) { p.z = zMin; v.z = Math.max(0, v.z); } if (p.z > zMax) { p.z = zMax; v.z = Math.min(0, v.z); }
  const was = b.grounded; b.grounded = false; b.ground = null; const y0 = p.y; p.y += v.y * dt;
  for (const q of near) if (hit(p, b.r - 0.03, b.h, q)) {
    if (v.y <= 0 && y0 >= q.y1 - 0.3) { p.y = q.y1; v.y = 0; b.grounded = true; b.ground = q; } else if (v.y > 0 && y0 + b.h <= q.y0 + 0.2) { const o = [p.x + b.r - q.x0, q.x1 - p.x + b.r, p.z + b.r - q.z0, q.z1 - p.z + b.r], m = Math.min(...o), i = o.indexOf(m); if (mantle && m < 0.42) { if (i === 0) p.x = q.x0 - b.r - EPS; else if (i === 1) p.x = q.x1 + b.r + EPS; else if (i === 2) p.z = q.z0 - b.r - EPS; else p.z = q.z1 + b.r + EPS; } else { p.y = q.y0 - b.h - EPS; v.y = 0; b.bonk = true; } }
  }
  if (p.y <= 0) { p.y = 0; if (v.y < 0) v.y = 0; b.grounded = true; }
  // stay glued when walking off tiny steps
  if (was && !b.grounded && v.y <= 0 && v.y > -2) for (const q of near) if (Math.abs(q.y1 - p.y) < 0.12 && p.x + b.r > q.x0 && p.x - b.r < q.x1 && p.z + b.r > q.z0 && p.z - b.r < q.z1) { p.y = q.y1; b.grounded = true; b.ground = q; v.y = 0; }
}
/** Highest surface below a point (for blob shadows, landing spots). */
export function groundBelow(x, y, z, boxes, r = 0.2) { let g = 0; for (const q of boxes) if (!q.off && x + r > q.x0 && x - r < q.x1 && z + r > q.z0 && z - r < q.z1 && q.y1 <= y + 0.15 && q.y1 > g) g = q.y1; return g; }
/** Is segment a→b free of boxes? */
export function lineClear(a, b, boxes) {
  const d = [b.x - a.x, b.y - a.y, b.z - a.z], o = [a.x, a.y, a.z];
  for (const q of boxes) {
    if (q.off || q.see) continue; let t0 = 0, t1 = 0.985; const lo = [q.x0, q.y0, q.z0], hi = [q.x1, q.y1, q.z1]; let ok = true;
    for (let i = 0; i < 3 && ok; i++) { if (Math.abs(d[i]) < 1e-6) { if (o[i] < lo[i] || o[i] > hi[i]) ok = false; continue; } let u = (lo[i] - o[i]) / d[i], w = (hi[i] - o[i]) / d[i]; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); if (t0 > t1) ok = false; }
    if (ok) return false;
  }
  return true;
}
/** Flow field for big walkers: BFS from a goal over a 0.5 m grid. */
export class WalkField {
  constructor(x0, w, boxes, rad = 0.72) {
    this.x0 = x0; this.nx = Math.ceil(w * 2); this.nz = 32; this.block = new Uint8Array(this.nx * this.nz); this.dist = new Int32Array(this.nx * this.nz); this.q = new Int32Array(this.nx * this.nz);
    for (let i = 0; i < this.nx; i++) for (let k = 0; k < 32; k++) { const x = x0 + (i + 0.5) / 2, z = -8 + (k + 0.5) / 2; if (i < 2 || i > this.nx - 3 || k < 1 || k > 29 || boxes.some((b) => !b.off && !b.door && b.y1 > 0.4 && b.y0 < 5.8 && x > b.x0 - rad && x < b.x1 + rad && z > b.z0 - rad && z < b.z1 + rad)) this.block[i * 32 + k] = 1; }
  }
  cell(x, z) { return [Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.x0) * 2))), Math.max(0, Math.min(31, Math.floor((z + 8) * 2)))]; }
  free(x, z) { const [i, k] = this.cell(x, z); return !this.block[i * 32 + k]; }
  nearest(x, z) { const [i, k] = this.cell(x, z); for (let r = 0; r < 14; r++) { let best = null, bd = 1e9; for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; const I = i + a, K = k + c; if (I < 0 || K < 0 || I >= this.nx || K > 31 || this.block[I * 32 + K]) continue; const d = a * a + c * c; if (d < bd) { bd = d; best = [I, K]; } } if (best) return best; } return [i, k]; }
  aim(x, z) {
    this.dist.fill(-1); const [i, k] = this.nearest(x, z); let h = 0, t = 0; this.q[t++] = i * 32 + k; this.dist[i * 32 + k] = 0; this.goal = [this.x0 + (i + 0.5) / 2, -8 + (k + 0.5) / 2];
    while (h < t) { const c = this.q[h++], a = (c / 32) | 0, b = c % 32; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = a + dx, K = b + dz; if (I < 0 || K < 0 || I >= this.nx || K > 31) continue; const n = I * 32 + K; if (this.block[n] || this.dist[n] >= 0) continue; this.dist[n] = this.dist[c] + 1; this.q[t++] = n; } }
  }
  dir(x, z, out) {
    const [i, k] = this.cell(x, z), d0 = this.dist[i * 32 + k]; out.x = 0; out.z = 0;
    if (d0 < 0) { const [a, b] = this.nearest(x, z); out.x = this.x0 + (a + 0.5) / 2 - x; out.z = -8 + (b + 0.5) / 2 - z; } // pushed into a blocked cell: step out
    else { let best = d0, bx = 0, bz = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const I = i + a, K = k + b; if (I < 0 || K < 0 || I >= this.nx || K > 31) continue; const d = this.dist[I * 32 + K]; if (d >= 0 && d < best && !this.block[(i + Math.sign(a)) * 32 + k] && !this.block[i * 32 + k + Math.sign(b)]) { best = d; bx = a; bz = b; } } out.x = bx; out.z = bz; }
    const m = Math.hypot(out.x, out.z); if (m > 1e-4) { out.x /= m; out.z /= m; } return m > 1e-4;
  }
}
