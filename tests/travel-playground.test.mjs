// 확장 5단계 놀이터 순수 도메인 · 익명 사용 통계(4중 문서 일치) · REST 어댑터 · SQL 정적 보안 계약 테스트 (v3.1.2)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
globalThis.SulsulTravel = {};
require('../js/domain/travel-lounge.js');
const TravelPlayground = require('../js/domain/travel-playground.js');
const UsageTelemetry = require('../js/domain/usage-telemetry.js');
require('../js/infrastructure/collaboration/supabase-travel-service.js');
const { SupabaseLoungeService, LOUNGE_BLOCKS_KEY } = require('../js/infrastructure/collaboration/supabase-lounge-service.js');

const config = { url: 'https://example.supabase.co', publicKey: 'sb_publishable_mockpublic123456' };
const NOW = Date.parse('2027-01-02T12:00:00Z');
const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function storage() {
  const map = new Map();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

function fixture(handler = () => response({})) {
  const local = storage();
  const calls = [];
  const service = new SupabaseLoungeService({
    storage: local,
    now: () => NOW,
    online: () => true,
    fetchImpl: async (url, options) => {
      const call = { url, options, body: options.body ? JSON.parse(options.body) : null };
      calls.push(call);
      return handler(call);
    }
  });
  return { service, local, calls };
}

function login(f) {
  f.local.setItem('st_collaboration_config_v1', JSON.stringify(config));
  f.local.setItem('st_collaboration_session_v1', JSON.stringify({
    projectUrl: config.url,
    userId: 'u-pg-1',
    access_token: 'mock-pg-jwt',
    expires_at: NOW / 1000 + 3600
  }));
}

test('TravelPlayground: 메시지·신고 검증(HTML 차단), 차단 필터, 여행 관측소 필터', () => {
  assert.throws(() => TravelPlayground.validateMessage('   ', '댓글'), /내용/);
  assert.throws(() => TravelPlayground.validateMessage('a'.repeat(301), '댓글'), /300자/);
  assert.throws(() => TravelPlayground.validateMessage('<script>alert(1)</script>', '모닥불'), /HTML/);
  assert.equal(TravelPlayground.validateMessage('  안녕하세요  ', '댓글'), '안녕하세요');

  assert.throws(() => TravelPlayground.validateReport({ targetType: 'bad', targetId: 'x', reason: 'spam' }), /대상 종류/);
  assert.throws(() => TravelPlayground.validateReport({ targetType: 'essay', targetId: 'e1', reason: 'unknown' }), /사유/);
  assert.throws(() => TravelPlayground.validateReport({ targetType: 'essay', targetId: 'e1', reason: 'privacy', detail: '<img src=x onerror=alert(1)>' }), /HTML/);
  const rep = TravelPlayground.validateReport({ targetType: 'campfire', targetId: 'c1', reason: 'privacy', detail: '정확한 주소 노출' });
  assert.equal(rep.reason, 'privacy');

  const items = [{ id: 1, user_id: 'u1' }, { id: 2, user_id: 'u2' }, { id: 3, userId: 'u3' }];
  assert.deepEqual(TravelPlayground.filterBlocked(items, ['u2']).map(x => x.id), [1, 3]);

  const obs = TravelPlayground.SAMPLE_PLAYGROUND_DATA.observatoryItems;
  const gnWeather = TravelPlayground.filterObservatory(obs, { regionId: 'kr-32-01', kind: 'weather' });
  assert.equal(gnWeather.length, 1);
  assert.equal(gnWeather[0].id, 'obs-1');
  const allFare = TravelPlayground.filterObservatory(obs, { regionId: 'kr-32-01', kind: 'fare' });
  assert.ok(allFare.some(item => item.region_id === ''), '지역 공통 팁 포함');
});

test('UsageTelemetry: 기본 꺼짐 무동작 · 허용 5종만 기록 · sender에는 사건명 문자열만 전달', () => {
  const local = storage();
  const sent = [];
  assert.equal(UsageTelemetry.isEnabled(local), false);
  const off = UsageTelemetry.recordEvent('visit_recorded', { storage: local, sender: name => sent.push(name) });
  assert.equal(off.recorded, false);
  assert.equal(off.sent, false);
  assert.equal(local.getItem(UsageTelemetry.STORAGE_KEY), null, '꺼짐 상태에서는 저장소 쓰기 0건');
  assert.equal(sent.length, 0);

  UsageTelemetry.setEnabled(local, true);
  const bad = UsageTelemetry.recordEvent('region_name_leak', { storage: local, sender: name => sent.push(name) });
  assert.equal(bad.recorded, false);
  assert.equal(sent.length, 0);

  const ok = UsageTelemetry.recordEvent('first_region_recorded', { storage: local, sender: (...args) => sent.push(args) });
  assert.equal(ok.recorded, true);
  assert.equal(ok.sent, true);
  assert.deepEqual(sent, [['first_region_recorded']], 'sender에는 사건명 문자열 1개만 전달');
  assert.equal(UsageTelemetry.totalCount(local), 1);

  UsageTelemetry.resetCounts(local);
  assert.equal(UsageTelemetry.totalCount(local), 0);
  assert.equal(UsageTelemetry.isEnabled(local), true);
});

test('익명 사용 통계 사건 목록은 스위치 설명문·#modal-privacy·privacy.html·CHANGELOG 4곳이 일치한다', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const privacy = readFileSync(new URL('../privacy.html', import.meta.url), 'utf8');
  const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  const desc = html.match(/id="settings-telemetry-desc"[^>]*>([\s\S]*?)<\/p>/)?.[1] || '';
  const modalPrivacy = html.slice(html.indexOf('id="modal-privacy"'), html.indexOf('4. 데이터의 파기'));
  const v312Section = changelog.slice(changelog.indexOf('## [v3.1.2]'), changelog.indexOf('## [v3.1.1]'));

  for (const [label, text] of [
    ['스위치 설명문', desc],
    ['#modal-privacy', modalPrivacy],
    ['privacy.html', privacy],
    ['CHANGELOG v3.1.2', v312Section]
  ]) {
    assert.ok(text.includes(UsageTelemetry.EVENT_LIST_TEXT), `${label}에 정확한 5개 사건 목록(${UsageTelemetry.EVENT_LIST_TEXT})이 포함되어야 함`);
  }
});

