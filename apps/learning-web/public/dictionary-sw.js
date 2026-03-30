const CACHE_NAME = "hsk-dictionary-search-v2";
const CACHE_PREFIX = "hsk-dictionary-search-v";
const DICTIONARY_PATH_FRAGMENT = "/api/v1/dictionary/search";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  if (!url.pathname.includes(DICTIONARY_PATH_FRAGMENT)) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const networkResponse = await fetch(request);
        if (networkResponse.ok) {
          void cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      } catch {
        const cached = await cache.match(request);
        if (cached) {
          return cached;
        }

        const query = url.searchParams.get("query") ?? "";

        return new Response(
          JSON.stringify({
            success: true,
            data: {
              query,
              limit: Number(url.searchParams.get("limit") ?? "12"),
              source: "offline-cache",
              durationMs: 0,
              totalCandidates: 0,
              totalIndexedEntries: 0,
              items: [],
            },
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
            },
          },
        );
      }
    }),
  );
});
