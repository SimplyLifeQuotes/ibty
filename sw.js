/* Offline cache. Bump VERSION whenever you upload a new index.html so phones pick it up. */
const VERSION = "ibty-v22";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("config.js")) return;
  /* network first so updates show up, cache when offline */
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});

/* Instant notifications: messages, nudges, check-ins, reminders */
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data && e.data.text() }; }
  if (d.notification && !d.title) { d.title = d.notification.title; d.body = d.notification.body; d.url = d.notification.navigate; }
  e.waitUntil((async () => {
    if (navigator.setAppBadge && d.tag === "msg") { try { await navigator.setAppBadge(1); } catch (x) {} }
    await self.registration.showNotification(d.title || "I'm Better Than You", { body: d.body || "", tag: d.tag ? "ibty-" + d.tag + "-" + Date.now() : undefined, icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || "./" } });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) { if ("focus" in w) { w.navigate(url).catch(() => {}); return w.focus(); } }
    return clients.openWindow(url);
  }));
});
