/*
 * Jynlo service worker: makes the site installable and shows a friendly page
 * when there is no connection. It deliberately caches nothing of the app
 * itself, so a new deploy is always picked up on the next load and nobody is
 * left on an old version.
 */
const OFFLINE_CACHE = 'jynlo-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE)
      .then(cache => cache.addAll([OFFLINE_URL, '/assets/pwa/icon-192.png']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== OFFLINE_CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname === '/assets/pwa/icon-192.png') {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
    return;
  }
  // Only page loads: everything else goes straight to the network as before.
  if (request.mode !== 'navigate') return;
  event.respondWith(
    fetch(request).catch(() => caches.match(OFFLINE_URL).then(page => page || Response.error()))
  );
});

/*
 * Jynlo alerts with the site closed (Web Push). The server only sends a title, a short text and the
 * page to open; the push service never sees them (encrypted). If a Jynlo tab is open and visible,
 * that tab already shows the alert, so nothing extra pops up.
 */
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === 'string' && data.title ? data.title.slice(0, 100) : 'Jynlo';
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//') ? data.url : '/menu/notifications';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
      if (windows.some(client => client.visibilityState === 'visible' && client.focused)) return;
      return self.registration.showNotification(title, {
        body: typeof data.body === 'string' ? data.body.slice(0, 200) : '',
        icon: '/assets/pwa/icon-192.png',
        badge: '/assets/pwa/icon-192.png',
        tag: typeof data.tag === 'string' ? data.tag.slice(0, 80) : undefined,
        renotify: true,
        requireInteraction: data.call === true,
        vibrate: data.call === true ? [400, 200, 400, 200, 400] : [120],
        data: { url }
      });
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/menu/notifications';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
      const jynlo = windows.find(client => new URL(client.url).origin === self.location.origin);
      if (jynlo) {
        return jynlo.focus().then(client => client && 'navigate' in client ? client.navigate(url) : undefined).catch(() => undefined);
      }
      return self.clients.openWindow(url);
    })
  );
});
