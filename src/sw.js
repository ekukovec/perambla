/* global VERSION, FILES -- vite.config.ts puts these two at the top when it builds */

// Saves the whole app on the first visit and answers from that copy, so it opens without a connection.
// A new version downloads in the background and takes over once every open tab is closed,
// which keeps an open page from losing files it still needs. Or sooner, when someone taps Reload on the line
// the app shows for it (src/main.tsx): then every open page loads again with the new files.

self.addEventListener('install', (event) => {
  const requests = FILES.map((file) => new Request(file, { cache: 'reload' }))
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  const removeOld = async () => {
    // 'streets' holds the maps and suggestions for the cities of someone's trips, and 'files' their tickets.
    // src/maps.ts and src/files.ts look after them
    for (const key of await caches.keys()) if (![VERSION, 'streets', 'files'].includes(key)) await caches.delete(key)
    await self.clients.claim()
  }
  event.waitUntil(removeOld())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  const isPage = request.mode === 'navigate'
  if (request.method !== 'GET' || url.origin !== location.origin || (isPage && url.pathname !== '/app')) return
  // Servers may send "Vary: Origin", which would stop scripts and fonts matching their saved copy
  const saved = caches.match(isPage ? '/app' : request, { ignoreVary: true })
  event.respondWith(saved.then((response) => response ?? fetch(request)))
})

self.addEventListener('message', (event) => {
  if (event.data === 'update') self.skipWaiting()
})
