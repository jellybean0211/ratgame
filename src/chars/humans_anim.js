// Acting for the giants. A pose is a flat bag of channels; every anim writes a full pose for (t, clock),
// createHuman() cross-fades between them and solves legs with IK, so feet stay planted whatever the hips do.
// Channels: x,y,z hip offset · h/s/c/n + x,y,z = hips/spine/chest/head euler · L|R + f(orward swing) o(ut) t(wist) b(end) w(rist) c(url 1=fist)
// l|r + x,y,z,p(itch, + = toes down),w(yaw) feet · ip item pitch toward the arm axis · up jump · tx,tz whole-body tilt · sq squash
// gnd 0..1: pull hips until hand/item touches the floor (+gh) · trk head tracking weight · mo mouth open · gr teeth grit
export const KEYS = ['x', 'y', 'z', 'hx', 'hy', 'hz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'nx', 'ny', 'nz', 'Lf', 'Lo', 'Lt', 'Lb', 'Lw', 'Lc', 'Rf', 'Ro', 'Rt', 'Rb', 'Rw', 'Rc', 'lx', 'ly', 'lz', 'lp', 'lw', 'rx', 'ry', 'rz', 'rp', 'rw', 'ip', 'up', 'tx', 'tz', 'sq', 'gnd', 'gh', 'trk', 'mo', 'gr'];
export const pose = () => { const p = {}; for (const k of KEYS) p[k] = 0; return p; };
const { sin, cos, PI, max, min, abs, pow } = Math, TAU = PI * 2;
const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), S = (a, b, x) => { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); }, L = (a, b, x) => a + (b - a) * x;
const back = (x) => { x = c01(x) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; }, inn = (x, p = 3) => pow(c01(x), p), out = (x, p = 3) => 1 - pow(1 - c01(x), p);
const mix = (P, K, w) => { for (const k in K) P[k] += (K[k] - P[k]) * w; };
const add = (P, K, w) => { for (const k in K) P[k] += K[k] * w; };

