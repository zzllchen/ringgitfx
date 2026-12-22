// Runs RinggitFX on this computer:  node server.mjs [--port 8130]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { feeds } from './feeds.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const arg = process.argv.indexOf('--port');
const PORT = Number(arg > 0 ? process.argv[arg + 1] : 8130);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT + path.sep)) throw new Error('outside');
    const answer = await feeds[url]?.(), body = answer ? JSON.stringify(answer) : await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).on('error', e => { console.log(e.code === 'EADDRINUSE' ? `RinggitFX is already running. Open http://localhost:${PORT}` : e.message); process.exit(1); })
  .listen(PORT, '127.0.0.1', () => console.log(`RinggitFX is open at http://localhost:${PORT}`));
