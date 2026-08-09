// Minimal service worker: network-first with cache fallback for same-origin
// files, so the app shell keeps working offline / on flaky connections.
// Tablebase requests (cross-origin) pass straight through untouched.

const CACHE = "endgame-trainer-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || e.request.method !== "GET") return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        // no-cache: revalidate with the server instead of trusting the HTTP
        // cache, so a fresh deploy is picked up on the next open.
        const resp = await fetch(e.request, { cache: "no-cache" });
        cache.put(e.request, resp.clone());
        return resp;
      } catch {
        const cached = await cache.match(e.request);
        if (cached) return cached;
        throw new Error("offline and not cached");
      }
    })()
  );
});
