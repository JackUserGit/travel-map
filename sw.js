/* Travel Map service worker: app shell offline, map tiles cached as you browse. */
const V = 'tm-v1.0.1';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.js', 'https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.css'];
const TILES = 'tm-tiles-v1', MAX_TILES = 4000;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function trim() {
  const c = await caches.open(TILES), keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // map tiles, styles, fonts, sprites: cache first, refresh in background
  if (u.hostname === 'tiles.openfreemap.org') {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(e.request);
      const net = fetch(e.request).then(r => { if (r.ok) { c.put(e.request, r.clone()); if (Math.random() < 0.02) trim(); } return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // app shell + library: network first for our own files (fresh updates), cache fallback
  if (u.origin === location.origin || u.hostname === 'unpkg.com') {
    e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); } return r; })
      .catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined))));
  }
  // everything else (place search APIs) goes straight to the network
});
