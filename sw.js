// Sulsul-Travel Service Worker
const V = 'st-shell-v3.1.2';
const CACHE_NAME = V;
const CACHE_PREFIX = 'st-shell-';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './css/utilities.css?v=3.1.2',
  './css/app-theme.css?v=3.1.2',
  './css/companion.css?v=3.1.2',
  './css/companion-refresh.css?v=3.1.2',
  './css/moment-journal.css?v=3.1.2',
  './css/sheets.css?v=3.1.2',
  './css/windows.css?v=3.1.2',
  './css/visit-map.css?v=3.1.2',
  './css/travel-spirit.css?v=3.1.2',
  './css/home.css?v=3.1.2',
  './css/trip-day.css?v=3.1.2',
  './css/trip-tabs.css?v=3.1.2',
  './css/trip-plan.css?v=3.1.2',
  './css/essay.css?v=3.1.2',
  './js/domain/trip-adapter.js?v=3.1.2',
  './js/domain/currency-wallets.js?v=3.1.2',
  './js/domain/country-catalog.js?v=3.1.2',
  './js/domain/place-coords.js?v=3.1.2',
  './js/domain/trip-cities.js?v=3.1.2',
  './js/domain/saved-marks.js?v=3.1.2',
  './js/domain/transit-kind.js?v=3.1.2',
  './js/domain/trip-starter.js?v=3.1.2',
  './js/domain/phrasebook.js?v=3.1.2',
  './js/domain/chat-prompt.js?v=3.1.2',
  './js/domain/korea-map-data.js?v=3.1.2',
  './js/domain/korea-map-paths.js?v=3.1.2',
  './js/domain/world-subregions-data.js?v=3.1.2',
  './js/domain/world-subregions-paths.js?v=3.1.2',
  './js/domain/world-map.js?v=3.1.2',
  './js/content/version-history.js?v=3.1.2',
  './js/domain/travel-places.js?v=3.1.2',
  './js/domain/travel-gravity.js?v=3.1.2',
  './js/domain/travel-entitlements.js?v=3.1.2',
  './js/domain/travel-lounge.js?v=3.1.2',
  './js/domain/travel-playground.js?v=3.1.2',
  './js/domain/usage-telemetry.js?v=3.1.2',
  './js/domain/place-locator.js?v=3.1.2',
  './js/domain/travel-essays.js?v=3.1.2',
  './js/domain/travel-level.js?v=3.1.2',
  './js/domain/voucher-parser.js?v=3.1.2',
  './js/domain/ai-draft-validation.js?v=3.1.2',
  './js/domain/live-itinerary.js?v=3.1.2',
  './js/presentation/live-itinerary-bridge.js?v=3.1.2',
  './css/live-itinerary.css?v=3.1.2',
  './css/expense-mobile.css?v=3.1.2',
  './js/infrastructure/storage/expense-photo-repository.js?v=3.1.2',
  './js/infrastructure/storage/document-store.js?v=3.1.2',
  './js/infrastructure/storage/place-store.js?v=3.1.2',
  './js/infrastructure/storage/essay-store.js?v=3.1.2',
  './js/infrastructure/storage/photo-compression.js?v=3.1.2',
  './js/domain/photo-optimization.js?v=3.1.2',
  './js/infrastructure/storage/photo-cleanup.js?v=3.1.2',
  './css/photo-optimization.css?v=3.1.2',
  './js/domain/schedule-change.js?v=3.1.2',
  './js/domain/spot-realignment.js?v=3.1.2',
  './js/domain/travel-records.js?v=3.1.2',
  './js/domain/travel-story.js?v=3.1.2',
  './js/infrastructure/storage/media-repository.js?v=3.1.2',
  './js/infrastructure/storage/record-media-store.js?v=3.1.2',
  './js/presentation/moment-journal.js?v=3.1.2',
  './js/presentation/travel-story-ui.js?v=3.1.2',
  './js/infrastructure/collaboration/supabase-travel-service.js?v=3.1.2',
  './js/infrastructure/collaboration/supabase-lounge-service.js?v=3.1.2',
  './js/config/collaboration-config.js?v=3.1.2',
  './js/presentation/collaboration-ui.js?v=3.1.2',
  './js/presentation/companion-ui.js?v=3.1.2',
  './js/domain/trip-dates.js?v=3.1.2',
  './js/domain/trip-transfer.js?v=3.1.2',
  './js/domain/trip-text.js?v=3.1.2',
  './js/domain/schedule-overlap.js?v=3.1.2',
  './js/domain/itinerary-lines.js?v=3.1.2',
  './js/domain/trip-zone.js?v=3.1.2',
  './js/domain/day-conditions.js?v=3.1.2',
  './js/domain/trip-calendar.js?v=3.1.2',
  './js/domain/expense-split.js?v=3.1.2',
  './js/domain/share-base.js?v=3.1.2',
  './js/domain/trip-update.js?v=3.1.2',
  './js/domain/essay-source.js?v=3.1.2',
  './js/domain/share-link.js?v=3.1.2',
  './js/domain/travel-backup.js?v=3.1.2',
  './js/presentation/storage-health-ui.js?v=3.1.2',
  './js/presentation/activity-journal.js?v=3.1.2',
  './js/presentation/ui-actions.js?v=3.1.2',
  './js/presentation/draft-recovery.js?v=3.1.2',
  './js/presentation/modal-rules.js?v=3.1.2',
  './js/presentation/travel-spirit.js?v=3.1.2',
  './js/presentation/travel-level-ui.js?v=3.1.2',
  './js/presentation/lazy-script.js?v=3.1.2',
  './js/presentation/version-history-ui.js?v=3.1.2',
  './js/presentation/korea-map-loader.js?v=3.1.2',
  './js/presentation/world-map-loader.js?v=3.1.2',
  './js/presentation/world-subregions-loader.js?v=3.1.2',
  './js/presentation/visit-leaflet-map.js?v=3.1.2',
  './js/presentation/visit-map-stage.js?v=3.1.2',
  './js/presentation/visit-map-ui.js?v=3.1.2',
  './js/presentation/gravity-map-ui.js?v=3.1.2',
  './js/presentation/quick-visit-ui.js?v=3.1.2',
  './js/presentation/postcard-art.js?v=3.1.2',
  './js/presentation/postcard-ui.js?v=3.1.2',
  './js/presentation/essay-ui.js?v=3.1.2',
  './js/presentation/essay-editor-ui.js?v=3.1.2',
  './js/presentation/trip-essays.js?v=3.1.2',
  './js/presentation/quick-currency-ui.js?v=3.1.2',
  './js/presentation/voucher-import-ui.js?v=3.1.2',
  './js/presentation/trip-transfer-ui.js?v=3.1.2',
  './js/presentation/schedule-change-ui.js?v=3.1.2',
  './js/presentation/photo-optimization-ui.js?v=3.1.2',
  './js/presentation/travel-backup-ui.js?v=3.1.2',
  './js/presentation/live-itinerary-ui.js?v=3.1.2',
  './js/presentation/spot-realignment-ui.js?v=3.1.2',
  './js/presentation/collaboration-review.js?v=3.1.2',
  './js/presentation/mobile-navigation.js?v=3.1.2',
  './js/presentation/workspace-header.js?v=3.1.2',
  './js/presentation/shell-actions.js?v=3.1.2',
  './js/presentation/exchange-ui.js?v=3.1.2',
  './js/presentation/plan-blocks.js?v=3.1.2',
  './js/presentation/plan-timeline.js?v=3.1.2',
  './js/presentation/plan-map.js?v=3.1.2',
  './js/presentation/route-map.js?v=3.1.2',
  './js/presentation/lifetime-analytics.js?v=3.1.2',
  './js/presentation/hub-view.js?v=3.1.2',
  './js/presentation/settings-ui.js?v=3.1.2',
  './js/presentation/schedule-tuning-ui.js?v=3.1.2',
  './js/presentation/destination-search.js?v=3.1.2',
  './js/presentation/create-trip-ui.js?v=3.1.2',
  './js/presentation/draft-studio-ui.js?v=3.1.2',
  './js/presentation/field-tools-ui.js?v=3.1.2',
  './js/presentation/phrasebook-ui.js?v=3.1.2',
  './js/presentation/report-ui.js?v=3.1.2',
  './js/presentation/gist-sync-ui.js?v=3.1.2',
  './js/presentation/ai-chat-ui.js?v=3.1.2',
  './js/presentation/quick-capsule-ui.js?v=3.1.2',
  './js/presentation/spot-cards.js?v=3.1.2',
  './js/presentation/today-view.js?v=3.1.2',
  './js/presentation/companion-modals-ui.js?v=3.1.2',
  './js/presentation/plan-guides.js?v=3.1.2',
  './js/presentation/budget-ui.js?v=3.1.2',
  './js/presentation/budget-pacing.js?v=3.1.2',
  './js/presentation/expense-analytics.js?v=3.1.2',
  './js/presentation/expenses-tab.js?v=3.1.2',
  './js/presentation/journal-tab.js?v=3.1.2',
  './js/presentation/checklist-tab.js?v=3.1.2',
  './js/presentation/expense-editor.js?v=3.1.2',
  './js/presentation/receipt-scan.js?v=3.1.2',
  './js/application/ai-engine.js?v=3.1.2',
  './js/presentation/ai-draft-ui.js?v=3.1.2',
  './js/domain/record-search.js?v=3.1.2',
  './js/presentation/modal-focus.js?v=3.1.2',
  './js/presentation/undo-delete.js?v=3.1.2',
  './js/presentation/trip-dates-ui.js?v=3.1.2',
  './js/presentation/trip-cities-ui.js?v=3.1.2',
  './js/presentation/trip-text-ui.js?v=3.1.2',
  './js/presentation/itinerary-paste-ui.js?v=3.1.2',
  './js/presentation/trip-calendar-ui.js?v=3.1.2',
  './js/presentation/received-link-ui.js?v=3.1.2',
  './js/presentation/expense-split-ui.js?v=3.1.2',
  './js/presentation/share-update-ui.js?v=3.1.2',
  './js/presentation/trip-actions.js?v=3.1.2',
  './donate-qr.png',
  './vendor/leaflet/leaflet.css',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/images/marker-icon.png',
  './vendor/leaflet/images/marker-icon-2x.png',
  './vendor/leaflet/images/marker-shadow.png',
  './vendor/leaflet/images/layers.png',
  './vendor/leaflet/images/layers-2x.png',
  './vendor/lz-string/lz-string.min.js',
  './manifest.webmanifest?v=3.1.2',
  './kb-travel.js?v=3.1.2',
  './js/destinations/destination-registry.js?v=3.1.2',
  './js/destinations/pack-default.js?v=3.1.2',
  './js/destinations/pack-south-america.js?v=3.1.2',
  './js/destinations/pack-yunnan.js?v=3.1.2',
  './js/destinations/emergency-contacts.js?v=3.1.2',
  './js/infrastructure/storage/legacy-trip-repository.js?v=3.1.2',
  './js/infrastructure/storage/idb-trip-repository.js?v=3.1.2',
  './js/infrastructure/storage/trip-store.js?v=3.1.2',
  './js/infrastructure/storage/settings-repository.js?v=3.1.2',
  './js/infrastructure/storage/journal-overflow-repository.js?v=3.1.2',
  './js/app/trip-commands.js?v=3.1.2',
  './js/app/modal-control.js?v=3.1.2',
  './js/app/main.js?v=3.1.2',
  './js/application/orchestration.mjs?v=3.1.2',
  './js/domain/replan.mjs?v=3.1.2',
  './icons/spirit/scene.webp',
  './icons/spirit/pin.webp',
  './icons/spirit/map.webp',
  './icons/spirit/sprout.webp',
  './icons/spirit/pencil.webp',
  './icons/spirit/face.webp',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192-v115.png?v=3.1.2',
  './icons/icon-512-v115.png',
  './icons/icon-maskable-192-v115.png',
  './icons/icon-maskable-512-v115.png',
  './icons/apple-touch-icon-v115.png?v=3.1.2',
  './favicon.png?v=3.1.2',
  './favicon.ico'
];

