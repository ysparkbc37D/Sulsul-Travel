// 새 여행의 예시 일정과 첫 준비물(v3.0.0). v2.9.9까지는 강릉에 가도 인천공항 출국 수속과 여권이 들어갔고, 첫날 순서가 뒤섞이는 곳이 많았다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
for (const file of ['trip-adapter', 'country-catalog', 'place-coords', 'trip-cities', 'trip-dates', 'trip-zone', 'live-itinerary', 'transit-kind', 'trip-starter', 'ai-draft-validation']) require(`../js/domain/${file}.js`);
const T = globalThis.SulsulTravel, { TripStarter, TransitKind } = T, minutes = T.LiveItinerary.minutes;
const hub = (country, name, from, to) => ({ name, country, startDayNum: from, endDayNum: to, dayCount: to - from + 1, cities: [name] });
const plan = (hubs, options = {}) => TripStarter.days({ hubs, durationDays: hubs.at(-1).endDayNum, startDate: '2030-08-01', now: 1, ...options });
const text = days => days.flatMap(day => [day.title, ...day.spots.flatMap(spot => [spot.title, spot.memo])]).join('\n');
const times = day => day.spots.map(spot => spot.time);
const ABROAD_WORDS = /출국|입국|여권|비행기 탑승|이륙|면세|귀국|환전|KST|시차/;
const clock = at => `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
const HOURS = Array.from({ length: 72 }, (_, index) => clock(index * 20));
const PLACES = [['대한민국', '강릉'], ['대한민국', '제주'], ['일본', '오사카'], ['대만', '타이베이'], ['베트남', '다낭'], ['괌', '괌'], ['미국', '하와이'], ['미국', '로스앤젤레스'], ['미국', '뉴욕'],
  ['프랑스', '파리'], ['인도', '뭄바이'], ['튀르키예', '이스탄불'], ['호주', '시드니'], ['뉴질랜드', '오클랜드'], ['피지', '난디'], ['페루', '리마'], ['가상나라', '가상도시']];

test('국내 여행에는 공항 수속과 귀국을 넣지 않는다', () => {
  for (const city of ['강릉', '영월', '부산', '제주']) {
    const days = plan([hub('대한민국', city, 1, 3)]);
    assert.doesNotMatch(text(days), ABROAD_WORDS, city);
    assert.match(days[0].spots.map(spot => spot.title).join('/'), new RegExp(`^집 출발/${city} 도착/${city} 숙소 체크인`));
    assert.match(days[2].title, /마무리 및 귀가$/);
    assert.equal(days[2].spots.at(-1).title, '집 도착 & 짐 정리');
  }
  const jeju = text(plan([hub('대한민국', '제주', 1, 2)])), gangneung = text(plan([hub('대한민국', '강릉', 1, 2)]));
  assert.match(jeju, /비행기나 배/); assert.match(jeju, /공항이나 선착장으로/);
  assert.match(gangneung, /기차·버스·자동차/); assert.doesNotMatch(gangneung, /공항|비행기/);
});

test('국내 당일 여행은 적은 도착과 출발 사이만 채운다', () => {
  const [day] = plan([hub('대한민국', '강릉', 1, 1)], { arrivalTime: '10:00', departureTime: '18:00' });
  assert.deepEqual(times(day), ['07:00', '10:00', '10:30', '12:30', '14:30', '17:00', '18:00', '21:00']);
  assert.match(day.title, /당일 여행$/); assert.doesNotMatch(text([day]), /숙소/);
  const [short] = plan([hub('대한민국', '강릉', 1, 1)], { arrivalTime: '17:00', departureTime: '09:00' });
  assert.equal(short.spots.length, 7, '머물 시간이 없게 적었으면 그 도시에서 보내는 하루를 채운다');
});

test('어디로 몇 시에 가든 하루의 일정은 시각 순서대로다', () => {
  let checked = 0;
  for (const [country, city] of PLACES) for (const at of HOURS) for (const count of [1, 2, 3]) for (const startDate of ['2030-08-01', '2030-12-25']) {
    const days = plan([hub(country, city, 1, count)], { arrivalTime: at, departureTime: at, startDate });
    for (const day of days) {
      const list = day.spots.map(spot => minutes(spot.time));
      assert.ok(list.every(value => Number.isInteger(value) && value >= 0), `${country} ${at} ${times(day)}`);
      list.forEach((value, index) => index && assert.ok(value > list[index - 1], `${country} ${city} ${at} ${count}일 ${day.dayNum}일째: ${times(day)}`));
      checked += 1;
    }
    assert.equal(new Set(days.flatMap(day => day.spots.map(spot => spot.id))).size, days.flatMap(day => day.spots).length);
  }
  assert.ok(checked > 10000);
});

test('도시를 옮기는 날이 마지막 날이어도 돌아오는 일정이 있다', () => {
  for (const at of HOURS) {
    const days = plan([hub('일본', '오사카', 1, 1), hub('일본', '교토', 2, 2)], { arrivalTime: at, departureTime: at }), last = days[1];
    assert.ok(last.spots.some(spot => spot.title.startsWith('한국 공항 도착')), at);
    const list = last.spots.map(spot => minutes(spot.time)); list.forEach((value, index) => index && assert.ok(value > list[index - 1], `${at} ${times(last)}`));
  }
  const mixed = plan([hub('대한민국', '부산', 1, 2), hub('일본', '후쿠오카', 3, 4)]);
  assert.doesNotMatch(text([mixed[0]]), ABROAD_WORDS, '우리나라에서 시작하는 날');
  assert.match(mixed[2].spots[1].memo, /나라를 넘어가는 이동/); assert.match(text([mixed[3]]), /한국 공항 도착/);
});

test('그날에 들어맞지 않는 한국 시각은 도착 일정의 메모에 날짜와 함께 적는다', () => {
  const [hawaii] = plan([hub('미국', '하와이', 1, 4)]);
  assert.equal(hawaii.spots[0].time, '14:00'); assert.match(hawaii.spots[0].memo, /8월 1일 20:30쯤 집을 나서 8월 2일 00:30쯤 떠나는 비행기/);
  const [sydney] = plan([hub('호주', '시드니', 1, 4)]);
  assert.equal(sydney.spots[0].title, '비행기 탑승 & 호주행 항공편 이륙'); assert.match(sydney.spots[0].memo, /^\[비행 이동: 한국 KST 02:30\].*7월 31일 22:30쯤 집을 나서 7월 31일 23:30쯤 공항/);
  assert.match(plan([hub('호주', '시드니', 1, 4)], { startDate: '' })[0].spots[0].memo, /전날 22:30쯤/);
  assert.deepEqual(times(plan([hub('일본', '오사카', 1, 3)])[0]).slice(0, 5), ['07:30', '08:30', '11:30', '14:00', '15:00']);
  const [, , last] = plan([hub('미국', '하와이', 1, 3)], { departureTime: '21:30' });
  assert.match(last.spots.at(-2).time, /^\+2일/, '이틀 뒤에 닿으면 +2일이라고 적는다');
});

test('한국 시각으로 적은 일정은 한국 시계로 센다', () => {
  const days = plan([hub('프랑스', '파리', 1, 3)]), trip = { countries: ['프랑스'], cities: ['파리'], days };
  const zones = day => day.spots.map(spot => [spot.title, T.TripZone.zoneFor(trip, day, spot)]);
  for (const [title, zone] of [...zones(days[0]), ...zones(days[2])]) assert.equal(zone, /^집 |^비행기 탑승|^한국 공항|^공항 도착 & 출국/.test(title) && !(title.startsWith('공항') && zone === 'Europe/Paris') ? 'Asia/Seoul' : 'Europe/Paris', title);
});

test('AI 초안 검사가 받아 주는 모양이다', () => {
  for (const [country, city] of PLACES) for (const at of ['00:00', '06:30', '09:00', '14:00', '19:00', '23:30']) for (const count of [1, 2, 4]) {
    const days = plan([hub(country, city, 1, count)], { arrivalTime: at, departureTime: at }).map(day => ({ ...day, date: '' }));
    assert.ok(T.AiDraftValidation.validate({ days }, { kind: 'itinerary', input: { expectedDayCount: count, minSpotsPerDay: 4, edgeMinSpotsPerDay: 2 } }), `${country} ${at} ${count}일`);
  }
  // 끝자리가 어중간한 시각을 적어도 어림한 시각은 30분 단위다.
  const odd = plan([hub('인도', '뭄바이', 1, 2)], { arrivalTime: '14:20', departureTime: '17:10' }).flatMap(times).filter(time => !['14:20', '17:10'].includes(time));
  assert.ok(odd.every(time => /:(?:00|30)$/.test(time)), odd.join());
});

test('가 보고 싶은 곳은 명소 자리에 넣고, 남으면 버리지 않는다', () => {
  const wish = '안목해변, 오죽헌, 정동진, 경포대', days = plan([hub('대한민국', '강릉', 1, 2)], { wishlist: wish }), all = text(days);
  for (const name of wish.split(', ')) assert.match(all, new RegExp(name));
  assert.match(all, /이 밖에 가 보고 싶은 곳: /);
  const long = plan([hub('일본', '오사카', 1, 3)], { wishlist: '가'.repeat(500), concepts: ['나'.repeat(300)] });
  assert.ok(long.every(day => day.title.length <= 100 && day.spots.every(spot => spot.title.length <= 100)), 'AI 요청 글이 통째로 와도 제목이 길어지지 않는다');
  assert.doesNotMatch(long.map(day => [day.title, ...day.spots.map(spot => spot.title)].join()).join(), /나나나/, '긴 요청 글은 테마가 아니다');
});

test('준비물은 국내와 해외가 다르다', () => {
  const words = trip => TripStarter.checklist(trip).map(item => item.text).join(' / ');
  const home = words({ countries: ['대한민국'], cities: ['강릉'], days: [{ city: '강릉' }] });
  assert.doesNotMatch(home, /여권|환전|해외|로밍|어댑터|날씨로 못 뜰/); assert.match(home, /신분증/);
  assert.match(words({ countries: ['대한민국'], cities: ['제주'] }), /날씨로 못 뜰/);
  assert.match(words({ countries: ['대한민국', '일본'], cities: ['부산', '후쿠오카'] }), /여권/);
  assert.match(words({ countries: ['일본'], cities: ['오사카'], title: '부산 친구들과 오사카' }), /여권/);
  assert.match(words({ countries: ['가상나라'], title: '부산에서 떠나기' }), /여권/);
  assert.match(words({ countries: [], cities: [], title: '제주 한 바퀴', days: [{ city: '여행지' }] }), /신분증/);
  assert.match(words({ countries: [], cities: [], title: '어딘가로' }), /여권/, '모르면 해외 준비물을 넣는다');
});

test('탈것은 적힌 글로만 가린다', () => {
  const cases = { 'KTX 탑승': 'train', '강릉행 KTX': 'train', '인천 → 파리': 'plane', '인천공항 → 간사이공항': 'plane', '리마 ➔ 쿠스코 항공 이동': 'plane', 'KE901': 'plane', '공항 ➔ 오사카 숙소 이동': '', '집 출발 ➔ 공항 이동': '',
    '공항 리무진 버스': 'bus', '공항철도': 'train', '울릉도 여객선': 'boat', 'Palm Beach → 시내': '', '숙소로 이동': '', '택시로 이동': 'car', '기차마을 구경': '' };
  for (const [title, expected] of Object.entries(cases)) assert.equal(TransitKind.of(title), expected, title);
  assert.equal(TransitKind.of('쿠스코로 이동', '페루레일'), 'train', '제목에 없으면 메모를 본다');
  assert.equal(TransitKind.of('택시로 이동', '비행기는 오후'), 'car', '제목이 먼저다');
  for (const title of ['국립역사박물관', '역사유적지구', '기차마을 구경', '전주 한옥마을', '스포츠 경기', '항구 산책']) assert.equal(TransitKind.moving({ title, cat: 'tour' }), false, title);
  for (const title of ['공항 가는 길', '강릉 고속버스터미널', 'KTX 탑승']) assert.equal(TransitKind.moving({ title, cat: 'tour' }), true, title);
  assert.equal(TransitKind.airport('공항 가는 길'), true); assert.equal(TransitKind.airport('공항 ➔ 숙소'), false);
});
