const CACHE = 'smaaby-f8993c048828';
const FILES = ["./","./assets/gabarito-latin-ext-wght-normal-C-_vgDbo.woff2","./assets/gabarito-latin-wght-normal-ZpvQqcqY.woff2","./assets/index-6CYcqsOA.css","./assets/index-B5eIDvWb.js","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./icons/icon.svg","./icons/maskable-512.png","./index.html","./manifest.webmanifest"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('smaaby-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request.mode === 'navigate' ? './index.html' : e.request, { ignoreSearch: true, ignoreVary: true })) || fetch(e.request)));
});
