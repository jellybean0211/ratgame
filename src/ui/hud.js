// Corner HUD. set() is called every frame: values are compared first, the DOM is only touched when something changed.
import { icon } from './icons.js'; import { cut, esc } from './letters.js'; import { POWERS } from '../data/houses.js';
const h = (s) => { const d = document.createElement('template'); d.innerHTML = s.trim(); return d.content.firstElementChild; };
let eyeN = 0;
export const eyeSvg = (a) => { const id = `eye${eyeN = (eyeN + 1) % 64}`, g = 3 + a * 14, u = (24 - g).toFixed(1), d = (24 + g * 0.85).toFixed(1); const lid = `M3 24Q24 ${u} 45 24Q24 ${d} 3 24Z`; return `<clipPath id="${id}"><path d="${lid}"/></clipPath><path d="${lid}" class="ey"/><g clip-path="url(#${id})"><circle cx="24" cy="24" r="${(5 + a * 2).toFixed(1)}" class="pu"/><circle cx="22" cy="21.5" r="1.8" fill="var(--cream)"/></g><path d="M3 24Q24 ${u} 45 24M8 ${(19 - a * 4).toFixed(1)}L4 ${(15 - a * 5).toFixed(1)}M40 ${(19 - a * 4).toFixed(1)}L44 ${(15 - a * 5).toFixed(1)}M24 ${(21 - g * 0.5).toFixed(1)}V${(15 - g * 0.55).toFixed(1)}" class="li"/>`; };
export const pips = (room, total = 5) => Array.from({ length: total }, (_, i) => `<i class="${i + 1 < room ? 'done' : i + 1 === room ? 'now' : ''}">${i + 1 < room ? icon('nest') : i + 1 === room ? icon('pip') : ''}</i>`).join('');

export function buildHud(root, onPause) {
  const el = h(`<div class="hud" hidden>
    <div class="h-l"><div class="hp" role="img"></div><div class="pw ink-chip" hidden><span class="pw-i"></span><span class="pw-t"><b></b><span class="bar"><i></i></span></span></div></div>
    <div class="h-r"><div class="h-row"><div class="track ink-chip"><b class="hn"></b><span class="pips"></span></div><button class="pbtn" tabindex="-1" aria-label="Pause">${icon('pause')}</button></div>
      <div class="h-row counts"><span class="combo" aria-hidden="true"></span><span class="ct ct-c ink-chip">${icon('crumb')}<b>0</b></span><span class="ct ct-g ink-chip">${icon('golden')}<b>0</b></span><span class="ct ct-b ink-chip">${icon('colony')}<b>0</b></span></div>
      <div class="obj paper pB" hidden><span></span><b></b></div></div>
    <div class="h-c"><div class="boss" hidden><div class="boss-n paper pA"></div><div class="boss-b"><i></i></div></div><div class="eye ink-chip" hidden><svg viewBox="0 0 48 48" aria-hidden="true"></svg></div></div></div>`);
  root.append(el); const $ = (s) => el.querySelector(s), v = {};
  const hp = $('.hp'), pw = $('.pw'), eye = $('.eye'), boss = $('.boss'), obj = $('.obj'), combo = $('.combo');
  $('.pbtn').addEventListener('click', onPause); $('.pbtn').addEventListener('pointerdown', (e) => e.stopPropagation());
  const ch = (k, x) => (v[k] === x ? false : ((v[k] = x), true));
  const bump = (n, c = 'bump') => { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); };
  const count = (k, sel, x) => { if (x === undefined) return; const old = v[k]; if (ch(k, x)) { const n = $(sel); n.querySelector('b').textContent = x; if (old !== undefined && x > old) bump(n); } };
  return { el,
    show(b) { el.hidden = !b; },
    set(s) {
      if (s.hp !== undefined && s.maxHp !== undefined) { const old = v.hp, a = ch('hp', s.hp), b = ch('maxHp', s.maxHp); if (a || b) {
        if (b) hp.innerHTML = Array.from({ length: s.maxHp }, () => `<i>${icon('heart')}${icon('heartEmpty')}</i>`).join('');
        [...hp.children].forEach((n, i) => { n.classList.toggle('off', i >= s.hp); if (!b && old !== undefined && ((i >= s.hp && i < old) || (i < s.hp && i >= old))) (n.classList.remove('lose', 'gain'), bump(n, i >= s.hp ? 'lose' : 'gain')); });
        hp.classList.toggle('low', s.hp <= 1 && s.maxHp > 1); hp.setAttribute('aria-label', `${s.hp} of ${s.maxHp} hearts`); } }
      if (ch('power', s.power || null)) { const P = POWERS[s.power]; pw.hidden = !P; if (P) { pw.querySelector('.pw-i').innerHTML = `<span class="badge" style="--pc:${P.color}">${icon(s.power)}</span>`; pw.querySelector('b').textContent = P.name; bump(pw); } }
      const pt = s.powerTime == null ? -1 : Math.round(Math.min(1, Math.max(0, s.powerTime)) * 40) / 40; if (ch('pt', pt)) { const bar = pw.querySelector('.bar'); bar.hidden = pt < 0; bar.firstElementChild.style.width = `${pt * 100}%`; }
      count('cheese', '.ct-c', s.cheese); count('golden', '.ct-g', s.golden); count('colony', '.ct-b', s.colony);
      if (s.house !== undefined && ch('house', s.house)) $('.hn').textContent = `House ${s.house}`;
      if (s.room !== undefined && ch('room', s.room)) { $('.pips').innerHTML = pips(s.room); $('.pips').setAttribute('aria-label', `Room ${s.room} of 5`); }
      const o = s.objective; if (ch('obj', o ? `${o.text}|${o.have}|${o.need}` : '')) { obj.hidden = !o?.text; if (o) { const done = o.need > 0 && o.have >= o.need; obj.querySelector('span').textContent = o.text; const b = obj.querySelector('b'); b.innerHTML = o.need > 1 || done ? (done ? icon('tick') : `${o.have}/${o.need}`) : ''; b.hidden = !b.innerHTML; obj.classList.toggle('done', done); if (v.objText === o.text) bump(b); else bump(obj, 'in'); v.objText = o.text; } }
      const al = s.spotted ? 1 : Math.round((s.alert || 0) * 20) / 20; if (ch('alert', al)) { eye.hidden = al <= 0; if (al > 0) eye.firstElementChild.innerHTML = eyeSvg(0.25 + 0.75 * al); eye.style.setProperty('--a', al); }
      if (ch('spotted', !!s.spotted)) eye.classList.toggle('hot', !!s.spotted);
      const B = s.boss; if (ch('bossN', B?.name || '')) { boss.hidden = !B; if (B) boss.querySelector('.boss-n').textContent = B.name; }
      if (B && ch('bossHp', `${B.hp}/${B.max}`)) { const f = Math.max(0, B.hp / B.max); boss.querySelector('.boss-b').style.setProperty('--n', B.max <= 16 ? B.max : 0); boss.querySelector('.boss-b i').style.width = `${f * 100}%`; if (v.bossF > f) bump(boss, 'shake'); v.bossF = f; }
      const c = s.combo >= 3 ? s.combo : 0; if (ch('combo', c)) { combo.innerHTML = c ? cut(`×${c}`) : ''; if (c) bump(combo); }
    } };
}
export { h, esc };
