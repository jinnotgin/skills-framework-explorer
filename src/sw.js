// Lets the app open offline. The build fills in the list of its own files.
// Pages come from the network whenever it answers, so a deploy shows on the next load.
// The framework data is not cached here: the app already keeps it in IndexedDB.
const PRECACHE = __PRECACHE__;
const PREFIX = 'sfe-app-' + new URL(self.registration.scope).pathname + '-';
const CACHE = PREFIX + '__VERSION__';
const INDEX = new URL('index.html', self.registration.scope).href;
const ASSETS = new URL('assets/', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((path) => new Request(new URL(path, self.registration.scope), { cache: 'no-cache' })))),
  );
});

// No skipWaiting: a new worker takes over once every tab of the old build has closed,
// so an open tab can still load the older files it asks for.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)))),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(INDEX, { cacheName: CACHE })) ?? Response.error()));
  } else if (request.url.startsWith(ASSETS)) {
    // Built file names change with their contents, so a cached copy is never out of date.
    event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
  }
});
