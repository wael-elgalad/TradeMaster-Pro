/* TRADEMASTER PRO service worker: network first (updates arrive at once),
   cached copy only when offline. Market data from other origins is never cached. */
const CACHE = 'tmpro-shell-v1';
const SHELL = ['./', 'trademaster-pro.html', 'manifest.webmanifest', 'icon-192.png'];

/* a redirected response cannot answer a navigation, so copy it into a plain one */
const clean = async (r) => r.redirected ? new Response(await r.blob(), { status: r.status, headers: r.headers }) : r;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map(async (u) => {
    const r = await fetch(u, { cache: 'reload' });
    if (r.ok) await c.put(u, await clean(r));
  }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await clean(await fetch(e.request));
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      return (await c.match(e.request, { ignoreSearch: true })) ||
        (e.request.mode === 'navigate' && (await c.match('trademaster-pro.html'))) || Response.error();
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => list.length ? list[0].focus() : clients.openWindow('./')));
});
