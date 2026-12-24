// ?sheet=/tools/sheets/room.js — ids via the shot arg hack: tools/sheets/room.js?h=1,2&dark=1
import { HOUSES } from '../../src/data/houses.js'; import { buildRoomShell } from '../../src/world/room.js';
import * as THREE_ from 'three';
const q = new URL(import.meta.url).searchParams;
export default (THREE, scene, r) => {
  scene.getObjectByName('ground').visible = false; scene.background = new THREE.Color('#15121c');
  const ids = (q.get('h') || '1').split(',').map(Number), w = +q.get('w') || 34, dark = !!q.get('dark'), cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200), n = ids.length, cols = n > 1 ? 2 : 1, rows = Math.ceil(n / cols);
  const px = q.has('px') ? +q.get('px') : w / 2, cz = +q.get('cz') || 17;
  const t0 = performance.now(), rooms = ids.map((id, i) => { const g = new THREE.Group(), idx = +(q.get('i') || 1); g.add(buildRoomShell(HOUSES[id - 1], { w, dark, props: (q.get('win') || '').split(',').filter(Boolean).map((x) => ['window', +x, 0]) }, { w, index: idx }).root); const nx = buildRoomShell(HOUSES[id - 1], { w, dark }, { w, index: Math.min(4, idx + 1) }).root; nx.position.x = w; g.add(nx); if (q.get('pip') !== '0') { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.3, 6, 16), new THREE.MeshStandardMaterial({ color: '#8d8794' })); m.position.set(px, 0.57, 0); m.castShadow = true; g.add(m); } g.visible = false; scene.add(g); return g; });
  console.log('build ms', Math.round(performance.now() - t0));
  const sun = scene.children.find((o) => o.isDirectionalLight), hemi = scene.children.find((o) => o.isHemisphereLight); sun.target.position.set(px, 0, 0); sun.position.set(px + 6, 14, 10); scene.add(sun.target); if (dark) { sun.intensity = 0.9; hemi.intensity = 0.4; scene.environmentIntensity = 0.2; }
  cam.position.set(px, 9.5, cz); cam.lookAt(px, 2, -1);
  const render = r.render.bind(r); r.render = () => { const W = innerWidth / cols, Hh = innerHeight / rows; cam.aspect = W / Hh; cam.updateProjectionMatrix(); r.setScissorTest(true); rooms.forEach((g, i) => { rooms.forEach((o) => { o.visible = o === g; }); const x = (i % cols) * W, y = innerHeight - (1 + (i / cols | 0)) * Hh; r.setViewport(x, y, W, Hh); r.setScissor(x, y, W, Hh); render(scene, cam); }); };
  return { cam: [0, 0, 10], look: [0, 0, 0] };
};
