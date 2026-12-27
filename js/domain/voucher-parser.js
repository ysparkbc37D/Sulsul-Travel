/* 항공권·숙소·교통·투어 예약 바우처 오프라인 파싱 및 여행 일차 매핑 순수 도메인 모듈 (v2.5.9).
 * DOM·저장소·네트워크에 의존하지 않으며 입력 객체를 변형하지 않는다. */
(function (root) {
  'use strict';

  const MONTHS = Object.freeze({
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  });

  const KIND_META = Object.freeze({
    flight: Object.freeze({ label: '항공', icon: '✈️', spotKind: 'transit', defaultTime: '09:00' }),
    lodging: Object.freeze({ label: '숙소', icon: '🏨', spotKind: 'lodging', defaultTime: '15:00' }),
    train: Object.freeze({ label: '교통', icon: '🚄', spotKind: 'transit', defaultTime: '10:00' }),
    tour: Object.freeze({ label: '투어', icon: '🎟️', spotKind: 'place', defaultTime: '10:00' })
  });

  function sanitizeText(value, maxLen = 140) {
    if (typeof value !== 'string') return '';
    return value
      .replace(/<[^>]*>/g, ' ')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatIsoDate(y, m, d) {
    const year = Number(y), month = Number(m), day = Number(d);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return '';
    if (!Number.isInteger(month) || month < 1 || month > 12) return '';
    if (!Number.isInteger(day) || day < 1 || day > 31) return '';
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return '';
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  function extractDates(text) {
    const found = [];
    const seen = new Set();
    const push = iso => { if (iso && !seen.has(iso)) { seen.add(iso); found.push(iso); } };

    // 1) YYYY-MM-DD / YYYY.MM.DD / YYYY/MM/DD
    for (const m of text.matchAll(/\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\b/g)) {
      push(formatIsoDate(m[1], m[2], m[3]));
    }
    // 2) YYYY년 M월 D일
    for (const m of text.matchAll(/(20\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g)) {
      push(formatIsoDate(m[1], m[2], m[3]));
    }
    // 3) English: 01 May 2030 / May 1, 2030
    for (const m of text.matchAll(/\b(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/gi)) {
      push(formatIsoDate(m[3], MONTHS[m[2].toLowerCase()], m[1]));
    }
    for (const m of text.matchAll(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/gi)) {
      push(formatIsoDate(m[3], MONTHS[m[1].toLowerCase()], m[2]));
    }
    return found;
  }

  /* 시각을 적힌 차례대로 읽어 24시간으로 바꾼다. '15:00', '오후 3:00', '3:00 PM', '저녁 7시 30분'을 읽는다(v3.0.3).
   * v3.0.2까지는 'Check-in 3:00 PM'을 03:00으로 적었다. 오전인지 오후인지 적히지 않은 '7시'는 짐작하지 않는다. */
  const CLOCK = /(?:(오전|새벽|아침|오후|낮|점심|저녁|밤)\s*)?\b(\d{1,2})(?!\d)(?::([0-5]\d)(?!\d)|\s*(시)(?!간)(?:\s*([0-5]?\d)\s*분|\s*(반))?)?(?:\s*([ap])\.?\s?m\b)?/gi;
  function hourOf(hour, word, half) {
    if (hour > 12) return hour < 24 ? hour : -1;
    if (half === 'a' || /오전|새벽|아침/.test(word)) return hour % 12;
    if (half === 'p' || word === '오후') return hour % 12 + 12;
    if (/저녁|밤/.test(word)) return hour === 12 ? 0 : hour >= 5 ? hour + 12 : hour;
    return /낮|점심/.test(word) && hour < 7 ? hour + 12 : hour;
  }
  function extractTimes(text) {
    const times = [];
    for (const [, word = '', digits, minutes, bell, bellMinutes, half, ampm = ''] of text.matchAll(CLOCK)) {
      if (!minutes && !bell && !ampm) continue;
      const vague = bell && !word && !ampm && digits.length === 1 && digits !== '0';
      const hour = vague ? -1 : hourOf(Number(digits), word, ampm.toLowerCase());
      if (hour < 0) continue;
      const value = `${pad2(hour)}:${pad2(minutes || bellMinutes || (half ? 30 : 0))}`;
      if (!times.includes(value)) times.push(value);
    }
    return times;
  }

  function extractConfirmationCode(text) {
    const m = text.match(/(?:예약\s*번호|예약\s*코드|확인\s*번호|Booking\s*(?:ID|No\.?|Ref|Code)|Confirmation\s*(?:No\.?|Code|#)?|PNR|Ref(?:erence)?\s*(?:No\.?|Code)?)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,19})/i);
    return m ? sanitizeText(m[1].toUpperCase(), 24) : '';
  }

  function detectKind(segment) {
    const lower = segment.toLowerCase();
    const hasFlightCode = /\b(?:KE|OZ|JL|NH|LJ|TW|7C|BX|ZE|RS|SQ|TG|CX|CI|BR|AF|LH|BA|KL|UA|AA|DL|AC|LA|AR|AV|EK|QR|TK|VN|VJ|PR|QF|NZ|MH|GA|CA|MU|CZ|HX)\s?\d{2,4}\b/.test(segment);
    const hasAirportPair = /\b[A-Z]{3}\s*(?:->|→|-|–|to)\s*[A-Z]{3}\b/.test(segment);
    if (hasFlightCode || hasAirportPair || /(?:항공권|항공편|탑승|출발편|귀국편|e-?ticket|flight|boarding|airline)/i.test(lower)) {
      return 'flight';
    }
    if (/(?:호텔|숙소|리조트|게스트하우스|민박|에어비앤비|체크인|체크아웃|hotel|resort|hostel|airbnb|ryokan|check-?in|check-?out|agoda|booking\.com|expedia)/i.test(lower)) {
      return 'lodging';
    }
    if (/(?:기차|열차|신칸센|유로스타|버스|페리|ktx|srt|shinkansen|eurostar|tgv|rail|train|ferry|bus\s*ticket)/i.test(lower)) {
      return 'train';
    }
    return 'tour';
  }

  // 한 줄에 이어 적은 확인서에서는 날짜나 체크인이 나오기 앞까지가 이름이다. '신주쿠 그랜드 호텔 체크인 2030-05-01 15:00 체크아웃 2030-05-03'
  const nameOnly = line => line.split(/\s*(?:[|·]|체크인|체크아웃|입실|퇴실|예약\s*번호|확인\s*번호|check-?\s?in|check-?\s?out|booking\s*(?:id|no|ref|code)|confirmation|20\d{2}\s*[-./년])/i)[0].trim() || line;

  function extractHotelName(segment) {
    const labeled = segment.match(/(?:숙소명?|호텔명?|Property|Hotel|Accommodation)\s*[:：]\s*([^\n\r]+)/i);
    if (labeled) return nameOnly(sanitizeText(labeled[1], 70));
    const lines = segment.split(/\r?\n/).map(l => sanitizeText(l, 80)).filter(Boolean);
    for (const line of lines) {
      if (/(?:호텔|리조트|료칸|호스텔|게스트하우스|펜션|스테이|hotel|resort|inn|suites?|ryokan|hostel|lodge|villa|palace|marriott|hilton|hyatt|sheraton|ibis|novotel|toyoko|dormy|apa\s)/i.test(line)) {
        if (!/^(?:예약|확인|체크인|체크아웃|booking|confirmation|check-?in|check-?out)/i.test(line)) {
          return nameOnly(line).slice(0, 70);
        }
      }
    }
    return '';
  }

  function extractTourOrTrainTitle(segment, kind) {
    const labeled = segment.match(/(?:상품명|투어명|티켓명|일정명|노선|열차|Ticket|Tour|Activity|Event|Route)\s*[:：]\s*([^\n\r]+)/i);
    if (labeled) return nameOnly(sanitizeText(labeled[1], 70));
    const lines = segment.split(/\r?\n/).map(l => sanitizeText(l, 70)).filter(l => l.length >= 2);
    for (const line of lines) {
      if (!/^(?:20\d{2}[-./년]|예약\s*번호|확인\s*번호|booking|confirmation|pnr|ref)/i.test(line)) {
        return nameOnly(line);
      }
    }
    return kind === 'train' ? '열차·교통 예약' : '예약 투어·입장권';
  }

  function parseSegment(segment, index) {
    const cleanBlock = String(segment || '').trim();
    if (!cleanBlock || cleanBlock.length < 4) return null;

    const kind = detectKind(cleanBlock);
    const meta = KIND_META[kind] || KIND_META.tour;
    const dates = extractDates(cleanBlock);
    const times = extractTimes(cleanBlock);
    const code = extractConfirmationCode(cleanBlock);
    // 날짜도 번호도 없는 글은 예약인지 알 수 없다. '내일 저녁 7시에 만나요' 같은 대화도 골라 두지 않는다(v3.0.3).
    const flightLike = /\b(?:[A-Z]{2}|7C)\s?\d{2,4}\b|\b[A-Z]{3}\s*(?:->|→|-|–|to)\s*[A-Z]{3}\b/.test(cleanBlock) && kind === 'flight';
    const booked = kind !== 'tour' || /투어|입장|관람|공연|티켓|예약|예매|tour|ticket|admission|booking|reservation/i.test(cleanBlock);
    const sure = !!(dates.length || code || flightLike || (times.length && booked));
    const primaryDate = dates[0] || '';
    const secondaryDate = dates.length > 1 ? dates[1] : '';
    const timeRange = times.length >= 2 ? `${times[0]} ~ ${times[1]}` : (times[0] || meta.defaultTime);

    let title = '';
    const memoParts = [];

    if (kind === 'flight') {
      const flightMatch = cleanBlock.match(/\b([A-Z]{2}|7C)\s?(\d{2,4})\b/);
      const routeMatch = cleanBlock.match(/\b([A-Z]{3})\s*(?:->|→|-|–|to)\s*([A-Z]{3})\b/);
      const flightNo = flightMatch ? `${flightMatch[1]}${flightMatch[2]}` : '';
      const route = routeMatch ? `${routeMatch[1]} → ${routeMatch[2]}` : '';
      title = sanitizeText([flightNo ? `${flightNo} 항공편` : '항공편', route ? `(${route})` : ''].filter(Boolean).join(' '), 80);
      if (times.length >= 2) memoParts.push(`운항 시각: ${times[0]} ~ ${times[1]}`);
      if (code) memoParts.push(`예약번호(PNR): ${code}`);
    } else if (kind === 'lodging') {
      const hotel = extractHotelName(cleanBlock) || '예약 숙소';
      title = sanitizeText(`${hotel} 체크인`, 80);
      if (secondaryDate || times[1]) memoParts.push(`체크아웃: ${[secondaryDate, times[1]].filter(Boolean).join(' ')}`);
      if (code) memoParts.push(`예약번호: ${code}`);
    } else {
      title = extractTourOrTrainTitle(cleanBlock, kind);
      if (code) memoParts.push(`예약번호: ${code}`);
    }

    if (primaryDate) memoParts.push(`바우처 날짜: ${primaryDate}`);

    return {
      id: `vch_${index + 1}`,
      kind,
      spotKind: meta.spotKind,
      icon: meta.icon,
      label: meta.label,
      title: title || `${meta.label} 예약`,
      date: primaryDate,
      endDate: secondaryDate,
      // 숙소의 두 시각은 다른 날의 들어가고 나가는 시각이다. '15:00 ~ 11:00'처럼 하루 안의 일정으로 적지 않는다.
      time: kind === 'lodging' ? times[0] || meta.defaultTime : timeRange,
      confirmationCode: code,
      memo: sanitizeText(memoParts.join(' · '), 200),
      timeMissing: !times.length,
      unsure: !sure,
      selected: sure
    };
  }

  function splitSegments(rawText) {
    const normalized = String(rawText || '').replace(/\r\n?/g, '\n').trim();
    if (!normalized) return [];
    // 구분선(---, ===) 또는 빈 줄 2개 이상으로 복수 바우처 분리
    const byDivider = normalized.split(/\n\s*(?:[-=─━]{3,})\s*\n|\n{2,}/).map(s => s.trim()).filter(Boolean);
    return byDivider.length ? byDivider : [normalized];
  }

  function parseText(rawText) {
    const segments = splitSegments(rawText);
    const items = [];
    for (let i = 0; i < segments.length; i++) {
      const parsed = parseSegment(segments[i], items.length);
      if (parsed) items.push(parsed);
    }
    return items;
  }

  function normalizeAiItems(rawItems) {
    if (!Array.isArray(rawItems)) return [];
    const items = [];
    for (let i = 0; i < rawItems.length; i++) {
      const src = rawItems[i];
      if (!src || typeof src !== 'object') continue;
      const rawKind = String(src.kind || src.type || 'tour').toLowerCase();
      const kind = KIND_META[rawKind] ? rawKind : (rawKind.includes('flight') ? 'flight' : rawKind.includes('hotel') || rawKind.includes('lodg') ? 'lodging' : rawKind.includes('train') || rawKind.includes('bus') ? 'train' : 'tour');
      const meta = KIND_META[kind];
      const title = sanitizeText(String(src.title || src.name || ''), 80);
      if (!title) continue;
      const dateStr = typeof src.date === 'string' ? (extractDates(src.date)[0] || '') : '';
      const endDateStr = typeof src.endDate === 'string' ? (extractDates(src.endDate)[0] || '') : '';
      const timeStr = sanitizeText(String(src.time || meta.defaultTime), 24) || meta.defaultTime;
      const code = sanitizeText(String(src.confirmationCode || src.code || ''), 24);
      const memoBase = sanitizeText(String(src.memo || ''), 160);
      const memoParts = [];
      if (memoBase) memoParts.push(memoBase);
      if (code && !memoBase.includes(code)) memoParts.push(`예약번호: ${code}`);
      if (endDateStr && !memoBase.includes(endDateStr)) memoParts.push(`종료/체크아웃: ${endDateStr}`);
      items.push({
        id: `vch_ai_${items.length + 1}`,
        kind,
        spotKind: meta.spotKind,
        icon: meta.icon,
        label: meta.label,
        title,
        date: dateStr,
        endDate: endDateStr,
        time: timeStr,
        confirmationCode: code,
        memo: sanitizeText(memoParts.join(' · '), 200),
        timeMissing: !src.time,
        selected: true
      });
    }
    return items;
  }

  function resolveDayDate(trip, day, idx) {
    if (day && typeof day.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day.date)) return day.date;
    if (trip && typeof trip.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(trip.startDate)) {
      const [y, m, d] = trip.startDate.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d + idx));
      return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
    return '';
  }

  function mapToTripDays(items, trip) {
    const days = Array.isArray(trip?.days) ? trip.days : [];
    const dayDates = days.map((day, idx) => resolveDayDate(trip, day, idx));
    return (Array.isArray(items) ? items : []).map(item => {
      let dayIndex = 0;
      let matchedByDate = false;
      if (item.date && dayDates.length) {
        const found = dayDates.indexOf(item.date);
        if (found >= 0) {
          dayIndex = found;
          matchedByDate = true;
        }
      }
      return {
        ...item,
        dayIndex: days.length ? Math.min(Math.max(0, dayIndex), days.length - 1) : 0,
        matchedByDate
      };
    });
  }

  function buildSpotFromVoucher(item) {
    const meta = KIND_META[item?.kind] || KIND_META.tour;
    const rawTime = sanitizeText(String(item?.time || meta.defaultTime), 24) || meta.defaultTime;
    return {
      id: `spot_vch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      time: rawTime,
      title: sanitizeText(String(item?.title || meta.label).replace(/^(?:✈️|🏨|🚄|🎟️)\s*/, ''), 90),
      typeIcon: meta.icon,
      kind: meta.spotKind,
      fixed: true,
      completed: false,
      memo: sanitizeText(String(item?.memo || ''), 200),
      source: 'voucher'
    };
  }

  const api = Object.freeze({
    KIND_META,
    sanitizeText,
    extractDates,
    extractTimes,
    extractConfirmationCode,
    parseText,
    normalizeAiItems,
    mapToTripDays,
    buildSpotFromVoucher
  });

  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.VoucherParser = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
