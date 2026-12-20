// 爆笑水滸傳大富翁 — 離線快取
const CACHE_NAME = 'shuihu-monopoly-v7';
const NAV_TIMEOUT_MS = 2500;
const NAV_NOCACHE_TIMEOUT_MS = 20000;
const FALLBACK_HTML = '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>fallback</title></head>'
  + '<body style="margin:0;background:#231d18;color:#f4ebd8;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center">'
  + '<div style="padding:24px;max-width:340px"><div style="font-size:56px">&#127982;</div>'
  + '<h1 style="font-size:20px;color:#f7dca8;margin:12px 0 8px">爆笑水滸傳大富翁</h1>'
  + '<p style="font-size:14px;line-height:1.7;color:#e6d7b9">網路連線較慢，遊戲還在下載中。<br>下載會在背景繼續，完成後將自動重新開啟；<br>也可以保持這個畫面，稍候點下方按鈕。</p>'
  + '<button onclick="location.reload()" style="margin-top:10px;background:#b92b27;color:#fff;border:0;border-radius:10px;padding:12px 22px;font-size:15px">重新載入</button>'
  + '<p style="font-size:12px;color:#cbbba0;margin-top:14px">若已連上穩定 Wi-Fi，請稍候片刻再試。</p></div>'
  + '<script>setTimeout(function(){location.reload();},45000);</' + 'script></body></html>';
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
        // 頭像與音樂（assets.js）best-effort 預快取：與核心 addAll 分開，失敗不影響安裝；
        // 首次連網造訪後即可離線取得頭像與音樂（頁面載入時 runtime handler 也會快取一份）
        try { await cache.add('./assets.js'); } catch (e) {}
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
      const network = fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {}));
        }
        return response;
      });
      // 慢網路逾時先用快取開啟，網路在背景跑完後更新快取，下次開啟即新版
      event.waitUntil(network.catch(() => {}));
      if (!cached) {
        try {
          return await Promise.race([
            network,
            new Promise((resolve) => setTimeout(() => resolve(new Response(FALLBACK_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })), NAV_NOCACHE_TIMEOUT_MS))
          ]);
        } catch (e) {
          return new Response(FALLBACK_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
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
