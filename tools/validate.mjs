// Level linter: node tools/validate.mjs [houseId ...]
import { PROPS, propBoxes } from '../src/data/propCatalog.js'; import { ENEMIES, HAZARDS, BREAKABLES, OBJECTIVES } from '../src/data/entities.js';
import { HOUSES } from '../src/data/houses.js';
import { reachability } from '../src/game/nav.js';
const only = process.argv.slice(2).map(Number); let errs = 0, warns = 0, n = 0; const seen = new Set();
for (const f of [1, 2, 3, 4]) {
  let list; try { list = (await import(`../src/data/houses${f}.js`)).default; } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND') { console.log(`houses${f}.js missing`); continue; } throw e; }
  for (const h of list) {
    seen.add(h.id); if (only.length && !only.includes(h.id)) continue; const meta = HOUSES[h.id - 1];
    if (h.rooms.length !== 5) { console.log(`H${h.id}: needs 5 rooms`); errs++; }
    h.rooms.forEach((r, ri) => {
      n++; const E = (m) => { errs++; console.log(`ERR  H${h.id} R${ri + 1} "${r.name}": ${m}`); }, W = (m) => { warns++; console.log(`warn H${h.id} R${ri + 1} "${r.name}": ${m}`); };
      if (!(r.w >= 26 && r.w <= 46)) E('w must be 26..46');
      const o = r.objective?.kind; if (!OBJECTIVES[o]) return E('bad objective'); if ((o === 'boss') !== (ri === 4)) E('boss objective belongs to room 5 only');
      if (o === 'boss' && !r.boss?.attacks?.length) E('boss room needs boss{hp,attacks}'); if (o === 'feast' && !(r.food?.length >= 3)) E('feast needs food'); if (o === 'gnaw' && !(r.wires?.length >= 2)) E('gnaw needs wires'); if (o === 'clear' && !(r.waves?.length >= 2)) E('clear needs waves');
      const boxes = [];
      for (const p of r.props || []) {
        const [id, x, z, q = {}] = p, P = PROPS[id]; if (!P) { E('unknown prop ' + id); continue; }
        const zz = P.wall ? -7.9 + P.size[2] / 2 : z, y = q.y ?? P.y ?? 0, bs = propBoxes(id, x, zz, q.rot || 0, y);
        const turned = (q.rot || 0) % 2, hw = P.size[turned ? 2 : 0] / 2, hd = P.size[turned ? 0 : 2] / 2;
        if (x - hw < -0.05 || x + hw > r.w + 0.05 || zz - hd < -8.05 || zz + hd > 8.05) E(`${id}@${x},${z} pokes out of the room`);
        if (bs.length && y < 3 && zz + hd > -2.4 && zz - hd < 2.4 && (x - hw < 2.2 || x + hw > r.w - 1.8)) E(`${id}@${x},${z} blocks a doorway`);
        if (z - hd > 2.5 && !P.wall && P.size[1] + y > 4.6) W(`${id}@${x},${z} is tall and near the camera`);
        for (const b of bs) { b.id = `${id}@${x},${z}`; boxes.push(b); }
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.id === b.id) continue; const ov = [0, 1, 2].map((k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k])); if (Math.min(...ov) > 0.25) W(`${a.id} intersects ${b.id}`); }
      const inside = (x, y, z, m = 0) => boxes.find((b) => x > b.min[0] - m && x < b.max[0] + m && y > b.min[1] - 0.0 && y < b.max[1] - 0.05 && z > b.min[2] - m && z < b.max[2] + m);
      const nav = reachability({ w: r.w, boxes, hazards: r.hazards || [], start: [1.5, 0] });
      const need = (label, x, y, z, hard = true) => { if (![x, y, z].every(Number.isFinite)) return E(`${label} has bad coordinates`); if (x < 0 || x > r.w || Math.abs(z) > 8) return E(`${label} outside room`); const b = inside(x, y + 0.3, z); if (b) return E(`${label} at ${x},${y},${z} is inside ${b.id}`); if (!nav.near(x, y, z)) (hard ? E : W)(`${label} at ${x},${y},${z} not reachable (nearest surface/jump)`); };
      if (o !== 'boss') { if (!r.nest) E('needs nest'); else { need('nest', r.nest[0], 0, r.nest[1]); if (r.nest[0] < r.w * 0.6) W('nest should be on the right side'); } }
      need('exit door', r.w - 0.6, 0, 0);
      if (!r.golden) E('needs golden'); else need('golden', ...r.golden);
      for (const c of r.crumbs || []) need('crumb', ...c, false);
      for (const [a, b, c, d, e, f2, m] of r.lines || []) { if (!(m > 1)) E('line needs n>1'); for (let i = 0; i < m; i++) { const t = i / (m - 1); need('line crumb', +(a + (d - a) * t).toFixed(1), +(b + (e - b) * t).toFixed(1), +(c + (f2 - c) * t).toFixed(1), false); } }
      for (const [k, x, y, z] of r.food || []) need('food ' + k, x, y, z);
      for (const [x, z] of r.wires || []) need('wire', x, 0, z);
      for (const e of [...(r.enemies || []), ...(r.waves || []).flat()]) { if (!ENEMIES[e[0]]) E('unknown enemy ' + e[0]); else { const b = inside(e[1], (e[3]?.y || 0) + 0.4, e[2], 0.3); if (b && e[0] !== 'wasp') E(`${e[0]} at ${e[1]},${e[2]} inside ${b.id}`); if (e[1] < 7 && !(r.waves || []).flat().includes(e)) W(`${e[0]} spawns right at the entrance`); } }
      for (const hz of r.hazards || []) { if (!HAZARDS[hz[0]]) E('unknown hazard ' + hz[0]); if (hz[1] < 3.5 && !['fan', 'cushion', 'mover'].includes(hz[0])) E(`${hz[0]} too close to the entrance`); }
      for (const b of r.breakables || []) { if (!BREAKABLES[b[0]]) E('unknown breakable ' + b[0]); const q = inside(b[1], (b[3]?.y || 0) + 0.4, b[2], 0.2); if (q) E(`${b[0]} inside ${q.id}`); }
      for (const hu of r.humans || []) { if (!(hu.path?.length >= 2)) { E('human needs a path of 2+ points'); continue; } hu.path.forEach((p, i) => { const q = hu.path[(i + 1) % hu.path.length]; for (let t = 0; t <= 1; t += 0.05) { const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; const b = boxes.find((b2) => b2.max[1] > 0.3 && b2.min[1] < 6 && x > b2.min[0] - 0.8 && x < b2.max[0] + 0.8 && z > b2.min[2] - 0.8 && z < b2.max[2] + 0.8); if (b) { E(`human path crosses ${b.id} near ${x.toFixed(1)},${z.toFixed(1)}`); return; } } if (p[0] < 6) W('human path starts very close to the entrance'); }); }
      if (!r.enemies?.length && !r.waves && !r.humans && o !== 'boss') W('room has no enemies or humans'); if ((r.crumbs?.length || 0) + (r.lines || []).reduce((a, l) => a + l[6], 0) < 12) W('few crumbs');
      if (o === 'boss' && (r.breakables || []).filter((b) => b[3]?.hold === 'heart').length < 2) E('boss room needs 2 breakables holding hearts');
      if (ri === 4 && meta.boss && r.boss.hp < 6) W('act boss should have hp >= 6');
    });
  }
}
console.log(`${n} rooms, ${errs} errors, ${warns} warnings`); process.exit(errs ? 1 : 0);