function stand(P, h) { // neutral stance + this person's posture and carry pose
  const s = h.S; for (const k of KEYS) P[k] = 0;
  const st = 0.08 + (s.st || 0), o = 0.14 + (s.out || 0), H = s.hunch || 0, up = s.chestUp || 0;
  P.y = -0.05; P.lx = st; P.rx = -st; P.lw = 0.28; P.rw = -0.28; P.lz = 0.06; P.rz = -0.06;
  P.sx = H * 0.6 - up; P.cx = H * 0.7 - up; P.nx = -H * 0.9 + up;
  P.Lf = 0.06 + H; P.Lo = o; P.Lb = 0.32; P.Lc = 0.3; P.Rf = 0.12 + H * 0.8; P.Ro = o; P.Rb = h.aim ? 1.5 : 1.0; P.Rt = -0.1; P.Rc = 1; P.ip = 0.08; P.trk = 1;
  if (h.left) { P.Lb = 1.25; P.Lf += 0.15; P.Lc = 1; }
}
function breathe(P, h, k = 1) { const b = sin(h.time * 1.9 + h.seed), w = sin(h.time * 0.8 + h.seed * 2), s = h.S.sway ?? 1; P.cx += -0.03 * b * k; P.sx += -0.012 * b * k; P.y += 0.018 * b * k; P.Lo += 0.03 * b * k; P.Ro += 0.03 * b * k; P.x += 0.07 * w * s * k; P.hz += 0.03 * w * s * k; P.cz -= 0.035 * w * s * k; P.nz += 0.02 * w * k; }
function foot(P, side, u, str, lift, st) { // one foot of a gait; u = its phase, st = stance fraction
  u -= Math.floor(u); let z, y = 0, p = 0;
  if (u < st) { const v = u / st; z = L(str, -str, v); p = v < 0.18 ? L(-0.42, 0, v / 0.18) : v > 0.62 ? 0.75 * inn((v - 0.62) / 0.38, 1.6) : 0; if (p > 0) y = 0.42 * p; }
  else { const v = (u - st) / (1 - st), e = v * v * (3 - 2 * v); z = L(-str, str, e); y = L(0.32, 0, c01(v * 2.4)) + sin(PI * v) * lift; p = L(0.75, -0.42, S(0, 0.75, v)); }
  P[side + 'z'] = z; P[side + 'y'] = y; P[side + 'p'] = p;
}
function walk(P, h, a, str = 0.62) {
  const q = h.ph * TAU, s = h.S.sway ?? 1, b = h.S.bounce ?? 1, k = h.leg, c = cos(q), sn = sin(q - 0.35);
  foot(P, 'l', h.ph, str * k * a, 0.3 * k * a, 0.6); foot(P, 'r', h.ph + 0.5, str * k * a, 0.3 * k * a, 0.6);
  P.y += (-0.1 - 0.075 * cos(2 * q - 0.7) * b) * a; P.x += 0.1 * sn * s * a; P.hz += 0.055 * sn * s * a; P.hy -= 0.16 * c * a; P.cy += 0.28 * c * a; P.cz -= 0.05 * sn * s * a; P.ny -= 0.1 * c * a; P.hx += 0.04 * a; P.cx += 0.03 * a; P.nz -= 0.03 * sn * s * a; P.nx += 0.03 * cos(2 * q) * a;
  const l = h.left ? 0.35 : 1; P.Lf += (-0.62 * c * l + 0.05) * a; P.Lb += (0.22 + 0.2 * max(0, -c)) * l * a; P.Rf += 0.3 * c * a; P.Rb += 0.08 * c * a; P.ip += 0.06 * cos(2 * q) * a;
}
function run(P, h, a, lean = 0.22, str = 0.95) {
  const q = h.ph * TAU, k = h.leg, c = cos(q), sn = sin(q - 0.2), s = h.S.sway ?? 1;
  foot(P, 'l', h.ph, str * k * a, 0.62 * k * a, 0.42); foot(P, 'r', h.ph + 0.5, str * k * a, 0.62 * k * a, 0.42);
  P.up += 0.16 * max(0, -cos(2 * q + 0.5)) * a; P.y += (-0.2 - 0.1 * cos(2 * q - 0.6)) * a; P.x += 0.07 * sn * s * a; P.hz += 0.07 * sn * s * a; P.hy -= 0.28 * c * a; P.cy += 0.5 * c * a; P.hx += lean * 0.55 * a; P.sx += lean * 0.5 * a; P.cx += lean * 0.4 * a; P.nx -= lean * 1.05 * a; P.ny -= 0.2 * c * a;
  mix(P, { Lb: 1.5, Lo: 0.3, Rb: 1.45, Ro: 0.32, Lc: 0.9 }, a); P.Lf += -1.05 * c * a; P.Rf += 0.8 * c * a;
}
const shake = (P, h, a) => { const n = sin(h.time * 61) * a, m = sin(h.time * 47 + 1) * a; P.x += n * 0.04; P.Rf += m * 0.05; P.Lf += n * 0.05; P.cz += n * 0.02; P.nz += m * 0.02; };

