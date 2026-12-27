/* Keeps this folder out of the main app's worker. It caches nothing itself: requests go straight to the network. */
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
