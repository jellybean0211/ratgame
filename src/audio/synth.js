// The instrument rack. Works on any BaseAudioContext, so tracks can be rendered offline. Plucked and struck voices are computed once into
// buffers (Karplus-Strong strings, modal bars, noise drums); blown and squeezed voices are live oscillators.
const hz = (m) => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }; // deterministic noise

// ---------- sample generators: (Float32Array filler) ----------
function pluck(sr, f, secs, { bright = 0.5, decay = 0.996, body = 0 }) { // Karplus-Strong
  const N = Math.max(2, Math.round(sr / f + 0.5)), out = new Float32Array(Math.floor(sr * secs)), d = new Float32Array(N); const w = Float32Array.from(d, rnd); let lp = 0, l2 = 0;
  for (let i = 0; i < N * 3; i++) { lp += (w[i % N] - lp) * bright; l2 += (lp - l2) * bright; d[i % N] = l2; } // filtered in a circle, so the loop has no seam
  let mean = 0; for (let i = 0; i < N; i++) mean += d[i] / N; let pk = 0; for (let i = 0; i < N; i++) { d[i] -= mean; pk = Math.max(pk, Math.abs(d[i])); }
  for (let i = 0, p = 0; i < out.length; i++) { const n = (p + 1) % N, y = d[p] / pk; d[p] = (d[p] + d[n]) * 0.5 * decay; out[i] = y * Math.min(1, i / (sr * 0.003)) + (body ? body * Math.sin(TAU * f * i / sr) * Math.exp(-i / (sr * 0.22)) : 0); p = n; }
  return { out, f: sr / (N - 0.5) };
}
const ring = (o, sr, f, a, t) => { if (f > sr * 0.45) return; const w = TAU * f / sr, r = Math.exp(-1 / (sr * t)), k = 2 * r * Math.cos(w), q = r * r; let y1 = 0, y2 = -a * Math.sin(w) / r; for (let i = 0; i < o.length; i++) { o[i] += y1; const y = k * y1 - q * y2; y2 = y1; y1 = y; } }; // decaying sine by recurrence: no sin/exp per sample, so voices build without a hitch
const modal = (sr, f, secs, parts, tick = 0) => { const out = new Float32Array(Math.floor(sr * secs)); for (const [r, a, t] of parts) ring(out, sr, f * r, a, t); if (tick) for (let i = 0; i < sr * 0.006; i++) out[i] += rnd() * tick * (1 - i / (sr * 0.006)); return { out, f }; };
const noise = (sr, secs, fn) => { const out = new Float32Array(Math.floor(sr * secs)); fn(out, sr); return { out, f: 0 }; };
const hiss = (o, sr, { a = 1, t = 0.05, at = 0.001, hp = 0.7, lp = 1 }) => { let l = 0, h = 0; for (let i = 0; i < o.length; i++) { const x = rnd(); l += (x - l) * lp; h += (l - h) * (1 - hp); o[i] += a * (l - h) * Math.min(1, i / (sr * at)) * Math.exp(-i / (sr * t)); } };
const drop = (o, sr, { a = 1, f0, f1, k = 0.03, t = 0.12 }) => { let p = 0; for (let i = 0; i < o.length; i++) { p += TAU * (f1 + (f0 - f1) * Math.exp(-i / (sr * k))) / sr; o[i] += a * Math.sin(p) * Math.exp(-i / (sr * t)) * Math.min(1, i / (sr * 0.001)); } };
const SAMPLED = {
  pizz: (sr, f) => pluck(sr, f, 1.1, { bright: 0.3, decay: 0.986, body: 0.6 }), guitar: (sr, f) => pluck(sr, f, 1.6, { bright: 0.6, decay: 0.994 }), harp: (sr, f) => pluck(sr, f, 2.2, { bright: 0.5, decay: 0.998 }),
  marimba: (sr, f) => modal(sr, f, 0.9, [[1, 0.8, 0.17], [3.93, 0.26, 0.05], [9.2, 0.12, 0.02]], 0.12), xylo: (sr, f) => modal(sr, f, 0.6, [[1, 0.7, 0.09], [3, 0.3, 0.05], [6.1, 0.16, 0.025]], 0.16),
  box: (sr, f) => modal(sr, f, 1.9, [[1, 0.6, 0.55], [2.01, 0.14, 0.4], [4.2, 0.2, 0.14], [7.1, 0.09, 0.05]], 0.04), vibes: (sr, f) => modal(sr, f, 2.4, [[1, 0.75, 0.75], [4, 0.2, 0.22], [10.2, 0.07, 0.03]], 0.03),
};
const DRUM = {
  kick: (o, sr) => { drop(o, sr, { a: 0.95, f0: 150, f1: 52, k: 0.025, t: 0.12 }); hiss(o, sr, { a: 0.12, t: 0.006, lp: 0.4 }); }, tom: (o, sr) => { drop(o, sr, { a: 0.9, f0: 190, f1: 98, k: 0.04, t: 0.13 }); hiss(o, sr, { a: 0.1, t: 0.02, lp: 0.3 }); },
  timp: (o, sr) => { for (const [r, a, t] of [[1, 0.7, 0.55], [1.5, 0.3, 0.35], [1.99, 0.2, 0.25]]) drop(o, sr, { a, f0: 84 * r, f1: 73.4 * r, k: 0.05, t }); hiss(o, sr, { a: 0.14, t: 0.02, lp: 0.25, hp: 0.9 }); },
  snare: (o, sr) => { drop(o, sr, { a: 0.4, f0: 260, f1: 185, k: 0.02, t: 0.05 }); hiss(o, sr, { a: 0.55, t: 0.075, hp: 0.6 }); }, brush: (o, sr) => { hiss(o, sr, { a: 0.4, t: 0.05, at: 0.004, hp: 0.5, lp: 0.75 }); drop(o, sr, { a: 0.1, f0: 240, f1: 200, t: 0.03 }); },
  swish: (o, sr) => { let h = 0; for (let i = 0; i < o.length; i++) { const x = rnd(), e = Math.sin(Math.PI * i / o.length) ** 2; h += (x - h) * 0.4; o[i] = (x - h) * e * 0.3; } }, hat: (o, sr) => hiss(o, sr, { a: 0.5, t: 0.022, hp: 0.3 }), shaker: (o, sr) => hiss(o, sr, { a: 0.42, t: 0.028, at: 0.012, hp: 0.35 }),
  ride: (o, sr) => { hiss(o, sr, { a: 0.18, t: 0.16, hp: 0.25 }); for (const f of [3170, 4230, 5410, 7220]) ring(o, sr, f, 0.05, 0.2); }, tamb: (o, sr) => { hiss(o, sr, { a: 0.4, t: 0.05, at: 0.002, hp: 0.25 }); for (const f of [6200, 7900, 9300]) ring(o, sr, f, 0.05, 0.06); },
  crash: (o, sr) => { hiss(o, sr, { a: 0.5, t: 0.5, at: 0.002, hp: 0.35 }); hiss(o, sr, { a: 0.3, t: 0.08, hp: 0.6 }); }, wood: (o, sr) => { for (const [f, a] of [[980, 0.7], [1630, 0.35], [2510, 0.15]]) ring(o, sr, f, a, 0.022); },
  wood2: (o, sr) => { for (const [f, a] of [[740, 0.7], [1240, 0.35], [1980, 0.12]]) ring(o, sr, f, a, 0.026); }, rim: (o, sr) => { drop(o, sr, { a: 0.5, f0: 1750, f1: 1650, t: 0.012 }); drop(o, sr, { a: 0.35, f0: 520, f1: 480, t: 0.02 }); hiss(o, sr, { a: 0.15, t: 0.008 }); },
  snap: (o, sr) => { for (const at of [0, 0.009, 0.017]) { const s = Math.floor(at * sr); let h = 0; for (let i = s; i < o.length; i++) { const x = rnd(); h += (x - h) * 0.3; o[i] += (x - h) * 0.4 * Math.exp(-(i - s) / (sr * (at > 0.01 ? 0.03 : 0.004))); } } drop(o, sr, { a: 0.2, f0: 2100, f1: 1900, t: 0.015 }); }, ding: (o, sr) => { for (const [f, a, t] of [[2637, 0.3, 0.5], [5530, 0.18, 0.3], [8900, 0.08, 0.15]]) ring(o, sr, f, a, t); },
};
const DLEN = { crash: 1.6, timp: 1.3, ride: 0.7, ding: 1.4, swish: 0.26 };
const bank = new Map(); // key -> {buf, f}; shared by every context of the same sample rate
function toBuf(ctx, key, make) { const k = `${ctx.sampleRate}|${key}`; let b = bank.get(k); if (!b) { const s = make(ctx.sampleRate), n = s.out.length, fade = Math.min(n, Math.floor(ctx.sampleRate * 0.02)); for (let i = 0; i < fade; i++) s.out[n - 1 - i] *= i / fade; const buf = ctx.createBuffer(1, n, ctx.sampleRate); buf.copyToChannel(s.out, 0); b = { buf, f: s.f }; bank.set(k, b); } return b; }

