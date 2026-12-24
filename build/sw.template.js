/* Keeps the whole app on the device. The build fills in the version and the file list. */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `ownpdf-${VERSION}`;
/** The page fills this one when the user loads the Office pack. A new version of the app keeps it. */
const OFFICE = 'ownpdf-office';

self.addEventListener('install', (event) => {
  // 'reload' skips the HTTP cache, so a new version never keeps an old file.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith('ownpdf-') && name !== CACHE && name !== OFFICE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'use-now') self.skipWaiting();
});

/** LibreOffice needs memory that several threads share. Browsers allow that only for pages with these headers, which many hosts cannot send. */
function isolated(response) {
  if (response.type === 'opaque' || response.type === 'error' || response.redirected) return response;
  const headers = new Headers(response.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response([101, 204, 205, 304].includes(response.status) ? null : response.body, { status: response.status, statusText: response.statusText, headers });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const wanted = request.mode === 'navigate' ? './' : request;
  const cache = url.href.startsWith(new URL('office/', self.registration.scope).href) ? OFFICE : CACHE;
  // Many hosts send "Vary: Origin". Without ignoreVary, scripts and styles would miss the cache.
  event.respondWith(caches.open(cache).then((files) => files.match(wanted, { ignoreSearch: true, ignoreVary: true })).then((known) => known ?? fetch(request)).then(isolated));
});
