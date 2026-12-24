// Crumb Street UI: a DOM overlay above the canvas. See "UI API" in docs/ARCHITECTURE.md. Extras: ui.settings, ui.modal, ui.device, ui.irisAt
import { audio } from '../audio/audio.js';
import { icon, ICONS } from './icons.js'; import { cut, esc } from './letters.js'; import { buildHud, h } from './hud.js'; import { buildTouch, touch } from './touch.js';
import { open, close, isOpen, device, guarded, hooks } from './nav.js'; import { HOWTO, credits, keyed, caps, capsFor, fmtTime, KEYS } from './pages.js';

let root, L = {}, on = {}, hud, pad, hudOn = false; // L = layers: fx, scr, iris, live
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (t) => { if (L.live) L.live.textContent = t; };
const call = (k, ...a) => { try { return on[k]?.(...a); } catch (e) { console.error(e); } };

// ---------- settings ----------
const STORE = 'crumbstreet.settings', settings = { music: 0.7, sfx: 0.8, shake: 1, quality: 'auto', assist: false };
try { Object.assign(settings, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* private mode */ }
function setting(k, v) { settings[k] = v; if (k === 'music' || k === 'sfx') audio.setVolume({ [k]: v }); if (!on.settings) try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* ignore */ } call('setting', k, v); }

// ---------- screens ----------
function screen(cls, html, opt = {}, acts = {}) {
  const el = h(`<div class="scr ${cls}" role="dialog" aria-modal="true" aria-label="${esc(opt.label || cls)}">${html}</div>`); L.scr.append(el);
  const s = { el, done: false, close(quiet) { if (s.done) return; s.done = true; close(s.layer); el.classList.add('out'); setTimeout(() => el.remove(), quiet || calm() ? 0 : 280); } };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b || b.disabled || s.done) return; const a = b.dataset.act; audio.sfx(a === 'back' ? 'ui_back' : 'ui_ok'); acts[a]?.(b); });
  s.layer = open(el, opt); return s;
}
const btn = (act, label, { sub = '', first = false, cls = '', ic = '' } = {}) => `<button class="btn paper ${cls}" data-nav data-act="${act}" ${first ? 'data-first' : ''}>${ic ? icon(ic) : ''}<span>${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
const back = () => `<button class="btn paper small b-back" data-nav data-act="back">${icon('back')}<span>Back</span></button>`;
const panel = (title, body, foot = '', cls = '') => `<div class="panel paper pBig ${cls}"><h2 class="p-title">${cut(title)}</h2><div class="p-body">${body}</div>${foot ? `<div class="p-foot">${foot}</div>` : ''}</div>`;

const BITE = [[383, -4], [403, 9], [418, 30]], hole = (id, r) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="-30" y="-30" width="520" height="200"><path d="M-30-30h520v200h-520Z" fill="#fff"/>${BITE.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</mask>`;
const bitten = () => cut('Crumb', { jitter: 1.5 }).replace(/(<svg[^>]*>)/, `$1${hole('biteA', 12)}${hole('biteB', 20)}`).replace('class="cb"', 'class="cb" mask="url(#biteA)"').replace('class="cs"', 'class="cs" mask="url(#biteA)"').replace('class="cf"', 'class="cf" mask="url(#biteB)"');
const LOGO = () => `<div class="logo" role="img" aria-label="Crumb Street"><div class="lg-rat">${icon('pip')}</div><div class="lg-1">${bitten()}</div><div class="lg-2">${cut('Street', { jitter: 1.3 })}</div><svg class="lg-bits" viewBox="0 0 60 40" aria-hidden="true"><g fill="var(--cheese)" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"><path d="M6 8l9-4 5 8-8 5ZM30 20l7-3 4 6-6 5ZM14 28l5-2 2 5-5 2Z"/></g></svg></div>`;

let titleS = null, pauseS = null;
function confirmBox(title, text, yes, no, fn) { const s = screen('confirm', panel(title, `<p>${text}</p>`, btn('back', no, { first: true }) + btn('yes', yes, { cls: 'hotb' }), 'slim'), { back: () => { audio.sfx('ui_back'); s.close(); }, label: title }, { back: () => s.close(), yes: () => { s.close(); fn(); } }); }