// ---------- live voices: harmonic recipe, envelope, filter ----------
const LIVE = {
  clar: { h: [1, 0.03, 0.6, 0.05, 0.36, 0.05, 0.17, 0.04, 0.09, 0.02, 0.05], a: 0.022, r: 0.06, cut: 2600, track: 2.2, vib: 5, scoop: -55, breath: 0.012 },
  bassoon: { h: [0.55, 1, 0.8, 0.5, 0.28, 0.3, 0.16, 0.1, 0.06, 0.04], a: 0.02, r: 0.05, cut: 1700, track: 1, vib: 4, scoop: -40 },
  kazoo: { h: [0.7, 0.9, 1, 0.7, 0.62, 0.7, 0.5, 0.35, 0.3, 0.26, 0.2, 0.15, 0.12, 0.1], a: 0.018, r: 0.05, cut: 3600, track: 0.6, vib: 9, scoop: -120, peak: [1250, 9] },
  acc: { h: [0.8, 0.75, 0.6, 0.62, 0.3, 0.32, 0.2, 0.18, 0.1, 0.1, 0.06], a: 0.035, r: 0.08, cut: 3000, track: 0.8, det: 11, vib: 0 },
  mute: { h: [0.5, 0.7, 0.9, 1, 0.9, 0.7, 0.55, 0.4, 0.3, 0.2, 0.14], a: 0.02, r: 0.07, cut: 3200, track: 0.5, vib: 8, scoop: -70, peak: [1700, 8] },
  brass: { h: [1, 0.9, 0.75, 0.6, 0.5, 0.4, 0.3, 0.22, 0.16, 0.1], a: 0.024, r: 0.07, cut: 1500, track: 1.4, sweep: 1700, det: 6, vib: 3 },
  tuba: { h: [1, 0.7, 0.5, 0.3, 0.16, 0.1, 0.05], a: 0.018, r: 0.06, cut: 700, track: 2, sweep: 500, scoop: -50 },
  strings: { h: [1, 0.55, 0.42, 0.3, 0.24, 0.17, 0.14, 0.1, 0.08, 0.06], a: 0.16, r: 0.25, cut: 1900, track: 0.8, det: 13, vib: 6 },
  trem: { h: [1, 0.6, 0.5, 0.34, 0.28, 0.2, 0.15, 0.12, 0.08], a: 0.05, r: 0.08, cut: 2100, track: 0.8, det: 12, trem: 13 },
  choir: { h: [1, 0.5, 0.24, 0.12, 0.08, 0.05], a: 0.14, r: 0.3, cut: 1300, track: 0.7, det: 14, vib: 10, peak: [760, 7] },
  whistle: { h: [1, 0.06, 0.02], a: 0.04, r: 0.07, cut: 6000, track: 1, vib: 22, scoop: -90, breath: 0.03 },
};
/** Per-voice trim so that parts can be written with velocities around 1 */
const TRIM = { pizz: 0.297, guitar: 0.163, harp: 0.279, marimba: 0.161, xylo: 0.255, box: 0.177, vibes: 0.15, clar: 0.14, bassoon: 0.223, kazoo: 0.129, acc: 0.102, mute: 0.0987, brass: 0.14, tuba: 0.21, strings: 0.0494, trem: 0.0512, choir: 0.0335, whistle: 0.0931, kick: 0.435, tom: 0.311, timp: 0.291, snare: 0.372, brush: 0.753, swish: 0.217, hat: 0.583, shaker: 0.676, ride: 0.376, tamb: 0.531, crash: 0.303, wood: 0.189, wood2: 0.197, rim: 0.356, snap: 0.414, ding: 0.118 };

