const cacheName = 'road-static-v2'
const staticAssets = new Set([
  '/favicon.svg',
  '/favicon.png',
  '/favicon-192.png',
  '/favicon.ico',
  '/manifest.webmanifest',
  '/primer.css',
])

self.addEventListener('install', event => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(cacheName).then(cache => cache.addAll([...staticAssets])),
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter(name => name !== cacheName)
          .map(name => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin || !staticAssets.has(url.pathname))
    return

  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      try {
        const response = await fetch(request)
        if (response.ok && response.type === 'basic') {
          await cache.put(request, response.clone())
        }
        return response
      } catch (error) {
        const cached = await cache.match(request)
        if (cached) return cached
        throw error
      }
    })(),
  )
})
