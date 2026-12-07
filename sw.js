/* Pixel Weather RPG - service worker
   - App shell: cache-first (opens instantly / works offline)
   - Weather, air-quality (WAQI/AQICN, Air4Thai), geocode & IP APIs: always network (never cached, so data is never stale)
   - Google Fonts: stale-while-revalidate
   Bump CACHE_VERSION whenever you change index.html so installed apps pick up the update. */
const CACHE_VERSION = 'v3.8';
const SHELL_CACHE = `pwrpg-shell-${CACHE_VERSION}`;
const FONT_CACHE = `pwrpg-fonts-${CACHE_VERSION}`;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './sprites/shiba-normal.png',
  './sprites/shiba-rain.png',
  './sprites/shiba-mask.png',
  './sprites/shiba-cold.png',
  './sprites/shiba-belly.png',
  './sprites/cat-normal.png',
  './sprites/cat-rain.png',
  './sprites/cat-mask.png',
  './sprites/cat-cold.png',
  './sprites/cat-belly.png',
  './sprites/garbage-truck.png',
  './sprites/garbage-bags.png',
  './sprites/traffic-light-red.png',
  './sprites/traffic-light-yellow.png',
  './sprites/traffic-light-green.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      // add files one by one so a single missing file can never block the update
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => ![SHELL_CACHE, FONT_CACHE].includes(k)).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Google Fonts
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const net = fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // Everything cross-origin (weather / geocode / IP APIs): straight to network
  if (url.origin !== self.location.origin) return;

  // Page itself: network-first, so a new index.html always arrives (falls back to cache when offline)
  const isPage = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  if (isPage) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy));
        }
        return res;
      }).catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // Same-origin app shell (sprites / icons): cache-first
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
