const CACHE = "mawaeid-v2";
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(["/", "/app.js", "/manifest.json", "/icon-192.png"]))); });
self.addEventListener("activate", e => e.waitUntil(clients.claim()));
// الشبكة أولاً، ولو مفيش نت نعرض آخر نسخة محفوظة
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(clients.openWindow("/")); });
