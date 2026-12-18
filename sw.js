// Sri Lanka 2027 map – app shell service worker
var CACHE = "sri-lanka-map-v1";
var SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  // Only handle same-origin app-shell files. Supabase, OSM tiles and CDN assets go straight to the network.
  if (url.origin !== self.location.origin) return;
  var scope = new URL("./", self.location.href).pathname;
  var rel = url.pathname.slice(scope.length);
  var isShell = rel === "" || SHELL.indexOf("./" + rel) >= 0;
  if (!isShell) return;

  var isHTML = req.mode === "navigate" || rel === "" || rel === "index.html";
  if (isHTML) {
    // Network first, fall back to cached shell when offline.
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put("./index.html", copy); }); }
      return res;
    }).catch(function () {
      return caches.match("./index.html").then(function (m) { return m || caches.match("./"); });
    }));
  } else {
    // Cache first for manifest and icons, refresh in the background.
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (m) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return m; });
      return m || net;
    }));
  }
});
