const CACHE_NAME = 'ipas-netzero-studio-v4';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './tokens.css',
  './base.css',
  './styles.css',
  './print.css',
  './manifest.webmanifest',
  './js/quiz-engine.js',
  './js/storage.js',
  './js/cloud-sync.js',
  './js/app.js',
  './data/bank.cleaned.json',
  './data/audit_report.json',
  './data/guide.json',
  './img/nz115-2-2_9.png',
  './img/nz115-2-2_15.png',
  './icons/icon.svg',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

const STATIC_EXT_RE = /\.(png|svg|jpg|jpeg|webp|ico|pdf)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Skip cross-origin calls (e.g., Cloudflare Worker sync API, Google Fonts)
  if (url.origin !== self.location.origin) return;

  // Cache-first for immutable-ish static images/icons/PDF
  if (STATIC_EXT_RE.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first for HTML, CSS, JS, and JSON so updates appear immediately online
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
