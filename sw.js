// HOSTING: service worker for the standalone site only (never registered inside the Claude artifact, which
// forbids them). Network-first: online, every request goes to the network as usual (no stale files after a
// redeploy); the response is copied into a cache. Offline, the cached copy is served, so an installed game
// opens and "Try alone" works without a connection (two phones still need the internet to pair).
// precache.json (written by tools/hosting/build-site.mjs) lists every game file: after install they are
// fetched in the background, a few at a time, so the whole game (~14 MB) is available offline after the first
// visit, not only what was played. Without precache.json only what was loaded gets cached.
const VERSION = '4e79fe200e';            // build-site.mjs stamps the build id here
const CACHE = 'wthk-' + VERSION;

self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('wthk-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
    precache();   // background, not awaited: activation must not wait for 14 MB
  })());
});

let precaching = null;
function precache() {
  if (precaching) return precaching;
  precaching = (async () => {
    let list = [];
    try { const r = await fetch(new URL('precache.json', self.registration.scope), { cache: 'no-cache' }); if (r.ok) list = (await r.json()).files || []; } catch { return; }
    const cache = await caches.open(CACHE);
    let i = 0;
    const worker = async () => {
      while (i < list.length) {
        const url = new URL(list[i++], self.registration.scope).href;
        try {
          if (await cache.match(url)) continue;
          const r = await fetch(url, { cache: 'no-cache' });
          if (r.ok) await cache.put(url, r);
        } catch { /* offline or gone: the next visit tries again */ }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  })().finally(() => { precaching = null; });
  return precaching;
}
self.addEventListener('message', (e) => { if (e.data === 'precache') e.waitUntil?.(precache()); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;       // PeerJS signalling etc. never touch the cache
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = url.origin + url.pathname;                // ignore ?query (index.html?dev=1 → index.html)
    const cached = async () => (await cache.match(key)) || (url.pathname.endsWith('/') ? await cache.match(key + 'index.html') : null);
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') { const copy = res.clone(); e.waitUntil(cache.put(key, copy).catch(() => { })); }
      if (res.status >= 500) return (await cached()) || res;     // host down: the offline copy is better
      return res;
    } catch (err) {
      const hit = await cached();
      if (hit) return hit;
      throw err;
    }
  })());
});
