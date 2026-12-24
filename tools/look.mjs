// Scripted playtest with screenshots (software GL, so the game is stepped by hand, not in real time).
//   node tools/look.mjs <house 1-20> <room 1-5> <out.png> "<step>|<step>|..." [WxH]
// Each step is JS with: g (the Game), step(seconds, inputs) and hold/tap inputs {x,z,jump,gulp,action,dodge,sneak}; jump:'tap' presses once.
// One screenshot is taken after every step (out.png, out1.png, out2.png ...). console.log inside a step prints to the terminal.
//   e.g. node tools/look.mjs 1 2 /tmp/a.png "step(2)|step(1,{x:1})|step(.6,{x:1,gulp:1})|console.log(g.pl.pos.x - g.room.ox, g.pl.full)"
// House 0 = title screen (no stepping needed).  Env: DIALOG=1 keeps the intro dialog; V=1 prints all console output.
import { createRequire } from 'node:module'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'); const [H, R, out, script = '', size = '1280x720'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const s = await serve(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width, height } });
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'log' || process.env.V) console.log(m.text()); }); p.on('pageerror', (e) => { console.log('PAGEERROR', e.message, e.stack); });
await p.goto(`http://localhost:${s.port}/${+H ? `?house=${H}&room=${R}` : ''}`); await p.waitForFunction(() => window.game?.rr, null, { timeout: 60000 });
await p.evaluate((d) => { const g = window.game; if (!d) g.ui.dialog = async () => {}; g.fast = true; g.rr.auto = false; g._r = g.rr.render.bind(g.rr); g.rr.render = () => {}; }, !!process.env.DIALOG);
await p.waitForFunction((t) => window.game?.mode === (t ? 'play' : 'title'), +H, { timeout: 90000, polling: 100 });
await p.evaluate(() => { const g = window.game, B = {}; g.rr.r.setAnimationLoop(null); g.fast = false; window.step = (t, o = {}) => { for (let i = 0; i < t * 60; i++) { g.bot = { update: () => { for (const k in B) delete B[k]; Object.assign(B, o); if (o.jump === 'tap') B.jump = i === 0; } }; window.__in.bot = B; g.step(1 / 60); } }; });
let n = 0; for (const part of (script || 'step(1)').split('|')) { await p.evaluate(async (c) => { await new Function('g', 'step', 'return (async()=>{' + c + '})()')(window.game, window.step); window.game._r(1 / 60); }, part); await p.waitForTimeout(n ? 350 : 1300); await p.screenshot({ path: out.replace(/\.png$/, (n++ || '') + '.png') }); }
await b.close(); s.close();
