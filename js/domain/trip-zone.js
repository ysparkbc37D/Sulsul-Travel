/* 여행지의 시간대를 정한다 (v2.8.6에 달력에서 시작, v2.8.8에 나눔, SulsulTravel.TripZone). DOM과 저장소에 의존하지 않는다.
 * 시차를 보이거나 셈하는 화면은 모두 여기에 묻는다: 오늘 탭의 현지 시각과 남은 시간, 일정 글, 달력 파일, 여행 만들기의 시차 안내.
 * v2.8.7까지는 화면마다 따로 정했다. 오늘 탭은 여행에 적힌 시간대만 보아(적는 곳이 없었다) 어느 나라에서나 '한국과 시차 없음'이었다.
 *   zoneFor(trip, day, spot)  일정의 시간대. 찾는 순서: 일정에 적은 시간대 → 한국 시각이라고 적은 메모 → 한국 공항 → 그날 도시의 나라
 *                             → 여행에 적은 시간대 → 여행지가 한 나라면 그 나라. 모르면 빈 글이다.
 *                             시간대가 여럿인 나라는 아는 도시만 쓴다. 하루만 주면 그날 도시의 시간대다.
 *   endZone(trip, day, spot)  비행처럼 도시를 건너는 일정('인천 → 파리')이 끝나는 곳의 시간대
 *   span(trip, day, spot, at) 시작과 끝의 실제 시각(UTC 밀리초). at은 {start, end}(그날 0시부터의 분)
 *   clock(zone, now)          그곳의 지금 시각과 한국과의 차이 {time, gap(분)}
 *   progress(trip, day, spot, at, now) 그 일정이 시작하는 곳의 시계로 본 지금과 끝 {now, end}(그날 0시부터의 분). 남은 시간을 셀 때 쓴다.
 *   ofPlaces(names)           나라와 도시 이름으로 찾은 시간대
 * 지금 쓴 돈과 순간의 날짜·시각은 여기에 묻지 않고 휴대폰 시계를 따른다. 휴대폰은 있는 곳의 시계를 보이므로 공항에서도 맞다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const SEOUL = 'Asia/Seoul', DAY = 86400000;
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
  const KOREAN_AIRPORT = /(인천|김포|김해|청주|\bICN\b|\bGMP\b|\bPUS\b)(?!\s*(?:행|으로|까지|향))/i, KOREAN_PLACE = /인천|김포|김해|청주|서울|부산|한국|\bICN\b|\bGMP\b|\bPUS\b/i;
  // 여행을 만들 때 넣은 '집 출발'·'비행기 탑승' 일정은 한국 시각이라고 메모에 적혀 있다.
  const KOREAN_CLOCK = /^\[[^\]]*한국 KST|^\[(?:입국 수속|여정 마무리|도착|귀가)\] 한국 시각/;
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
    if (KOREAN_CLOCK.test(spot?.memo || spot?.desc || '')) return SEOUL;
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
  function ofPlaces(names, date = '') {
    const places = [...new Set(names.map(line).filter(Boolean))], countries = places.filter(countryOf);
    for (const city of places) { const zone = zoneFor({ countries, days: [] }, { city, date }, null); if (zone) return zone; }
    return '';
  }
  function endZone(trip, day, spot) {
    const start = zoneFor(trip, day, spot), parts = line(spot?.title || spot?.name).split(ARROW);
    if (parts.length < 2) return start;
    const goal = line(parts.at(-1)).replace(/\s*(?:국제)?공항.*$/, '');
    if (KOREAN_PLACE.test(goal)) return SEOUL;
    const own = (Array.isArray(trip.countries) ? trip.countries : []).map(countryOf).filter(Boolean);
    const country = own.find(item => (item.popularCities || []).includes(goal)) || countryOf(goal);
    const there = country ? zoneOfPlace(country.code, [goal]) : '';
    // 도착지를 모르면 그날 머무는 도시로 본다. 한국에서 떠나는 날의 도시는 보통 도착한 곳이다.
    return there || (start === SEOUL ? zoneFor(trip, day, null) || start : start);
  }
  // 떠나는 곳과 내리는 곳의 시계가 다른 이동인가. 이런 일정은 '21:00~16:30'처럼 끝이 빨라도 바른 시각이다(v2.9.5).
  function crosses(trip, day, spot) {
    const zone = T.TripDates.iso(day?.date) ? zoneFor(trip, day, spot) : '';
    return !!zone && endZone(trip, day, spot) !== zone;
  }

  function span(trip, day, spot, at) {
    const date = T.TripDates.iso(day?.date), zone = date && at ? zoneFor(trip, day, spot) : '';
    if (!zone) return null;
    const base = Date.parse(`${date}T00:00:00Z`), start = toUtc(base + at.start * 60000, zone);
    if (at.end === null || at.end === undefined) return { start, end: null };
    const goal = endZone(trip, day, spot);
    let end = toUtc(base + at.end * 60000, goal);
    // 시계가 다른 곳에 내리면 적힌 시각만으로는 며칠째인지 알 수 없다. 떠난 뒤 하루 안에 내리는 날로 맞춘다.
    if (goal !== zone) { while (end <= start) end += DAY; while (end - start > DAY) end -= DAY; }
    return { start, end };
  }
  function progress(trip, day, spot, at, now = new Date()) {
    const real = span(trip, day, spot, at);
    return real && { now: at.start + Math.floor((now.getTime() - real.start) / 60000), end: real.end === null ? null : at.start + (real.end - real.start) / 60000 };
  }
  const gapOf = (at, zone) => (zoneOffset(at, zone) - zoneOffset(at, SEOUL)) / 60000;
  const amountText = gap => { const size = Math.abs(gap); return [Math.floor(size / 60) ? `${Math.floor(size / 60)}시간` : '', size % 60 ? `${size % 60}분` : ''].filter(Boolean).join(' '); };
  const gapText = gap => gap ? `한국보다 ${amountText(gap)} ${gap < 0 ? '느림' : '빠름'}` : '';
  const noonOf = date => Date.parse(`${T.TripDates.iso(date) || '2030-01-01'}T03:00:00Z`);
  const gapOn = (zone, date) => gapOf(noonOf(date), zone);
  function clock(zone, now = new Date()) {
    const at = Math.floor(now.getTime() / 60000) * 60000;
    return { time: T.TripAdapter.localTimeKey(now, zone), gap: Math.round(gapOf(at, zone)) };
  }
  // '일본 표준시 · 한국과 같음', '중부 유럽 하계 표준시 · 한국보다 7시간 느림'
  function zoneText(zone, date) {
    if (!zone) return '';
    if (zone === SEOUL) return '한국 표준시';
    const at = noonOf(date);
    const name = new Intl.DateTimeFormat('ko-KR', { timeZone: zone, timeZoneName: 'long' }).formatToParts(at).find(part => part.type === 'timeZoneName')?.value || zone;
    return `${name} · ${gapText(gapOf(at, zone)) || '한국과 같은 시각'}`;
  }

  const api = Object.freeze({ SEOUL, ZONES, CITY_ZONES, zoneFor, endZone, crosses, span, progress, clock, ofPlaces, gapOn, gapText, zoneText });
  T.TripZone = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
