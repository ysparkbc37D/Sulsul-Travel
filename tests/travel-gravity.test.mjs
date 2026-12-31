// 확장 3단계 순수 도메인 단위 테스트 (v3.0.8): 끌림 가중합 · 이유 한 줄 · 취향 프로필 한 줄 · 오늘의 끌림 날짜 고정 · 예시 제외
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.SulsulTravel = {};
require('../js/domain/country-catalog.js');
require('../js/domain/korea-map-data.js');
require('../js/domain/trip-adapter.js');
const TravelPlaces = require('../js/domain/travel-places.js');
const TravelEssays = require('../js/domain/travel-essays.js');
const TravelGravity = require('../js/domain/travel-gravity.js');

test('TravelGravity: 빈 상태에서는 안내 문구와 날짜 고정 기본 추천을 돌려준다', () => {
  const snap = TravelPlaces.resolveTimelineAndStats(TravelPlaces.emptyState(), []);
  const summary = TravelGravity.summarizeGravity(snap, TravelEssays.emptyState(), { dateKey: '2027-01-01' });
  assert.equal(summary.topRegions.length, 0);
  assert.equal(summary.tasteProfile.hasData, false);
  assert.match(summary.tasteProfile.line, /나만의 여행 취향 한 줄/);
  assert.ok(summary.todayAttraction?.regionId);
  assert.equal(summary.todayAttraction.tier, 'starter');
  assert.equal(summary.todayAttraction.dateKey, '2027-01-01');

  // 같은 날 다시 호출하면 완전히 같은 추천
  const again = TravelGravity.recommendTodayAttraction(snap, TravelEssays.emptyState(), { dateKey: '2027-01-01' });
  assert.equal(again.regionId, summary.todayAttraction.regionId);
});

test('TravelGravity: 가중합 순위 · 숫자 대신 이유 한 줄 · 취향 프로필 한 줄(섬과 온천, 가을, 혼자)', () => {
  let ps = TravelPlaces.emptyState();
  ps = TravelPlaces.createVisit(ps, {
    regionId: 'kr-39-02', // 제주시
    date: '2026-10-03',
    companion: '혼자',
    revisit: true,
    recommend: true,
    oneLine: '조용한 가을 바다',
    tags: ['섬', '온천']
  }).state;
  ps = TravelPlaces.createVisit(ps, {
    regionId: 'kr-39-02',
    date: '2026-10-20',
    companion: '혼자',
    revisit: true,
    oneLine: '다시 찾은 제주',
    tags: ['섬', '온천']
  }).state;
  ps = TravelPlaces.createVisit(ps, {
    regionId: 'kr-32-01', // 강릉시
    date: '2026-07-12',
    companion: '친구',
    oneLine: '여름 바다',
    tags: ['바다']
  }).state;
  ps = TravelPlaces.toggleWishlist(ps, 'kr-37-17', { reason: '겨울 섬 여행' }).state; // 울릉군

  let es = TravelEssays.emptyState();
  es = TravelEssays.createEssay(es, {
    regionId: 'kr-39-02',
    title: '제주의 가을 기록',
    body: '온천과 섬 사이에서 천천히 쉬었던 기록.',
    date: '2026-10-21',
    tags: ['섬', '온천']
  }).state;
  // 예시 데이터 주입 -> 모든 집계·추천·취향에서 제외되어야 함
  ps.visits.push({ ...TravelPlaces.SAMPLE_PREVIEW_VISITS[0], companion: '동료', date: '2026-01-10', isSample: true });
  es.essays.push({ ...TravelEssays.SAMPLE_PREVIEW_ESSAYS[0], tags: ['카페', '음식'], isSample: true });

  const snap = TravelPlaces.resolveTimelineAndStats(ps, []);
  const ranked = TravelGravity.rankRegions(snap, es);
  assert.equal(ranked[0].regionId, 'kr-39-02', '방문 2회 + 재방문 + 추천 + 에세이 1편인 제주시가 최상위');
  assert.ok(ranked[0].score > ranked[1].score);
  assert.equal(ranked[0].reasonLine, '2번 다녀오고 에세이 1편을 남긴, 또 가고 싶은 곳');

  const profile = TravelGravity.buildTasteProfile(snap, es);
  assert.equal(profile.hasData, true);
  assert.deepEqual(profile.topTags, ['섬', '온천']);
  assert.equal(profile.topSeason, '가을');
  assert.equal(profile.topCompanion, '혼자');
  assert.equal(profile.line, '섬과 온천에 끌리고, 가을에 혼자 떠나는 사람');

  // 오늘의 끌림 1순위는 미방문 찜 지역(울릉군)
  const today = TravelGravity.recommendTodayAttraction(snap, es, { dateKey: '2027-01-01' });
  assert.equal(today.regionId, 'kr-37-17');
  assert.equal(today.tier, 'wishlist');
  assert.match(today.reasonLine, /겨울 섬 여행/);
  // 예시 지역 ID/문구가 결과에 섞이지 않음
  assert.doesNotMatch(profile.line, /동료|카페|음식/);
});

test('TravelGravity: 찜이 없을 때 취향 태그 일치 미방문 지역과 재방문 지역으로 자연스럽게 내려간다', () => {
  let ps = TravelPlaces.emptyState();
  ps = TravelPlaces.createVisit(ps, {
    regionId: 'kr-32-01',
    date: '2026-09-10',
    companion: '혼자',
    revisit: true,
    tags: ['바다']
  }).state;
  const snap = TravelPlaces.resolveTimelineAndStats(ps, []);
  const rec1 = TravelGravity.recommendTodayAttraction(snap, TravelEssays.emptyState(), { dateKey: '2027-01-01' });
  const rec2 = TravelGravity.recommendTodayAttraction(snap, TravelEssays.emptyState(), { dateKey: '2027-01-01' });
  assert.equal(rec1.regionId, rec2.regionId);
  assert.equal(rec1.tier, 'taste');
  assert.notEqual(rec1.regionId, 'kr-32-01', '이미 방문한 곳은 미방문 취향 추천에서 제외');
  assert.match(rec1.reasonLine, /바다/);

  // 2027년 1월 동안 날짜가 바뀌면 같은 후보군 안에서도 결정적으로 다른 추천이 선택될 수 있음
  const picks = new Set();
  for (let d = 1; d <= 15; d++) {
    const key = `2027-01-${String(d).padStart(2, '0')}`;
    picks.add(TravelGravity.recommendTodayAttraction(snap, TravelEssays.emptyState(), { dateKey: key }).regionId);
  }
  assert.ok(picks.size >= 2, '날짜가 바뀌면 추천이 다양하게 바뀌어야 함');
});
