// Offline support.
// Pages, the vault and the site's own scripts and styles: network first, so a
// new bouquet or a new version of the page arrives at once (the cached copy is
// only for when there is no signal). three.js and the fonts never change:
// cached copy first.

const CACHE = 'garden-v3';
// app.js?v=…, app.css?v=…: the same names as in index.html (browsers keep scripts for hours)
const CORE = ['./', 'index.html', 'assets/css/app.css?v=4', 'assets/js/app.js?v=4', 'manifest.webmanifest', 'assets/icons/icon-192.png'];
const SLOW = 6000; // after this long, a cached copy beats a slow network

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const keep = (req, res) => {
  if (res.ok || res.type === 'opaque') {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy));
  }
  return res;
};

function networkFirst(req, fallback) {
  const fromCache = async () => (await caches.match(req)) || (fallback && (await caches.match(fallback))) || Response.error();
  return new Promise(resolve => {
    let done = false;
    const finish = res => {
      if (!done) { done = true; resolve(res); }
    };
    fetch(req).then(res => finish(keep(req, res)), () => fromCache().then(finish));
    setTimeout(() => {
      if (!done) caches.match(req).then(hit => hit && finish(hit));
    }, SLOW);
  });
}

function cacheFirst(req) {
  return caches.match(req).then(hit => hit || fetch(req).then(res => keep(req, res)));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;
  if (sameOrigin && url.pathname.includes('/studio/')) return; // the studio always talks to the network

  if (isFont || url.pathname.startsWith('/vendor/')) {
    e.respondWith(cacheFirst(req));
    return;
  }
  e.respondWith(networkFirst(req, req.mode === 'navigate' ? 'index.html' : null));
});
