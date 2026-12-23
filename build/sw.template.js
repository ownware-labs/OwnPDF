/* Keeps the whole app on the device. The build fills in the version and the file list. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `ownpdf-${VERSION}`;

self.addEventListener('install', (event) => {
  // 'reload' skips the HTTP cache, so a new version never keeps an old file.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith('ownpdf-') && name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'use-now') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const wanted = request.mode === 'navigate' ? './' : request;
  // Many hosts send "Vary: Origin". Without ignoreVary, scripts and styles would miss the cache.
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(wanted, { ignoreSearch: true, ignoreVary: true })).then((known) => known ?? fetch(request)));
});
