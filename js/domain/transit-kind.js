/* 이동 일정이 무엇을 타는지 (v3.0.0, SulsulTravel.TransitKind). DOM과 저장소에 의존하지 않는다.
 * v2.9.9까지는 화면마다 따로 짐작했다. '이동/교통' 일정은 모두 비행기로 그려 KTX에도 '항공/공항'이 붙었고,
 * '역사 박물관'은 '역사'라는 글자 때문에 열차가 됐다. 노선도는 나라 이름만 보고 비행기와 우등버스를 지어냈다(실록 205호).
 *   of(title, note)   적힌 글에서 찾은 탈것: plane·train·boat·bus·car. 제목을 먼저 보고 없으면 메모를 본다. 모르면 빈 글
 *   airport(title)    공항에서 하는 일(수속·탑승·입국)인가. 공항으로 가는 버스나 택시는 of()가 먼저 가린다
 *   moving(spot)      이동으로 볼 일정인가. 종류가 이동이거나 제목에 이동하는 말이 분명히 있을 때만이다 */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const line = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const RULES = Object.freeze([
    ['plane', /비행기|비행편|항공|국내선|국제선|\bflight\b|\bairlines?\b|\blatam\b|air canada/i],
    ['train', /기차(?!\s*마을)|열차|고속철|철도|지하철|전철|신칸센|유로스타|레일|\bKTX|\bSRT\b|\bITX|\btrain\b|\brail|\bmetro\b/i],
    ['boat', /페리|여객선|유람선|크루즈|배편|보트|\bferry\b|\bboat\b|\bcruise\b/i],
    ['bus', /버스|리무진|셔틀|\bbus\b|\bshuttle\b/i],
    ['car', /택시|렌터카|렌트카|자동차|승용차|운전|\btaxi\b|\buber\b/i],
    ['plane', /\b[a-z]{2}\s?\d{2,4}\b/i]
  ]);
  const ARROW = /→|➔|➜|⇒|->/, GATE = /^(?:인천|김포|김해|ICN|GMP|PUS)$/i, PORT = /공항|\bairport\b/i;
  const AT_AIRPORT = /공항|탑승|출국|입국|\bairport\b/i;
  const CLEAR = /비행기|항공|공항|탑승|출국|입국|터미널|기차(?!\s*마을)|열차|\bKTX|\bSRT\b|고속철|신칸센|고속버스|시외버스|리무진|페리|여객선|유람선|크루즈|선착장|(?:도시|장거리)\s*이동|이동\s*구간|\bflight\b|\bairport\b|\bairlines?\b|\bferry\b|\btrain\b/i;
  const CATS = new Set(['flight', 'transport', 'transit', 'train', 'bus', 'ferry']);

  const named = value => RULES.find(([, pattern]) => pattern.test(value))?.[0] || '';
  // '인천 → 파리', '인천공항 → 간사이공항'처럼 두 끝이 공항이면 비행기다. '공항 → 숙소'는 무엇을 타는지 모른다.
  function byEnds(title) {
    const ends = title.split(ARROW).map(line);
    if (ends.length < 2) return '';
    const from = ends[0], to = ends.at(-1);
    return GATE.test(from) || GATE.test(to) || (PORT.test(from) && PORT.test(to)) ? 'plane' : '';
  }
  function of(title, note = '') {
    const head = line(title);
    return named(head) || byEnds(head) || named(line(note));
  }
  const airport = title => !ARROW.test(line(title)) && AT_AIRPORT.test(line(title));
  function moving(spot) {
    return CATS.has(String(spot?.cat || '').toLowerCase()) || CLEAR.test(line(`${spot?.title || ''} ${spot?.name || ''}`));
  }

  const api = Object.freeze({ of, airport, moving });
  T.TransitKind = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
