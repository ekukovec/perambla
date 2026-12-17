/* global VERSION, FILES -- vite.config.ts puts these two at the top when it builds */

// Saves the whole app on the first visit and answers from that copy, so it opens without a connection.
// A new version downloads in the background and takes over once every open tab is closed,
// which keeps an open page from losing files it still needs.

self.addEventListener('install', (event) => {
  const requests = FILES.map((file) => new Request(file, { cache: 'reload' }))
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  const removeOld = async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key)
    await self.clients.claim()
  }
  event.waitUntil(removeOld())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  // Servers may send "Vary: Origin", which would stop scripts and fonts matching their saved copy
  const saved = caches.match(request.mode === 'navigate' ? '/' : request, { ignoreVary: true })
  event.respondWith(saved.then((response) => response ?? fetch(request)))
})
