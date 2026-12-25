/* 누가 어떤 계획을 보냈는지 기억하고, 받은 칸이 정말 새 소식인지 가린다 (v2.8.8, SulsulTravel.ShareBase). DOM과 저장소에 의존하지 않는다.
 * 기준은 보낸 사람마다 따로 둔다: trip.shareSource.bases[보낸 쪽의 여행 ID] = {exportedAt, receivedAt, base}.
 * v2.8.7은 '마지막에 받은 사본' 하나만 두어, 셋이 함께 고치면 남이 넣은 일정을 '지웠다'로 읽었다(docs/app-review-v2.8.7-2026-12-25.md §2).
 *   remember(source, payload, kept) 받은 사본을 보낸 사람의 기준으로 넣는다. 지출·메모를 뺀 사본이면 그 부분은 앞 기준을 잇는다.
 *   context(trip, payload)     견줄 때 쓸 기준과 근거. {base, sure, stale, self, previous, note, settled, judge}
 *   trail(trip, options)       사본을 돌려보낼 때 함께 적을 값. 고친 칸마다 고치기 전 값의 표시(mark)를 적는다.
 * 받은 새 값을 반영하지 않고 옛 값을 그대로 두었으면 bases[…].kept에 적는다. 돌려보낼 때 표시 앞에 '='를 붙여 내가 고친 것이 아님을 알린다.
 * 돌려받은 사람은 기준이 없어도 자기 값의 표시와 견주어 그사이 자기가 고쳤는지 안다. 근거가 없는 차이는 sure가 거짓이다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const node = (name, file) => root.SulsulTravel[name] || (typeof require === 'function' ? require(file) : null);
  const adapter = () => node('TripAdapter', './trip-adapter.js'), split = () => node('ExpenseSplit', './expense-split.js');
  const BASE_MAX = 6, UNKNOWN_SENDER = '?', KEPT = '=';
  const NOTE_FIELDS = ['desc', 'description', 'memo', 'tip'], BLOCK_NOTES = ['notes'];
  // 받는 사람이 남긴 것이거나 화면이 만든 값이라 계획의 차이로 보지 않는다.
  const OWN_SPOT = ['id', 'completed', 'completedAt', 'visitedAt', 'recordId', 'sourceCategory'];
  const STATE_FIELDS = ['skipped', 'cancelled', 'cancelReason', 'cancelledAt', 'removed', 'removedAt', 'deferred', 'deferredAt', 'replacesSpotId', 'replacedBySpotId'];
  const DAY_SKIP = ['id', 'dayId', 'day', 'dayNum', 'date', 'sourceDate', 'spots', 'timeline', 'planBlockId'];
  const INFO_FIELDS = ['title', 'subtitle', 'arrivalTime', 'departureTime', 'timeZone', 'countries', 'concepts', 'coverEmoji', 'hubAllocations'];
  const PERIOD_FIELDS = ['startDate', 'endDate', 'durationDays', 'isBucketlist'];
  const BLOCK_FIELDS = ['place', 'title', 'lodging', 'priorities', 'notes', 'status'];
  // 정산이 달라지는 칸만 견준다. 분류·메모·영수증·결제 수단은 받는 사람의 것이다.
  const EXPENSE_FIELDS = ['title', 'amount', 'curr', 'date', 'paidBy', 'sharedWith'];

  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const list = value => Array.isArray(value) ? value : [];
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const own = (value, name) => object(value) && Object.prototype.hasOwnProperty.call(value, name) ? value[name] : undefined;
  const pick = (value, keys) => Object.fromEntries(keys.filter(name => value?.[name] !== undefined).map(name => [name, clone(value[name])]));
  const time = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
  // 빈 글·없음·거짓·빈 목록은 같은 '빈 칸'이다. 링크로 보내면 빈 칸이 빠지기 때문이다.
  function key(value) {
    if (value === undefined || value === null || value === '' || value === false) return '';
    if (typeof value === 'object' && !Object.keys(value).length) return '';
    return JSON.stringify(typeof value === 'string' ? value.trim() : value);
  }
  const same = (a, b) => key(a) === key(b);
  // 값의 짧은 표시(FNV-1a). 같은 값인지만 견주고 되돌려 읽지 않는다. 빈 칸은 '-'다.
  function mark(value) {
    const source = key(value);
    if (!source) return '-';
    let hash = 0x811c9dc5;
    for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 0x01000193);
    return (hash >>> 0).toString(36);
  }
  const statusOf = spot => spot?.removed ? 'removed' : spot?.deferred ? 'deferred' : spot?.skipped || spot?.cancelled ? 'skipped' : 'active';
  const plainTitle = title => text(title).replace(/( \(공유받음\))+$/, '');
  const originOf = trip => text(trip?.shareSource?.originId) || trip?.id || '';
  const senderOf = payload => text(payload?.trip?.id);
  const payloadOrigin = payload => text(payload?.originId) || senderOf(payload);
  const itemKey = item => text(item?.text || item?.title || item?.name);
  const sharedExpenses = trip => list(trip?.expenses).filter(expense => split().isShared(expense));
  const expenseCore = expense => ({ title: text(expense.title), amount: Number(expense.amount), curr: expense.curr || 'KRW', date: expense.date || '', paidBy: expense.paidBy, sharedWith: [...split().membersOf(expense)].sort() });
  const datesOf = trip => JSON.stringify([text(trip?.startDate), text(trip?.endDate), list(trip?.days).map(day => text(day?.date))]);
  const spotFields = (...spots) => [...new Set(spots.flatMap(spot => Object.keys(spot || {})))].filter(name => !name.startsWith('@') && !OWN_SPOT.includes(name) && !STATE_FIELDS.includes(name));
  const dayFields = (...days) => [...new Set(days.flatMap(day => Object.keys(day || {})))].filter(name => !DAY_SKIP.includes(name));

  const hasNotes = trip => list(trip?.days).some(day => list(day?.spots).some(spot => NOTE_FIELDS.some(name => key(spot?.[name]))));
  // 메모를 뺀 링크에는 brief가 있다. 표시가 없던 v2.8.6까지는 메모가 하나도 없으면 뺀 것으로 본다.
  const marksBrief = payload => { const found = /(\d+)\.(\d+)\.(\d+)/.exec(text(payload?.ver)); return !!found && Number(found[1]) * 10000 + Number(found[2]) * 100 + Number(found[3]) >= 20807; };
  const isBrief = payload => payload?.brief === true || (!marksBrief(payload) && !hasNotes(payload?.trip));

  /* 두 판의 하루를 잇는다. AI로 다시 짜면 하루 ID가 바뀐다. 그때는 날짜가 같은 하루를 같은 날로 본다.
   * 결과: Map(theirs의 하루 ID → mine의 하루) */
  function matchDays(mine, theirs) {
    const match = new Map(), used = new Set(), pair = (index, day) => { match.set(theirs[index].id, day); used.add(day.id); };
    theirs.forEach((day, index) => { const found = mine.find(item => item.id === day.id); if (found && !used.has(found.id)) pair(index, found); });
    theirs.forEach((day, index) => { if (match.has(day.id) || !text(day.date)) return; const found = mine.find(item => !used.has(item.id) && item.date === day.date); if (found) pair(index, found); });
    return match;
  }

  // ---- 기준 ----
  /* 받은 계획의 뼈대. 받은 사본에 없는 것을 '지웠다'로 읽지 않게, 뺀 부분은 앞 기준(before)을 잇는다.
   * 이을 메모가 없으면 그 일정에 '@brief'를 남겨 메모를 모른다고 적는다. */
  function capture(trip, { brief = false, money = false, before = null } = {}) {
    const compact = (value, skip) => Object.fromEntries(Object.entries(value).filter(([name, item]) => !skip.includes(name) && key(item)));
    const oldSpots = new Map(list(before?.days).flatMap(day => list(day.spots).map(spot => [spot.id, spot])));
    const carry = (value, old, names) => !brief ? value : old && !old['@brief'] && !before?.brief ? { ...value, ...pick(old, names) } : { ...value, '@brief': true };
    const blocks = Object.entries(object(trip.planBlockMeta) ? trip.planBlockMeta : {}).filter(([, meta]) => object(meta));
    return {
      ...pick(trip, [...INFO_FIELDS, ...PERIOD_FIELDS, 'cities']), title: plainTitle(trip.title),
      days: list(trip.days).map(day => ({ ...compact(day, ['spots', 'timeline']), id: day.id, spots: list(day.spots).map(spot => carry({ ...compact(spot, OWN_SPOT), id: spot.id }, oldSpots.get(spot.id), NOTE_FIELDS)) })),
      planBlockMeta: Object.fromEntries(blocks.map(([id, meta]) => [id, carry(clone(meta), own(before?.planBlockMeta, id), BLOCK_NOTES)])),
      checklist: list(trip.checklist).map(itemKey).filter(Boolean),
      ...(money ? { money: true, expenses: Object.fromEntries(sharedExpenses(trip).map(expense => [expense.id, expenseCore(expense)])) }
        : before?.money ? { money: true, expenses: clone(before.expenses) } : {}),
      moments: [...new Set([...list(before?.moments), ...list(trip.momentEntries).map(entry => entry?.id)].filter(Boolean))]
    };
  }
  // v2.8.7까지는 기준이 하나였고 누가 보냈는지 적지 않았다. 보낸 사람을 모르는 기준으로 둔다.
  function basesOf(source) {
    if (object(source?.bases)) return Object.fromEntries(Object.entries(source.bases).filter(([, entry]) => Array.isArray(entry?.base?.days)));
    if (!Array.isArray(source?.base?.days)) return {};
    return { [UNKNOWN_SENDER]: { exportedAt: text(source.exportedAt), receivedAt: text(source.receivedAt), base: { ...source.base, ...(Object.keys(source.base.expenses || {}).length ? { money: true } : {}) } } };
  }
  const newestOf = bases => Object.entries(bases).sort(([, a], [, b]) => time(b.receivedAt) - time(a.receivedAt))[0]?.[0] || '';
  // 받은 사본을 보낸 사람의 기준으로 넣는다. 먼저 보낸 판을 나중에 열었으면 새 기준을 덮지 않는다.
  function remember(source, payload, stamp, kept = []) {
    const bases = basesOf(source), sender = senderOf(payload), last = own(bases, sender);
    if (!sender || (last && time(payload.exportedAt) > 0 && time(payload.exportedAt) < time(last.exportedAt))) return bases;
    const base = capture(adapter().normalizeTrip(payload.trip), { brief: isBrief(payload), money: !!payload.scope?.finances || (payload.scope === undefined && !!sharedExpenses(payload.trip).length), before: last?.base });
    const keeps = clone(last?.kept) || {};
    for (const [group, id, name, value] of kept) { keeps[group] = keeps[group] || {}; keeps[group][id] = { ...keeps[group][id], [name]: value }; }
    const next = { ...bases, [sender]: { exportedAt: text(payload.exportedAt), receivedAt: stamp, base, ...(Object.keys(keeps).length ? { kept: keeps } : {}) } };
    return Object.fromEntries(Object.entries(next).sort(([, a], [, b]) => time(b.receivedAt) - time(a.receivedAt)).slice(0, BASE_MAX));
  }

  // ---- 돌려보낼 때 적는 값 ----
  /* {from: 기준을 보낸 쪽의 여행 ID, at: 그 사본을 보낸 시각, loose?, spots, days, blocks, info, dates, expenses, checklist, moments}
   * 묶음마다 {항목 ID: {칸 이름: 고치기 전 값의 표시}}. '@new' 새로 넣음, '@gone' 뺌, '@state' 상태, '@day' 있던 날, '@order' 순서. 0은 전에 무엇이었는지 모른다는 뜻이다.
   * '='로 시작하면 고친 것이 아니라 받은 새 값을 반영하지 않은 것이다. */
  function trail(tripInput, { finances = false, journals = false } = {}) {
    const origin = originOf(tripInput);
    if (!origin || origin === tripInput?.id) return {}; // 처음 만든 사람의 사본은 받는 쪽이 기준을 갖고 있다
    const bases = basesOf(tripInput.shareSource), from = own(bases, origin) ? origin : newestOf(bases);
    if (!from) return { originId: origin };
    const { base, exportedAt, kept } = bases[from], trip = adapter().normalizeTrip({ ...tripInput, journals: {}, activityRecords: {}, momentEntries: [], expenses: [], exchanges: [] });
    const edited = {}, held = (group, id, name, now) => own(own(own(kept, group), id), name) === mark(now) ? KEPT : '';
    const put = (group, id, name, value, now) => { edited[group] = edited[group] || {}; edited[group][id] = { ...edited[group][id], [name]: held(group, id, name, now) ? KEPT + value : value }; };
    const compareFields = (group, id, names, now, before) => { for (const name of names) if (!same(now?.[name], before?.[name])) put(group, id, name, before?.['@brief'] && [...NOTE_FIELDS, ...BLOCK_NOTES].includes(name) ? 0 : mark(before?.[name]), now?.[name]); };
    const match = matchDays(base.days, trip.days), homes = new Map([...match].map(([id, day]) => [day.id, id]));
    const before = new Map(base.days.flatMap(day => list(day.spots).map(spot => [spot.id, { spot, dayId: day.id }]))), here = new Set(trip.days.flatMap(day => day.spots.map(spot => spot.id)));
    for (const day of trip.days) {
      const old = match.get(day.id);
      if (!old) put('days', day.id, '@new', 1);
      else {
        compareFields('days', day.id, dayFields(day, old), day, old);
        const now = day.spots.map(spot => spot.id), was = list(old.spots).map(spot => spot.id), order = was.filter(id => now.includes(id));
        if (!same(now.filter(id => was.includes(id)), order)) put('days', day.id, '@order', mark(order), now);
      }
      for (const spot of day.spots) {
        const found = before.get(spot.id);
        if (!found) { if (statusOf(spot) !== 'removed') put('spots', spot.id, '@new', 1); continue; }
        compareFields('spots', spot.id, spotFields(spot, found.spot), spot, found.spot);
        if (statusOf(spot) !== statusOf(found.spot)) put('spots', spot.id, '@state', mark(statusOf(found.spot)), statusOf(spot));
        if (homes.get(found.dayId) !== day.id) put('spots', spot.id, '@day', mark(found.dayId), day.id);
      }
    }
    for (const day of base.days) if (!homes.has(day.id)) put('days', day.id, '@gone', 1);
    for (const id of before.keys()) if (!here.has(id)) put('spots', id, '@gone', 1);
    // 카드 ID는 기기마다 다르게 붙을 수 있어 하루를 거쳐 잇는다.
    const blocks = new Map(trip.days.filter(day => day.planBlockId && match.get(day.id)?.planBlockId).map(day => [day.planBlockId, match.get(day.id).planBlockId]));
    for (const [id, old] of blocks) compareFields('blocks', id, BLOCK_FIELDS, own(trip.planBlockMeta, id), own(base.planBlockMeta, old));
    const info = {};
    for (const name of INFO_FIELDS) { const value = name === 'title' ? plainTitle(trip.title) : trip[name]; if (!same(value, base[name])) info[name] = held('info', 'trip', name, value) + mark(base[name]); }
    if (Object.keys(info).length) edited.info = info;
    if (datesOf(trip) !== datesOf(base)) edited.dates = held('dates', 'trip', 'dates', datesOf(trip)) + mark(datesOf(base));
    const known = new Set(list(base.checklist)), items = list(trip.checklist).map(itemKey).filter(item => item && !known.has(item));
    if (items.length) edited.checklist = items.map(mark);
    if (finances) {
      const people = split().people(tripInput), idOf = id => people.find(person => person.id === id || list(person.aliases).includes(id))?.id || id;
      const now = sharedExpenses(tripInput), kept = new Set(now.map(expense => expense.id)), old = object(base.expenses) ? base.expenses : {};
      for (const expense of now) {
        const was = own(old, expense.id), core = expenseCore(expense);
        if (!was) { put('expenses', expense.id, '@new', 1); continue; }
        const raw = expenseCore(was), mine = expenseCore({ ...was, paidBy: idOf(was.paidBy), sharedWith: split().membersOf(was).map(idOf) });
        for (const name of EXPENSE_FIELDS) if (!same(core[name], mine[name])) put('expenses', expense.id, name, mark(raw[name]), core[name]);
      }
      for (const id of Object.keys(old)) if (!kept.has(id)) put('expenses', id, '@gone', 1);
    }
    if (journals) {
      const owned = new Set(list(base.moments)), added = list(tripInput.momentEntries).map(entry => entry?.id).filter(id => id && !owned.has(id));
      if (added.length) edited.moments = added.map(mark);
    }
    return { originId: origin, trail: { from: from === UNKNOWN_SENDER ? origin : from, at: exportedAt, ...(from === UNKNOWN_SENDER ? { loose: true } : {}), ...edited } };
  }
  // 받은 사본에 적힌 값을 읽는다. v2.8.7이 적은 edited는 칸 이름과 앞 값이 없어 '고쳤다'는 것만 안다.
  const PLAN_GROUPS = ['spots', 'days', 'blocks', 'info', 'dates'];
  function readTrail(payload) {
    if (object(payload?.trail) && text(payload.trail.from)) return { ...payload.trail, knows: () => true };
    if (!object(payload?.edited)) return null;
    const ids = name => Object.fromEntries(list(payload.edited[name]).map(id => [id, { '@any': 1 }]));
    return { from: payloadOrigin(payload), at: '', spots: ids('spots'), days: ids('days'), blocks: ids('blocks'), info: payload.edited.info ? { '@any': 1 } : {}, dates: payload.edited.dates ? 0 : undefined, knows: group => PLAN_GROUPS.includes(group) };
  }

  /* 견줄 근거를 고른다.
   *   같은 사람에게 받은 적이 있으면 그 사본이 기준이다. 없으면 그 사람이 바탕으로 삼은 사본을 나도 가졌는지 본다.
   *   둘 다 없으면 다른 사람에게 받은 사본을 참고만 하고(sure 거짓) 미리 골라 두지 않는다. */
  function context(mine, payload) {
    const bases = basesOf(mine.shareSource), sender = senderOf(payload), self = !!sender && sender === mine.id, last = self ? undefined : own(bases, sender);
    let trailOf = self ? null : readTrail(payload);
    const direct = !!trailOf && trailOf.from === mine.id;
    // 내가 보낸 판을 받기 전에 만든 사본이면, 그 뒤에 받은 그 사람의 기준이 더 새것이다.
    if (last && !(direct && time(trailOf.at) >= time(last.receivedAt))) trailOf = null;
    const parent = trailOf && !direct ? own(bases, trailOf.from) : undefined, behind = !!parent && time(trailOf.at) < time(parent.exportedAt);
    const exact = last || (parent && !behind && !trailOf.loose ? parent : undefined), entry = exact || (self ? undefined : bases[newestOf(bases)]);
    const base = entry?.base || null, sure = !!exact;
    // 보낸 쪽이 적은 목록에 없으면 내가 예전에 보낸 값을 그대로 갖고 있는 것이다. 새 소식이 아니다.
    const settled = group => !!trailOf && (direct || behind) && !trailOf.loose && trailOf.knows(group);
    const record = (group, id) => object(trailOf?.[group]) ? own(trailOf[group], id) : undefined;
    const noteOf = (entryOf, name) => !object(entryOf) ? undefined : own(entryOf, '@new') || own(entryOf, '@any') ? 0 : own(entryOf, name);
    const isKept = note => typeof note === 'string' && note.startsWith(KEPT);
    /* 칸 하나의 판정. 새 소식이 아니면 null, 맞으면 {conflict: 나도 고쳤는가, sure: 근거가 있는가, kept: 보낸 쪽이 반영하지 않은 것인가}
     *   note: 보낸 쪽이 적은 고치기 전 값의 표시, has·before: 기준이 아는 값, proof: 표시를 견줄 내 값(없으면 mine) */
    function judge({ group, note, mine: value, theirs, has, before, proof = value }) {
      if (same(value, theirs)) return null;
      if (note === undefined && settled(group)) return null;
      if (has && same(theirs, before)) return null;
      if (isKept(note)) return { conflict: true, sure: false, kept: true };
      const proven = typeof note === 'string' && note === mark(proof);
      if (has) return { conflict: !(same(value, before) || proven), sure: sure || proven };
      if (note !== undefined) return { conflict: !!note && !proven, sure: proven };
      return key(theirs) ? { conflict: false, sure: false } : null;
    }
    return { base, sure, self, stale: !!last && time(payload.exportedAt) > 0 && time(payload.exportedAt) < time(last.exportedAt), previous: last?.exportedAt || '', hinted: !!trailOf, settled, record, noteOf, judge, isKept, trail: trailOf };
  }

  const api = Object.freeze({ NOTE_FIELDS, BLOCK_NOTES, OWN_SPOT, STATE_FIELDS, INFO_FIELDS, PERIOD_FIELDS, BLOCK_FIELDS, EXPENSE_FIELDS, key, same, mark, statusOf, plainTitle, originOf, payloadOrigin, itemKey, sharedExpenses, expenseCore, datesOf, spotFields, dayFields, hasNotes, isBrief, matchDays, basesOf, remember, trail, context });
  T.ShareBase = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
