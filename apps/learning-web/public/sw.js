const SHELL_CACHE = "hsk-learning-shell-v5";
const ASSET_CACHE = "hsk-learning-assets-v4";
const MEDIA_CACHE = "hsk-learning-media-v1";
const APP_SHELL_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

function isFirebaseRequest(url) {
  const hostname = url.hostname.toLowerCase();
  return (
    hostname === "googleapis.com" ||
    hostname.endsWith(".googleapis.com") ||
    hostname.endsWith(".firebaseapp.com") ||
    hostname.endsWith(".firebaseio.com") ||
    hostname.endsWith(".firebasedatabase.app")
  );
}

function isCacheableMediaRequest(request) {
  return ["audio", "font", "image", "video"].includes(request.destination);
}

async function cacheSuccessfulResponse(cache, url) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (response.ok && response.type !== "opaque") {
      await cache.put(url, response);
    }
  } catch {
    // Keep installing with the app shell and assets that are available.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const [shellCache, assetCache] = await Promise.all([
        caches.open(SHELL_CACHE),
        caches.open(ASSET_CACHE),
      ]);

      await Promise.all(
        APP_SHELL_URLS.map((url) => cacheSuccessfulResponse(shellCache, url)),
      );

      try {
        const response = await fetch("/offline-assets.json", {
          cache: "no-store",
        });
        if (response.ok) {
          await shellCache.put("/offline-assets.json", response.clone());
          const assets = await response.json();
          if (Array.isArray(assets)) {
            await Promise.all(
              assets
                .filter(
                  (asset) =>
                    typeof asset === "string" && asset.startsWith("/"),
                )
                .map((asset) => cacheSuccessfulResponse(assetCache, asset)),
            );
          }
        }
      } catch {
        // Development and older deployments may not expose the build manifest.
      }

      await self.skipWaiting();
    })(),
  );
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

      const mediaCache = await caches.open(MEDIA_CACHE);
      const cachedRequests = await mediaCache.keys();
      await Promise.all(
        cachedRequests
          .filter((request) => isFirebaseRequest(new URL(request.url)))
          .map((request) => mediaCache.delete(request)),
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
    // Firestore uses dynamic long-poll GET requests. Caching their responses
    // can replay stale channel frames and leave queries waiting forever.
    if (isFirebaseRequest(requestUrl) || !isCacheableMediaRequest(request)) {
      return;
    }

    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        const cached = await cache.match(request.url);
        if (cached) return cached;
        try {
          return await fetch(request);
        } catch {
          return new Response(null, {
            status: 504,
            statusText: "Offline",
          });
        }
      })(),
    );
    return;
  }

  if (request.mode === "navigate") {
    const shellUpdate = fetch(request)
      .then(async (response) => {
        if (response.ok && response.type === "basic") {
          const cache = await caches.open(SHELL_CACHE);
          await Promise.all([
            cache.put("/", response.clone()),
            cache.put("/index.html", response.clone()),
          ]);
        }
        return response;
      })
      .catch(() => null);

    event.waitUntil(shellUpdate.then(() => undefined));
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const cached =
          (await cache.match(request)) ??
          (await cache.match("/index.html"));
        return cached ?? (await shellUpdate) ?? Response.error();
      })(),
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
    (async () => {
      const assetCache = await caches.open(ASSET_CACHE);
      const shellCache = await caches.open(SHELL_CACHE);
      const cached =
        (await assetCache.match(request)) ?? (await shellCache.match(request));
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          await assetCache.put(request, response.clone());
        }
        return response;
      } catch {
        return Response.error();
      }
    })(),
  );
});
