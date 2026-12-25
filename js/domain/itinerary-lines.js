/* 붙여넣은 여러 줄을 날짜별 일정으로 나눈다 (v2.8.6, SulsulTravel.ItineraryLines). DOM과 저장소에 의존하지 않는다.
 * 블로그·메모·표·이 앱이 보낸 글을 읽는다. 외부 서비스에 보내지 않고 정해진 규칙으로만 나눈다.
 *   날짜 줄: 1일차 · Day 1 · 첫째 날 · 2030-08-01 · 8월 1일(목) · 8/1
 *   시각: 09:00 · 9시 30분 · 오후 2시~4시 · 2:30 PM · 익일 00:30 · 25:00
 * 짐작한 것(오전·오후)은 guessed로 알리고, 넣지 않은 줄은 skipped로 돌려준다. 확인은 화면이 받는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const live = () => T.LiveItinerary || (typeof require === 'function' ? require('./live-itinerary.js') : null);
  const MAX_ENTRIES = 200, TITLE_MAX = 200, MEMO_MAX = 2000, LONG_TITLE = 60;
  const ORDINALS = ['첫', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  const WEEKDAY = '(?:\\s*(?:\\(\\s*[일월화수목금토](?:요일)?\\s*\\)|\\[\\s*[일월화수목금토]\\s*\\]|[일월화수목금토]요일|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\\.?))?';
  const BOUND = '(?=$|[\\s\\u0001:：,.·\\-–—|/()\\[\\]~])';
  const MERIDIEM = '(오전|오후|새벽|아침|낮|저녁|밤|am|pm|a\\.m\\.|p\\.m\\.)';
  const NEXT_DAY = '((?:\\+\\s*1\\s*일|익일|다음\\s*날|D\\+1)\\s*)?';
  // 시각 하나: [다음 날, 오전·오후, 시(콜론), 분(콜론), 시(한글), 분(한글), 반, 뒤의 am·pm, 시(영어), 영어 am·pm]
  const CLOCK = `${NEXT_DAY}(?:${MERIDIEM}\\s*)?(?:(\\d{1,2})\\s*[:：]\\s*([0-5]\\d)(?!\\d)|(\\d{1,2})\\s*시(?!간|장|즌|리)(?:\\s*([0-5]?\\d)\\s*분|\\s*(반)(?![가-힣]))?|(\\d{1,2})(?=\\s*[ap]\\.?m\\b))(?:\\s*(am|pm|a\\.m\\.|p\\.m\\.)(?![a-z]))?`;
  const DASH = '\\s*(?:~|～|–|—|-|→|부터)\\s*';
  const TIME = new RegExp(`${CLOCK}(?:${DASH}${CLOCK}(?:\\s*까지)?)?`, 'i');
  const TIME_AT_START = new RegExp(`^${TIME.source}`, 'i');
  const NOTE = /^(?:※|↳|ㄴ\s|└|➥|\(|영업|운영|오픈|휴무|브레이크|라스트|주소|위치|전화|연락처|예약\s*번호|예약\s*필수|입장료|요금|가격|비용|예산|소요|팁|tip\b|메모|참고|주의|준비물|추천\s*메뉴|https?:\/\/)/i;
  const DROP = /^(?:아직 정한 일정이 없습니다\.?|시각은 현지 기준입니다\.?|[-=_*~─━]{2,})$/;

  const clean = value => String(value ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\u00A0/g, ' ');
  // 줄머리의 글머리표·번호·그림 글자를 뗀다. '1.'과 '1)'은 뗀 뒤 남는 글이 있을 때만 번호로 본다.
  function stripBullet(text) {
    let value = text, before;
    do {
      before = value;
      value = value.replace(/^(?:[-•●○◦▪▫■□◆◇▶▷►➤★☆✓✔☑✅*·>]+\s*|#{1,6}\s+|[①-⑳]\s*|\d{1,2}[.)]\s+(?=\S)|(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\uFE0F|\u20E3)+\s*)/u, '');
    } while (value !== before);
    return value.replace(/\*\*|__/g, '').trim();
  }

  function dateKey(year, month, day) {
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : '';
  }
  // 해가 없는 날짜는 여행 날짜에서 월·일이 같은 하루를 찾는다. 없으면 여행이 시작하는 해로 본다.
  function resolveDate(year, month, day, days) {
    const suffix = `-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const index = days.findIndex(item => year ? item.date === `${year}${suffix}` : String(item.date || '').endsWith(suffix));
    const base = Number(String(days.find(item => item.date)?.date || '').slice(0, 4)) || new Date().getFullYear();
    const key = dateKey(year || base, month, day);
    return key ? { index: index < 0 ? null : index, label: `${month}월 ${day}일` } : null;
  }

  // 줄머리의 날짜 표시. {index: 여행의 몇 번째 하루(없으면 null), label, rest} 또는 null.
  function header(text, days) {
    let index = null, label = '', rest = text, found = false;
    const take = (pattern, use) => {
      const match = pattern.exec(rest);
      const value = match && use(match);
      if (!value) return false;
      if (index === null) index = value.index;
      label = label || value.label;
      rest = rest.slice(match[0].length).replace(/^[\s\u0001:：,.·\-–—|/)\]]+/, '');
      found = true;
      return true;
    };
    const byNumber = number => number < 1 ? null : { index: findNumber(days, number), label: `${number}일차` };
    const number = () => take(new RegExp(`^[\\[(]?(?:제\\s*)?(\\d{1,2})\\s*일\\s*(?:차|째)${BOUND}`), match => byNumber(Number(match[1])))
      || take(new RegExp(`^[\\[(]?(?:day|d)\\s*[-.#]?\\s*(\\d{1,2})${BOUND}`, 'i'), match => byNumber(Number(match[1])))
      || take(new RegExp(`^(${ORDINALS.join('|')})(?:째|쨋|쩨)?\\s*날${BOUND}`), match => byNumber(ORDINALS.indexOf(match[1]) + 1))
      || take(new RegExp(`^마지막\\s*날${BOUND}`), () => ({ index: days.length ? days.length - 1 : null, label: '마지막 날' }));
    const date = () => take(new RegExp(`^[\\[(]?(\\d{4})\\s*[-./년]\\s*(\\d{1,2})\\s*[-./월]\\s*(\\d{1,2})\\s*일?${WEEKDAY}`, 'i'), match => resolveDate(Number(match[1]), Number(match[2]), Number(match[3]), days))
      || take(new RegExp(`^[\\[(]?(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일${WEEKDAY}`, 'i'), match => resolveDate(0, Number(match[1]), Number(match[2]), days))
      || take(new RegExp(`^[\\[(]?(\\d{1,2})[/.](\\d{1,2})(\\s*\\(?\\s*[일월화수목금토](?:요일)?\\s*\\)?)?(?=$|[\\s\\u0001:：,·\\-–—|(\\]])(?!\\s*(?:시간|분|초|km|kg|m\\b|만|천|원|유로|엔|달러|배|박|인|명|층|회|점))`, 'i'),
        // '3/4 정도'처럼 날짜가 아닌 숫자가 있어 요일이 붙었거나 여행 날짜와 맞을 때만 날짜로 본다.
        match => { const value = resolveDate(0, Number(match[1]), Number(match[2]), days); return value && (match[3] || value.index !== null) ? value : null; });
    if (number()) date(); else if (date()) number();
    return found ? { index, label, rest: rest.replace(/^[\s\u0001]+/, '') } : null;
  }
  function findNumber(days, number) {
    const index = days.findIndex((day, position) => (Number(day.dayNum) || position + 1) === number);
    return index < 0 ? null : index;
  }

  const pad = value => String(value).padStart(2, '0');
  const format = total => `${total >= 1440 ? `+${Math.floor(total / 1440)}일 ` : ''}${pad(Math.floor(total % 1440 / 60))}:${pad(total % 60)}`;
  // 시각 하나를 분으로 바꾼다. bare는 오전·오후를 적지 않은 1~9시(3시, 3:00)다. 잘못된 시각이면 null.
  function clockOf(part) {
    const [next, before, colonHour, colonMinute, koreanHour, koreanMinute, half, after, shortHour] = [part[0], part[1], part[2], part[3], part[4], part[5], part[6], part[8], part[7]];
    const digits = colonHour ?? koreanHour ?? shortHour;
    if (digits === undefined) return null;
    let hour = Number(digits), days = next ? 1 : 0;
    const minute = half ? 30 : Number(colonMinute ?? koreanMinute ?? 0), mark = String(after || before || '').toLowerCase().replace(/\./g, '');
    if (hour > 29 || minute > 59) return null;
    if (hour >= 24) { days += 1; hour -= 24; }
    else if (mark && hour <= 12) {
      if (['오후', '저녁', 'pm'].includes(mark)) hour = hour === 12 ? 12 : hour + 12;
      else if (mark === '낮') hour = hour <= 6 ? hour + 12 : hour;
      else if (mark === '밤') { if (hour >= 6 && hour < 12) hour += 12; else { days += 1; hour %= 12; } }
      else hour %= 12; // 오전·새벽·아침·am
    }
    return { total: days * 1440 + hour * 60 + minute, bare: !mark && !next && hour >= 1 && hour <= 9 && !digits.startsWith('0'), korean: colonHour === undefined, zero: !mark && !next && digits.startsWith('0'), mark };
  }
  /* 앞 일정보다 이른 시각은 오후나 다음 날을 줄여 적은 것으로 본다('11시, 1시, 3시' / '22:00, 01:00').
   * 오전·오후 없이 적은 1시~4시는 앞 일정과 순서가 맞지 않아도 오후로 본다('14:00 도착, 1시 점심'). 짐작했으면 guessed가 true다. */
  function timeOf(match, previous) {
    const start = clockOf(match.slice(1, 10));
    if (!start) return null;
    let from = start.total, guessed = false;
    const early = from < 300, follows = previous !== null && from < previous;
    let shift = 0;
    // '22:00' 다음의 '새벽 1시'도 다음 날이다(v2.8.8). '밤 1시'는 clockOf가 이미 다음 날로 본다.
    if (follows && early && previous >= 1200 && (start.bare || start.zero || ['새벽', '오전', 'am'].includes(start.mark))) shift = 1440;
    else if (start.bare && (follows ? early || from + 720 >= previous : early && start.korean)) shift = 720;
    if (shift) { from += shift; guessed = true; }
    let to = null;
    const end = clockOf(match.slice(10, 19));
    if (end) {
      to = end.total;
      if (to < from && end.bare && to + 720 > from) to += 720;
      if (to <= from) to = to < 1440 ? live().endAfter(from, to) : null;
    }
    return { from, guessed, reversed: !!end && to === null, text: to === null || to >= 2880 ? format(from) : `${format(from)}~${format(to)}` };
  }

  function categoryOf(title) {
    if (/(체크\s*인|체크\s*아웃|숙소|호텔|호스텔|리조트|료칸|에어비앤비|게스트하우스|\bhotel\b|\bcheck[- ]?(?:in|out)\b)/i.test(title)) return 'lodging';
    if (/(점심|조식|중식|석식|식사|맛집|레스토랑|식당|카페|브런치|디저트|베이커리|타파스|\b(?:breakfast|brunch|lunch|dinner|cafe|restaurant)\b)/i.test(title) || /^(?:아침|저녁)\s*(?:$|[:：,(])/.test(title)) return 'food';
    if (/(공항|항공|비행기|탑승|기차|열차|KTX|SRT|신칸센|고속철|버스|지하철|택시|페리|이동|환승|➔|→|\b(?:airport|flight|train|bus|ferry)\b)/i.test(title)) return 'flight';
    if (/(쇼핑|백화점|시장|마트|아울렛|면세|기념품)/.test(title)) return 'shopping';
    return 'tour';
  }

  /* days: 여행의 하루 배열({date, dayNum}), dayIndex: 날짜 표시가 없는 줄을 넣을 하루.
   * 결과: {groups:[{dayIndex, label, entries:[{time, title, memo, cat, guessed}]}], skipped:[줄], count, more}
   * 여행에 없는 날짜의 줄은 dayIndex가 null이다. 화면에서 고르게 한다. */
  function parse(text, { days = [], dayIndex = 0 } = {}) {
    const groups = [], skipped = [];
    let group = null, title = '', waiting = null, last = null, lastIndent = 0, previous = null, count = 0, more = 0;
    const openGroup = (index, label) => {
      group = groups.find(item => index === null ? item.dayIndex === null && item.label === label : item.dayIndex === index);
      if (!group) groups.push(group = { dayIndex: index, label, entries: [] });
      last = null;
      previous = null;
    };
    const add = (name, time, memo = '') => {
      if (!group) openGroup(dayIndex, '');
      if (count >= MAX_ENTRIES) { more += 1; return; }
      let label = name.replace(/\s+/g, ' ').trim(), note = memo;
      const cut = label.length > LONG_TITLE ? /\s+[-–—|]\s+|\s*[:：]\s+/.exec(label) : null;
      if (cut && cut.index >= 2 && cut.index <= LONG_TITLE) { note = [label.slice(cut.index + cut[0].length), note].filter(Boolean).join('\n'); label = label.slice(0, cut.index); }
      if (label.length > TITLE_MAX) { note = [label, note].filter(Boolean).join('\n'); label = `${label.slice(0, TITLE_MAX - 1)}…`; }
      last = { time: time?.text || '', title: label, memo: note.slice(0, MEMO_MAX), cat: categoryOf(label), guessed: !!time?.guessed, reversed: !!time?.reversed };
      if (time) previous = time.from;
      group.entries.push(last);
      count += 1;
    };
    const addMemo = value => { last.memo = [last.memo, value.replace(/\u0001/g, ' ').replace(/\s+/g, ' ').trim()].filter(Boolean).join('\n').slice(0, MEMO_MAX); };
    // 날짜 옆에 적힌 글은 아래에 일정이 있으면 그날의 제목이고, 없으면 그 글이 일정이다.
    const dropTitle = () => { if (title) skipped.push(title); title = ''; };
    const settleTitle = () => {
      const parts = title ? splitRoute(title) : [];
      title = '';
      for (const part of parts) add(part, null);
    };
    const settleTime = () => { if (waiting) skipped.push(waiting.text); waiting = null; };

    for (const raw of clean(text).split(/\r\n|\r|\n/)) {
      const indent = /^[ \t]*/.exec(raw)[0].replace(/\t/g, '  ').length;
      const bulleted = raw.trim();
      let line = stripBullet(bulleted.replace(/\t+/g, '\u0001'));
      if (!line.replace(/\u0001/g, '').trim()) continue;
      if (DROP.test(line)) { dropTitle(); continue; }
      const twoDates = /(\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}[-./]\d{1,2}[-./]\d{1,2}).*[~～–-].*(\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}[-./]\d{1,2})/.test(line);
      const boxed = /^\[[^\]]+\]$/.test(line), found = twoDates ? null : header(line, days);
      // 맨 위의 '[여행 이름]'과 여행 기간은 일정이 아니다. '[2일차]'는 날짜 줄이다.
      if (!groups.some(item => item.entries.length) && !title && (twoDates || boxed && !found)) { skipped.push(line); continue; }
      if (found) {
        settleTime();
        settleTitle();
        openGroup(found.index, found.label);
        if (!found.rest) continue;
        line = boxed ? found.rest.replace(/\]$/, '').trim() : found.rest;
        if (!TIME_AT_START.test(line)) { title = line.replace(/\u0001/g, ' ').trim(); continue; }
      }
      line = line.replace(/^(?:시간|시각)\s*미정[\s\u0001:：-]*(?=\S)/, '');
      const isNote = NOTE.test(line);
      if (last && !waiting && (isNote || (indent >= lastIndent + 2 && !TIME_AT_START.test(line)))) { addMemo(line); continue; }
      let match = isNote ? null : TIME_AT_START.exec(line), name = line, time = null;
      if (!match && !isNote) {
        const inside = TIME.exec(hideNotes(line));
        // 이름에 붙은 숫자가 아니라 따로 적은 시각일 때만 쓴다.
        if (inside && (/[:：]/.test(inside[0]) || /[\s(\u0001]$/.test(line.slice(0, inside.index)))) match = inside;
      }
      if (match) time = timeOf(match, previous);
      if (time) {
        const before = line.slice(0, match.index).replace(/[\s(\[\u0001,]+$/, '');
        const after = line.slice(match.index + match[0].length).replace(/^(?:에|쯤|경|부터|까지)(?=[\s\u0001,]|$)/, '').replace(/^[\s\u0001~～:：,.·\-–—|)\]]+/, '');
        name = before ? [before, after].filter(Boolean).join(' ') : after;
      }
      dropTitle();
      if (!name.replace(/\u0001/g, '').trim()) { settleTime(); waiting = time; continue; }
      if (!time && waiting) time = waiting;
      else if (waiting) skipped.push(waiting.text);
      waiting = null;
      const cells = name.split('\u0001').map(cell => cell.trim()).filter(Boolean);
      const memo = cells.slice(1).join(' · ');
      if (time) add(cells[0], time, memo);
      else splitRoute(cells[0]).forEach((part, index, parts) => add(part, null, index === parts.length - 1 ? memo : ''));
      lastIndent = indent;
    }
    settleTime();
    settleTitle();
    return { groups: groups.filter(item => item.entries.length), skipped, count, more };
  }
  /* '성당 (09:00 오픈)'의 시각은 가는 시각이 아니라 그곳의 정보다(v2.8.8). 자리를 지키며 가려서 시각으로 읽지 않고 이름에 남긴다.
   * '성당 (09:00)'과 '성당 (09:00~10:00)'처럼 시각만 있는 괄호는 가는 시각으로 읽는다. */
  const ONLY_TIME = new RegExp(`^\\s*${TIME.source}\\s*$`, 'i');
  const hideNotes = line => line.replace(/\(([^()]*)\)|\[([^[\]]*)\]/g, (whole, round, square) => ONLY_TIME.test(round ?? square) ? whole : '\u0002'.repeat(whole.length));

  // '람블라스 → 보케리아 → 고딕 지구'처럼 화살표가 둘 이상이면 곳마다 나눈다. 하나면 이동 일정으로 둔다.
  function splitRoute(text) {
    const parts = text.split(/\s*(?:→|➔|➜|➡️?|⇒|->|=>)\s*/).map(part => part.trim()).filter(Boolean);
    return parts.length > 2 ? parts : [text];
  }

  /* 확인한 묶음을 한 번에 넣는 명령으로 바꾼다. 시각이 있으면 시간순 자리에, 없으면 바로 앞 줄의 일정 뒤에 둔다.
   * groups: [{dayId, entries:[{time, title, memo, cat, icon}]}], makeId: 새 일정 ID를 만드는 함수. */
  function toCommand(groups, makeId) {
    const commands = [];
    for (const { dayId, entries } of groups) {
      let anchorId = null;
      for (const entry of entries) {
        const id = makeId(), placement = entry.time ? { position: 'time' } : anchorId ? { position: 'after', anchorId } : { position: 'end' };
        commands.push({ type: 'insert', dayId, item: { id, title: entry.title, time: entry.time, cat: entry.cat, typeIcon: entry.icon, desc: entry.memo }, ...placement });
        anchorId = id;
      }
    }
    return { type: 'batch', commands };
  }

  const api = Object.freeze({ parse, toCommand, categoryOf, MAX_ENTRIES });
  T.ItineraryLines = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
