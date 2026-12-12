const CACHE_NAME = "taxiya-shell-v2";
const APP_SHELL = ["/", "/manifest.webmanifest", "/taxiya-icon-192.svg", "/taxiya-icon-512.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("taxiya-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;
  if (request.headers.has("authorization")) return;

  if (request.mode === "navigate") {
    if (url.pathname !== "/") return;
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && !response.headers.has("set-cookie") &&
            !/private|no-store/i.test(response.headers.get("cache-control") || "")) {
          await (await caches.open(CACHE_NAME)).put("/", response.clone());
        }
        return response;
      } catch {
        return (await caches.match("/")) || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/_next/static/") ||
      url.pathname === "/manifest.webmanifest" ||
      url.pathname.startsWith("/taxiya-icon-")) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) {
        await (await caches.open(CACHE_NAME)).put(request, response.clone());
      }
      return response;
    })());
  }
});
