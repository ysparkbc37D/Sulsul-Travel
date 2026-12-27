import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadDomains() {
  const storage = new Map();
  const context = {
    TextEncoder,
    URL,
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)); },
      removeItem: k => { storage.delete(k); }
    }
  };
  const files = [
    '../js/domain/trip-adapter.js',
    '../js/domain/country-catalog.js',
    '../js/domain/place-coords.js',
    '../js/domain/korea-map-data.js',
    '../js/domain/korea-map-paths.js',
    '../js/domain/travel-places.js',
    '../js/domain/travel-records.js',
    '../js/domain/live-itinerary.js',
    '../js/domain/trip-transfer.js',
    '../js/domain/travel-backup.js',
    '../js/infrastructure/storage/document-store.js',
    '../js/infrastructure/storage/place-store.js'
  ];
  for (const rel of files) {
    vm.runInNewContext(readFileSync(new URL(rel, import.meta.url), 'utf8'), context, { filename: rel });
  }
  return { ...context.SulsulTravel, storage };
}

const d = loadDomains();
const { KoreaMapData, KoreaMapPaths, TravelPlaces, TravelBackup, PlaceStore } = d;

test('KoreaMapData: 17개 시·도 및 250개 시·군·구 경계·식별자·개칭 별칭 완비', () => {
  assert.equal(KoreaMapData.sidos.length, 17);
  assert.equal(KoreaMapData.sigungus.length, 250);
  assert.equal(KoreaMapData.meta.sidoCount, 17);
  assert.equal(KoreaMapData.meta.sigunguCount, 250);

  const sidoIds = new Set(KoreaMapData.sidos.map(s => s.id));
  const sigunguIds = new Set(KoreaMapData.sigungus.map(g => g.id));
  assert.equal(sidoIds.size, 17);
  assert.equal(sigunguIds.size, 250);

  for (const s of KoreaMapData.sidos) {
    assert.match(s.id, /^kr-\d{2}$/);
    assert.ok(KoreaMapPaths[s.id].startsWith('M') && KoreaMapPaths[s.id].length > 20);
    assert.ok(Number.isFinite(s.nationalCx) && Number.isFinite(s.nationalCy) && s.viewBox);
    assert.equal(s.nationalPath, undefined, '시작할 때 받는 자료에는 경계선을 두지 않는다');
  }
  for (const g of KoreaMapData.sigungus) {
    assert.match(g.id, /^kr-\d{2}-\d{2}$/);
    assert.ok(sidoIds.has(g.sidoId));
    assert.ok(KoreaMapPaths[g.id].startsWith('M') && KoreaMapPaths[g.id].length > 10);
    assert.equal(g.path, undefined);
  }

  assert.equal(Object.keys(KoreaMapPaths).length, 267);
  assert.ok(Object.isFrozen(KoreaMapPaths));

  const gangwon = KoreaMapData.sidos.find(s => s.id === 'kr-32');
  const jeonbuk = KoreaMapData.sidos.find(s => s.id === 'kr-35');
  assert.equal(gangwon.name, '강원특별자치도');
  assert.ok(gangwon.aliases.includes('강원도'));
  assert.equal(jeonbuk.name, '전북특별자치도');
  assert.ok(jeonbuk.aliases.includes('전라북도'));
});

test('지역 객체 계층·커스텀 지역·방문 기록(끌림 신호)·찜 상태 전이', () => {
  let state = TravelPlaces.emptyState();
  const resCustom = TravelPlaces.createCustomRegion(state, { name: '안목해변 커피거리', parentId: 'kr-32-01', tags: ['바다', '카페'] });
  state = resCustom.state;
  assert.equal(resCustom.region.level, 'district');
  assert.equal(resCustom.region.parentId, 'kr-32-01');
  assert.equal(resCustom.region.sidoId, 'kr-32');
  assert.match(resCustom.region.pathLabel, /강원특별자치도 > 강릉시 > 안목해변 커피거리/);

  const v1 = TravelPlaces.createVisit(state, {
    regionId: 'kr-32-01',
    date: '2026-08-10',
    oneLine: '아침 바다 산책이 좋았다',
    revisit: true,
    recommend: true,
    wishlist: true,
    tags: ['바다', '음식'],
    companion: '혼자',
    mood: '평온'
  });
  state = v1.state;
  assert.equal(v1.visit.source, 'manual');
  assert.equal(v1.visit.signals.revisit, true);
  assert.equal(v1.visit.signals.recommend, true);

  state = TravelPlaces.updateVisit(state, v1.visit.id, { oneLine: '수정된 한 줄', recommend: false });
  assert.equal(state.visits[0].oneLine, '수정된 한 줄');
  assert.equal(state.visits[0].signals.recommend, false);

  state = TravelPlaces.setWishlistReason(state, 'kr-39-02', '봄 오름 트레킹');
  assert.ok(state.wishlist.some(w => w.regionId === 'kr-39-02' && w.reason === '봄 오름 트레킹'));

  state = TravelPlaces.toggleRegionTag(state, 'kr-32-01', '힐링');
  const reg = TravelPlaces.getRegionById('kr-32-01', state);
  assert.ok(reg.tags.includes('힐링'));

  const deleted = TravelPlaces.deleteVisit(state, v1.visit.id);
  assert.equal(deleted.visits.length, 0);
});

