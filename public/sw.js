// L'app est dans un cache par version ; le relief (gros, stable) dans un cache à part.
const APP = 'app-__VERSION__', FILES = ['__FILES__'].flat()
self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith('app-') && n !== APP).map(n => caches.delete(n)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  e.respondWith((async () => {
    const hit = await caches.match(e.request.mode === 'navigate' ? '/' : e.request, { ignoreSearch: true })
    if (hit) return hit
    const r = await fetch(e.request)
    if (r.ok && u.pathname.startsWith('/dem/') && r.headers.get('content-type')?.includes('image')) (await caches.open('dem')).put(e.request, r.clone())
    return r
  })())
})
