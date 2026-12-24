import { Renderer } from './engine/render.js'; import { input } from './engine/input.js'; import { audio } from './audio/audio.js'; import { ui } from './ui/ui.js'; import { Game, preload } from './game/game.js';
import h1 from './data/houses1.js'; import h2 from './data/houses2.js'; import h3 from './data/houses3.js'; import h4 from './data/houses4.js';
const q = new URLSearchParams(location.search), canvas = document.getElementById('game'), load = document.getElementById('loading'), bar = document.getElementById('bar');
const paint = () => new Promise((r) => setTimeout(r, 16)), prog = (f) => { bar.style.width = Math.round(f * 100) + '%'; };
async function boot() {
  prog(0.12); await paint(); const rr = new Renderer(canvas); input.init(canvas); prog(0.25); await paint(); let U = ui;
  if (q.has('bot')) { const { stubUI } = await import('./game/bot.js'); U = stubUI(); }
  window.__in = input; const game = (window.game = new Game(rr, U, [...h1, ...h2, ...h3, ...h4])); prog(0.6); await paint(); await preload((f) => prog(0.6 + f * 0.35));
  const gesture = () => audio.init(); addEventListener('pointerdown', gesture); addEventListener('keydown', gesture);
  const pause = (b) => { if (b && (game.mode !== 'play' || game.paused)) return; game.paused = b; if (b) { game.pl.stopGulp(); game.pl.stopEmber(); } ui.pause(b, b ? { house: game.house.name, room: game.room.def.name, objective: game.room.def.objective.text } : undefined); input._down.clear(); input.poll(); };
  game.onPause = () => pause(true); if (!q.has('bot')) addEventListener('blur', () => pause(true)); canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload()); document.addEventListener('visibilitychange', () => { if (document.hidden && !q.has('bot')) pause(true); });
  U.init(document.getElementById('ui'), { settings: game.settings, start: () => { U.hideTitle(); game.begin(true); }, continue: () => { U.hideTitle(); game.begin(false); }, resume: () => pause(false), restartRoom: () => { pause(false); const k = game.epoch; game.wipe(async () => { if (k === game.epoch) game.respawn(); }); }, quit: () => { ui.pause(false); game.quit(); }, pause: () => pause(true), setting: (k, v) => game.setting(k, v), pickUpgrade() {}, advance() {} });
  input.touch = U.touch; let last = performance.now(), idle = 0; prog(1); load.classList.add('gone'); setTimeout(() => load.remove(), 600);
  if (q.has('bot')) { const { runBot } = await import('./game/bot.js'); return runBot(game, q); }
  game.startTitle(); if (q.has('house')) { game.save.house = +q.get('house'); game.save.room = +(q.get('room') || 1) - 1; ui.hideTitle(); game.begin(false); }
  rr.r.setAnimationLoop((t) => { const dt = Math.max(0.001, (t - last) / 1000); last = t; let left = Math.min(dt, 0.1); do { const h = Math.min(left, 1 / 30); game.step(h); left -= h; } while (left > 1e-4); if (!game.paused || (++idle & 7) === 0) rr.render(dt); });
}
boot().catch((e) => { console.error(e); document.getElementById('loadmsg').textContent = /WebGL/i.test(e.message) ? 'Crumb Street needs WebGL 2. Turn on hardware acceleration or try another browser.' : 'Something broke while loading: ' + e.message; });
