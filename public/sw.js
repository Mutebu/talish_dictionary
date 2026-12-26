// Stores the app and the whole dictionary on first visit; afterwards everything is served from the device.
const VERSION = 'talysh-__VERSION__';
const CORE = [/*CORE*/];
const WORDS = [/*WORDS*/];

async function store(cache, files) {
  const queue = [...files];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f; (f = queue.shift()); ) await cache.add(new Request(f, { cache: 'no-cache' }));
  }));
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(VERSION);
  await store(cache, CORE);
  await store(cache, WORDS);
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('talysh-') && k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(e.request, { ignoreSearch: true, ignoreVary: true }) ?? (e.request.mode === 'navigate' ? await cache.match('./', { ignoreVary: true }) : undefined);
    return hit ?? fetch(e.request);
  })());
});
