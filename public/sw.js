// LIFE PACK service worker: keeps species photos and game data on the device so cards
// appear instantly on repeat views. Photos never change for a given URL → cache-first.
const PHOTO_CACHE = 'lifepack-photos-v1';
const DATA_CACHE = 'lifepack-data-v1';
const MAX_PHOTOS = 2500;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [PHOTO_CACHE, DATA_CACHE];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function trim() {
  const cache = await caches.open(PHOTO_CACHE);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_PHOTOS; i++) await cache.delete(keys[i]);
}

let puts = 0;
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'inaturalist-open-data.s3.amazonaws.com') {
    e.respondWith((async () => {
      const cache = await caches.open(PHOTO_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      // only CORS responses are safe to reuse for <canvas> share images
      if (res.ok && res.type === 'cors') {
        e.waitUntil(cache.put(req, res.clone()).then(() => (++puts % 100 === 0 ? trim() : undefined)));
      }
      return res;
    })());
    return;
  }

  // game data: stale-while-revalidate (works offline after the first visit)
  if (url.origin === self.location.origin && url.pathname.includes('/data/')) {
    e.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      const hit = await cache.match(req);
      const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit ?? net;
    })());
  }
});
