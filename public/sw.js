// Minimal service worker so browsers offer "Install". It caches nothing:
// every request goes straight to the network, so an installed copy always
// runs the latest version of the game (no stale pages after an update).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request));
});
