/* 같은 여행의 새 판을 알아보고 바뀐 곳만 반영한다 (v2.8.7, SulsulTravel.TripUpdate). DOM과 저장소에 의존하지 않는다.
 * 받은 여행에는 shareSource를 둔다: originId(처음 만든 여행의 ID), shareId·seen(받은 사본 번호), exportedAt·receivedAt, base(마지막에 받은 계획).
 *   find(trips, payload)     받은 사본과 같은 여행을 찾는다. {trip, how:'seen'|'origin'|'spots'} 또는 null
 *   compare(trip, payload)   칸마다 내 것·받은 것·기준을 견준다. {changes, notices, known, stale}
 *   apply(trip, payload, ids) 고른 변경만 반영한 새 여행을 돌려준다. 받은 여행과 내 여행은 고치지 않는다.
 *   accept(trip, payload)    처음 받은 여행에 shareSource를 붙인다.
 *   trail(trip)              받은 사본을 다시 보낼 때 함께 적을 값({originId, edited})
 * 내가 고친 칸은 말없이 지키고, 둘 다 고친 칸은 보여 주되 골라 두지 않는다. 내 기록·사진·완료 표시·준비물 체크·예산·지갑은 건드리지 않는다.
 * 설계와 까닭: docs/companion-plan-design-v2.8.7-2026-12-25.md */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const node = (name, file) => root.SulsulTravel[name] || (typeof require === 'function' ? require(file) : null);
  const adapter = () => node('TripAdapter', './trip-adapter.js'), split = () => node('ExpenseSplit', './expense-split.js');
  const SEEN_MAX = 20, IMPORT_SUFFIX = ' (공유받음)';
  const NOTE_FIELDS = ['desc', 'description', 'memo', 'tip'];
  // 받는 사람이 남긴 것이거나 화면이 만든 값이라 계획의 차이로 보지 않는다.
  const OWN_SPOT = ['id', 'completed', 'completedAt', 'visitedAt', 'recordId', 'sourceCategory'];
  const STATE_FIELDS = ['skipped', 'cancelled', 'cancelReason', 'cancelledAt', 'removed', 'removedAt', 'deferred', 'deferredAt', 'replacesSpotId', 'replacedBySpotId'];
  const DAY_SKIP = ['id', 'dayId', 'day', 'dayNum', 'date', 'sourceDate', 'spots', 'timeline', 'planBlockId'];
  const INFO_FIELDS = ['title', 'subtitle', 'arrivalTime', 'departureTime', 'timeZone', 'countries', 'concepts', 'coverEmoji', 'hubAllocations'];
  const PERIOD_FIELDS = ['startDate', 'endDate', 'durationDays', 'isBucketlist'];
  const BLOCK_FIELDS = ['place', 'title', 'lodging', 'priorities', 'notes', 'status'];
  const EXPENSE_FIELDS = ['title', 'amount', 'curr', 'krw', 'date', 'time', 'cat', 'memo', 'paidBy', 'sharedWith'];
  const LABELS = {
    title: '이름', name: '이름', time: '시각', desc: '설명', description: '설명', memo: '메모', tip: '팁', cost: '예상 비용', currency: '통화', curr: '통화', cat: '분류', category: '분류', city: '도시', country: '나라',
    lat: '위치', lng: '위치', latitude: '위치', longitude: '위치', location: '장소', address: '주소', placeId: '위치', url: '주소', bookingUrl: '예약 주소', durationMinutes: '머무는 시간', fixed: '시각 고정', isDraft: '초안 표시'
  };
  const INFO_LABELS = { title: '여행 이름', subtitle: '소개', arrivalTime: '도착 시각', departureTime: '출발 시각', timeZone: '시간대', countries: '나라', concepts: '여행 스타일', coverEmoji: '표지', hubAllocations: '거점별 날짜' };
  const BLOCK_LABELS = { place: '거점', title: '카드 제목', lodging: '숙소', priorities: '우선 경험', notes: '메모', status: '상태' };
  const HIDDEN_VALUE = new Set(['lat', 'lng', 'latitude', 'longitude', 'placeId', 'hubAllocations', 'status', 'isDraft', 'cat', 'category', 'fixed']);
  const STATE_TEXT = { active: '예정', removed: '지움', deferred: '나중에 갈 곳', skipped: '취소' };

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const pick = (value, keys) => Object.fromEntries(keys.filter(key => value?.[key] !== undefined).map(key => [key, clone(value[key])]));
  const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
  // 빈 글·없음·거짓·빈 목록은 같은 '빈 칸'이다. 링크로 보내면 빈 칸이 빠지기 때문이다.
  function key(value) {
    if (value === undefined || value === null || value === '' || value === false) return '';
    if (typeof value === 'object' && !Object.keys(value).length) return '';
    return JSON.stringify(typeof value === 'string' ? value.trim() : value);
  }
  const same = (a, b) => key(a) === key(b);
  const statusOf = spot => spot?.removed ? 'removed' : spot?.deferred ? 'deferred' : spot?.skipped || spot?.cancelled ? 'skipped' : 'active';
  const plainTitle = title => text(title).replace(/( \(공유받음\))+$/, '');
  const originOf = trip => text(trip?.shareSource?.originId) || trip?.id || '';
  const payloadOrigin = payload => text(payload?.originId) || text(payload?.trip?.id);
  const isoTime = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;

  /* 칸 하나의 판정. 바꿀 것이 없으면 null, 있으면 {conflict}. 기준을 모르면 비어 있는 칸은 지운 것으로 보지 않는다. */
  function decide(mine, theirs, base, known) {
    if (same(mine, theirs)) return null;
    if (!known) return key(theirs) ? { conflict: false } : null;
    if (same(theirs, base)) return null;
    return { conflict: !same(mine, base) };
  }

  // ---- 같은 여행 찾기 ----
  const spotIds = trip => new Set(list(trip?.days).flatMap(day => list(day?.spots).map(spot => spot?.id)).filter(Boolean));
  function find(trips, payload, { usable = () => true } = {}) {
    const shareId = text(payload?.shareId), origin = payloadOrigin(payload);
    const seen = shareId && trips.find(trip => trip.importedShareId === shareId || list(trip.shareSource?.seen).includes(shareId));
    if (seen) return { trip: seen, how: 'seen' };
    const candidates = trips.filter(trip => !trip.isSample && usable(trip));
    const latest = found => found.sort((a, b) => isoTime(b.shareSource?.receivedAt) - isoTime(a.shareSource?.receivedAt))[0];
    const related = latest(candidates.filter(trip => origin && originOf(trip) === origin));
    if (related) return { trip: related, how: 'origin' };
    // v2.8.6까지 받은 사본에는 원본 ID가 없다. 일정 ID가 절반 이상 겹치면 같은 여행이다.
    const theirs = spotIds(payload?.trip);
    const old = candidates.find(trip => {
      if (!trip.importedShareId || trip.shareSource) return false;
      const mine = spotIds(trip), common = [...mine].filter(id => theirs.has(id)).length;
      return common > 0 && common * 2 >= Math.min(mine.size, theirs.size);
    });
    return old ? { trip: old, how: 'spots' } : null;
  }

  // ---- 기준 ----
  const expenseCore = expense => ({ ...pick(expense, ['title', 'amount', 'curr', 'date', 'paidBy']), sharedWith: split().membersOf(expense) });
  const expenseKey = expense => JSON.stringify([text(expense.title), Number(expense.amount), expense.curr || 'KRW', expense.date || '', expense.paidBy, [...split().membersOf(expense)].sort()]);
  const sharedExpenses = trip => list(trip?.expenses).filter(expense => split().isShared(expense));
  const itemKey = item => text(item?.text || item?.title || item?.name);
  function capture(trip, brief) {
    const compact = (value, skip) => Object.fromEntries(Object.entries(value).filter(([name, item]) => !skip.includes(name) && key(item)));
    return {
      ...(brief ? { brief: true } : {}),
      ...pick(trip, [...INFO_FIELDS, ...PERIOD_FIELDS, 'cities']), title: plainTitle(trip.title),
      days: list(trip.days).map(day => ({ ...compact(day, ['spots', 'timeline']), id: day.id, spots: list(day.spots).map(spot => ({ ...compact(spot, OWN_SPOT), id: spot.id })) })),
      planBlockMeta: clone(object(trip.planBlockMeta) ? trip.planBlockMeta : {}),
      checklist: list(trip.checklist).map(itemKey).filter(Boolean),
      expenses: Object.fromEntries(sharedExpenses(trip).map(expense => [expense.id, expenseCore(expense)])),
      moments: list(trip.momentEntries).map(entry => entry?.id).filter(Boolean)
    };
  }
  const hasNotes = trip => list(trip?.days).some(day => list(day?.spots).some(spot => NOTE_FIELDS.some(name => key(spot?.[name]))));
  // 메모를 뺀 링크에는 brief가 있다. 표시가 없던 v2.8.6까지는 메모가 하나도 없으면 뺀 것으로 본다.
  const marksBrief = payload => { const found = /(\d+)\.(\d+)\.(\d+)/.exec(text(payload?.ver)); return !!found && Number(found[1]) * 10000 + Number(found[2]) * 100 + Number(found[3]) >= 20807; };
  const isBrief = payload => payload?.brief === true || (!marksBrief(payload) && !hasNotes(payload?.trip));
  function sourceFor(trip, payload, now) {
    const before = trip.shareSource || {}, shareId = text(payload.shareId), stamp = new Date(now ?? Date.now()).toISOString();
    return {
      originId: originOf(trip) !== trip.id ? originOf(trip) : payloadOrigin(payload) || trip.id,
      shareId, seen: [...new Set([...list(before.seen), text(trip.importedShareId), shareId].filter(Boolean))].slice(-SEEN_MAX),
      exportedAt: text(payload.exportedAt), receivedAt: stamp, base: capture(adapter().normalizeTrip(payload.trip), isBrief(payload))
    };
  }
  const accept = (trip, payload, { now } = {}) => ({ ...trip, shareSource: sourceFor({ ...trip, shareSource: undefined }, payload, now) });

  // ---- 견주기 ----
  const dayLabel = (day, index) => `${Number(day?.dayNum) || index + 1}일차`;
  const shortDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}` : text(date);
  const periodText = trip => { const start = shortDate(trip?.startDate), end = shortDate(trip?.endDate); return start ? end && end !== start ? `${start}–${end}` : start : '날짜 미정'; };
  function valueText(name, value) {
    if (HIDDEN_VALUE.has(name) || object(value)) return '';
    const shown = Array.isArray(value) ? value.filter(item => typeof item === 'string').join(', ') : key(value) ? String(value).trim() : '없음';
    return shown.length > 120 ? `${shown.slice(0, 119)}…` : shown;
  }
  // 같은 뜻의 칸(desc와 description, 위도와 경도)은 한 줄로 보인다.
  function details(fields, mine, theirs, labels) {
    const rows = new Map();
    for (const { name } of fields) {
      const label = labels[name] || '그 밖의 내용';
      if (!rows.has(label)) rows.set(label, { label, before: labels[name] ? valueText(name, mine?.[name]) : '', after: labels[name] ? valueText(name, theirs?.[name]) : '' });
    }
    return [...rows.values()];
  }
  function fieldChanges(names, mine, theirs, base, known) {
    return names.map(name => ({ name, verdict: decide(mine?.[name], theirs?.[name], base?.[name], typeof known === 'function' ? known(name) : known) })).filter(item => item.verdict).map(({ name, verdict }) => ({ name, conflict: verdict.conflict }));
  }
  function matchDays(mine, theirs) {
    const match = new Map(), used = new Set(), pair = (index, day) => { match.set(theirs[index].id, day); used.add(day.id); };
    theirs.forEach((day, index) => { const found = mine.find(item => item.id === day.id); if (found && !used.has(found.id)) pair(index, found); });
    // AI로 다시 짜면 하루 ID가 바뀐다. 그때는 날짜가 같은 하루를 같은 날로 본다.
    theirs.forEach((day, index) => { if (match.has(day.id) || !text(day.date)) return; const found = mine.find(item => !used.has(item.id) && item.date === day.date); if (found) pair(index, found); });
    return match;
  }
  function recordedSpots(trip) {
    const ids = new Set();
    for (const day of trip.days) for (const spot of day.spots) if (spot.completed || spot.recordId) ids.add(spot.id);
    for (const entry of [...list(trip.momentEntries), ...Object.values(trip.activityRecords || {})]) for (const id of [entry?.activityLink?.spotId, entry?.context?.spotId]) if (id) ids.add(id);
    return ids;
  }

  function compare(tripInput, payload) {
    const mine = adapter().normalizeTrip(tripInput), theirs = adapter().normalizeTrip(payload.trip);
    const source = mine.shareSource || {}, base = object(source.base) && Array.isArray(source.base.days) ? source.base : null;
    const known = !!base, brief = isBrief(payload), notesKnown = known && !base.brief;
    const edited = !known && object(payload.edited) ? payload.edited : null, touched = (group, id) => !edited || list(edited[group]).includes(id);
    const stale = isoTime(payload.exportedAt) > 0 && isoTime(payload.exportedAt) < isoTime(source.exportedAt);
    const changes = [], notices = [], recorded = recordedSpots(mine);
    const push = change => changes.push({ note: '', details: [], ...change, checked: !stale && !change.conflict });

    const days = matchDays(mine.days, theirs.days), theirDayOf = new Map([...days].map(([id, day]) => [day.id, id]));
    const baseDays = new Map(list(base?.days).map(day => [day.id, day]));
    const baseSpots = new Map(list(base?.days).flatMap(day => list(day.spots).map(spot => [spot.id, { spot, dayId: day.id }])));
    const mineSpots = new Map(mine.days.flatMap(day => day.spots.map(spot => [spot.id, { spot, dayId: day.id }])));
    const theirSpots = new Map(theirs.days.flatMap(day => day.spots.map(spot => [spot.id, { spot, dayId: day.id }])));
    const groupOf = day => ({ key: day.id, order: theirs.days.indexOf(day), label: [dayLabel(day, theirs.days.indexOf(day)), shortDate(day.date), day.city].filter(Boolean).join(' · ') });
    const tripGroup = { key: 'trip', order: -1, label: '여행 전체' };

    // 1) 날짜: 여행 기간과 하루 날짜를 한 줄로 묻는다.
    const pairs = theirs.days.filter(day => days.has(day.id)).map(day => ({ theirs: day, mine: days.get(day.id), base: baseDays.get(day.id) }));
    const datesOf = (trip, dayOf) => JSON.stringify([text(trip?.startDate), text(trip?.endDate), pairs.map(pair => text(dayOf(pair)?.date))]);
    const mineDates = datesOf(mine, pair => pair.mine), theirDates = datesOf(theirs, pair => pair.theirs), baseDates = known ? datesOf(base, pair => pair.base || pair.theirs) : '';
    if (mineDates !== theirDates && !(known && theirDates === baseDates) && (known || text(theirs.startDate)) && (!edited || edited.dates)) {
      const before = periodText(mine), after = periodText(theirs);
      push({ id: 'dates', kind: 'dates', group: tripGroup, title: '여행 날짜', conflict: known && mineDates !== baseDates, details: [before === after ? { label: '하루 날짜', before: '', after: '' } : { label: '기간', before, after }] });
    }
    // 2) 여행 정보. 받을 때 붙인 ' (공유받음)'은 이름의 차이로 보지 않는다.
    const infoOf = trip => ({ ...trip, title: plainTitle(trip?.title) }), mineInfo = infoOf(mine), theirInfo = infoOf(theirs);
    const info = !edited || edited.info ? fieldChanges(INFO_FIELDS, mineInfo, theirInfo, base, known) : [];
    if (info.length) push({ id: 'info', kind: 'info', group: tripGroup, title: '여행 정보', conflict: info.some(item => item.conflict), details: details(info, mineInfo, theirInfo, INFO_LABELS), fields: info });

    // 3) 하루 추가·삭제
    const addedDays = new Set();
    for (const day of theirs.days) {
      if (days.has(day.id)) continue;
      const before = baseDays.get(day.id);
      if (before && list(before.spots).length === day.spots.length && day.spots.every(spot => baseSpots.has(spot.id))) continue; // 내가 뺀 날이고 보낸 쪽은 고치지 않았다
      addedDays.add(day.id);
      const count = day.spots.filter(spot => statusOf(spot) !== 'removed').length;
      push({ id: `day-add:${day.id}`, kind: 'day-add', dayId: day.id, group: groupOf(day), title: `${dayLabel(day, theirs.days.indexOf(day))} 추가`, conflict: !!before, note: before ? '내가 뺀 날' : '', details: [{ label: '일정', before: '', after: `${count}개${count ? ` (${day.spots.filter(spot => statusOf(spot) !== 'removed').slice(0, 3).map(spot => spot.title).join(', ')}${count > 3 ? ' …' : ''})` : ''}` }] });
    }
    let keptDays = 0;
    const removedDays = new Set();
    for (const [index, day] of mine.days.entries()) {
      if (theirDayOf.has(day.id) || !baseDays.has(day.id)) continue;
      // 기록이 있거나 내가 넣은 일정이 있는 날은 지우자고 묻지 않는다.
      const own = day.spots.some(spot => recorded.has(spot.id) || !baseSpots.has(spot.id)) || !!adapter().getJournalEntry(mine, index) || list(mine.momentEntries).some(entry => entry?.date && entry.date === day.date);
      if (own) { keptDays++; continue; }
      removedDays.add(day.id);
      push({ id: `day-remove:${day.id}`, kind: 'day-remove', dayId: day.id, group: { key: day.id, order: 1000 + index, label: [dayLabel(day, index), shortDate(day.date), day.city].filter(Boolean).join(' · ') }, title: `${dayLabel(day, index)} 지움`, conflict: false, details: [{ label: '일정', before: `${day.spots.length}개`, after: '없음' }] });
    }

    // 4) 하루마다: 하루 정보, 일정, 순서
    let keptRecorded = 0;
    for (const day of theirs.days) {
      const target = days.get(day.id);
      if (!target) continue;
      const before = baseDays.get(day.id), group = groupOf(day);
      const names = [...new Set([...Object.keys(day), ...Object.keys(target)])].filter(name => !DAY_SKIP.includes(name));
      const fields = touched('days', day.id) ? fieldChanges(names, target, day, before, !!before) : [];
      if (fields.length) push({ id: `day:${day.id}`, kind: 'day', dayId: day.id, group, title: `${dayLabel(day, theirs.days.indexOf(day))} 정보`, conflict: fields.some(item => item.conflict), details: details(fields, target, day, { title: '하루 제목', city: '도시' }), fields });
      for (const spot of day.spots) {
        const local = mineSpots.get(spot.id), origin = baseSpots.get(spot.id);
        if (!local) {
          if (statusOf(spot) === 'removed' || !touched('spots', spot.id)) continue;
          if (origin && !fieldChanges(Object.keys(spot).filter(name => !OWN_SPOT.includes(name) && !(brief && NOTE_FIELDS.includes(name))), origin.spot, spot, origin.spot, true).length) continue; // 내가 뺀 일정이고 보낸 쪽은 고치지 않았다
          push({ id: `spot-add:${spot.id}`, kind: 'add', spotId: spot.id, dayId: day.id, group, title: spot.title, time: text(spot.time), conflict: !!origin, note: origin ? '내가 뺀 일정' : '' });
          continue;
        }
        if (!touched('spots', spot.id)) continue;
        const spotNames = [...new Set([...Object.keys(spot), ...Object.keys(local.spot)])].filter(name => !OWN_SPOT.includes(name) && !STATE_FIELDS.includes(name) && !(brief && NOTE_FIELDS.includes(name)));
        // 기준이 있는데 이 일정이 없으면 내가 넣은 일정이다. 보낸 쪽이 고쳤어도 골라 두지 않는다.
        const mineOwn = known && !origin;
        const changed = fieldChanges(spotNames, local.spot, spot, origin?.spot, name => !!origin && (notesKnown || !NOTE_FIELDS.includes(name)));
        const status = decide(statusOf(local.spot), statusOf(spot), statusOf(origin?.spot), !!origin) && (origin || edited || statusOf(spot) !== 'active') ? { conflict: !!origin && statusOf(local.spot) !== statusOf(origin.spot) } : null;
        const home = days.get(origin?.dayId)?.id || origin?.dayId, moved = decide(local.dayId, target.id, home, !!origin);
        const done = recorded.has(spot.id), state = status && statusOf(spot) !== 'active' && done ? null : status;
        if (status && !state) keptRecorded++;
        if (!changed.length && !state && !moved) continue;
        const conflict = mineOwn || done || changed.some(item => item.conflict) || !!state?.conflict || !!moved?.conflict;
        const gone = state && statusOf(spot) === 'removed', fromIndex = mine.days.findIndex(item => item.id === local.dayId);
        const rows = gone ? [] : [...(moved ? [{ label: '날짜', before: dayLabel(mine.days[fromIndex], fromIndex), after: dayLabel(target, mine.days.indexOf(target)) }] : []), ...(state ? [{ label: '상태', before: STATE_TEXT[statusOf(local.spot)], after: STATE_TEXT[statusOf(spot)] }] : []), ...details(changed, local.spot, spot, LABELS)];
        push({ id: `spot:${spot.id}`, kind: gone ? 'remove' : moved ? 'move' : 'edit', spotId: spot.id, dayId: day.id, group, title: local.spot.title, time: text(local.spot.time), conflict, note: done ? '다녀온 곳' : mineOwn ? '내가 넣은 일정' : conflict ? '나도 고친 곳' : '', details: rows, fields: gone ? [] : changed, state: !!state, moved: !gone && !!moved });
      }
      // 두 쪽에 모두 있는 일정끼리만 순서를 견준다. 넣거나 옮긴 일정은 위에서 이미 알렸다.
      const here = new Set(target.spots.map(spot => spot.id)), common = day.spots.filter(spot => here.has(spot.id) && statusOf(spot) !== 'removed').map(spot => spot.id), shared = new Set(common);
      const mineOrder = target.spots.map(spot => spot.id).filter(id => shared.has(id)), baseOrder = list(before?.spots).map(spot => spot.id).filter(id => shared.has(id));
      const orderKnown = baseOrder.length === common.length;
      if (common.length > 1 && !same(mineOrder, common) && !(orderKnown && same(common, baseOrder)) && touched('days', day.id)) {
        push({ id: `order:${day.id}`, kind: 'order', dayId: day.id, group, title: `${dayLabel(day, theirs.days.indexOf(day))} 순서`, conflict: orderKnown && !same(mineOrder, baseOrder), details: [{ label: '순서', before: '', after: common.map(id => theirSpots.get(id).spot.title).join(' → ').slice(0, 200) }] });
      }
    }
    // 보낸 쪽에 없는 일정. 기준에 있던 것만 '지웠다'로 본다.
    let ownSpots = 0, unknownSpots = 0;
    for (const [id, { spot, dayId }] of mineSpots) {
      if (theirSpots.has(id) || removedDays.has(dayId) || statusOf(spot) === 'removed') continue;
      const origin = baseSpots.get(id);
      if (!origin) { if (known) ownSpots++; else unknownSpots++; continue; }
      if (recorded.has(id)) { keptRecorded++; continue; }
      const day = mine.days.find(item => item.id === dayId), theirDay = theirs.days.find(item => item.id === theirDayOf.get(dayId));
      if (!theirDay) continue; // 지우지 않고 남긴 날의 일정
      const conflict = Object.keys({ ...spot, ...origin.spot }).some(name => !OWN_SPOT.includes(name) && !(base.brief && NOTE_FIELDS.includes(name)) && !same(spot[name], origin.spot[name])) || (days.get(origin.dayId)?.id || origin.dayId) !== day.id;
      push({ id: `spot:${id}`, kind: 'remove', spotId: id, dayId: theirDay.id, group: groupOf(theirDay), title: spot.title, time: text(spot.time), conflict, note: conflict ? '나도 고친 곳' : '', fields: [], state: true, moved: false });
    }

    // 5) 거점 카드. 카드 ID는 기기마다 다르게 붙을 수 있어 하루를 거쳐 잇는다.
    const blockOf = new Map();
    for (const pair of pairs) if (pair.theirs.planBlockId && pair.mine.planBlockId && !blockOf.has(pair.theirs.planBlockId)) blockOf.set(pair.theirs.planBlockId, pair.mine.planBlockId);
    for (const [id, meta] of Object.entries(object(theirs.planBlockMeta) ? theirs.planBlockMeta : {})) {
      const own = blockOf.get(id);
      if (!own || !object(meta) || !touched('blocks', id)) continue;
      const local = mine.planBlockMeta?.[own] || {}, fields = fieldChanges(BLOCK_FIELDS, local, meta, base?.planBlockMeta?.[id], known);
      if (fields.length) push({ id: `block:${id}`, kind: 'block', blockId: id, ownBlockId: own, group: tripGroup, title: `거점 카드 ‘${text(meta.title) || text(meta.place) || text(local.title) || text(local.place) || '이름 없음'}’`, conflict: fields.some(item => item.conflict), details: details(fields, local, meta, BLOCK_LABELS), fields });
    }
    // 6) 준비물은 더하기만 한다. 내 체크와 내가 뺀 준비물은 그대로 둔다.
    const have = new Set(list(mine.checklist).map(itemKey)), dropped = new Set(list(base?.checklist));
    const items = list(theirs.checklist).filter(item => itemKey(item) && !have.has(itemKey(item)) && !dropped.has(itemKey(item)));
    if (items.length) push({ id: 'checklist', kind: 'checklist', group: tripGroup, title: `준비물 ${items.length}개 추가`, conflict: false, details: [{ label: '준비물', before: '', after: `${items.slice(0, 5).map(itemKey).join(', ')}${items.length > 5 ? ' …' : ''}` }], items: items.map(itemKey) });

    // 7) 함께 쓴 지출. 나누지 않은 지출은 보낸 사람의 것이라 넣지 않는다.
    const joined = split().mergePeople(split().people(mine), split().people(theirs)), moneyGroup = { key: 'money', order: 5000, label: '함께 쓴 지출' };
    const translate = expense => ({ ...expense, paidBy: joined.idOf(expense.paidBy), sharedWith: split().membersOf(expense).map(joined.idOf) });
    const view = { ...mine, splitPeople: joined.people }, expenseText = expense => [split().money(expense.curr || 'KRW', Number(expense.amount) || 0), split().summaryText(view, expense)].filter(Boolean).join(' · ');
    const theirExpenses = sharedExpenses(theirs), baseExpenses = object(base?.expenses) ? base.expenses : {};
    for (const raw of theirExpenses) {
      const expense = translate(raw), local = list(mine.expenses).find(item => item.id === raw.id), before = baseExpenses[raw.id];
      if (before && expenseKey(before) === expenseKey(raw)) continue;
      if (!local) { push({ id: `expense:${raw.id}`, kind: 'expense-add', expenseId: raw.id, group: moneyGroup, title: raw.title, conflict: !!before, note: before ? '내가 지운 지출' : '', details: [{ label: '금액', before: '', after: expenseText(expense) }] }); continue; }
      const mineKey = expenseKey(local);
      if (mineKey === expenseKey(expense)) continue;
      const conflict = known && (!before || mineKey !== expenseKey(translate(before)));
      push({ id: `expense:${raw.id}`, kind: 'expense-edit', expenseId: raw.id, group: moneyGroup, title: local.title, conflict, note: conflict ? '나도 고친 지출' : '', details: [{ label: '금액', before: expenseText(local), after: expenseText(expense) }, ...(text(local.title) === text(raw.title) ? [] : [{ label: '이름', before: text(local.title), after: text(raw.title) }])] });
    }
    if (payload.scope?.finances) for (const [id, before] of Object.entries(baseExpenses)) {
      const local = list(mine.expenses).find(item => item.id === id);
      if (!local || theirExpenses.some(item => item.id === id)) continue;
      const conflict = expenseKey(local) !== expenseKey(translate(before));
      push({ id: `expense:${id}`, kind: 'expense-remove', expenseId: id, group: moneyGroup, title: local.title, conflict, note: conflict ? '나도 고친 지출' : '', details: [{ label: '금액', before: expenseText(local), after: '지움' }] });
    }
    // 8) 새 순간 기록
    const owned = new Set([...list(mine.momentEntries).map(entry => entry?.id), ...list(base?.moments)]);
    const moments = list(theirs.momentEntries).filter(entry => entry?.id && !owned.has(entry.id)), photos = moments.reduce((sum, entry) => sum + list(entry.photos).length, 0);
    if (moments.length) push({ id: 'moments', kind: 'moments', group: { key: 'moments', order: 6000, label: '기록' }, title: `순간 기록 ${moments.length}개 추가`, conflict: false, details: photos ? [{ label: '사진', before: '', after: `${photos}장` }] : [], items: moments.map(entry => entry.id) });

    if (stale) notices.push('지금 가진 판보다 먼저 보낸 계획입니다. 필요한 곳만 골라 주세요.');
    if (!known && !edited && changes.length) notices.push('처음 받은 계획이 남아 있지 않아 내가 고친 곳과 구별하지 못합니다. 바꾸고 싶지 않은 곳은 체크를 풀어 주세요.');
    if (brief && hasNotes(mine)) notices.push('설명·메모·팁이 없는 사본입니다. 내 일정에 적힌 설명과 메모는 그대로 둡니다.');
    if (ownSpots) notices.push(`내가 넣은 일정 ${ownSpots}개는 그대로 둡니다.`);
    if (unknownSpots) notices.push(`받은 계획에 없는 일정 ${unknownSpots}개는 지우지 않고 그대로 둡니다.`);
    if (keptRecorded) notices.push(`보낸 쪽에서 뺐지만 다녀왔거나 기록이 있는 일정 ${keptRecorded}개는 그대로 둡니다.`);
    if (keptDays) notices.push(`보낸 쪽에서 뺐지만 기록이나 내 일정이 있는 날 ${keptDays}일은 그대로 둡니다.`);
    const personal = list(theirs.expenses).length - theirExpenses.length;
    if (personal) notices.push(`보낸 사람의 나누지 않은 지출 ${personal}건은 넣지 않습니다.`);
    const diaries = Object.values(theirs.journals || {}).filter(entry => text(entry?.text) || list(entry?.photos).length).length + Object.keys(theirs.activityRecords || {}).length;
    if (diaries) notices.push(`보낸 사람의 하루 회고와 일정 기록 ${diaries}편은 넣지 않습니다. 모두 보려면 따로 추가해 주세요.`);
    changes.sort((a, b) => a.group.order - b.group.order);
    return { changes, notices, known, stale };
  }

  // ---- 반영 ----
  // 받은 순서에서 앞에 있던 일정 뒤에 둔다. 없으면 뒤에 있던 일정 앞, 그것도 없으면 맨 끝이다.
  function place(spots, spot, order) {
    const at = order.indexOf(spot.id), indexOf = id => spots.findIndex(item => item.id === id);
    for (let i = at - 1; i >= 0; i--) { const found = indexOf(order[i]); if (found >= 0) { spots.splice(found + 1, 0, spot); return; } }
    for (let i = at + 1; i < order.length; i++) { const found = indexOf(order[i]); if (found >= 0) { spots.splice(found, 0, spot); return; } }
    spots.push(spot);
  }
  const setFields = (target, source, fields) => { for (const { name } of fields) { if (source[name] === undefined) delete target[name]; else target[name] = clone(source[name]); } };
  const freshSpot = spot => ({ ...without(clone(spot), OWN_SPOT.filter(name => name !== 'id' && name !== 'sourceCategory')), completed: false });

  function apply(tripInput, payload, chosen, { now } = {}) {
    const wanted = new Set(chosen), changes = compare(tripInput, payload).changes.filter(change => wanted.has(change.id));
    const trip = adapter().normalizeTrip(tripInput), theirs = adapter().normalizeTrip(payload.trip), stamp = new Date(now ?? Date.now()).toISOString();
    const days = matchDays(trip.days, theirs.days), of = kind => changes.filter(change => change.kind === kind);
    const theirDay = id => theirs.days.find(day => day.id === id), theirSpot = id => theirs.days.flatMap(day => day.spots).find(spot => spot.id === id);
    const orderIn = id => (theirDay(id)?.spots || []).map(spot => spot.id);
    const locate = id => { for (const day of trip.days) { const index = day.spots.findIndex(spot => spot.id === id); if (index >= 0) return { day, index, spot: day.spots[index] }; } return null; };

    if (of('dates').length) {
      const shifts = theirs.days.filter(day => days.has(day.id)).map(day => { const from = Date.parse(days.get(day.id).date), to = Date.parse(day.date); return Number.isFinite(from) && Number.isFinite(to) ? Math.round((to - from) / 86400000) : null; });
      const shift = shifts.length && shifts.every(value => value === shifts[0]) ? shifts[0] : null, matched = new Set([...days.values()].map(day => day.id));
      for (const name of PERIOD_FIELDS) { if (theirs[name] === undefined) delete trip[name]; else trip[name] = clone(theirs[name]); }
      delete trip.dateMismatchKept;
      for (const day of theirs.days) if (days.has(day.id) && text(day.date)) days.get(day.id).date = day.date;
      // 보낸 쪽에 없는 날은 모두 같은 날수만큼 옮겼을 때만 따라 옮긴다.
      if (shift) for (const day of trip.days) if (!matched.has(day.id) && Number.isFinite(Date.parse(day.date))) day.date = new Date(Date.parse(`${day.date}T00:00:00Z`) + shift * 86400000).toISOString().slice(0, 10);
      for (const [id, meta] of Object.entries(theirs.planBlockMeta || {})) {
        const pair = theirs.days.find(day => day.planBlockId === id && days.has(day.id)), own = pair && trip.planBlockMeta?.[days.get(pair.id).planBlockId];
        if (own) for (const name of ['startDate', 'endDate']) if (text(meta?.[name])) own[name] = meta[name];
      }
    }
    for (const change of of('info')) {
      const suffix = text(trip.title).endsWith(IMPORT_SUFFIX.trim()) ? IMPORT_SUFFIX : '';
      setFields(trip, { ...theirs, title: `${plainTitle(theirs.title)}${suffix}` }, change.fields);
    }
    for (const change of of('day-add')) {
      const day = theirDay(change.dayId), added = { ...clone(day), spots: day.spots.map(spot => {
        const found = locate(spot.id);
        if (found) return found.day.spots.splice(found.index, 1)[0]; // 다른 날에 있던 일정을 새 날로 옮긴 것이다
        return statusOf(spot) === 'removed' ? null : freshSpot(spot);
      }).filter(Boolean) };
      const before = theirs.days.slice(0, theirs.days.indexOf(day)).reverse().map(item => days.get(item.id)?.id || item.id).find(id => trip.days.some(item => item.id === id));
      trip.days.splice(before ? trip.days.findIndex(item => item.id === before) + 1 : 0, 0, added);
      if (day.planBlockId && theirs.planBlockMeta?.[day.planBlockId] && !trip.planBlockMeta?.[day.planBlockId]) trip.planBlockMeta = { ...(trip.planBlockMeta || {}), [day.planBlockId]: clone(theirs.planBlockMeta[day.planBlockId]) };
      days.set(day.id, added);
    }
    for (const change of of('day')) setFields(days.get(change.dayId), theirDay(change.dayId), change.fields);
    for (const change of [...of('edit'), ...of('move'), ...of('remove')]) {
      const found = locate(change.spotId), source = theirSpot(change.spotId);
      if (!found) continue;
      if (source) setFields(found.spot, source, change.fields);
      if (change.state) {
        for (const name of STATE_FIELDS) { if (source?.[name] === undefined) delete found.spot[name]; else found.spot[name] = clone(source[name]); }
        if (change.kind === 'remove') Object.assign(found.spot, { removed: true, removedAt: text(source?.removedAt) || stamp });
      }
      if (change.moved) { found.day.spots.splice(found.index, 1); place(days.get(change.dayId).spots, found.spot, orderIn(change.dayId)); }
    }
    for (const change of of('add')) place(days.get(change.dayId).spots, freshSpot(theirSpot(change.spotId)), orderIn(change.dayId));
    for (const change of of('order')) {
      const day = days.get(change.dayId), here = new Map(day.spots.map(spot => [spot.id, spot])), sequence = orderIn(change.dayId).filter(id => here.has(id)), moving = new Set(sequence);
      let next = 0;
      day.spots = day.spots.map(spot => moving.has(spot.id) ? here.get(sequence[next++]) : spot);
    }
    for (const change of of('day-remove')) {
      // 다른 날로 옮긴 일정을 반영하지 않기로 했어도 날과 함께 지우지 않는다.
      for (const spot of trip.days.find(day => day.id === change.dayId)?.spots || []) { const home = theirs.days.find(day => day.spots.some(item => item.id === spot.id)); if (home && days.has(home.id)) place(days.get(home.id).spots, spot, orderIn(home.id)); }
      trip.days = trip.days.filter(day => day.id !== change.dayId);
    }
    if (of('day-add').length || of('day-remove').length) {
      if (trip.days.every(day => /^\d{4}-\d{2}-\d{2}$/.test(day.date || ''))) trip.days.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
      trip.days.forEach((day, index) => { day.dayNum = index + 1; });
    }
    for (const change of of('block')) {
      trip.planBlockMeta = trip.planBlockMeta || {};
      trip.planBlockMeta[change.ownBlockId] = trip.planBlockMeta[change.ownBlockId] || {};
      setFields(trip.planBlockMeta[change.ownBlockId], theirs.planBlockMeta[change.blockId], change.fields);
    }
    for (const change of of('checklist')) trip.checklist = [...list(trip.checklist), ...list(theirs.checklist).filter(item => change.items.includes(itemKey(item))).map(item => ({ ...clone(item), checked: false }))];

    const money = changes.filter(change => change.kind.startsWith('expense-'));
    if (money.length) {
      const joined = split().mergePeople(split().people(trip), split().people(theirs));
      trip.splitPeople = joined.people;
      trip.expenses = list(trip.expenses);
      for (const change of money) {
        const index = trip.expenses.findIndex(expense => expense.id === change.expenseId), source = list(theirs.expenses).find(expense => expense.id === change.expenseId);
        if (change.kind === 'expense-remove') { if (index >= 0) trip.expenses.splice(index, 1); continue; }
        const shared = { ...pick(source, EXPENSE_FIELDS), paidBy: joined.idOf(source.paidBy), sharedWith: split().membersOf(source).map(joined.idOf) };
        if (index >= 0) trip.expenses[index] = { ...trip.expenses[index], ...shared };
        // 보낸 사람의 지갑 이름은 이 기기에서 뜻이 없다. 내가 낸 지출이라도 어느 지갑에서 나갔는지 모르므로 잔액에서 빼지 않는다.
        else trip.expenses.unshift({ ...without(clone(source), ['walletCurr', 'expensePhotoArchive']), ...shared, paymentSource: 'none' });
      }
      trip.activeCurrencies = [...new Set([...list(trip.activeCurrencies), ...money.map(change => trip.expenses.find(expense => expense.id === change.expenseId)?.curr).filter(Boolean)])];
    }
    for (const change of of('moments')) {
      const added = list(theirs.momentEntries).filter(entry => change.items.includes(entry.id)).map(entry => {
        const copy = without(clone(entry), ['mediaIds', 'dayIndex']), dayIndex = trip.days.findIndex(day => day.date === entry.date);
        return dayIndex >= 0 ? { ...copy, dayIndex } : copy;
      });
      trip.momentEntries = [...list(trip.momentEntries), ...added];
    }
    // 도시 목록은 하루의 도시를 따라간다. 내가 고치지 않았을 때만 받은 목록으로 바꾼다.
    const base = trip.shareSource?.base;
    if (changes.length && base && same(trip.cities, base.cities)) trip.cities = clone(theirs.cities);
    if (changes.some(change => !change.kind.startsWith('expense-') && change.kind !== 'moments' && change.kind !== 'checklist')) trip.planRevision = (Number.isSafeInteger(trip.planRevision) && trip.planRevision >= 0 ? trip.planRevision : 0) + 1;
    if (text(payload.shareId)) trip.importedShareId = text(payload.shareId);
    trip.shareSource = sourceFor({ ...trip, importedShareId: tripInput.importedShareId }, payload, now);
    return adapter().normalizeTrip(trip);
  }

  /* 받은 사본을 다시 보낼 때 함께 적을 값. 처음 만든 사람은 기준이 없으므로 내가 고친 곳을 알려 준다. */
  function trail(trip) {
    const origin = originOf(trip), base = trip?.shareSource?.base;
    if (!origin || origin === trip.id) return {};
    if (!object(base) || !Array.isArray(base.days)) return { originId: origin };
    const { changes } = compare({ ...clone(base), id: trip.id, title: base.title || trip.title, checklist: [], expenses: [], momentEntries: [], shareSource: { originId: origin, base } }, { ver: '2.8.7', trip: { ...trip, expenses: [], momentEntries: [], journals: {}, activityRecords: {}, checklist: [] } });
    const ids = (kinds, name) => [...new Set(changes.filter(change => kinds.includes(change.kind)).map(change => change[name]))];
    const edited = { spots: ids(['add', 'edit', 'move', 'remove'], 'spotId'), days: ids(['day', 'order'], 'dayId'), blocks: ids(['block'], 'blockId'), dates: changes.some(change => change.kind === 'dates'), info: changes.some(change => change.kind === 'info') };
    return { originId: origin, edited: Object.fromEntries(Object.entries(edited).filter(([, value]) => value === true || value.length)) };
  }

  const api = Object.freeze({ find, compare, apply, accept, trail, originOf });
  T.TripUpdate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
