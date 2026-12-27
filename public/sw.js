// Minimal service worker enabling PWA home-screen installability on HTTPS / GitHub Pages
// without intercepting or caching app assets, scripts, or Firebase Auth/Firestore requests.
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', () => {
  // Intentionally pass all requests through to the network natively
  // so GitHub Pages deployments and module scripts are never blocked or stale.
});
