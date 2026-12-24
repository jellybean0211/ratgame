// Pest AI. Every pest: patrol -> notice -> telegraph -> strike -> tired (the opening).
import * as THREE from 'three';
import { ENEMIES } from '../data/entities.js'; import { createPest } from '../chars/pests.js'; import { moveBody, lineClear } from '../engine/physics.js'; import { angDiff } from './player.js'; import { audio } from '../audio/audio.js'; import { POWERS } from '../data/houses.js';
const rnd = (a, b) => a + Math.random() * (b - a);
export class Enemy {
  constructor(g, room, kind, x, y, z, o = {}) {
    const d = ENEMIES[kind]; this.g = g; this.room = room; this.kind = kind; this.pos = new THREE.Vector3(x, y, z); this.vel = new THREE.Vector3(); this.home = { x, y, z }; this.r = 0.38; this.h = 0.85; this.hp = d.hp + (room.house.id > 10 && d.hp > 1 ? 1 : 0); this.power = d.power; this.resist = d.hp > 1 ? 0.35 : 0.05; this.fly = kind === 'wasp';
    this.m = createPest(kind); g.scene.add(this.m.root); this.face = rnd(0, 6.28); this.st = 'idle'; this.t = rnd(0.2, 1.5); this.pull = 0; this.fl = 0; this.s = {}; this.stun = 0; this.web = 0; this.dirX = Math.random() < 0.5 ? -1 : 1; this.stT = 0; this.sc = 1; this.fast = 1 + Math.min(0.5, room.house.id * 0.022); this.spawnT = o.pop ? 0.5 : 0; if (this.fly) this.pos.y = y + 2.2; this.iv = 0;
  }
  go(st, t) { this.st = st; this.t = t; this.stT = 0; this.dur = t; }
  onSuck() { this.go('inhaled', 9); audio.sfx('gulp_catch', { vol: 0.3, pitch: 0.7 }); }
  dropped() { if (this.sucked) { this.sucked = false; this.stun = 0.8; this.go('stunned', 0.8); } }
  onEaten() { this.g.onEnemyDown(this, true); this.dispose(); }
  hit(dmg, src, from) {
    if (this.dead || this.iv > 0 && src !== 'ember') return false; this.hp -= dmg; this.fl = 1; this.iv = 0.12; const dx = this.pos.x - from.x, dz = this.pos.z - from.z, d = Math.hypot(dx, dz) || 1, k = src === 'ember' ? 1.5 : 6; this.vel.x = dx / d * k; this.vel.z = dz / d * k; if (!this.fly && src !== 'ember') this.vel.y = 5;
    if (src === 'web') { this.web = 4; this.go('stunned', 4); } this.g.fx.stars(this.pos, src === 'ember' ? 2 : 6); audio.sfx('hit', { pitch: rnd(0.9, 1.15) });
    if (this.hp <= 0.01) this.die(dx / d, dz / d); else if (this.st !== 'stunned') this.go('stunned', 0.45); return true;
  }
  die(dx = 0, dz = 0) { this.dead = true; this.dying = 0.55; this.kd = [dx * 9, 9, dz * 9]; audio.sfx('enemy_defeat'); this.g.onEnemyDown(this, false); this.g.dying.push(this); }
  updDying(dt) { this.dying -= dt; const p = this.m.root.position; p.x += this.kd[0] * dt; p.y += this.kd[1] * dt; p.z += this.kd[2] * dt; this.kd[1] -= 34 * dt; this.m.root.rotation.x += dt * 11; this.s.anim = 'defeat'; this.s.t = 1 - this.dying / 0.55; this.m.update(dt, this.s); if (this.dying <= 0) { this.g.fx.burst(p, 9, { color: ['#fff', '#ffe9c4'], speed: 3, size: 0.6 }); this.g.fx.stars(p, 4); this.dispose(); return false; } return true; }
  dispose() { this.g.scene.remove(this.m.root); this.m.dispose?.(); this.tele?.remove(); }
  see(R, up = 1.6) { const p = this.g.pl.pos, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z); this.pd = d; if (this.g.pl.hidden || this.g.pl.st === 'cut' || this.g.pl.st === 'grabbed' || this.g.pl.st === 'dead') return false; return d < R && Math.abs(p.y - this.pos.y) < up && lineClear({ x: this.pos.x, y: this.pos.y + 0.6, z: this.pos.z }, { x: p.x, y: p.y + 0.5, z: p.z }, this.g.boxes); }
  turn(dt, x, z, k = 8) { this.face += angDiff(this.face, Math.atan2(x - this.pos.x, z - this.pos.z)) * (1 - Math.exp(-k * dt)); }
  ledge(dx, dz) { if (this.pos.y < 0.2) return false; const x = this.pos.x + dx * 0.6, z = this.pos.z + dz * 0.6; return !this.g.boxes.some((b) => !b.off && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && Math.abs(b.y1 - this.pos.y) < 0.3); }
  update(dt) {
    const g = this.g, p = this.pos, v = this.vel, pl = g.pl.pos; this.t -= dt; this.stT += dt; this.iv -= dt; this.fl = Math.max(0, this.fl - dt * 5); if (this.web > 0) this.web -= dt; if (this.spawnT > 0) { this.spawnT -= dt; this.sc = 1 - this.spawnT / 0.5; } let anim = 'idle', sp = 0, mx = 0, mz = 0;
    if (this.st === 'inhaled') { anim = 'inhaled'; this.sc = Math.max(0.35, 1 - this.pull * 0.9); this.turn(dt, pl.x, pl.z, 4); this.draw(dt, anim, 0); return; } this.sc = Math.min(1, this.sc + dt * 4);
    const f = { x: Math.sin(this.face), z: Math.cos(this.face) }, K = this.kind, near = this.see(K === 'spider' || K === 'stinkbug' ? 9.5 : K === 'dustbunny' ? 5 : 8, K === 'spider' || K === 'wasp' || K === 'stinkbug' ? 4 : 1.6);
    if (this.st === 'stunned') { anim = 'stunned'; if (Math.random() < dt * 6) g.fx.add({ x: p.x + rnd(-0.4, 0.4), y: p.y + 1.1, z: p.z, kind: 'star', color: '#ffe27a', size: 0.3, life: 0.4 }); if (this.t <= 0) this.go('idle', 0.4); }
    else if (this.st === 'tired') { anim = 'stunned'; if (this.t <= 0) this.go('idle', 0.3); }
    else if (K === 'dustbunny') { if (this.grounded && this.t <= 0) { this.t = near ? 0.7 : rnd(1.2, 2.4); let a = near ? Math.atan2(pl.x - p.x, pl.z - p.z) : Math.atan2(this.home.x - p.x + rnd(-2, 2), this.home.z - p.z + rnd(-2, 2)); this.face = a; if (!this.ledge(Math.sin(a) * 2, Math.cos(a) * 2)) { v.x = Math.sin(a) * 3; v.z = Math.cos(a) * 3; } v.y = 6; } anim = this.grounded ? 'idle' : 'walk'; sp = 1; }
    else if (K === 'roach') {
      if (this.st === 'idle') { const dx = this.dirX; if (p.x > this.home.x + 2.6) this.dirX = -1; else if (p.x < this.home.x - 2.6) this.dirX = 1; else if (this.wall) this.dirX *= -1; if (this.ledge(dx, 0)) this.dirX = p.x > this.home.x ? -1 : 1; mx = this.dirX * 2.2; anim = 'walk'; sp = 0.4; this.turn(dt, p.x + dx, p.z); if (near && this.stT > 0.5 && g.mayAttack(this)) { this.go('windup', 0.55 / this.fast); audio.sfx('ui_move', { pitch: 0.6 }); } }
      else if (this.st === 'windup') { anim = 'windup'; this.turn(dt, pl.x, pl.z, 10); if (this.t <= 0) this.go('attack', 0.75); }
      else { anim = 'attack'; sp = 1; mx = f.x * 10 * this.fast; mz = f.z * 10 * this.fast; if (Math.random() < dt * 25) g.fx.dust(p, 1); if (this.wall && this.stT > 0.1) { g.cam.shake = Math.max(g.cam.shake, 0.25); g.fx.stars(p, 4); this.go('tired', 1.5); } else if (this.t <= 0 || this.ledge(f.x, f.z)) { v.x = v.z = 0; mx = mz = 0; this.go('tired', 0.9); } }
    } else if (K === 'gecko' || K === 'emberbug') {
      const R = K === 'gecko' ? 4.6 : 3.7;
      if (this.st === 'idle') { if (near) { this.turn(dt, pl.x, pl.z, 6); if (this.pd < R && this.stT > 0.7 && g.mayAttack(this)) { this.go('windup', 0.65 / this.fast); this.tele = g.fx.decal('cone', { pos: p, r: R, half: K === 'gecko' ? 0.22 : 0.5, rot: this.face, color: K === 'gecko' ? '#8be36a' : '#ff6a2a' }); } else if (this.pd > R * 0.8 && !this.ledge(f.x, f.z)) { mx = f.x * 1.9; mz = f.z * 1.9; anim = 'walk'; sp = 0.5; } } }
      else if (this.st === 'windup') { anim = 'windup'; this.tele?.set(1 - this.t / this.dur); if (this.t <= 0) { this.go('attack', K === 'gecko' ? 0.3 : 0.9); audio.sfx(K === 'gecko' ? 'lash' : 'steam'); } }
      else if (this.st === 'attack') { anim = 'attack'; const d = Math.hypot(pl.x - p.x, pl.z - p.z), a = Math.abs(angDiff(this.face, Math.atan2(pl.x - p.x, pl.z - p.z))); if (d < R && a < (K === 'gecko' ? 0.26 : 0.5) && Math.abs(pl.y - p.y) < 1.1) g.pl.hurt(1, p); if (K === 'emberbug') for (let i = 0; i < 2; i++) { const an = this.face + rnd(-0.45, 0.45), s = rnd(6, 10); g.fx.add({ x: p.x + f.x * 0.6, y: p.y + 0.5, z: p.z + f.z * 0.6, vx: Math.sin(an) * s, vy: rnd(0, 1), vz: Math.cos(an) * s, color: ['#ffd257', '#ff8b2e', '#ff4d1f'][Math.random() * 3 | 0], size: 0.35, size1: 0.9, life: 0.4, drag: 2 }); } if (this.t <= 0) { this.tele?.remove(); this.go('tired', 1.1); } }
    } else if (K === 'spider' || K === 'stinkbug') {
      if (this.st === 'idle') { if (near) { this.turn(dt, pl.x, pl.z, 6); if (this.pd < 3 && !this.ledge(-f.x, -f.z)) { mx = -f.x * 2; mz = -f.z * 2; anim = 'walk'; sp = 0.5; } if (this.stT > 1.3 / this.fast && g.mayAttack(this)) this.go('windup', 0.6 / this.fast); } }
      else if (this.st === 'windup') { anim = 'windup'; this.turn(dt, pl.x, pl.z, 5); if (this.t <= 0) { this.go('attack', 0.35); const d = Math.max(1, Math.hypot(pl.x - p.x, pl.z - p.z)); if (K === 'spider') { g.spawnShot({ kind: 'webball', foe: true, pos: { x: p.x + f.x * 0.6, y: p.y + 0.6, z: p.z + f.z * 0.6 }, dir: { x: (pl.x - p.x) / d, y: (pl.y - p.y) / d, z: (pl.z - p.z) / d }, speed: 7.5 * this.fast, dmg: 1, r: 0.35, life: 2, web: true, gulp: true }); audio.sfx('web', { pitch: 0.8, vol: 0.6 }); } else g.lob({ kind: 'stinkball', from: { x: p.x, y: p.y + 1, z: p.z }, to: { x: pl.x, y: pl.y, z: pl.z }, time: 1, r: 1.5, cloud: true, color: '#8fb339', dmg: 1 }); } }
      else { anim = 'attack'; if (this.t <= 0) this.go('idle', 1); }
    } else if (K === 'wasp') {
      const hy = this.home.y + 2.2 + Math.sin(g.time * 3 + this.home.x) * 0.25;
      if (this.st === 'idle') { anim = 'walk'; sp = 0.5; const a = g.time * 0.9 + this.home.z; const tx = near ? pl.x + Math.sin(a) * 3.4 : this.home.x + Math.sin(a) * 2, tz = near ? pl.z + Math.cos(a) * 3 : this.home.z + Math.cos(a) * 1.5; v.x += ((tx - p.x) * 1.4 - v.x) * dt * 3; v.z += ((tz - p.z) * 1.4 - v.z) * dt * 3; v.y = (hy - p.y) * 3; near ? this.turn(dt, pl.x, pl.z) : this.turn(dt, tx, tz, 3); if (near && this.stT > 1.7 / this.fast && g.mayAttack(this)) { this.go('windup', 0.6 / this.fast); audio.sfx('sting', { pitch: 0.6 }); } }
      else if (this.st === 'windup') { anim = 'windup'; v.multiplyScalar(0.9); v.y = 0.8; this.turn(dt, pl.x, pl.z, 10); if (this.t <= 0) { this.go('attack', 0.6); const d = Math.hypot(pl.x - p.x, pl.y + 0.3 - p.y, pl.z - p.z) || 1; v.set((pl.x - p.x) / d * 11, (pl.y + 0.3 - p.y) / d * 11, (pl.z - p.z) / d * 11); } }
      else { anim = 'attack'; if (this.t <= 0 || p.y < pl.y + 0.15) this.go('tired', 1.2); }
      if (this.st === 'stunned' || this.st === 'tired') { v.x *= 0.93; v.z *= 0.93; v.y = this.web > 0 || this.st === 'tired' ? Math.max(-3, v.y - dt * 12) : v.y * 0.9; }
      if (K === 'wasp') { this.grounded = false; const vy = v.y; moveBody(this, dt, g.boxes); if (!vy) v.y = 0; }
    }
    if (!this.fly) { if (this.grounded || this.st === 'attack') { const k = 1 - Math.exp(-12 * dt); if (!(K === 'dustbunny' && this.st === 'idle') || this.grounded && this.t > 0) { v.x += (mx - v.x) * k; v.z += (mz - v.z) * k; } } v.y -= 30 * dt; moveBody(this, dt, g.boxes); }
    const lo = this.room.ox + 0.7, hi = this.room.ox + this.room.w - 0.7; if (p.x < lo) { p.x = lo; this.wall = {}; } if (p.x > hi) { p.x = hi; this.wall = {}; }
    if (this.web > 0 && Math.random() < dt * 8) g.fx.add({ x: p.x + rnd(-0.4, 0.4), y: p.y + rnd(0.1, 0.9), z: p.z + rnd(-0.4, 0.4), color: '#ffffff', size: 0.3, life: 0.4 });
    // touch damage (not while helpless)
    if (this.st !== 'stunned' && this.st !== 'tired' && !this.pull && this.spawnT <= 0 && !g.pl.hidden) { const q = g.pl; if (Math.hypot(pl.x - p.x, pl.z - p.z) < this.r + q.r + 0.05 && pl.y < p.y + this.h && pl.y + q.h > p.y) q.hurt(1, p); }
    this.draw(dt, anim, sp);
  }
  draw(dt, anim, sp) { const R = this.m.root, s = this.s; R.position.copy(this.pos); if (this.pull && !this.sucked) R.position.x += Math.sin(this.g.time * 60) * 0.06; R.rotation.y = this.face; R.scale.setScalar(Math.max(0.01, this.sc)); s.reach = 4.3; s.anim = anim; s.t = this.dur && (anim === 'windup' || anim === 'attack') ? Math.min(1, this.stT / this.dur) : this.stT; s.speed = sp; s.grounded = this.grounded; this.m.update(dt, s); this.m.flash(this.fl); }
}
