// Things grumpy homeowners hold (and hurl). Authored with the grip at the origin, business end up +Y,
// "away from the holder" = +Z. `tip` is the point that must reach the floor on a slam. aim: points along the arm.
import * as THREE from 'three';
import { Kit, M, PAT, humanMat } from './humans_kit.js';

const wood = '#b87a45', woodD = '#8a5530', steel = '#c9d0d8', gold = '#e3b23c';
const DEF = {
  pin: { tip: [0, 1.95, 0], build(K) {
    K.cyl([0, 0.32, 0], 0.235, 1.3, { color: '#e0ab6e', bevel: 0.09, m: M.leather }); K.cyl([0, 0.2, 0], 0.08, 0.2, { color: '#a8492f' }); K.cyl([0, 1.6, 0], 0.08, 0.12, { color: '#a8492f' });
    K.tube([[0, -0.3, 0], [0, -0.05, 0], [0, 0.22, 0]], [0.12, 0.09, 0.11], { color: '#c8553a', m: M.leather }); K.tube([[0, 1.7, 0], [0, 1.85, 0], [0, 2.12, 0]], [0.11, 0.09, 0.12], { color: '#c8553a', m: M.leather });
  } },
  slipper: { tip: [0, 1.62, 0], build(K) { // sole faces the victim
    const bean = (g, o) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (y > 0 ? 1.12 : 0.92 - 0.1 * Math.cos(y * 6))); } g.computeVertexNormals(); K.prim(g, o); };
    bean(new THREE.CapsuleGeometry(0.35, 1.05, 6, 18).scale(1, 1, 0.22), { p: [0, 0.72, 0.06], color: '#f3dba4', m: M.rubber }); bean(new THREE.CapsuleGeometry(0.27, 1.0, 5, 18).scale(1, 1, 0.12), { p: [0, 0.72, 0.115], color: '#d9a55c', c2: '#a8743a', pat: PAT.rib, m: M.rubber });
    K.sculpt([{ p: [0, 1.1, -0.04], r: [0.42, 0.6, 0.4] }, { s: 'box', op: 'cut', p: [0, 1, 0.5], size: [3, 3, 1], k: 0.03 }, { s: 'box', op: 'cut', p: [0, 0.25, -0.3], size: [3, 0.9, 3], rot: [0.35, 0, 0], k: 0.05 }], { color: '#d2432b', cell: 0.07 });
    K.tube([[-0.4, 0.7, -0.02], [-0.32, 0.74, -0.26], [0, 0.82, -0.38], [0.32, 0.74, -0.26], [0.4, 0.7, -0.02]], 0.1, { color: '#fff6e2', sides: 6, n: 10 });
  } },
  baguette: { tip: [0, 2.2, 0], build(K) {
    K.tube([[0, -0.5, 0.02], [0, 0.4, 0], [0.02, 1.4, 0], [0, 2.3, 0.05]], [0.14, 0.23, 0.25, 0.13], { color: '#d58f3f', m: M.leather, sides: 12, n: 14 });
    for (let i = 0; i < 5; i++) for (const s of [1, -1]) K.tube([[-0.13, 0.05 + i * 0.44, 0.185 * s], [0, 0.18 + i * 0.44, 0.245 * s], [0.13, 0.31 + i * 0.44, 0.185 * s]], [0.03, 0.07, 0.03], { color: '#f6d9a0', flat: 0.6, sides: 6, n: 6, out: [0, 0, 1] });
    K.cyl([0, -0.18, 0], 0.235, 0.36, { color: '#f7f1e4', c2: '#d9534f', pat: PAT.stripe, r2: 0.25 });
  } },
  mallet: { tip: [0, 1.75, 0.35], build(K) {
    K.cyl([0, -0.35, 0], 0.09, 1.7, { color: '#ffd23f', m: M.rubber }); K.cyl([0, -0.42, 0], 0.13, 0.16, { color: '#ef476f', m: M.rubber });
    for (const z of [0.27, -0.27]) { K.cyl([0, 1.5, z], 0.42, 0.34, { color: '#ef476f', rot: [Math.sign(z) * 1.5708, 0, 0], m: M.rubber, bevel: 0.09, r2: 0.45 }); K.torus([0, 1.5, z * 2.1], 0.27, 0.05, { color: '#ffffff', m: M.rubber }); }
    for (let i = -2; i <= 2; i++) K.torus([0, 1.5, i * 0.12], 0.31, 0.055, { color: '#ffd23f', m: M.rubber });
  } },
  teaser: { tip: [0, 2.0, 0], build(K) {
    K.cyl([0, -0.35, 0], 0.07, 2.0, { color: '#6c3483', m: M.gloss, r2: 0.045 }); K.ball([0, -0.38, 0], 0.11, { color: gold, m: M.metal });
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; K.tube([[0, 1.55, 0], [Math.sin(a) * 0.26, 1.95, Math.cos(a) * 0.26], [Math.sin(a) * 0.5, 2.15 + (i % 2) * 0.15, Math.cos(a) * 0.5], [Math.sin(a) * 0.66, 2.0, Math.cos(a) * 0.66]], [0.03, 0.13, 0.13, 0.03], { color: ['#ff5d8f', '#ffd166', '#3ddbd9'][i % 3], flat: 0.35, sides: 6, n: 7 }); }
    K.ball([0, 1.62, 0], 0.13, { color: gold, m: M.metal });
  } },
  trowel: { tip: [0, 1.75, 0], build(K) {
    K.tube([[0, -0.4, 0], [0, 0, 0], [0, 0.42, 0]], [0.13, 0.11, 0.12], { color: '#d1612f', m: M.leather }); K.tube([[0, 0.4, 0], [0, 0.6, -0.1], [0, 0.85, -0.02]], 0.06, { color: steel, m: M.metal });
    K.sculpt([{ p: [0, 1.25, 0], r: [0.36, 0.62, 0.17] }, { p: [0, 1.3, 0.2], r: [0.3, 0.62, 0.2], op: 'cut', k: 0.03 }], { color: '#aab6bf', cell: 0.06, m: [0.35, 0.7, 0] }); K.ball([0.04, 1.35, 0.05], [0.24, 0.32, 0.1], { color: '#5a3d28' });
  } },
  mop: { tip: [0, 2.15, 0], build(K) {
    K.cyl([0, -1.5, 0], 0.075, 3.1, { color: '#f4a259', m: M.leather }); K.ball([0, -1.5, 0], 0.1, { color: '#2f7fb5' }); K.cyl([0, 1.5, 0], 0.2, 0.28, { color: '#2f7fb5', m: M.rubber, r2: 0.3 });
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.16 + 0.2 * Math.sqrt(i / 15), l = 0.55 + (i * 37 % 10) * 0.03; K.tube([[Math.sin(a) * 0.14, 1.72, Math.cos(a) * 0.14], [Math.sin(a) * (r + 0.12), 1.95, Math.cos(a) * (r + 0.12)], [Math.sin(a) * (r + 0.28), 1.75 + (i % 3) * 0.12, Math.cos(a) * (r + 0.28)], [Math.sin(a) * (r + 0.3), 1.95 - l, Math.cos(a) * (r + 0.3)]], [0.1, 0.12, 0.11, 0.07], { color: i % 3 ? '#e9e4d6' : '#cfd9dd', sides: 6, n: 6 }); }
    K.ball([0, 1.86, 0], [0.3, 0.2, 0.3], { color: '#dfe3dd' });
  } },
  guitar: { tip: [0, 2.6, 0], build(K) {
    K.box([0, 0.55, 0], [0.17, 1.9, 0.1], { color: '#3b2418', round: 0.04, m: M.leather }); K.box([0, -0.55, -0.02], [0.27, 0.42, 0.09], { color: '#17131c', round: 0.04, m: M.gloss });
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) K.ball([s * 0.17, -0.68 + i * 0.13, 0], 0.045, { color: steel, m: M.metal, seg: 6 });
    K.sculpt([{ s: 'box', p: [0, 1.85, 0], size: [0.62, 0.8, 0.16], round: 0.08 }, { s: 'limb', a: [0.2, 1.75, 0], b: [0.48, 1.2, 0], r: 0.15, r2: 0.04 }, { s: 'limb', a: [-0.2, 1.75, 0], b: [-0.4, 1.38, 0], r: 0.15, r2: 0.04 }, { s: 'limb', a: [0.22, 1.95, 0], b: [0.62, 2.5, 0], r: 0.17, r2: 0.04 }, { s: 'limb', a: [-0.22, 1.95, 0], b: [-0.52, 2.62, 0], r: 0.17, r2: 0.04 }, { s: 'box', op: 'cut', p: [0, 1.8, 0.35], size: [3, 3, 0.5], k: 0.03 }, { s: 'box', op: 'cut', p: [0, 1.8, -0.35], size: [3, 3, 0.5], k: 0.03 }], { color: '#ff3f6c', cell: 0.055, k: 0.1, m: M.gloss });
    K.box([0, 1.85, 0.105], [0.3, 0.62, 0.03], { color: '#17131c', round: 0.012, m: M.gloss }); K.box([0, 1.72, 0.13], [0.24, 0.09, 0.04], { color: steel, round: 0.015, m: M.metal }); K.box([0, 1.98, 0.13], [0.24, 0.09, 0.04], { color: steel, round: 0.015, m: M.metal });
    for (let i = 0; i < 4; i++) K.cyl([-0.06 + i * 0.04, -0.4, 0.075 + 0.0], 0.007, 2.5, { color: '#f0f0f0', m: M.metal, seg: 5, bevel: 0.001, rot: [0.022, 0, 0] });
  } },
  book: { tip: [0, 1.45, 0.1], build(K) {
    K.box([0, 0.72, 0.03], [0.4, 1.4, 1.02], { color: '#f3e6c6', c2: '#d8c49a', pat: PAT.pin, round: 0.03 });
    for (const s of [1, -1]) { K.box([s * 0.23, 0.72, 0], [0.08, 1.56, 1.16], { color: '#7a1f2b', round: 0.035, m: M.leather }); K.box([s * 0.275, 0.72, 0.02], [0.02, 1.1, 0.74], { color: gold, round: 0.01, m: M.metal }); K.box([s * 0.285, 0.72, 0.02], [0.02, 1.0, 0.64], { color: '#7a1f2b', round: 0.01, m: M.leather }); K.ball([s * 0.29, 0.75, 0.02], [0.03, 0.2, 0.2], { color: gold, m: M.metal }); }
    K.box([0, 0.72, -0.56], [0.5, 1.56, 0.12], { color: '#7a1f2b', round: 0.05, m: M.leather }); for (const y of [0.25, 0.55, 0.9, 1.2]) K.box([0, y, -0.6], [0.54, 0.07, 0.12], { color: gold, round: 0.03, m: M.metal });
  } },
  plunger: { tip: [0, 1.95, 0], build(K) {
    K.cyl([0, -0.45, 0], 0.09, 1.9, { color: wood, m: M.leather }); K.ball([0, -0.45, 0], 0.13, { color: woodD });
    K.lathe([[0, 1.3], [0.16, 1.32], [0.2, 1.42], [0.42, 1.55], [0.5, 1.78], [0.47, 1.98], [0.4, 1.99], [0.38, 1.8], [0, 1.66]], { color: '#a83226', m: M.rubber });
  } },
  ladle: { tip: [0, 1.95, 0.1], build(K) {
    K.tube([[0, -0.65, 0.02], [0, 0, 0], [0, 1.0, -0.04], [0, 1.45, -0.12]], [0.07, 0.08, 0.06, 0.07], { color: steel, m: M.metal }); K.tube([[0, -0.4, 0], [0, 0.32, 0]], [0.11, 0.1], { color: '#2b2b2b', m: M.rubber });
    K.lathe([[0, -0.42], [0.26, -0.36], [0.42, -0.16], [0.47, 0.06], [0.44, 0.07], [0.38, -0.12], [0.22, -0.28], [0, -0.32]], { color: steel, m: M.metal, p: [0, 1.65, 0.27], rot: [0.25, 0, 0], seg: 20 }); K.cyl([0, 1.52, 0.29], 0.38, 0.08, { color: '#c8463c', m: M.gloss, rot: [0.25, 0, 0] });
  } },
  dumbbell: { tip: [0, 0.85, 0], build(K) {
    K.cyl([0, -0.62, 0], 0.085, 1.24, { color: steel, m: M.metal, bevel: 0.01 });
    for (const s of [1, -1]) { K.cyl([0, s > 0 ? 0.34 : -0.6, 0], 0.5, 0.26, { color: '#1f242b', m: M.rubber, bevel: 0.07, seg: 20 }); K.cyl([0, s > 0 ? 0.56 : -0.78, 0], 0.38, 0.22, { color: '#2c333d', m: M.rubber, bevel: 0.06, seg: 20 }); K.cyl([0, s > 0 ? 0.5 : -0.52, 0], 0.45, 0.02, { color: '#ff9f1c', bevel: 0.005 }); K.cyl([0, s > 0 ? 0.74 : -0.86, 0], 0.12, 0.12, { color: steel, m: M.metal }); }
  } },
  wrench: { tip: [0, 1.95, 0], build(K) {
    K.box([0, 0.5, 0], [0.24, 1.9, 0.13], { color: '#b8c2cb', round: 0.05, m: M.metal }); K.box([0, -0.05, 0], [0.29, 0.75, 0.18], { color: '#3ddbd9', round: 0.07, m: M.rubber });
    K.sculpt([{ p: [0, 1.62, 0], r: [0.44, 0.44, 0.3] }, { s: 'box', op: 'cut', p: [0.08, 1.95, 0], size: [0.32, 0.72, 1], rot: [0, 0, -0.35], round: 0.02, k: 0.03 }, { s: 'box', op: 'cut', p: [0, 1.6, 0.35], size: [3, 3, 0.5], k: 0.03 }, { s: 'box', op: 'cut', p: [0, 1.6, -0.35], size: [3, 3, 0.5], k: 0.03 }], { color: '#b8c2cb', cell: 0.06, m: M.metal });
    K.torus([0, -0.6, 0], 0.16, 0.06, { color: '#b8c2cb', m: M.metal });
  } },
  candelabra: { tip: [0, 1.7, 0], build(K) {
    K.lathe([[0, -0.5], [0.3, -0.48], [0.3, -0.4], [0.1, -0.32], [0.07, 0], [0.09, 0.3], [0.14, 0.4], [0.07, 0.5], [0.06, 1.0], [0.2, 1.08], [0.2, 1.13], [0, 1.13]], { color: '#c9a24b', m: M.metal });
    for (const s of [1, -1]) { K.tube([[0, 0.45, 0], [s * 0.3, 0.42, 0], [s * 0.5, 0.62, 0], [s * 0.48, 0.92, 0]], 0.05, { color: '#c9a24b', m: M.metal }); K.cyl([s * 0.48, 0.9, 0], 0.17, 0.06, { color: '#c9a24b', m: M.metal }); }
    for (const [x, y] of [[0, 1.12], [0.48, 0.95], [-0.48, 0.95]]) { K.cyl([x, y, 0], 0.095, 0.38, { color: '#f7efdc', m: M.leather }); K.tube([[x, y + 0.4, 0], [x, y + 0.52, 0], [x + 0.02, y + 0.76, 0]], [0.05, 0.1, 0.015], { color: '#ffb43a', m: [0.5, 0, 3] }); }
  } },
  hook: { tip: [0, 2.2, 0], build(K) {
    K.cyl([0, -0.7, 0], 0.055, 2.4, { color: '#2d3338', m: M.metal }); K.cyl([0, -0.75, 0], 0.1, 0.95, { color: '#c98a3a', m: M.leather, pat: PAT.stripe, c2: '#8f5a22' });
    K.tube([[0, 1.65, 0], [0, 1.95, 0], [0, 2.25, 0.12], [0, 2.3, 0.4], [0, 2.05, 0.52], [0, 1.88, 0.45]], [0.055, 0.055, 0.055, 0.05, 0.05, 0.06], { color: '#2d3338', m: M.metal });
  } },
  selfie: { tip: [0, 1.95, 0], build(K) {
    K.cyl([0, -0.4, 0], 0.095, 0.75, { color: '#ff5d8f', m: M.rubber }); K.cyl([0, 0.3, 0], 0.045, 1.05, { color: steel, m: M.metal }); K.cyl([0, 1.3, 0], 0.11, 0.14, { color: '#2b2b33', m: M.rubber });
    K.box([0, 1.72, 0], [0.5, 0.86, 0.09], { color: '#ffffff', round: 0.04, m: M.gloss }); K.box([0, 1.72, -0.045], [0.43, 0.76, 0.02], { color: '#8fe3ff', round: 0.008, m: [0.2, 0, 0.8] }); K.ball([0.13, 1.99, 0.05], [0.07, 0.07, 0.03], { color: '#22222a', m: M.gloss, seg: 10 }); K.ball([-0.02, 1.99, 0.05], [0.05, 0.05, 0.02], { color: '#fff3b0', m: M.glow, seg: 8 });
    K.ball([0, 1.55, 0.06], [0.1, 0.09, 0.02], { color: '#ff5d8f', seg: 8 });
  } },
  net: { tip: [0, 2.3, 0.1], build(K, c = '#d9c9a0', hc = '#8a5c38') {
    K.cyl([0, -0.75, 0], 0.075, 2.2, { color: hc, m: M.leather }); K.torus([0, 1.98, 0], 0.55, 0.06, { color: steel, m: M.metal, seg: 26 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, x = Math.sin(a), y = Math.cos(a); K.tube([[x * 0.54, 1.98 + y * 0.54, 0], [x * 0.5, 1.96 + y * 0.46, -0.35], [x * 0.3, 1.85 + y * 0.26, -0.75], [0, 1.72, -0.95]], 0.022, { color: c, sides: 4, n: 7 }); }
    for (const [z, r, y] of [[-0.3, 0.49, 1.96], [-0.58, 0.38, 1.9], [-0.8, 0.22, 1.8]]) K.torus([0, y, z], r, 0.02, { color: c, sides: 4, seg: 18 });
  } },
  bottle: { tip: [0, 0.45, 0.45], aim: 1, build(K) {
    K.sculpt([{ s: 'box', p: [0, -0.62, 0.0], size: [0.46, 0.72, 0.36], round: 0.13 }, { s: 'limb', a: [0, -0.3, 0], b: [0, 0.08, 0], r: 0.17, r2: 0.1 }], { color: '#5fd6d3', cell: 0.06, m: M.gloss }); K.box([0, -0.66, 0.185], [0.34, 0.4, 0.03], { color: '#ffffff', round: 0.012 }); K.ball([0, -0.66, 0.2], [0.1, 0.1, 0.03], { color: '#20a4a8', seg: 10 });
    K.box([0, 0.24, 0.08], [0.2, 0.2, 0.5], { color: '#ffffff', round: 0.06, m: M.rubber }); K.cyl([0, 0.24, 0.32], 0.07, 0.16, { color: '#ff7a59', rot: [1.5708, 0, 0], m: M.rubber }); K.tube([[0, 0.14, 0.2], [0, -0.02, 0.24], [0, -0.14, 0.18]], [0.05, 0.05, 0.03], { color: '#ff7a59', m: M.rubber });
  } },
  cane: { tip: [0, 1.7, 0], build(K) {
    K.cyl([0, -1.35, 0], 0.07, 2.9, { color: '#2a1712', m: M.gloss, r2: 0.085 }); K.cyl([0, -1.42, 0], 0.09, 0.2, { color: gold, m: M.metal }); K.cyl([0, 1.36, 0], 0.13, 0.16, { color: gold, m: M.metal }); K.ball([0, 1.68, 0], 0.22, { color: gold, m: M.metal }); K.ball([0, 1.9, 0], [0.09, 0.05, 0.09], { color: '#c8102e', m: M.gloss });
  } },
  lance: { tip: [0, 0, 2.0], aim: 1, build(K) {
    K.box([0, -0.05, 0.1], [0.2, 0.42, 0.95], { color: '#2b3036', round: 0.07, m: M.rubber }); K.cyl([0, 0.05, 0.5], 0.085, 1.25, { color: steel, m: M.metal, rot: [1.5708, 0, 0] }); K.cyl([0, 0.05, 0.62], 0.16, 0.34, { color: '#f2c500', rot: [1.5708, 0, 0], m: M.rubber, pat: PAT.hazard, c2: '#1d2024' });
    K.cyl([0, 0.05, 1.7], 0.11, 0.42, { color: '#2b3036', rot: [1.5708, 0, 0], r2: 0.24, m: M.rubber }); K.ball([0, 0.05, 2.1], [0.17, 0.17, 0.05], { color: '#9dff3c', m: [0.4, 0, 2.2] }); K.ball([0, 0.27, 0.2], [0.13, 0.17, 0.2], { color: '#9dff3c', m: [0.15, 0, 1.0] }); K.torus([0, 0.27, 0.2], 0.17, 0.035, { color: '#2b3036', m: M.metal });
    K.tube([[0, -0.2, 0.32], [0, -0.42, 0.3], [0, -0.46, 0.12], [0, -0.3, -0.02]], 0.04, { color: steel, m: M.metal });
  } },
  // left-hand / extra bits
  torch: { tip: [0, 0, 1], aim: 1, build(K) { K.cyl([0, 0, -0.35], 0.11, 0.95, { color: '#1d2024', m: M.rubber, rot: [1.5708, 0, 0] }); K.cyl([0, 0, 0.55], 0.12, 0.26, { color: '#f2c500', m: M.rubber, r2: 0.22, rot: [1.5708, 0, 0] }); K.ball([0, 0, 0.8], [0.19, 0.19, 0.05], { color: '#fff3c0', m: [0.4, 0, 2.6] }); } },
  phone: { tip: [0, 0, 0], build(K) { K.box([0, 0.1, 0], [0.12, 0.8, 0.34], { color: '#2b2f38', round: 0.05, m: M.gloss }); K.box([0.06, 0.14, 0], [0.02, 0.62, 0.27], { color: '#8fe3ff', round: 0.008, m: [0.2, 0, 0.7] }); } },
};
const geos = new Map(); let shared = null;
export function itemGeo(id) { if (!geos.has(id)) { const K = new Kit({ root: { p: [0, 0, 0] } }, { hs: 1, headY: 0 }); DEF[id].build(K); geos.set(id, K.finish(false)); } return geos.get(id); }
/** A held item as a plain mesh (grip at origin, +Y up). Pass a material to share the holder's hit flash. */
export function createItem(id, mat) {
  const m = new THREE.Mesh(itemGeo(id), mat || (shared ||= humanMat())); m.castShadow = true; m.userData.tip = new THREE.Vector3(...DEF[id].tip); m.userData.aim = !!DEF[id].aim; m.name = 'item_' + id; return m;
}
