const SHELL_CACHE = "hsk-learning-shell-v2";
const ASSET_CACHE = "hsk-learning-assets-v1";
const MEDIA_CACHE = "hsk-learning-media-v1";
const APP_SHELL_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await cache.addAll(APP_SHELL_URLS);
      let assets = [];
      try {
        const response = await fetch("/offline-assets.json", {
          cache: "no-store",
        });
        if (response.ok) {
          await cache.put("/offline-assets.json", response.clone());
          assets = await response.json();
        }
      } catch {
        // Development and older deployments may not expose the build manifest.
      }
      if (Array.isArray(assets) && assets.length > 0) {
        await cache.addAll(assets);
      }
    }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith("hsk-learning-") &&
              ![SHELL_CACHE, ASSET_CACHE, MEDIA_CACHE].includes(key),
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(request.url);
        return cached ?? fetch(request);
      }),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match("/index.html")) ?? Response.error();
      }),
    );
    return;
  }

  if (
    requestUrl.pathname.startsWith("/api/") ||
    requestUrl.pathname.includes("firestore")
  ) {
    return;
  }

  event.respondWith(
    caches.open(ASSET_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            void cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => cached ?? Response.error());
      return cached ?? network;
    }),
  );
});
