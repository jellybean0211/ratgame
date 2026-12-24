// Tiny static server: node tools/serve.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
export const serve = (port = 0) => new Promise((res) => {
  const s = http.createServer((q, r) => {
    let p = path.normalize(path.join(root, decodeURIComponent(q.url.split('?')[0]))); if (!p.startsWith(root)) { r.writeHead(403).end(); return; }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    fs.readFile(p, (e, d) => { if (e) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(d); });
  }).listen(port, () => res({ port: s.address().port, close: () => s.close() }));
});
if (process.argv[1] === import.meta.filename) serve(+process.argv[2] || 8080).then((s) => console.log(`Crumb Street: http://localhost:${s.port}`));
