/* MangaFlow service worker (round 78).
   WHY: lets the site be installed as an app and open without a network (the page shell only; manga pages always come from the internet).
   HOW: network first (so updates from GitHub always win), the saved copy is used only when the network fails.
   IMPROVE: add a version number to CACHE to throw old copies away. */
const CACHE = 'mangaflow-shell-78';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'boot.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;          // other sites (manga, proxies) are never touched
  e.respondWith(fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('index.html'))));
});
