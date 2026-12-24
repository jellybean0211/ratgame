// Pest model sheet. ?kinds=a,b  ?anims=idle:0.5:yaw,...  (time or progress)  ?zoom=1
import { createPest, PEST_KINDS } from '../../src/chars/pests.js';
export default (THREE, scene) => {
  const q = new URL(import.meta.url).searchParams, kinds = q.get('kinds')?.split('.') || PEST_KINDS, an = (q.get('anims') || 'idle:1:0.4').split(',').map((a) => a.split(':')), dx = +(q.get('dx') || 1.55), dy = +(q.get('dy') || 1.9);
  const byKind = kinds.length > 1 || an.length < 2, live = [];
  kinds.forEach((k, r) => an.forEach(([a, t, yaw], c) => {
    const t0 = performance.now(), p = createPest(k), ms = performance.now() - t0; if (c === 0) console.log(k, ms.toFixed(0) + 'ms', 'tris', p.mesh.geometry.index.count / 3);
    for (let i = 0; i < 40; i++) p.update(1 / 60, { anim: a, t: ['idle', 'walk', 'stunned', 'inhaled'].includes(a) ? i / 60 : +t, speed: 1 }); if (['idle', 'walk', 'stunned', 'inhaled'].includes(a)) for (let i = 0; i < t * 60; i++) p.update(1 / 60, { anim: a, t: i / 60, speed: 1 });
    const cols = an.length > 1 ? an.length : kinds.length, x = an.length > 1 ? c : r, z = an.length > 1 ? r : 0; p.root.position.set((x - (cols - 1) / 2) * dx, 0, z * -dy); p.root.rotation.y = +(yaw || 0.4); scene.add(p.root); live.push(p);
  }));
  const cols = an.length > 1 ? an.length : kinds.length, rows = an.length > 1 ? kinds.length : 1, w = cols * dx, D = Math.max(w * 0.93, rows * dy * 1.3 + 2) / +(q.get('zoom') || 1), cz = -(rows - 1) * dy / 2, el = +(q.get('el') || (rows > 1 ? 0.6 : 0.25));
  const Z = 2.6; // long lens
  return { fov: 14, cam: [0, 0.45 + Math.sin(el) * D * Z, cz + Math.cos(el) * D * Z], look: [0, 0.45, cz], tick: (t) => t && live.forEach((p) => p.update(1 / 60, { anim: 'walk', t, speed: 1 })) };
};
