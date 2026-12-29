const CACHE_NAME = 'ipas-netzero-studio-v3';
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
  // Never cache live sync endpoints
  if (url.origin !== self.location.origin) return;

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
});
