// 같은 주소의 다른 앱과 캐시 저장소를 같이 쓰므로 내 접두어 캐시만 지운다. 네트워크 우선(자료 JSON도 늘 최신).
const CACHE = 'up-guide-v13';
const CACHE_PREFIX = 'up-guide-v';
const CORE = [
  './', './index.html', './assets/style.css', './assets/pretendard/pretendardvariable-dynamic-subset.css',
  './assets/app.mjs', './assets/model.mjs', './assets/views.mjs', './assets/video-player.mjs', './assets/comparison-view.mjs',
  './assets/transfer-model.mjs', './assets/transfer-views.mjs', './assets/transfer-ui.mjs', './assets/transfer-calculator.mjs',
  './assets/transfer-documents.mjs', './assets/transfer-tenure.mjs',
  './data/sources.json', './data/guides.json', './data/regions.json', './data/rules.json', './data/professional.json', './data/transfers.json',
  './data/transfer-schools.json',
  './manifest.webmanifest', './ys-install.js', './ys-qr.js', './qr.svg', './icons/icon-192.png'
];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return res; })
    .catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))));
});
