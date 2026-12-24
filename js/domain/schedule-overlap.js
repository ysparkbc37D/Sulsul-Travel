/* 하루 안에서 시간이 겹치는 일정을 찾는다 (v2.8.6, SulsulTravel.ScheduleOverlap). DOM과 저장소에 의존하지 않는다.
 * 막지 않고 알려 주기만 한다. 화면에 적힌 시각만 보며, 끝 시각이 없으면 시작 시각만 비교한다.
 * 지우거나 취소·보류한 일정과 이미 다녀온 일정은 보지 않는다.
 * 날짜변경선을 넘거나 시각 옆에 다른 도시를 적은 일정은 시작과 끝의 시계가 달라 끝 시각을 쓰지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const live = () => T.LiveItinerary || (typeof require === 'function' ? require('./live-itinerary.js') : null);
  const END = /(?:~|～|–|—|-|→)\s*((?:\+\d+일\s*)?\d{2}:\d{2})\s*$/;

  // {start, end}(분). 끝을 모르면 end는 null, 시각이 없으면 결과가 null이다.
  function range(spot) {
    const text = String(spot?.time || '').trim(), start = live().minutes(text);
    if (start === null) return null;
    const match = spot.isDateLine || text.includes('(') ? null : END.exec(text);
    if (!match) return { start, end: null };
    let end = live().minutes(match[1]);
    if (end !== null && end <= start && !match[1].startsWith('+')) end += (Math.floor((start - end) / 1440) + 1) * 1440;
    return { start, end: end !== null && end > start ? end : null };
  }

  // 겹치는 일정의 목록을 일정 ID로 찾는 Map. 겹치지 않는 일정은 들어 있지 않다.
  function find(day) {
    const timed = (day?.spots || []).filter(spot => live().active(spot) && !spot.completed)
      .map(spot => ({ spot, at: range(spot) })).filter(entry => entry.at);
    const found = new Map(), add = (spot, other) => found.set(spot.id, [...(found.get(spot.id) || []), other]);
    timed.forEach((a, index) => timed.slice(index + 1).forEach(b => {
      if (a.at.start < (b.at.end ?? b.at.start + 1) && b.at.start < (a.at.end ?? a.at.start + 1)) { add(a.spot, b.spot); add(b.spot, a.spot); }
    }));
    return found;
  }

  // '시간이 겹쳐요: 09:00~11:00 성당 외 1개'. 겹치지 않으면 빈 글이다.
  function text(others) {
    if (!others?.length) return '';
    const [first] = others;
    return `시간이 겹쳐요: ${[first.time, first.title || first.name || '이름 없는 일정'].filter(Boolean).join(' ')}${others.length > 1 ? ` 외 ${others.length - 1}개` : ''}`;
  }

  const api = Object.freeze({ range, find, text });
  T.ScheduleOverlap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
