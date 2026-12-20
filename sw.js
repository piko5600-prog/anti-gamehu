// 爆笑水滸傳大富翁 — 離線快取
const CACHE_NAME = 'shuihu-monopoly-v5';
const NAV_TIMEOUT_MS = 2500;
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => { await cache.addAll(CORE_ASSETS); // 外部 CDN 一併預快取，離線首次開啟版面才不會跑掉（失敗不影響安裝）
        try { await cache.add('https://cdn.tailwindcss.com'); } catch (e) {}
        try { await cache.add('https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@500;700;900&display=swap'); } catch (e) {}
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cached = await caches.match('./index.html');
      const network = fetch(request).then(async (response) => {
        if (response && response.ok) {
          const copy = response.clone();
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', copy);
        }
        return response;
      });
      // 慢網路逾時先用快取開啟，網路在背景跑完後更新快取，下次開啟即新版
      event.waitUntil(network.catch(() => {}));
      if (!cached) {
        try { return await network; }
        catch (e) { return new Response('', { status: 504, statusText: 'Offline' }); }
      }
      try {
        return await Promise.race([
          network,
          new Promise((resolve) => setTimeout(() => resolve(cached), NAV_TIMEOUT_MS))
        ]);
      } catch (e) {
        return cached;
      }
    })());
    return;
  }

  // 靜態資源（含 Tailwind CDN、Google Fonts）：快取優先，背景更新
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok || response.type === 'opaque') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
