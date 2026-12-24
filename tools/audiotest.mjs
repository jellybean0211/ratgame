// Renders every track and sound offline and checks for silence, clipping and NaN:  node tools/audiotest.mjs [names, or sfx]
import { createRequire } from 'node:module'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'), s = await serve(), b = await chromium.launch(), p = await b.newPage(), only = process.argv.slice(2), pick = (n) => !only.length || only.includes(n); let bad = 0;
p.on('pageerror', (e) => { bad++; console.log('PAGEERROR', e.message); }); await p.goto(`http://localhost:${s.port}/tools/audiotest.html`); await p.waitForFunction(() => window.READY);
const db = (x) => (20 * Math.log10(x || 1e-9)).toFixed(1).padStart(6), line = (n, r, ok) => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${n.padEnd(20)} rms ${db(r.rms)} dB  peak ${r.peak.toFixed(3)}  quietest second ${db(r.quietest)} dB  jump ${r.jump.toFixed(3)}  nan ${r.nan}  ${Math.round(r.ms)} ms`); };
const secs = await p.evaluate(() => T.lengths);
for (const t of Object.keys(secs).filter(pick)) for (const intensity of [0, 1]) { // in slices: an offline context carries every scheduled note from the start
  const all = []; for (let from = 0; from < secs[t]; from += 15) all.push(await p.evaluate((o) => T.run(o), { track: t, intensity, secs: 15, from }));
  const r = { peak: Math.max(...all.map((x) => x.peak)), rms: Math.sqrt(all.reduce((a, x) => a + x.rms ** 2, 0) / all.length), nan: all.reduce((a, x) => a + x.nan, 0), jump: Math.max(...all.map((x) => x.jump)), quietest: Math.min(...all.map((x) => x.quietest)), ms: all.reduce((a, x) => a + x.ms, 0) };
  line(`${t} ${Math.round(secs[t])}s${intensity ? ' hot' : ''}`, r, !r.nan && r.peak < 1 && r.rms > 0.02 && r.quietest > 0.004); }
if (pick('sfx')) for (const n of await p.evaluate(() => T.sfx)) for (const pitch of n === 'crumb' ? [1, 2] : [1]) { const r = await p.evaluate((o) => T.run(o), { sfx: n, pitch, secs: 3 }); line(`sfx ${n}`, r, !r.nan && r.peak < 1 && r.peak > 0.03 && r.end < 0.003); }
await b.close(); s.close(); console.log(bad ? `${bad} problem(s)` : 'all good'); process.exit(bad ? 1 : 0);
