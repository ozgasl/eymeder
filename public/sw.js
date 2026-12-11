/* EYMeder hafif service worker.
 * Amaç: uygulamayı ana ekrana eklenebilir yapmak ve çevrimdışıyken
 * anlaşılır bir sayfa göstermek. Kimlikli sayfa/API verisi ASLA önbelleğe
 * alınmaz (eski veri / başkasının verisi riski yok). */
const VERSION = "eymeder-v1";
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((c) => c.addAll([OFFLINE_URL, "/icon-192.png"])).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, Fonzip vb. dokunulmaz
  if (url.pathname.startsWith("/api/")) return;

  // Sayfa gezintileri: ağ; ağ yoksa çevrimdışı sayfa.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // Değişmez derleme çıktıları ve ikonlar: önbellek öncelikli.
  if (url.pathname.startsWith("/_next/static/") || /^\/(icon-|apple-touch-icon|favicon)/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});
