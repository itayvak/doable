// Doable's service worker. Kept deliberately small:
// - Pages always come from the network, so tasks are never stale and nothing
//   private is left in a cache after logging out. When the network is down,
//   a page load shows the offline page instead of the browser's error.
// - Next's build assets (/_next/static) have a content hash in their names and
//   never change, so they're served from the cache once fetched, which makes
//   the app start faster.

const VERSION = "v1";
const PAGES_CACHE = `doable-pages-${VERSION}`;
const ASSETS_CACHE = `doable-assets-${VERSION}`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, "/icon.svg"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== PAGES_CACHE && key !== ASSETS_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE_URL, { cacheName: PAGES_CACHE })),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(ASSETS_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
  }
  // Everything else (server actions, API routes, RSC requests) goes straight
  // to the network as if there were no service worker.
});
