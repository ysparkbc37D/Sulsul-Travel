// 확장 4단계 순수 도메인 · REST 어댑터 · SQL 정적 보안 계약 단위 테스트 (v3.1.1)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
globalThis.SulsulTravel = {};
require('../js/domain/country-catalog.js');
require('../js/domain/korea-map-data.js');
require('../js/domain/trip-adapter.js');
const TravelPlaces = require('../js/domain/travel-places.js');
const TravelEntitlements = require('../js/domain/travel-entitlements.js');
const TravelLounge = require('../js/domain/travel-lounge.js');
require('../js/infrastructure/collaboration/supabase-travel-service.js');
const { SupabaseLoungeService, LOUNGE_PREFS_KEY } = require('../js/infrastructure/collaboration/supabase-lounge-service.js');

const config = { url: 'https://example.supabase.co', publicKey: 'sb_publishable_mockpublic123456' };
const NOW = Date.parse('2027-01-02T00:00:00Z');
const userId = 'u-lounge-1';
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function storage() {
  const map = new Map();
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, val) => map.set(key, String(val)),
    removeItem: key => map.delete(key)
  };
}

function fixture(handler = () => response({})) {
  const local = storage();
  const calls = [];
  let isOnline = true;
  const service = new SupabaseLoungeService({
    storage: local,
    now: () => NOW,
    online: () => isOnline,
    fetchImpl: async (url, options) => {
      const call = { url, options, body: options.body ? JSON.parse(options.body) : null };
      calls.push(call);
      return handler(call);
    }
  });
  return { service, local, calls, setOnline: v => { isOnline = v; } };
}

function login(f, uid = userId) {
  f.local.setItem('st_collaboration_config_v1', JSON.stringify(config));
  f.local.setItem('st_collaboration_session_v1', JSON.stringify({
    projectUrl: config.url,
    userId: uid,
    access_token: 'mock-lounge-jwt',
    expires_at: NOW / 1000 + 3600
  }));
}

test('TravelEntitlements: 무료 기본, 만료, 서버 검증 travel_plus(standalone/family_bundle)', () => {
  const unverified = TravelEntitlements.resolveEntitlement({ tier: 'travel_plus', source: 'standalone' }, { now: NOW });
  assert.equal(unverified.tier, 'free', 'verified !== true는 항상 무료');
  assert.equal(TravelEntitlements.canUse(unverified, 'local_gravity_map'), true);
  assert.equal(TravelEntitlements.canUse(unverified, 'cloud_photo_vault'), false);

  const expired = TravelEntitlements.resolveEntitlement({ tier: 'travel_plus', verified: true, expires_at: '2026-12-31T00:00:00Z' }, { now: NOW });
  assert.equal(expired.tier, 'free', '만료된 구독은 무료로 강등');

  const activeStandalone = TravelEntitlements.resolveEntitlement({ tier: 'travel_plus', source: 'standalone', verified: true, expires_at: '2027-12-31T00:00:00Z' }, { now: NOW });
  assert.equal(activeStandalone.tier, 'travel_plus');
  assert.equal(activeStandalone.sourceLabel, '트래블 단독');
  assert.equal(TravelEntitlements.canUse(activeStandalone, 'cloud_photo_vault'), true);

  const family = TravelEntitlements.resolveEntitlement({ tier: 'travel_plus', source: 'family_bundle', verified: true }, { now: NOW });
  assert.equal(family.tier, 'travel_plus');
  assert.equal(family.sourceLabel, '술술 패밀리 통합');
  assert.equal(TravelEntitlements.canUse(family, 'lounge_overlap_deep'), true);
});

