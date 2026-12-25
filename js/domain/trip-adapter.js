/* 여행 입력 경계: 시드·구버전·AI 자료를 보존하면서 화면 계약을 보충한다. */
(function (root) {
  'use strict';

  const clone = value => JSON.parse(JSON.stringify(value));
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const firstText = (...values) => values.map(text).find(Boolean) || '';
  const identity = value => typeof value === 'string' && value.trim() ? value : '';
  const pad = value => String(value).padStart(2, '0');

  function stableId(prefix, seed) {
    let hash = 2166136261;
    for (const char of String(seed)) { hash ^= char.codePointAt(0); hash = Math.imul(hash, 16777619); }
    return `${prefix}_${(hash >>> 0).toString(36)}`;
  }

  function isoDate(value) {
    const raw = text(value);
    const match = /^(\d{4})\s*(?:[-./]|년)\s*(\d{1,2})\s*(?:[-./]|월)\s*(\d{1,2})(?:일|(?:[T\s(].*)?)$/.exec(raw);
    if (!match) return '';
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return '';
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return '';
    return `${year}-${pad(month)}-${pad(day)}`;
  }

  function dateForDay(startDate, dayIndex) {
    const start = isoDate(startDate);
    if (!start || !Number.isInteger(dayIndex)) return '';
    const date = new Date(`${start}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + dayIndex);
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }

  function clockParts(value, timeZone) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    if (timeZone) {
      try {
        const parts = new Intl.DateTimeFormat('en-CA', {timeZone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).formatToParts(date);
        return Object.fromEntries(parts.filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
      } catch (_) { /* 잘못된 시간대는 기기 시각을 사용하며 여행지를 추정하지 않는다. */ }
    }
    return {year:String(date.getFullYear()), month:pad(date.getMonth() + 1), day:pad(date.getDate()), hour:pad(date.getHours()), minute:pad(date.getMinutes())};
  }

  function localDateKey(value = new Date(), timeZone = '') {
    const parts = clockParts(value, timeZone);
    return parts ? `${parts.year}-${parts.month}-${parts.day}` : '';
  }

  function localTimeKey(value = new Date(), timeZone = '') {
    const parts = clockParts(value, timeZone);
    return parts ? `${parts.hour}:${parts.minute}` : '';
  }

  function normalizeCityName(value) {
    if (typeof value !== 'string') return '';
    // 공백과 하이픈은 실제 지명의 일부다. 자유 문장에서 첫 단어를 도시로 추정하지 않는다.
    return value.replace(/^\s*day\s*\d+\s*[:.·-]?\s*/i, '').replace(/\s+(계획|일정|투어|탐방|코스)\s*$/, '').replace(/\s+/g, ' ').trim();
  }

  function normalizeExpenseCategory(value) {
    const category = text(value).toLowerCase();
    const aliases = {food:'meal', meals:'meal', 식사:'meal', 식비:'meal', cafe:'beverage', coffee:'beverage', 음료:'beverage', alcohol:'drink', 술:'drink', accommodation:'lodging', stay:'lodging', hotel:'lodging', 숙소:'lodging', flight:'transport', transit:'transport', 교통:'transport', 렌터카:'rental', sightseeing:'tour', attraction:'tour', 관광:'tour', 쇼핑:'shopping', other:'etc', 기타:'etc'};
    const canonical = aliases[category] || category;
    return ['meal','snack','drink','beverage','lodging','transport','rental','tour','shopping','etc'].includes(canonical) ? canonical : 'etc';
  }

  function normalizeSpotCategory(value) {
    const expense = normalizeExpenseCategory(value);
    if (['meal','snack','drink','beverage'].includes(expense)) return 'food';
    if (['transport','rental'].includes(expense)) return 'flight';
    return ['lodging','tour','shopping'].includes(expense) ? expense : 'etc';
  }

  // 숫자 키는 화면 호환용일 뿐이다. 기록 날짜와 일정 ID는 최초 입력 경계에서 고정한다.
  function resolveJournalDayIndex(trip, entry, fallbackIndex) {
    if (!entry || typeof entry !== 'object') return -1;
    const days = Array.isArray(trip?.days) ? trip.days : [];
    const dayId = identity(entry.dayId);
    if (dayId) {
      const index = days.findIndex(day => identity(day.id) === dayId || identity(day.dayId) === dayId);
      if (index >= 0) return index;
    }
    const date = isoDate(entry.date);
    if (date) return days.findIndex(day => isoDate(day.date) === date);
    // 이미 분리된 옛 기록을 나중에 추가한 같은 번호의 일정에 붙이지 않는다.
    if (dayId || entry.journalIdentityVersion === 1) return -1;
    return Number.isInteger(fallbackIndex) && fallbackIndex >= 0 && fallbackIndex < days.length ? fallbackIndex : -1;
  }

  function pinJournalIdentity(trip, source, dayIndex, sourceKey = String(dayIndex)) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return source;
    const entry = {...source};
    const dateKey = isoDate(sourceKey);
    if (!entry.date && dateKey) entry.date = dateKey;
    const resolved = resolveJournalDayIndex(trip, entry, dayIndex);
    const day = resolved >= 0 ? trip.days[resolved] : null;
    if (!entry.dayId && day) entry.dayId = identity(day.id) || identity(day.dayId);
    if (!entry.date && day && isoDate(day.date)) entry.date = isoDate(day.date);
    if (!entry.id) entry.id = stableId('journal', `${trip.id}:${entry.dayId || entry.date || ''}:${sourceKey}`);
    if (!own(entry, 'text') && typeof entry.content === 'string') entry.text = entry.content;
    entry.journalIdentityVersion = 1;
    return entry;
  }

  function remapJournals(trip) {
    if (!trip?.journals || typeof trip.journals !== 'object' || Array.isArray(trip.journals)) return trip;
    const journals = {};
    for (const [sourceKey, source] of Object.entries(trip.journals)) {
      const fallback = /^\d+$/.test(sourceKey) ? Number(sourceKey) : undefined;
      const entry = pinJournalIdentity(trip, source, fallback, sourceKey);
      let key = sourceKey;
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const dayIndex = resolveJournalDayIndex(trip, entry);
        key = dayIndex >= 0 ? String(dayIndex) : `archive:${entry.id}`;
        // 같은 날짜에 남아 있는 여러 구버전 기록도 덮어쓰지 않는다.
        if (own(journals, key)) {
          const base = `archive:${entry.id}`;
          key = base;
          let suffix = 1;
          while (own(journals, key)) key = `${base}:${suffix++}`;
        }
      }
      journals[key] = entry;
    }
    trip.journals = journals;
    return trip;
  }

  function getJournalEntry(trip, dayIndex) {
    if (!Number.isInteger(dayIndex) || !trip?.days?.[dayIndex]) return undefined;
    for (const [key, entry] of Object.entries(trip.journals || {})) {
      const fallback = /^\d+$/.test(key) ? Number(key) : undefined;
      if (resolveJournalDayIndex(trip, entry, fallback) === dayIndex) return entry;
    }
    return undefined;
  }

  function setJournalEntry(trip, dayIndex, entry) {
    if (!trip?.days?.[dayIndex]) throw new TypeError('기록할 여행 날짜가 없습니다.');
    remapJournals(trip);
    trip.journals = trip.journals || {};
    const pinned = pinJournalIdentity(trip, entry, dayIndex);
    trip.journals[dayIndex] = pinned;
    return pinned;
  }

  function journalDraftKey(trip, dayIndex) {
    const day = trip?.days?.[dayIndex];
    return `${trip?.id || ''}:${identity(day?.id) || identity(day?.dayId) || isoDate(day?.date) || `index:${dayIndex}`}`;
  }

  function normalizeTrip(input, {idSeed = ''} = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('여행 객체가 필요합니다.');
    const trip = clone(input);
    trip.id = identity(trip.id) || stableId('trip', `${idSeed}:${firstText(trip.title, trip.name)}:${firstText(trip.startDate)}`);
    trip.title = firstText(trip.title, trip.name) || '이름 없는 여행';
    const start = isoDate(trip.startDate);
    if (start) trip.startDate = start;
    const sourceDays = Array.isArray(trip.days) ? trip.days : [];
    const reservedDayIds = new Set(sourceDays.map(day => identity(day?.id) || identity(day?.dayId)).filter(Boolean));
    trip.days = sourceDays.map((day, dayIndex) => {
      if (!day || typeof day !== 'object' || Array.isArray(day)) throw new TypeError('일별 일정 객체가 필요합니다.');
      day.id = identity(day.id) || identity(day.dayId);
      if (!day.id) {
        const baseId = stableId('day', `${trip.id}:${dayIndex}`);
        day.id = baseId;
        let suffix = 1;
        while (reservedDayIds.has(day.id)) day.id = `${baseId}_${suffix++}`;
        reservedDayIds.add(day.id);
      }
      day.dayNum = Number.isInteger(Number(day.dayNum)) && Number(day.dayNum) > 0 ? Number(day.dayNum) : (Number.isInteger(Number(day.day)) && Number(day.day) > 0 ? Number(day.day) : dayIndex + 1);
      const date = isoDate(day.date) || dateForDay(start, dayIndex);
      if (date && day.date !== date) { if (day.date && !own(day, 'sourceDate')) day.sourceDate = day.date; day.date = date; }
      day.city = normalizeCityName(firstText(day.city, day.cityName, day.place));
      day.title = firstText(day.title, day.name) || `${day.city || '여행'} · Day ${day.dayNum}`;
      const sourceSpots = Array.isArray(day.spots) ? day.spots : (Array.isArray(day.timeline) ? day.timeline : []);
      day.spots = sourceSpots.map((spot, spotIndex) => {
        if (!spot || typeof spot !== 'object' || Array.isArray(spot)) throw new TypeError('세부 일정 객체가 필요합니다.');
        spot.id = identity(spot.id) || stableId('spot', `${trip.id}:${day.id}:${spotIndex}`);
        spot.title = firstText(spot.title, spot.name) || '이름 없는 일정';
        const category = normalizeSpotCategory(firstText(spot.cat, spot.category) || 'tour');
        if (spot.cat && spot.cat !== category && !own(spot, 'sourceCategory')) spot.sourceCategory = spot.cat;
        spot.cat = category;
        if (!spot.desc && typeof spot.description === 'string') spot.desc = spot.description;
        if (!spot.currency && spot.curr) spot.currency = spot.curr;
        // 완료·고정·건너뜀·recordId·planBlockId 등 기존 문맥은 clone에 남긴다.
        return spot;
      });
      return day;
    });
    if (!Number.isInteger(trip.durationDays) || trip.durationDays < 1) trip.durationDays = trip.days.length;
    const end = isoDate(trip.endDate) || dateForDay(start, Math.max(0, trip.days.length - 1));
    if (end) trip.endDate = end;

    const dayCities = [...new Set(trip.days.map(day => day.city).filter(Boolean))];
    const oldCities = Array.isArray(trip.cities) ? trip.cities : [];
    const cities = oldCities.flatMap(raw => {
      const city = normalizeCityName(raw);
      // 구버전의 첫 단어 손실은 남아 있는 일별 도시명만으로 복구한다.
      const expanded = city && !city.includes(' ') && !dayCities.includes(city) ? dayCities.filter(full => full.startsWith(`${city} `)) : [];
      return expanded.length ? expanded : (city ? [city] : []);
    });
    // 도시가 둘 이상인 여행의 하루에는 나라 이름이 적힌다. 나라 이름은 도시로 세지 않는다(v2.8.9).
    const names = [...new Set([...cities, ...dayCities])];
    trip.cities = root.SulsulTravel?.PlaceCoords?.citiesOnly(names) || names;
    if (Array.isArray(trip.expenses)) trip.expenses = trip.expenses.map((expense, index) => {
      if (!expense || typeof expense !== 'object' || Array.isArray(expense)) throw new TypeError('지출 객체가 필요합니다.');
      expense.id = identity(expense.id) || stableId('expense', `${trip.id}:${index}`);
      expense.title = firstText(expense.title, expense.name) || '지출 기록';
      const category = normalizeExpenseCategory(firstText(expense.cat, expense.category));
      if (expense.cat && expense.cat !== category && !own(expense, 'sourceCategory')) expense.sourceCategory = expense.cat;
      expense.cat = category;
      expense.curr = firstText(expense.curr, expense.currency) || 'KRW';
      if (!own(expense, 'krw') && Number.isFinite(Number(expense.amountKrw))) expense.krw = Number(expense.amountKrw);
      if (!own(expense, 'krw') && expense.curr === 'KRW' && Number.isFinite(Number(expense.amount))) expense.krw = Number(expense.amount);
      const date = isoDate(expense.date) || (Number.isInteger(expense.dateIdx) ? dateForDay(start, expense.dateIdx) : '');
      if (date) expense.date = date;
      return expense;
    });
    remapJournals(trip);
    migrateQuickCapsules(trip);
    // 미지의 timeZone은 새 값으로 덮거나 목적지에서 추정하지 않는다.
    return trip;
  }

  // v2.0.0~2.0.1의 퀵 캡슐(quickCapsules)과 자동 저장 AI 일기(activityRecords.content)를
  // 순간 기록으로 옮긴다. 당시 날짜는 배열 위치로 잘못 저장됐으므로 실제 생성 시각을 우선한다.
  function capsuleMoment(trip, raw, {id, source, title, text, extra = {}}) {
    const created = typeof raw.createdAt === 'string' && Number.isFinite(Date.parse(raw.createdAt)) ? raw.createdAt : '';
    const date = (created && localDateKey(new Date(created), trip.timeZone)) || isoDate(raw.date) || '';
    const time = created ? localTimeKey(new Date(created), trip.timeZone) : (/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time || '') ? raw.time : '');
    const dayIndex = date ? trip.days.findIndex(day => day.date === date) : -1;
    const photos = (Array.isArray(raw.photos) ? raw.photos : [raw.photo]).filter(photo => typeof photo === 'string' && photo);
    const entry = {id, source, date, time, text, ...(title ? {title} : {}), photos, photoThumbnails:photos.map(() => null), mediaIds:photos.map(() => null), coverIndex:0, activityLink:null, visibility:'private', ...extra, createdAt:created || undefined, updatedAt:created || undefined, migratedFrom:extra.migratedFrom};
    if (dayIndex >= 0) {
      entry.dayIndex = dayIndex;
      const day = trip.days[dayIndex], spotTitle = firstText(raw.spotTitle);
      const spotIndex = spotTitle ? day.spots.findIndex(spot => spot.title === spotTitle) : -1;
      if (spotIndex >= 0) entry.activityLink = {dayIndex, spotIndex, title:spotTitle, date, time:day.spots[spotIndex].time || '', city:day.city || '', spotId:day.spots[spotIndex].id};
      else if (spotTitle) entry.activityLink = {title:spotTitle, date};
    } else if (firstText(raw.spotTitle)) entry.activityLink = {title:firstText(raw.spotTitle), date};
    return JSON.parse(JSON.stringify(entry));
  }
  function migrateQuickCapsules(trip) {
    const capsules = Array.isArray(trip.quickCapsules) ? trip.quickCapsules : [];
    const records = trip.activityRecords && typeof trip.activityRecords === 'object' && !Array.isArray(trip.activityRecords) ? trip.activityRecords : {};
    const autoDiaries = Object.entries(records).filter(([key, record]) => record && typeof record === 'object' && /^rec-\d+$/.test(String(record.id || key)) && typeof record.content === 'string' && !firstText(record.text) && !record.context);
    if (!capsules.length && !autoDiaries.length) { if (own(trip, 'quickCapsules')) delete trip.quickCapsules; return; }
    if (!Array.isArray(trip.momentEntries)) trip.momentEntries = [];
    const existing = new Set(trip.momentEntries.map(entry => entry?.id));
    capsules.forEach((capsule, index) => {
      if (!capsule || typeof capsule !== 'object') return;
      const id = identity(capsule.id) || `cap-legacy-${index}`;
      if (existing.has(id) || (!firstText(capsule.text) && !capsule.photo)) return;
      trip.momentEntries.push(capsuleMoment(trip, capsule, {id, source:'capsule', text:text(capsule.text), extra:{mood:text(capsule.mood) || undefined, migratedFrom:'quickCapsules'}}));
      existing.add(id);
    });
    autoDiaries.forEach(([key, record]) => {
      const id = identity(record.id) || key;
      // 검토·승인 없이 저장된 AI 글임을 제목과 표식으로 남긴다.
      if (!existing.has(id)) trip.momentEntries.push(capsuleMoment(trip, record, {id, source:'capsule-diary', title:`${firstText(record.title) || '캡슐로 엮은 이야기'} (AI 작성·검토 전)`, text:record.content, extra:{mood:text(record.mood) || undefined, aiAuthored:true, migratedFrom:'activityRecords'}}));
      existing.add(id);
      delete records[key];
    });
    delete trip.quickCapsules;
  }

  function normalizeTrips(trips) {
    if (!Array.isArray(trips)) throw new TypeError('여행 목록이 필요합니다.');
    return trips.map((trip, index) => normalizeTrip(trip, {idSeed:String(index)}));
  }

  function resolveTripStage(trip, now = new Date()) {
    // 버킷리스트는 날짜가 없는 여행이다. isBucketlist가 남아 있어도 출발일을 정했으면 날짜로 판단한다(v2.8.3).
    if (!trip || ['bucket','bucketlist'].includes(trip.status)) return 'bucketlist';
    if (trip.status === 'completed' || trip.completedAt) return 'completed';
    const start = isoDate(trip.startDate);
    if (!start) return 'bucketlist';
    const today = localDateKey(now, trip.timeZone);
    const duration = Number(trip.durationDays) || trip.days?.length || 1;
    const end = isoDate(trip.endDate) || dateForDay(start, Math.max(0, duration - 1));
    if (!today || today < start) return 'planned';
    return today > end ? 'completed' : 'ongoing';
  }

  function resolveTodayDayIndex(trip, now = new Date()) {
    const days = Array.isArray(trip?.days) ? trip.days : [];
    if (!days.length) return 0;
    const today = localDateKey(now, trip.timeZone);
    const exact = days.findIndex((day, index) => (isoDate(day.date) || dateForDay(trip.startDate, index)) === today);
    if (exact >= 0) return exact;
    const stage = resolveTripStage(trip, now);
    if (stage === 'completed') return days.length - 1;
    if (stage === 'planned' || stage === 'bucketlist') return 0;
    const upcoming = days.findIndex((day, index) => (isoDate(day.date) || dateForDay(trip.startDate, index)) > today);
    return upcoming >= 0 ? upcoming : days.length - 1;
  }

  const api = {normalizeTrip, normalizeTrips, normalizeCityName, normalizeExpenseCategory, normalizeSpotCategory, isoDate, dateForDay, localDateKey, localTimeKey, resolveTripStage, resolveTodayDayIndex, pinJournalIdentity, remapJournals, getJournalEntry, setJournalEntry, resolveJournalDayIndex, journalDraftKey};
  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.TripAdapter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
