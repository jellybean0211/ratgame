// Homeowner patrol AI: sight cone -> suspicion -> chase -> grab.
import * as THREE from 'three';
import { createHuman } from '../chars/humans.js'; import { lineClear } from '../engine/physics.js'; import { angDiff } from './player.js'; import { audio } from '../audio/audio.js';
const HALF = 0.66, RANGE = 13;
export class Human {
  constructor(g, room, def, who) {
    this.g = g; this.room = room; this.def = def; this.m = createHuman(who); g.scene.add(this.m.root); this.path = def.path.map(([x, z]) => ({ x: x + room.ox, z })); this.pos = new THREE.Vector3(this.path[0].x, 0, this.path[0].z); this.r = 0.95; this.h = 6.4; this.wp = 1; this.sp = (def.speed || 1) * 2.3; this.st = 'patrol'; this.t = 0; this.stT = 0; this.aw = 0; this.hp = 8 + Math.floor(room.house.id * 0.5); this.fl = 0; this.s = {}; this.mv = { x: 0, z: 0 }; this.last = { x: 0, z: 0 }; this.lost = 0; this.face = Math.atan2(this.path[1].x - this.pos.x, this.path[1].z - this.pos.z); this.wt = 0; this.iv = 0; this.human = true; this.stepA = 0;
    this.cone = g.fx.decal('cone', { pos: this.pos, r: RANGE, half: HALF, color: '#ffe27a', a: 0.5 });
  }
  go(st, t = 0) { this.st = st; this.t = t; this.dur = t; this.stT = 0; }
  fwdPos(d) { return { x: this.pos.x + Math.sin(this.face) * d, y: 0, z: this.pos.z + Math.cos(this.face) * d }; }
  stun(t) { this.tele?.remove(); this.go('stunned', t); this.aw = 0; this.m.setMood('dizzy'); }
  hit(dmg, src, from) {
    if (this.dead || this.st === 'flee' || this.iv > 0) return false; this.iv = src === 'ember' ? 0.12 : 0.3; this.hp -= dmg; this.fl = 1; this.g.fx.stars({ x: this.pos.x, y: Math.min(3, from.y + 1), z: this.pos.z + 0.8 }, 8); audio.sfx('boss_hit');
    if (this.st === 'grab') return true; if (this.hp <= 0) { this.scare(); return true; } const T = this.g.time, tool = src === 'web' || src === 'stink'; if (T > (this.stunOk || 0) || (tool && !(this.toolOk > T))) { const d = tool ? 3.5 : src === 'star' || src === 'rush' ? 2.4 : 0.8; if (tool) this.toolOk = T + 9; this.stunOk = T + d + 2.5; this.stun(d); } else if (this.st === 'patrol') { this.aw = 1; this.last.x = from.x; this.last.z = from.z; } return true;
  }
  scare() { if (this.st === 'flee') return; this.tele?.remove(); this.go('flee', 4); this.aw = 0; this.m.setMood('scared'); audio.sfx('scream'); this.g.ui.toast(`${this.room.house.ownerName} ran for it!`, 'good'); this.cone.mesh.visible = false; this.g.stats.scares++; }
  senses(dt) {
    const g = this.g, p = g.pl, q = p.pos, dx = q.x - this.pos.x, dz = q.z - this.pos.z, d = Math.hypot(dx, dz), a = Math.abs(angDiff(this.face, Math.atan2(dx, dz))); let k = 0; this.pd = d;
    if (p.st === 'cut' || p.st === 'dead' || p.st === 'grabbed') { this.vis = false; return; }
    this.vis = !p.hidden && d < RANGE && a < HALF && lineClear({ x: this.pos.x, y: 5.6, z: this.pos.z }, { x: q.x, y: q.y + 0.6, z: q.z }, g.boxes);
    if (this.vis) k = (0.55 + 2.1 * (1 - d / RANGE)) * (p.sneaking ? 0.5 : 1); else if (!p.hidden && d < 4.2 && p.noise > 0.3 && Math.abs(q.y - 0) < 5) k = p.noise * 0.7 * (1 - d / 5) * (lineClear({ x: this.pos.x, y: 2, z: this.pos.z }, { x: q.x, y: q.y + 0.6, z: q.z }, g.boxes) ? 1 : 0.4);
    k *= Math.pow(0.82, p.up('shadow')) * (g.settings.assist ? 0.6 : 1); if (k > 0) { this.aw = Math.min(1, this.aw + k * dt); this.last.x = q.x; this.last.z = q.z; this.heard = true; } else this.aw = Math.max(0, this.aw - dt * (this.st === 'chase' ? 0.22 : 0.4));
  }
  walk(dt, x, z, sp) {
    const F = this.room.field(); this.ft = (this.ft || 0) - dt; if (this.ft <= 0 || !this.fgoal || Math.hypot(this.fgoal.x - x, this.fgoal.z - z) > 1.2) { this.ft = 0.3; F.aim(x, z); this.fgoal = { x, z }; this.dists = F.dist.slice(); this.gc = F.goal; } const keep = F.dist; F.dist = this.dists; F.goal = this.gc;
    const gx = F.goal[0], gz = F.goal[1], close = Math.hypot(gx - this.pos.x, gz - this.pos.z); if (close > 0.7) F.dir(this.pos.x, this.pos.z, this.mv); else this.mv.x = this.mv.z = 0; F.dist = keep;
    if (this.mv.x || this.mv.z) { this.face += angDiff(this.face, Math.atan2(this.mv.x, this.mv.z)) * (1 - Math.exp(-6 * dt)); this.pos.x += this.mv.x * sp * dt; this.pos.z += this.mv.z * sp * dt; this.stepA += sp * dt; if (this.stepA > 2.6) { this.stepA = 0; const q = this.g.pl.pos, d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z); if (d < 18) audio.sfx('footstep_big', { vol: 0.8 * (1 - d / 20) }); this.g.cam.shake = Math.max(this.g.cam.shake, 0.22 * (1 - Math.min(1, d / 12))); this.g.fx.dust({ x: this.pos.x, y: 0, z: this.pos.z }, 2); } }
    return close <= 0.75;
  }
  update(dt) {
    const g = this.g, p = g.pl.pos, slow = g.settings.assist ? 0.82 : 1; this.stT += dt; this.t -= dt; this.iv -= dt; this.fl = Math.max(0, this.fl - dt * 5); let anim = 'idle', sp = 0, tt = this.stT; const st = this.st;
    if (st !== 'flee' && st !== 'stunned' && st !== 'grab') this.senses(dt); const chase = 5.1 * slow * (1 + g.house.id * 0.012);
    if (st === 'patrol') { const w = this.path[this.wp]; anim = 'walk'; sp = 0.5; if (this.t > 0) { anim = 'look'; sp = 0; } else if (this.walk(dt, w.x, w.z, this.sp * slow)) { this.wp = (this.wp + 1) % this.path.length; this.t = 1.1; } if (this.aw > 0.35) { this.go('curious', 1.6); this.m.setMood('curious'); audio.sfx('suspicious'); g.fx.add({ x: this.pos.x, y: 7.6, z: this.pos.z, color: '#ffe27a', size: 1.2, life: 0.7, kind: 'ring', vr: 0 }); } }
    else if (st === 'curious') { anim = 'look'; this.face += angDiff(this.face, Math.atan2(this.last.x - this.pos.x, this.last.z - this.pos.z)) * (1 - Math.exp(-3.2 * dt)); if (this.t <= 0) { if (this.aw > 0.2) { if (this.aw < 0.55 || !this.vis) this.go('search', 4); else this.t = 0.3; } else { this.go('patrol'); this.m.setMood('calm'); } } }
    else if (st === 'search') { anim = 'walk'; sp = 0.6; if (this.walk(dt, this.last.x, this.last.z, this.sp * 1.25 * slow) || this.t <= 0) { this.go('scan', 1.8); } }
    else if (st === 'scan') { anim = 'look'; this.face += Math.sin(this.stT * 2.4) * dt * 1.6; if (this.t <= 0) { this.go('patrol'); this.m.setMood('calm'); audio.sfx('lost'); } }
    else if (st === 'chase') { anim = 'run'; sp = 1; const seen = this.vis || (this.pd < 3.5 && !g.pl.hidden); this.lost = seen ? 0 : this.lost + dt; if (seen) { this.last.x = p.x; this.last.z = p.z; this.aw = 1; } const at = this.walk(dt, this.last.x, this.last.z, chase); if (at) anim = 'look'; if (this.pd < 3.5 && !g.pl.hidden && this.stT > 0.4 && p.y < 6.8 && this.wt <= 0) { this.go('windup', 0.78 / slow); this.tgt = { x: p.x, y: groundY(g, p), z: p.z }; const lim = 4.2, d = Math.hypot(this.tgt.x - this.pos.x, this.tgt.z - this.pos.z); if (d > lim) { this.tgt.x = this.pos.x + (this.tgt.x - this.pos.x) / d * lim; this.tgt.z = this.pos.z + (this.tgt.z - this.pos.z) / d * lim; } this.tele = g.fx.decal('circle', { pos: this.tgt, r: 1.65 }); audio.sfx('whoosh', { pitch: 0.6 }); } else if (this.lost > 2.6 || (at && this.lost > 1.2)) { this.go('scan', 2); this.m.setMood('curious'); this.aw = 0.3; } }
    else if (st === 'windup') { anim = 'windup_slam'; tt = 1 - this.t / this.dur; this.face += angDiff(this.face, Math.atan2(this.tgt.x - this.pos.x, this.tgt.z - this.pos.z)) * (1 - Math.exp(-9 * dt)); this.tele.set(tt); if (this.t <= 0) this.go('strike', 0.5); }
    else if (st === 'strike') { anim = 'slam'; tt = this.stT / 0.5; if (!this.struck && tt > 0.32) { this.struck = true; this.tele.remove(); g.cam.shake = Math.max(g.cam.shake, 0.7); audio.sfx('slam'); g.fx.burst(this.tgt, 14, { color: '#efe3cf', speed: 6, up: 0.4, dy: 0.1, size: 0.6, size1: 0.9, drag: 4 }); g.fx.ringPop({ ...this.tgt, y: this.tgt.y - 0.3 }, '#fff', 5); g.smashAt(this.tgt, 1.6); if (Math.hypot(p.x - this.tgt.x, p.z - this.tgt.z) < 1.75 && Math.abs(p.y - this.tgt.y) < 1.7 && g.pl.grabbed(this)) { this.go('grab'); this.struck = false; this.m.setMood('angry'); } } if (this.t <= 0 && this.st === 'strike') { this.struck = false; this.go('recover', 1.05); } }
    else if (st === 'recover') { anim = 'slam'; tt = 1; if (this.t <= 0) { this.wt = 0.3; this.go(this.vis || this.pd < 5 ? 'chase' : 'scan', 1.5); } }
    else if (st === 'grab') { anim = 'grab'; if (g.pl.caughtBy !== this) this.go('scan', 1.5); }
    else if (st === 'stunned') { anim = 'stunned'; if (Math.random() < dt * 9) { const a = g.time * 5; g.fx.add({ x: this.pos.x + Math.sin(a) * 1.2, y: 6.9, z: this.pos.z + Math.cos(a) * 1.2, kind: 'star', color: '#ffe27a', size: 0.55, life: 0.5 }); } if (this.t <= 0) { this.go('scan', 1.4); this.m.setMood('curious'); } }
    else if (st === 'flee') { anim = 'panic'; sp = 1; const right = this.room.i < 4 ? 1 : -1, tx = right > 0 ? this.room.ox + this.room.w - 1.6 : this.room.ox + 1.6; if (this.walk(dt, tx, 0, 8.5) || this.t <= 0) { g.fx.burst({ x: this.pos.x, y: 2, z: this.pos.z }, 24, { color: ['#fff', '#efe3cf'], speed: 5, size: 1.4, life: 0.7 }); this.dead = true; this.dispose(); return; } }
    this.wt -= dt; if (this.aw >= 1 && (st === 'patrol' || st === 'curious' || st === 'search' || st === 'scan')) { this.go('chase'); this.lost = 0; this.m.setMood('angry'); audio.sfx('spotted'); g.onSpotted(this); g.fx.add({ x: this.pos.x, y: 7.7, z: this.pos.z, color: '#ff4b3e', size: 1.8, size1: 2.6, life: 0.6, kind: 'star', vr: 0, rot: 0 }); }
    // can't walk through a tiny rat: nudge
    if (st !== 'grab') { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz); if (d < 1 && d > 0.01 && p.y < 2 && g.pl.st === 'move') { g.pl.vel.x += dx / d * 26 * dt * 5; g.pl.vel.z += dz / d * 26 * dt * 5; } }
    const R = this.m.root; R.position.copy(this.pos); R.rotation.y = this.face; const s = this.s; s.anim = anim; s.t = tt; s.speed = sp; s.grounded = true; s.lookAt = st === 'chase' || st === 'curious' ? p : null; this.m.update(dt, s); this.m.flash(this.fl * 0.7);
    const c = this.cone, hot = st === 'chase' || st === 'windup' || st === 'strike'; c.mesh.visible = st !== 'stunned' && st !== 'grab' && st !== 'flee'; c.mesh.position.set(this.pos.x, 0.045, this.pos.z); c.mesh.rotation.y = this.face; c.tick(g.time); c.set(hot ? 0 : this.aw); c.color(hot ? '#ff3b30' : this.aw > 0.3 ? '#ff9f2e' : '#ffe27a');
  }
  dispose() { this.g.scene.remove(this.m.root); this.m.dispose?.(); this.cone.remove(); this.tele?.remove(); }
}
const groundY = (g, p) => g.pl.shadowY();