test('TravelLounge: 공개 페이로드가 비공개·지인용·예시·커스텀 장소·좌표·HTML을 엄격히 차단한다', () => {
  assert.throws(() => TravelLounge.buildPublicProfilePayload({ displayName: '<script>x</script>', isPublic: true }), /HTML/);
  assert.throws(() => TravelLounge.buildPublicProfilePayload({ displayName: '   ', isPublic: true }), /닉네임/);
  assert.deepEqual(TravelLounge.buildPublicProfilePayload({ displayName: '새벽산책자', tasteLine: '바다를 좋아함', isPublic: true }), {
    displayName: '새벽산책자',
    tasteLine: '바다를 좋아함',
    isPublic: true
  });

  // 커스텀 장소(집 근처 보호) 및 좌표·한 줄·사진 제외 검증
  let ps = TravelPlaces.emptyState();
  ps = TravelPlaces.createVisit(ps, { regionId: 'kr-32-01', date: '2026-10-01', oneLine: '비공개 한 줄 메모', spotName: '정확한 주소', coords: { lat: 37.75, lng: 128.87 }, revisit: true, tags: ['바다'] }).state;
  const customRes = TravelPlaces.createCustomRegion(ps, { name: '우리 집 앞 공원', parentId: 'kr-11-01' });
  ps = TravelPlaces.createVisit(customRes.state, { regionId: customRes.region.id, date: '2026-10-02', oneLine: '집 근처' }).state;
  ps = TravelPlaces.toggleWishlist(ps, 'kr-37-17', { reason: '가을 섬 여행' }).state;
  const snap = TravelPlaces.resolveTimelineAndStats(ps, []);
  const signals = TravelLounge.buildPublicSignalsPayload(snap);

  assert.equal(signals.length, 2, '커스텀 장소는 제외되어야 함');
  const encoded = JSON.stringify(signals);
  for (const forbidden of ['비공개 한 줄', '정확한 주소', '37.75', '128.87', 'coords', 'spotName', 'oneLine', '우리 집 앞']) {
    assert.equal(encoded.includes(forbidden), false, `공개 신호에 ${forbidden}가 포함되면 안 됨`);
  }

  // 비공개·지인용·예시 에세이 차단
  assert.throws(() => TravelLounge.buildPublicEssayPayload({ id: 'e1', regionId: 'kr-32-01', title: '비밀', body: '본문', visibility: 'private' }), /공개용/);
  assert.throws(() => TravelLounge.buildPublicEssayPayload({ id: 'e2', regionId: 'kr-32-01', title: '지인용', body: '본문', visibility: 'link' }), /공개용/);
  assert.throws(() => TravelLounge.buildPublicEssayPayload({ id: 'e3', regionId: 'kr-32-01', title: '예시', body: '본문', visibility: 'public', isSample: true }), /예시/);
  assert.throws(() => TravelLounge.buildPublicEssayPayload({ id: 'e4', regionId: 'kr-32-01', title: '<img src=x onerror=alert(1)>', body: '본문', visibility: 'public' }), /HTML/);

  const okEssay = TravelLounge.buildPublicEssayPayload({
    id: 'essay-abc',
    regionId: 'kr-32-01',
    title: '강릉 새벽 바다',
    oneLine: '바람이 좋았다',
    body: '고요한 해변을 걸었다.',
    originalBody: '비공개 원문',
    photos: ['data:image/png;base64,AAAA'],
    visibility: 'public',
    date: '2026-10-01',
    tags: ['바다']
  }, { name: '강릉시', flag: '🇰🇷' });
  assert.equal('originalBody' in okEssay, false);
  assert.equal('photos' in okEssay, false);
  assert.equal(okEssay.regionName, '강릉시');

  assert.equal(TravelLounge.formatOverlapLine(7), '끌리는 곳 7곳 겹쳐요');
  assert.equal(TravelLounge.formatOverlapLine(0), '아직 겹치는 곳이 없어요');
});

test('TravelLounge: 서버 집계 행성 모델 변환 및 예시 라운지 미리보기 집계 분리', () => {
  const sample = TravelLounge.buildLoungeGravityModel(TravelLounge.SAMPLE_LOUNGE_DATA.planets, { isSamplePreview: true });
  assert.equal(sample.mode, 'lounge');
  assert.equal(sample.isSamplePreview, true);
  assert.equal(sample.counts.all, 0, '예시 미리보기 실제 집계는 0건');
  assert.equal(sample.planets.length, 5);
  assert.ok(sample.planets.every(p => p.isSample === true && p.reasonLine.startsWith('[예시]')));

  const live = TravelLounge.buildLoungeGravityModel(TravelLounge.SAMPLE_LOUNGE_DATA.planets.map(p => ({ ...p, isSample: false })), { totalPublicProfiles: 18 });
  assert.equal(live.counts.all, 5);
  assert.equal(live.center.sub, '여행자 18명');
  assert.equal(live.planets[0].regionId, 'kr-32-01');
  assert.doesNotMatch(live.planets[0].reasonLine, /점수|mass/);
});

