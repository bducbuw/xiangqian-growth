// 乐知 Service Worker —— 网络优先，离线时用缓存
const CACHE_NAME = 'lezhi-v18';
const ASSETS = [
  './', './index.html', './manifest.webmanifest?v=18',
  './css/app.css?v=18', './js/store.js?v=18', './js/check.js?v=18', './js/compress.js?v=18', './js/songs.js?v=18', './js/ai.js?v=18', './js/learn.js?v=18', './js/audio.js?v=18', './js/courses.js?v=18', './js/practice.js?v=18', './js/piano.js?v=18', './js/me.js?v=18', './js/app.js?v=18',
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
