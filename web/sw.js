/**
 * Lets the web game start without a connection. The build puts in its files and a version made from them
 * (vite.config.ts). A page that can be reached is always the newest one: the kept copy is for when it cannot.
 */
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const PATIENCE = 4000;
const cacheName = `shardstorm-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

// The page loads everything it needs at the start, so nobody who is playing misses the old files.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('shardstorm-') && n !== cacheName).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const kept = async (path) => (await caches.open(cacheName)).match(path);

/** The page itself: from the network, or the kept one if that fails or takes too long. */
async function page(request) {
  const copy = await kept('./index.html');
  if (!copy) return fetch(request);
  let timer = 0;
  const late = new Promise((done) => { timer = setTimeout(() => done(null), PATIENCE); });
  const live = fetch(request).then((r) => (r.ok || r.type === 'opaqueredirect' ? r : null)).catch(() => null);
  const answer = await Promise.race([live, late]);
  clearTimeout(timer);
  return answer ?? copy;
}

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    // Only the game's own page: other pages may live under the same address.
    if (url.pathname === new URL('./', self.registration.scope).pathname || url.pathname.endsWith('/index.html')) e.respondWith(page(request));
    return;
  }
  e.respondWith(kept(url.href).then((copy) => copy ?? fetch(request)));
});
