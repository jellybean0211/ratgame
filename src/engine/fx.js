// Particles, telegraph decals and little juice helpers. One draw call for all particles.
import * as THREE from 'three';
const MAX = 1100, SH = { puff: 0, star: 1, ring: 2, heart: 3, spark: 4, drop: 5, leaf: 6 };
const rnd = (a, b) => a + Math.random() * (b - a);
export class FX {
  constructor(scene) {
    this.p = []; this.n = 0; const g = this.geo = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['aCol', 4], ['aDat', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAX * s), s).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } },
      vertexShader: 'attribute vec4 aCol; attribute vec3 aDat; varying vec4 vC; varying vec2 vD; uniform float uH; void main(){ vC=aCol; vD=aDat.yz; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=aDat.x*uH/-m.z; }',
      fragmentShader: `varying vec4 vC; varying vec2 vD;
        float star(vec2 p){ float a=atan(p.x,p.y), r=length(p); return smoothstep(.02,-.04, r-(.30+.14*cos(a*5.))); }
        void main(){ vec2 p=gl_PointCoord-.5; float c=cos(vD.y), s=sin(vD.y); p=mat2(c,-s,s,c)*p; p.y=-p.y; float r=length(p), a; int k=int(vD.x+.5); vec3 col=vC.rgb;
          if(k==0){ a=smoothstep(.5,.36,r); col*=.86+.3*smoothstep(-.3,.4,p.y-p.x*.4); } else if(k==1){ a=star(p); col+=.35*smoothstep(.3,.0,r); } else if(k==2) a=smoothstep(.5,.46,r)*smoothstep(.34,.4,r);
          else if(k==3){ vec2 q=vec2(abs(p.x)*1.15,p.y*1.15-.06); a=smoothstep(.02,-.02,length(q-vec2(.16,.1))-.19); a=max(a, step(abs(p.x)*1.15+abs(p.y+.02)*.95,.32)*step(p.y,.12)); }
          else if(k==4) a=pow(max(0.,1.-r*2.),2.)*1.6; else if(k==5){ a=smoothstep(.02,-.02,length(p*vec2(1.3,1.)+vec2(0,.08))-.26); } else { a=smoothstep(.02,-.02,length(p*vec2(1.,2.1))-.36); }
          if(a*vC.a<.01) discard; gl_FragColor=vec4(col, clamp(a,0.,1.)*vC.a);
#include <colorspace_fragment>

        }` });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts); this.scene = scene; this.c = new THREE.Color(); this.dec = [];
  }
  add(o) { if (this.p.length >= MAX) this.p.shift(); const c = this.c.set(o.color || '#fff'); this.p.push({ x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, drag: o.drag ?? 1.5, s: o.size ?? 0.4, s1: o.size1 ?? 0, life: o.life ?? 0.6, t: 0, r: c.r, gg: c.g, b: c.b, a: o.a ?? 1, k: SH[o.kind || 'puff'], rot: o.rot ?? rnd(0, 6), vr: o.vr ?? rnd(-3, 3), to: o.to, floor: o.floor }); }
  burst(pos, n, o = {}) { const sp = o.speed ?? 4; for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), e = rnd(-0.3, 1) * (o.up ?? 1), s = sp * rnd(0.4, 1); this.add({ ...o, color: Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : o.color, x: pos.x + rnd(-0.2, 0.2), y: pos.y + (o.dy ?? 0.4) + rnd(-0.1, 0.2), z: pos.z + rnd(-0.2, 0.2), vx: Math.cos(a) * s, vy: e * s, vz: Math.sin(a) * s, size: (o.size ?? 0.35) * rnd(0.6, 1.2), life: (o.life ?? 0.6) * rnd(0.7, 1.2) }); } }
  dust(pos, n = 4, color = '#efe3cf') { this.burst(pos, n, { speed: 1.8, up: 0.4, dy: 0.12, size: 0.45, size1: 0.75, life: 0.45, color, a: 0.55, drag: 4 }); }
  stars(pos, n = 8, color = ['#ffd94a', '#fff3b0', '#ff9f43']) { this.burst(pos, n, { kind: 'star', speed: 7, size: 0.55, life: 0.6, color, g: 9, drag: 1 }); }
  ringPop(pos, color = '#fff', size = 3) { this.add({ x: pos.x, y: pos.y + 0.5, z: pos.z, kind: 'ring', size: 0.4, size1: size, life: 0.32, color, vr: 0 }); }
  update(dt) {
    const P = this.p, pa = this.geo.attributes.position.array, ca = this.geo.attributes.aCol.array, da = this.geo.attributes.aDat.array; let n = 0;
    for (let i = 0; i < P.length; i++) {
      const q = P[i]; q.t += dt; if (q.t >= q.life) continue; const k = Math.exp(-q.drag * dt); q.vx *= k; q.vz *= k; q.vy = q.vy * k - q.g * dt;
      if (q.to) { const f = q.t / q.life; q.x += (q.to.x - q.x) * f * 0.35; q.y += (q.to.y - q.y) * f * 0.35; q.z += (q.to.z - q.z) * f * 0.35; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.floor && q.y < 0.05) { q.y = 0.05; q.vy *= -0.4; } q.rot += q.vr * dt;
      const f = q.t / q.life, o = n * 3; pa[o] = q.x; pa[o + 1] = q.y; pa[o + 2] = q.z; const c = n * 4; ca[c] = q.r; ca[c + 1] = q.gg; ca[c + 2] = q.b; ca[c + 3] = q.a * Math.min(1, (1 - f) * 2.5);
      da[o] = q.s + (q.s1 - q.s) * (q.s1 ? f : f * f); da[o + 1] = q.k; da[o + 2] = q.rot; P[n++] = q;
    }
    P.length = n; this.geo.setDrawRange(0, n); for (const k in this.geo.attributes) this.geo.attributes[k].needsUpdate = true;
    for (const d of this.dec) if (d.auto) { d.t += dt; if (d.t >= d.life) d.remove(); else d.step(d.t / d.life); } this.dec = this.dec.filter((d) => !d.gone);
  }
  /** Ground telegraph. kind: circle | cone | lane | ring. Returns {mesh,set(fill 0..1),remove()} */
  decal(kind, o = {}) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      uniforms: { uC: { value: new THREE.Color(o.color || '#ff3b30') }, uF: { value: 0 }, uA: { value: o.a ?? 0.6 }, uK: { value: { circle: 0, cone: 1, lane: 2, ring: 3, blob: 4 }[kind] }, uT: { value: 0 }, uH: { value: o.half ?? 0.66 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 uC; uniform float uF,uA,uK,uT,uH; void main(){ float r=length(v), a=0.; vec3 c=uC;
        if(uK<.5){ if(r>1.) discard; a=.22+.4*step(r,uF)+.9*smoothstep(.88,.93,r)+.15*smoothstep(.2,1.,r); }
        else if(uK<1.5){ if(r>1.) discard; float an=abs(atan(v.x,v.y)); float e=smoothstep(uH,uH-.05,an); if(e<=0.) discard; float w=.5+.5*sin(r*26.-uT*5.); a=e*(mix(.42,.10,r)+.10*w*(1.-r)+.35*step(r,uF)+.5*smoothstep(uH-.07,uH-.02,an)*(1.-r*.7)+.55*smoothstep(.965,.985,r)); }
        else if(uK<2.5){ float ch=fract(v.y*3.-abs(v.x)*.5-uT*1.5); a=.25+.35*step(.5,ch)+.7*smoothstep(.86,.95,abs(v.x)); }
        else if(uK<3.5){ if(r>1.) discard; a=smoothstep(.72,.95,r)*(1.-smoothstep(.97,1.,r))*1.6; }
        else { a=smoothstep(1.,.2,r); }
        gl_FragColor=vec4(c,clamp(a*uA,0.,1.));
#include <colorspace_fragment>

      }` });
    const m = new THREE.Mesh(FX.plane, mat); m.renderOrder = 2; m.scale.set(o.w ?? (o.r ?? 1) * 2, 1, o.h ?? (o.r ?? 1) * 2); if (o.pos) m.position.set(o.pos.x, (o.pos.y ?? 0) + 0.04, o.pos.z); if (o.rot) m.rotation.y = o.rot; this.scene.add(m);
    const d = { mesh: m, mat, t: 0, set: (f) => { mat.uniforms.uF.value = f; }, tick: (t) => { mat.uniforms.uT.value = t; }, color: (c) => mat.uniforms.uC.value.set(c), remove: () => { if (d.gone) return; d.gone = true; this.scene.remove(m); mat.dispose(); } };
    this.dec.push(d); if (o.life) { d.auto = true; d.life = o.life; d.step = o.step || (() => {}); } return d;
  }
  clear() { this.p.length = 0; for (const d of this.dec) d.remove(); this.dec.length = 0; }
}
FX.plane = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); return g; })(); // +v points to +Z
