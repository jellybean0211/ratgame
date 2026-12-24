// Prop sheet:  node tools/shot.mjs "tools/sheets/prop.js&house=1&ids=table,sofa&v=0&w=22" out.png [WxH]
//   set=home|store|fun|deco|<ids>, check=1 logs size / tri / draw stats against PROPS for all props
import { PROPS, propBoxes } from '../../src/data/propCatalog.js'; import { HOUSES } from '../../src/data/houses.js'; import * as K from '../../src/world/props.js';
import home from '../../src/world/props_home.js'; import store from '../../src/world/props_store.js'; import fun from '../../src/world/props_fun.js'; import deco from '../../src/world/props_deco.js';
const SETS = { home, store, fun, deco };
export default (THREE, scene, renderer) => {
  const q = new URLSearchParams(location.search), h = +(q.get('house') || 1), H = HOUSES[h - 1], v = q.get('v'), sets = q.get('set'), ids = q.get('ids') ? q.get('ids').split(',') : sets ? Object.keys(SETS[sets]) : Object.keys(PROPS);
  if (q.get('check')) {
    let bad = 0, T = 0, n = 0, ms = 0; for (const id of Object.keys(PROPS)) for (const vv of [0, 1, 2]) { let o; const t0 = performance.now(); try { o = K.createProp(id, { house: h, variant: vv }); } catch (e) { if (!vv) console.log('MISSING', id, e.message); continue; } const dt = performance.now() - t0; ms += dt;
      const b = new THREE.Box3().setFromObject(o, true), [w, hh, d] = PROPS[id].size, s = [w, hh, d], lo = [-w / 2, 0, -d / 2], hi = [w / 2, hh, d / 2], f = []; ['x', 'y', 'z'].forEach((k, i) => { const a = b.min[k] - lo[i], c = b.max[k] - hi[i]; if (Math.abs(a) > 0.16) f.push(`-${k} ${a.toFixed(2)}`); if (Math.abs(c) > 0.16) f.push(`+${k} ${c.toFixed(2)}`); });
      let tr = 0, dc = 0; o.traverse((m) => { if (m.isMesh) { tr += m.geometry.index.count / 3; dc++; } }); T += tr; n++; const nan = [...(o.children[0]?.geometry?.attributes.position.array || [])].some(Number.isNaN); if (f.length || tr > 2600 || dc > 3 || nan) { bad++; console.log(id, 'v' + vv, s.join('x'), 'tris', tr, 'draws', dc, nan ? 'NAN' : '', f.join('  ')); } }
    // surfaces: drop rays onto every collider top and compare with what is actually drawn there
    const rc = new THREE.Raycaster(), dn = new THREE.Vector3(0, -1, 0); for (const id of Object.keys(PROPS)) for (const vv of [0, 1, 2]) { const o = K.createProp(id, { house: h, variant: vv }), bs = propBoxes(id, 0, 0); o.updateMatrixWorld(true); const e = [];
      for (const b of bs) { let lo = 9, hi = -9, m = 0; for (const u of [0.12, 0.37, 0.63, 0.88]) for (const w of [0.12, 0.37, 0.63, 0.88]) { const x = b.min[0] + (b.max[0] - b.min[0]) * u, z = b.min[2] + (b.max[2] - b.min[2]) * w, y = b.max[1]; if (bs.some((c) => c !== b && x > c.min[0] && x < c.max[0] && z > c.min[2] && z < c.max[2] && c.max[1] > y + 0.01 && c.min[1] < y + 1)) continue; rc.set(new THREE.Vector3(x, y + 0.9, z), dn); const t = rc.intersectObject(o, true)[0], dd = t ? t.point.y - y : -9; lo = Math.min(lo, dd); hi = Math.max(hi, dd); m++; } if (m && (lo < -0.14 || hi > 0.14)) e.push(`top ${b.max[1]}: ${lo.toFixed(2)}..${hi.toFixed(2)}`); }
      if (e.length) console.log('SURF', id, 'v' + vv, e.join(' | ')); }
    console.log('checked', n, 'flagged', bad, 'avg tris', Math.round(T / n), 'avg ms', (ms / n).toFixed(1));
  }
  scene.background = new THREE.Color(H.wall); scene.getObjectByName('ground').material.color.set(H.floor.a);
  const W = +(q.get('w') || 22), rows = [[]]; let x = 0; for (const id of ids) { const w = Math.max(1.2, (PROPS[id]?.size[0] || 1.4)) + 0.7; if (x + w > W && x) { rows.push([]); x = 0; } rows[rows.length - 1].push([id, x + w / 2]); rows[rows.length - 1].w = x += w; }
  let z = 0; const hMax = (r) => Math.max(...r.map(([id]) => PROPS[id].size[1])), cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.4, 6, 12), new THREE.MeshStandardMaterial({ color: '#8d8794' })); cap.castShadow = true; const ticks = [];
  rows.forEach((r, i) => { const y0 = 0, dz = i ? Math.max(3.5, hMax(r) * 1.75 + 1.4) : 0; z += dz; for (const [id, px] of r) { const o = K.createProp(id, { house: h, variant: v == null ? undefined : +v, seed: 0 }); o.position.set(px - r.w / 2, PROPS[id].wall ? 0.6 : 0, z); scene.add(o); if (o.userData.tick) ticks.push(o.userData.tick); if (q.get('box')) for (const b of propBoxes(id, px - r.w / 2, z, 0, PROPS[id].wall ? 0.6 : 0)) scene.add(new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)), '#ff00ff')); }
    const c = cap.clone(); c.position.set(-r.w / 2 - 0.3, 0.5, z + 0.8); scene.add(c); });
  if (q.get('flat')) { const w = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), new THREE.MeshStandardMaterial({ color: H.wall, roughness: 0.9 })); w.position.z = -2; w.receiveShadow = true; scene.add(w); }
  const mid = z / 2, top = hMax(rows[0]), D = +(q.get('dist') || 1), el = +(q.get('el') || 30) * Math.PI / 180, asp = innerWidth / innerHeight, dist = Math.max(W / asp * 0.62, (z * Math.sin(el) + top * Math.cos(el) + 2) * 0.72) / Math.tan(20 * Math.PI / 180) * D * 0.86 + 4;
  return { fov: 40, cam: [0, 1.5 + dist * Math.sin(el), mid + dist * Math.cos(el)], look: [0, top * 0.3, mid - 1 - top * 0.3], tick: (t) => ticks.forEach((f) => f(0, t + 1.3)) };
};
