const prefix = "leadtrack-shell-";
const cacheName = prefix + "__BUILD_ID__";
const shell = [
  "/",
  "/main.js",
  "/main.css",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          shell.map(
            (path) =>
              new Request(path, { cache: "reload", credentials: "omit" }),
          ),
        ),
      ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(prefix) && name !== cacheName)
            .map((name) => caches.delete(name)),
        ),
      ),
  );
});

async function publicAsset(request, path) {
  try {
    return await fetch(request);
  } catch {
    const cached = await caches
      .open(cacheName)
      .then((cache) => cache.match(path))
      .catch(() => undefined);
    if (cached) return cached;
    if (path !== "/") return Response.error();
    return new Response(
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LeadTrack offline</title><main><h1>LeadTrack</h1><p>Reconnect to access your workspace.</p><a href="/">Try again</a></main></html>',
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.search ||
    !shell.includes(url.pathname)
  )
    return;
  event.respondWith(publicAsset(request, url.pathname));
});
