import { sculptSkinned } from '../../src/gfx/sdf.js'; import { charMat } from '../../src/gfx/materials.js';
export default (THREE, scene) => {
  const rig = { root: { p: [0, 0, 0] }, body: { parent: 'root', p: [0, .4, 0] }, head: { parent: 'body', p: [0, .7, .1] }, armL: { parent: 'body', p: [.25, .5, .1] }, armR: { parent: 'body', p: [-.25, .5, .1] } };
  const blobs = [{ p: [0, .4, 0], r: [.34, .38, .32], color: '#8d8794', bone: 'body', k: .1 }, { p: [0, .82, .1], r: [.3, .27, .3], color: '#8d8794', bone: 'head', k: .1 },
    { p: [0, .74, .38], r: [.13, .1, .16], color: '#f0c9b8', bone: 'head' }, { p: [.26, 1.05, .02], r: [.18, .2, .06], color: '#8d8794', bone: 'head', mirror: true, k: .05 }, { op: 'paint', p: [.26, 1.05, .08], r: [.12, .14, .06], color: '#f2a7ae', mirror: true },
    { s: 'limb', a: [.25, .5, .1], b: [.4, .32, .25], r: .08, r2: .07, color: '#8d8794', bone: 'armL', mirror: true }, { op: 'paint', p: [0, .36, .25], r: [.2, .26, .2], color: '#efe4d6' }];
  const t = performance.now(); for (let i = 0; i < 3; i++) { const { mesh, bones } = sculptSkinned('t', blobs, rig, charMat(), { cell: .03 }); mesh.position.x = (i - 1) * 1.4; bones.armL.rotation.z = i; bones.head.rotation.y = (i - 1) * .7; scene.add(mesh); }
  console.log('ms', performance.now() - t); return { cam: [0, 1.6, 5], look: [0, .6, 0] };
};
