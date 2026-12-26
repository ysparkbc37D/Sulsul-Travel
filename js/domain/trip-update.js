/* 같은 여행의 새 판을 알아보고 바뀐 곳만 반영한다 (v2.8.7, 기준은 v2.8.8부터 domain/share-base.js, SulsulTravel.TripUpdate). DOM과 저장소에 의존하지 않는다.
 * 받은 여행에는 shareSource를 둔다: originId(처음 만든 여행의 ID), shareId·seen(받은 사본 번호), exportedAt·receivedAt(마지막에 받은 사본), bases(보낸 사람마다 마지막에 받은 계획).
 *   find(trips, payload)     받은 사본과 같은 여행을 찾는다. {trip, how:'seen'|'origin'|'spots'} 또는 null
 *   compare(trip, payload)   칸마다 내 것·받은 것·기준을 견준다. {changes, notices, known, stale, previous}
 *   apply(trip, payload, ids) 고른 변경만 반영한 새 여행을 돌려준다. 받은 여행과 내 여행은 고치지 않는다.
 *   accept(trip, payload)    처음 받은 여행에 shareSource를 붙인다.
 * 미리 골라 두는 것(checked)은 보낸 쪽이 바꾼 것이 확실하고 나는 고치지 않은 곳뿐이다. 근거가 없으면 보여 주기만 한다.
 * 내 기록·사진·완료 표시·준비물 체크·예산, 지출의 분류·메모·영수증은 건드리지 않는다.
 * 설계와 까닭: docs/companion-plan-design-v2.8.7-2026-12-25.md, 기준을 나눈 까닭: docs/app-review-v2.8.7-2026-12-25.md §2 */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const node = (name, file) => root.SulsulTravel[name] || (typeof require === 'function' ? require(file) : null);
  const adapter = () => node('TripAdapter', './trip-adapter.js'), split = () => node('ExpenseSplit', './expense-split.js'), baseline = () => node('ShareBase', './share-base.js');
  const SEEN_MAX = 20, IMPORT_SUFFIX = ' (공유받음)', ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const UNSURE = '확인이 필요한 곳', KEPT = '보낸 쪽이 반영하지 않은 곳';
  const LABELS = {
    title: '이름', name: '이름', time: '시각', desc: '설명', description: '설명', memo: '메모', tip: '팁', cost: '예상 비용', currency: '통화', curr: '통화', cat: '분류', category: '분류', city: '도시', country: '나라',
    lat: '위치', lng: '위치', latitude: '위치', longitude: '위치', location: '장소', address: '주소', placeId: '위치', url: '주소', bookingUrl: '예약 주소', durationMinutes: '머무는 시간', fixed: '시각 고정', isDraft: '초안 표시'
  };
  const INFO_LABELS = { title: '여행 이름', subtitle: '소개', arrivalTime: '도착 시각', departureTime: '출발 시각', timeZone: '시간대', countries: '나라', concepts: '여행 스타일', coverEmoji: '표지', hubAllocations: '거점별 날짜' };
  const BLOCK_LABELS = { place: '거점', title: '카드 제목', lodging: '숙소', priorities: '우선 경험', notes: '메모', status: '상태' };
  const HIDDEN_VALUE = new Set(['lat', 'lng', 'latitude', 'longitude', 'placeId', 'hubAllocations', 'status', 'isDraft', 'cat', 'category', 'fixed']);
  const STATE_TEXT = { active: '예정', removed: '지움', deferred: '나중에 갈 곳', skipped: '취소' };

  const EXPENSE_LABELS = { title: '이름', amount: '금액', curr: '금액', date: '날짜', paidBy: '나누기', sharedWith: '나누기' };

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const pick = (value, keys) => Object.fromEntries(keys.filter(key => value?.[key] !== undefined).map(key => [key, clone(value[key])]));
  const without = (value, keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
  const isoTime = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
  const addDays = (date, count) => new Date(Date.parse(`${date}T00:00:00Z`) + count * 86400000).toISOString().slice(0, 10);
  const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

  // ---- 같은 여행 찾기 ----
  const spotIds = trip => new Set(list(trip?.days).flatMap(day => list(day?.spots).map(spot => spot?.id)).filter(Boolean));
  function find(trips, payload, { usable = () => true } = {}) {
    const shareId = text(payload?.shareId), origin = baseline().payloadOrigin(payload);
    const seen = shareId && trips.find(trip => trip.importedShareId === shareId || list(trip.shareSource?.seen).includes(shareId));
    if (seen) return { trip: seen, how: 'seen' };
    const candidates = trips.filter(trip => !trip.isSample && usable(trip));
    const latest = found => found.sort((a, b) => isoTime(b.shareSource?.receivedAt) - isoTime(a.shareSource?.receivedAt))[0];
    const related = latest(candidates.filter(trip => origin && baseline().originOf(trip) === origin));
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

  // ---- 받은 사본 기억하기 ----
  function sourceFor(trip, payload, now, { self = false, kept = [] } = {}) {
    const { originOf, payloadOrigin, remember, basesOf } = baseline(), before = trip.shareSource || {}, shareId = text(payload.shareId), stamp = new Date(now ?? Date.now()).toISOString();
    return {
      originId: originOf(trip) !== trip.id ? originOf(trip) : payloadOrigin(payload) || trip.id,
      shareId, seen: [...new Set([...list(before.seen), text(trip.importedShareId), shareId].filter(Boolean))].slice(-SEEN_MAX),
      exportedAt: text(payload.exportedAt), receivedAt: stamp, bases: self ? basesOf(trip.shareSource) : remember(trip.shareSource, payload, stamp, kept)
    };
  }
  const accept = (trip, payload, { now } = {}) => ({ ...trip, shareSource: sourceFor({ ...trip, shareSource: undefined }, payload, now) });

  // ---- 견주기 ----
  const dayLabel = (day, index) => `${Number(day?.dayNum) || index + 1}일차`;
  const shortDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}` : text(date);
  const periodText = trip => { const start = shortDate(trip?.startDate), end = shortDate(trip?.endDate); return start ? end && end !== start ? `${start}–${end}` : start : '날짜 미정'; };
  function valueText(name, value) {
    if (HIDDEN_VALUE.has(name) || object(value)) return '';
    const shown = Array.isArray(value) ? value.filter(item => typeof item === 'string').join(', ') : baseline().key(value) ? String(value).trim() : '없음';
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
  function recordedSpots(trip) {
    const ids = new Set();
    for (const day of trip.days) for (const spot of day.spots) if (spot.completed || spot.recordId) ids.add(spot.id);
    for (const entry of [...list(trip.momentEntries), ...Object.values(trip.activityRecords || {})]) for (const id of [entry?.activityLink?.spotId, entry?.context?.spotId]) if (id) ids.add(id);
    return ids;
  }
  /* 더한 하루가 내 여행에서 들어갈 날짜. 가까운 같은 날이 내 여행에서 며칠 옮겨져 있는지 보고 그만큼 옮긴다.
   * 내 여행이 날짜 미정이면 빈 글이다. */
  function landingDate(days, theirDays, day) {
    if (!ISO_DATE.test(day.date || '')) return '';
    const at = theirDays.indexOf(day), near = [...theirDays.slice(0, at).reverse(), ...theirDays.slice(at + 1)].find(item => days.has(item.id) && ISO_DATE.test(item.date || ''));
    if (!near) return day.date;
    const mine = days.get(near.id).date;
    return ISO_DATE.test(mine || '') ? addDays(day.date, daysBetween(near.date, mine)) : '';
  }
  const walletOf = expense => expense.paymentSource !== 'none' && !!text(expense.walletCurr);

  function compare(tripInput, payload) {
    const { NOTE_FIELDS, BLOCK_NOTES, BLOCK_FIELDS, INFO_FIELDS, EXPENSE_FIELDS, same, mark, statusOf, plainTitle, itemKey, sharedExpenses, expenseCore, spotFields, dayFields, hasNotes, isBrief, matchDays } = baseline();
    const mine = adapter().normalizeTrip(tripInput), theirs = adapter().normalizeTrip(payload.trip);
    const ctx = baseline().context(mine, payload), { base, stale, self, settled, record, noteOf, judge, isKept } = ctx, brief = isBrief(payload);
    const knowsNotes = entity => !!base && !base.brief && !entity?.['@brief'];
    const changes = [], notices = [], recorded = recordedSpots(mine);
    // keeps: 이 변경을 고르지 않으면 '반영하지 않고 둔 값'으로 적어 둘 칸들. 내가 고친 칸은 내 수정이므로 넣지 않는다.
    const push = change => changes.push({ note: '', details: [], conflict: false, keeps: [], ...change, ...(change.sure === false && !change.conflict && !change.note ? { note: UNSURE } : {}), checked: !stale && !self && !change.conflict && change.sure !== false });
    // 칸마다 판정해 새 소식만 남긴다. has(name)은 기준이 그 칸을 아는지다.
    const part = (id, name, options) => { const verdict = judge({ note: noteOf(options.group === 'info' ? ctx.trail?.info : record(options.group, id), name), ...options }); return verdict && { name, ...verdict, keep: verdict.conflict ? null : [options.group, id, name, mark(options.proof ?? options.mine)] }; };
    const fieldChanges = (group, id, names, now, next, before, has) => names.map(name => part(id, name, { group, mine: now?.[name], theirs: next?.[name], before: before?.[name], has: has(name) })).filter(Boolean);
    const keepsOf = parts => parts.map(item => item.keep).filter(Boolean), keptNote = parts => parts.some(item => item.kept) && parts.every(item => item.kept || !item.conflict) ? KEPT : '';
    const conflicted = fields => fields.some(item => item.conflict), certain = fields => fields.every(item => item.sure);

    const days = matchDays(mine.days, theirs.days), theirDayOf = new Map([...days].map(([id, day]) => [day.id, id]));
    const baseDays = new Map(list(base?.days).map(day => [day.id, day]));
    const spotsOf = trip => new Map(list(trip?.days).flatMap(day => list(day.spots).map(spot => [spot.id, { spot, dayId: day.id }])));
    const baseSpots = spotsOf(base), mineSpots = spotsOf(mine), theirSpots = spotsOf(theirs);
    const wentAway = (group, id) => !!record(group, id)?.['@gone'], isNew = (group, id) => !!record(group, id)?.['@new'] || !!record(group, id)?.['@any'];
    const tripGroup = { key: 'trip', order: -1, label: '여행 전체' };

    // 1) 날짜: 여행 기간과 하루 날짜를 한 줄로 묻는다.
    const pairs = theirs.days.filter(day => days.has(day.id)).map(day => ({ theirs: day, mine: days.get(day.id), base: baseDays.get(day.id) }));
    const datesOf = (trip, dayOf) => JSON.stringify([text(trip?.startDate), text(trip?.endDate), pairs.map(pair => text(dayOf(pair)?.date))]);
    const dates = base || text(theirs.startDate) ? part('trip', 'dates', { group: 'dates', note: ctx.trail?.dates, mine: datesOf(mine, pair => pair.mine), theirs: datesOf(theirs, pair => pair.theirs), has: !!base, before: base ? datesOf(base, pair => pair.base || pair.theirs) : '', proof: baseline().datesOf(mine) }) : null;
    if (dates) {
      const before = periodText(mine), after = periodText(theirs);
      push({ id: 'dates', kind: 'dates', group: tripGroup, title: '여행 날짜', conflict: dates.conflict, sure: dates.sure, note: keptNote([dates]), keeps: keepsOf([dates]), details: [before === after ? { label: '하루 날짜', before: '', after: '' } : { label: '기간', before, after }] });
    }
    const datesFollow = !!changes[0]?.checked;
    // 하루의 날짜는 반영한 뒤 내 여행에서 보일 날짜로 적는다. 보낸 쪽 날짜로 적으면 내 날짜를 옮긴 여행에서 다른 날처럼 읽힌다.
    const dateShown = day => { const own = days.get(day.id); return datesFollow ? day.date : own ? own.date : landingDate(days, theirs.days, day); };
    const groupOf = day => ({ key: day.id, order: theirs.days.indexOf(day), label: [dayLabel(day, theirs.days.indexOf(day)), shortDate(dateShown(day)), day.city].filter(Boolean).join(' · ') });

    // 2) 여행 정보. 받을 때 붙인 ' (공유받음)'은 이름의 차이로 보지 않는다.
    const infoOf = trip => ({ ...trip, title: plainTitle(trip?.title) }), mineInfo = infoOf(mine), theirInfo = infoOf(theirs);
    const info = fieldChanges('info', 'trip', INFO_FIELDS, mineInfo, theirInfo, base, () => !!base);
    if (info.length) push({ id: 'info', kind: 'info', group: tripGroup, title: '여행 정보', conflict: conflicted(info), sure: certain(info), note: keptNote(info), keeps: keepsOf(info), details: details(info, mineInfo, theirInfo, INFO_LABELS), fields: info });

    // 3) 하루 추가·삭제
    const addedDays = new Set();
    for (const day of theirs.days) {
      if (days.has(day.id)) continue;
      const before = baseDays.get(day.id), freshSpots = day.spots.some(spot => isNew('spots', spot.id));
      if (settled('days') && !record('days', day.id) && !freshSpots) continue; // 내가 예전에 보낸 날을 그대로 갖고 있다
      if (before && list(before.spots).length === day.spots.length && day.spots.every(spot => baseSpots.has(spot.id))) continue; // 내가 뺀 날이고 보낸 쪽은 고치지 않았다
      addedDays.add(day.id);
      const passed = isKept(record('days', day.id)?.['@new']), dropped = passed || !!before || (settled('days') && !isNew('days', day.id)), kept = day.spots.filter(spot => statusOf(spot) !== 'removed'), date = landingDate(days, theirs.days, day);
      push({ id: `day-add:${day.id}`, kind: 'day-add', dayId: day.id, group: groupOf(day), title: `${dayLabel(day, theirs.days.indexOf(day))} 추가`, conflict: dropped, note: passed ? KEPT : dropped ? '내가 뺀 날' : '', keeps: [['days', day.id, '@gone', '-']], details: [{ label: '일정', before: '', after: `${kept.length}개${kept.length ? ` (${kept.slice(0, 3).map(spot => spot.title).join(', ')}${kept.length > 3 ? ' …' : ''})` : ''}` },
        ...(datesFollow || !date || date === day.date ? [] : [{ label: '날짜', before: '', after: `${shortDate(date)} (내 여행 날짜에 맞춤)` }])] });
    }
    let keptDays = 0;
    const removedDays = new Set();
    for (const [index, day] of mine.days.entries()) {
      if (theirDayOf.has(day.id)) continue;
      const known = baseDays.has(day.id), gone = wentAway('days', day.id);
      if (!known && !gone || (settled('days') && !gone)) continue;
      // 기록이 있거나 내가 넣은 일정이 있는 날은 지우자고 묻지 않는다.
      const own = day.spots.some(spot => recorded.has(spot.id) || !(baseSpots.has(spot.id) || wentAway('spots', spot.id))) || !!adapter().getJournalEntry(mine, index) || list(mine.momentEntries).some(entry => entry?.date && entry.date === day.date);
      if (own) { keptDays++; continue; }
      removedDays.add(day.id);
      push({ id: `day-remove:${day.id}`, kind: 'day-remove', dayId: day.id, group: { key: day.id, order: 1000 + index, label: [dayLabel(day, index), shortDate(day.date), day.city].filter(Boolean).join(' · ') }, title: `${dayLabel(day, index)} 지움`, conflict: isKept(record('days', day.id)?.['@gone']), sure: ctx.sure && known, note: isKept(record('days', day.id)?.['@gone']) ? KEPT : '', keeps: [['days', day.id, '@new', '-']], details: [{ label: '일정', before: `${day.spots.length}개`, after: '없음' }] });
    }

    // 4) 하루마다: 하루 정보, 일정, 순서
    let keptRecorded = 0;
    const home = dayId => days.get(dayId)?.id || dayId;
    // 내가 그 일정의 칸을 고치거나 다른 날로 옮겼는가
    const editedByMe = (local, origin) => spotFields(local.spot, origin.spot).some(name => (knowsNotes(origin.spot) || !NOTE_FIELDS.includes(name)) && !same(local.spot[name], origin.spot[name])) || home(origin.dayId) !== local.dayId;
    function spotChange(day, target, spot, group) {
      const local = mineSpots.get(spot.id), origin = baseSpots.get(spot.id), id = spot.id;
      const names = spotFields(spot, local.spot).filter(name => !(brief && NOTE_FIELDS.includes(name)));
      const changed = fieldChanges('spots', id, names, local.spot, spot, origin?.spot, name => !!origin && (knowsNotes(origin.spot) || !NOTE_FIELDS.includes(name)));
      const states = [statusOf(local.spot), statusOf(spot)], stateNote = noteOf(record('spots', id), '@state');
      const status = origin || stateNote !== undefined || states[1] !== 'active' ? part(id, '@state', { group: 'spots', mine: states[0], theirs: states[1], before: statusOf(origin?.spot), has: !!origin }) : null;
      const moved = target ? part(id, '@day', { group: 'spots', mine: local.dayId, theirs: target.id, before: home(origin?.dayId), has: !!origin }) : null;
      const done = recorded.has(spot.id), state = status && states[1] !== 'active' && done ? null : status;
      if (status && !state) keptRecorded++;
      if (!changed.length && !state && !moved) return;
      const gone = !!state && states[1] === 'removed', parts = [...changed, state, moved].filter(Boolean);
      // 기준이 있는데 이 일정이 없으면 내가 넣은 일정이다. 보낸 쪽이 고쳤어도 골라 두지 않는다.
      const mineOwn = ctx.sure && !origin && !certain(parts), conflict = mineOwn || done || conflicted(parts) || (gone && !!origin && editedByMe(local, origin));
      const fromIndex = mine.days.findIndex(item => item.id === local.dayId);
      const rows = gone ? [] : [...(moved ? [{ label: '날짜', before: dayLabel(mine.days[fromIndex], fromIndex), after: dayLabel(target, mine.days.indexOf(target)) }] : []), ...(state ? [{ label: '상태', before: STATE_TEXT[states[0]], after: STATE_TEXT[states[1]] }] : []), ...details(changed, local.spot, spot, LABELS)];
      push({ id: `spot:${spot.id}`, kind: gone ? 'remove' : moved ? 'move' : 'edit', spotId: spot.id, dayId: day.id, group, title: local.spot.title, time: text(local.spot.time), conflict, sure: gone ? ctx.sure && !!origin : certain(parts), note: done ? '다녀온 곳' : mineOwn ? '내가 넣은 일정' : keptNote(parts) || (conflict ? '나도 고친 곳' : ''), keeps: keepsOf(parts), details: rows, fields: gone ? [] : changed, state: !!state, moved: !gone && !!moved });
    }
    for (const day of theirs.days) {
      const target = days.get(day.id), group = groupOf(day);
      // 새로 더한 날로 옮긴 일정은 날과 함께 온다. 그 일정의 바뀐 칸은 따로 보인다.
      if (!target) { if (addedDays.has(day.id)) for (const spot of day.spots) if (mineSpots.has(spot.id)) spotChange(day, null, spot, group); continue; }
      const before = baseDays.get(day.id);
      const fields = fieldChanges('days', day.id, dayFields(day, target), target, day, before, () => !!before);
      if (fields.length) push({ id: `day:${day.id}`, kind: 'day', dayId: day.id, group, title: `${dayLabel(day, theirs.days.indexOf(day))} 정보`, conflict: conflicted(fields), sure: certain(fields), note: keptNote(fields), keeps: keepsOf(fields), details: details(fields, target, day, { title: '하루 제목', city: '도시' }), fields });
      for (const spot of day.spots) {
        if (mineSpots.has(spot.id)) { spotChange(day, target, spot, group); continue; }
        const origin = baseSpots.get(spot.id), added = isNew('spots', spot.id);
        if (statusOf(spot) === 'removed' || (settled('spots') && !record('spots', spot.id))) continue;
        if (origin && !spotFields(spot).some(name => !(NOTE_FIELDS.includes(name) && (brief || !knowsNotes(origin.spot))) && !same(spot[name], origin.spot[name]))) continue; // 내가 뺀 일정이고 보낸 쪽은 고치지 않았다
        const passed = isKept(record('spots', spot.id)?.['@new']), dropped = passed || !!origin || (settled('spots') && !added);
        push({ id: `spot-add:${spot.id}`, kind: 'add', spotId: spot.id, dayId: day.id, group, title: spot.title, time: text(spot.time), conflict: dropped, note: passed ? KEPT : dropped ? '내가 뺀 일정' : '', keeps: [['spots', spot.id, '@gone', '-']] });
      }
      // 두 쪽에 모두 있는 일정끼리만 순서를 견준다. 넣거나 옮긴 일정은 위에서 이미 알렸다.
      const here = new Set(target.spots.map(spot => spot.id)), common = day.spots.filter(spot => here.has(spot.id) && statusOf(spot) !== 'removed').map(spot => spot.id), both = new Set(common);
      const mineOrder = target.spots.map(spot => spot.id).filter(id => both.has(id)), baseOrder = list(before?.spots).map(spot => spot.id).filter(id => both.has(id));
      const order = common.length > 1 ? part(day.id, '@order', { group: 'days', mine: mineOrder, theirs: common, before: baseOrder, has: baseOrder.length === common.length }) : null;
      if (order) push({ id: `order:${day.id}`, kind: 'order', dayId: day.id, group, title: `${dayLabel(day, theirs.days.indexOf(day))} 순서`, conflict: order.conflict, sure: order.sure, note: keptNote([order]), keeps: keepsOf([order]), details: [{ label: '순서', before: '', after: common.map(id => theirSpots.get(id).spot.title).join(' → ').slice(0, 200) }] });
    }
    // 보낸 쪽에 없는 일정. 기준에 있던 것이나 보낸 쪽이 뺐다고 적은 것만 '지웠다'로 본다.
    let ownSpots = 0, unknownSpots = 0;
    for (const [id, local] of mineSpots) {
      const { spot, dayId } = local;
      if (theirSpots.has(id) || removedDays.has(dayId) || statusOf(spot) === 'removed') continue;
      const origin = baseSpots.get(id), gone = wentAway('spots', id);
      if (!gone && (!origin || settled('spots'))) { if (ctx.sure || settled('spots')) ownSpots++; else unknownSpots++; continue; }
      if (recorded.has(id)) { keptRecorded++; continue; }
      const theirDay = theirs.days.find(item => item.id === theirDayOf.get(dayId));
      if (!theirDay) continue; // 지우지 않고 남긴 날의 일정
      const passed = isKept(record('spots', id)?.['@gone']), conflict = passed || (!!origin && editedByMe(local, origin));
      push({ id: `spot:${id}`, kind: 'remove', spotId: id, dayId: theirDay.id, group: groupOf(theirDay), title: spot.title, time: text(spot.time), conflict, sure: ctx.sure && !!origin, note: passed ? KEPT : conflict ? '나도 고친 곳' : '', keeps: [['spots', id, '@new', '-']], fields: [], state: true, moved: false });
    }

    // 5) 거점 카드. 카드 ID는 기기마다 다르게 붙을 수 있어 하루를 거쳐 잇는다.
    const blockOf = pairBlocks(pairs);
    for (const [id, meta] of Object.entries(object(theirs.planBlockMeta) ? theirs.planBlockMeta : {})) {
      const own = blockOf.get(id);
      if (!own || !object(meta)) continue;
      const local = mine.planBlockMeta?.[own] || {}, before = base?.planBlockMeta?.[id];
      const fields = fieldChanges('blocks', id, BLOCK_FIELDS.filter(name => !(brief && BLOCK_NOTES.includes(name))), local, meta, before, name => !!base && (knowsNotes(before) || !BLOCK_NOTES.includes(name)));
      if (fields.length) push({ id: `block:${id}`, kind: 'block', blockId: id, ownBlockId: own, group: tripGroup, title: `거점 카드 ‘${text(meta.title) || text(meta.place) || text(local.title) || text(local.place) || '이름 없음'}’`, conflict: conflicted(fields), sure: certain(fields), note: keptNote(fields), keeps: keepsOf(fields), details: details(fields, local, meta, BLOCK_LABELS), fields });
    }
    // 6) 준비물은 더하기만 한다. 내 체크와 내가 뺀 준비물은 그대로 둔다.
    const have = new Set(list(mine.checklist).map(itemKey)), dropped = new Set(list(base?.checklist)), newItems = new Set(list(ctx.trail?.checklist));
    const items = list(theirs.checklist).filter(item => itemKey(item) && !have.has(itemKey(item)) && !dropped.has(itemKey(item)) && (!settled('checklist') || newItems.has(mark(itemKey(item)))));
    if (items.length) push({ id: 'checklist', kind: 'checklist', group: tripGroup, title: `준비물 ${items.length}개 추가`, details: [{ label: '준비물', before: '', after: `${items.slice(0, 5).map(itemKey).join(', ')}${items.length > 5 ? ' …' : ''}` }], items: items.map(itemKey) });

    // 7) 함께 쓴 지출. 나누지 않은 지출은 보낸 사람의 것이라 넣지 않는다.
    const joined = split().mergePeople(split().people(mine), split().people(theirs)), moneyGroup = { key: 'money', order: 5000, label: '함께 쓴 지출' };
    const translate = expense => ({ ...expense, paidBy: joined.idOf(expense.paidBy), sharedWith: split().membersOf(expense).map(joined.idOf) });
    const view = { ...mine, splitPeople: joined.people }, expenseText = expense => [split().money(expense.curr || 'KRW', Number(expense.amount) || 0), split().summaryText(view, expense)].filter(Boolean).join(' · ');
    const theirExpenses = sharedExpenses(theirs), baseExpenses = base?.money && object(base.expenses) ? base.expenses : {}, sameExpense = (a, b) => same(expenseCore(a), expenseCore(b));
    const firstMoney = !sharedExpenses(mine).length;
    for (const raw of theirExpenses) {
      const expense = translate(raw), local = list(mine.expenses).find(item => item.id === raw.id), before = baseExpenses[raw.id] && translate(baseExpenses[raw.id]), listed = record('expenses', raw.id);
      if (!local) {
        if ((settled('expenses') && !listed) || (before && sameExpense(before, expense))) continue; // 내가 지운 지출이고 보낸 쪽은 고치지 않았다
        const passed = isKept(listed?.['@new']), deleted = passed || !!before || (settled('expenses') && !isNew('expenses', raw.id));
        push({ id: `expense:${raw.id}`, kind: 'expense-add', expenseId: raw.id, group: moneyGroup, title: raw.title, conflict: deleted, sure: (ctx.sure && !!base?.money) || isNew('expenses', raw.id) || firstMoney, note: passed ? KEPT : deleted ? '내가 지운 지출' : '', keeps: [['expenses', raw.id, '@gone', '-']], details: [{ label: '금액', before: '', after: expenseText(expense) }] });
        continue;
      }
      const now = expenseCore(local), next = expenseCore(expense), fields = fieldChanges('expenses', raw.id, EXPENSE_FIELDS, now, next, before && expenseCore(before), () => !!before);
      if (!fields.length) continue;
      const labels = new Set(fields.map(field => EXPENSE_LABELS[field.name])), has = name => fields.some(field => field.name === name), after = { ...local, ...pick(next, fields.map(field => field.name)) };
      push({ id: `expense:${raw.id}`, kind: 'expense-edit', expenseId: raw.id, group: moneyGroup, title: local.title, conflict: conflicted(fields), sure: certain(fields), note: keptNote(fields) || (conflicted(fields) ? '나도 고친 지출' : ''), keeps: keepsOf(fields), fields, details: [
        ...(labels.has('금액') || labels.has('나누기') ? [{ label: '금액', before: expenseText(local), after: expenseText(after) }] : []),
        ...(labels.has('이름') ? [{ label: '이름', before: now.title, after: next.title }] : []), ...(labels.has('날짜') ? [{ label: '날짜', before: shortDate(now.date), after: shortDate(next.date) }] : []),
        ...(has('curr') && walletOf(local) ? [{ label: '지갑', before: `${local.walletCurr} 지갑에서 냄`, after: '지갑 연결을 풂' }] : [])] });
    }
    if (payload.scope?.finances) for (const local of sharedExpenses(mine)) {
      const before = baseExpenses[local.id] && translate(baseExpenses[local.id]), gone = wentAway('expenses', local.id);
      if (theirExpenses.some(item => item.id === local.id) || (!before && !gone) || (settled('expenses') && !gone)) continue;
      // 내가 메모나 영수증을 붙인 지출은 함께 사라지므로 골라 두지 않는다.
      const passed = isKept(record('expenses', local.id)?.['@gone']), mineOn = !!text(local.memo) || list(local.photos).length > 0, changed = !!before && !sameExpense(local, before);
      push({ id: `expense:${local.id}`, kind: 'expense-remove', expenseId: local.id, group: moneyGroup, title: local.title, conflict: passed || changed || mineOn, sure: ctx.sure && !!before, note: passed ? KEPT : changed ? '나도 고친 지출' : mineOn ? '메모나 영수증이 있는 지출' : '', keeps: [['expenses', local.id, '@new', '-']], details: [{ label: '금액', before: expenseText(local), after: '지움' }] });
    }
    // 8) 새 순간 기록
    const owned = new Set([...list(mine.momentEntries).map(entry => entry?.id), ...list(base?.moments)]), newMoments = new Set(list(ctx.trail?.moments));
    const moments = list(theirs.momentEntries).filter(entry => entry?.id && !owned.has(entry.id) && (!settled('moments') || newMoments.has(mark(entry.id)))), photos = moments.reduce((sum, entry) => sum + list(entry.photos).length, 0);
    if (moments.length) push({ id: 'moments', kind: 'moments', group: { key: 'moments', order: 6000, label: '기록' }, title: `순간 기록 ${moments.length}개 추가`, details: photos ? [{ label: '사진', before: '', after: `${photos}장` }] : [], items: moments.map(entry => entry.id) });

    const unsure = changes.filter(change => change.note === UNSURE).length;
    if (self) notices.push('이 기기에서 보냈던 사본입니다. 지금 여행이 더 새것일 수 있어 아무것도 골라 두지 않았습니다.');
    else if (stale) notices.push('지금 가진 판보다 먼저 보낸 계획입니다. 필요한 곳만 골라 주세요.');
    else if (unsure) notices.push(`누가 나중에 고쳤는지 구별하지 못합니다. ‘${UNSURE}’ ${unsure}개는 골라 두지 않았으니 보고 골라 주세요.`);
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
    return { changes, notices, known: ctx.sure || ctx.hinted, stale, previous: ctx.previous };
  }

  // 보낸 거점 하나는 내 거점 하나에만 짝짓는다. 짝이 없으면 보낸 쪽이 새로 나눈 거점이다(v2.9.0, 도시별 날짜).
  function pairBlocks(pairs) {
    const found = new Map(), taken = new Set();
    const join = ({ theirs, mine }) => { const id = theirs.planBlockId, own = mine.planBlockId; if (id && own && !found.has(id) && !taken.has(own)) { found.set(id, own); taken.add(own); } };
    pairs.filter(pair => pair.theirs.planBlockId === pair.mine.planBlockId).forEach(join);
    pairs.forEach(join);
    return found;
  }

  /* 하루의 도시가 바뀌면 거점도 보낸 쪽을 따라 다시 묶는다. 안 그러면 하루는 '오타루'인데 거점은 '일본' 하나로 남는다.
   * 도시가 바뀐 날만 옮긴다. 내가 따로 나눠 둔 다른 거점은 그대로다. */
  function regroup(trip, theirs, days, blockOf, moved) {
    trip.planBlockMeta = object(trip.planBlockMeta) ? trip.planBlockMeta : {};
    const touched = new Set(), used = new Set([...trip.days.map(day => day.planBlockId), ...Object.keys(trip.planBlockMeta)]);
    for (const id of moved) {
      const day = days.get(id), source = theirs.days.find(item => item.id === id), their = source?.planBlockId;
      if (!day?.planBlockId || !their) continue;
      if (!blockOf.has(their)) {
        let own = their, number = 1;
        while (used.has(own)) own = `${their}_${++number}`;
        used.add(own); blockOf.set(their, own);
        if (object(theirs.planBlockMeta?.[their])) trip.planBlockMeta[own] = clone(theirs.planBlockMeta[their]);
      }
      if (day.planBlockId === blockOf.get(their)) continue;
      touched.add(day.planBlockId).add(blockOf.get(their));
      day.planBlockId = blockOf.get(their);
    }
    // 맡은 날이 달라진 거점의 기간은 하루 날짜를 따른다.
    for (const id of touched) if (object(trip.planBlockMeta[id])) { delete trip.planBlockMeta[id].startDate; delete trip.planBlockMeta[id].endDate; }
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
  const freshSpot = spot => ({ ...without(clone(spot), baseline().OWN_SPOT.filter(name => name !== 'id' && name !== 'sourceCategory')), completed: false });

  /* 함께 쓴 지출에서 바뀐 칸만 옮긴다. 분류·메모·영수증·결제 수단은 내 것이라 그대로 둔다.
   * 통화가 바뀌면 그 지갑에서 낸 돈이 아니게 되므로 지갑 연결을 푼다. 안 풀면 달러 지갑에서 원화 금액이 빠진다. */
  function editExpense(mine, theirs, names) {
    const next = { ...mine, ...pick(theirs, names) }, money = names.includes('amount') || names.includes('curr');
    if (money) { if (theirs.krw === undefined) delete next.krw; else next.krw = theirs.krw; }
    if (names.includes('date') && text(theirs.time)) next.time = theirs.time;
    if (!names.includes('curr')) return next;
    return { ...without(next, ['walletCurr']), paymentSource: 'none' };
  }

  function apply(tripInput, payload, chosen, { now } = {}) {
    const { PERIOD_FIELDS, STATE_FIELDS, statusOf, plainTitle, itemKey, matchDays, same } = baseline();
    const wanted = new Set(chosen), found = compare(tripInput, payload).changes, changes = found.filter(change => wanted.has(change.id));
    const kept = found.filter(change => !wanted.has(change.id)).flatMap(change => change.keeps);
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
      const day = theirDay(change.dayId), date = landingDate(days, theirs.days, day), added = { ...clone(day), date, spots: day.spots.map(spot => {
        const found = locate(spot.id);
        if (found) return found.day.spots.splice(found.index, 1)[0]; // 다른 날에 있던 일정을 새 날로 옮긴 것이다
        return statusOf(spot) === 'removed' ? null : freshSpot(spot);
      }).filter(Boolean) };
      const before = theirs.days.slice(0, theirs.days.indexOf(day)).reverse().map(item => days.get(item.id)?.id || item.id).find(id => trip.days.some(item => item.id === id));
      trip.days.splice(before ? trip.days.findIndex(item => item.id === before) + 1 : 0, 0, added);
      if (day.planBlockId && theirs.planBlockMeta?.[day.planBlockId] && !trip.planBlockMeta?.[day.planBlockId]) trip.planBlockMeta = { ...(trip.planBlockMeta || {}), [day.planBlockId]: clone(theirs.planBlockMeta[day.planBlockId]) };
      days.set(day.id, added);
      if (date && !of('dates').length && ISO_DATE.test(trip.startDate || '') && ISO_DATE.test(trip.endDate || '')) {
        if (date > trip.endDate) trip.endDate = date;
        if (date < trip.startDate) trip.startDate = date;
        if (trip.durationDays) trip.durationDays = daysBetween(trip.startDate, trip.endDate) + 1;
      }
    }
    const blockOf = pairBlocks(theirs.days.filter(day => days.has(day.id)).map(day => ({ theirs: day, mine: days.get(day.id) })));
    for (const change of of('day')) setFields(days.get(change.dayId), theirDay(change.dayId), change.fields);
    regroup(trip, theirs, days, blockOf, of('day').filter(change => change.fields.some(field => field.name === 'city' || field.name === 'blockPlace')).map(change => change.dayId));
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
      if (trip.days.every(day => ISO_DATE.test(day.date || ''))) trip.days.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
      trip.days.forEach((day, index) => { day.dayNum = index + 1; if (!ISO_DATE.test(day.date || '')) day.date = `Day ${index + 1}`; });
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
        const people = { paidBy: joined.idOf(source.paidBy), sharedWith: split().membersOf(source).map(joined.idOf) };
        if (index >= 0) { trip.expenses[index] = editExpense(trip.expenses[index], { ...source, ...people }, change.fields.map(field => field.name)); continue; }
        // 보낸 사람의 지갑 이름은 이 기기에서 뜻이 없다. 내가 낸 지출이라도 어느 지갑에서 나갔는지 모르므로 잔액에서 빼지 않는다.
        trip.expenses.unshift({ ...without(clone(source), ['walletCurr', 'expensePhotoArchive']), ...people, paymentSource: 'none' });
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
    const base = baseline().context(trip, payload).base;
    if (changes.length && base && same(trip.cities, base.cities)) trip.cities = clone(theirs.cities);
    // 보낸 사람이 지도에 정해 둔 도시 위치도 받는다. 내가 정한 위치가 먼저다.
    if (changes.length && theirs.placePins) trip.placePins = { ...clone(theirs.placePins), ...(trip.placePins || {}) };
    if (changes.some(change => !change.kind.startsWith('expense-') && change.kind !== 'moments' && change.kind !== 'checklist')) trip.planRevision = (Number.isSafeInteger(trip.planRevision) && trip.planRevision >= 0 ? trip.planRevision : 0) + 1;
    if (text(payload.shareId)) trip.importedShareId = text(payload.shareId);
    trip.shareSource = sourceFor({ ...trip, importedShareId: tripInput.importedShareId }, payload, now, { self: text(payload.trip?.id) === trip.id, kept });
    return adapter().normalizeTrip(trip);
  }

  const originOf = trip => baseline().originOf(trip), trail = (trip, options) => baseline().trail(trip, options);
  const api = Object.freeze({ find, compare, apply, accept, trail, originOf, recordedSpots });
  T.TripUpdate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
