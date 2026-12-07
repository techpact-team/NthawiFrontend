// Only explicitly public assets enter the cache. Never store an account page,
// Next.js flight response, payment, location or API response.
const cacheName = 'nthawi-public-v6'
const assets = ['/offline.html', '/nthawi.svg', '/nthawi-192.png', '/nthawi-512.png']
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('nthawi-public-') && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return
  // API responses can contain account, employee, location and credential data.
  // Always let the browser and API handle them directly; never persist them here.
  if (url.pathname === '/api/v1' || url.pathname.startsWith('/api/v1/')) return
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then(response =>
      response.status >= 500 ? caches.match('/offline.html').then(fallback => fallback || response) : response
    ).catch(() => caches.match('/offline.html')))
  } else if (!url.search && assets.includes(url.pathname)) {
    event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)))
  }
})
