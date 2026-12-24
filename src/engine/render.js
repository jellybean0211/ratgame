// Renderer, light rig, post-processing and adaptive quality.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'; import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'; import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'; import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const Q = { low: { pr: 1, sh: 1024, post: false }, medium: { pr: 1.25, sh: 1536, post: true, ms: 2 }, high: { pr: 2, sh: 2048, post: true, ms: 4 } };
export class Renderer {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.08;
    this.env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    this.cam = new THREE.PerspectiveCamera(40, 1, 0.3, 900); this.level = 'high'; this.auto = true; this.ft = 16; this.warm = 0;
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uV: { value: 0.32 }, uSat: { value: 1.1 }, uRed: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D tDiffuse; uniform float uV,uSat,uRed; void main(){ vec4 c=texture2D(tDiffuse,v); float l=dot(c.rgb,vec3(.3,.59,.11)); c.rgb=mix(vec3(l),c.rgb,uSat); vec2 p=v-.5; float d=dot(p,p); c.rgb*=1.-uV*d*1.6; c.rgb=mix(c.rgb,vec3(.85,.08,.1),uRed*smoothstep(.12,.5,d)*.6); gl_FragColor=c; }' });
    addEventListener('resize', () => this.resize());
  }
  use(scene) { if (this.scene === scene) return; this.scene = scene; scene.environment = this.env; if (this.rp) this.rp.scene = scene; }
  setQuality(l) { this.auto = l === 'auto'; this.apply(this.auto ? (matchMedia('(pointer:coarse)').matches ? 'medium' : 'high') : l); }
  apply(l) {
    this.level = l; const q = Q[l]; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr)); this.comp?.passes.forEach((q2) => q2 !== this.grade && q2.dispose?.()); this.comp?.dispose(); this.comp = null; this.warm = 0;
    if (q.post) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.ms, stencilBuffer: true }), c = this.comp = new EffectComposer(this.r, rt);
      this.rp = new RenderPass(this.scene || new THREE.Scene(), this.cam); c.addPass(this.rp); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.13, 0.5, 1.75); c.addPass(this.bloom); c.addPass(new OutputPass()); c.addPass(this.grade);
    }
    this.onShadow?.(q.sh); this.resize();
  }
  resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.comp) { this.comp.setPixelRatio(this.r.getPixelRatio()); this.comp.setSize(w, h); } this.h = h * this.r.getPixelRatio(); this.onResize?.(this); }
  /** build shaders now, against the target they will really be drawn to */
  compile(scene) { const r = this.r; r.setRenderTarget(this.comp ? this.comp.renderTarget1 : null); r.compile(scene, this.cam); r.setRenderTarget(null); }
  render(dt) {
    if (this.auto && dt < 0.2) { this.ft += (dt * 1000 - this.ft) * 0.03; if (++this.warm > 150 && this.ft > 24 && this.level !== 'low') { this.apply(this.level === 'high' ? 'medium' : 'low'); this.ft = 16; } }
    this.comp ? this.comp.render(dt) : this.r.render(this.scene, this.cam);
  }
}
/** Key light with a shadow frustum that follows the action, fill, and a pool of lamp lights. */
export class LightRig {
  constructor(scene, rr) {
    this.sun = new THREE.DirectionalLight('#fff', 2.4); this.sun.castShadow = true; Object.assign(this.sun.shadow.camera, { left: -19, right: 19, top: 15, bottom: -13, near: 1, far: 60 }); this.sun.shadow.normalBias = 0.035; this.sun.shadow.bias = -0.0004; this.sun.shadow.mapSize.set(2048, 2048);
    this.hemi = new THREE.HemisphereLight('#cfe4ff', '#a98a6a', 0.8); this.lamps = Array.from({ length: 4 }, () => new THREE.PointLight('#ffc98a', 0, 14, 1.6)); this.pip = new THREE.PointLight('#ffe2b0', 0, 11, 1.4);
    scene.add(this.sun, this.sun.target, this.hemi, ...this.lamps, this.pip); this.scene = scene; this.dark = 0;
    rr.onShadow = (s) => { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; };
  }
  act(a, i) { this.base = { sun: [1.95, 2.1, 1.5, 2.0][i], hemi: [0.95, 0.9, 0.85, 0.8][i], env: [0.36, 0.38, 0.32, 0.34][i] }; this.sun.color.set(a.sun); this.hemi.color.set(a.amb); this.off = [[7, 15, 10], [-8, 14, 10], [6, 16, 9], [-10, 11, 11]][i]; }
  update(dt, focus, sources, dark) {
    this.dark += ((dark ? 1 : 0) - this.dark) * Math.min(1, dt * 2.5); const b = this.base, d = this.dark; this.sun.intensity = b.sun * (1 - 0.8 * d); this.hemi.intensity = b.hemi * (1 - 0.42 * d); this.scene.environmentIntensity = b.env * (1 - 0.45 * d); this.pip.intensity = 15 * d;
    const s = 38 / 2048, fx = Math.round(focus.x / s) * s, fz = Math.round(focus.z / s) * s; this.sun.target.position.set(fx, 1, fz * 0.3); this.sun.position.set(fx + this.off[0] * 1.6, this.off[1] * 1.6, fz * 0.3 + this.off[2] * 1.6); this.pip.position.set(focus.x, focus.y + 3.6, focus.z + 2.4);
    const near = sources.map((o) => [o, Math.abs(o.x - focus.x)]).sort((a, c) => a[1] - c[1]).slice(0, 4);
    this.lamps.forEach((l, i) => { const n = near[i]; if (!n || n[1] > 24) { l.intensity = 0; return; } l.position.set(n[0].x, n[0].y, n[0].z); l.color.set(n[0].color); l.distance = n[0].distance; l.intensity = n[0].intensity * (0.6 + 0.9 * d) * Math.min(1, (24 - n[1]) / 6); });
  }
}
/** Dollhouse follow camera. */
export class CamRig {
  constructor(cam) { this.cam = cam; this.t = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.shake = 0; this.amt = 1; this.zoom = 1; this.z = 1; this.time = 0; this.kick = 0; }
  aspectPull() { const a = this.cam.aspect; return a < 1.5 ? Math.min(1.8, 1 + (1.5 - a) * 0.78) : 1; }
  goal(p, face, lo, hi) { const a = this.cam.aspect, k = this.aspectPull() * this.z; this.fov = a < 1 ? 50 : 40; this.vis = 17.86 * k * Math.tan(this.fov * Math.PI / 360) * a; const half = Math.min(9.5, this.vis * 0.85, (hi - lo) / 2 - 0.1); this.t.set(Math.max(lo + half, Math.min(hi - half, p.x + face * Math.min(1.7, this.vis * 0.2))), 1.5 + p.y * 0.72, -0.8 + p.z * 0.34); this.want = [this.t.x, this.t.y + 9.7 * k, this.t.z + 15 * k]; }
  snap() { this.pos.set(...this.want); this.look.copy(this.t); }
  update(dt) {
    this.time += dt; this.z += (this.zoom - this.z) * Math.min(1, dt * 2.5); const k = 1 - Math.exp(-dt * 5.5), ky = 1 - Math.exp(-dt * 3.6);
    this.pos.x += (this.want[0] - this.pos.x) * k; this.pos.z += (this.want[2] - this.pos.z) * ky; this.pos.y += (this.want[1] - this.pos.y) * ky; this.look.x += (this.t.x - this.look.x) * k; this.look.y += (this.t.y - this.look.y) * ky; this.look.z += (this.t.z - this.look.z) * ky;
    this.shake = Math.max(0, this.shake - dt * 1.8); const s = this.shake * this.shake * 0.55 * this.amt, t = this.time * 34; this.cam.position.set(this.pos.x + Math.sin(t) * s, this.pos.y + Math.sin(t * 1.3 + 2) * s, this.pos.z); this.cam.lookAt(this.look.x + Math.sin(t * 0.9) * s * 0.5, this.look.y, this.look.z); if (this.cam.fov !== this.fov) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
}
