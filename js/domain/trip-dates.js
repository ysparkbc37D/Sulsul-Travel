/* 여행 기간(startDate·endDate)과 하루 날짜(days[].date)를 함께 다룬다 (v2.8.3, SulsulTravel.TripDates). DOM과 저장소에 의존하지 않는다.
 * v2.8.2까지는 두 자리를 따로 고쳤다. '초안 편집'은 기간만, '큰 계획 편집'은 하루 날짜만 바꿔 서로 어긋났고,
 * 여행 2일째에 오늘 탭이 마지막 날 일정을 보이거나 여행 중인데 '완료'로 표시됐다(실록 188호).
 *   mismatch(trip)            어긋났으면 {start,end,first,last,signature}, 아니면 null
 *   moveFor(trip, settings)   새 기간에 맞춰 하루 날짜를 며칠 옮길지. 옮길 것이 없으면 null
 *   move(target, delta)       하루 날짜와 거점 기간을 delta일 옮긴다
 *   follow(target, before)    하루 날짜를 고친 뒤 여행 기간이 따라가게 한다
 *   capture·restore           되돌리기에 쓸 날짜 사본
 * 기록과 지출의 날짜는 실제로 남긴 날짜이므로 여기서 바꾸지 않는다. 하루 일정도 지우거나 만들지 않는다. */
(function (root) {
  'use strict';
  const DAY_MS = 86400000;
  const PERIOD_FIELDS = Object.freeze(['startDate', 'endDate', 'durationDays', 'hubAllocations', 'isBucketlist', 'dateMismatchKept']);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

  function iso(value) {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '';
    const time = Date.parse(`${raw}T00:00:00Z`);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === raw ? raw : '';
  }
  const addDays = (date, count) => new Date(Date.parse(`${date}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
  const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

  // 날짜가 있는 하루의 처음과 끝. 하루도 없으면 null
  function range(trip) {
    const dates = (Array.isArray(trip?.days) ? trip.days : []).map(day => iso(day?.date)).filter(Boolean).sort();
    return dates.length ? { first: dates[0], last: dates[dates.length - 1], dates } : null;
  }
  function period(trip) {
    const start = iso(trip?.startDate);
    if (!start) return null;
    const length = Math.max(1, Number(trip.durationDays) || trip.days?.length || 1);
    const end = iso(trip.endDate);
    return { start, end: end && end >= start ? end : addDays(start, length - 1) };
  }

  // 하루가 여행 기간 밖에 있고 첫날도 출발일이 아니면 어긋난 것이다.
  // 일부러 출발일보다 늦게 시작하거나 기간보다 길게 짠 여행은 어긋난 것으로 보지 않는다.
  function mismatch(trip) {
    const days = range(trip), span = period(trip);
    if (!days || !span || days.first === span.start) return null;
    if (days.first >= span.start && days.last <= span.end) return null;
    return { start: span.start, end: span.end, first: days.first, last: days.last, signature: [span.start, span.end, days.first, days.last].join('/') };
  }
  const isKept = (trip, found = mismatch(trip)) => !!found && trip.dateMismatchKept === found.signature;

  /* 이미 어긋난 여행은 첫 하루를 출발일로 본다. 그래야 기간을 원래대로 되돌렸을 때 하루 날짜가 또 밀리지 않는다.
   * certain: 물어보지 않고 옮겨도 되는 경우(기간 길이가 같거나, 새 기간이 지금 하루 날짜와 겹치지 않는다). */
  function moveFor(trip, { startDate, endDate } = {}) {
    const days = range(trip), start = iso(startDate);
    if (!days || !start) return null;
    const before = period(trip), end = iso(endDate) || addDays(start, days.dates.length - 1);
    const anchor = before && !mismatch(trip) ? before.start : days.first;
    const delta = daysBetween(anchor, start);
    if (!delta) return null;
    const first = addDays(days.first, delta), last = addDays(days.last, delta);
    const sameLength = !!before && daysBetween(before.start, before.end) === daysBetween(start, end);
    const overlaps = start <= days.last && end >= days.first;
    return { delta, start, end, from: { first: days.first, last: days.last }, to: { first, last }, count: days.dates.length,
      over: Math.max(0, daysBetween(end, last)), keepsMismatch: !!mismatch({ ...trip, startDate: start, endDate: end }), certain: sameLength || !overlaps };
  }

  function move(target, delta) {
    if (!Number.isInteger(delta) || !delta) return target;
    const shift = (item, key) => { const date = iso(item?.[key]); if (date) item[key] = addDays(date, delta); };
    (target.days || []).forEach(day => shift(day, 'date'));
    // 거점 카드는 자기 기간을 따로 적어 둔다. 함께 옮기지 않으면 카드만 옛 날짜를 보인다.
    Object.values(target.planBlockMeta || {}).forEach(meta => { shift(meta, 'startDate'); shift(meta, 'endDate'); });
    return target;
  }

  // 하루 날짜에 맞춘 여행 기간
  function periodOfDays(trip) {
    const days = range(trip);
    return days ? { startDate: days.first, endDate: days.last, durationDays: daysBetween(days.first, days.last) + 1 } : null;
  }

  // 거점에서 하루 날짜를 고쳤을 때 부른다. 기간의 양 끝이 첫날·마지막 날과 같았던 쪽만 따라간다.
  function follow(target, before) {
    const old = period(before), oldDays = range(before), days = range(target);
    if (!old || !oldDays || !days) return false;
    const start = old.start === oldDays.first ? days.first : old.start;
    const end = old.end === oldDays.last ? days.last : old.end;
    if ((start === old.start && end === old.end) || end < start) return false;
    Object.assign(target, { startDate: start, endDate: end, durationDays: daysBetween(start, end) + 1 });
    return true;
  }

  function capture(trip) {
    const fields = {};
    for (const key of PERIOD_FIELDS) if (own(trip, key)) fields[key] = clone(trip[key]);
    const blocks = Object.fromEntries(Object.entries(trip.planBlockMeta || {}).map(([id, meta]) => [id, { startDate: meta?.startDate, endDate: meta?.endDate }]));
    return { fields, days: (trip.days || []).map(day => [day.id, day.date]), blocks };
  }
  function restore(target, saved) {
    for (const key of PERIOD_FIELDS) { if (own(saved.fields, key)) target[key] = clone(saved.fields[key]); else delete target[key]; }
    const dates = new Map(saved.days);
    (target.days || []).forEach(day => { if (dates.has(day.id)) day.date = dates.get(day.id); });
    for (const [id, dates] of Object.entries(saved.blocks)) {
      const meta = target.planBlockMeta?.[id];
      if (!meta) continue;
      for (const key of ['startDate', 'endDate']) { if (dates[key] === undefined) delete meta[key]; else meta[key] = dates[key]; }
    }
    return target;
  }

  const api = Object.freeze({ iso, addDays, daysBetween, range, mismatch, isKept, moveFor, move, periodOfDays, follow, capture, restore });
  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.TripDates = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