// 공개 앱 자산만 저장한다. API·외부 응답 및 다른 버전의 URL은 캐시하지 않는다.
const SHELL_URL = new URL('./index.html', self.registration.scope).href;
const ROOT_URL = new URL('./', self.registration.scope).href;
// 저장된 앱이 있으면 앱을 열 때 네트워크를 이만큼만 기다린다(v2.7.7). 연결은 됐는데 응답이 없는 와이파이에서 앱이 열리지 않는 것을 막는다.
const SHELL_WAIT_MS = 2000;
const NETWORK_GIVE_UP_MS = 20000;
const ASSET_URLS = new Set(PRECACHE_ASSETS.map(asset => new URL(asset, self.registration.scope).href));
const APP_ORIGIN = new URL(self.registration.scope).origin;
const APP_VERSION = V.replace('st-shell-v', '');
const CORE_ASSETS = new Set(PRECACHE_ASSETS.filter(asset => asset === './' || /\.(?:html|css|js|mjs)(?:\?|$)/.test(asset)));

function hasPrivateHeaders(request) {
  return ['authorization', 'apikey', 'x-goog-api-key'].some(name => request.headers.has(name));
}

function cacheableResponse(response) {
  return response && response.status === 200 && response.type !== 'opaque' && !response.redirected &&
    !/(?:no-store|private)/i.test(response.headers.get('Cache-Control') || '');
}

