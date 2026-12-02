// Service worker do The System.
// Os arquivos do app ficam em cache para abrir rápido (e abrir a tela mesmo sem internet).
// Sempre tenta a rede primeiro, então uma atualização do app chega logo. Nunca guarda /api/.
const CACHE = "the-system-v1";
const ARQUIVOS = ["/", "/style.css", "/script.js", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const req = evento.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  evento.respondWith(
    fetch(req)
      .then((resp) => {
        if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return resp;
      })
      .catch(() => caches.match(req).then((guardado) => guardado || caches.match("/")))
  );
});