test('SupabaseLoungeService 5단계 메서드: 댓글·모닥불·차단·신고·관측소·익명 카운터', async () => {
  const f = fixture(call => {
    if (call.url.endsWith('/lounge_list_comments')) return response([{ id: 'c1', body: '좋아요' }]);
    if (call.url.endsWith('/lounge_add_comment')) return response({ id: 'c2', body: call.body.p_body });
    if (call.url.endsWith('/lounge_list_campfire')) return response([{ id: 'm1', body: '안녕' }]);
    if (call.url.endsWith('/lounge_post_campfire')) return response({ id: 'm2', body: call.body.p_body });
    if (call.url.endsWith('/lounge_block_user')) return response({ status: 'blocked' });
    if (call.url.endsWith('/lounge_unblock_user')) return response({ status: 'unblocked' });
    if (call.url.endsWith('/lounge_report_content')) return response({ id: 'r1', status: 'open' });
    if (call.url.endsWith('/lounge_list_observatory')) return response([{ id: 'o1', kind: 'festival' }]);
    if (call.url.endsWith('/lounge_increment_usage_event')) return response({ ok: true });
    return response({});
  });
  login(f);

  assert.equal((await f.service.listComments('e1')).length, 1);
  assert.equal((await f.service.addComment('e1', '반가워요')).body, '반가워요');
  assert.equal((await f.service.listCampfire('kr-32-01')).length, 1);
  assert.equal((await f.service.postCampfire('kr-32-01', '날씨 맑음')).body, '날씨 맑음');
  await f.service.blockUser('u-bad');
  assert.deepEqual(JSON.parse(f.local.getItem(LOUNGE_BLOCKS_KEY)), ['u-bad']);
  await f.service.unblockUser('u-bad');
  assert.deepEqual(JSON.parse(f.local.getItem(LOUNGE_BLOCKS_KEY)), []);
  assert.equal((await f.service.reportContent({ targetType: 'essay', targetId: 'e1', reason: 'spam' })).status, 'open');
  assert.equal((await f.service.listObservatory({ regionId: 'kr-32-01', kind: 'festival' })).length, 1);

  await f.service.sendUsageEvent('essay_saved');
  const lastCall = f.calls.at(-1);
  assert.deepEqual(lastCall.body, { p_event_name: 'essay_saved' });
  assert.equal(lastCall.options.headers.Authorization, undefined, '익명 카운터는 사용자 JWT를 보내지 않음');
  await assert.rejects(() => f.service.sendUsageEvent('bad_event'), err => err.code === 'INVALID_EVENT');
});

test('backend/supabase-playground.sql: 7개 테이블 RLS·직접 쓰기 금지·익명 카운터 PII 배제', () => {
  const sql = readFileSync(new URL('../backend/supabase-playground.sql', import.meta.url), 'utf8');
  for (const tbl of [
    'public.public_essay_comments',
    'public.region_campfire_messages',
    'public.lounge_user_blocks',
    'public.lounge_reports',
    'private.lounge_moderators',
    'public.travel_observatory_items',
    'public.anonymous_usage_counters'
  ]) {
    assert.ok(sql.includes(`alter table ${tbl} enable row level security`), `RLS 누락: ${tbl}`);
  }
  assert.equal(/grant\s+(?:all|insert|update|delete)\s+on\s+public\./i.test(sql), false, 'public 직접 쓰기 권한 금지');
  assert.equal(/auth\.role\s*\(/i.test(sql), false, 'deprecated auth.role() 금지');
  assert.equal(/user_metadata/i.test(sql), false, 'user_metadata 권한 판정 금지');
  assert.ok(sql.includes('(select auth.uid())'), '(select auth.uid()) 최적화 적용');
  assert.ok(sql.includes("security invoker set search_path = ''"), 'public 래퍼 security invoker 검증');
  assert.ok(sql.includes("notify pgrst, 'reload schema'"));

  const counterTable = sql.match(/create table if not exists public\.anonymous_usage_counters\s*\(([\s\S]*?)\);/)?.[1] || '';
  const colNames = counterTable.split('\n').map(line => line.trim().match(/^([a-z_][a-z0-9_]*)\s+(?:date|text|bigint|integer|smallint|boolean|uuid|timestamptz|jsonb)/i)?.[1]).filter(Boolean);
  assert.deepEqual(colNames, ['event_day', 'event_name', 'event_count', 'updated_at']);
  for (const badCol of ['user_id', 'region_id', 'region_name', 'body', 'text', 'device_id', 'ip']) {
    assert.equal(colNames.includes(badCol), false, `익명 카운터 금지 컬럼: ${badCol}`);
  }
});
