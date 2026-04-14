const CACHE_NAME = "hsk-dictionary-search-v2";
const CACHE_PREFIX = "hsk-dictionary-search-v";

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

// Intentionally no fetch proxy handler.
// Learner-web dictionary is Firebase-driven and handles offline fallback in app caches.
