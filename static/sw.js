// Patch Notes offline support. Network first: online, every request goes to the network as normal, so a new
// build is seen straight away; a copy of each successful same-site response is kept, and used only when the
// network fails (offline). Nothing from other sites is touched (the feedback form, outlet links), and only GETs.
const CACHE = "pn-offline-v2";
const CORE = ["./", "fonts/fonts.css", "manifest.webmanifest", "icons/icon-192.png"];

// Lesson text, the glossary's explanations and the PBQs (filled in by the build): stored as well, so they open offline
// after one visit. One that fails to download doesn't stop the worker installing.
const LATER = [];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).then(() => Promise.allSettled(LATER.map(f => c.add(f))))).then(() => self.skipWaiting()));
});

// The build adds the current stylesheet, script and data (site, app and data.<hash>) to CORE. Older ones are dropped here, so each release
// doesn't leave another copy behind.
const HASHED = /\/(site|app|data)\.[0-9a-f]{10}\.(css|js)$/;
const oldFiles = c => c.keys().then(reqs => Promise.all(reqs.filter(r => HASHED.test(new URL(r.url).pathname)
  && !CORE.some(f => new URL(f, self.location).href === r.url)).map(r => c.delete(r))));
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("pn-offline-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => caches.open(CACHE)).then(oldFiles).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // A file named by its contents can't be out of date, so a stored copy is used straight away.
  if (HASHED.test(url.pathname)) { e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})); }
    return res;
  }))); return; }
  e.respondWith(fetch(req).then(res => {
    // waitUntil keeps the worker alive until the copy is stored (it could otherwise be stopped part-way).
    if (res.ok && res.type === "basic") { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === "navigate" ? caches.match("./") : Response.error()))));
});
