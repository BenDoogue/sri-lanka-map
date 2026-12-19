// Sri Lanka 2027 map – app shell service worker + push alerts
var CACHE = "sri-lanka-map-v11";
var SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png", "./badge-96.png"];
var APP_URL = "https://bendoogue.github.io/sri-lanka-map/";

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

// ---------- Push notifications ----------
self.addEventListener("push", function (e) {
  var data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = { body: e.data ? e.data.text() : "" }; }
  var title = data.title || "New suggestion";
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || "Someone suggested something",
    icon: "./icon-192.png",
    badge: "./badge-96.png",
    tag: data.tag || undefined,
    data: { url: data.url || APP_URL }
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || APP_URL;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0 && "focus" in c) return c.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  }));
});