// ---- key poses
const SLAM_UP = { y: 0.1, z: -0.12, hx: -0.12, sx: -0.24, cx: -0.34, cy: -0.12, nx: 0.42, Rf: 2.95, Ro: 0.26, Rb: 0.4, Rt: 0, Lf: 2.9, Lo: 0.32, Lb: 0.5, Lc: 1, lz: 0.55, lp: -0.25, ly: 0.1, rz: -0.42, rp: 0.28, ry: 0.12, ip: 1.45, trk: 0.5, mo: 0.7, gr: 1 };
const SLAM_PRE = { y: -0.5, hx: 0.25, sx: 0.2, cx: 0.2, nx: -0.2, Rf: 0.5, Rb: 1.3, Lf: 0.5, Lb: 1.3, lz: 0.2, rz: -0.25 };
const SLAM_DOWN = { y: -0.75, z: 0.12, hx: 0.42, sx: 0.5, cx: 0.42, cy: 0.08, nx: -0.7, Rf: 1.72, Ro: 0.05, Rb: 0.12, Rt: 0, Lf: 1.75, Lo: 0.1, Lb: 0.15, Lc: 1, lz: 0.62, lp: 0, ly: 0, rz: -0.6, rp: 0.55, ry: 0.22, ip: 1.15, gnd: 1, trk: 0, mo: 1, gr: 0.4, sq: 0.05 };
const THROW_UP = { x: -0.18, y: -0.12, z: -0.3, hx: -0.12, hy: -0.7, sx: -0.15, sy: -0.2, cx: -0.18, cy: -0.55, cz: -0.12, nx: 0.12, ny: 1.25, Rf: 2.2, Ro: 1.05, Rb: 1.55, Rt: 0, Lf: 1.65, Lo: 0.75, Lb: 0.12, Lc: 0, lz: 0.75, ly: 0.75, lp: -0.35, rz: -0.35, rp: 0, rw: -0.9, ip: 0.75, trk: 0.4, mo: 0.35, gr: 1 };
const THROW_GO = { x: 0.1, y: -0.42, z: 0.42, hx: 0.25, hy: 0.35, sx: 0.28, sy: 0.15, cx: 0.32, cy: 0.62, nx: -0.55, ny: -0.8, Rf: 1.55, Ro: -0.05, Rb: 0.08, Rc: 0.1, Rt: 0, Lf: -0.6, Lo: 0.6, Lb: 0.9, Lc: 0.7, lz: 1.05, ly: 0, lp: 0, rz: -0.75, rp: 0.8, ry: 0.32, ip: 1, trk: 0.3, mo: 1, gr: 0 };
const SWEEP_UP = { x: -0.3, y: -0.62, hx: 0.12, hy: -0.75, sx: 0.12, sy: -0.35, cx: 0.12, cy: -0.75, nx: -0.15, ny: 1.35, Rf: 0.2, Ro: 1.5, Rb: 0.5, Rt: 0, Lf: 1.25, Lo: -0.25, Lb: 1.25, Lc: 0.8, lx: 0.5, lz: 0.35, lp: 0.2, ly: 0.08, rx: -0.5, rz: -0.25, rw: -0.8, ip: 1, trk: 0.4, mo: 0.4, gr: 1 };
const SWEEP_MID = { x: 0, y: -0.8, z: 0.05, hx: 0.38, hy: 0, sx: 0.35, sy: 0, cx: 0.25, cy: 0, nx: -0.6, ny: 0, Rf: 1.45, Ro: 0.05, Rb: 0.05, Lf: 0.2, Lo: 1.0, Lb: 0.6, Lc: 0.5, lx: 0.5, lz: 0.35, lp: 0, ly: 0, rx: -0.5, rz: -0.25, ip: 1.25, gnd: 1, gh: 0.25, trk: 0, mo: 1, gr: 0.3 };
const SWEEP_END = { x: 0.3, y: -0.6, hx: 0.22, hy: 0.6, sx: 0.25, sy: 0.3, cx: 0.1, cy: 0.8, nx: -0.25, ny: -0.9, Rf: 1.45, Ro: -0.75, Rb: 0.35, Lf: -0.5, Lo: 1.1, Lb: 0.4, Lc: 0.5, lx: 0.5, lz: 0.35, lp: 0, ly: 0, rx: -0.5, rz: -0.25, rp: 0.4, ry: 0.16, ip: 1.1, gnd: 0.25, gh: 0.4, mo: 0.8, gr: 0 };
const STOMP_UP = { x: 0.24, y: 0.02, z: -0.12, hx: -0.28, hz: 0.12, sx: -0.12, cx: 0.05, cz: -0.12, nx: 0.42, Rf: 0.5, Ro: 1.55, Rb: 0.55, Lf: 0.45, Lo: 1.5, Lb: 0.45, Lc: 0.8, lx: 0.02, lz: -0.1, rx: 0.02, ry: 1.75, rz: 0.95, rp: -0.45, rw: 0, lw: 0.35, trk: 0.4, mo: 0.6, gr: 1 , ip: 0.5 };
const STOMP_DOWN = { x: -0.12, y: -0.62, z: 0.3, hx: 0.22, hz: -0.05, sx: 0.22, cx: 0.22, nx: -0.4, Rf: -0.25, Ro: 0.9, Rb: 0.35, Lf: -0.25, Lo: 0.95, Lb: 0.35, Lc: 1, lx: 0.12, lz: -0.45, lp: 0.5, ly: 0.2, rx: 0.02, ry: 0, rz: 0.75, rp: 0, sq: 0.07, trk: 0, mo: 1, gr: 0.5 };
const SPRAY_UP = { x: -0.1, y: -0.22, z: -0.32, hx: -0.18, hy: -0.4, sx: -0.18, cx: -0.28, cy: -0.42, nx: 0.35, ny: 0.75, Rf: -0.35, Ro: 0.75, Rb: 1.85, Rt: 0, Lf: 0.55, Lo: 0.1, Lb: 1.2, Lc: 0.8, lz: 0.65, lp: -0.3, ly: 0.12, rz: -0.35, rw: -0.7, trk: 0.6, mo: 0.35, gr: 1 };
const SPRAY = { y: -0.42, z: 0.12, hx: 0.1, hy: 0.12, sx: 0.12, cx: 0.12, cy: 0.18, nx: -0.28, ny: -0.2, Rf: 1.12, Ro: 0, Rb: 0.12, Rt: 0, Lf: 1.0, Lo: -0.32, Lb: 0.75, Lc: 0.9, lz: 0.7, rz: -0.6, rp: 0.25, ry: 0.1, rw: -0.6, trk: 0.2, mo: 0.7, gr: 1 };
const CHARGE_UP = { y: -0.72, z: -0.25, hx: 0.55, sx: 0.38, cx: 0.3, nx: -1.0, Rf: -0.75, Ro: 0.75, Rb: 1.0, Rt: 0, Lf: -0.75, Lo: 0.75, Lb: 1.0, Lc: 1, lz: 0.65, rz: -0.7, rp: 0.5, ry: 0.2, trk: 0.4, mo: 0.5, gr: 1 , ip: 1.75 };
const GRAB = { y: -0.03, hx: -0.04, sx: -0.05, cx: -0.06, cy: 0.12, nx: 0.05, ny: 0.05, Lf: 1.7, Lo: 0.04, Lb: 0.3, Lt: 0, Lc: 1, Rf: -0.35, Ro: 0.75, Rb: 1.7, lz: 0.2, rz: -0.12, ip: 0.2, trk: 0.1, mo: 0.55, gr: 1 };