test('기존 완료 여행 읽기 전용 도출: 원본 무수정, 국내 시군구/시도/해외 매칭, 비완료·예시 미도출', () => {
  const trips = [
    {
      id: 'done-kr',
      title: '강릉 경주 가을 여행',
      status: 'completed',
      startDate: '2023-10-01',
      endDate: '2023-10-03',
      countries: ['대한민국'],
      cities: ['강릉', '경주', '전주'],
      days: [{ id: 'd1', date: '2023-10-01', city: '강릉', spots: [] }]
    },
    {
      id: 'done-jp',
      title: '도쿄 봄 산책',
      status: 'completed',
      startDate: '2024-04-01',
      endDate: '2024-04-04',
      countries: ['일본'],
      cities: ['도쿄'],
      days: [{ id: 'd2', date: '2024-04-01', city: '도쿄', spots: [] }]
    },
    {
      id: 'planned-future',
      title: '파리 예정 여행',
      status: 'planned',
      startDate: '2035-06-01',
      endDate: '2035-06-03',
      countries: ['프랑스'],
      cities: ['파리']
    },
    {
      id: 'sample-demo',
      title: '[가상 예제] 타이베이',
      status: 'completed',
      isSample: true,
      startDate: '2020-01-01',
      endDate: '2020-01-02',
      countries: ['대만'],
      cities: ['타이베이']
    }
  ];
  const before = JSON.stringify(trips);
  const derived = TravelPlaces.deriveVisitsFromTrips(trips);
  assert.equal(JSON.stringify(trips), before, '원본 여행 객체는 절대 수정되지 않는다');

  const ids = new Set(derived.map(x => x.regionId));
  assert.ok(ids.has('kr-32-01'), '강릉 -> 강릉시 도출');
  assert.ok(ids.has('kr-37-02'), '경주 -> 경주시 도출');
  assert.ok(ids.has('kr-35'), '일반구 분할 도시 전주 -> 전북특별자치도 안전 매칭');
  assert.ok([...ids].some(id => id.startsWith('intl:JP:')), '해외 일본 도쿄 도출');
  assert.ok(!derived.some(x => x.tripId === 'planned-future'), '예정 여행은 도출 제외');
  assert.ok(!derived.some(x => x.tripId === 'sample-demo'), '예시 여행은 도출 제외');
});

test('가지 않은 나라를 다녀온 곳으로 찍지 않는다 (v3.0.2)', () => {
  const { TravelPlaces } = loadDomains();
  const visits = (country, city) => TravelPlaces.deriveVisitsFromTrips([{ id: 'done', title: '가상 여행', status: 'completed', startDate: '2024-05-01', endDate: '2024-05-02', countries: [country], cities: [city], days: [{ id: 'd1', date: '2024-05-01', city, spots: [] }] }])
    .map(visit => `${visit.regionId.split(':').slice(0, 2).join(':')} ${visit.regionName}`).join();
  // v3.0.1까지는 모로코 사하라가 튀니지, 스페인 산티아고가 칠레, 다카마츠가 방글라데시에 다녀온 것으로 남았다.
  assert.equal(visits('모로코', '사하라'), 'intl:MA 사하라');
  assert.equal(visits('일본', '디즈니랜드'), 'intl:JP 디즈니랜드');
  assert.equal(visits('일본', '다카마츠'), 'intl:JP 다카마쓰');
  assert.equal(visits('스페인', '산티아고'), 'intl:ES 산티아고데콤포스텔라');
  assert.equal(visits('브라질', '이과수'), 'intl:BR 이과수');
  assert.equal(visits('뉴질랜드', '마운트쿡'), 'intl:NZ 마운트쿡');
  assert.equal(visits('대한민국', '천진해변'), 'country:KR 대한민국');
});

