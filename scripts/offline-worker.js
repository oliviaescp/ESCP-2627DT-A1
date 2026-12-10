const scope = new URL(self.registration.scope);
const cachePrefix = `daishi:${scope.pathname}:`;
const cacheName = cachePrefix + release;
const shell = new URL("index.html", scope);
const assets = new Set(files.map((file) => new URL(file, scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          [...assets].map((url) => new Request(url, { cache: "reload" })),
        ),
      ),
  );
});

// Keep each open tab on one release. Activate the new cache once those tabs close.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) => name.startsWith(cachePrefix) && name !== cacheName,
            )
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== scope.origin) return;
  const appNavigation =
    event.request.mode === "navigate" &&
    (url.pathname === scope.pathname || url.pathname === shell.pathname);
  if (!appNavigation && !assets.has(url.href)) return;
  const target = appNavigation ? shell.href : url.href;
  event.respondWith(
    caches
      .open(cacheName)
      .then(
        async (cache) => (await cache.match(target)) ?? fetch(event.request),
      ),
  );
});