function howto() {
  let i = 0; const s = screen('howto', panel('How to play', `<div class="tabs">${HOWTO.map(([n], k) => `<button class="tab" data-nav data-act="tab" data-i="${k}" ${k ? '' : 'data-first'}>${n}</button>`).join('')}</div><div class="page"></div>`, back(), 'wide'),
    { back: () => { audio.sfx('ui_back'); s.close(); }, label: 'How to play', move: (dx) => { if (!dx) return false; go(i + dx, true); audio.sfx('ui_move'); return true; } }, { back: () => s.close(), tab: (b) => go(+b.dataset.i, true) });
  const pg = s.el.querySelector('.page'), tabs = [...s.el.querySelectorAll('.tab')];
  const go = (n, f) => { i = (n + HOWTO.length) % HOWTO.length; pg.innerHTML = HOWTO[i][1](); pg.dataset.p = i; pg.scrollTop = 0; tabs.forEach((t, k) => { t.classList.toggle('sel', k === i); t.setAttribute('aria-pressed', k === i); }); if (f) tabs[i].focus({ preventScroll: true }); tabs[i].scrollIntoView({ block: 'nearest', inline: 'center' }); };
  go(0);
}

function settingsScreen() {
  const slide = (k, name) => `<div class="set" data-nav data-k="${k}" role="slider" tabindex="0" aria-label="${name}" aria-valuemin="0" aria-valuemax="100"><b>${name}</b><span class="sl"><i></i></span><em></em></div>`;
  const pick = (k, name, opts, note = '') => `<div class="set" data-nav data-k="${k}" role="group" tabindex="0" aria-label="${name}"><b>${name}${note ? `<small>${note}</small>` : ''}</b><span class="seg">${opts.map(([v, n]) => `<button tabindex="-1" data-v="${v}">${n}</button>`).join('')}</span></div>`;
  const s = screen('settings', panel('Settings', slide('music', 'Music') + slide('sfx', 'Sounds') + slide('shake', 'Camera shake') + pick('quality', 'Graphics', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]) + pick('assist', 'Assist mode', [['false', 'Off'], ['true', 'On']], 'Extra hearts, slower humans'), back()), { back: () => { audio.sfx('ui_back'); s.close(); }, ok: () => { const c = document.activeElement; if (c?._ok) c._ok(); else c?.click?.(); }, label: 'Settings' }, { back: () => s.close() });
  for (const el of s.el.querySelectorAll('.set')) {
    const k = el.dataset.k, sl = el.querySelector('.sl');
    if (sl) {
      const draw = () => { const v = Math.round(settings[k] * 100); sl.firstElementChild.style.width = `${v}%`; el.querySelector('em').textContent = v ? `${v}%` : 'Off'; el.setAttribute('aria-valuenow', v); };
      const set = (v, snd = true) => { v = Math.round(Math.min(1, Math.max(0, v)) * 20) / 20; if (v === settings[k]) return; setting(k, v); draw(); if (snd) audio.sfx(k === 'sfx' ? 'crumb' : 'ui_move'); };
      const at = (e) => { const r = sl.getBoundingClientRect(); set((e.clientX - r.x) / r.width, k !== 'sfx'); }; let drag = false;
      el._adj = (d) => set(settings[k] + d * 0.1); el._ok = () => set(settings[k] >= 1 ? 0 : settings[k] + 0.25);
      sl.addEventListener('pointerdown', (e) => { drag = true; sl.setPointerCapture?.(e.pointerId); at(e); }); sl.addEventListener('pointermove', (e) => drag && at(e)); sl.addEventListener('pointerup', () => { drag = false; if (k === 'sfx') audio.sfx('crumb'); }); sl.addEventListener('pointercancel', () => { drag = false; }); draw();
    } else {
      const bs = [...el.querySelectorAll('.seg button')], val = (b) => (k === 'assist' ? b.dataset.v === 'true' : b.dataset.v), cur = () => bs.findIndex((b) => val(b) === settings[k]);
      const draw = () => bs.forEach((b, i) => { b.classList.toggle('sel', i === cur()); b.setAttribute('aria-pressed', i === cur()); }), set = (i) => { i = Math.min(bs.length - 1, Math.max(0, i)); if (i === cur()) return; setting(k, val(bs[i])); draw(); audio.sfx('ui_ok'); };
      el._adj = (d) => set(cur() + d); el._ok = () => set((cur() + 1) % bs.length); bs.forEach((b, i) => b.addEventListener('click', () => { set(i); el.focus({ preventScroll: true }); })); draw();
    }
  }
}

