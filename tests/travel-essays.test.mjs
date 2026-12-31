import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadModules() {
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
    '../js/domain/korea-map-data.js',
    '../js/domain/korea-map-paths.js',
    '../js/domain/travel-places.js',
    '../js/domain/travel-essays.js',
    '../js/domain/ai-draft-validation.js',
    '../js/domain/travel-records.js',
    '../js/domain/live-itinerary.js',
    '../js/domain/trip-transfer.js',
    '../js/domain/travel-backup.js',
    '../js/infrastructure/storage/document-store.js',
    '../js/infrastructure/storage/essay-store.js'
  ];
  for (const rel of files) {
    vm.runInNewContext(readFileSync(new URL(rel, import.meta.url), 'utf8'), context, { filename: rel });
  }
  return { ...context.SulsulTravel, storage };
}

const d = loadModules();
const { TravelEssays, TravelPlaces, AiDraftValidation, TravelBackup, EssayStore } = d;

test('TravelEssays: 기본 공개 범위는 비공개(private)이며 예시 에세이는 목록·통계에서 제외', () => {
  let state = TravelEssays.emptyState();
  const c1 = TravelEssays.createEssay(state, {
    regionId: 'kr-32-01',
    date: '2026-08-15',
    title: '강릉 바다의 오후',
    oneLine: '바람이 선선하고 파도가 낮았다',
    body: '오후 네 시 무렵 방파제 끝에 앉아 해가 지는 방향을 오래 바라봤다.'
  });
  state = c1.state;
  assert.equal(c1.essay.visibility, 'private', '공개 범위 미지정 시 기본 비공개');

  const c2 = TravelEssays.createEssay(state, {
    regionId: 'kr-39-02',
    title: '제주 노을',
    body: '한담 해변을 천천히 걸었다.',
    visibility: 'public'
  });
  state = c2.state;

  // 예시 에세이 강제 투입
  state.essays.push({ ...TravelEssays.SAMPLE_PREVIEW_ESSAYS[0] });

  const list = TravelEssays.listEssays(state);
  assert.equal(list.length, 2, '예시 에세이는 기본 목록에서 제외');
  const summary = TravelEssays.summarizeEssays(state);
  assert.equal(summary.total, 2);
  assert.equal(summary.privateCount, 1);
  assert.equal(summary.publicCount, 1);
  assert.equal(summary.linkCount, 0);
  assert.equal(summary.sampleExcludedCount, 1);
  assert.match(summary.basisLabel, /예시 제외/);

  // 지역별 모아보기 및 공개 범위 변경
  const gnEssays = TravelEssays.getEssaysByRegion(state, 'kr-32-01');
  assert.equal(gnEssays.length, 1);
  assert.equal(gnEssays[0].id, c1.essay.id);

  state = TravelEssays.setVisibility(state, c1.essay.id, 'link').state;
  assert.equal(TravelEssays.listEssays(state, { visibility: 'link' }).length, 1);
  state = TravelEssays.deleteEssay(state, c1.essay.id);
  assert.equal(TravelEssays.summarizeEssays(state).total, 1);
});

test('방문 한 줄 키우기(buildDraftFromVisit)와 비공개 일기 변환(buildDraftFromJournal)은 원본을 수정하지 않는다', () => {
  const visit = {
    id: 'visit-gn-1',
    regionId: 'kr-32-01',
    date: '2026-09-12',
    oneLine: '강문 해변 솟다리 위 바람',
    photo: '',
    companion: '혼자',
    mood: '평온',
    signals: { revisit: true, recommend: true }
  };
  const visitSnap = JSON.stringify(visit);
  const reg = TravelPlaces.getRegionById('kr-32-01');
  const draft = TravelEssays.buildDraftFromVisit(visit, reg);

  assert.equal(JSON.stringify(visit), visitSnap, '원본 방문 기록 무수정');
  assert.equal(draft.regionId, 'kr-32-01');
  assert.equal(draft.visitId, 'visit-gn-1');
  assert.equal(draft.oneLine, '강문 해변 솟다리 위 바람');
  assert.equal(draft.visibility, 'private');
  assert.ok(draft.tags.includes('바다'));

  const trip = { id: 'trip-gn', title: '강원 여행', countries: ['대한민국'], cities: ['강릉'], startDate: '2026-09-12' };
  const day = { id: 'day-1', dayNum: 1, date: '2026-09-12', city: '강릉', title: '경포 산책' };
  const journalText = '아침 일찍 경포호를 한 바퀴 돌고 커피를 마셨다.\n조용해서 좋았다.';
  const tripSnap = JSON.stringify({ trip, day });
  const jDraft = TravelEssays.buildDraftFromJournal({ trip, day, text: journalText });

  assert.equal(JSON.stringify({ trip, day }), tripSnap, '원본 일기·여정 무수정');
  assert.equal(jDraft.regionId, 'kr-32-01', '도시명에서 국내 시군구 ID 자동 매칭');
  assert.equal(jDraft.visibility, 'private');
  assert.equal(jDraft.body, journalText);
});

