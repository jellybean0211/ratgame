// Pip: movement, gulp/spit/swallow, copy powers, dodge, float, getting grabbed.
import * as THREE from 'three';
import { moveBody, groundBelow, lineClear } from '../engine/physics.js';
import { input } from '../engine/input.js'; import { POWERS } from '../data/houses.js'; import { audio } from '../audio/audio.js'; import { createCan } from '../world/can.js';
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const MANTLE = { mantle: 0.5 };
export class Player {
  constructor(g, model) {
    this.g = g; this.m = model; this.pos = new THREE.Vector3(2, 0, 0); this.vel = new THREE.Vector3(); this.r = 0.36; this.h = 0.95; this.grounded = true; this.face = Math.PI / 2; this.st = 'move'; this.t = 0; this.anim = 'idle'; this.animT = 0;
    this.power = null; this.full = null; this.puff = 0; this.puffed = false; this.flaps = 0; this.coyote = 0; this.buf = 0; this.inv = 0; this.cool = 0; this.webbed = 0; this.slow = 0; this.combo = 0; this.comboT = 0; this.maxHp = 5; this.hp = 5; this.inh = 0; this.mouth = new THREE.Vector3(); this.tng = new THREE.Vector3(); this.idle = 0; this.s = {}; this.dodgeCd = 0; this.stepT = 0;
  }
  up(k) { return this.g.save.up[k] || 0; }
  refresh(heal) { this.maxHp = 5 + this.up('heart') + (this.g.settings.assist ? 3 : 0) + (this.g.house && this.g.room && this.g.tries > 3 ? 1 : 0); this.hp = heal ? this.maxHp : Math.min(this.hp, this.maxHp); }
  reset(x, z, keep) { this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.st = 'move'; this.t = 0; this.face = Math.PI / 2; this.full = null; this.puffed = false; this.inv = 1; this.grounded = true; this.webbed = this.slow = 0; this.rush = 0; this.popCan(true); this.stopGulp(); this.stopEmber(); if (!keep) this.setPower(null, true); this.anim = 'idle'; this.m.root.visible = true; this.caughtBy = null; }
  fwd(d = 1) { return { x: Math.sin(this.face) * d, z: Math.cos(this.face) * d }; }
  play(a, t = 0.35) { this.anim1 = a; this.animD = t; this.animT = 0; }
  setPower(p, quiet) { if (this.power === p) return; this.power = p; this.pwHits = 0; this.m.setPower(p); this.g.stamp?.(); this.stopEmber(); if (!quiet) audio.sfx(p ? 'power_get' : 'power_lose'); }

