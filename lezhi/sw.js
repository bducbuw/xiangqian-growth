// 乐知 Service Worker —— 网络优先，离线时用缓存
const CACHE_NAME = 'lezhi-v14';
const ASSETS = [
  './', './index.html', './manifest.webmanifest?v=14',
  './css/app.css?v=14', './js/store.js?v=14', './js/check.js?v=14', './js/compress.js?v=14', './js/songs.js?v=14', './js/ai.js?v=14', './js/learn.js?v=14', './js/audio.js?v=14', './js/courses.js?v=14', './js/practice.js?v=14', './js/piano.js?v=14', './js/app.js?v=14',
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
