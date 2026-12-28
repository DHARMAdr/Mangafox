/* MangaFlow APP service worker (Android app only; the website uses its own sw.js).  ROUND 86 rewrite.
   WHY: lets the app run NEWER core files that were downloaded from GitHub, while the files built into the app stay as the safe fallback.
        BUG THAT WAS FIXED: the downloaded copy used to live in ONE cache called "mf-live" that survived an app upgrade, so after installing a newer app the OLD downloaded files
        were still served first (the new draggable button and every other new file never showed, and old + new code could be mixed). 
   HOW: the build writes its own id into BUILD below (for example 1.0.7-abc1234). The downloaded files live in a cache named "mf-live-<BUILD>". A new app has a new BUILD, so
        (1) the old cache is simply never read again, (2) this worker deletes every other "mf-live-*" cache when it starts, and (3) if it deleted something the open page reloads once so it
        shows the NEW built-in files at once. Requests for build-info.json are never answered from the cache (it must always describe the built-in files).
   IMPROVE: show a small "updated" note after the automatic reload. */
const BUILD = '__BUILD__';
const LIVE = 'mf-live-' + BUILD;
self.addEventListener('install', e => { e.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const names = await caches.keys();
    const old = names.filter(n => /^mf-live/.test(n) && n !== LIVE);                 // any cache from an older build (including the old plain "mf-live")
    await Promise.all(old.map(n => caches.delete(n)));
    await self.clients.claim();
    if (old.length) (await self.clients.matchAll({ type: 'window' })).forEach(c => { try { c.navigate(c.url); } catch (err) { /* the next start is fine too */ } });
  })());
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;                    // other sites (manga, servers) are never touched
  if (/\/build-info\.json$/.test(u.pathname) || /\/sw\.js$/.test(u.pathname)) return; // always the built-in answer
  e.respondWith(caches.match(u.origin + u.pathname, { cacheName: LIVE }).then(hit => hit || fetch(r)));   // ?v=NN is ignored on purpose; caches.match does not create an empty cache
});
