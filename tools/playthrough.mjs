// Auto-play the campaign headlessly:  node tools/playthrough.mjs [from] [to] [god|assist|real] [gold]
import { createRequire } from 'node:module'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'); const [from = 1, to = 20, mode = 'real', gold] = process.argv.slice(2);
const s = await serve(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } });
p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); }); p.on('pageerror', (e) => { console.log('PAGEERROR', e.message, e.stack); process.exit(1); });
await p.goto(`http://localhost:${s.port}/?bot=1&from=${from}&to=${to}&${mode}=1${gold ? '&gold=1' : ''}`); let seen = 0;
for (;;) { await new Promise((r) => setTimeout(r, 1000)); const o = await p.evaluate((n) => ({ l: window.BOT?.log.slice(n) || [], d: window.BOT?.done, s: window.BOT?.stuck || 0, c: window.BOT?.crash, m: document.getElementById('loadmsg')?.textContent }), seen); o.l.forEach((l) => console.log(l)); seen += o.l.length; if (/broke/.test(o.m || '')) { console.log(o.m); break; } if (o.d) { console.log(o.c ? 'CRASHED' : `finished, ${o.s} stuck`); break; } }
await b.close(); s.close();
