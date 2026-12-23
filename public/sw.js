// Keeps RinggitFX opening without a connection. Always asks the network first, so updates and new rates show at once.
const CACHE = 'ringgitfx-6';
const SHELL = ['./', 'app.js', 'theme.js', 'lang.js', 'calc.js', 'pad.js', 'picker.js', 'boc.js', 'roll.js', 'styles.css', 'manifest.webmanifest', 'data/latest.json', 'assets/icon.svg', 'assets/fonts/plex-sans.woff2',
  ...'au ca cn eu gb hk id jp sg th us ae bn ch eg in kh kr mm np nz ph pk sa tw vn my'.split(' ').map(f => `assets/flags/${f}.svg`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).then(() => caches.open(CACHE)).then(c => c.add('boc-start.json').catch(() => {})).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => /^(ringgitfx|tukar|rate-desk)/.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /\/(live|version)\.json$/.test(url.pathname)) return; // never kept
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const stop = new AbortController(); setTimeout(() => stop.abort(), 20000);
    try {
      const res = await fetch(e.request.url, { cache: 'no-cache', signal: stop.signal });
      if (res.ok) e.waitUntil(cache.put(e.request.url, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(e.request.url, { ignoreSearch: true });
      if (!hit) throw err;
      const headers = new Headers(hit.headers); headers.set('x-from-cache', '1'); // lets the page say it is offline
      return new Response(hit.body, { status: 200, headers });
    }
  })());
});
