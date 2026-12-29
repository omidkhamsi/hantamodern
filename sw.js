/* HANTA app: offline cache.
   The app's own files answer from the cache at once and are refreshed in the background, so a new upload
   shows up the next time the app is opened. The face-recognition library and models (from a CDN) are kept after first use. */
const V = 'hanta-app-r5:' + self.registration.scope, CDN = 'hanta-cdn';
// The root URL and index.html refer to the same bundled apps, so cache them once.
const SHELL = ['./index.html', './hanty-media.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const shellURLs = new Set(SHELL.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(
    [...shellURLs].map(url => new Request(url, {cache:'reload'}))
  )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => e.waitUntil(Promise.all([
  self.clients.claim(),
  caches.delete('hanta-app-r4:' + self.registration.scope),
  caches.delete('hanta-app-r3:' + self.registration.scope),
  caches.delete('hanta-app-r2:' + self.registration.scope)
])));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // Linked apps may share the same origin. Leave their pages and assets alone.
    url.search = '';
    url.hash = '';
    const key = url.href === self.registration.scope ? new URL('./index.html', url).href : url.href;
    if (!shellURLs.has(key)) return;
    const net = fetch(req).then(async r => {
      if (r.ok) { const copy = r.clone(); const c = await caches.open(V); await c.put(key, copy); }
      return r;
    });
    e.respondWith(caches.open(V).then(c => c.match(key)).then(hit => hit || net));
    e.waitUntil(net.catch(() => {}));
    return;
  }

  if (/(^|\.)cdn\.jsdelivr\.net$|(^|\.)unpkg\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(CDN).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque') c.put(req, r.clone());
      return r;
    }));
  }
});
