/* Offline cache. Bump VERSION whenever you upload a new index.html so phones pick it up. */
const VERSION = "ibty-v34";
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
    // The icon badge is the server's count of unseen inbox items, not just 1.
    if (navigator.setAppBadge) { try { const n = +d.badge || 0; n > 0 ? await navigator.setAppBadge(n) : await navigator.clearAppBadge(); } catch (x) {} }
    try { const c = await caches.open("ibty-meta"); await c.put("/__lastpush", new Response(JSON.stringify({ at: Date.now(), title: d.title || "" }))); } catch (x) {}
    // Always visible. iPhone stops push for apps that receive pushes without showing one.
    await self.registration.showNotification(d.title || "Iron Sharpens Iron", { body: d.body || "", tag: d.live ? "ibty-live" : d.tag ? "ibty-" + d.tag + "-" + Date.now() : undefined, renotify: !!(d.live && d.renotify), icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || "./", iid: d.iid || "" } });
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

/* The browser replaced our push subscription: subscribe again and send it to the server. */
self.addEventListener("pushsubscriptionchange", e => {
  e.waitUntil((async () => {
    try {
      const c = await caches.open("ibty-meta"), r = await c.match("/__sub"); if (!r) return;
      const m = await r.json(), b64 = m.vapid.replace(/-/g, "+").replace(/_/g, "/"), key = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
      const sub = (e.newSubscription) || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await fetch(m.server + "/api/resub", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ who: m.who, oldId: m.id, rk: m.rk, sub: sub.toJSON() }) });
    } catch (x) {}
  })());
});
/* The app asks the worker to close lock-screen notifications for items you've already seen. */
self.addEventListener("message", e => {
  const m = e.data || {};
  if (m.type === "seen" && Array.isArray(m.iids)) e.waitUntil(self.registration.getNotifications().then(ns => ns.forEach(n => { if (n.data && m.iids.includes(n.data.iid)) n.close(); })).catch(() => {}));
  if (m.type === "badge" && navigator.setAppBadge) e.waitUntil((m.n > 0 ? navigator.setAppBadge(m.n) : navigator.clearAppBadge()).catch(() => {}));
});
