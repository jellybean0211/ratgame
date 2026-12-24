// Runtime smoke test: act blends, colony growth, update() cost.
import { createStreet } from '../../src/world/street.js';
export default (THREE, scene) => {
  scene.getObjectByName('ground').visible = false; const st = createStreet(); scene.add(st.root); let t = 0; const T0 = performance.now(); let n = 0; for (let a = 0; a < 4; a++) { const L = st.setAct(a, scene); if (!L.sun || !L.amb || !L.fog) console.log('BAD act', a); for (let i = 0; i < 90; i++) { t += 1 / 30; st.update(1 / 30, t); n++; if (i % 18 === 0) st.setInfested(a * 5 + (i / 18 | 0) + 1); } }
  console.log('update ms avg', ((performance.now() - T0) / n).toFixed(3)); st.setInfested(3); st.setInfested(20); const p = st.pathPoint(3.5); let nan = 0; st.root.traverse((o) => { const a = o.geometry?.attributes.position?.array; if (a) for (let i = 0; i < a.length; i++) if (!(Math.abs(a[i]) < 1e4)) nan++; }); console.log('nan', nan, 'pathPoint', p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1), 'yaw', st.pathYaw(3.5).toFixed(2));
  const h = st.housePos(9); return { cam: h.camPos.toArray(), look: h.camLook.toArray(), fov: 40 };
};
