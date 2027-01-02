/* 선택형 익명 사용 통계 순수 도메인 (v3.1.2, SulsulTravel.UsageTelemetry).
 * - 기본값은 항상 꺼짐(enabled: false)이며, 사용자가 설정에서 켠 경우에만 사건 개수만 기록한다.
 * - 지역명·본문·사진·좌표·계정 정보는 절대 기록하거나 외부로 보내지 않는다.
 * - 허용 사건 목록(EVENTS)은 스위치 설명문·#modal-privacy·privacy.html·CHANGELOG.md와 일치시킨다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const STORAGE_KEY = 'st_usage_telemetry_v1';

  const EVENTS = Object.freeze({
    first_region_recorded: '첫 지역 기록 완료',
    visit_recorded: '발자국 기록 완료',
    essay_saved: '에세이 저장 완료',
    gravity_map_opened: '중력맵 열기',
    lounge_opened: '라운지 탭 열기'
  });

  const EVENT_KEYS = Object.freeze(Object.keys(EVENTS));
  const EVENT_LIST_TEXT = EVENT_KEYS.map(key => EVENTS[key]).join(' · ');

  const defaultStorage = () => typeof localStorage !== 'undefined' ? localStorage : null;
  const emptyCounts = () => Object.fromEntries(EVENT_KEYS.map(key => [key, 0]));

  function readState(storage = defaultStorage()) {
    const base = { enabled: false, counts: emptyCounts(), updatedAt: '' };
    if (!storage) return base;
    try {
      const raw = JSON.parse(storage.getItem(STORAGE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return base;
      const counts = emptyCounts();
      for (const key of EVENT_KEYS) {
        const n = Number(raw.counts?.[key]);
        counts[key] = Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
      }
      return {
        enabled: raw.enabled === true,
        counts,
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : ''
      };
    } catch (_) {
      return base;
    }
  }

  function writeState(state, storage = defaultStorage()) {
    if (!storage) return state;
    try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) {}
    return state;
  }

  const isEnabled = (storage = defaultStorage()) => readState(storage).enabled === true;

  function setEnabled(storage = defaultStorage(), enabled = false) {
    const current = readState(storage);
    return writeState({ ...current, enabled: Boolean(enabled), updatedAt: new Date().toISOString() }, storage);
  }

  function resetCounts(storage = defaultStorage()) {
    const current = readState(storage);
    return writeState({ ...current, counts: emptyCounts(), updatedAt: new Date().toISOString() }, storage);
  }

  function totalCount(storage = defaultStorage()) {
    const state = readState(storage);
    return EVENT_KEYS.reduce((sum, key) => sum + (state.counts[key] || 0), 0);
  }

  // 스위치가 꺼져 있거나 허용 목록 밖이면 쓰기·전송 모두 0건. sender에는 사건명 문자열 하나만 넘긴다.
  function recordEvent(eventName, { storage = defaultStorage(), sender = null } = {}) {
    if (!Object.prototype.hasOwnProperty.call(EVENTS, eventName)) {
      return { recorded: false, sent: false, reason: 'invalid_event' };
    }
    const current = readState(storage);
    if (!current.enabled) {
      return { recorded: false, sent: false, reason: 'disabled' };
    }
    const next = {
      enabled: true,
      counts: { ...current.counts, [eventName]: (current.counts[eventName] || 0) + 1 },
      updatedAt: new Date().toISOString()
    };
    writeState(next, storage);
    let sent = false;
    if (typeof sender === 'function') {
      try {
        sender(String(eventName));
        sent = true;
      } catch (_) {}
    }
    return { recorded: true, sent, count: next.counts[eventName] };
  }

  const api = Object.freeze({
    STORAGE_KEY,
    EVENTS,
    EVENT_KEYS,
    EVENT_LIST_TEXT,
    readState,
    isEnabled,
    setEnabled,
    resetCounts,
    totalCount,
    recordEvent
  });

  T.UsageTelemetry = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
