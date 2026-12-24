// Crumb Street sound: 100% WebAudio synthesis, silent no-op where there is no AudioContext.
//   audio.init()                       on the first gesture (safe to call again; ui.js also does it)
//   audio.music(track, {intensity})    title act1 act2 act3 act4 stealth boss finalboss victory ending nest, or null to fade out.
//                                      Same track again = only the intensity changes: 0..1 fades in the "spotted" players (drums, brass, tremolo).
//   audio.sfx(name, {vol, pitch, pan}) unknown names are ignored. pan -1..1. Rapid repeats of one name are thinned out.
//   audio.setVolume({music, sfx})      0..1    audio.mute(bool)    audio.duck(secs = 0.9, to = 0.35)
// SFX: jump land puff gulp_start gulp_loop_on gulp_loop_off gulp_catch spit swallow power_get power_lose rush lash web sting ember_on ember_off stink
//   hit enemy_defeat hurt crumb golden heart food box_break trap_snap spotted suspicious lost grab wriggle escape caught nest_dig nest_done gate
//   wire_gnaw wire_cut bounce dodge slam throw stomp spray sweep boss_hit boss_down scream footstep_big ui_move ui_ok ui_back upgrade wave zap laser
//   steam talk whoosh.   crumb: raise opts.pitch with the combo. talk: opts.pitch per speaker.
import { Synth } from './synth.js'; import { SONGS, compile } from './songs.js'; import { SFX, LOOPS, LOUD, kit } from './sfx.js';

const PAN = { clar: -0.12, acc: 0.2, marimba: 0.34, xylo: 0.38, guitar: -0.34, harp: 0.3, vibes: 0.28, box: -0.25, brass: -0.18, mute: 0.12, strings: 0.1, trem: -0.1, hat: 0.2, ride: 0.3, shaker: -0.3, tamb: 0.34, wood: -0.4, wood2: 0.4, snap: 0.18, rim: -0.2 };
const LEVEL = { title: 1.15, act1: 1.05, act2: 1.1, act3: 1.15, act4: 0.95, stealth: 0.95, boss: 0.82, finalboss: 0.78, victory: 0.92, ending: 0.95, nest: 1.25 };
/** Plays one compiled song into a synth. advance(until) schedules every note before `until`, so it works live and offline. */
export class Player {
  constructor(syn, name, t0, intensity = 0) {
    this.syn = syn; this.name = name; this.song = compile(SONGS[name]); this.t0 = t0; this.i = 0; this.loops = 0; this.hotOn = intensity; this.buses = {}; const g = syn.gain;
    this.out = g(LEVEL[name] ?? 1, syn.duckG); this.send = g(0.2 * (LEVEL[name] ?? 1), syn.verb); this.base = g(1); this.hot = g(intensity); for (const n of [this.base, this.hot]) { n.connect(this.out); n.connect(this.send); }
  }
  bus(v, L) { const k = v + L; if (!this.buses[k]) { const to = L ? this.hot : this.base, c = this.syn.ctx; if (PAN[v] && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = PAN[v]; p.connect(to); this.buses[k] = p; } else this.buses[k] = to; } return this.buses[k]; }
  advance(until) {
    const { ev, spb, beats, loop } = this.song;
    for (;;) { const e = ev[this.i], b = e.b + this.loops * (beats - loop), t = this.t0 + b * spb; if (t >= until) return;
      if (t > this.syn.ctx.currentTime - 0.03 && (!e.L || this.hotOn > 0.01)) { const h = Math.sin(this.i * 91.7) * 43758.5, j = h - Math.floor(h); this.syn.play(e.v, Math.max(this.syn.ctx.currentTime, t + (e.v === 'kick' ? 0 : j * 0.007)), e.m, e.d * spb, e.g * (0.93 + j * 0.12), this.bus(e.v, e.L)); }
      if (++this.i >= ev.length) { this.i = this.first ??= ev.findIndex((x) => x.b >= loop - 1e-6); this.loops++; } }
  }
  intensity(x, secs = 0.7) { x = Math.min(1, Math.max(0, x || 0)); if (Math.abs(x - this.hotOn) < 0.01) return; this.hotOn = x; const t = this.syn.ctx.currentTime; ramp(this.hot.gain, x, t, x > 0.5 ? secs * 0.5 : secs); }
  fade(secs) { const t = this.syn.ctx.currentTime; ramp(this.out.gain, 0, t, secs); ramp(this.send.gain, 0, t, secs); setTimeout(() => { this.out.disconnect(); this.send.disconnect(); }, secs * 1000 + 400); }
}
function ramp(p, v, t, secs) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + secs); }

