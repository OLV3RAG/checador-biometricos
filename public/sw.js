/* Service worker mínimo para que el navegador ofrezca instalar la app.
   No guarda páginas ni fotos: el respaldo sin red vive en IndexedDB del kiosco. */
self.addEventListener("install", (evento) => {
  evento.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  /* La red sigue siendo la fuente. Sin respondWith no hay caché de la aplicación. */
});
