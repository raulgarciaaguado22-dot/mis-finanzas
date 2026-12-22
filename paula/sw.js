/* Finanzas de Paula · service worker
   Guarda en caché solo la app (HTML, iconos, manifiesto).
   Nunca toca las llamadas a la hoja de cálculo: esas van siempre a la red.

   - La página: se pide a la red, pero si tarda más de 1,5 s se abre la copia
     guardada (arranque rápido con poca cobertura) y la red la actualiza detrás.
   - Iconos y manifiesto: se sirven de la copia guardada (no cambian). */
const CACHE = 'paula-3-v60';
const SHELL = ['./', './index.html', './manifest.webmanifest',
               './icons/icon-192.png', './icons/icon-512.png',
               './icons/apple-touch-icon.png', './icons/favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k.startsWith('paula-')).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function guardar(req, r) {
  if (r && r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  // Solo la propia app. Las peticiones a Google pasan de largo, sin caché.
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  if (req.mode === 'navigate' || /\/(index\.html)?$/.test(url.pathname)) {
    const red = fetch(req, { cache: 'no-store' }).then(r => guardar(req, r));
    e.waitUntil(red.catch(() => {}));
    e.respondWith(new Promise(ok => {
      let hecho = false;
      const usarCopia = () => caches.match(req, { ignoreSearch: true })
        .then(c => c || caches.match('./index.html'))
        .then(c => { if (c && !hecho) { hecho = true; ok(c); } });
      const reloj = setTimeout(usarCopia, 1500);
      red.then(r => { if (!hecho) { hecho = true; clearTimeout(reloj); ok(r); } })
         .catch(() => { clearTimeout(reloj); usarCopia().then(() => { if (!hecho) { hecho = true; ok(Response.error()); } }); });
    }));
    return;
  }

  e.respondWith(caches.match(req).then(c => c || fetch(req).then(r => guardar(req, r))));
});

/* Avisos (ocio y recibos): el texto llega cifrado desde tu servidor */
self.addEventListener('push', e => {
  let a = {}; try { a = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(a.t || 'Finanzas de Paula', { body: a.b || 'Tienes un aviso', icon: './icons/icon-192.png', tag: a.t, data: a.v || 'inicio' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const v = e.notification.data === 'inicio' ? 'inicio' : 'inicio';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(L => {
    if (L[0]) { L[0].postMessage(v); return L[0].focus(); }
    return self.clients.openWindow('./?ver=' + v);
  }));
});
