/* Sinh tự động bởi tools/build-web.js */
const CACHE = 'rubik-academy-6ab82ffbe0';
const FILES = [
 "index.html",
 "update.html",
 "manifest.webmanifest",
 "css/style.css",
 "js/app.js",
 "js/bigcube.js",
 "js/bluetooth.js",
 "js/case-trainer.js",
 "js/combo-matcher.js",
 "js/cube.js",
 "js/data-basics.js",
 "js/data-big.js",
 "js/data-f2l.js",
 "js/data-last-layer.js",
 "js/data-special.js",
 "js/data-wv.js",
 "js/data-zbll.js",
 "js/motion-notation.js",
 "js/print.js",
 "js/pwa.js",
 "js/render.js",
 "js/roux.js",
 "js/solver.js",
 "js/stackmat.js",
 "js/timer.js",
 "js/turn-stats.js",
 "icons/icon-180.png",
 "icons/icon-192.png",
 "icons/icon-512.png"
];
const assets = new Map(FILES.map(f => [new URL(f,self.registration.scope).href,f]));
assets.set(self.registration.scope, 'index.html');
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f+'?v=6ab82ffbe0', { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('rubik-academy-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => {
  if (e.data?.type === 'ra-version') e.source?.postMessage({type:'ra-version',version:'6ab82ffbe0'});
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  url.search = '';
  url.hash = '';
  const file = assets.get(url.href);
  if (!file) return;
  const key = file+'?v=6ab82ffbe0';
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(key)) || fetch(key)));
});