export class Synth {
  constructor(ctx, dest = ctx.destination) {
    this.ctx = ctx; const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }; this.gain = g;
    const lim = ctx.createWaveShaper(), N = 2049, c = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1; c[i] = 0.93 * Math.tanh(1.35 * x) / Math.tanh(1.35); } lim.curve = c; lim.connect(dest); // soft ceiling: output can never reach 1
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -17; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.16; comp.connect(lim);
    this.master = g(0.8, comp); this.music = g(1, this.master); this.duckG = g(1, this.music); this.fx = g(1, this.master);
    const conv = ctx.createConvolver(), sr = ctx.sampleRate, L = Math.floor(sr * 1.5), ir = ctx.createBuffer(2, L, sr); // small wooden room with a tail
    for (let ch = 0; ch < 2; ch++) { const o = new Float32Array(L); let l = 0, e = 0; for (let i = 0; i < L; i++) { const t = i / sr, k = 0.75 * Math.exp(-t * 7) + 0.05; l += (rnd() - l) * k; o[i] = l * Math.exp(-t * 4.2) * Math.min(1, t / 0.004); } for (const [t, a] of [[0.011, 0.5], [0.019, -0.4], [0.031, 0.35], [0.043, -0.25]]) o[Math.floor(sr * (t + ch * 0.003))] += a; for (let i = 0; i < L; i++) e += o[i] * o[i]; const k = 1 / Math.sqrt(e); for (let i = 0; i < L; i++) o[i] *= k * Math.min(1, (L - i) / (sr * 0.1)); ir.copyToChannel(o, ch); }
    conv.normalize = false; conv.buffer = ir; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280; hp.connect(conv); conv.connect(g(0.9, this.master)); this.verb = hp; this.fxVerb = g(0.16, hp); this.fx.connect(this.fxVerb);
    this.waves = {};
  }
  wave(v) { if (!this.waves[v]) { const h = LIVE[v].h, re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((a, i) => { im[i + 1] = a; }); this.waves[v] = this.ctx.createPeriodicWave(re, im); } return this.waves[v]; }
  /** build the drum kit in small steps after start-up */
  warm() { const todo = Object.keys(DRUM), next = () => { const v = todo.pop(); if (!v) return; toBuf(this.ctx, v, (sr) => noise(sr, DLEN[v] || 0.35, DRUM[v])); setTimeout(next, 30); }; setTimeout(next, 60); }
  noiseBuf() { return toBuf(this.ctx, 'white', (sr) => noise(sr, 2, (o) => { for (let i = 0; i < o.length; i++) o[i] = rnd(); })).buf; }
  /** play one note. dur in seconds, vel ~0..1.3, out = AudioNode */
  play(v, t, midi, dur, vel, out) {
    const ctx = this.ctx, g = vel * (TRIM[v] ?? 0.2);
    if (DRUM[v] || SAMPLED[v]) {
      const src = ctx.createBufferSource(), amp = ctx.createGain(); let s;
      if (DRUM[v]) { s = toBuf(ctx, v, (sr) => noise(sr, DLEN[v] || 0.35, DRUM[v])); src.playbackRate.value = midi ? 2 ** ((midi - 60) / 12) : 1; } else { const base = Math.round(midi / 4) * 4; s = toBuf(ctx, `${v}${base}`, (sr) => SAMPLED[v](sr, hz(base))); src.playbackRate.value = hz(midi) / s.f; }
      src.buffer = s.buf; amp.gain.setValueAtTime(g, t); src.connect(amp).connect(out); src.start(t);
      const len = s.buf.duration / src.playbackRate.value; if (SAMPLED[v] && dur < len) { const damp = v === 'pizz' ? 0.05 : v === 'guitar' ? 0.09 : 0.25; amp.gain.setTargetAtTime(0, t + dur, damp); src.stop(t + Math.min(len, dur + damp * 7)); }
      return;
    }
    const V = LIVE[v]; if (!V) return; const f = hz(midi), amp = ctx.createGain(), lp = ctx.createBiquadFilter(), end = t + Math.max(dur, V.a + 0.02), stop = end + V.r * 6;
    lp.type = 'lowpass'; lp.Q.value = 0.6; const cut = Math.min(9000, V.cut + f * V.track); if (V.sweep) { lp.frequency.setValueAtTime(cut * 0.5, t); lp.frequency.linearRampToValueAtTime(cut + V.sweep * vel, t + V.a * 1.6); lp.frequency.setTargetAtTime(cut, t + V.a * 1.6, 0.12); } else lp.frequency.value = cut;
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(g, t + V.a); amp.gain.setTargetAtTime(g * 0.78, t + V.a, 0.14); amp.gain.setTargetAtTime(0, end, V.r); let tail = lp; if (V.peak) { const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = V.peak[0]; pk.gain.value = V.peak[1]; pk.Q.value = 1.1; lp.connect(pk); tail = pk; } tail.connect(amp).connect(out);
    let lfo; if (V.vib && dur > 0.26) { lfo = ctx.createOscillator(); lfo.frequency.value = 5.4; const d = ctx.createGain(); d.gain.setValueAtTime(0, t); d.gain.setValueAtTime(0, t + 0.14); d.gain.linearRampToValueAtTime(V.vib, t + 0.42); lfo.connect(d); lfo.d = d; lfo.start(t); lfo.stop(stop); }
    if (V.trem) { const o = ctx.createOscillator(), d = ctx.createGain(), m = ctx.createGain(); o.frequency.value = V.trem; d.gain.value = 0.45; m.gain.value = 0.55; o.connect(d).connect(m.gain); tail.disconnect(); tail.connect(m).connect(amp); o.start(t); o.stop(stop); }
    for (const det of V.det ? [-V.det, V.det] : [0]) { const o = ctx.createOscillator(); o.setPeriodicWave(this.wave(v)); o.frequency.value = f; if (V.scoop) { o.detune.setValueAtTime(det + V.scoop, t); o.detune.linearRampToValueAtTime(det, t + 0.05); } else o.detune.value = det; lfo?.d.connect(o.detune); o.connect(lp); o.start(t); o.stop(stop); }
    if (V.breath) { const n = ctx.createBufferSource(), ng = ctx.createGain(), bp = ctx.createBiquadFilter(); n.buffer = this.noiseBuf(); n.loop = true; bp.type = 'bandpass'; bp.frequency.value = f * 2.2; bp.Q.value = 1.2; ng.gain.value = V.breath * 8; n.connect(bp).connect(ng).connect(amp); n.start(t, (t * 0.37) % 1.5); n.stop(stop); }
  }
}
export { hz };
