// Cache only the application shell. The public scorecard is saved separately.
const prefix = 'krikbuzz-shell-',
  cacheName = prefix + '2.0.0';
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const html = await fetch('/', { cache: 'reload' });
      const text = await html.clone().text();
      await cache.put('/', html);
      const assets = Array.from(text.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g), (x) => x[1]);
      await cache.addAll([...new Set([...assets, '/ball.svg', '/manifest.webmanifest'])]);
      await self.skipWaiting();
    })()
  )
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((k) => k.startsWith(prefix) && k !== cacheName)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  )
);
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/ws'
  )
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(e.request);
        if (response.ok)
          await cache.put(e.request.mode === 'navigate' ? '/' : e.request, response.clone());
        return response;
      } catch {
        return (await cache.match(e.request.mode === 'navigate' ? '/' : e.request)) || Response.error();
      }
    })()
  );
});
self.addEventListener('push', (e) => {
  const data = e.data?.json();
  e.waitUntil(
    self.registration.showNotification('Wicket! • Krikbuzz Live', {
      body: data?.body,
      icon: '/ball.svg',
      tag: 'wicket-' + data?.seq,
    })
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('/'));
});