test('SupabaseLoungeService: 미연결 네트워크 0 · 읽기/동기화/게시/반응/권한/오류 처리', async () => {
  const empty = fixture();
  assert.equal(empty.service.configured(), false);
  assert.equal(empty.calls.length, 0);
  await assert.rejects(() => empty.service.fetchGravityMap(), err => err.code === 'NOT_CONFIGURED');
  const freeEnt = await empty.service.fetchMyEntitlement();
  assert.equal(freeEnt.tier, 'free');
  assert.equal(empty.calls.length, 0);

  // 미로그인 읽기 전용 조회는 apikey만 보냄
  const anon = fixture(call => call.url.endsWith('/lounge_get_gravity_map') ? response({ planets: [], total_public_profiles: 3 }) : response({}));
  anon.local.setItem('st_collaboration_config_v1', JSON.stringify(config));
  const mapRes = await anon.service.fetchGravityMap({ scope: 'domestic', limit: 12 });
  assert.equal(mapRes.total_public_profiles, 3);
  assert.equal(anon.calls[0].options.headers.apikey, config.publicKey);
  assert.equal(anon.calls[0].options.headers.Authorization, undefined);

  // 로그인 상태: 프로필·신호 동기화·공개 에세이 게시·내리기·반응 토글·겹침·유료 권한 조회
  const f = fixture(call => {
    if (call.url.endsWith('/lounge_upsert_profile')) return response({ is_public: true });
    if (call.url.endsWith('/lounge_sync_public_signals')) return response({ synced: call.body.p_signals.length });
    if (call.url.endsWith('/lounge_publish_essay')) return response({ id: 'pub-1', status: 'published' });
    if (call.url.endsWith('/lounge_unpublish_essay')) return response({ status: 'unpublished' });
    if (call.url.endsWith('/lounge_toggle_reaction')) return response({ active: true, reaction_count: 3 });
    if (call.url.endsWith('/lounge_get_gravity_overlap')) return response({ overlap_count: 4 });
    if (call.url.endsWith('/lounge_get_my_entitlement')) return response({ tier: 'travel_plus', source: 'standalone', expires_at: '2027-12-31T00:00:00Z' });
    return response({});
  });
  login(f);
  await f.service.saveProfile({ displayName: '여행자', tasteLine: '바다 좋아함', isPublic: true });
  assert.equal(JSON.parse(f.local.getItem(LOUNGE_PREFS_KEY)).isPublic, true);

  let ps = TravelPlaces.emptyState();
  ps = TravelPlaces.createVisit(ps, { regionId: 'kr-32-01', date: '2026-10-01', oneLine: '숨길 한 줄' }).state;
  const syncRes = await f.service.syncPublicSignals(TravelPlaces.resolveTimelineAndStats(ps, []));
  assert.equal(syncRes.synced, 1);

  await f.service.publishPublicEssay({ id: 'essay-1', regionId: 'kr-32-01', title: '바다', body: '본문', visibility: 'public' }, { name: '강릉시', flag: '🇰🇷' });
  await f.service.unpublishEssay('essay-1');
  const reactRes = await f.service.toggleReaction('pub-1', 'heart');
  assert.equal(reactRes.active, true);
  const overlapRes = await f.service.fetchGravityOverlap('u-other');
  assert.equal(overlapRes.overlap_count, 4);
  const entRes = await f.service.fetchMyEntitlement();
  assert.equal(entRes.tier, 'travel_plus');
  assert.equal(entRes.verified, true);

  // 403 / 429 / 오프라인
  const denied = fixture(() => response({ message: 'forbidden' }, 403));
  login(denied);
  await assert.rejects(() => denied.service.toggleReaction('pub-1', 'heart'), err => err.code === 'FORBIDDEN');
  denied.setOnline(false);
  await assert.rejects(() => denied.service.fetchGravityMap(), err => err.code === 'OFFLINE');
});

test('backend/supabase-lounge.sql: RLS·직접 쓰기 금지·(select auth.uid())·좌표 미보관 계약 검증', () => {
  const sql = readFileSync(new URL('../backend/supabase-lounge.sql', import.meta.url), 'utf8');
  for (const tbl of ['public.travel_profiles', 'public.public_region_signals', 'public.public_essays', 'public.public_essay_reactions', 'private.travel_entitlements']) {
    assert.ok(sql.includes(`alter table ${tbl} enable row level security`), `RLS 누락: ${tbl}`);
  }
  assert.equal(/grant\s+(?:all|insert|update|delete)\s+on\s+public\./i.test(sql), false, 'public 직접 쓰기 권한 금지');
  assert.equal(/auth\.role\s*\(/i.test(sql), false, 'deprecated auth.role() 금지');
  assert.equal(/user_metadata/i.test(sql), false, 'user_metadata 권한 판정 금지');
  assert.ok(sql.includes('(select auth.uid())'), '(select auth.uid()) 최적화 적용');
  assert.ok(sql.includes("security invoker set search_path = ''"), 'public 래퍼 security invoker 검증');
  assert.ok(sql.includes("notify pgrst, 'reload schema'"));
  // public_region_signals 테이블 정의에 좌표·사진 컬럼이 없음
  const signalsTable = sql.match(/create table if not exists public\.public_region_signals\s*\(([\s\S]*?)\);/)?.[1] || '';
  for (const badCol of ['lat', 'lng', 'coords', 'spot_name', 'one_line', 'photo', 'trip_id']) {
    assert.equal(new RegExp(`\\b${badCol}\\b`).test(signalsTable), false, `신호 테이블 금지 컬럼: ${badCol}`);
  }
});
