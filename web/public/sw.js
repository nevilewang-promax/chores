const cacheName = 'chores-shell-v1'
const root = new URL('/', self.location.origin)
const offline = new URL('/offline.html', root)
const index = new URL('/index.html', root)

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await cache.addAll([offline, '/icon-192.png'])
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== cacheName && key.startsWith('chores-shell-')) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== root.origin) return
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === index.pathname)) {
    event.respondWith(fetch(request).catch(async () => await caches.match(offline) || Response.error()))
    return
  }
  if (!url.pathname.startsWith('/assets/')) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const cached = await cache.match(request)
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok) await cache.put(request,response.clone())
    return response
  })())
})
