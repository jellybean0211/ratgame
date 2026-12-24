// The soup can: Pip's disguise. Humans never suspect a can that stands still.
import * as THREE from 'three'; import { matte } from '../gfx/materials.js';
let parts = null;
function label() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#d8402f'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#fff1d2'; x.fillRect(0, 112, 1024, 144); x.fillStyle = '#ffc52e'; x.fillRect(0, 104, 1024, 12); x.fillRect(0, 236, 1024, 10);
  x.textAlign = 'center'; x.textBaseline = 'middle'; for (const o of [256, 768]) { x.fillStyle = '#fff1d2'; x.font = '900 74px "Trebuchet MS", system-ui, sans-serif'; x.fillText('CHEESE', o, 56); x.fillStyle = '#2a1633'; x.font = '900 70px "Trebuchet MS", system-ui, sans-serif'; x.fillText('SOUP', o, 172); x.font = '700 22px "Trebuchet MS", system-ui, sans-serif'; x.fillText('0% rat', o, 220); x.fillStyle = '#ffc52e'; x.beginPath(); x.moveTo(o + 150, 200); x.lineTo(o + 230, 200); x.lineTo(o + 230, 150); x.closePath(); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; return t;
}
/** 1.1 m tall open can, origin at the base centre. */
export function createCan() {
  parts ||= { wall: new THREE.CylinderGeometry(0.56, 0.56, 0.8, 32, 1, true), lab: new THREE.MeshStandardMaterial({ map: label(), roughness: 0.55 }), inner: new THREE.CylinderGeometry(0.53, 0.53, 1.02, 28, 1, true), rim: new THREE.LatheGeometry([[0.5, 0], [0.6, 0], [0.62, 0.04], [0.58, 0.09], [0.6, 0.12], [0.565, 0.16]].map((p) => new THREE.Vector2(...p)), 32), base: new THREE.CircleGeometry(0.58, 28) };
  const g = new THREE.Group(), tin = matte('#d5dade', { roughness: 0.3, metalness: 0.75 }), add = (geo, m, y, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.rotation.x = rx; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add(parts.wall, parts.lab, 0.54); add(parts.inner, matte('#8d959b', { roughness: 0.4, metalness: 0.6, side: THREE.BackSide }), 0.54); add(parts.rim, tin, 0); add(parts.rim, tin, 1.09, Math.PI); add(parts.base, tin, 0.02, Math.PI / 2); return g;
}
