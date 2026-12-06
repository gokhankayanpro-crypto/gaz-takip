/* Gaz Takip: keeps the app working without internet.
   The page opens instantly from the phone's copy; a newer version, if any, is fetched quietly and used next time. */
const V = 'gaz-takip-v1';
const FONTS = ['barlow-latin-400', 'barlow-latin-ext-400', 'barlow-latin-500', 'barlow-latin-ext-500', 'barlow-latin-600', 'barlow-latin-ext-600',
  'barlow-latin-700', 'barlow-latin-ext-700', 'barlow-condensed-latin-600', 'barlow-condensed-latin-ext-600', 'barlow-condensed-latin-700', 'barlow-condensed-latin-ext-700']
  .map(f => 'fonts/' + f + '-normal.woff2');
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'].concat(FONTS);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gaz-takip-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return; /* weather requests go straight to the network */
  if (r.mode === 'navigate') {
    const net = fetch(r).then(async res => {
      if (res && res.ok && res.type === 'basic') { const c = await caches.open(V); await c.put('index.html', res.clone()); }
      return res;
    }).catch(() => null);
    e.waitUntil(net.then(() => undefined));
    e.respondWith(caches.match('index.html').then(hit => hit || net.then(res => res || new Response('<meta charset="utf-8"><p style="font:18px sans-serif;padding:24px">İnternet yok. Gaz Takip’i ilk kez açmak için internet gerekir.</p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }))));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).then(res => {
    if (res && res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); }
    return res;
  })));
});
