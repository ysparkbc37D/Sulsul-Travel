/* 확장 5단계 놀이터 순수 도메인 (v3.1.2, SulsulTravel.TravelPlayground).
 * - 공개 엽서 댓글, 지역별 모닥불(채팅), 신고·차단, 여행 관측소(축제·계절/날씨·항공/이동 팁).
 * - 모든 입력은 HTML/스크립트를 차단하고, 차단된 사용자의 항목은 목록에서 즉시 제외한다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const lounge = () => root.SulsulTravel?.TravelLounge || (typeof require === 'function' ? require('./travel-lounge.js') : null);

  const MAX_MESSAGE_LEN = 300;
  const MAX_REPORT_DETAIL_LEN = 200;

  const REPORT_REASONS = Object.freeze([
    Object.freeze({ id: 'spam', label: '광고·도배' }),
    Object.freeze({ id: 'abuse', label: '욕설·비방' }),
    Object.freeze({ id: 'privacy', label: '개인정보·정확한 위치 노출' }),
    Object.freeze({ id: 'other', label: '기타' })
  ]);

  const OBSERVATORY_KINDS = Object.freeze([
    Object.freeze({ id: 'all', label: '전체' }),
    Object.freeze({ id: 'festival', label: '축제·행사' }),
    Object.freeze({ id: 'weather', label: '계절·날씨' }),
    Object.freeze({ id: 'fare', label: '항공·이동 팁' })
  ]);

  const VALID_TARGET_TYPES = new Set(['essay', 'comment', 'campfire', 'user']);
  const VALID_REASONS = new Set(REPORT_REASONS.map(r => r.id));

  const SAMPLE_PLAYGROUND_DATA = Object.freeze({
    commentsByEssay: Object.freeze({
      'sample-pub-1': Object.freeze([
        Object.freeze({ id: 'sample-cmt-1', essay_id: 'sample-pub-1', user_id: 'sample-u2', author_name: '[예시] 동해기록', body: '[예시] 이른 시간의 안목 바다가 정말 고요하더라고요.', created_at: '2026-10-13T07:10:00Z' })
      ]),
      'sample-pub-3': Object.freeze([
        Object.freeze({ id: 'sample-cmt-2', essay_id: 'sample-pub-3', user_id: 'sample-u1', author_name: '[예시] 새벽산책자', body: '[예시] 노을 시간대 메모해 두었습니다.', created_at: '2026-11-06T12:00:00Z' })
      ])
    }),
    campfireByRegion: Object.freeze({
      'kr-32-01': Object.freeze([
        Object.freeze({ id: 'sample-cf-1', region_id: 'kr-32-01', user_id: 'sample-u1', author_name: '[예시] 새벽산책자', body: '[예시] 겨울 강릉은 아침 바람이 매서워 목도리 챙기면 좋아요.', created_at: '2026-12-10T09:00:00Z' }),
        Object.freeze({ id: 'sample-cf-2', region_id: 'kr-32-01', user_id: 'sample-u2', author_name: '[예시] 동해기록', body: '[예시] 해안 산책 후 따뜻한 커피 한 잔이 딱입니다.', created_at: '2026-12-12T15:30:00Z' })
      ]),
      'kr-39-02': Object.freeze([
        Object.freeze({ id: 'sample-cf-3', region_id: 'kr-39-02', user_id: 'sample-u3', author_name: '[예시] 돌담여행', body: '[예시] 바람 강한 날은 오름 대신 해안 카페 코스가 편했어요.', created_at: '2026-12-15T11:20:00Z' })
      ])
    }),
    observatoryItems: Object.freeze([
      Object.freeze({ id: 'obs-1', region_id: 'kr-32-01', kind: 'weather', title: '동해안 겨울 새벽 바람 체크', summary: '이른 해변 산책 시 체감 온도가 낮으므로 방풍 외투를 챙겨 주세요.', season_month: 1, source_label: '계절 안내(예시)' }),
      Object.freeze({ id: 'obs-2', region_id: 'kr-32-01', kind: 'festival', title: '해맞이·겨울 바다 시즌 안내', summary: '연말연시 해안 주요 주차장은 혼잡하므로 대중교통을 권합니다.', season_month: 1, source_label: '관측소 메모(예시)' }),
      Object.freeze({ id: 'obs-3', region_id: 'kr-39-02', kind: 'fare', title: '제주 주말 항공권 점검 팁', summary: '실시간 시세가 아닌 일반 경향 안내입니다. 출발 3~4주 전 오전 편을 함께 비교해 보세요.', season_month: null, source_label: '이동 팁(예시)' }),
      Object.freeze({ id: 'obs-4', region_id: 'city:JP:교토', kind: 'festival', title: '교토 봄·가을 혼잡 시간 피하기', summary: '주요 사찰은 오전 8시 이전 방문 시 한결 여유롭게 걸을 수 있습니다.', season_month: 4, source_label: '관측소 메모(예시)' }),
      Object.freeze({ id: 'obs-5', region_id: '', kind: 'fare', title: '출발 전 항공사 수하물·결항 알림 확인', summary: '성수기·기상 악화 시기에는 출발 24시간 전 공식 앱 알림을 켜 두세요.', season_month: null, source_label: '공통 체크(예시)' })
    ])
  });

  function checkHtml(text, label) {
    const l = lounge();
    if (l?.assertNoHtml) return l.assertNoHtml(text, label);
    if (/<\s*\/?\s*(script|style|iframe|img|svg|object|embed|link|meta|base|form|input|button)\b|\bon[a-z]+\s*=/i.test(String(text || ''))) {
      throw new Error(`${label}에 허용되지 않는 HTML이 포함되어 있습니다.`);
    }
    return String(text || '');
  }

  function validateMessage(raw, label = '글') {
    const cleaned = checkHtml(String(raw == null ? '' : raw).replace(/\r\n/g, '\n').trim(), label);
    if (!cleaned) throw new Error(`${label} 내용을 입력해 주세요.`);
    if (cleaned.length > MAX_MESSAGE_LEN) throw new Error(`${label}은 ${MAX_MESSAGE_LEN}자 이하로 적어 주세요.`);
    return cleaned;
  }

  function validateReport({ targetType = '', targetId = '', reason = 'other', detail = '' } = {}) {
    const type = String(targetType || '').trim();
    const id = String(targetId || '').trim();
    const why = String(reason || '').trim();
    if (!VALID_TARGET_TYPES.has(type)) throw new Error('신고 대상 종류를 확인해 주세요.');
    if (!id || id.length > 120) throw new Error('신고 대상 식별자를 확인해 주세요.');
    if (!VALID_REASONS.has(why)) throw new Error('신고 사유를 선택해 주세요.');
    const safeDetail = checkHtml(String(detail || '').trim(), '신고 사유 상세').slice(0, MAX_REPORT_DETAIL_LEN);
    return { targetType: type, targetId: id, reason: why, detail: safeDetail };
  }

  function filterBlocked(items, blockedIds) {
    const list = Array.isArray(items) ? items : [];
    const set = blockedIds instanceof Set ? blockedIds : new Set(Array.isArray(blockedIds) ? blockedIds : []);
    if (!set.size) return [...list];
    return list.filter(item => {
      const uid = item?.user_id ?? item?.userId ?? '';
      return !uid || !set.has(String(uid));
    });
  }

  function filterObservatory(items, { regionId = '', kind = 'all' } = {}) {
    const list = Array.isArray(items) ? items : [];
    const targetRegion = String(regionId || '').trim();
    const targetKind = String(kind || 'all').trim();
    return list.filter(item => {
      if (!item) return false;
      const itemRegion = String(item.region_id ?? item.regionId ?? '').trim();
      const regionOk = !targetRegion || !itemRegion || itemRegion === targetRegion;
      const kindOk = targetKind === 'all' || item.kind === targetKind;
      return regionOk && kindOk;
    });
  }

  const kindLabelOf = kind => OBSERVATORY_KINDS.find(k => k.id === kind)?.label || '소식';

  const api = Object.freeze({
    MAX_MESSAGE_LEN,
    MAX_REPORT_DETAIL_LEN,
    REPORT_REASONS,
    OBSERVATORY_KINDS,
    SAMPLE_PLAYGROUND_DATA,
    validateMessage,
    validateReport,
    filterBlocked,
    filterObservatory,
    kindLabelOf
  });

  T.TravelPlayground = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
