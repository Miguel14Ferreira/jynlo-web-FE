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
