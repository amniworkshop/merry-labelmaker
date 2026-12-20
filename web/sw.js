// Offline support. Caches only this site's own files (page, code, fonts, sample).
// Address lists are never fetched from this site, so they are never cached here.
const CACHE = "merry-labelmaker-v1";
const SHELL = [
  "./", "index.html", "style.css", "icon.svg", "manifest.webmanifest",
  "js/app.js", "js/engine.js", "js/fonts.js", "js/labels.js", "js/render.js",
  "js/sheet.js", "js/surface.js", "js/ttf.js", "js/xlsx.js",
  "fonts/fonts.json", "fonts/MountainsofChristmas.ttf", "fonts/MountainsofChristmasBold.ttf",
  "fonts/Quicksand.ttf", "fonts/Nunito.ttf", "fonts/PatrickHand.ttf",
  "samples/nice_list.csv",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("merry-labelmaker-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.endsWith(".ttf")) {
    // Fonts never change: cache first
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // Everything else: fresh when online, cached when offline
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html"))));
});