const kick = (t, at, d) => (t < at ? 0 : Math.exp(-(t - at) * d)); // impact decay

export const ANIMS = {
  idle(P, h) { breathe(P, h); const g = S(0.75, 0.95, sin(h.time * 0.37 + h.seed)); P.ny += 0.35 * g * sin(h.time * 0.9); P.Lb += 0.25 * g; P.Rf += 0.05 * sin(h.time * 1.1); },
  walk(P, h, t, s) { const a = L(0.72, 1, h.spd); breathe(P, h, 0.4); walk(P, h, a); },
  run(P, h) { run(P, h, L(0.85, 1, h.spd)); },
  look(P, h) { // hand shading the eyes, slow suspicious scan
    const u = h.time * 1.15 + h.seed, y = sin(u) + 0.22 * sin(u * 3); breathe(P, h, 0.5);
    mix(P, { y: -0.22, z: 0.1, hx: 0.12, sx: 0.12, cx: 0.12, nx: -0.12, Lf: 1.6, Lo: 0.5, Lb: 2.0, Lt: -0.75, Lw: 0.2, Lc: 0.05, lz: 0.42, rz: -0.32, rp: 0.2, ry: 0.08, trk: 0.35 }, 1); P.ny += 0.8 * y; P.cy += 0.32 * y; P.hy += 0.12 * y; P.nz += 0.08 * y; P.Lf += 0.0; P.x += 0.08 * y;
  },
  windup_slam(P, h, t) { mix(P, SLAM_PRE, S(0, 0.16, t)); mix(P, SLAM_UP, back((t - 0.14) / 0.42)); P.cx -= 0.08 * S(0.55, 1, t); P.Rf += 0.12 * S(0.55, 1, t); shake(P, h, S(0.5, 1, t)); },
  slam(P, h, t) { const w = inn(t / 0.35, 2.4), r = S(0.66, 1, t); if (t < 0.35) { mix(P, SLAM_UP, 1); mix(P, SLAM_DOWN, w); P.gnd = inn(t / 0.35, 8); } else { mix(P, SLAM_DOWN, 1 - r); const k = kick(t, 0.35, 9) * sin((t - 0.35) * 42); P.cx += 0.08 * k; P.nx += 0.16 * k; P.sq = 0.07 * kick(t, 0.35, 10); P.gnd = 1 - S(0.6, 0.72, t); } },
  windup_throw(P, h, t) { mix(P, { y: -0.32, cy: 0.35, hy: 0.2, Rf: 0.7, Rb: 1.6 }, S(0, 0.14, t)); mix(P, THROW_UP, back((t - 0.12) / 0.45)); P.cy -= 0.12 * S(0.5, 1, t); P.y += 0.03 * sin(h.time * 9) * S(0.5, 1, t); shake(P, h, S(0.55, 1, t)); },
  throw(P, h, t) { const w = inn(t / 0.35, 2.2), r = S(0.68, 1, t); mix(P, THROW_UP, t < 0.35 ? 1 : 0); mix(P, THROW_GO, t < 0.35 ? w : 1 - r); if (t < 0.35) { P.Rf = L(THROW_UP.Rf, 1.95, w); P.Rc = 1; } else { P.Rf = L(L(1.95, 0.55, out((t - 0.35) / 0.2)), P.Rf, r); P.cy += 0.25 * out((t - 0.35) / 0.2) * (1 - r); } },
  windup_sweep(P, h, t) { mix(P, { cy: 0.4, hy: 0.25, x: 0.15 }, S(0, 0.14, t)); mix(P, SWEEP_UP, back((t - 0.1) / 0.46)); P.cy -= 0.15 * S(0.5, 1, t); shake(P, h, S(0.5, 1, t)); },
  sweep(P, h, t) { const a = S(0.02, 0.3, t), b = S(0.26, 0.55, t), r = S(0.72, 1, t); mix(P, SWEEP_UP, 1 - r); mix(P, SWEEP_MID, a * (1 - r)); mix(P, SWEEP_END, b * (1 - r)); P.gnd = a * (1 - S(0.42, 0.55, t)); if (t < 0.3) P.hy = L(SWEEP_UP.hy, 0, a); },
  windup_stomp(P, h, t) { mix(P, { y: -0.35, hx: 0.12, cx: 0.12 }, S(0, 0.15, t)); mix(P, STOMP_UP, back((t - 0.12) / 0.45)); const w = S(0.45, 1, t); P.tz += 0.03 * sin(h.time * 8) * w; P.Ro += 0.12 * sin(h.time * 8) * w; P.Lo -= 0.12 * sin(h.time * 8) * w; P.ry += 0.15 * w; shake(P, h, w * 0.7); },
  stomp(P, h, t) { const r = S(0.65, 1, t); if (t < 0.3) { mix(P, STOMP_UP, 1); mix(P, STOMP_DOWN, inn(t / 0.3, 2.6)); } else { mix(P, STOMP_DOWN, 1 - r); const k = kick(t, 0.3, 8); P.sq = 0.09 * k; P.y -= 0.1 * k * cos((t - 0.3) * 40); P.up = 0.1 * max(0, sin((t - 0.3) * 18)) * k; P.nx += 0.2 * k * sin((t - 0.3) * 40); } },
  windup_spray(P, h, t) { mix(P, { y: -0.2, cx: 0.15 }, S(0, 0.12, t)); mix(P, SPRAY_UP, back((t - 0.1) / 0.45)); P.cx -= 0.08 * S(0.4, 1, t); shake(P, h, S(0.4, 1, t)); },
  spray(P, h, t) { mix(P, SPRAY, 1); const u = sin(h.time * 3.2), j = sin(h.time * 70); P.cy += 0.42 * u; P.hy += 0.14 * u; P.Rf += 0.025 * j; P.z += 0.02 * j; P.Rw += 0.05 * j; },
  windup_charge(P, h, t) { mix(P, CHARGE_UP, back(t / 0.4)); const u = (h.time * 1.7) % 1, w = S(0.25, 0.4, t); P.rz += w * (u < 0.55 ? L(0.35, -0.35, u / 0.55) : L(-0.35, 0.35, S(0.55, 1, u))); P.ry += w * (u < 0.55 ? 0 : 0.35 * sin(PI * (u - 0.55) / 0.45)); P.nz += 0.08 * sin(h.time * 10) * w; P.z -= 0.15 * S(0.6, 1, t); shake(P, h, S(0.5, 1, t)); },
  charge(P, h) { run(P, h, 1.1, 0.75, 1.05); const c = cos(h.ph * TAU); mix(P, { Lf: 2.5, Lo: 0.5, Lb: 0.45, Lc: 0.1, Rf: 2.5, Ro: 0.5, Rb: 0.45, ip: 0.5, mo: 1, gr: 0.6, trk: 0 }, 1); P.Lf += 0.18 * c; P.Rf -= 0.18 * c; P.cy *= 0.6; },
  summon(P, h, t) { const w = back(t / 0.3) * (1 - S(0.82, 1, t)), j = sin(h.time * 13); mix(P, { y: -0.4, Lf: 0.4, Lb: 1.8, Rf: 0.4, Rb: 1.8, cx: 0.25 }, S(0, 0.12, t)); mix(P, { y: 0.04, hx: -0.1, sx: -0.15, cx: -0.25, nx: -0.15, Lf: 2.7, Lo: 0.75, Lb: 0.35, Lc: 0, Rf: 2.7, Ro: 0.75, Rb: 0.35, ip: 0.9, lz: 0.15, trk: 0, mo: 1, gr: 0 }, w); P.Lf += 0.14 * j * w; P.Rf += 0.14 * j * w; P.nz += 0.06 * j * w; },
  grab(P, h, t) { breathe(P, h, 0.6); mix(P, GRAB, 1); const j = S(0.2, 0.7, sin(h.time * 2.3)), k = sin(h.time * 17) * j; P.Lf += 0.07 * k; P.Lb += 0.05 * k; P.Rf += 0.12 * k; P.nz += 0.05 * sin(h.time * 3); P.ny += 0.06 * sin(h.time * 2.1); },
  stunned(P, h) { const q = h.time * 3.4, a = sin(q), b = cos(q); mix(P, { y: -0.34, Lf: 0.15, Lo: 0.35, Lb: 0.25, Lc: 0.1, Rf: 0.15, Ro: 0.35, Rb: 0.35, ip: 0.4, trk: 0, mo: 0.6, gr: 0, lx: 0.22, rx: -0.22, lw: -0.25, rw: 0.25 }, 1); P.x += 0.22 * a; P.z += 0.12 * b; P.hz -= 0.1 * a; P.cz -= 0.14 * sin(q - 0.7); P.cx += 0.12 + 0.12 * b; P.sx += 0.08; P.nz += 0.35 * sin(q - 1.3); P.nx += 0.2 * cos(q - 1.3); P.Lf += 0.35 * sin(q - 1); P.Rf += 0.35 * sin(q - 1.6); P.Lo += 0.2 * b; P.Ro -= 0.2 * b; const st = (h.time * 0.55) % 1; if (st < 0.25) { P.ly = 0.2 * sin(PI * st * 4); } else if (st > 0.5 && st < 0.75) P.ry = 0.2 * sin(PI * (st - 0.5) * 4); },
  hurt(P, h, t) { const w = out(t / 0.16) * (1 - S(0.5, 1, t)); mix(P, { y: -0.2, z: -0.38, hx: -0.3, sx: -0.25, cx: -0.3, cy: 0.35, nx: 0.3, nz: 0.2, Lf: 1.2, Lo: 1.2, Lb: 0.5, Lc: 0, Rf: 1.0, Ro: 1.25, Rb: 0.5, lz: 0.6, ly: 0.65, lp: -0.6, rz: -0.55, trk: 0, mo: 1, gr: 0 }, w); P.up = 0.25 * sin(PI * c01(t / 0.3)); P.nz += 0.15 * sin(t * 40) * (1 - t); },
  panic(P, h) { run(P, h, 1, -0.08, 0.8); const a = sin(h.time * 21), b = sin(h.time * 21 + 2.2); mix(P, { Lf: 2.75, Lo: 0.55, Lb: 0.55, Lc: 0, Rf: 2.75, Ro: 0.55, Rb: 0.55, ip: 0.8, trk: 0, mo: 1, gr: 0, cx: -0.1, nx: -0.12 }, 1); P.Lf += 0.42 * a; P.Lo += 0.4 * b; P.Lb += 0.35 * b; P.Rf += 0.42 * b; P.Ro += 0.4 * a; P.Rb += 0.35 * a; P.ny += 0.4 * sin(h.time * 9); P.nz += 0.12 * a; },
  defeat(P, h, t) { // stagger, plonk onto the backside, see stars
    const a = S(0, 0.3, t), b = inn((t - 0.3) / 0.25, 2), k = kick(t, 0.55, 7), n = h.time * 2.2, w = S(0.6, 0.8, t);
    mix(P, { y: -0.4, z: -0.25, hx: -0.2, cx: -0.25, nx: -0.2, Lf: 2.2, Lo: 0.9, Rf: 2.0, Ro: 1.0, Lc: 0, Lb: 0.4, Rb: 0.4, rz: -0.6, trk: 0, mo: 1 }, a * (1 - b)); if (t < 0.3) { P.x += 0.2 * sin(t * 30); P.Lf += 0.5 * sin(t * 42); P.Rf += 0.5 * cos(t * 42); }
    const sit = -(h.hipY - h.seat); mix(P, { y: sit, z: -0.55, hx: -0.12, sx: 0.22, cx: 0.28, nx: 0.1, Lf: 0.15, Lo: 0.6, Lb: 0.3, Lc: 0.1, Rf: 0.45, Ro: 0.75, Rb: 0.5, lz: h.leg * 1.35 - 0.55, lx: 0.4, ly: -0.05, lp: -1.15, rz: h.leg * 1.35 - 0.55, rx: -0.4, ry: -0.05, rp: -1.15, ip: 0.2, trk: 0, mo: 0.45, gr: 0 }, b); P.y += 0.22 * k * abs(sin((t - 0.55) * 16)); P.sq = 0.1 * k; P.nz += 0.22 * sin(n) * w; P.nx += 0.12 * cos(n) * w; P.cz += 0.05 * sin(n) * w;
  },
  phone(P, h) { breathe(P, h); const g = sin(h.time * 2.6) * S(-0.2, 0.6, sin(h.time * 0.9)); P.Lf = 0.3; P.Lo = h.earO; P.Lb = h.earB; P.Lt = 1.25; mix(P, { Lc: 0.85, nz: 0.14, ny: 0.1, cx: -0.02, trk: 0.4 }, 1); P.Rf += 0.35 + 0.4 * g; P.Rb += 0.25 * g; P.Ro += 0.12; P.mo = 0.35 + 0.35 * sin(h.time * 11) * sin(h.time * 3.1); P.x += 0.1 * sin(h.time * 0.9); },
};
/** seconds to blend INTO each anim: telegraphs ease in, strikes snap. */
export const FADE = { slam: 0.03, throw: 0.03, sweep: 0.03, stomp: 0.03, spray: 0.08, charge: 0.12, hurt: 0.05, defeat: 0.08, panic: 0.14, windup_slam: 0.1, windup_throw: 0.1, windup_sweep: 0.1, windup_stomp: 0.1, windup_spray: 0.1, windup_charge: 0.12, grab: 0.16, idle: 0.28, walk: 0.25, run: 0.2, look: 0.32, stunned: 0.2, phone: 0.3, summon: 0.1 };
export { stand };
