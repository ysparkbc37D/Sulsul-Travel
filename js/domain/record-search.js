/* 지출·장소·에세이 찾기 (v2.7.9, SulsulTravel.RecordSearch). 자료와 검색어만 받는 순수 함수다. 화면·저장소를 부르지 않는다.
 * - 띄어 쓴 낱말은 모두 맞아야 한다. 대소문자와 낱말 순서는 상관없다.
 * - 숫자는 이름·메모에 들어 있거나, 두 자리부터는 금액(현지·원화)이 그 숫자로 시작할 때 맞는다.
 *   날짜는 '8월', '12일', '8/12', '2030-08'처럼 적어야 찾는다. 숫자만으로 날짜까지 찾으면 '1'에 거의 모든 지출이 걸린다.
 * - 분류는 화면에 보이는 이름(식비·교통)과 자주 쓰는 다른 이름으로 찾는다. */
(function (root) {
  'use strict';
  const CATEGORY_WORDS = Object.freeze({
    meal: '식사 식비 음식 밥', snack: '간식', beverage: '음료 커피 카페', drink: '술 주류', lodging: '숙소 숙박 호텔', transport: '교통 택시 버스 기차',
    rental: '렌터카', tour: '관광 투어 입장료', shopping: '쇼핑', etc: '기타'
  });
  // 옛 분류 이름(food·hotel …)을 지금 이름으로 바꾸는 표는 여행 자료 계약(trip-adapter.js) 하나만 쓴다.
  const normalizeCategory = value => (root.SulsulTravel?.TripAdapter || (typeof require === 'function' ? require('./trip-adapter.js') : null)).normalizeExpenseCategory(value);
  const text = value => value === null || value === undefined ? '' : String(value).normalize('NFC').toLowerCase();
  const words = query => text(query).trim().split(/\s+/).filter(Boolean);
  const digits = value => String(Math.abs(Number(value) || 0));

  function numberMatches(expense, word, copy) {
    const number = word.replace(/[,₩¥$€]/g, '');
    if (copy.includes(word)) return true;
    return number.length >= 2 && (digits(expense.amount).startsWith(number) || digits(expense.krw).startsWith(number));
  }
  function dateMatches(date, word) {
    const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || '') || [];
    if (!year) return false;
    if (text(date).startsWith(word)) return true;
    const parts = /^(?:(\d{1,2})월)?(?:(\d{1,2})일)?$/.exec(word) || /^(\d{1,2})[./-](\d{1,2})$/.exec(word);
    return !!parts && !!(parts[1] || parts[2]) && (!parts[1] || Number(parts[1]) === Number(month)) && (!parts[2] || Number(parts[2]) === Number(day));
  }
  function expenseMatches(expense, query) {
    const list = words(query);
    if (!list.length) return true;
    if (!expense) return false;
    const copy = [expense.title, expense.memo].map(text).join(' ');
    const category = normalizeCategory(expense.cat || expense.category);
    const labels = text([category, CATEGORY_WORDS[category], expense.curr, expense.type === 'income' ? '수입' : '지출', expense.payMethod === 'cash' ? '현금' : expense.payMethod === 'card' ? '카드' : ''].join(' '));
    return list.every(word => /^[₩¥$€]?\d[\d,]*$/.test(word) ? numberMatches(expense, word, copy) : copy.includes(word) || labels.includes(word) || dateMatches(expense.date, word));
  }
  // 맞는 지출의 원래 순번. 편집·삭제가 전체 목록의 순번을 쓰므로 순번을 돌려준다.
  const expenseIndexes = (expenses, query) => (expenses || []).reduce((found, expense, index) => { if (expenseMatches(expense, query)) found.push(index); return found; }, []);

  /* 여행들의 일정에서 장소를 찾는다. isActive가 거짓인 일정(취소·보관)은 빼고, 한 글자는 너무 많이 걸려 두 글자부터 찾는다. */
  function findSpots(trips, query, { isActive = () => true } = {}) {
    const list = words(query);
    if (!list.length || list.join('').length < 2) return [];
    const found = [];
    for (const trip of trips || []) {
      (trip?.days || []).forEach((day, dayIndex) => (day?.spots || []).forEach(spot => {
        if (!spot || !isActive(spot)) return;
        const copy = [spot.title, spot.desc, spot.description, spot.memo].map(text).join(' ');
        if (list.every(word => copy.includes(word))) found.push({ trip, day, dayIndex, spot, inTitle: list.every(word => text(spot.title).includes(word)) });
      }));
    }
    // 이름에 있는 것을 메모에 있는 것보다 먼저 보인다. 나머지는 여행과 날짜 순서를 지킨다.
    return found.sort((a, b) => Number(b.inTitle) - Number(a.inTitle));
  }

  /* 에세이를 제목·한 줄·본문·태그·날짜에서 찾는다. 예시는 뺀다. 제목이 맞는 글을 먼저, 그다음은 최근 날짜 순으로 보인다. */
  function findEssays(essays, query) {
    const list = words(query);
    if (!list.length || list.join('').length < 2) return [];
    const found = [];
    for (const essay of essays || []) {
      if (!essay || essay.isSample === true) continue;
      const copy = [essay.title, essay.oneLine, essay.body, ...(essay.tags || [])].map(text).join(' ');
      if (list.every(word => copy.includes(word) || dateMatches(essay.date, word))) found.push({ essay, inTitle: list.every(word => text(essay.title).includes(word)) });
    }
    return found.sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || String(b.essay.date || '').localeCompare(String(a.essay.date || '')));
  }

  const api = Object.freeze({ expenseMatches, expenseIndexes, findSpots, findEssays });
  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.RecordSearch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