test('AI 에세이 로컬 초안 생성·검증 계약(essay-draft / essay-polish)과 엽서 데이터 추출', () => {
  const localDraft = TravelEssays.buildLocalDraftProposal({
    regionName: '강릉시',
    pathLabel: '대한민국 > 강원특별자치도 > 강릉시',
    date: '2026-09-12',
    oneLine: '파도 소리가 유난히 잔잔했다',
    companion: '혼자',
    mood: '평온',
    tags: ['바다', '카페'],
    mode: 'expand'
  });
  assert.match(localDraft, /파도 소리가 유난히 잔잔했다/);
  assert.match(localDraft, /강릉시/);

  const jobDraft = { id: 'j1', tripId: 'standalone-essay', targetId: 't1', kind: 'essay-draft', baseRevision: 0, input: { sourceText: '한 줄' } };
  const jobPolish = { id: 'j2', tripId: 'standalone-essay', targetId: 't2', kind: 'essay-polish', baseRevision: 0, input: { sourceText: '본문' } };
  assert.equal(AiDraftValidation.validate({ text: localDraft }, jobDraft), true);
  assert.equal(AiDraftValidation.validate({ text: '다듬어진 에세이 문장' }, jobPolish), true);
  assert.equal(AiDraftValidation.validate({ text: '' }, jobDraft), false);

  // 국내 시군구 엽서 데이터
  const gnEssay = TravelEssays.createEssay(TravelEssays.emptyState(), {
    regionId: 'kr-32-01',
    title: '경포의 새벽',
    oneLine: '겨울 바다 첫 빛',
    body: '새벽 공기가 맑았다.',
    tags: ['바다']
  }).essay;
  const krPostcard = TravelEssays.extractPostcardData(gnEssay);
  assert.equal(krPostcard.map.kind, 'domestic');
  assert.equal(krPostcard.map.scope, 'sigungu');
  assert.equal(krPostcard.map.bgPaths.length, 18, '강원특별자치도 18개 시·군·구 윤곽 포함');
  assert.ok(krPostcard.map.highlightPath.includes('M'));
  assert.equal(krPostcard.appUrl, TravelEssays.APP_SHARE_URL);

  // 해외 도시 엽서 데이터
  const jpEssay = TravelEssays.createEssay(TravelEssays.emptyState(), {
    regionId: 'intl:JP:u6559ed86a0', // 미등록 fallback 체크
    title: '도쿄 골목',
    oneLine: '저녁 전철 소리',
    body: '오랜 골목을 걸었다.'
  }).essay;
  const ovPostcard = TravelEssays.extractPostcardData(jpEssay);
  assert.equal(ovPostcard.map.kind, 'overseas');
  assert.equal(ovPostcard.appUrl, TravelEssays.APP_SHARE_URL);
});

test('TravelBackup essays 하위 호환 왕복, XSS/오염 차단 및 EssayStore localStorage 폴백', async () => {
  const trip = {
    id: 't1',
    title: '백업 테스트 여행',
    currency: 'KRW',
    countries: ['대한민국'],
    cities: ['강릉'],
    days: []
  };
  let state = TravelEssays.createEssay(TravelEssays.emptyState(), {
    regionId: 'kr-32-01',
    date: '2026-08-20',
    title: '강릉 기록',
    oneLine: '바다와 커피',
    body: '편안한 하루였다.',
    visibility: 'link'
  }).state;

  const created = TravelBackup.create([trip], [], '2.6.6', null, state);
  const parsed = TravelBackup.parse(created.json);
  assert.equal(parsed.essays.essays.length, 1);
  assert.equal(parsed.essays.essays[0].visibility, 'link');

  // 구버전 백업(essays 없음) 호환
  const legacyOnly = TravelBackup.create([trip], [], '2.6.5', null);
  assert.equal('essays' in legacyOnly.payload, false);
  assert.equal(TravelBackup.parse(legacyOnly.json).essays, undefined);

  // essays 내 스크립트 / prototype 오염 차단
  const malicious = JSON.parse(created.json);
  malicious.essays.essays[0].body = '<script>alert(1)</script>';
  assert.throws(() => TravelBackup.parse(JSON.stringify(malicious)), /HTML/);

  const protoAttack = '{"format":"sulsul-backup","schemaVersion":1,"trips":[],"essays":{"schemaVersion":1,"__proto__":{"pwn":1},"essays":[]}}';
  assert.throws(() => TravelBackup.parse(protoAttack), /필드/);

  // EssayStore 폴백 왕복
  await EssayStore.save(state);
  await EssayStore.mutate(draft => TravelEssays.createEssay(draft, {
    regionId: 'kr-39-02',
    title: '제주 기록',
    body: '올레길을 걸었다.'
  }).state);
  const loaded = await EssayStore.load();
  assert.equal(loaded.essays.length, 2);
  assert.ok(d.storage.get('st_essays_v1_backup'), '수정 전 에세이 백업 스냅샷 유지');
});