const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
let ctx = null, syn = null, cur = null, want = null, muted = false, timer = 0; const vol = { music: 0.7, sfx: 0.8 }, last = {}, loops = {}, AHEAD = 0.22, GAP = { upgrade: 1.2, spotted: 0.6, crumb: 0.035, footstep_big: 0.09, steam: 0.12, laser: 0.12, enemy_defeat: 0.05 }, curve = (x, top) => Math.min(1, Math.max(0, x)) ** 1.6 * top, MUS = 0.62, FX = 1.3; // fader curve and full-volume gains
const guard = (f) => (...a) => { try { return f(...a); } catch (e) { console.warn('audio:', e.message); } };
const beat = guard(() => { if (ctx.state === 'running' && cur) { if (cur.t0 + 0.5 < ctx.currentTime && !cur.i && !cur.loops) cur.t0 = ctx.currentTime + 0.05; cur.advance(ctx.currentTime + AHEAD); } });
function begin() { if (cur) cur.fade(cur.name === want.track ? 0.05 : want.track === 'boss' || want.track === 'finalboss' || want.track === 'victory' ? 0.25 : 0.7); cur = want?.track ? new Player(syn, want.track, ctx.currentTime + (want.track === 'victory' ? 0.06 : 0.12), want.intensity) : null; if (cur) beat(); }

export const audio = {
  get ready() { return !!ctx; },
  init: guard(() => {
    if (!AC) return; if (ctx) { if (ctx.state !== 'running' && !document.hidden) ctx.resume(); return; }
    ctx = new AC({ latencyHint: 'interactive' }); syn = new Synth(ctx); syn.music.gain.value = curve(vol.music, MUS); syn.fx.gain.value = curve(vol.sfx, FX); if (muted) syn.master.gain.value = 0; ctx.resume?.(); syn.warm();
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); }); timer = setInterval(beat, 45); void timer; if (want?.track) begin();
  }),
  music: guard((track, { intensity = 0, restart = false } = {}) => {
    track = track && SONGS[track] ? track : null; if (!restart && want?.track === track) { want.intensity = intensity; cur?.intensity(intensity); return; }
    want = { track, intensity }; if (!ctx) return; if (!track) { cur?.fade(0.6); cur = null; } else begin();
  }),
  sfx: guard((name, { vol: v = 1, pitch = 1, pan = 0 } = {}) => {
    if (!ctx || !(v > 0) || ctx.state !== 'running' || document.hidden) return; const t = ctx.currentTime, lp = /^(.*)_(on|off)$/.exec(name);
    if (lp && LOOPS[lp[1]]) { const k = lp[1]; if (loops[k]) { loops[k](t); loops[k] = null; } if (lp[2] === 'on') { const g = syn.gain(v * (LOUD[k] ?? 1), syn.fx); loops[k] = LOOPS[k](syn, t, g); } return; }
    const f = SFX[name]; if (!f || t - (last[name] ?? -1) < (GAP[name] ?? 0.028)) return; last[name] = t; const g = syn.gain(v * (LOUD[name] ?? 1)); let out = g; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; } out.connect(syn.fx); setTimeout(() => out.disconnect(), 3500);
    f(kit(syn, t + 0.002, { pitch: Math.max(0.2, Math.min(4, pitch)) }, g));
  }),
  setVolume: guard((o = {}) => { for (const k of ['music', 'sfx']) if (o[k] != null) vol[k] = +o[k]; if (!ctx) return; ramp(syn.music.gain, curve(vol.music, MUS), ctx.currentTime, 0.06); ramp(syn.fx.gain, curve(vol.sfx, FX), ctx.currentTime, 0.06); }),
  mute: guard((b) => { muted = !!b; if (ctx) ramp(syn.master.gain, muted ? 0 : 0.8, ctx.currentTime, 0.08); }),
  duck: guard((secs = 0.9, to = 0.35) => { if (!ctx) return; const t = ctx.currentTime, p = syn.duckG.gain; ramp(p, to, t, 0.06); p.setValueAtTime(to, t + 0.06 + secs); p.linearRampToValueAtTime(1, t + 0.06 + secs + 0.6); }),
};
export default audio;
/** Offline render for tests: what = {track, intensity, secs} or {sfx, pitch, secs, hold} -> AudioBuffer */
export async function render({ track, intensity = 0, from = 0, secs = 20, sfx, pitch = 1, hold = 0.6, rate = 44100, only }) {
  const c = new OfflineAudioContext(2, Math.ceil(secs * rate), rate), s = new Synth(c); s.music.gain.value = curve(0.7, MUS); s.fx.gain.value = curve(0.8, FX);
  if (track) { const p = new Player(s, track, -from + 0.05, intensity); if (only) { const all = p.song.ev; p.song = { ...p.song, ev: all.filter((e) => only.includes(e.v)) }; } p.advance(secs); } else { const L = LOOPS[sfx], out = s.gain(LOUD[sfx] ?? 1, s.fx); if (L) L(s, 0.01, out)(hold); else SFX[sfx](kit(s, 0.01, { pitch }, out)); }
  return c.startRendering();
}
