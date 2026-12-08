// Spot Chart service worker: keeps the app and the chart pieces on the phone so it works with no signal.
const APP_CACHE = 'cv-app-2026.12.08.5';
const TILE_CACHE = 'cv-tiles-v1';
const APP_FILES = ['./', 'index.html', 'app.js?v=2026.12.08.5', 'manifest.json', 'vendor/leaflet.js', 'vendor/leaflet.css', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('cv-app-') && k !== APP_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Chart pieces: saved copy first; otherwise fetch, keep it, and hand it over.
  if (url.hostname === 'gis.charttools.noaa.gov' && url.pathname.endsWith('/MaritimeChartService/MapServer/export')) {
    e.respondWith((async () => {
      const c = await caches.open(TILE_CACHE);
      const hit = await c.match(e.request.url);
      if (hit) return hit;
      try {
        let r;
        try { r = await fetch(e.request.url, {mode: 'cors'}); } catch { r = await fetch(e.request.url, {mode: 'no-cors'}); }
        if (r.type === 'opaque' || r.ok) c.put(e.request.url, r.clone()).catch(() => {});
        return r;
      } catch { return new Response('', {status: 504}); }
    })());
    return;
  }
  if (url.origin !== location.origin) return;
  // The app itself: try the network so updates arrive, fall back to the saved copy offshore.
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(r => {
    if (r.ok) caches.open(APP_CACHE).then(c => c.put(e.request, r.clone()));
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
