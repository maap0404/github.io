const CACHE_NAME = 'linkhub-cache-v1';

// Relative paths so it works both at root (user.github.io) and subpath (user.github.io/repo/)
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './links.json',
];

// Install: pre-cache core shell + links.json
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
});

// Activate: clean up old cache versions & take control immediately when promoted
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// Listen for the "Reload" button click from index.html update banner
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Fetch strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1. Network-first for links.json so you always get fresh GitHub data when online,
  //    falling back to the cached copy when offline.
  if (url.pathname.endsWith('/links.json')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./links.json', clone));
          }
          return response;
        })
        .catch(() => caches.match('./links.json'))
    );
    return;
  }

  // 2. Stale-while-revalidate for index.html and other same-origin assets
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached || caches.match('./index.html'));

      return cached || networkFetch;
    })
  );
});