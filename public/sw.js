/* SPL Live service worker.
   Goal: the pages open even with no signal at the ground (the scorer's taps are already kept
   on the phone and sent when the signal returns). The live score itself always comes from the
   network (Supabase, a different origin), so it is never served stale from here.
   - Pages: network first (4 s), then the saved copy.
   - Next.js build files, icons, fonts: cache first (their names change on every build). */
const VERSION = "spl-v1";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const PRECACHE = ["/", "/score", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/mark.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page tells us which build files it loaded before this worker was in control.
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "cache-urls" && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(ASSETS).then((c) =>
        Promise.all(
          data.urls.map((u) =>
            c.match(u).then((hit) => hit || fetch(u).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null)),
          ),
        ),
      ),
    );
  }
});

const isAsset = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2?|png|svg|ico)$/.test(url.pathname);

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, maps: straight to the network

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL);
        try {
          const res = await Promise.race([fetch(req), timeout(4000)]);
          if (res.ok) cache.put(url.pathname, res.clone());
          return res;
        } catch {
          return (
            (await cache.match(url.pathname)) ||
            (await cache.match(url.pathname === "/score" ? "/score" : "/")) ||
            new Response("<h1>Offline</h1><p>Open SPL Live once with a connection, then it works offline.</p>", {
              headers: { "Content-Type": "text/html; charset=utf-8" },
            })
          );
        }
      })(),
    );
    return;
  }

  if (isAsset(url)) {
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Everything else (RSC payloads, manifest…): network, falling back to any saved copy.
  event.respondWith(fetch(req).catch(() => caches.match(req).then((r) => r || Response.error())));
});
