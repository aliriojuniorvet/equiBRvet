const CACHE_NAME = "equibr-shell-v33";
const APP_SHELL = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];
const BIBLIOTECA = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(APP_SHELL.map((u) => new Request(u, {cache: "reload"})));
      // sem a biblioteca o app não abre offline
      await cache.add(BIBLIOTECA).catch(() => {});
      // lista de medicamentos para consultar sem sinal
      await cache.add(new Request("./bulario-mapa.json", {cache: "reload"})).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") { self.skipWaiting(); }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isImage = req.destination === "image";
  const doApp = url.origin === self.location.origin || req.url === BIBLIOTECA;
  // Dados do Supabase não passam pelo cache: o app já guarda no aparelho.
  if (!isImage && !doApp) return;

  // Responde na hora com o que está salvo e atualiza por trás (sinal fraco não trava).
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const salvo = await cache.match(req, {ignoreSearch: req.mode === "navigate"});
      const rede = fetch(req).then((res) => {
        if (res && (res.status === 200 || (isImage && res.type === "opaque")) && req.mode !== "navigate") cache.put(req, res.clone());
        else if (res && res.status === 200) cache.put("./index.html", res.clone());
        return res;
      });
      if (salvo) {
        event.waitUntil(rede.catch(() => {}));
        return req.mode === "navigate" && !url.search ? (await cache.match("./index.html")) || salvo : salvo;
      }
      return rede;
    })
  );
});
