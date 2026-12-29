// Service worker mínimo: permite instalar la app y abrirla aunque la red falle.
const C = 'tenis-v3', FILES = ['./', 'index.html', 'style.css', 'app.js', 'config.js', 'icon.svg', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { caches.open(C).then((c) => c.put(e.request, r.clone())); return r; }).catch(() => caches.match(e.request)));
});
