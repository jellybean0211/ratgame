// Grid navigation shared by the level linter and the auto-player.
// Each cell stores the standable surface heights; edges model Pip's jump and float.
const C = 0.5, R = 0.34, H = 0.95;
export function buildGrid({ w, boxes }) {
  const nx = Math.ceil(w / C), nz = Math.ceil(16 / C), cells = [];
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = (i + 0.5) * C, z = -8 + (k + 0.5) * C, over = boxes.filter((b) => x > b.min[0] - R && x < b.max[0] + R && z > b.min[2] - R && z < b.max[2] + R);
    const tops = [0, ...over.filter((b) => x > b.min[0] - 0.2 && x < b.max[0] + 0.2 && z > b.min[2] - 0.2 && z < b.max[2] + 0.2).map((b) => b.max[1])];
    const s = []; for (const t of new Set(tops)) if (t < 10 && !over.some((b) => b.min[1] < t + H && b.max[1] > t + 0.05)) s.push(t);
    cells.push(s.sort((a, b) => a - b).map((y) => ({ i, k, x, z, y })));
  }
  const at = (i, k) => (i < 0 || k < 0 || i >= nx || k >= nz ? [] : cells[i * nz + k]);
  const clear = (x, z, y0, y1) => !boxes.some((b) => x > b.min[0] - R && x < b.max[0] + R && z > b.min[2] - R && z < b.max[2] + R && b.min[1] < y1 && b.max[1] > y0 + 0.05);
  return { nx, nz, at, clear, C };
}
/** Dijkstra-lite from a start node. maxUp/maxGap describe jump + float. Returns {near(x,y,z), pathTo(x,y,z)} */
export function reachability({ w, boxes, hazards = [], start, up = 4.6, startY = 0 }) {
  const all = [...boxes];
  for (const h of hazards) if (h[0] === 'mover') { const [, x, z, o = {}] = h, a = [x, o.y ?? 0, z], b = o.to || a; for (let t = 0; t <= 1.001; t += 0.125) { const p = a.map((v, i) => v + (b[i] - v) * t); all.push({ min: [p[0] - 1.3, p[1] - 0.2, p[2] - 0.9], max: [p[0] + 1.3, p[1], p[2] + 0.9], ghost: true }); } }
  const solid = all.filter((b) => !b.ghost), g = buildGrid({ w, boxes: solid }), gg = all.length > solid.length ? buildGrid({ w, boxes: all }) : g;
  const node = (i, k) => { const s = [...g.at(i, k)]; if (gg !== g) for (const n of gg.at(i, k)) if (!s.some((m) => Math.abs(m.y - n.y) < 0.1)) s.push(n); return s; };
  const nodes = new Map(), key = (n) => `${n.i},${n.k},${n.y.toFixed(2)}`;
  const boost = (n) => { let u = up; for (const h of hazards) { if (h[0] === 'cushion' && Math.abs(n.x - h[1]) < 1.2 && Math.abs(n.z - h[2]) < 1.2) u = Math.max(u, 7.5); if (h[0] === 'fan' && Math.abs(n.x - h[1]) < 1.2 && Math.abs(n.z - h[2]) < 1.2) u = Math.max(u, (h[3]?.h ?? 7) - n.y); } return u; };
  const si = Math.floor(start[0] / C), sk = Math.floor((start[1] + 8) / C), s0 = node(si, sk).sort((a, b) => Math.abs(a.y - startY) - Math.abs(b.y - startY))[0];
  const buckets = [[]]; if (s0) { nodes.set(key(s0), { n: s0, d: 0, prev: null }); buckets[0].push(s0); }
  for (let d = 0; d < buckets.length; d++) for (const n of buckets[d] || []) {
    const rec = nodes.get(key(n)); if (rec.d !== d) continue; const u = boost(n);
    for (let r = 1; r <= 6; r++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      for (const m of node(n.i + dx * r, n.k + dz * r)) {
        const dy = m.y - n.y; if (dy > u) continue; if (r > 1 && dy < 0.15 && Math.abs(dy) < 0.15 && r > 4) continue;
        const peak = Math.max(n.y, m.y) + (dy > 0.1 || r > 1 ? 0.3 : 0); let ok = g.clear(n.x, n.z, n.y, peak + H);
        for (let q = 1; ok && q <= r; q++) ok = g.clear(n.x + dx * q * C, n.z + dz * q * C, q === r ? m.y : peak, peak + H);
        if (!ok) continue;
        const cost = Math.round(r * (dx && dz ? 1.4 : 1) * 2 + (r > 1 ? 6 : 0) + Math.max(0, dy) * 6 + Math.max(0, -dy) * 1), nd = d + Math.max(1, cost), k = key(m), old = nodes.get(k);
        if (!old || nd < old.d) { nodes.set(k, { n: m, d: nd, prev: rec }); (buckets[nd] ||= []).push(m); }
      }
    }
  }
  const find = (x, y, z, rad = 1.0, above = 2.4) => { let best = null, bs = 1e9; for (const r of nodes.values()) { const dx = r.n.x - x, dz = r.n.z - z, h = Math.hypot(dx, dz), dy = y - r.n.y; if (h > rad || dy < -0.6 || dy > above) continue; const s = h + Math.abs(dy) * 1.5 + r.d * 0.0005; if (s < bs) { bs = s; best = r; } } return best; };
  return { near: (x, y, z) => !!find(x, y, z), pathTo: (x, y, z, rad, above) => { let r = find(x, y, z, rad, above); if (!r) return null; const p = []; while (r) { p.push(r.n); r = r.prev; } return p.reverse(); }, size: nodes.size };
}
