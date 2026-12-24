// Everything placeable in a room. See docs/ARCHITECTURE.md + data/propCatalog.js for sizes and origins.
//   createProp(id, {house, seed, variant}) -> Object3D; .userData.light {color,intensity,distance,pos} and .userData.tick(dt,t) where relevant
import * as THREE from 'three';
import { PROPS } from '../data/propCatalog.js';
import { Builder, palette, propMat, propGlass } from './props_kit.js';
import home from './props_home.js'; import store from './props_store.js'; import fun from './props_fun.js'; import deco from './props_deco.js';
export * from './props_items.js';

const DEFS = { ...home, ...store, ...fun, ...deco };
const cache = new Map(); // key -> { parts, opts }, least recently used first
let limit = 260;
const drop = (e) => { for (const p of Object.values(e.parts)) { p.solid?.dispose(); p.glass?.dispose(); } };
/** Free cached prop geometry. clearPropCache(houseId) keeps that house. */
export function clearPropCache(keepHouse) { for (const [k, e] of cache) if (keepHouse == null || e.house !== keepHouse) { drop(e); cache.delete(k); } }
export const setPropCacheLimit = (n) => { limit = n; };

function sculpt(id, P, v) {
  const key = `${id}|${P.id}|${v}`; let e = cache.get(key); if (e) { cache.delete(key); cache.set(key, e); return e; }
  const s = PROPS[id].size, b = new Builder(id.length * 131 + id.charCodeAt(0) * 17 + id.charCodeAt(id.length - 1) * 7 + v * 977 + P.id * 31), opts = DEFS[id](b, P, v) || {};
  const flat = PROPS[id].wall || s[1] < 0.1; e = { house: P.id, opts, parts: b.build({ ao: opts.ao ?? (flat ? 0 : 0.34), wonk: opts.wonk ?? (flat || s[1] < 2.5 || s[1] > 8 ? 0 : 0.045), H: s[1] }) };
  cache.set(key, e); if (cache.size > limit) { const [k, old] = cache.entries().next().value; drop(old); cache.delete(k); } return e;
}
export function createProp(id, { house = 1, seed = 0, variant } = {}) {
  if (!DEFS[id]) throw new Error('unknown prop ' + id);
  const P = palette(house), v = ((variant ?? seed) % 3 + 3) % 3 | 0, { parts, opts } = sculpt(id, P, v), root = new THREE.Group(), [w, h, d] = PROPS[id].size, kids = {};
  const cast = opts.cast ?? (!PROPS[id].wall && h > 0.6 && Math.max(w, d, h) > 1.3); root.name = id;
  for (const [n, p] of Object.entries(parts)) {
    const g = n === 'main' ? root : new THREE.Group(); if (g !== root) { g.position.set(...p.piv); root.add(g); kids[n] = g; }
    if (p.solid) { const m = new THREE.Mesh(p.solid, propMat); m.castShadow = cast; m.receiveShadow = true; g.add(m); }
    if (p.glass) { const m = new THREE.Mesh(p.glass, propGlass); m.renderOrder = 2; g.add(m); }
  }
  if (opts.light) root.userData.light = { intensity: 1, distance: 8, ...opts.light };
  if (opts.tick) { const ph = seed * 1.7; root.userData.tick = (dt, t) => opts.tick(kids, t + ph, dt); root.userData.tick(0, 0); }
  return root;
}
