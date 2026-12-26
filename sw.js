const C = "i1";
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(C).then((c) =>
      c.addAll(["./", "./index.html", "./itinerary.html", "./itinerary.js", "./assets/ceruleanBootswatch.min.css", "./manifest.webmanifest"]),
    ),
  );
});
self.addEventListener("fetch", (e) => {
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
