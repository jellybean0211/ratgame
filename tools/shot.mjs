// Render a model sheet to PNG:  node tools/shot.mjs tools/sheets/foo.js out.png [WxH]
import { createRequire } from 'node:module'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright');
const [sheet, out, size = '1400x800'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const s = await serve(), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width, height } });
p.on('console', (m) => { if (!/GPU stall|GL Driver/.test(m.text())) console.log(m.text()); }); p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await p.goto(`http://localhost:${s.port}/tools/viewer.html?sheet=/${sheet}`); await p.waitForFunction(() => window.READY, null, { timeout: 90000 });
await p.screenshot({ path: out }); await b.close(); s.close();
