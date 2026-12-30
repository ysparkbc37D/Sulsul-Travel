// 좌표 역매칭 · 구글 지도 링크 파싱 · 아웃바운드 URL · 단축 링크 API · 발자국 확장 필드 단위 검사 (v3.0.6)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.SulsulTravel = {};
require('../js/domain/country-catalog.js');
require('../js/domain/place-coords.js');
require('../js/domain/korea-map-data.js');
require('../js/domain/world-subregions-data.js');
require('../js/domain/trip-adapter.js');
require('../js/domain/trip-transfer.js');
const TravelPlaces = require('../js/domain/travel-places.js');
const PlaceLocator = require('../js/domain/place-locator.js');
const TravelBackup = require('../js/domain/travel-backup.js');
const KoreaMapData = globalThis.SulsulTravel.KoreaMapData;
const { POST: resolvePost, validateGoogleMapsUrl } = await import('../api/resolve-map-link.mjs');

test('대한민국 17개 시·도 및 250개 시·군·구 대표 위경도가 모두 완비되어 있다', () => {
  assert.equal(KoreaMapData.sidos.length, 17);
  assert.equal(KoreaMapData.sigungus.length, 250);
  for (const item of [...KoreaMapData.sidos, ...KoreaMapData.sigungus]) {
    assert.ok(Number.isFinite(item.lat) && item.lat >= 33.0 && item.lat <= 38.7, `위도 범위 오류: ${item.id} ${item.lat}`);
    assert.ok(Number.isFinite(item.lng) && item.lng >= 124.5 && item.lng <= 132.0, `경도 범위 오류: ${item.id} ${item.lng}`);
  }
});

test('오프라인 좌표 역매칭: 국내 8곳 + 대마도 해외 구분 + 해외 대표 도시 3곳', () => {
  const cases = [
    ['서울시청', 37.5665, 126.9780, 'KR', '중구'],
    ['코엑스(강남)', 37.5125, 127.0588, 'KR', '강남구'],
    ['경포해변', 37.8056, 128.9078, 'KR', '강릉시'],
    ['해운대', 35.1587, 129.1604, 'KR', '해운대구'],
    ['애월', 33.4628, 126.3292, 'KR', '제주시'],
    ['중문', 33.2496, 126.4126, 'KR', '서귀포시'],
    ['백령도', 37.9631, 124.6714, 'KR', '옹진군'],
    ['울릉도', 37.5060, 130.8570, 'KR', '울릉군'],
    ['대마도(일본)', 34.2028, 129.2886, 'JP', '대마도'],
    ['도쿄타워', 35.6586, 139.7454, 'JP', '도쿄'],
    ['에펠탑', 48.8584, 2.2945, 'FR', '파리'],
    ['타임스퀘어', 40.7580, -73.9855, 'US', '뉴욕']
  ];
  for (const [label, lat, lng, code, name] of cases) {
    const hit = PlaceLocator.locateRegionByCoords(lat, lng);
    assert.ok(hit?.region, `${label} 매칭 실패`);
    assert.equal(hit.region.countryCode, code, `${label} 국가 오류: ${hit.region.countryCode} (${hit.region.name})`);
    assert.equal(hit.region.name, name, `${label} 지역 오류: ${hit.region.name}`);
  }
});

test('parseGoogleMapsInput: !3d/!4d 우선, @lat,lng, ?q=, geo:, 순수 좌표, 단축 URL, 일반 텍스트', () => {
  const pinPriority = PlaceLocator.parseGoogleMapsInput(
    'https://www.google.com/maps/place/Tokyo+Tower/@35.6500,139.7400,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d35.65858!4d139.74543'
  );
  assert.equal(pinPriority.kind, 'url');
  assert.equal(pinPriority.spotName, 'Tokyo Tower');
  assert.deepEqual(pinPriority.coords, { lat: 35.65858, lng: 139.74543 });

  const atOnly = PlaceLocator.parseGoogleMapsInput('https://www.google.co.kr/maps/place/%EA%B2%BD%ED%8F%AC%ED%95%B4%EB%B3%80/@37.8056,128.9078,16z');
  assert.equal(atOnly.kind, 'url');
  assert.equal(atOnly.spotName, '경포해변');
  assert.deepEqual(atOnly.coords, { lat: 37.8056, lng: 128.9078 });

  const qParam = PlaceLocator.parseGoogleMapsInput('https://maps.google.com/?q=35.1587,129.1604');
  assert.equal(qParam.kind, 'url');
  assert.deepEqual(qParam.coords, { lat: 35.1587, lng: 129.1604 });

  const geo = PlaceLocator.parseGoogleMapsInput('geo:37.5665,126.9780?q=37.5665,126.9780(서울시청)');
  assert.equal(geo.kind, 'coords');
  assert.equal(geo.spotName, '서울시청');
  assert.deepEqual(geo.coords, { lat: 37.5665, lng: 126.978 });

  const plain = PlaceLocator.parseGoogleMapsInput('37.5665, 126.9780');
  assert.equal(plain.kind, 'coords');
  assert.deepEqual(plain.coords, { lat: 37.5665, lng: 126.978 });

  const short1 = PlaceLocator.parseGoogleMapsInput('https://maps.app.goo.gl/AbCdEf12345');
  assert.equal(short1.kind, 'short_url');
  assert.equal(short1.needsResolve, true);

  const short2 = PlaceLocator.parseGoogleMapsInput('https://goo.gl/maps/xyz987');
  assert.equal(short2.kind, 'short_url');
  assert.equal(short2.needsResolve, true);

  const normal = PlaceLocator.parseGoogleMapsInput('강릉시');
  assert.equal(normal.kind, 'none');
});

