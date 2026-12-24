// Boss sheet. ?ids=duchess.roachking  ?anims=idle:1:0.5,slam:0.2:0.5  ?dx= ?dy= ?zoom= ?el=
import { createBoss, BOSS_KINDS } from '../../src/chars/bosses.js';
export default (THREE, scene) => {
  const q = new URL(import.meta.url).searchParams, kinds = q.get('ids')?.split('.') || BOSS_KINDS, an = (q.get('anims') || 'idle:1:0.5').split(',').map((a) => a.split(':')), dx = +(q.get('dx') || 6.5), dy = +(q.get('dy') || 8), per = +(q.get('per') || 99);
  const items = kinds.flatMap((k) => an.map((a) => [k, ...a])), cols = Math.min(per, items.length), rows = Math.ceil(items.length / cols), live = [], loop = ['idle', 'walk', 'stunned', 'charge'];
  items.forEach(([k, a, t, yaw], i) => {
    const t0 = performance.now(), b = createBoss(k), ms = performance.now() - t0; if (i % an.length === 0) console.log(k, ms.toFixed(0) + 'ms', 'tris', b.mesh.geometry.index.count / 3);
    for (let j = 0; j < 40 + (loop.includes(a) ? t * 60 : 0); j++) b.update(1 / 60, { anim: a, t: loop.includes(a) ? j / 60 : +t, speed: 1 });
    b.root.position.set((i % cols - (cols - 1) / 2) * dx, 0, -Math.floor(i / cols) * dy); b.root.rotation.y = +(yaw || 0.4); scene.add(b.root); live.push(b);
  });
  const D = Math.max(cols * dx * 0.95, rows * dy * 1.1 + 4) / +(q.get('zoom') || 1), cz = -(rows - 1) * dy / 2, el = +(q.get('el') || 0.35);
  const Z = 2.6; // long lens
  return { fov: 14, cam: [0, 2 + Math.sin(el) * D * Z, cz + Math.cos(el) * D * Z], look: [0, 1.9, cz], tick: (t) => t && live.forEach((p) => p.update(1 / 60, { anim: 'walk', t, speed: 1 })) };
};
