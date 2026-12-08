// The service worker. `build/precachePlugin.ts` copies this file to dist/sw.js
// and fills in the two placeholders below, so the file list and the cache name
// are always the ones of the build it ships with.
//
// It does one job: keep the app itself (page, scripts, styles, worker, ONNX
// runtime) in Cache Storage so a reload with no network still works. The model
// is NOT handled here: transformers.js already keeps it in its own cache,
// "transformers-cache", which this file never touches.

// Changes whenever any built file changes (it is a hash of their contents),
// so every new build gets its own cache.
const CACHE_NAME = 'app-shell-__BUILD_ID__'
// Relative to the folder sw.js is served from, so the app also works when it is
// hosted in a sub-folder (GitHub Pages project sites).
const PRECACHE_PATHS = /* __PRECACHE_PATHS__ */ []

// Lifecycle, the parts that trip people up:
//
// 1. install: runs once per new sw.js. The cache is filled here, and the
//    install fails as a whole (nothing is used) if any file cannot be fetched,
//    which is what we want: a half-filled cache would break offline.
//
// 2. waiting: a NEW version does not take over while a tab still runs the old
//    one. It sits in "waiting" until every tab using the old version is closed.
//    We do not call skipWaiting() on purpose. This app loads some files late
//    and by hashed name (the worker, the 27 MB .wasm), so an old tab that
//    suddenly lost its cache would fail to find them in the new build.
//
// 3. activate: the old version has no tabs left. We delete the old app caches
//    here and not in install, because until now the old version was still in use.
//
// 4. claim: a page that was open BEFORE the very first activation is not
//    controlled by it until the next navigation. clients.claim() takes control
//    of it now. That is safe here: on the first install there is no older
//    version it could disagree with, and a later version only activates when
//    no old tab is left.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_PATHS.map(inScope))),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Only our own caches: "transformers-cache" holds the model and must stay.
      .then((names) => Promise.all(names.filter(isOldAppCache).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  // Not responding means the browser handles the request as if there were no
  // service worker. Everything that is not a same-origin GET is left to it,
  // so the model download (cross-origin) is never touched or kept here.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith(answerFromCache(request))
})

async function answerFromCache(request) {
  const cache = await caches.open(CACHE_NAME)
  // ignoreVary: a host that answers with "Vary: Origin" (vite preview does)
  // makes a stored response match only a request with the same Origin header,
  // and the page's own requests differ from the ones addAll made at install.
  // Every cached file is plain same-origin content, so the header is safe to ignore.
  const cached = await cache.match(request, { ignoreVary: true })
  if (cached) return cached
  // A page address we do not have as such (a query string, say) is still the same single page.
  if (request.mode === 'navigate') {
    const page = await cache.match(inScope('./'), { ignoreVary: true })
    if (page) return page
  }
  return fetch(request)
}

const inScope = (path) => new URL(path, self.registration.scope).href
const isOldAppCache = (name) => name.startsWith('app-shell-') && name !== CACHE_NAME
