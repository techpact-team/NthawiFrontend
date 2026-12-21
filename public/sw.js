// Only explicitly public assets enter the cache. Never store an account page,
// Next.js flight response, payment, location or API response.
const cacheName = 'nthawi-public-v10'
const assets = ['/offline.html', '/offline.js', '/nthawi.svg', '/nthawi-192.png', '/nthawi-512.png',
  '/offline-attendance.html', '/offline-attendance.css', '/offline-attendance.mjs', '/offline-store.mjs']
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})
self.addEventListener('install', (event) => {
  // Bypass the HTTP cache so a new worker never precaches an older shell script.
  // addAll is atomic: an interrupted install leaves the previous worker active.
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(assets.map((path) => new Request(path, { cache: 'reload' })))))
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
    // Only the public, credential-free employee shell is available offline.
    // Never cache authenticated HTML, RSC responses or API data.
    const employee = ['/employee/home', '/employee/clock', '/offline-attendance.html'].includes(url.pathname)
    const fallback = employee ? '/offline-attendance.html' : '/offline.html'
    event.respondWith(fetch(event.request).then(response =>
      response.status >= 500 ? caches.match(fallback).then(hit => hit || response) : response
    ).catch(async () => (await caches.match(fallback)) || Response.error()))
  } else if (!url.search && assets.includes(url.pathname)) {
    event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request)))
  }
})
