/* Koaldify Edits v1.1 Service Worker — flat root offline cache + Share Target handler */
const CACHE_NAME = 'koaldify-edits-v1.1';
const SHARED_CACHE = 'koaldify-shared-v1.1';
const SHARED_KEY = './__shared_image__';

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './icon-192.svg',
  './icon-512.svg',
  './icon-maskable.svg',
  './favicon.svg',
  './crew-koala.svg',
  './crew-raccoon.svg',
  './crew-turtle.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== SHARED_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const reqUrl = new URL(event.request.url);

  // Handle Android PWA Share Target POST (Google Photos / Files -> Koaldify Edits)
  if (
    event.request.method === 'POST' &&
    reqUrl.origin === self.location.origin &&
    reqUrl.searchParams.get('share') === '1'
  ) {
    event.respondWith((async () => {
      try {
        const formData = await event.request.formData();
        const file = formData.get('media');
        if (file && typeof file.arrayBuffer === 'function') {
          const buf = await file.arrayBuffer();
          const cache = await caches.open(SHARED_CACHE);
          await cache.put(
            SHARED_KEY,
            new Response(buf, {
              headers: {
                'Content-Type': file.type || 'image/png',
                'X-Shared-Name': encodeURIComponent(file.name || 'shared-image.png')
              }
            })
          );
          return Response.redirect('./index.html?shared=1', 303);
        }
      } catch (_) {
        // Fall through to clean redirect
      }
      return Response.redirect('./index.html', 303);
    })());
    return;
  }

  if (event.request.method !== 'GET') return;
  if (reqUrl.origin !== self.location.origin) return;

  // Never intercept temporary shared cache read
  if (reqUrl.pathname.endsWith('/__shared_image__')) return;

  const isFreshFirst =
    event.request.mode === 'navigate' ||
    reqUrl.pathname.endsWith('/manifest.json') ||
    reqUrl.pathname.endsWith('/index.html');

  if (isFreshFirst) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
