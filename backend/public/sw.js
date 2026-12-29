const CACHE = 'multi-ai-v7-studio-glass';
const ASSETS = [
  '/',
  '/index.html',
  '/styles.css?v=7',
  '/app.js?v=7',
  '/icon.svg?v=7',
  '/manifest.webmanifest?v=7',
  '/assets/sunset-glass-bg.jpg?v=7',
  '/assets/ember-glass-bg.jpg?v=7',
  '/assets/auth-hero-art.jpg?v=7'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.pathname.startsWith('/api/')) return;
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-store' })
      .then((r) => {
        if (r.ok) {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
