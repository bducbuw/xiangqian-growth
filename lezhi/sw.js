// 乐知 Service Worker —— 网络优先，离线时用缓存
const CACHE_NAME = 'lezhi-v16';
const ASSETS = [
  './', './index.html', './manifest.webmanifest?v=16',
  './css/app.css?v=16', './js/store.js?v=16', './js/check.js?v=16', './js/compress.js?v=16', './js/songs.js?v=16', './js/ai.js?v=16', './js/learn.js?v=16', './js/audio.js?v=16', './js/courses.js?v=16', './js/practice.js?v=16', './js/piano.js?v=16', './js/me.js?v=16', './js/app.js?v=16',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('lezhi-') && k !== CACHE_NAME).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
