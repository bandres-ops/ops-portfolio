import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Prior releases persisted attendee purchase history here. Remove only that
// known private cache when the upgraded worker activates; public assets remain
// precached for normal PWA shell support.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => Promise.all(
      cacheNames
        .filter((name) => name === 'wallet-history-cache')
        .map((name) => caches.delete(name))
    ))
  );
});
