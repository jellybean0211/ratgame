// Auto-player used by tools/playthrough.mjs: presses the same buttons a person would, to prove every room can be finished.
import { input } from '../engine/input.js'; import { reachability } from './nav.js'; import { angDiff } from './player.js';
export function stubUI() { const no = () => {}, hud = { show: no, set: no }, touch = {}; const base = { hud, touch, init: no, dialog: async () => {}, results: async () => {}, upgrades: async (l) => l[Math.floor(Math.random() * l.length)].id, card: async () => {}, wipe: async (f) => { await f(); }, ending: () => { window.BOT.ended = true; } }; return new Proxy(base, { get: (o, k) => o[k] ?? no }); }
export class Bot {
  constructor(g, o) { this.g = g; this.o = o; this.out = {}; this.path = null; this.i = 0; this.stuck = 0; this.last = { x: 0, z: 0 }; this.repath = 0; this.n = 0; this.jt = 0; }
  goal() {
    const g = this.g, r = g.room, p = g.pl.pos, near = (l) => l.slice().sort((a, b) => Math.hypot((a.pos || a).x - p.x, (a.pos || a).z - p.z) + Math.abs(((a.pos || a).y || 0) - p.y) * 2 - Math.hypot((b.pos || b).x - p.x, (b.pos || b).z - p.z) - Math.abs(((b.pos || b).y || 0) - p.y) * 2)[0];
    if (r.built) return { x: r.ox + r.w + 2.5, y: 0, z: 0, exit: true }; if (this.o.gold && r.golden) return { x: r.golden.x, y: r.golden.y, z: r.golden.z, ref: r.golden };
    if (r.done) return { x: r.np.x, y: 0, z: r.np.z }; if (r.kind === 'feast') { const f = near(r.ent.foods.filter((q) => q.need)); if (f) return { x: f.x, y: f.y, z: f.z, ref: f }; }
    if (r.kind === 'gnaw') { const w = near(r.ent.wires.filter((q) => q.cut < 1)); if (w) return { ...w.pos, ref: w, stay: true }; }
    if (r.kind === 'clear') { const e = near(r.ent.enemies); if (e) return { x: e.pos.x, y: e.fly ? 0 : e.pos.y, z: e.pos.z, foe: e, ref: e }; return { x: r.ox + r.w / 2, y: 0, z: 0 }; }
    return { x: r.np.x, y: 0, z: r.np.z };
  }
  update(dt) {
    const g = this.g, O = this.out, pl = g.pl, p = pl.pos; for (const k of ['jump', 'gulp', 'action', 'dodge', 'sneak', 'pause']) O[k] = false; O.x = O.z = 0; input.bot = O; this.n++; if (g.mode !== 'play') return;
    if (pl.st === 'grabbed') { if (this.n % 8 === 0) O.jump = true; if (this.n % 8 === 4) O.gulp = true; return; } if (pl.st !== 'move' && pl.st !== 'hurt') { this.path = null; return; }
    if (g.boss && !g.boss.dead) return this.fight(dt);
    const G = this.goal(), r = g.room; if (this.ref !== (G.ref || G.exit || r.done) || !this.path || (this.repath -= dt) <= 0 && pl.grounded) { if (pl.grounded || !this.path) { this.ref = G.ref || G.exit || r.done; this.repath = G.foe ? 0.7 : 2.5; this.route(G); } }
    this.foes(dt, G); if (!this.path) { this.steer(G.x - p.x, G.z - p.z); return; }
    let n = this.path[this.i]; while (n && this.i < this.path.length && Math.hypot(n.x - p.x, n.z - p.z) < 0.36 && Math.abs(n.y - p.y) < 0.5 && pl.grounded) n = this.path[++this.i];
    if (!n) { this.steer(G.x - p.x, G.z - p.z, G.stay ? 0.5 : 0); if (G.y > p.y + 1.1 && pl.grounded) this.jt = 0.3; this.doJump(dt, G); return; }
    // skip ahead along straight flat runs
    const prev = this.path[this.i - 1], dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz), up = n.y - p.y, gap = prev ? Math.hypot(n.x - prev.x, n.z - prev.z) : d; this.steer(dx, dz, 0.1);
    if (pl.grounded && this.jt <= 0 && (up > 0.36 || (gap > 0.8 && d > 0.5))) { this.jt = up > 1.9 || gap > 4 ? 3 : 0.35; } this.doJump(dt, n);
    const mv = Math.hypot(p.x - this.last.x, p.z - this.last.z) + Math.abs(p.y - (this.last.y || 0)); this.sampleT = (this.sampleT || 0) + dt; if (this.sampleT > 0.8) { this.sampleT = 0; if (mv < 0.25 && !G.stay) { this.stuck++; this.path = null; if (this.stuck > 2) { this.jt = 1.5; this.wig = 0.5; } } else this.stuck = 0; this.last = { x: p.x, y: p.y, z: p.z }; } if (this.wig > 0) { this.wig -= dt; O.x = Math.sin(this.n * 0.07); O.z = Math.cos(this.n * 0.05); }
  }
  doJump(dt, n) { const pl = this.g.pl; if (this.jt > 0) { this.jt -= dt; if (pl.grounded && this.air) { this.jt = 0; this.air = false; return; } if (!pl.grounded) this.air = true; const hi = pl.pos.y > n.y + 0.5 && Math.hypot(n.x - pl.pos.x, n.z - pl.pos.z) < 0.6; if (!hi) this.out.jump = pl.grounded || pl.vel.y > 1 ? true : this.n % 6 < 3; if (pl.pos.y < n.y + 0.1 && Math.hypot(n.x - pl.pos.x, n.z - pl.pos.z) < 0.8 && !pl.grounded && n.y - pl.pos.y > 0) { /* rise beside the ledge first */ } } else this.air = false; }
  steer(dx, dz, dead = 0.05) { const d = Math.hypot(dx, dz); if (d < dead) return; const k = Math.min(1, d / 0.45); this.out.x = dx / d * k; this.out.z = dz / d * k; }
  route(G) {
    const g = this.g, r = g.room, p = g.pl.pos, bx = r.boxes.filter((b) => !b.off && b.vx === undefined && !(b.door)).map((b) => ({ min: [b.x0 - r.ox, b.y0, b.z0], max: [b.x1 - r.ox, b.y1, b.z1] })); if (p.x > r.ox + r.w - 0.3) { this.path = null; return; }
    const hz = r.def.hazards || []; for (const h of hz) if (['puddle', 'glue', 'burner', 'steam', 'mousetrap'].includes(h[0])) { /* walk through or hop: handled reactively */ }
    const nav = reachability({ w: r.w, boxes: bx, hazards: hz, start: [p.x - r.ox, p.z], startY: p.y }); const gx = Math.min(G.x - r.ox, r.w - 0.6); let q = nav.pathTo(gx, G.y || 0, G.z, 1.2, 2.4); if (!q) { this.nopath = `${G.x - r.ox},${G.y},${G.z} from ${(p.x - r.ox).toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`; this.path = null; return; } this.path = q.map((n) => ({ x: n.x + r.ox, y: n.y, z: n.z })); if (G.exit) this.path.push({ x: G.x, y: 0, z: 0 }); this.i = Math.min(1, this.path.length - 1); this.nopath = null;
  }
  foes(dt, G) {
    const g = this.g, pl = g.pl, p = pl.pos, O = this.out; let best = null, bd = 5; for (const e of g.targets()) { if (e.human) continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d < bd && Math.abs(e.pos.y - p.y) < 2.4) { bd = d; best = e; } }
    for (const s of g.shocks) { const d = Math.hypot(p.x - s.x, p.z - s.z) - s.r; if (d > 0 && d < 1.8 && pl.grounded) this.jt = 0.35; } if (!best) return; const f = Math.abs(angDiff(pl.face, Math.atan2(best.pos.x - p.x, best.pos.z - p.z)));
    this.lockF = () => { const dx = best.pos.x - p.x, dz = best.pos.z - p.z; const d = Math.hypot(dx, dz) || 1; O.x = dx / d * 0.5; O.z = dz / d * 0.5; }; queueMicrotask(() => {});
    if (pl.full) { if (pl.full.power && this.g.save.beaten % 3 === 0) O.action = this.n % 4 === 0; else if (f < 0.4) O.gulp = this.n % 4 === 0; else this.over = 0.1; } else if (pl.power) { if (bd < 3.4 && f < 0.6 || pl.power === 'lash' && bd < 3.4) O.gulp = pl.power === 'ember' ? true : this.n % 3 === 0; } else if (bd < 4.6 && best.pos.y - p.y < 1.8 && (f < 0.5 || pl.inh)) O.gulp = true;
    if (G.foe || pl.inh) this.lockF();
  }
  fight(dt) {
    const g = this.g, pl = g.pl, p = pl.pos, O = this.out, b = g.boss, r = g.room; const bx = b.pos.x - p.x, bz = b.pos.z - p.z, bd = Math.hypot(bx, bz) || 1, face = (x, z) => { const d = Math.hypot(x, z) || 1; O.x = x / d * 0.6; O.z = z / d * 0.6; }; let dodge = null;
    for (const s of g.shocks) { const d = Math.hypot(p.x - s.x, p.z - s.z) - s.r; if (d > -0.2 && d < 1.7 && pl.grounded) O.jump = true; } for (const l of g.lobs) if (Math.hypot(p.x - l.to.x, p.z - l.to.z) < l.r + 0.8) dodge = { x: p.x - l.to.x || 0.5, z: p.z - l.to.z || 1 };
    if (b.st === 'windup' || b.st === 'strike') { const a = b.atk, u = b.stT / b.dur; if (a === 'slam' && Math.hypot(p.x - b.tgt.x, p.z - b.tgt.z) < 3) dodge = { x: p.x - b.tgt.x || 1, z: p.z - b.tgt.z || 1 }; if (a === 'sweep' && bd < 7) { dodge = { x: -bx, z: -bz }; } if (a === 'stomp' && bd < 3.4) dodge = { x: -bx, z: -bz }; if (a === 'spray' && bd < 8) dodge = { x: -bz, z: bx }; if (a === 'charge' && (u > 0.6 || b.st === 'strike') && bd < 12) dodge = { x: -bz, z: bx }; if (dodge && b.st === 'strike' && (a === 'charge' || a === 'sweep') && bd < 3.5) O.dodge = true; }
    if (dodge) { if (p.x < r.ox + 1.5) dodge.x = 3; if (p.x > r.ox + r.w - 1.5) dodge.x = -3; if (Math.abs(p.z) > 6.5) dodge.z = -Math.sign(p.z) * 3; this.steer(dodge.x, dodge.z); return; }
    if (pl.full) { if (bd > 11) this.steer(bx, bz); else { face(bx, bz); if (Math.abs(angDiff(pl.face, Math.atan2(bx, bz))) < 0.25) O.gulp = this.n % 4 === 0; } return; } if (pl.power) { const R = { rush: 6, lash: 3.6, web: 9, sting: 9, ember: 4, stink: 8 }[pl.power]; if (bd > R) this.steer(bx, bz); else { face(bx, bz); O.gulp = pl.power === 'ember' || pl.power === 'sting' || this.n % 3 === 0; } return; }
    let t = null, td = 1e9; for (const e of g.gulpables()) { const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z) + (e.pos.y > p.y + 1.5 ? 30 : 0); if (d < td) { td = d; t = e; } } if (t && td < 30) { const x = t.pos.x - p.x, z = t.pos.z - p.z; if (td > 3.8) this.steer(x, z); else { face(x, z); if (Math.abs(angDiff(pl.face, Math.atan2(x, z))) < 0.5 || pl.inh) O.gulp = true; if (td < 1.2 && !pl.inh) this.steer(-x, -z); } } else if (bd < 9) this.steer(-bx, -bz); else { this.steer(r.ox + r.w / 2 - p.x, 2 - p.z); }
    if (this.wallT === undefined) this.wallT = 0; if (pl.wall && pl.grounded) { this.wallT += dt; if (this.wallT > 0.3) O.jump = this.n % 30 < 15; } else this.wallT = 0;
  }
}
export async function runBot(g, q) {
  const B = window.BOT = { log: [], done: false, rooms: 0 }, from = +(q.get('from') || 1), to = +(q.get('to') || 20), only = +(q.get('room') || 0), limit = +(q.get('limit') || 110), god = q.get('god') === '1'; g.fast = true; g.god = god; g.bot = new Bot(g, { gold: q.get('gold') === '1' }); g.save.up = {}; g.save.gold = {}; g.settings.assist = q.get('assist') === '1';
  const start = async (h, r) => { g.save.house = h; g.save.room = r; g.pl.refresh(true); g.epoch = (g.epoch || 0) + 1; g.waits.length = 0; await g.loadHouse(h, r); }; const S = +(q.get('steps') || 240);
  try { await start(from, only ? only - 1 : 0); let cur = `${from}-${g.room.i}`, t = 0, c0 = g.save.caught, h0 = g.stats.hits;
    for (;;) {
      for (let i = 0; i < S; i++) { g.step(1 / 60); if (g.mode === 'play') t += 1 / 60; await null; } await new Promise((r) => setTimeout(r, 0)); if (Number.isNaN(g.pl.pos.x)) throw new Error('NaN position in ' + cur); if (B.ended) { B.log.push(`${cur} ENDING after ${t.toFixed(0)}s`); break; }
      const now = `${g.house.id}-${g.room.i}`; if (now !== cur) { B.rooms++; B.log.push(`${cur} ok ${t.toFixed(0)}s caught ${g.save.caught - c0} hits ${Math.max(0, g.stats.hits - h0)}`); cur = now; t = 0; c0 = g.save.caught; h0 = g.stats.hits; if (g.house.id > to || (only && B.rooms)) break; }
      if (t > limit) { const p = g.pl.pos, r = g.room; B.log.push(`${cur} STUCK "${r.def.name}" ${r.kind} have ${r.have}/${r.need} done ${r.done} at ${(p.x - r.ox).toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} caught ${g.save.caught - c0} boss ${g.boss ? g.boss.hp.toFixed(1) + '/' + g.boss.max : ''} nopath ${g.bot.nopath} foes ${r.ent.enemies.map((e) => e.kind + '@' + (e.pos.x - r.ox).toFixed(0) + ',' + e.pos.y.toFixed(0)).join(' ')}`); B.stuck = (B.stuck || 0) + 1; let h = g.house.id, i = r.i + 1; if (i > 4) { i = 0; h++; } if (h > to || only) break; await start(h, i); g.bot.path = null; cur = `${h}-${i}`; t = 0; c0 = g.save.caught; h0 = 0; }
    } } catch (e) { B.log.push('CRASH ' + (e.stack || e)); B.crash = true; } B.done = true;
}
