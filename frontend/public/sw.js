// Service worker : il rend l'application installable, plus rapide, et affiche une page claire sans réseau.
// Règle de sécurité : rien de ce qui vient de /api n'est gardé sur le téléphone (ventes, clients, santé des animaux).
const CACHE = 'avicotogo-2'
const SHELL = ['/offline.html', '/logo.svg', '/icon-192.png']

self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  ),
)

// À chaque nouvelle version, les anciens caches sont supprimés.
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
)

/** Fichiers dont le nom change à chaque version : une fois gardés, inutile de les redemander. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request)
  if (hit) return hit
  const response = await fetch(request)
  if (response.ok) cache.put(request, response.clone())
  return response
}

/** Images : on affiche celle du téléphone tout de suite et on la met à jour en arrière-plan. */
async function cacheThenRefresh(event) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(event.request)
  const fresh = fetch(event.request).then(response => {
    if (response.ok) cache.put(event.request, response.clone())
    return response
  })
  if (!hit) return fresh
  event.waitUntil(fresh.catch(() => {}))
  return hit
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (event.request.mode === 'navigate')
    event.respondWith(fetch(event.request).catch(() => caches.match('/offline.html')))
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(cacheFirst(event.request))
  else if (/^\/(photos\/|icon|logo|apple-icon)/.test(url.pathname)) event.respondWith(cacheThenRefresh(event))
})
