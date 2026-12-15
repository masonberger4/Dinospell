// Dinospell service worker: lets tablets install the game as a home-screen app.
// Network first, so new versions always load when online; the last copy
// is used only when the network is down.
// Pages and data files skip the browser's own cache (it checks the server for
// a newer copy each time), so a new deploy shows up on the next visit.
// Audio clips and built scripts carry a content hash in their URL, so they
// can come from the browser cache: a changed file has a new URL.
const CACHE = 'dinospell-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // Hashed files and audio (which needs its Range header kept) go as they are.
  const hashed = url.searchParams.has('v') || url.pathname.includes('/assets/');
  const asIs = hashed || req.headers.has('range') || req.destination === 'audio';
  e.respondWith(
    fetch(asIs ? req : new Request(req.url, { cache: 'no-cache', headers: req.headers }))
      .then((res) => {
        if (res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: !hashed }).then((hit) => hit || Promise.reject(new Error('offline')))),
  );
});
