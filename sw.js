// Service worker mínimo: permite instalar la app y abrirla aunque la red falle.
// Red primero (siempre intenta la versión más nueva); la caché solo sirve si no hay conexión.
const C = 'tenis-v10', FILES = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'icon.svg', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => {
  self.skipWaiting(); // la versión nueva toma el control sin esperar a cerrar la app
  e.waitUntil(caches.open(C).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const copy = r.clone(); caches.open(C).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
