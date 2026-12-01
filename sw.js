"use strict";
// KeyForge service worker — network-first, so users always get the latest version when online and
// fall back to the cached copy offline. Only same-origin GET requests for the static app are handled;
// nothing user-specific ever passes through here.
const VERSION = "2.0.1";
const CACHE = `keyforge-${VERSION}`;
const PRECACHE = [
  "./", "index.html", "security.html", "privacy.html", "404.html",
  "assets/css/style.css",
  "assets/js/theme.js", "assets/js/common.js", "assets/js/app.js", "assets/js/generator.js", "assets/js/strength.js", "assets/js/wordlist.js",
  "assets/img/logo.svg", "assets/img/favicon.svg", "assets/img/icon-192.png", "assets/img/icon-512.png", "assets/img/apple-touch-icon.png",
  "manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("keyforge-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    } catch {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (request.mode === "navigate") return (await caches.match("index.html")) || Response.error();
      return Response.error();
    }
  })());
});
