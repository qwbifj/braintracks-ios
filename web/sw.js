// 离线缓存：应用外壳 + 关卡内容
const VERSION = 'bt-v1';
const CORE = [
  './',
  './index.html',
  './app.css',
  './manifest.webmanifest',
  './js/app.js',
  './js/ui.js',
  './js/store.js',
  './js/api.js',
  './js/content.js',
  './js/scoring.js',
  './js/rng.js',
  './js/audio.js',
  './js/sha256.js',
  './js/games/index.js',
  './js/games/base.js',
  './js/games/mcq.js',
  './js/games/generators.js',
  './js/games/nback.js',
  './js/games/gonogo.js',
  './js/games/stroop.js',
  './js/games/switching.js',
  './js/games/wmshelf.js',
  './content/builtin.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;

  // 内容包：网络优先，失败回退缓存
  if (url.pathname.includes('/content/')) {
    e.respondWith(
      fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(e.request))
    );
    return;
  }

  // 静态资源：缓存优先 + 后台更新
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const net = fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
