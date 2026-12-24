// Human model sheets. node tools/shot.mjs "tools/sheets/human.js?mode=line" out.png 2100x1300
//  mode=line [ids=a,b]          full bodies      mode=faces ids=a,b   head close-ups × mood
//  mode=poses ids=a anims=x:t,y:t,...            one figure per anim:t      mode=turn ids=a,b  front/side/back
//  mode=game ids=a anims=...    same, from the real gameplay camera       (join params with %26)
import { createHuman, HUMAN_IDS } from '../../src/chars/humans.js';
const q = new URLSearchParams(new URL(import.meta.url).search), mode = q.get('mode') || 'line', ids = q.get('ids')?.split(',') || HUMAN_IDS;
const POSES = 'idle:1,walk:.3,walk:.7,run:.3,run:.6,look:1,windup_slam:.12,windup_slam:.8,slam:.2,slam:.36,windup_throw:.8,throw:.3,throw:.45,windup_sweep:.8,sweep:.25,sweep:.5,windup_stomp:.8,stomp:.32,windup_spray:.8,spray:.5,windup_charge:.8,charge:.4,summon:.5,grab:1,stunned:1,hurt:.2,panic:.5,defeat:.25,defeat:1,phone:1';
const LOOP = /^(idle|walk|run|look|spray|charge|grab|stunned|panic|phone)$/, MOOD = { grab: 'angry', stunned: 'dizzy', hurt: 'scared', panic: 'scared', defeat: 'dizzy', idle: 'calm', walk: 'calm', phone: 'calm', look: 'curious' };
const settle = (h, anim, t, mood, extra) => { h.setMood(mood || MOOD[anim] || 'angry'); if (LOOP.test(anim)) for (let k = 0; k <= 60 + t * 60; k++) h.update(1 / 60, { anim, t: k / 60, speed: 1, ...extra }); else { const pre = anim.replace(/^(windup_)?/, 'windup_'); if (!anim.startsWith('windup_') && !/hurt|defeat|summon/.test(anim)) for (let k = 0; k <= 30; k++) h.update(1 / 60, { anim: pre, t: k / 30 }); const n = Math.ceil(t * 40); for (let k = 0; k <= n; k++) h.update(1 / 60, { anim, t: t * k / n }); } };
export default (THREE, scene) => {
  scene.getObjectByName('ground').material.color.set('#a58f78'); const put = (h, x, y, z, r = 0) => { h.root.position.set(x, y, z); h.root.rotation.y = r; scene.add(h.root); return h; };
  if (mode === 'line' || mode === 'turn') {
    const L = mode === 'turn' ? ids.flatMap((i) => [[i, 0.35], [i, 1.57], [i, 3.5]]) : ids.map((i) => [i, 0]), per = +q.get('per') || Math.min(7, L.length), rows = Math.ceil(L.length / per); let sum = 0;
    L.forEach(([id, r], i) => { const t = performance.now(), h = createHuman(id); sum += performance.now() - t; const row = i / per | 0; put(h, ((i % per) - (per - 1) / 2) * 5.2, -row * 9.2, -row * 0.01, r); settle(h, 'idle', 0.4); const f = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 5), new THREE.MeshStandardMaterial({ color: '#a58f78' })); f.position.set(h.root.position.x, -row * 9.2 - 0.1, 0); f.receiveShadow = true; scene.add(f); });
    scene.getObjectByName('ground').visible = false; console.log('avg build ms', (sum / ids.length).toFixed(0)); const H = rows * 9.2; return { cam: [0, 8 - H / 2 + H * 0.12, Math.max(H, per * 5.2 * (+q.get('asp') || 0.62)) * 2.02], look: [0, 8 - H / 2, 0], fov: 25 };
  }
  if (mode === 'faces') {
    const ms = q.get('moods')?.split(',') || ['calm', 'curious', 'angry', 'scared', 'dizzy'], S = 3.5; scene.getObjectByName('ground').visible = false;
    ids.forEach((id, j) => ms.forEach((m, i) => { const h = createHuman(id); put(h, (i - (ms.length - 1) / 2) * S, 0, 0, +q.get('rot') || 0.25); settle(h, 'idle', 0.4, m); h.head.getWorldPosition(h.root.position); const y = h.root.position.y; h.root.position.set((i - (ms.length - 1) / 2) * S, -y - j * 4.4, 0); }));
    const H = Math.max(4.4 * ids.length, ms.length * S * 0.6); return { cam: [0, 0.9 - (ids.length - 1) * 2.2, H * 2.6], look: [0, 0.75 - (ids.length - 1) * 2.2, 0], fov: 24 };
  }
  const list = (q.get('anims') || POSES).split(',').map((a) => a.split(':')), game = mode === 'game', per = +q.get('per') || Math.min(6, list.length), rows = Math.ceil(list.length / per), rot = +(q.get('rot') || 0.9), W = 7.4, H = 9;
  if (!game) scene.getObjectByName('ground').visible = false;
  list.forEach(([a, t], i) => { const h = createHuman(ids[i % ids.length]), row = game ? 0 : i / per | 0, x = ((i % per) - (per - 1) / 2) * W; put(h, x, -row * H, 0, rot); settle(h, a, +t, q.get('mood')); if (game) return; const f = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.2, 7), new THREE.MeshStandardMaterial({ color: '#a58f78' })); f.position.set(x, -row * H - 0.1, 0); f.receiveShadow = true; scene.add(f); });
  if (game) return { cam: [0, 13, 22], look: [0, 3, 0], fov: 40 };
  return { cam: [0, 8 - rows * H / 2 + 8, Math.max(rows * H * 2.55, per * W * 1.95)], look: [0, 7.6 - rows * H / 2, 0], fov: 23 };
};