// ---------- iris: the hole is Pip's head ----------
const EAR = (() => { const c = 0.8, r = 0.52, d = Math.hypot(c, c), a = Math.acos((d * d + 1 - r * r) / (2 * d)), m = Math.atan2(-c, c); return { r, p: [m + a, m - a, Math.PI - (m - a), Math.PI - (m + a)].map((t) => [Math.cos(t), Math.sin(t)]) }; })();
function irisPath(x, y, R) { if (R < 0.5) return ''; const P = EAR.p.map(([a, b]) => `${(x + a * R).toFixed(1)} ${(y + b * R).toFixed(1)}`), r = (EAR.r * R).toFixed(1), q = R.toFixed(1); return `M${P[0]}A${r} ${r} 0 1 0 ${P[1]}A${q} ${q} 0 0 0 ${P[2]}A${r} ${r} 0 1 0 ${P[3]}A${q} ${q} 0 1 0 ${P[0]}Z`; }
function tween(ms, f) { return new Promise((res) => { const t0 = performance.now(); let over = false; const fin = () => { if (!over) { over = true; f(1); res(); } }; const go = (t) => { if (over) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)); if (k >= 1) fin(); else { f(k); requestAnimationFrame(go); } }; requestAnimationFrame(go); setTimeout(fin, ms + 120); }); } // the timer covers hidden tabs
let wiping = Promise.resolve();
async function doWipe(fn, at) {
  const W = innerWidth, H = innerHeight, svg = L.iris, c = at || ui.irisAt || { x: 0.5, y: 0.56 }, x = c.x * W, y = c.y * H, R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * 1.02; let err;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); const [a, b] = svg.children, rest = Math.min(W, H) * 0.13;
  const set = (r, px = x, py = y) => { const d = irisPath(px, py, r); a.setAttribute('d', `M-9-9H${W + 9}V${H + 9}H-9Z${d}`); b.setAttribute('d', d); }; svg.style.opacity = 1; svg.style.display = 'block';
  if (calm()) { set(0); await tween(220, (k) => { svg.style.opacity = k; }); } else { audio.sfx('whoosh', { vol: 0.6 }); await tween(430, (k) => set(R + (rest - R) * (1 - (1 - k) ** 3))); await tween(130, () => set(rest)); await tween(170, (k) => set(rest * (1 + 0.25 * Math.sin(k * 3.1) * (1 - k)) * (1 - k * k))); }
  try { await fn?.(); } catch (e) { err = e; }
  await wait(60); if (calm()) await tween(260, (k) => { svg.style.opacity = 1 - k; }); else { const o = ui.irisAt || c; await tween(520, (k) => set(R * 1.6 * k ** 2.2, o.x * W, o.y * H)); }
  svg.style.display = 'none'; if (err) throw err;
}

// ---------- fx helpers ----------
let tipT = 0, tipEl = null, cardT = 0, wrEl = null;
const drop = (el, ms = 260) => { if (!el || el._out) return; el._out = true; el.classList.add('out'); setTimeout(() => el.remove(), calm() ? 0 : ms); };
const RANK = { S: 'Big cheese', A: 'Extra mature', B: 'Mature', C: 'Medium', D: 'Mild' };
const TOAST = { golden: 'golden', heart: 'heart', bad: 'caught', power: 'power', good: 'tick', warn: 'scream', nest: 'nest', colony: 'colony', crumb: 'crumb' };
const syncTouch = () => { if (root) root.toggleAttribute('data-menu', isOpen()); pad?.show(hudOn && device.kind === 'touch' && !isOpen()); };

