/* 링크/파일 송수신이 공유하는 버전별 사본 계약. DOM과 저장소에 의존하지 않는다. */
(function (root) {
  'use strict';
  const MAX_BYTES = 20 * 1024 * 1024;
  const PLAN_FIELDS = ['id','title','subtitle','style','startDate','endDate','durationDays','arrivalTime','departureTime','currency','budget','countries','cities','coverEmoji','concepts','wishlist','hubAllocations','planSource','isBucketlist','status','days','planBlockMeta','checklist','timeZone','placePins'];
  const MONEY_FIELDS = ['expenses','exchanges','activeCurrencies','initialBalances','wallets','splitPeople'];
  const split = () => root.SulsulTravel?.ExpenseSplit || (typeof require === 'function' ? require('./expense-split.js') : null);
  const clone = value => JSON.parse(JSON.stringify(value));
  const canonicalTrip = trip => root.SulsulTravel?.TripAdapter?.normalizeTrip(trip) || trip;
  const fieldName = key => key.toLowerCase().replace(/[^a-z0-9]/g, '');
  const credentialField = key => /^(?:apikey|geminikey|githubpat|pat|password|accesstoken|refreshtoken|authorization|credentials?|secret|token)$/.test(fieldName(key)) || /(?:apikey|geminikey|githubpat|password|secret|credential|accesstoken|refreshtoken|authorization)|token$/i.test(fieldName(key));
  const journalField = key => /^(?:journals?|journalentries|journaltext|diaries|diaryentries|diarytext|activityrecords|momentrecords|momententries|recordid|originaltext|coverindex)$/.test(fieldName(key)) || /(?:photo|thumbnail|mediaid)/i.test(fieldName(key));
  function projectFields(value, excludeRecords, depth = 0) {
    if (depth > 20) throw new Error('데이터 구조가 너무 깊습니다.');
    if (Array.isArray(value)) return value.map(item => projectFields(item, excludeRecords, depth + 1));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !credentialField(key) && !(excludeRecords && journalField(key)))
      .map(([key, item]) => [key, projectFields(item, excludeRecords, depth + 1)]));
    return value;
  }
  function safePhoto(value) {
    if (typeof value !== 'string') return '';
    if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/.test(value)) return value;
    try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch (_) { return ''; }
  }
  function validateTrip(trip) {
    if (!trip || typeof trip !== 'object' || Array.isArray(trip) || typeof trip.title !== 'string' || !trip.title.trim() || !Array.isArray(trip.days) || trip.days.length > 730) throw new Error('여행 제목과 일정 형식을 확인해 주세요.');
    const walk = (value, depth = 0) => {
      if (depth > 20) throw new Error('데이터 구조가 너무 깊습니다.');
      if (typeof value === 'string' && /<\s*[!/?a-z]/i.test(value)) throw new Error('HTML이 포함된 여행 데이터는 가져올 수 없습니다. 텍스트로 수정해 주세요.');
      if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) {
        if (['__proto__','prototype','constructor'].includes(key)) throw new Error('지원하지 않는 데이터 필드입니다.');
        walk(item, depth + 1);
      }
    };
    walk(trip);
    if (['planHistory','planBaseline','planRevision'].some(key => trip[key] != null)) {
      const validate = root.SulsulTravel?.LiveItinerary?.validateMetadata;
      if (typeof validate !== 'function') throw new Error('변경 이력을 검사할 수 없습니다. 앱을 새로고침한 뒤 다시 가져와 주세요.');
      validate(trip);
    }
    for (const day of trip.days) {
      if (!day || typeof day !== 'object' || !Array.isArray(day.spots) || day.spots.length > 500) throw new Error('일별 일정 형식이 올바르지 않습니다.');
      if (day.spots.some(s => !s || typeof s !== 'object' || Array.isArray(s) || (typeof s.title !== 'string' && typeof s.name !== 'string'))) throw new Error('장소 이름을 확인해 주세요.');
    }
    // 글이어야 할 칸에 묶음이 들어 있으면 화면에 '[object Object]'로 나온다(v2.9.6).
    if (['startDate','endDate'].some(key => trip[key] != null && typeof trip[key] !== 'string')) throw new Error('여행 날짜 형식이 올바르지 않습니다.');
    for (const key of ['countries','cities','concepts','checklist','expenses','exchanges','activeCurrencies','momentEntries','splitPeople']) {
      if (trip[key] != null && !Array.isArray(trip[key])) throw new Error(`${key} 형식이 올바르지 않습니다.`);
    }
    if ((trip.checklist || []).some(item => item && typeof item === 'object' && item.text != null && typeof item.text === 'object')) throw new Error('준비물 형식이 올바르지 않습니다.');
    for (const key of ['journals','activityRecords','planBlockMeta','initialBalances']) {
      if (trip[key] != null && (typeof trip[key] !== 'object' || Array.isArray(trip[key]))) throw new Error(`${key} 형식이 올바르지 않습니다.`);
    }
    for (const [id,record] of Object.entries(trip.activityRecords || {})) {
      if (!record || record.id !== id || !record.context || typeof record.context !== 'object' || typeof record.context.title !== 'string' || !Array.isArray(record.photos) || record.photos.length > 8 || !Number.isInteger(record.coverIndex) || record.coverIndex < 0 || record.coverIndex >= Math.max(1,record.photos.length)) throw new Error('일정 기록 형식이 올바르지 않습니다.');
    }
    const momentIds = new Set();
    // 작성 시각을 모르는 순간 기록(빈 시각)도 기록이다. 시각을 추정해 채우지 않고 그대로 보낸다.
    for (const record of trip.momentEntries || []) {
      if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id || momentIds.has(record.id) || !/^\d{4}-\d{2}-\d{2}$/.test(record.date || '') || !/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/.test(record.time ?? '') || !Array.isArray(record.photos) || record.photos.length > 8 || !Number.isInteger(record.coverIndex) || record.coverIndex < 0 || record.coverIndex >= Math.max(1,record.photos.length)) throw new Error('순간 기록 형식이 올바르지 않습니다.');
      momentIds.add(record.id);
      if(record.visibility != null && !['private','shared'].includes(record.visibility)) throw new Error('순간 기록 공개 범위를 확인해 주세요.');
    }
    if ((trip.splitPeople || []).some(person => !person || typeof person !== 'object' || typeof person.id !== 'string' || !person.id || typeof person.name !== 'string')) throw new Error('함께 쓴 사람 목록의 형식이 올바르지 않습니다.');
    for (const expense of trip.expenses || []) {
      if (expense && ((expense.paidBy != null && typeof expense.paidBy !== 'string') || (expense.sharedWith != null && (!Array.isArray(expense.sharedWith) || expense.sharedWith.some(id => typeof id !== 'string'))))) throw new Error('함께 쓴 지출의 형식이 올바르지 않습니다.');
      if (!expense || typeof expense !== 'object' || (expense.photos != null && (!Array.isArray(expense.photos) || expense.photos.some(p=>!safePhoto(p))))) throw new Error('지출 사진 형식이 올바르지 않습니다.');
      if (expense.expensePhotoArchive && (!Array.isArray(expense.photos) || expense.photos.length !== expense.expensePhotoArchive.count)) throw new Error('보관 지출 사진 원본을 읽지 못했습니다. 사진을 확인한 뒤 사본을 만들어 주세요.');
    }
    for (const journal of [...Object.values(trip.journals || {}),...Object.values(trip.activityRecords || {}),...(trip.momentEntries || [])]) {
      if (!journal || typeof journal !== 'object' || (journal.text != null && typeof journal.text !== 'string') || (journal.photos != null && !Array.isArray(journal.photos))) throw new Error('일기 형식이 올바르지 않습니다.');
      if ((journal.photos || []).some(p => !safePhoto(p))) throw new Error('지원하지 않는 사진 주소가 있습니다.');
      if (journal.photoThumbnails != null && (!Array.isArray(journal.photoThumbnails) || journal.photoThumbnails.some(p => p != null && !safePhoto(p)))) throw new Error('사진 썸네일 형식이 올바르지 않습니다.');
      if (journal.mediaIds != null && (!Array.isArray(journal.mediaIds) || journal.mediaIds.some(id => id != null && typeof id !== 'string'))) throw new Error('사진 참조 형식이 올바르지 않습니다.');
    }
    return trip;
  }
  /* 공유 표시한 순간 하나. 화면에 보이는 글과 사진만 담는다. AI로 다듬기 전 원문과 일정 기록(나만 보는 글)의 연결은 보내지 않는다. */
  const MOMENT_FIELDS = ['id','source','title','date','time','dayIndex','text','mood','photos','photoThumbnails','coverIndex','visibility','aiDraftAcceptedAt','createdAt','updatedAt'];
  const LINK_FIELDS = ['dayIndex','spotIndex','spotId','title','date','time','city'];
  const pick = (value, keys) => Object.fromEntries(keys.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
  /* '함께 쓴 지출만' 보낼 때의 칸(v2.8.8). 메모·영수증 사진·결제 수단·지갑 이름은 정산에 쓰이지 않고 내 것이라 뺀다. 모두 보내려면 '지출 내역'을 고른다. */
  const SHARED_EXPENSE_FIELDS = ['id','title','type','cat','amount','curr','krw','date','time','dayIndex','paidBy','sharedWith'];
  function sharedMoments(trip) {
    return (Array.isArray(trip?.momentEntries) ? trip.momentEntries : []).filter(entry => entry?.visibility === 'shared');
  }
  function publicMoment(entry) {
    return {...pick(entry, MOMENT_FIELDS), activityLink:entry.activityLink && typeof entry.activityLink === 'object' ? pick(entry.activityLink, LINK_FIELDS) : null};
  }
  // 일정·거점·준비물만 담은 사본. 기록·사진·지출·인증 정보와 기록으로 이어지는 값은 빠진다.
  function planOnly(trip) {
    return Object.fromEntries(PLAN_FIELDS.filter(key => trip[key] !== undefined).map(key => [key, projectFields(clone(trip[key]), true)]));
  }
  /* 지난 여행의 일정으로 만드는 새 여행 (v2.8.3). 일정·거점·준비물만 가져온다.
   * 완료·건너뜀·취소 표시와 다녀온 시각은 지우고, 지운 일정과 다른 곳으로 바꾼 일정은 뺀다. '나중에 갈 곳'은 남긴다.
   * 출발일이 있으면 하루 사이의 간격을 지키며 옮기고, 없으면 날짜 미정으로 둔다. */
  const SPOT_STATE = ['completedAt','visitedAt','skipped','cancelled','cancelReason','cancelledAt','removed','removedAt','replacesSpotId','replacedBySpotId'];
  function planCopy(trip, {id, title, startDate = ''}) {
    const dates = root.SulsulTravel.TripDates, copy = planOnly(trip);
    const start = dates.iso(startDate), from = dates.iso(trip.startDate), to = dates.iso(trip.endDate), length = from && to >= from ? dates.daysBetween(from, to) : Math.max(0, (trip.days?.length || 1) - 1);
    const anchor = from && !dates.mismatch(trip) ? from : dates.range(trip)?.first, moved = date => dates.addDays(start, dates.daysBetween(anchor, date));
    copy.days = (copy.days || []).map((day, index) => {
      const {sourceDate, ...rest} = day, date = dates.iso(day.date);
      return {...rest, date:!start ? `Day ${index + 1}` : date ? moved(date) : dates.addDays(start, index),
        spots:(day.spots || []).filter(spot => !spot.removed && !spot.replacedBySpotId).map(spot => ({...Object.fromEntries(Object.entries(spot).filter(([key]) => !SPOT_STATE.includes(key))), completed:false}))};
    });
    copy.planBlockMeta = Object.fromEntries(Object.entries(copy.planBlockMeta || {}).map(([key, meta]) => {
      const {startDate:blockStart, endDate:blockEnd, status, ...rest} = meta || {}, first = dates.iso(blockStart), last = dates.iso(blockEnd);
      return [key, start && anchor && first && last ? {...rest, startDate:moved(first), endDate:moved(last)} : rest];
    }));
    copy.checklist = (copy.checklist || []).map(item => ({...item, checked:false}));
    delete copy.status;
    const currencies = Array.isArray(trip.activeCurrencies) && trip.activeCurrencies.length ? [...trip.activeCurrencies] : [trip.currency || 'KRW'];
    return canonicalTrip({...copy, id, title, startDate:start, endDate:start ? dates.addDays(start, length) : '', isBucketlist:!start, revision:0,
      expenses:[], exchanges:[], journals:{}, momentEntries:[], activeCurrencies:currencies});
  }
  // journals: false 보내지 않음 / 'shared' 공유 표시한 순간만 / true 나만 보기 기록까지 모두
  // finances: false 보내지 않음 / 'shared' 함께 쓴 지출의 정산에 필요한 칸만 / true 지출·환전·지갑 모두
  function snapshot(trip, {journals: scope = false, finances = false} = {}) {
    const journals = scope === true;
    if (!trip || typeof trip !== 'object' || Array.isArray(trip)) throw new Error('여행 자료 형식을 확인해 주세요.');
    const fields = [...PLAN_FIELDS, ...(journals ? ['journals','activityRecords','momentEntries'] : []), ...(finances === 'shared' ? ['expenses','splitPeople'] : finances ? MONEY_FIELDS : [])];
    const result = {};
    fields.forEach(key => {
      if (trip[key] !== undefined) result[key] = projectFields(clone(trip[key]), !journals && PLAN_FIELDS.includes(key));
    });
    result.journals = journals ? result.journals || {} : {};
    result.momentEntries = journals ? result.momentEntries || [] : scope === 'shared' ? clone(sharedMoments(trip).map(publicMoment)) : [];
    result.expenses = finances ? result.expenses || [] : [];
    if (finances === 'shared') result.expenses = result.expenses.filter(expense => split().isShared(expense)).map(expense => pick(expense, SHARED_EXPENSE_FIELDS));
    if (result.splitPeople) result.splitPeople = split().peopleToSend({...trip, splitPeople:result.splitPeople});
    result.exchanges = finances ? result.exchanges || [] : [];
    // 선택하지 않은 개인 기록의 내용·형식은 일정 사본 검증에 참여하지 않는다.
    // 정규화가 잘못된 원본 구조를 기본값으로 바꾸기 전에 실제 전송 자료를 검증한다.
    validateTrip(result);
    for (const expense of result.expenses || []) delete expense.expensePhotoArchive;
    // 적용된 AI 작업, 인증 정보 및 서버 멤버십은 내보내지 않는다.
    return canonicalTrip(result);
  }
  // 받은 사본을 다시 보낼 때 처음 만든 여행의 ID와 내가 고친 곳을 함께 적는다(v2.8.7, 칸마다 적기는 v2.8.8, domain/share-base.js).
  const shareTrail = (trip, options) => root.SulsulTravel?.TripUpdate?.trail(trip, {finances:!!options.finances, journals:!!options.journals}) || {};
  function create(trip, options = {}, version = '') {
    return {format:'sulsul-trip',schemaVersion:1,ver:version,shareId:root.crypto?.randomUUID?.() || `share-${Date.now()}-${Math.random().toString(36).slice(2)}`,exportedAt:new Date().toISOString(),scope:{journals:options.journals === true,...(options.journals === 'shared' ? {moments:'shared'} : {}),finances:!!options.finances,...(options.finances === 'shared' ? {money:'shared'} : {})},...shareTrail(trip, options),trip:snapshot(trip, options)};
  }
  function parse(text) {
    if (typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES) throw new Error('공유 파일은 20MB 이하만 지원합니다.');
    const payload = JSON.parse(text);
    if (payload.format && payload.format !== 'sulsul-trip') throw new Error('지원하지 않는 공유 형식입니다.');
    if (payload.schemaVersion != null && payload.schemaVersion !== 1) throw new Error('더 최신 앱에서 만든 파일입니다. 앱을 업데이트해 주세요.');
    validateTrip(payload.trip);
    return {...payload,trip:snapshot(payload.trip,{journals:true,finances:true})};
  }
  const api = {MAX_BYTES,MAX_LINK_LENGTH:2000,create,parse,validateTrip,safePhoto,planCopy,sharedMoments};
  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.TripTransfer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
