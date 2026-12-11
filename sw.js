/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// Offline support. The app shell is cached on the first visit. Later visits
// try the network first and fall back to the cache, so the app still opens
// with no connection. Nothing outside this site is ever requested.
const VERSION = "0.2.0";
const CACHE = "patternsmith-" + VERSION;
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "icon.svg",
  "fonts/jetbrains-mono-latin-400-normal.woff2",
  "fonts/jetbrains-mono-latin-700-normal.woff2",
  "fonts/playfair-display-latin-400-italic.woff2",
  "fonts/playfair-display-latin-700-normal.woff2",
  "fonts/source-serif-4-latin-400-italic.woff2",
  "fonts/source-serif-4-latin-400-normal.woff2",
  "fonts/source-serif-4-latin-600-normal.woff2",
  "src/main.js",
  "src/store.js",
  "src/examples.js",
  "src/fx.js",
  "src/ui/app.js",
  "src/ui/dom.js",
  "src/ui/json-view.js",
  "src/ui/regex-view.js",
  "src/regex/job.js",
  "src/regex/matcher.js",
  "src/regex/risk.js",
  "src/regex/runner.js",
  "src/regex/timeout.js",
  "src/regex/tokenizer.js",
  "src/regex/worker.js",
  "src/json/parser.js",
  "src/json/path-query.js",
  "src/json/tree.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit || caches.match("index.html"))),
  );
});
