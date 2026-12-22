// Runs Rate Desk on this computer: serves the page and keeps the Bank Negara rates fresh.
//   node server.mjs [--port 8130]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { refreshLatest } from './tools/bnm.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const at = process.argv.indexOf('--port');
const PORT = Number(at > 0 ? process.argv[at + 1] : 8130);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const PUBLIC = /^\/(index\.html|my-margins\.json|app\.js|calc\.js|styles\.css|sw\.js|manifest\.webmanifest|data\/(latest|history)\.json|assets\/[\w./-]+)$/;

let lastTry = 0, running = null;
function keepFresh() {
  if (Date.now() - lastTry < 60_000) return running;
  lastTry = Date.now();
  running = refreshLatest()
    .then(r => { if (r.changed) console.log(new Date().toLocaleTimeString(), 'New Bank Negara rates saved.'); })
    .catch(e => console.log(new Date().toLocaleTimeString(), 'Could not reach Bank Negara:', e.message));
  return running;
}

http.createServer(async (req, res) => {
  let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (url === '/') url = '/index.html';
  if (!PUBLIC.test(url) || url.includes('..')) { res.writeHead(404).end('Not found'); return; }
  if (url === '/data/latest.json') await Promise.race([keepFresh(), new Promise(r => setTimeout(r, 4000))]);
  try {
    const body = await readFile(path.join(ROOT, url));
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(url)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).on('error', e => { console.log(e.code === 'EADDRINUSE' ? `Rate Desk is already running. Open http://localhost:${PORT}` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => { console.log(`Rate Desk is open at http://localhost:${PORT}`); keepFresh(); });
setInterval(keepFresh, 5 * 60_000);
