/* Friends HUB Party — Service Worker v1.0
   Cache Strategy:
   - Google Fonts & CDN libs: Cache-First (fast loading)
   - HTML shell: Network-First (always get latest features)
   - Other same-origin assets: Stale-While-Revalidate (fast, and refreshed in the background)
   - API calls (Gemini, PeerJS signaling): Network-Only (real-time)
*/
const CACHE_NAME = 'fhp-v11-cinema-stream';
const CDN_CACHE = 'fhp-cdn-v8';

// Assets to pre-cache on install
const PRECACHE_ASSETS = [
  './',
  './manifest.json'
];

// CDN URLs to cache on first use
const CDN_PATTERNS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'unpkg.com'
];

// URLs that must always go to network (no caching)
const NETWORK_ONLY_PATTERNS = [
  'generativelanguage.googleapis.com',
  'peerjs.com',
  '0.peerjs.com'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME && key !== CDN_CACHE)
            .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = event.request.url;

  // Only GET requests can be cached (Cache.put throws on POST etc.)
  if (event.request.method !== 'GET' || !url.startsWith('http')) return;

  // Network-only for real-time APIs
  if (NETWORK_ONLY_PATTERNS.some(p => url.includes(p))) {
    return; // let it fall through to network
  }

  // Cache-first for CDN assets (fonts, JS libraries)
  if (CDN_PATTERNS.some(p => url.includes(p))) {
    event.respondWith(
      caches.open(CDN_CACHE).then(cache =>
        cache.match(event.request).then(cached => {
          if (cached) return cached;
          return fetch(event.request).then(response => {
            if (response.ok || response.type === 'opaque') cache.put(event.request, response.clone());
            return response;
          });
        })
      )
    );
    return;
  }

  // Network-first for the HTML shell (always get latest)
  if (event.request.mode === 'navigate' || url.endsWith('.html')) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Stale-while-revalidate for other same-origin assets.
  // (Old code cloned the response *after* returning it, which throws "body already used",
  //  and never refreshed cached files, so users could be stuck on old code.)
  if (new URL(url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE_NAME).then(cache =>
      cache.match(event.request).then(cached => {
        const network = fetch(event.request).then(response => {
          if (response.status === 200) cache.put(event.request, response.clone()).catch(() => {});
          return response;
        }).catch(() => cached || Response.error());
        return cached || network;
      })
    )
  );
});
