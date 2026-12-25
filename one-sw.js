/* PJ RGHS One - offline cache for the phone / web app (all pages) */
const CACHE = 'pj-rghs-one-5.0.0';
const FILES = ['./one.html', './one.css', './one.js', './onecore.js', './docs.js', './guide.js',
  './demo.js', './autologic.js', './querylogic.js', './paylogic.js', './hospdf.js', './shared.js',
  './sheet.js', './engine.js', './one.webmanifest', './app/index.html', './app/app.css', './app/app.js',
  './app/kv.js', './app/payments.html', './app/payments.js', './app/icons/icon192.png', './app/icons/icon512.png', './data/doctors.json', './lib/xlsx.full.min.js',
  './lib/pdf-lib.min.js', './lib/pdf.min.js', './lib/pdf.worker.min.js', './fonts/mukta-latin-400-normal.woff2', './fonts/mukta-latin-600-normal.woff2', './fonts/mukta-latin-700-normal.woff2',
  './fonts/mukta-devanagari-400-normal.woff2', './fonts/mukta-devanagari-600-normal.woff2', './fonts/mukta-devanagari-700-normal.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => /^pj-rghs/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// network first (so updates arrive), cache when offline
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r && r.ok && new URL(e.request.url).origin === location.origin) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
