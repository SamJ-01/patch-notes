// Patch Notes offline support. Network first: online, every request goes to the network as normal, so a new
// build is seen straight away; a copy of each successful same-site response is kept, and used only when the
// network fails (offline). Nothing from other sites is touched (the feedback form, outlet links), and only GETs.
const CACHE = "pn-offline-v2";
const CORE = ["./", "fonts/fonts.css", "manifest.webmanifest", "icons/icon-192.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

// The build adds the current stylesheet (site.<hash>.css) to CORE. Older ones are dropped here, so each release
// doesn't leave another copy behind.
const oldCss = c => c.keys().then(reqs => Promise.all(reqs.filter(r => /\/site\.[0-9a-f]{10}\.css$/.test(new URL(r.url).pathname)
  && !CORE.some(f => new URL(f, self.location).href === r.url)).map(r => c.delete(r))));
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("pn-offline-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => caches.open(CACHE)).then(oldCss).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(res => {
    // waitUntil keeps the worker alive until the copy is stored (it could otherwise be stopped part-way).
    if (res.ok && res.type === "basic") { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === "navigate" ? caches.match("./") : Response.error()))));
});
