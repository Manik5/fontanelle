// Each build is installed as a whole, including the matching data snapshot.
const PREFIX = 'fontanelle-' + self.registration.scope + '-';
const CACHE = PREFIX + '1797428271574';
const FILES = ["./","data/points.json","data/towns.json","manifest.json","icon.svg","icon-192.png","icon-512.png","assets/index-C3723qCH.js","assets/index-CtfdJuBo.css"];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((path) => new Request(path, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE)
      .map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  const key = request.mode === 'navigate' ? './' : request;
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(key)) || fetch(request)));
});