test('buildGoogleMapsUrl: 좌표 핀·지역 검색·찜 길찾기 URL 생성', () => {
  const region = TravelPlaces.getRegionById('kr-32-01');
  assert.equal(
    PlaceLocator.buildGoogleMapsUrl({ coords: { lat: 37.8056, lng: 128.9078 }, spotName: '경포해변', region }),
    'https://www.google.com/maps/search/?api=1&query=37.8056%2C128.9078'
  );
  assert.match(
    PlaceLocator.buildGoogleMapsUrl({ region }),
    /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=.*%EA%B0%95%EB%A6%89%EC%8B%9C/
  );
  assert.match(
    PlaceLocator.buildGoogleMapsUrl({ region, directions: true }),
    /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/
  );
});

test('api/resolve-map-link: 302 리다이렉트 해석 및 SSRF 화이트리스트 차단', async () => {
  assert.equal(validateGoogleMapsUrl('http://maps.app.goo.gl/abc'), null);
  assert.equal(validateGoogleMapsUrl('https://evil.example.com/maps/place/x'), null);
  assert.equal(validateGoogleMapsUrl('https://127.0.0.1/maps'), null);
  assert.equal(validateGoogleMapsUrl('https://goo.gl/search?q=1'), null);
  assert.ok(validateGoogleMapsUrl('https://maps.app.goo.gl/valid123'));

  const origFetch = globalThis.fetch;
  try {
    // 1. 정상 302 해석
    globalThis.fetch = async () => new Response('', {
      status: 302,
      headers: { location: 'https://www.google.com/maps/place/Tokyo+Tower/@35.65858,139.74543,17z/data=!3d35.65858!4d139.74543' }
    });
    const okRes = await resolvePost(new Request('https://sulsul-travel.vercel.app/api/resolve-map-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://maps.app.goo.gl/tokyo123' })
    }));
    const okBody = await okRes.json();
    assert.equal(okRes.status, 200);
    assert.equal(okBody.ok, true);
    assert.equal(okBody.spotName, 'Tokyo Tower');
    assert.deepEqual(okBody.coords, { lat: 35.65858, lng: 139.74543 });

    // 2. 오픈 리다이렉트 홉 SSRF 차단
    globalThis.fetch = async () => new Response('', {
      status: 302,
      headers: { location: 'http://169.254.169.254/latest/meta-data/' }
    });
    const ssrfRes = await resolvePost(new Request('https://sulsul-travel.vercel.app/api/resolve-map-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://maps.app.goo.gl/evil' })
    }));
    assert.equal(ssrfRes.status, 400);

    // 3. 잘못된 JSON 거부
    const badRes = await resolvePost(new Request('https://sulsul-travel.vercel.app/api/resolve-map-link', {
      method: 'POST',
      body: '{invalid'
    }));
    assert.equal(badRes.status, 400);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('TravelPlaces 신규 필드(coords·spotName·datePrecision·locationSource) 및 백업 왕복', () => {
  const { state, visit } = TravelPlaces.createVisit(TravelPlaces.emptyState(), {
    regionId: 'kr-32-01',
    date: '2023-10-01',
    datePrecision: 'month',
    spotName: '경포 해변',
    coords: { lat: 37.805612, lng: 128.907845 },
    locationSource: 'gps',
    oneLine: '가을 바다'
  });
  assert.equal(visit.datePrecision, 'month');
  assert.equal(visit.spotName, '경포 해변');
  assert.deepEqual(visit.coords, { lat: 37.80561, lng: 128.90785 });
  assert.equal(visit.locationSource, 'gps');
  assert.equal(TravelPlaces.formatVisitDate(visit), '2023년 10월');
  assert.equal(TravelPlaces.formatVisitDate({ date: '2024-05-03', datePrecision: 'day' }), '2024-05-03');

  const backup = TravelBackup.create([], [], '3.0.6', state, null);
  const parsed = TravelBackup.parse(backup.json);
  const restored = parsed.places.visits[0];
  assert.equal(restored.datePrecision, 'month');
  assert.equal(restored.spotName, '경포 해변');
  assert.deepEqual(restored.coords, { lat: 37.80561, lng: 128.90785 });
  assert.equal(restored.locationSource, 'gps');
});

test('worldMap 주입 시 추가 58개국(리비아·러시아 등) 폴리곤 역매칭 및 인접국 Admin-1 오매칭 방지 (v3.0.7)', () => {
  const worldMap = require('../js/domain/world-map.js');
  const tripoli = PlaceLocator.locateRegionByCoords(32.89, 13.19, { worldMap });
  assert.equal(tripoli?.region?.id, 'country:LY');
  assert.equal(tripoli?.region?.name, '리비아');

  const vladivostok = PlaceLocator.locateRegionByCoords(43.12, 131.89, { worldMap });
  assert.equal(vladivostok?.region?.id, 'country:RU');
  assert.equal(vladivostok?.region?.name, '러시아');
});
