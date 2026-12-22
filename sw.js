// Keeps Rate Desk opening without a connection. Always tries the network first, so updates and new rates show at once.
const CACHE = 'rate-desk';
const SHELL = ['./', 'app.js', 'calc.js', 'styles.css', 'manifest.webmanifest', 'data/latest.json', 'data/history.json', 'assets/icon.svg', 'assets/fonts/plex-sans.woff2',
  ...'au ca cn eu gb hk id jp sg th us ae bn ch eg in kh kr mm np nz ph pk sa tw vn my'.split(' ').map(f => `assets/flags/${f}.svg`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (!hit) throw err;
      const headers = new Headers(hit.headers); headers.set('x-from-cache', '1'); // lets the page say it is offline
      return new Response(hit.body, { status: 200, headers });
    }
  })());
});
