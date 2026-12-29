const CACHE_NAME = 'travel-guide-v2.5.0';
const AUDIO_CACHE_NAME = 'travel-guide-audio-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './assets/icon-192.png',
  './data/trips/index.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME && k !== AUDIO_CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 구글지도 API/타일 및 GAS 요청은 SW 개입 없이 브라우저 직접 처리
  if (url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('google.com')) {
    return;
  }

  // 오디오 가이드 파일: 오프라인 캐시 우선 (앱 업데이트 시에도 유지)
  if (url.pathname.endsWith('.mp3')) {
    event.respondWith(
      caches.open(AUDIO_CACHE_NAME).then(cache =>
        cache.match(req.url).then(cached => cached || fetch(req))
      )
    );
    return;
  }

  // 외부 지도 타일은 네트워크 우선(실패 시 캐시)
  if (url.hostname.includes('tiles.openfreemap.org') || url.hostname.includes('unpkg.com')) {
    event.respondWith(
      fetch(req).then(res => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, clone));
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // 앱 셸 & 여행 JSON: 네트워크 우선(HTTP 캐시 우회) 후 오프라인 시 캐시 폴백 (항상 최신 일정 반영 + 오프라인 보장)
  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.status === 200) {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, clone));
      }
      return res;
    }).catch(() => caches.match(req).then(cached => cached || caches.match('./index.html')))
  );
});
