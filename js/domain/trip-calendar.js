/* 일정을 달력 파일(.ics, RFC 5545)로 만든다 (v2.8.6, SulsulTravel.TripCalendar). DOM과 저장소에 의존하지 않는다.
 * 알림은 넣지 않는다. 휴대폰 달력의 기본 알림에 맡긴다.
 * 시각은 여행지 시각이다. 그대로 적으면 한국에서 넣은 달력이 9시를 한국 9시로 읽으므로, 여행지 시간대를 알면 UTC로 바꿔 적는다.
 *   시간대를 찾는 순서: 일정에 적은 시간대 → 한국 공항 → 그날 도시의 나라 → 여행에 적은 시간대 → 여행지가 한 나라면 그 나라.
 *   시간대가 여럿인 나라는 아는 도시만 쓴다. 모르면 시간대 없이 적고 화면에 알린다.
 * 같은 일정은 UID가 같아 다시 넣으면 달력이 새로 만들지 않고 고친다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const SEOUL = 'Asia/Seoul';
  // 나라 코드와 시간대. 도시를 적은 줄은 그 도시만 쓰고, 나머지 도시는 모르는 것으로 둔다.
  const ZONES = Object.fromEntries((
    'KR Asia/Seoul,JP Asia/Tokyo,TW Asia/Taipei,HK Asia/Hong_Kong,MO Asia/Macau,CN Asia/Shanghai,MN Asia/Ulaanbaatar,TH Asia/Bangkok,VN Asia/Saigon,SG Asia/Singapore,' +
    'PH Asia/Manila,MY Asia/Kuala_Lumpur,LA Asia/Vientiane,KH Asia/Phnom_Penh,MM Asia/Rangoon,BN Asia/Brunei,TL Asia/Dili,IN Asia/Calcutta,NP Asia/Katmandu,MV Indian/Maldives,' +
    'LK Asia/Colombo,BT Asia/Thimphu,UZ Asia/Tashkent,KZ Asia/Almaty,KG Asia/Bishkek,TJ Asia/Dushanbe,BD Asia/Dhaka,PK Asia/Karachi,GE Asia/Tbilisi,AM Asia/Yerevan,AZ Asia/Baku,' +
    'ES Europe/Madrid,PT Europe/Lisbon,FR Europe/Paris,IT Europe/Rome,CH Europe/Zurich,GB Europe/London,DE Europe/Berlin,AT Europe/Vienna,CZ Europe/Prague,HU Europe/Budapest,' +
    'HR Europe/Zagreb,GR Europe/Athens,NL Europe/Amsterdam,BE Europe/Brussels,PL Europe/Warsaw,NO Europe/Oslo,SE Europe/Stockholm,DK Europe/Copenhagen,FI Europe/Helsinki,' +
    'IS Atlantic/Reykjavik,TR Europe/Istanbul,IE Europe/Dublin,SI Europe/Ljubljana,SK Europe/Bratislava,RO Europe/Bucharest,BG Europe/Sofia,RS Europe/Belgrade,BA Europe/Sarajevo,' +
    'ME Europe/Podgorica,MK Europe/Skopje,AL Europe/Tirane,EE Europe/Tallinn,LV Europe/Riga,LT Europe/Vilnius,LU Europe/Luxembourg,MT Europe/Malta,CY Asia/Nicosia,MC Europe/Monaco,' +
    'AD Europe/Andorra,SM Europe/San_Marino,VA Europe/Vatican,LI Europe/Vaduz,PE America/Lima,BO America/La_Paz,AR America/Buenos_Aires,CL America/Santiago,CO America/Bogota,' +
    'CU America/Havana,EC America/Guayaquil,UY America/Montevideo,PY America/Asuncion,CR America/Costa_Rica,PA America/Panama,GT America/Guatemala,BZ America/Belize,' +
    'HN America/Tegucigalpa,SV America/El_Salvador,NI America/Managua,JM America/Jamaica,DO America/Santo_Domingo,BS America/Nassau,PR America/Puerto_Rico,AW America/Aruba,CW America/Curacao,' +
    'NZ Pacific/Auckland,GU Pacific/Guam,MP Pacific/Saipan,FJ Pacific/Fiji,PW Pacific/Palau,NC Pacific/Noumea,PF Pacific/Tahiti,VU Pacific/Efate,WS Pacific/Apia,CK Pacific/Rarotonga,PG Pacific/Port_Moresby,' +
    'SA Asia/Riyadh,AE Asia/Dubai,QA Asia/Qatar,OM Asia/Muscat,JO Asia/Amman,IL Asia/Jerusalem,BH Asia/Bahrain,KW Asia/Kuwait,LB Asia/Beirut,EG Africa/Cairo,MA Africa/Casablanca,TN Africa/Tunis,' +
    'DZ Africa/Algiers,ZA Africa/Johannesburg,NA Africa/Windhoek,BW Africa/Gaborone,ZW Africa/Harare,ZM Africa/Lusaka,KE Africa/Nairobi,TZ Africa/Dar_es_Salaam,MU Indian/Mauritius,SC Indian/Mahe,' +
    'MG Indian/Antananarivo,ET Africa/Addis_Ababa,RW Africa/Kigali,GH Africa/Accra,SN Africa/Dakar,UG Africa/Kampala'
  ).split(',').map(row => row.split(' ')));
  // 시간대가 여럿인 나라의 도시. 앞의 여섯 나라는 여기 없는 도시면 모르는 것으로 둔다(ZONES에 없다).
  const CITY_ZONES = {
    US: { 'America/New_York': ['뉴욕', '보스턴', '워싱턴', '마이애미', '올랜도', '필라델피아', '애틀랜타'], 'America/Chicago': ['시카고', '뉴올리언스', '댈러스', '휴스턴'], 'America/Denver': ['덴버', '솔트레이크'], 'America/Phoenix': ['그랜드캐니언', '피닉스', '세도나'],
      'America/Los_Angeles': ['로스앤젤레스', '샌프란시스코', '라스베이거스', '라스베가스', '시애틀', '샌디에이고', '포틀랜드', '요세미티'], 'Pacific/Honolulu': ['하와이', '호놀룰루', '오아후', '마우이', '빅아일랜드'] },
    CA: { 'America/Vancouver': ['밴쿠버', '빅토리아', '휘슬러'], 'America/Edmonton': ['밴프', '캘거리', '재스퍼', '에드먼턴'], 'America/Toronto': ['토론토', '몬트리올', '퀘벡', '오타와', '나이아가라'], 'America/Halifax': ['핼리팩스'] },
    AU: { 'Australia/Sydney': ['시드니'], 'Australia/Melbourne': ['멜버른'], 'Australia/Brisbane': ['브리즈번', '골드코스트', '케언즈'], 'Australia/Perth': ['퍼스'], 'Australia/Darwin': ['울루루', '다윈'], 'Australia/Adelaide': ['애들레이드'], 'Australia/Hobart': ['호바트', '태즈메이니아'] },
    ID: { 'Asia/Jakarta': ['자카르타', '족자카르타', '반둥'], 'Asia/Makassar': ['발리', '우붓', '롬복', '스미냑', '꾸따', '사누르'] },
    BR: { 'America/Sao_Paulo': ['리우', '상파울루', '이과수', '브라질리아'], 'America/Bahia': ['사우바도르'], 'America/Manaus': ['마나우스'] },
    MX: { 'America/Cancun': ['칸쿤', '플라야델카르멘', '툴룸'], 'America/Mexico_City': ['멕시코시티', '과달라하라', '오아하카'] },
    CL: { 'America/Punta_Arenas': ['토레스', '푼타아레나스', '푸에르토나탈레스'], 'Pacific/Easter': ['이스터'] },
    EC: { 'Pacific/Galapagos': ['갈라파고스'] },
    ES: { 'Atlantic/Canary': ['카나리아', '테네리페', '라스팔마스'] },
    PT: { 'Atlantic/Madeira': ['마데이라', '푼샬'], 'Atlantic/Azores': ['아조레스'] }
  };
  const KOREAN_AIRPORT = /(인천|김포|김해|청주|\bICN\b|\bGMP\b|\bPUS\b)(?!\s*(?:행|으로|까지|향))/i;
  const ARROW = /→|➔|➜|⇒|->/;
  const line = value => String(value ?? '').replace(/\s+/g, ' ').trim();

  function zoneOffset(at, zone) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(at)).map(part => [part.type, Number(part.value)]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - at;
  }
  const validZone = zone => { try { zoneOffset(0, zone); return !!zone; } catch (_) { return false; } };
  // 그 시간대의 벽시계 시각을 UTC 밀리초로 바꾼다. 서머타임이 바뀌는 날도 맞도록 한 번 더 계산한다.
  function toUtc(wall, zone) {
    const first = wall - zoneOffset(wall, zone);
    return wall - zoneOffset(first, zone);
  }

  function countryOf(name) {
    return line(name) ? T.CountryCatalog.resolveCanonicalCountry(line(name))?.country || null : null;
  }
  function zoneOfPlace(code, names) {
    const cities = CITY_ZONES[code];
    const hit = cities && Object.keys(cities).find(zone => cities[zone].some(city => names.some(name => name.includes(city))));
    return hit || ZONES[code] || '';
  }
  // 그 일정의 시간대. 모르면 빈 글이다.
  function zoneFor(trip, day, spot) {
    if (spot?.timeZone && validZone(spot.timeZone)) return spot.timeZone;
    const title = line(spot?.title || spot?.name), origin = title.split(ARROW)[0];
    if (KOREAN_AIRPORT.test(origin) && (ARROW.test(title) || /공항|출발|탑승|도착|귀국|출국|입국/.test(title))) return SEOUL;
    const own = (Array.isArray(trip.countries) ? trip.countries : []).map(countryOf).filter(Boolean);
    const codes = [...new Set(own.map(country => country.code))];
    const tripZone = trip.timeZone && validZone(trip.timeZone) ? trip.timeZone : '';
    if (tripZone && codes.length < 2) return tripZone;
    const names = [spot?.city, day?.city, day?.subCity, day?.hub, day?.loc].map(line).filter(Boolean);
    for (const name of names) {
      // 이과수처럼 두 나라에 있는 도시는 이 여행의 나라를 먼저 본다.
      const country = own.find(item => (item.popularCities || []).includes(name)) || countryOf(name);
      if (!country) continue;
      if (!codes.length || codes.includes(country.code)) { const zone = zoneOfPlace(country.code, names); if (zone) return zone; }
      // 여행지 나라에 없는 도시다(스페인 여행의 리스본). 한 나라로 묶어 짐작하지 않고 모르는 것으로 둔다.
      else if ((country.popularCities || []).includes(name)) return '';
    }
    return tripZone || (codes.length === 1 ? zoneOfPlace(codes[0], names) : '');
  }
  // '일본 표준시 · 한국과 같음', '중부 유럽 하계 표준시 · 한국보다 7시간 느림'
  function zoneText(zone, date) {
    if (!zone) return '';
    if (zone === SEOUL) return '한국 표준시';
    const at = Date.parse(`${T.TripDates.iso(date) || '2030-01-01'}T03:00:00Z`);
    const name = new Intl.DateTimeFormat('ko-KR', { timeZone: zone, timeZoneName: 'long' }).formatToParts(at).find(part => part.type === 'timeZoneName')?.value || zone;
    const gap = (zoneOffset(at, zone) - zoneOffset(at, SEOUL)) / 60000, size = Math.abs(gap);
    const amount = [Math.floor(size / 60) ? `${Math.floor(size / 60)}시간` : '', size % 60 ? `${size % 60}분` : ''].filter(Boolean).join(' ');
    return `${name} · ${gap ? `한국보다 ${amount} ${gap < 0 ? '느림' : '빠름'}` : '한국과 같은 시각'}`;
  }

  const escapeText = value => String(value ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
  // 한 줄은 75바이트를 넘지 않아야 한다. 한글이 가운데서 잘리지 않게 글자 단위로 나눈다.
  function fold(text) {
    const encoder = new TextEncoder(), rows = [];
    let row = '', size = 0;
    for (const char of text) {
      const bytes = encoder.encode(char).length;
      if (size + bytes > 75) { rows.push(row); row = ' '; size = 1; }
      row += char;
      size += bytes;
    }
    return [...rows, row].join('\r\n');
  }
  const stamp = at => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const local = at => stamp(at).replace('Z', '');
  const dateOnly = at => stamp(at).slice(0, 8);

  /* 옵션: zones 여행지 시간대를 쓸지(기본 참), untimed 시각이 없는 일정도 하루 종일로 넣을지(기본 참), notes 메모·팁도 넣을지(기본 거짓).
   * 결과: {text, events:[{dayIndex, date, time, title, zone}], undated 날짜가 없어 뺀 일정 수, unknown 시간대를 모르는 일정 수, untimed 시각이 없는 일정 수} */
  function build(trip, { zones = true, untimed = true, notes = false, now = Date.now() } = {}) {
    const events = [], blocks = [], count = { undated: 0, unknown: 0, untimed: 0 };
    const sequence = Number.isSafeInteger(trip?.planRevision) ? trip.planRevision : 0;
    (Array.isArray(trip?.days) ? trip.days : []).forEach((day, dayIndex) => {
      const date = T.TripDates.iso(day.date), base = date ? Date.parse(`${date}T00:00:00Z`) : NaN;
      for (const spot of (day.spots || []).filter(item => T.LiveItinerary.active(item))) {
        if (!date) { count.undated += 1; continue; }
        const at = T.ScheduleOverlap.range(spot), title = line(spot.title || spot.name) || '이름 없는 일정';
        if (!at) { count.untimed += 1; if (!untimed) continue; }
        const zone = at && zones ? zoneFor(trip, day, spot) : '';
        if (at && zones && !zone) count.unknown += 1;
        const when = minutes => { const wall = base + minutes * 60000; return zone ? stamp(toUtc(wall, zone)) : local(wall); };
        const time = at ? [`DTSTART:${when(at.start)}`, at.end === null ? '' : `DTEND:${when(at.end)}`]
          : [`DTSTART;VALUE=DATE:${dateOnly(base)}`, `DTEND;VALUE=DATE:${dateOnly(base + 86400000)}`, 'TRANSP:TRANSPARENT'];
        const place = line(spot.address) || line(spot.city || day.city || day.loc), note = notes ? T.TripText.notesOf(spot).join('\n') : '';
        blocks.push(['BEGIN:VEVENT', `UID:${escapeText(`${trip.id}-${spot.id}`)}@sulsul-travel`, `DTSTAMP:${stamp(now)}`, `SEQUENCE:${sequence}`, ...time,
          `SUMMARY:${escapeText(title)}`, place ? `LOCATION:${escapeText(place)}` : '', note ? `DESCRIPTION:${escapeText(note)}` : '', 'END:VEVENT']);
        events.push({ dayIndex, date, time: at ? line(spot.time) : '', title, zone });
      }
    });
    const rows = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sulsul Travel//Itinerary//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      `X-WR-CALNAME:${escapeText(line(trip?.title) || '여행')}`, ...blocks.flat(), 'END:VCALENDAR'].filter(Boolean);
    return { text: `${rows.map(fold).join('\r\n')}\r\n`, events, ...count };
  }

  const api = Object.freeze({ build, zoneFor, zoneText, ZONES, CITY_ZONES });
  T.TripCalendar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
