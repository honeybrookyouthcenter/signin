// Keeps a copy of the kiosk page on the tablet.
//
// Without this, if the tablet starts while the office computer is off, Edge
// shows its own "can't reach this page" error. With it, the kiosk opens from
// the copy and shows its own message, then starts by itself once the office
// computer is back.
//
// The copy is only used when the office computer can't be reached. Otherwise
// every file comes fresh from the office computer, so updates show up as usual.
// The API is never kept: sign-ins have their own waiting list (lib/queue.ts).

const CACHE = 'kiosk';

// On first visit, keep the kiosk page and the files it loads.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch('/', { cache: 'no-cache' });
      const html = await page.clone().text();
      const files = html.match(/\/assets\/[^"']+/g) ?? [];
      await cache.put('/', page);
      await cache.addAll(['/logo.png', '/icon-192.png', ...new Set(files)]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Only the kiosk's own files. Not the API, and not the staff page.
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Pages are kept under "/" so any kiosk address finds the copy.
      const key = event.request.mode === 'navigate' ? '/' : event.request;
      try {
        const response = await fetch(event.request);
        if (response.ok) await cache.put(key, response.clone());
        return response;
      } catch {
        const copy = await cache.match(key);
        if (copy) return copy;
        throw new Error('Not on the tablet and the office computer is unreachable.');
      }
    })(),
  );
});