async function currentShell(response) {
  if (!response || response.status !== 200) return false;
  const html = await response.clone().text();
  return html.match(/\bconst\s+APP_VER\s*=\s*['"]([^'"]+)['"]/)?.[1] === APP_VERSION;
}

function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function cachedShell() {
  try {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(SHELL_URL) || await cache.match(ROOT_URL);
  } catch (_) { return undefined; }
}

// 저장된 셸이 없으면 네트워크를 끝까지 기다린다. 있으면 제때 온 정상 응답만 쓰고, 늦거나 실패하거나 서버 오류(4xx·5xx)면 저장된 셸로 연다.
// 저장된 셸과 자산은 같은 버전이라 섞이지 않는다. 새 버전은 앱을 연 뒤 서비스 워커 갱신이 알린다.
async function openShell(network) {
  const shell = await cachedShell();
  if (!shell) return network.catch(() => offlinePage());
  const live = network.then(response => response.status >= 400 ? shell : response, () => shell);
  return Promise.race([live, wait(SHELL_WAIT_MS).then(() => shell)]);
}

// 최초 설치 전에 오프라인이 되어도 빈 화면 대신 재시도 안내를 표시한다.
function offlinePage() {
  return new Response(
    '<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>술술트래블</title><style>body{font-family:system-ui,-apple-system,sans-serif;background:#F7F5F0;color:#1E2B24;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;padding:20px;box-sizing:border-box;text-align:center;}h1{font-size:20px;margin-bottom:8px;}p{font-size:13px;color:#6B5E51;margin-bottom:24px;}button{padding:12px 28px;border-radius:16px;background:#a2601b;color:#fff;border:none;font-weight:bold;font-size:14px;cursor:pointer;box-shadow:0 4px 12px rgba(162,96,27,0.3);}</style></head><body><h1>술술트래블 오프라인 연결</h1><p>저장된 여행 데이터를 불러오기 위해 앱을 다시 시작합니다.</p><button onclick="location.reload()">새로고침</button></body></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // 필수 셸이 완성되기 전에는 새 워커를 활성화하지 않아 이전 오프라인 앱을 보존한다.
      return Promise.all(PRECACHE_ASSETS.map(async asset => {
        try {
          await cache.add(asset);
          if ((asset === './' || asset === './index.html') && !await currentShell(await cache.match(new URL(asset, self.registration.scope).href))) {
            throw new Error('APP_SHELL_VERSION_MISMATCH');
          }
        } catch (error) {
          if (CORE_ASSETS.has(asset)) throw error;
          console.warn('[SW] Optional precache asset unavailable:', asset, error);
        }
      }));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== APP_ORIGIN || hasPrivateHeaders(req)) return;

  // 앱 진입은 네트워크를 먼저 확인하되 오래 기다리지 않는다(openShell).
  if (req.mode === 'navigate') {
    const shellPath = new URL(SHELL_URL).pathname;
    if (url.pathname !== shellPath && url.pathname !== new URL(ROOT_URL).pathname) return;
    let updatePromise;
    const network = fetch(req)
        .then(async (networkResponse) => {
          if (cacheableResponse(networkResponse) && await currentShell(networkResponse)) {
            try { await (await caches.open(CACHE_NAME)).put(SHELL_URL, networkResponse.clone()); }
            catch (_) { /* 저장 공간 부족은 온라인 화면 진입을 막지 않는다. */ }
          } else if (networkResponse.status === 200 && self.registration.update) {
            // 구 워커가 새 HTML을 받았을 때 자기 캐시를 섞지 않고 새 워커 설치를 요청한다.
            try { updatePromise = self.registration.update().catch(() => {}); } catch (_) {}
          }
          return networkResponse;
        });
    event.respondWith(openShell(network));
    // 저장본으로 연 뒤 늦게 온 응답도 마저 처리한다. 끝내 응답이 없으면 놓아준다. 붙잡고 있으면 새 워커로 바뀌지 못한다.
    event.waitUntil(Promise.race([network.then(() => updatePromise, () => {}), wait(NETWORK_GIVE_UP_MS)]));
    return;
  }

  // 설치한 버전의 자산은 고정한다. 다음 배포의 같은 경로 내용으로 이전 캐시를 덮지 않는다.
  if (!ASSET_URLS.has(url.href)) return;
  const cachePromise = caches.open(CACHE_NAME);
  event.respondWith(cachePromise.then(async cache => {
    const cached = await cache.match(req);
    if (cached) return cached;
    try {
      const networkResponse = await fetch(req);
      const shellRequest = url.href === SHELL_URL || url.href === new URL('./', self.registration.scope).href;
      if (cacheableResponse(networkResponse) && (!shellRequest || await currentShell(networkResponse))) {
        try { await cache.put(req, networkResponse.clone()); }
        catch (_) { /* 캐시 실패가 실제 응답을 가리지 않도록 한다. */ }
      }
      return networkResponse;
    } catch (_) { return new Response('', {status:408,statusText:'Offline'}); }
  }));
});