test('TravelEssays: 문단 사이 사진 배치(photoPlacements)·캡션 정규화·하위 호환·shareText 순수성·백업 왕복·이야기 출력 (v3.0.8)', async () => {
  const { createRequire } = await import('node:module');
  const req = createRequire(import.meta.url);
  const TravelStory = req('../js/domain/travel-story.js');
  const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  // v3.0.7 구버전 에세이(photoPlacements/photoCaptions 없음): 저장 모양을 바꾸지 않고 읽을 때만 첫 장 대표(-1), 나머지 하단(null)
  const legacyNorm = TravelEssays.normalizeEssayState({
    schemaVersion: 1,
    essays: [
      { id: 'old-1', title: '옛 글', body: '문단1\n\n문단2', photos: [tiny, tiny] },
      { id: 'old-0', title: '옛 글 사진 없음', body: '본문만', photos: [] },
      { id: 'v308-0', title: 'v3.0.8 글', body: '빈 배열 유지', photos: [], photoPlacements: [], photoCaptions: [] }
    ]
  });
  assert.equal('photoPlacements' in legacyNorm.essays[0], false);
  assert.equal('photoCaptions' in legacyNorm.essays[0], false);
  assert.equal('photoPlacements' in legacyNorm.essays[1], false);
  assert.equal('photoCaptions' in legacyNorm.essays[1], false);
  assert.deepEqual([...legacyNorm.essays[2].photoPlacements], []);
  assert.deepEqual([...legacyNorm.essays[2].photoCaptions], []);
  assert.deepEqual([...TravelEssays.normalizePhotoPlacements(legacyNorm.essays[0].photoPlacements, 2)], [-1, null]);
  assert.deepEqual([...TravelEssays.normalizePhotoCaptions(legacyNorm.essays[0].photoCaptions, 2)], ['', '']);
  const legacyFlow = TravelEssays.composeFlow(legacyNorm.essays[0]);
  assert.equal(legacyFlow.cover.length, 1);
  assert.equal(legacyFlow.trailing.length, 1);
  assert.equal(legacyFlow.items.filter(x => x.type === 'photo').length, 0);

  // 신규 인라인 배치 + 캡션 + 백업 왕복
  const created = TravelEssays.createEssay(TravelEssays.emptyState(), {
    regionId: 'kr-32-01',
    title: '강릉 문단 사진',
    body: '첫 문단.\n\n둘째 문단.\n\n셋째 문단.',
    photos: [tiny, tiny, tiny],
    photoPlacements: [-1, 0, 99],
    photoCaptions: ['표지 바다', '1문단 뒤 커피', '범위 밖은 아래로']
  });
  const flow = TravelEssays.composeFlow(created.essay);
  assert.equal(flow.cover.length, 1);
  assert.equal(flow.cover[0].caption, '표지 바다');
  assert.deepEqual([...flow.items.map(it => it.type)], ['paragraph', 'photo', 'paragraph', 'paragraph']);
  assert.equal(flow.items[1].caption, '1문단 뒤 커피');
  assert.equal(flow.trailing.length, 1);
  assert.equal(flow.trailing[0].caption, '범위 밖은 아래로');

  // shareText에는 캡션/배치 메타가 섞이지 않고 순수 텍스트만 포함
  const shared = TravelEssays.shareText(created.essay, { place: '강릉시' });
  assert.doesNotMatch(shared, /표지 바다|1문단 뒤 커피|photoPlacements/);
  assert.match(shared, /첫 문단\.\n\n둘째 문단\./);

  // TravelBackup 왕복
  const backup = TravelBackup.create([], [], '3.0.8', null, created.state);
  const parsed = TravelBackup.parse(backup.json);
  assert.deepEqual([...parsed.essays.essays[0].photoPlacements], [-1, 0, 99]);
  assert.deepEqual([...parsed.essays.essays[0].photoCaptions], ['표지 바다', '1문단 뒤 커피', '범위 밖은 아래로']);

  // TravelStory HTML 출력에 인라인 사진 순서 반영
  const model = TravelStory.build({ id: 't1', title: '테스트', days: [] }, {
    essays: [created.essay],
    essayIds: [created.essay.id],
    includePhotos: true
  });
  const html = TravelStory.renderHtml(model);
  const idxP1 = html.indexOf('첫 문단.');
  const idxInline = html.indexOf('1문단 뒤 커피');
  const idxP2 = html.indexOf('둘째 문단.');
  assert.ok(idxP1 > 0 && idxInline > idxP1 && idxP2 > idxInline, '이야기 HTML에서도 문단1 -> 사진 -> 문단2 순서');
});