  // --- damage & capture ---
  hurt(dmg, from, o = {}) {
    if (this.st === 'cut' || this.st === 'grabbed' || this.st === 'dead' || this.g.god) return false;
    if (this.dodgeT > 0) { if (this.dodgeT > 0.1 && !this.perfect) { this.perfect = true; this.g.slowmo(0.45, 0.3); this.g.fx.ringPop(this.pos, '#9be7ff', 5); this.g.ui.toast('Nice dodge!', 'good'); audio.sfx('dodge', { pitch: 1.5 }); this.inv = 0.6; } return false; }
    if (this.inv > 0 || this.rush > 0) return false; if (this.can) { this.popCan(); this.inv = 1.2; this.g.hitstop(0.05); audio.sfx('hit'); return true; }
    this.hp -= dmg; this.inv = this.blinkT = 1.25; this.stopGulp(); this.stopEmber(); this.puffed = false; this.g.stats.hits++;
    const dx = from ? this.pos.x - from.x : -Math.sin(this.face), dz = from ? this.pos.z - from.z : 0, d = Math.hypot(dx, dz) || 1, kb = o.kb ?? 7; this.vel.set(dx / d * kb, 7, dz / d * kb); this.grounded = false; this.st = 'hurt'; this.t = 0.32;
    this.g.cam.shake = Math.max(this.g.cam.shake, 0.6); this.g.hitstop(0.07); this.g.fx.stars(this.pos, 6, ['#ff6b5e', '#ffd3a8']); audio.sfx('hurt'); this.g.flashRed = 1; if (o.web) this.webbed = 1.4; if (this.power && ++this.pwHits >= 2 && this.hp > 0) { this.g.ui.toast('Power knocked loose! Gulp it back', 'warn'); this.dropPower(); }
    if (this.hp <= 0) { this.hp = 0; this.g.caught('faint'); } return true;
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); audio.sfx('heart'); this.g.fx.burst(this.pos, 6, { kind: 'heart', color: ['#ff5d73', '#ffb3c0'], speed: 2.5, up: 1.6, size: 0.5, life: 0.9 }); }
  grabbed(by) { if (this.can) { this.popCan(); this.inv = 1; return false; } if (this.st === 'grabbed' || this.st === 'cut' || this.inv > 0 || this.dodgeT > 0 || this.g.god) return false; this.stopGulp(); this.stopEmber(); this.puffed = false; this.st = 'grabbed'; this.caughtBy = by; this.wrig = 0.12; this.t = this.g.settings.assist ? 5.5 : 4; audio.sfx('grab'); this.g.stats.grabs++; this.g.cam.shake = 0.7; return true; }
  escape() { const by = this.caughtBy; this.caughtBy = null; this.st = 'move'; this.inv = this.blinkT = 1.6; const f = by.fwdPos ? by.fwdPos(1.8) : by.pos; this.pos.set(clamp(f.x, this.g.room.ox + 0.8, this.g.room.ox + this.g.room.w - 0.8), Math.min(this.pos.y, 4), clamp(f.z, -7, 7)); this.vel.set(0, 6, 3); this.hp = Math.max(1, this.hp - 1); this.g.ui.wriggle(null); by.stun(2.6); audio.sfx('escape'); this.g.fx.stars(this.pos, 12); }

  // --- soup can disguise ---
  wearCan() { this.stopGulp(); this.full = null; this.stopEmber(); this.can = 1; this.canM ||= createCan(); this.g.scene.add(this.canM); this.still = 0; this.g.fx.ringPop(this.pos, '#ffe27a', 6); audio.sfx('power_get', { pitch: 0.8 }); this.g.ui.banner('Canned!', 'good'); this.g.ui.tip('Stand still and humans see only a can. [J] rolls. [K] pops out.', 5); }
  popCan(quiet) { this.hidden = false; if (!this.can) return; this.can = 0; this.canroll = 0; this.g.scene.remove(this.canM); if (!quiet) { audio.sfx('box_break', { pitch: 1.4 }); this.vel.y = 9; this.grounded = false; this.g.fx.burst(this.pos, 12, { color: ['#d8402f', '#fff1d2', '#d5dade'], kind: 'leaf', speed: 6, g: 16, size: 0.4, life: 0.7 }); this.g.dropCan(this.pos); } }

  // --- gulping ---
  startGulp() { this.inh = 0.001; this.got = []; audio.sfx('gulp_start'); audio.sfx('gulp_loop_on'); }
  stopGulp() { if (!this.inh) return; this.inh = 0; audio.sfx('gulp_loop_off'); if (this.got.length) { const pw = this.got.filter(Boolean); this.full = { n: Math.min(3, this.got.length), power: pw.length ? pw[pw.length - 1] : null }; this.got = []; this.play('full', 0.2); this.needRel = true; if (!this.g.save.taught) { this.g.save.taught = true; this.g.ui.tip('Cheeks full! [J] spits it like a star.', 5); this.g.room.tipOk = this.g.time + 3; } else if (this.full.power && !this.g.save.taught2) { this.g.save.taught2 = true; this.g.ui.tip('That one has a power. [K] swallows it to copy it.', 5); this.g.room.tipOk = this.g.time + 3; } } for (const e of this.g.gulpables()) if (e.pull) { e.pull = 0; e.dropped?.(); } }
  doGulp(dt) {
    const g = this.g; this.inh = Math.min(1, this.inh + dt * 5); this.inhT = (this.inhT || 0) + dt; const R = 5 + this.up('gulp') * 0.9, m = this.mouth;
    const f = this.fwd();
    for (const e of g.gulpables()) {
      if (e.dead) continue; const c = { x: e.pos.x, y: e.pos.y + (e.h || 0.8) * 0.5, z: e.pos.z }, dx = c.x - m.x, dz = c.z - m.z, dy = c.y - m.y, d = Math.hypot(dx, dz), ang = Math.abs(angDiff(this.face, Math.atan2(dx, dz)));
      const inside = d < R && (ang < 0.62 || d < 1.1) && dy < 2.7 + (e.pull ? 1.5 : 0) && dy > -1.6 - (e.pull ? 1.5 : 0) && (e.pull || lineClear(m, c, g.boxes.filter((b) => b.ref !== e)));
      if (!inside) { if (e.pull) { e.pull = 0; e.dropped?.(); } continue; }
      if (!e.pull) e.pull = 0.0001; e.pull += dt; if (e.pull < (e.resist || 0)) { e.shakeT = 1; continue; }
      if (!e.sucked) { e.sucked = true; e.onSuck?.(); } const sp = (4 + (e.pull - (e.resist || 0)) * 22) * dt, q = Math.hypot(dx, dy, dz) || 1; e.pos.x -= dx / q * Math.min(sp, q); e.pos.y -= dy / q * Math.min(sp, q); e.pos.z -= dz / q * Math.min(sp, q); e.vel?.set(0, 0, 0);
      if (q < 0.75) { e.eaten = true; e.dead = true; e.onEaten?.(); if (e.can) return this.wearCan(); this.got.push(e.power || null); g.fx.burst(m, 6, { kind: 'star', color: ['#fff', '#ffe27a'], speed: 3, size: 0.4 }); audio.sfx('gulp_catch', { pitch: 1 + this.got.length * 0.12 }); g.cam.shake = Math.max(g.cam.shake, 0.25); this.gotT = 0.28; }
    }
    if (Math.random() < dt * 60) { const a = (Math.random() - 0.5) * 1.1, d = R * (0.6 + Math.random() * 0.4), an = this.face + a; g.fx.add({ x: m.x + Math.sin(an) * d, y: m.y + (Math.random() - 0.4) * 1.6, z: m.z + Math.cos(an) * d, color: ['#ffffff', '#cfeeff', '#fff2c4'][Math.random() * 3 | 0], a: 0.75, size: 0.34, size1: 0.1, life: 0.32, to: m, drag: 0 }); }
    if (this.got.length) { this.gotT -= dt; if (this.gotT <= 0 && ![...g.gulpables()].some((e) => e.sucked && !e.dead)) this.stopGulp(); }
  }
  spit() { const f = this.fwd(), n = this.full.n; this.g.spawnShot({ kind: 'star', pos: { x: this.pos.x + f.x * 0.7, y: this.pos.y + 0.5, z: this.pos.z + f.z * 0.7 }, dir: this.aim(f, 13), speed: 19, dmg: n + this.up('star') * 0.5, pierce: n > 1, r: 0.45 + n * 0.12, life: 1.1, size: 0.7 + n * 0.25 }); this.full = null; this.play('spit', 0.3); audio.sfx('spit'); this.vel.x -= f.x * 3; this.vel.z -= f.z * 3; this.g.cam.shake = Math.max(this.g.cam.shake, 0.3 + n * 0.1); this.g.fx.burst(this.mouth, 8, { color: '#fff', speed: 4, size: 0.4 }); }
  /** gentle aim assist */
  aim(f, range) { let best = null, bs = 0.55; for (const t of this.g.targets()) { const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d > range || d < 0.1) continue; const a = Math.abs(angDiff(this.face, Math.atan2(dx, dz))) + d * 0.012; if (a < bs) { bs = a; best = { d, x: dx / d, z: dz / d, y: clamp((t.pos.y + Math.min(t.h * 0.5, 1.6) - this.pos.y - 0.5) / d, -0.5, 0.6) }; } } return best || { ...f, y: 0 }; }
  swallow() { const p = this.full.power; this.full = null; this.play('swallow', 0.5); audio.sfx('swallow'); if (p) { this.setPower(p); this.g.hitstop(0.12); this.g.ui.banner(POWERS[p].name, 'power'); this.g.ui.tip(this.g.save.taught3 ? POWERS[p].blurb : POWERS[p].blurb + ' [J] uses it. [K] drops it.', 4.5); this.g.save.taught3 = true; this.g.room.tipOk = this.g.time + 3; this.g.fx.ringPop(this.pos, POWERS[p].color, 6); this.g.fx.stars(this.pos, 14, [POWERS[p].color, '#fff']); this.inv = Math.max(this.inv, 0.8); } else { this.g.addCheese(3); this.g.fx.burst(this.pos, 5, { kind: 'spark', color: '#ffe27a' }); } }
  dropPower() { const p = this.power, f = this.fwd(); this.setPower(null); this.g.dropPower(p, { x: this.pos.x - f.x * 0.6, y: this.pos.y + 0.8, z: this.pos.z - f.z * 0.6 }, f); }

  // --- powers ---
  attack(dt) {
    const g = this.g, P = this.power, f = this.fwd(), pw = 1 + this.up('power') * 0.35, tap = input.pressed.gulp, hold = input.held.gulp;
    if (P === 'ember') { if (hold && !this.webbed) { if (!this.ember) { this.ember = true; audio.sfx('ember_on'); } this.play('attack_ember', 0.15); this.tick = (this.tick || 0) - dt; const m = this.mouth; for (let i = 0; i < 2; i++) { const a = this.face + (Math.random() - 0.5) * 0.7, s = 9 + Math.random() * 4; g.fx.add({ x: m.x, y: m.y, z: m.z, vx: Math.sin(a) * s, vy: Math.random() * 1.6, vz: Math.cos(a) * s, color: ['#ffec8a', '#ff9d2e', '#ff4d1f'][Math.random() * 3 | 0], size: 0.35, size1: 1.0, life: 0.42, drag: 2.2, a: 0.85 }); } if (this.tick <= 0) { this.tick = 0.13; this.zone(4.3, 0.5, 0.2 * pw, 'ember', 0); } } else this.stopEmber(); return; }
    if (this.cool > 0) return;
    if (P === 'sting' && hold) { this.cool = 0.19; this.play('attack_sting', 0.16); audio.sfx('sting'); g.spawnShot({ kind: 'dart', pos: { x: this.pos.x + f.x * 0.6, y: this.pos.y + 0.6, z: this.pos.z + f.z * 0.6 }, dir: this.aim(f, 12), speed: 22, dmg: 0.3 * pw, r: 0.35, life: 0.65, homing: 5 }); if (!this.grounded) this.vel.y = Math.max(this.vel.y, -1); return; }
    if (!tap) return;
    if (P === 'rush') { this.rush = 0.5; this.cool = 0.95; this.rushHits = new Set(); this.rushD = pw; audio.sfx('rush'); this.puffed = false; g.fx.dust(this.pos, 8); }
    else if (P === 'lash') { this.cool = 0.42; this.play('attack_lash', 0.36); audio.sfx('lash'); this.zone(3.7, Math.PI, 1 * pw, 'lash', 5); const r = 3.5; for (let i = 0; i < 16; i++) { const a = this.face + i / 16 * TAU; g.fx.add({ x: this.pos.x + Math.sin(a) * r, y: this.pos.y + 0.55, z: this.pos.z + Math.cos(a) * r, vx: Math.cos(a) * 3, vz: -Math.sin(a) * 3, color: i % 2 ? '#ff8fa8' : '#b7f08c', size: 0.5, life: 0.26 }); } g.fx.ringPop(this.pos, '#b7f08c', 7); }
    else if (P === 'web') { this.cool = 0.42; this.play('attack_web', 0.28); audio.sfx('web'); g.spawnShot({ kind: 'web', pos: { x: this.pos.x + f.x * 0.6, y: this.pos.y + 0.6, z: this.pos.z + f.z * 0.6 }, dir: this.aim(f, 13), speed: 17, dmg: 0.6 * pw, r: 0.5, life: 0.9 }); }
    else if (P === 'stink') { this.cool = 0.85; this.play('attack_stink', 0.35); audio.sfx('stink'); const a = this.aim(f, 9.5), vh = clamp((a.d ?? 7) / 0.97, 1.5, 10); g.spawnShot({ kind: 'stink', pos: { x: this.pos.x, y: this.pos.y + 1, z: this.pos.z }, dir: { x: a.x * vh, y: 5.7, z: a.z * vh }, speed: Math.hypot(vh, 5.7), grav: 20, dmg: 1 * pw, r: 0.4, life: 2, cloud: 0.5 * pw }); }
  }
  stopEmber() { if (this.ember) { this.ember = false; audio.sfx('ember_off'); } }
  /** melee sector */
  zone(R, half, dmg, src, kb) { let n = 0; for (const t of [...this.g.targets(), ...this.g.smashables()]) { const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz) - (t.r || 0.4); if (d > R || t.pos.y > this.pos.y + 2.2 || t.pos.y + (t.h || 1) < this.pos.y - 1) continue; if (half < 3 && Math.abs(angDiff(this.face, Math.atan2(dx, dz))) > half && d > 0.6) continue; if (t.hit(dmg, src, this.pos)) n++; } return n; }

  update(dt) {
    const g = this.g, p = this.pos, v = this.vel, I = input; this.t -= dt; this.inv = Math.max(0, this.inv - dt); this.cool = Math.max(0, this.cool - dt); this.dodgeCd = Math.max(0, this.dodgeCd - dt); this.webbed = Math.max(0, this.webbed - dt); this.comboT -= dt; if (this.comboT < 0) this.combo = 0; if (this.anim1) { this.animT += dt; if (this.animT > this.animD) this.anim1 = null; } if (!I.held.gulp) this.needRel = false;
    if (this.st === 'grabbed') return this.updGrabbed(dt);
    let ix = I.x, iz = I.z; if (this.st !== 'move') ix = iz = 0; const mag = Math.hypot(ix, iz), sneak = I.held.sneak && this.grounded && this.st === 'move'; this.sneaking = sneak;
    if (this.st === 'hurt' && this.t <= 0) this.st = 'move';
    // dodge
    if (this.dodgeT > 0) { this.dodgeT -= dt; const k = 14.5; v.x = this.dd.x * k; v.z = this.dd.z * k; if (Math.random() < dt * 40) g.fx.dust(p, 1); if (this.dodgeT <= 0) { v.x *= 0.5; v.z *= 0.5; } }
    else if (this.st === 'move' && I.pressed.dodge && this.dodgeCd <= 0 && !this.rush) { const f = mag > 0.2 ? { x: ix / mag, z: iz / mag } : this.fwd(); this.dd = f; this.face = Math.atan2(f.x, f.z); this.dodgeT = this.dodgeMax = 0.3 + this.up('dodge') * 0.06; this.dodgeCd = 0.62; this.perfect = false; this.webbed = 0; this.stopGulp(); this.stopEmber(); this.puffed = false; if (!this.grounded) v.y = Math.max(v.y, 1.5); audio.sfx('dodge'); g.fx.dust(p, 5); }
    // horizontal
    let top = (7.4 + this.up('paws') * 0.55) * (sneak ? 0.42 : 1) * (this.inh ? 0.4 : 1) * (this.full ? 0.82 : 1) * (this.can ? 0.72 : 1) * (this.puffed ? 0.74 : 1) * (this.ember ? 0.6 : 1) * (this.slow > 0 ? 0.38 : 1) * (this.webbed ? 0.35 : 1); this.slow = Math.max(0, this.slow - dt);
    if (this.rush > 0) { this.rush -= dt; const f = this.fwd(17.5); if (mag > 0.3) this.face += clamp(angDiff(this.face, Math.atan2(ix, iz)), -2.2 * dt, 2.2 * dt); v.x = f.x; v.z = f.z; if (!this.grounded) v.y = Math.max(v.y, -1.5); if (!this.can) this.play('attack_rush', 0.05); if (Math.random() < dt * 50) g.fx.add({ x: p.x, y: p.y + 0.4, z: p.z, color: '#ffcf8f', size: 0.6, life: 0.3 }); for (const t of [...g.targets(), ...g.smashables()]) if (!this.rushHits.has(t) && Math.hypot(t.pos.x - p.x, t.pos.z - p.z) < 1 + (t.r || 0.4) && Math.abs(t.pos.y - p.y) < 1.4) { this.rushHits.add(t); if (t.hit(1.2 * this.rushD, 'rush', p)) { g.cam.shake = 0.5; g.hitstop(0.05); if ((t.r || 0) > 0.8) { this.rush = 0; v.x *= -0.5; v.z *= -0.5; v.y = 7; this.grounded = false; this.inv = Math.max(this.inv, 0.25); } } } if (this.wall && this.rush > 0 && !this.wall.ref?.hit) { this.rush = 0; v.y = 5; v.x = -f.x * 0.3; v.z = -f.z * 0.3; g.cam.shake = 0.4; } if (this.rush <= 0) this.rush = 0; }
    else if (!(this.dodgeT > 0)) {
      const acc = this.st === 'hurt' ? 2 : this.grounded ? 14 : 8; v.x = damp(v.x, ix * top, acc, dt); v.z = damp(v.z, iz * top, acc, dt);
      if (mag > 0.15 && this.st === 'move') { const want = Math.atan2(ix, iz), rate = this.inh || this.ember ? 5 : 16; this.face += angDiff(this.face, want) * (1 - Math.exp(-rate * dt)); }
    }
    // jump / float
    this.coyote = this.grounded ? 0.1 : this.coyote - dt; this.buf = I.pressed.jump ? 0.13 : this.buf - dt;
    if (this.st === 'move' && !(this.dodgeT > 0)) {
      if (this.buf > 0 && this.coyote > 0 && !(this.puffed)) { v.y = 12.7; this.grounded = false; this.coyote = 0; this.buf = 0; this.jumping = true; this.flaps = 3 + this.up('lungs'); audio.sfx('jump'); g.fx.dust(p, 4); this.flapT = 0.22; if (this.rush) this.rush = 0; }
      else if (!this.grounded && !this.full && !this.can && !this.inh && (I.pressed.jump || (this.puffed && I.held.jump)) && this.flapT <= 0) {
        if (this.flaps > 0) { if (!this.puffed) { this.puffed = true; this.stopEmber(); } this.flaps--; v.y = 5.3; this.flapT = 0.3; this.buf = 0; audio.sfx('puff', { pitch: 1 + (3 - this.flaps) * 0.06 }); g.fx.burst(p, 3, { color: '#fff', speed: 1.5, up: -0.5, dy: 0, size: 0.35, a: 0.6 }); }
      }
      if (this.jumping && !I.held.jump && v.y > 5 && !this.puffed) { v.y = 5; } if (v.y <= 0) this.jumping = false;
    }
    this.flapT = (this.flapT || 0) - dt;
    const grav = this.puffed ? (v.y > 0 ? 17 : 11) : v.y > 0 ? 30 : 36; v.y -= grav * dt; v.y = Math.max(v.y, this.puffed ? (this.flaps > 0 ? -3 : -4.2) : -20);
    const fan = (this.puffed || I.held.jump) && g.fanAt(p); if (fan && p.y < fan) { v.y = Math.min(8, v.y + (this.puffed ? 48 : 34) * dt); if (this.flaps < 3) this.flaps = 3; }
    // ride platforms
    const gr = this.ground; if (this.grounded && gr?.vx !== undefined) { p.x += gr.vx * dt; p.y += Math.max(0, gr.vy) * dt; p.z += gr.vz * dt; }
    const air = !this.grounded, vy0 = v.y; moveBody(this, dt, g.boxes, MANTLE); if (p.y > 9.8) { p.y = 9.8; v.y = Math.min(v.y, 0); } if (this.bonk) { this.bonk = false; }
    if (this.grounded && gr && this.ground === gr && gr.vy < 0) p.y = gr.y1;
    if (air && this.grounded) { this.flaps = 3 + this.up('lungs'); if (vy0 < -7) { audio.sfx('land'); g.fx.dust(p, 5); this.landT = 0.14; } this.puffed = false; }
    this.puff = damp(this.puff, this.puffed ? 1 : 0, 14, dt);
    // actions
    this.m.mouth.getWorldPosition(this.mouth); if (Math.hypot(this.mouth.x - p.x, this.mouth.z - p.z) > 1.5) { const f = this.fwd(0.45); this.mouth.set(p.x + f.x, p.y + 0.5, p.z + f.z); }
    if (this.st === 'move' && !(this.dodgeT > 0)) {
      if (this.puffed && (I.pressed.gulp || I.pressed.action)) { this.puffed = false; const f = this.fwd(); g.spawnShot({ kind: 'air', pos: { ...this.mouth }, dir: { ...f, y: 0 }, speed: 13, dmg: 0.5, r: 0.45, life: 0.28 }); audio.sfx('spit', { pitch: 1.5, vol: 0.5 }); this.needRel = true; }
      else if (this.can) { if (I.pressed.gulp && this.cool <= 0) { this.rush = 0.65; this.cool = 0.95; this.rushHits = new Set(); this.rushD = 1; audio.sfx('rush', { pitch: 0.7 }); } else if (I.pressed.action) this.popCan(); }
      else if (I.pressed.action && g.canNear(p)) g.canNear(p).take();
      else if (this.full) { if (I.pressed.gulp) { this.spit(); this.needRel = true; } else if (I.pressed.action) this.swallow(); }
      else if (this.power) { if (I.pressed.action && !this.rush) this.dropPower(); else if (!this.needRel) this.attack(dt); }
      else if (I.held.gulp && !this.needRel && this.animT >= 0) { if (!this.inh) this.startGulp(); this.doGulp(dt); } else this.stopGulp();
    } else if (this.st !== 'cut') { this.stopGulp(); this.stopEmber(); }
    const sp = Math.hypot(v.x, v.z); if (this.grounded && sp > 3 && !sneak) { this.stepT -= dt * sp; if (this.stepT < 0) { this.stepT = 2.4; g.fx.dust(p, 1); } } this.noise = this.inh || this.ember ? 1 : sneak ? 0.12 : clamp(sp / 7.4, 0, 1) * 0.8;
    this.idle = sp > 0.3 || !this.grounded || I.held.gulp ? 0 : this.idle + dt;
    this.still = sp < 0.6 && this.grounded ? (this.still || 0) + dt : 0; this.hidden = !!this.can && this.still > 0.3; this.pose(dt, sp);
  }
  updGrabbed(dt) {
    const g = this.g, I = input, by = this.caughtBy; if (by.dead) { this.st = 'move'; return; } by.m.hand.getWorldPosition(this.pos); this.pos.y = Math.max(0, this.pos.y - (this.m.gripY || 1)); this.vel.set(0, 0, 0);
    let mash = 0; for (const b of ['jump', 'gulp', 'action', 'dodge']) mash += I.pressed[b] ? 1 : 0; const sx = Math.sign(Math.round(I.x)); if (sx && sx !== this.lastSx) { mash += 0.7; this.lastSx = sx; }
    if (mash) { this.wrig += mash * (0.085 + this.up('wriggle') * 0.03 + (g.settings.assist ? 0.05 : 0)); audio.sfx('wriggle', { pitch: 1 + this.wrig * 0.5 }); this.wob = 1; } this.wrig = Math.max(0, this.wrig - dt * 0.16); this.wob = Math.max(0, (this.wob || 0) - dt * 5); g.ui.wriggle(this.wrig);
    this.m.root.position.copy(this.pos); this.m.root.position.x += Math.sin(g.time * 50) * 0.12 * this.wob; this.m.root.rotation.y = by.face; this.s.anim = 'caught'; this.s.t = (this.s.t || 0) + dt; this.s.speed = 0; this.s.inhale = 0; this.s.full = false; this.s.puff = 0; this.s.grounded = false; this.s.vy = 0; this.m.update(dt, this.s);
    if (this.wrig >= 1) this.escape(); else if (this.t <= 0) { g.ui.wriggle(null); g.caught('caught'); }
  }
  pose(dt, sp) {
    const s = this.s, R = this.m.root; R.position.copy(this.pos); R.rotation.y = this.face - Math.sin(this.face) * 0.28 * (this.inh || this.anim1 ? 0.3 : 1); this.blinkT = Math.max(0, (this.blinkT || 0) - dt); const blink = this.blinkT > 0 && this.inv > 0 && this.st !== 'cut' && !(this.dodgeT > 0); R.visible = !blink || (this.g.time * 14 | 0) % 2 === 0 || this.inv < 0.05;
    let a = this.grounded ? (sp > 0.6 ? 'run' : 'idle') : this.puffed ? 'puff' : this.vel.y > 0 ? 'jump' : 'fall', t = this.g.time;
    if (this.idle > 14) a = 'sleep'; if (this.full && this.grounded) a = sp > 0.6 ? 'run' : 'full'; if (this.inh) { a = 'inhale'; t = this.inhT; } this.m.tongueTo(this.anim1 === 'attack_lash' ? this.tng.set(this.pos.x + Math.sin(this.face + this.animT / this.animD * TAU) * 3.5, this.pos.y + 0.5, this.pos.z + Math.cos(this.face + this.animT / this.animD * TAU) * 3.5) : null); if (this.anim1) { a = this.anim1; t = Math.min(1, this.animT / this.animD); } if (this.dodgeT > 0) { a = 'dodge'; t = 1 - this.dodgeT / this.dodgeMax; } if (this.st === 'hurt') { a = 'hurt'; t = 1 - this.t / 0.32; } if (this.st === 'cut' && this.cutAnim) { a = this.cutAnim; t = (this.cutT = (this.cutT || 0) + dt); if (a === 'nest') t = Math.min(1, t / 1.6); }
    s.anim = a; s.t = t; s.speed = clamp(sp / 7.4, 0, 1.2); s.vy = this.vel.y; s.grounded = this.grounded; s.inhale = this.inh; s.full = !!this.full; s.puff = this.puff; s.hurt = this.st === 'hurt'; s.sneak = this.sneaking;
    if (this.can) { const C = this.canM, roll = this.rush > 0; this.duck = damp(this.duck || 0, this.hidden ? 1 : 0, 12, dt); C.rotation.order = 'YXZ'; if (roll) { this.spin = (this.spin || 0) + dt * 26; C.position.set(this.pos.x - Math.cos(this.face) * 0.55, this.pos.y + 0.6, this.pos.z + Math.sin(this.face) * 0.55); C.rotation.set(this.spin, this.face, -Math.PI / 2); R.visible = false; } else { const w = Math.sin(this.g.time * 15) * Math.min(1, sp / 5); C.rotation.set(Math.abs(w) * 0.08, this.face, w * 0.13); C.position.copy(this.pos); C.position.y += Math.abs(w) * 0.12; R.position.y += 0.66 - this.duck * 0.86; R.scale.setScalar(0.86); s.anim = this.grounded ? 'idle' : 'jump'; } } else if (R.scale.x !== 1) R.scale.setScalar(1);
    this.m.update(dt, s); this.m.flash(this.st === 'hurt' ? 0.5 : 0);
  }
  shadowY() { return groundBelow(this.pos.x, this.pos.y, this.pos.z, this.g.boxes, 0.15); }
}
