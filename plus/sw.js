// 每次更新任何文件，都要把版本号加 1
const CACHE_NAME = 'growth-plus-v13';
const CORE = ['./','./index.html','./style.css?v=13','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png',
  './js/db.js?v=13','./js/core.js?v=13','./js/ui.js?v=13','./js/home.js?v=13','./js/task.js?v=13','./js/goals.js?v=13','./js/plans.js?v=13','./js/me.js?v=13','./js/ai.js?v=13','./js/kb.js?v=13','./js/growth.js?v=13','./js/reward.js?v=13','./js/app.js?v=13'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('growth-plus-') && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.mode === 'navigate'){
    e.respondWith(fetch(e.request, {cache:'no-store'}).then(res => { if (res.ok){ const cp = res.clone(); caches.open(CACHE_NAME).then(c => c.put('./index.html', cp)); } return res; }).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => { if (res.ok){ const cp = res.clone(); caches.open(CACHE_NAME).then(c => c.put(e.request, cp)); } return res; }).catch(() => caches.match('./index.html'))));
});
