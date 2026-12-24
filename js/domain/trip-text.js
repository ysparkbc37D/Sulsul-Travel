/* 일정을 앱 없이도 읽을 수 있는 글로 만든다 (v2.8.4). DOM과 저장소에 의존하지 않는다.
 * 하루 또는 전체 일정을 시간·장소만 담은 글로 바꾼다. 앱을 쓰지 않는 동행도 메신저에서 바로 읽는다.
 * 지우거나 취소·보류한 일정은 화면과 같은 기준(LiveItinerary.active)으로 뺀다.
 * 메모와 비용은 고를 때만 넣는다. 예약 번호나 방 번호가 메모에 있을 수 있다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const WEEKDAYS = ['일','월','화','수','목','금','토'];
  const line = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const active = spot => T.LiveItinerary.active(spot);

  // '2030-08-01' → '8월 1일(목)'. 날짜가 정해지지 않은 하루는 빈 글이다.
  function dateText(value, withYear = false) {
    const date = T.TripDates.iso(value);
    if (!date) return '';
    const [year, month, day] = date.split('-').map(Number);
    return `${withYear ? `${year}년 ` : ''}${month}월 ${day}일(${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]})`;
  }
  // 그날 여행지의 시계가 한국과 다른지 본다. 일본처럼 시차가 없는 곳은 같다고 본다. 모르는 시간대는 밝히지 않는다.
  function differsFromSeoul(timeZone, date) {
    if (!timeZone) return false;
    const noon = new Date(`${T.TripDates.iso(date) || '2030-01-01'}T03:00:00Z`);
    const clock = zone => new Intl.DateTimeFormat('en-US', { timeZone: zone, day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false }).format(noon);
    try { return clock(timeZone) !== clock('Asia/Seoul'); } catch (_) { return false; }
  }
  const costText = cost => typeof cost === 'number' ? `${cost.toLocaleString('ko-KR')}원` : line(cost);
  const dayNumber = (day, index) => Number(day?.dayNum) || index + 1;

  // 앱이 자동으로 붙인 제목('오사카 · Day 1')과 앞에 붙은 '1일차'는 이미 적은 말이라 되풀이하지 않는다.
  function dayTitle(day) {
    const title = line(day.title).replace(/^(?:Day\s*\d+|\d+일차)[\s:·-]*/i, ''), city = line(day.city || day.loc);
    return !title || title === city || /·\s*Day\s*\d+$/i.test(title) ? '' : title;
  }
  function dayHeading(day, index) {
    const place = [line(day.city || day.loc), dayTitle(day)].filter(Boolean).join(' · ');
    return [`${dayNumber(day, index)}일차`, dateText(day.date), place].filter(Boolean).join(' ');
  }
  function notesOf(spot) {
    const seen = new Set();
    return [spot.desc, spot.memo, spot.tip].map(line).filter(text => text && !seen.has(text) && seen.add(text));
  }
  function spotLines(spot, { memo, cost }) {
    const lines = [`${line(spot.time) || '시간 미정'} ${line(spot.title || spot.name) || '이름 없는 일정'}`];
    if (memo) for (const text of notesOf(spot)) lines.push(`  - ${text}`);
    if (cost && spot.cost) lines.push(`  - 예상 비용 ${costText(spot.cost)}`);
    return lines;
  }
  // 하루치 글 줄. 숙소 칸에는 위치 기준이나 예약 내용이 적혀 있을 수 있어 메모와 함께 고를 때만 넣는다.
  function dayLines(trip, index, options) {
    const day = trip.days[index], spots = (day.spots || []).filter(active);
    const lines = [dayHeading(day, index)];
    if (spots.length) spots.forEach(spot => lines.push(...spotLines(spot, options)));
    else lines.push('아직 정한 일정이 없습니다.');
    const lodging = options.memo ? line(trip.planBlockMeta?.[day.planBlockId]?.lodging) : '';
    if (lodging) lines.push(`숙소: ${lodging}`);
    return lines;
  }

  /* dayIndex가 숫자면 그 하루, null이면 전체 일정이다.
   * 결과: {text, spots 담은 일정 수, left 뺀 일정 수, notes 메모가 있는지, costs 비용이 있는지} */
  function build(trip, { dayIndex = null, memo = false, cost = false } = {}) {
    const days = Array.isArray(trip?.days) ? trip.days : [];
    const indexes = dayIndex === null ? days.map((_, index) => index) : days[dayIndex] ? [dayIndex] : [];
    const all = indexes.flatMap(index => days[index].spots || []), kept = all.filter(active);
    const found = {
      spots: kept.length, left: all.length - kept.length,
      notes: kept.some(spot => notesOf(spot).length) || indexes.some(index => !!line(trip.planBlockMeta?.[days[index].planBlockId]?.lodging)),
      costs: kept.some(spot => !!spot.cost)
    };
    if (!indexes.length) return { text: '', ...found };
    const title = `[${line(trip.title) || '여행'}]`, blocks = [];
    if (dayIndex === null) {
      const start = dateText(trip.startDate, true), end = dateText(trip.endDate, String(trip.endDate).slice(0, 4) !== String(trip.startDate).slice(0, 4));
      blocks.push([title, [start && end && trip.startDate !== trip.endDate ? `${start} ~ ${end}` : start, `${days.length}일 일정`].filter(Boolean).join(' · ')]);
      indexes.forEach(index => blocks.push(dayLines(trip, index, { memo, cost })));
    } else blocks.push([title, ...dayLines(trip, dayIndex, { memo, cost })]);
    // 한국과 시각이 다른 곳의 일정은 한국에 있는 사람이 잘못 읽지 않게 밝힌다.
    if (differsFromSeoul(trip.timeZone, trip.startDate) && kept.some(spot => line(spot.time))) blocks.push(['시각은 현지 기준입니다.']);
    return { text: blocks.map(lines => lines.join('\n')).join('\n\n'), ...found };
  }

  const api = Object.freeze({ build, dateText, dayTitle, notesOf });
  T.TripText = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