export const ui = {
  touch, settings, irisAt: null,
  /** true while a menu, dialog or card wants the input: pause the game's own controls */
  get modal() { return isOpen(); }, get device() { return device.kind; }, keys: KEYS,
  init(el, handlers = {}) {
    if (handlers.settings) { Object.assign(settings, handlers.settings); settings.shake = +settings.shake; } // the game may own the saved settings
    if (root) { on = handlers; return ui; } root = el || document.body.appendChild(document.createElement('div')); on = handlers; root.id ||= 'ui'; root.classList.add('cs-ui');
    const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Grandstander:wght@600..900&display=swap'; document.head.append(f); // async: offline play never waits for it
    if (![...document.querySelectorAll('link[rel=stylesheet]')].some((l) => /css\/style\.css/.test(l.href))) { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = new URL('../../css/style.css', import.meta.url).href; document.head.append(c); }
    const pauseReq = () => { if (on.pause) call('pause'); else dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); };
    hud = buildHud(root, pauseReq); pad = buildTouch(root);
    for (const k of ['fx', 'scr']) root.append((L[k] = h(`<div class="l-${k}"></div>`)));
    L.fx.innerHTML = '<div class="toasts"></div><div class="mid"></div><div class="tips"></div>';
    root.append((L.iris = h('<svg class="iris" preserveAspectRatio="none" aria-hidden="true"><path fill-rule="evenodd" fill="var(--ink)"/><path fill="none" stroke="var(--cheese)" stroke-width="7" stroke-linejoin="round"/></svg>')), (L.live = h('<div class="sr" aria-live="polite"></div>')));
    device.onchange = () => { root.dataset.device = device.kind; syncTouch(); }; root.dataset.device = device.kind; hooks.layers = syncTouch;
    const wake = () => audio.init(); for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, wake, { capture: true, passive: true });
    audio.setVolume({ music: settings.music, sfx: settings.sfx }); return ui;
  },

  title({ hasSave = false, houseIndex = 0, percent = 0 } = {}) {
    ui.hideTitle(true); const go = (fn) => { ui.hideTitle(); fn(); };
    const pct = Math.round(percent > 0 && percent <= 1 && !Number.isInteger(percent) ? percent * 100 : percent);
    titleS = screen('title', `<div class="t-col">${LOGO()}<div class="menu">${hasSave ? btn('continue', 'Continue', { sub: `House ${Math.min(20, Math.max(1, houseIndex))} of 20, ${pct}% infested`, first: true, cls: 'big' }) : ''}${btn('new', hasSave ? 'New game' : 'Start sneaking', { cls: hasSave ? '' : 'big', first: !hasSave })}${btn('how', 'How to play')}${btn('set', 'Settings')}</div></div><p class="hint">${caps(['↑', '↓'])} choose ${caps(['Enter'])} select</p>`, { label: 'Crumb Street' }, {
      continue: () => go(() => call('continue')), how: howto, set: settingsScreen,
      new: () => (hasSave ? confirmBox('Start over?', 'Every nest, wedge and upgrade you have collected will be gone.', 'Start over', 'Keep my nests', () => go(() => call('start', true))) : go(() => call('start', true))),
    });
  },
  hideTitle(quiet) { titleS?.close(quiet); titleS = null; },

  hud: { show(b) { hudOn = !!b; hud?.show(hudOn); syncTouch(); if (!b) { drop(tipEl); tipEl = null; } }, set(s) { hud?.set(s); if (hudOn && pad) pad.label('action', ...(s.can ? ['swallow', s.can > 1 ? 'Pop out' : 'Climb in'] : s.power && !s.full ? ['drop', 'Drop'] : ['swallow', 'Swallow'])); } },

  tip(text, secs = 4, keys) {
    clearTimeout(tipT); drop(tipEl); tipEl = null; if (!text) return;
    const k = keys ? `<span class="tk">${[].concat(keys).map((x) => (KEYS[x] ? capsFor(x) : device.kind === 'keyboard' ? caps([x]) : keyed(String(x)))).join('')}</span>` : '';
    tipEl = h(`<div class="tip paper pB">${k}<span>${keyed(text)}</span></div>`); L.fx.querySelector('.tips').append(tipEl); say(text); const me = tipEl; tipT = setTimeout(() => { drop(me); if (tipEl === me) tipEl = null; }, secs * 1000);
  },
  toast(text, kind = 'info') { const box = L.fx.querySelector('.toasts'), ic = TOAST[kind] || (ICONS[kind] ? kind : ''), t = h(`<div class="toast ink-chip k-${esc(kind)}">${ic ? icon(ic) : ''}<span>${esc(text)}</span></div>`); while (box.children.length > 2) box.firstElementChild.remove(); box.append(t); say(text); setTimeout(() => drop(t), 2600); },
  card({ kicker = '', title = '', sub = '', small = false } = {}, secs = 3.5) { clearTimeout(cardT); L.fx.querySelectorAll('.card').forEach((c) => drop(c)); const c = h(`<div class="card ${small ? 'small' : ''}">${kicker ? `<div class="c-k paper pA">${esc(kicker)}</div>` : ''}<div class="c-t ${title.length > 18 ? 'long' : ''}">${cut(title)}</div>${sub ? `<div class="c-s paper pB">${esc(sub)}</div>` : ''}</div>`); L.fx.querySelector('.mid').append(c); say(`${kicker} ${title}. ${sub}`); cardT = setTimeout(() => drop(c, 400), secs * 1000); return wait(secs * 1000); },
  banner(text, kind = 'good') { L.fx.querySelectorAll('.banner').forEach((b) => b.remove()); const b = h(`<div class="banner k-${esc(kind)} ${text.length > 13 ? 'long' : ''}"><span class="bn-bg"></span>${cut(text, { jitter: 1.4 })}</div>`); L.fx.querySelector('.mid').append(b); say(text); setTimeout(() => drop(b, 350), kind === 'spotted' || kind === 'bad' ? 1100 : 2000); },
  wriggle(p) {
    if (p == null) { drop(wrEl); wrEl = null; return; }
    if (!wrEl) { drop(tipEl); tipEl = null; wrEl = h(`<button class="wriggle" tabindex="-1"><span class="w-t">${cut('Wriggle!', { jitter: 1.6 })}</span><span class="w-b"><i></i></span><span class="w-k">${device.kind === 'touch' ? '<b>Tap, tap, tap!</b>' : `${capsFor('jump')}<b>Mash it!</b>${capsFor('gulp')}`}</span></button>`); wrEl.addEventListener('pointerdown', (e) => { e.preventDefault(); touch.jump = true; setTimeout(() => { touch.jump = false; }, 60); }); L.fx.append(wrEl); }
    const v = Math.round(Math.min(1, Math.max(0, p)) * 50) / 50; if (wrEl._v !== v) { wrEl._v = v; wrEl.querySelector('i').style.width = `${v * 100}%`; }
  },
  /** ui.wipe(asyncFn, {x, y}?): x, y = Pip on screen in 0..1. Set ui.irisAt during fn to open on a new spot. */
  wipe(fn, at) { const p = wiping.then(() => doWipe(fn, at)); wiping = p.catch(() => {}); return p; },

  dialog(lines) {
    lines = (lines || []).filter((l) => l?.text); if (!lines.length) return Promise.resolve();
    return new Promise((res) => {
      let i = -1, n = 0, timer = 0, full = ''; clearTimeout(tipT); drop(tipEl); tipEl = null;
      const next = () => { if (n < full.length) { show(full.length); return; } if (++i >= lines.length) { end(); return; } line(); };
      const end = () => { clearInterval(timer); s.close(); res(); };
      const s = screen('dialog', `<button class="dl-skip" tabindex="-1" data-act="skip">Skip${device.kind === 'touch' ? '' : ` ${capsFor('back')}`}</button><div class="dl paper pBig"><div class="dl-who"><span class="dl-i"></span><b></b></div><p aria-hidden="true"><span class="a"></span><span class="z"></span></p><span class="dl-n">${icon('crumb')}</span></div>`, { focus: false, guard: 120, ok: next, back: () => { audio.sfx('ui_back'); end(); }, label: 'Conversation' }, { skip: end });
      s.el.addEventListener('click', (e) => { if (!e.target.closest('.dl-skip') && !s.done) next(); });
      const box = s.el.querySelector('.dl'), A = box.querySelector('.a'), Z = box.querySelector('.z'); let pitch = 1;
      const show = (k) => { n = k; A.textContent = full.slice(0, n); Z.textContent = full.slice(n); box.classList.toggle('ready', n >= full.length); if (n >= full.length) clearInterval(timer); };
      const line = () => {
        const d = lines[i], pip = d.who === 'pip', name = d.name || (pip ? 'Pip' : 'Homeowner'); full = String(d.text); pitch = pip ? 1.7 : 0.62 + ([...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 9) * 0.07;
        box.classList.toggle('pip', pip); box.querySelector('.dl-i').innerHTML = pip ? icon('pip') : cut(name.replace(/^(The|Mr\.?|Miss|Dr\.?|Madame|Captain|Professor|Granny|Big|Chef|Old)\s+/i, '')[0] || '?', { jitter: 1.5 }); box.querySelector('.dl-who b').textContent = name; say(`${name}: ${full}`);
        box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); show(calm() ? full.length : 0); clearInterval(timer); if (n >= full.length) return;
        let hold = 0; timer = setInterval(() => { if (hold > 0) { hold--; return; } const c = full[n]; show(n + 1); if (/[.!?]/.test(c) && n < full.length) hold = 8; else if (c === ',') hold = 4; if (n % 3 === 1 && /\w/.test(c)) audio.sfx('talk', { pitch: pitch * (0.94 + Math.random() * 0.12) }); }, 24);
      };
      next();
    });
  },

  results(r = {}) {
    return new Promise((res) => {
      const g = Math.min(5, r.golden ?? 0), rank = String(r.rank ?? 'B'), title = r.title || r.name || r.house || 'House infested', big = rank.length <= 2;
      const rows = [['clock', 'Time', r.time ?? 0, fmtTime], ['crumb', 'Cheese', r.cheese ?? 0, (v) => Math.round(v) + (r.cheeseTotal ? `/${r.cheeseTotal}` : '')], ['caught', 'Times caught', r.caught ?? 0, (v) => String(Math.round(v))]];
      if (r.scares != null) rows.push(['scream', 'Humans scared off', r.scares, (v) => String(Math.round(v))]);
      if (r.colony != null) rows.push(['colony', 'Family so far', r.colony, (v) => String(Math.round(v))]);
      const s = screen('results', `<div class="panel paper pBig r-card"><div class="r-kick paper pA">House infested</div><h2 class="p-title">${cut(typeof title === 'number' ? `House ${title}` : title)}</h2><ul class="r-rows">${rows.map(([ic, n], i) => `<li style="--d:${i}">${icon(ic)}<span>${n}</span><b></b></li>`).join('')}</ul><div class="r-gold" role="img" aria-label="${g} of 5 golden wedges">${Array.from({ length: 5 }, (_, i) => `<i class="${i < g ? 'got' : ''}" style="--d:${i}">${icon(i < g ? 'golden' : 'goldenEmpty')}</i>`).join('')}</div><small class="r-cap">${g === 5 ? 'All five golden cheeses: a second treat!' : 'Find all five golden cheeses for a second treat'}</small><div class="p-foot">${btn('go', 'Carry on', { first: true })}</div><div class="stamp ${big ? '' : 'word'}" aria-label="Rank ${esc(rank)}"><span>${big ? cut(rank, { jitter: 0.4 }) : ''}<b>${esc(big ? RANK[rank[0]] || 'Rank' : rank)}</b></span></div></div>`, { guard: 450, label: 'Results', ok: () => go() }, { go: () => go() });
      let step = 0; const timers = [], bs = [...s.el.querySelectorAll('.r-rows b')], T = (f, ms) => timers.push(setTimeout(f, ms)), put = (i, k) => { bs[i].textContent = rows[i][3](rows[i][2] * k); };
      const finish = () => { step = 1; timers.forEach(clearTimeout); rows.forEach((_, i) => put(i, 1)); s.el.classList.add('all'); audio.sfx('slam'); };
      const go = () => { if (!step) { finish(); return; } s.close(); res(); };
      rows.forEach((_, i) => { put(i, 0); T(() => { tween(420, (k) => { if (!step) put(i, k); }); audio.sfx('crumb', { pitch: 1 + i * 0.12 }); }, 350 + i * 320); });
      for (let i = 0; i < g; i++) T(() => audio.sfx('golden', { vol: 0.5, pitch: 1 + i * 0.12 }), 400 + rows.length * 320 + i * 150); T(() => { if (!step) finish(); }, calm() ? 50 : 700 + rows.length * 320 + 750);
    });
  },

  upgrades(list, note) {
    return new Promise((res) => {
      const s = screen('upgrades', `<h2 class="u-h">${cut('Pick a treat')}</h2>${note ? `<p class="u-n paper pA">${esc(note)}</p>` : ''}<div class="u-row">${list.map((u, i) => { const lv = u.level ?? 0; return `<button class="up paper pBig u${i}" data-nav data-act="pick" data-id="${esc(u.id)}" style="--d:${i}" ${i ? '' : 'data-first'}><span class="up-i">${icon(ICONS[u.icon] ? u.icon : u.id)}</span><span class="up-x"><b>${esc(u.name)}</b><small>${esc(u.desc || '')}</small></span><span class="up-l">${lv ? `Level ${lv + 1}` : 'New'}<em>${Array.from({ length: Math.max(3, lv + 1) }, (_, k) => `<i class="${k < lv ? 'on' : k === lv ? 'nx' : ''}"></i>`).join('')}</em></span></button>`; }).join('')}</div>`, { guard: 600, label: 'Pick an upgrade' }, {
        pick: (b) => { if (s.picked) return; s.picked = true; b.classList.add('win'); s.el.classList.add('chosen'); audio.sfx('upgrade'); setTimeout(() => { s.close(); call('pickUpgrade', b.dataset.id); res(b.dataset.id); }, calm() ? 120 : 620); } });
    });
  },

  pause(b, info = {}) {
    if (!b) { pauseS?.close(); pauseS = null; return; } if (pauseS) return; info ||= {};
    const shut = (k) => { ui.pause(false); call(k); }, res = () => { audio.sfx('ui_back'); shut('resume'); };
    const line = [info.houseName || (info.house ? (typeof info.house === 'number' ? `House ${info.house}` : info.house) : ''), info.roomName || (info.room ? (typeof info.room === 'number' ? `Room ${info.room} of 5` : info.room) : ''), info.objective].filter(Boolean).map(esc).join('<br>');
    pauseS = screen('pause', `<div class="panel paper pBig p-side"><h2 class="p-title">${cut('Hiding')}</h2>${line ? `<p class="p-where">${line}</p>` : ''}<div class="menu">${btn('resume', 'Back to mischief', { first: true })}${btn('restart', 'Restart room')}${btn('set', 'Settings')}${btn('how', 'How to play')}${btn('quit', 'Quit to title', { sub: 'Your last nest is saved' })}</div></div>`, { back: res, start: res, label: 'Paused' }, { resume: () => shut('resume'), restart: () => shut('restartRoom'), set: settingsScreen, how: howto, quit: () => shut('quit') });
  },

  ending(stats = {}) {
    return new Promise((res) => {
      let y = 0, raf = 0, held = 0, last = 0; const fin = () => { cancelAnimationFrame(raf); s.close(); res(); };
      const s = screen('ending', `<div class="cr" tabindex="-1">${credits(stats)}</div><div class="cr-foot">${btn('go', 'Back to the street', { first: true })}</div>`, { guard: 1500, label: 'The end', move: (dx, dy) => { if (dy) { held = performance.now(); cr.scrollBy({ top: dy * cr.clientHeight * 0.3, behavior: 'smooth' }); } return true; } }, { go: fin });
      const cr = s.el.querySelector('.cr'), hold = () => { held = performance.now(); }; for (const t of ['wheel', 'pointerdown', 'touchmove']) cr.addEventListener(t, hold, { passive: true });
      const roll = (t) => { raf = requestAnimationFrame(roll); const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t; if (performance.now() - held < 2500 || calm()) { y = cr.scrollTop; return; } y += dt * innerHeight * 0.055; cr.scrollTop = y; }; setTimeout(() => { raf = requestAnimationFrame(roll); }, 2600);
    });
  },
};
export default ui;
