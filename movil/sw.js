/* NEXUS móvil · funcionamiento sin conexión. La API nunca se guarda en caché; la app sí (se actualiza sola). */
const CACHE = "nexus-movil-__VERSION__"; // la PC sustituye __VERSION__ por la versión de NEXUS
const BASE = ["./", "index.html", "app.js", "nucleo.js", "nativo.js", "nativo-config.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const guardado = await cache.match(e.request, { ignoreSearch: true });
      const red = fetch(e.request)
        .then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; })
        .catch(() => guardado);
      return guardado || red; // primero lo guardado (rápido y sin conexión) y se actualiza en segundo plano
    })
  );
});
