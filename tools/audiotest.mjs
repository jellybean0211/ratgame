// Renders every track and sound offline and checks for silence, clipping and NaN:  node tools/audiotest.mjs
import { createRequire } from 'node:module'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('PAGEERROR', e.message); }); await p.goto(`http://localhost:${s.port}/tools/audiotest.html`); await p.waitForFunction(() => window.READY);
const db = (x) => (20 * Math.log10(x || 1e-9)).toFixed(1).padStart(6), line = (n, r, ok) => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${n.padEnd(20)} rms ${db(r.rms)} dB  peak ${r.peak.toFixed(3)}  quietest second ${db(r.quietest)} dB  jump ${r.jump.toFixed(3)}  nan ${r.nan}  ${Math.round(r.ms)} ms`); };
for (const t of await p.evaluate(() => T.songs)) for (const intensity of [0, 1]) { const r = await p.evaluate((o) => T.run(o), { track: t, intensity, secs: 58 }); line(`${t} ${intensity ? 'hot' : ''}`, r, !r.nan && r.peak < 1 && r.rms > 0.02 && r.quietest > 0.004); }
for (const n of await p.evaluate(() => T.sfx)) for (const pitch of n === 'crumb' ? [1, 2] : [1]) { const r = await p.evaluate((o) => T.run(o), { sfx: n, pitch, secs: 3 }); line(`sfx ${n}`, r, !r.nan && r.peak < 1 && r.peak > 0.03 && r.end < 0.003); }
await b.close(); s.close(); console.log(bad ? `${bad} problem(s)` : 'all good'); process.exit(bad ? 1 : 0);