test('중복 집계 방지 및 예시 데이터 100% 제외와 기준 표기', () => {
  const trips = [
    {
      id: 'done-gn',
      title: '강릉 완료 여행',
      status: 'completed',
      startDate: '2024-07-10',
      endDate: '2024-07-12',
      countries: ['대한민국'],
      cities: ['강릉']
    }
  ];

  let state = TravelPlaces.emptyState();
  // 동일 기간·동일 지역에 수동 방문 추가
  state = TravelPlaces.createVisit(state, {
    regionId: 'kr-32-01',
    date: '2024-07-11',
    oneLine: '강릉 커피',
    revisit: true,
    tags: ['바다', '카페']
  }).state;
  // 예시 방문과 예시 찜 강제 투입
  state.visits.push({
    id: 'sample-v',
    regionId: 'kr-11-01',
    date: '2026-01-01',
    oneLine: '예시 기록',
    signals: { revisit: true, recommend: true },
    source: 'manual',
    isSample: true
  });
  state.wishlist.push({ regionId: 'kr-21-16', reason: '예시 찜', isSample: true });

  const stats = TravelPlaces.resolveTimelineAndStats(state, trips, { includeDerived: true });
  assert.equal(stats.counts.totalRegions, 1, '수동과 도출이 겹쳐도 방문 지역 1곳으로만 집계');
  assert.equal(stats.counts.manualVisits, 1);
  assert.equal(stats.counts.derivedVisits, 0);
  assert.equal(stats.counts.dedupedDerivedCount, 1);
  assert.equal(stats.counts.sampleExcludedCount, 2);
  assert.equal(stats.regionStates.has('kr-11-01'), false, '예시 방문 지역은 지도 상태에서 제외');
  assert.equal(stats.regionStates.has('kr-21-16'), false, '예시 찜 지역은 지도 상태에서 제외');
  assert.equal(stats.counts.wishlistCount, 0);
  assert.ok(stats.basis.label.includes('예시 제외'));
  assert.ok(stats.tagDistribution.some(t => t.id === '바다' && t.count === 1));
  assert.equal(stats.topAttractionRegions[0].regionId, 'kr-32-01');
});

test('TravelBackup places 하위 호환 왕복 및 실행 HTML/오염 필드 차단', () => {
  const trip = {
    id: 't1',
    title: '호환 여행',
    currency: 'KRW',
    countries: ['대한민국'],
    cities: ['강릉'],
    days: []
  };
  let places = TravelPlaces.createVisit(TravelPlaces.emptyState(), {
    regionId: 'kr-32-01',
    date: '2026-06-01',
    oneLine: '경포 산책',
    revisit: true,
    wishlist: true
  }).state;

  const created = TravelBackup.create([trip], [], '2.6.4', places);
  const parsed = TravelBackup.parse(created.json);
  assert.equal(parsed.places.visits.length, 1);
  assert.equal(parsed.places.visits[0].regionId, 'kr-32-01');
  assert.equal(parsed.places.wishlist.length, 1);

  // 구버전(places 없음) 백업도 무손실 통과
  const legacyOnly = TravelBackup.create([trip], [], '2.6.3');
  assert.equal('places' in legacyOnly.payload, false);
  assert.equal(TravelBackup.parse(legacyOnly.json).places, undefined);

  // places 내 XSS / prototype 오염 차단
  const malicious = JSON.parse(created.json);
  malicious.places.visits[0].oneLine = '<script>alert(1)</script>';
  assert.throws(() => TravelBackup.parse(JSON.stringify(malicious)), /HTML/);

  const protoAttack = '{"format":"sulsul-backup","schemaVersion":1,"trips":[],"places":{"schemaVersion":1,"__proto__":{"x":1},"visits":[]}}';
  assert.throws(() => TravelBackup.parse(protoAttack), /필드/);
});

test('PlaceStore localStorage 폴백: 사전 백업 생성 및 읽기/수정/교체 왕복', async () => {
  let state = TravelPlaces.createVisit(TravelPlaces.emptyState(), {
    regionId: 'kr-39-02',
    date: '2026-08-01',
    oneLine: '제주시 바람',
    recommend: true
  }).state;
  await PlaceStore.save(state);
  await PlaceStore.mutate(draft => TravelPlaces.toggleWishlist(draft, 'kr-32-01', { reason: '겨울 바다' }).state);
  const loaded = await PlaceStore.load();
  assert.equal(loaded.visits.length, 1);
  assert.equal(loaded.wishlist.length, 1);
  assert.ok(d.storage.get('st_places_v1_backup'), '수정 전 백업 스냅샷 유지');
});

test('2글자 영문 약어 검색(LA)과 국내 커스텀 지역 시도 자동 추론 (v3.0.4)', () => {
  const laHits = TravelPlaces.searchRegions('LA', { placeState: TravelPlaces.emptyState(), limit: 10 });
  assert.ok(laHits.length >= 1);
  assert.equal(laHits[0].name, '로스앤젤레스', 'LA 검색 1순위는 로스앤젤레스');
  assert.equal(laHits.some(r => r.name === '과테말라' || r.name === '네덜란드'), false, 'LA 부분문자열 오매칭(과테말라/네덜란드) 제외');

  const overseas = TravelPlaces.getFeaturedOverseasRegions(TravelPlaces.emptyState());
  assert.ok(overseas.some(r => r.name === '뉴욕') && overseas.some(r => r.name === '로스앤젤레스') && overseas.some(r => r.name === '도쿄'));

  const created = TravelPlaces.createCustomRegion(TravelPlaces.emptyState(), { name: '강원 주문진', parentId: 'country:KR' });
  assert.equal(created.region.sidoId, 'kr-32', '강원 주문진은 강원(kr-32)으로 자동 추론');
});
