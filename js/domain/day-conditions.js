/* 하루의 고도·날씨·옷차림 안내를 찾는다 (v2.9.6, SulsulTravel.DayConditions). DOM과 저장소에 의존하지 않는다.
 * 계획 탭의 일정표와 오늘 탭이 함께 쓴다(PlanTimeline.dayConditions).
 *   find(trip, day) → {altitude, climate}. 모르면 null이다. 기본값을 지어내지 않는다.
 * v2.9.5까지는 장소 이름의 일부만 보았다. 한겨울 밴쿠버에 '가을 10~15°C'가, 스페인 산티아고 데 콤포스텔라에 칠레의 해발이,
 * 스위스의 빙하와 오사카의 '토레스 바'에 파타고니아 옷차림이 나왔다. 그래서 줄마다 나라를 적고, 철을 타는 안내에는 달도 적는다.
 * 새 줄을 넣을 때도 나라를 꼭 적는다. 기온을 적은 안내가 한 해 내내 맞지 않으면 맞는 달만 적는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  // 앞에서부터 처음 맞는 것을 쓴다. level: extreme(초고산) · high(고산) · caution(주의) · low, care: 고산 관리 카드를 보일지.
  const ALTITUDES = [
    { in: ['CL'], words: ['엘 타티오', 'el tatio'], text: '해발 4,320m (초고산)', level: 'extreme', care: true },
    { in: ['PE'], words: ['우만타이', 'humantay'], text: '해발 4,200m (초고산)', level: 'extreme', care: true },
    { in: ['PE'], words: ['쿠스코', 'cusco', 'cuzco'], text: '해발 3,400m (고산)', level: 'extreme', care: true },
    { in: ['PE'], words: ['마라스', '모라이', '성스러운 계곡', '친체로'], text: '해발 3,000m (고산)', level: 'high', care: true },
    { in: ['PE'], words: ['마추픽추', 'machu picchu', '아과스칼리엔테스'], text: '해발 2,430m (주의)', level: 'high', care: false },
    { in: ['CL'], words: ['아타카마', 'atacama', '달의 계곡'], text: '해발 2,400m (주의)', level: 'high', care: false },
    { in: ['CL', 'AR'], words: ['토레스', '피츠로이', '찰텐', '칼라파테'], text: '해발 200~1,000m', level: 'safe', care: false },
    { in: ['CL'], words: ['산티아고', 'santiago'], text: '해발 570m', level: 'low', care: false }
  ];
  const PATAGONIA = ['빙하', '모레노', '피츠로이', '찰텐', '토레스', '파타고니아'];
  const PATAGONIA_OUTFIT = { outfit: '3단 레이어드 (하드쉘+경량패딩+흡한속건)', outfitDetail: '고어텍스 방풍/방수 하드쉘 + 보온용 경량패딩/플리스 + 기능성 흡한속건 내의 + 방풍 장갑' };
  // months가 없으면 한 해 내내 쓴다. 있으면 그 달만 쓰고, 날짜를 모르는 날에는 쓰지 않는다.
  const CLIMATES = [
    { in: ['CL'], words: ['엘 타티오', '간헐천'], badge: '새벽 -5°C 급랭', detail: '새벽 영하 5°C ~ 낮 18°C 극한 일교차',
      outfit: '극한 방한 무장 (롱패딩+비니+핫팩)', outfitDetail: '헤비 다운 패딩 + 방한 비니 + 방풍 장갑 + 핫팩 2개 + 넥워머 (낮에는 겉옷 탈착)' },
    { in: ['CL', 'AR'], months: [3, 4, 5, 9, 10, 11], words: PATAGONIA, badge: '체감 0~8°C 돌풍', detail: '시속 60km 돌풍 및 변덕스러운 소나기 가능성', ...PATAGONIA_OUTFIT },
    // 한여름에는 기온이 달라 숫자를 적지 않는다. 바람은 여름에 더 세다.
    { in: ['CL', 'AR'], months: [12, 1, 2], words: PATAGONIA, badge: '강풍 대비', detail: '여름에도 바람이 세고 날씨가 자주 바뀜', ...PATAGONIA_OUTFIT },
    { in: ['CL'], words: ['아타카마', '달의 계곡', '발티나체'], badge: '일교차 20°C 건조', detail: '낮 25°C 강한 자외선 ➔ 밤 5°C 쌀쌀',
      outfit: '낮 자외선차단 ➔ 밤 패딩', outfitDetail: '낮: 선글라스+선크림+통풍 긴소매 / 밤(별빛투어): 경량패딩+바람막이' },
    { in: ['PE'], words: ['쿠스코', '우만타이', '성스러운 계곡', '마추픽추'], badge: '아침 5°C / 낮 20°C', detail: '아침저녁 쌀쌀 + 낮 온화 + 산악지대 급작스러운 스콜 대비',
      outfit: '탈착식 윈드브레이커 + 방수 판초', outfitDetail: '방풍 자켓 + 가벼운 니트/플리스 + 배낭 속 휴대용 판초우의/우산' },
    { in: ['CA'], months: [9, 10], words: ['밴쿠버', 'vancouver'], badge: '가을 10~15°C', detail: '선선한 가을 날씨, 약한 비 가능성',
      outfit: '트렌치/자켓 + 접이식 우산', outfitDetail: '가을 자켓/가디건 + 편안한 도심 워킹화 + 접이식 우산' }
  ];
  const line = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const countryOf = name => line(name) ? T.CountryCatalog.resolveCanonicalCountry(line(name))?.country || null : null;

  // 그날 있을 수 있는 나라. 그날의 도시를 알면 그 나라만, 모르면 여행의 나라 모두다.
  function countriesOf(trip, day) {
    const own = (Array.isArray(trip?.countries) ? trip.countries : []).map(countryOf).filter(Boolean);
    const codes = new Set(own.map(country => country.code));
    for (const name of [day?.city, day?.subCity, day?.hub].map(line).filter(Boolean)) {
      const knows = country => (country?.popularCities || []).includes(name);
      const country = own.find(knows) || countryOf(name);
      if (knows(country) || (!codes.size && country)) return new Set([country.code]);
    }
    return codes;
  }

  function find(trip, day) {
    const codes = countriesOf(trip, day), month = /^\d{4}-(\d{2})-\d{2}/.exec(line(day?.date))?.[1];
    // 칠레와 스페인을 함께 도는 여행에서도 콤포스텔라는 칠레가 아니다.
    const text = [day?.title, day?.city, day?.route, ...(Array.isArray(day?.spots) ? day.spots : []).map(spot => spot?.title)].map(line).join(' ').toLowerCase()
      .replace(/산티아고\s*(?:데|드|델)?\s*(?:콤|콘)포스텔라|santiago\s+de\s+compostela/g, ' ');
    const hit = row => row.in.some(code => codes.has(code)) && (!row.months || row.months.includes(Number(month))) && row.words.some(word => text.includes(word));
    return { altitude: ALTITUDES.find(hit) || null, climate: CLIMATES.find(hit) || null };
  }

  const api = Object.freeze({ find });
  T.DayConditions = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
