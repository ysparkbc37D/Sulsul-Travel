/* 달력 파일(.ics)과 여행지 시간대(SulsulTravel.TripCalendar) 검사 (v2.8.6). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const name of ['live-itinerary', 'trip-dates', 'country-catalog', 'trip-text', 'schedule-overlap']) require(`../js/domain/${name}.js`);
const Calendar = require('../js/domain/trip-calendar.js');
const { COUNTRY_DATABASE } = globalThis.SulsulTravel.CountryCatalog;
const day = (date, city, ...spots) => ({ id: `d${date}`, date, city, spots: spots.map((spot, index) => ({ id: `${date}-${index}`, title: '성당', ...spot })) });
const build = (trip, options) => Calendar.build({ id: 't', title: '여행', countries: ['스페인'], ...trip }, { now: 0, ...options });
const lines = result => result.text.replace(/\r\n /g, '').split('\r\n');
const zone = (countries, city, title = '성당', extra = {}) => Calendar.zoneFor({ countries, ...extra }, { city }, { title });

test('여행지 시각을 서머타임까지 맞춰 UTC로 적는다', () => {
  const rows = lines(build({ days: [day('2030-08-01', '바르셀로나', { time: '09:00~11:00' }), day('2030-12-01', '바르셀로나', { time: '23:30~01:00' })] }));
  assert.ok(rows.includes('DTSTART:20300801T070000Z') && rows.includes('DTEND:20300801T090000Z'));
  assert.ok(rows.includes('DTSTART:20301201T223000Z') && rows.includes('DTEND:20301202T000000Z'), '겨울이고 자정을 넘는다');
  // 2030-03-31 02:00에 서머타임이 시작한다. 바뀌기 전과 뒤가 모두 맞아야 한다.
  const change = lines(build({ days: [day('2030-03-31', '바르셀로나', { time: '01:30' }, { time: '03:30' })] }));
  assert.ok(change.includes('DTSTART:20300331T003000Z') && change.includes('DTSTART:20300331T013000Z'));
});
test('시간대를 모르거나 쓰지 않으면 시간대 없이 적고 몇 개인지 알린다', () => {
  const unknown = build({ countries: ['미국'], days: [day('2030-08-01', '이름 모를 마을', { time: '09:00' })] });
  assert.ok(lines(unknown).includes('DTSTART:20300801T090000')); assert.equal(unknown.unknown, 1);
  const plain = build({ days: [day('2030-08-01', '바르셀로나', { time: '+1일 00:30' })] }, { zones: false });
  assert.ok(lines(plain).includes('DTSTART:20300802T003000')); assert.equal(plain.unknown, 0);
});
test('도시와 공항으로 시간대를 고른다', () => {
  assert.equal(zone(['스페인', '포르투갈'], '리스본'), 'Europe/Lisbon');
  assert.equal(zone(['영국', '프랑스'], '파리', '성당', { timeZone: 'Europe/London' }), 'Europe/Paris', '여러 나라면 그날 도시가 먼저다');
  assert.equal(zone(['일본'], '오사카', '성당', { timeZone: 'Asia/Tokyo' }), 'Asia/Tokyo');
  assert.equal(zone(['일본'], '오사카', '성당', { timeZone: '없는/시간대' }), 'Asia/Tokyo');
  assert.equal(zone(['미국'], '뉴욕'), 'America/New_York'); assert.equal(zone(['미국'], '하와이'), 'Pacific/Honolulu');
  assert.equal(zone(['인도네시아'], '우붓'), 'Asia/Makassar'); assert.equal(zone(['스페인'], '테네리페'), 'Atlantic/Canary');
  assert.equal(zone(['브라질'], '이과수'), 'America/Sao_Paulo'); assert.equal(zone(['아르헨티나'], '이과수'), 'America/Buenos_Aires');
  assert.equal(zone(['스페인'], '리스본'), '', '여행지 나라에 없는 도시는 짐작하지 않는다');
  assert.equal(zone(['스페인'], '바르셀로나', '인천 → 바르셀로나'), 'Asia/Seoul'); assert.equal(zone(['스페인'], '바르셀로나', '인천공항 출발'), 'Asia/Seoul');
  assert.equal(zone(['스페인'], '바르셀로나', '바르셀로나 → 인천'), 'Europe/Madrid'); assert.equal(zone(['스페인'], '바르셀로나', '공항 출발 (인천행)'), 'Europe/Madrid');
  assert.equal(Calendar.zoneFor({ countries: ['스페인'] }, { city: '바르셀로나' }, { title: 'x', timeZone: 'Asia/Dubai' }), 'Asia/Dubai');
});
test('나라 목록의 시간대가 표준 자료와 맞고 빠진 나라가 없다', () => {
  for (const { code, name, popularCities } of COUNTRY_DATABASE) {
    const locale = new Intl.Locale('und', { region: code }), known = locale.getTimeZones ? locale.getTimeZones() : locale.timeZones;
    const mine = [Calendar.ZONES[code], ...Object.keys(Calendar.CITY_ZONES[code] || {})].filter(Boolean);
    assert.ok(mine.length, `${name} 시간대 없음`);
    for (const value of mine) assert.ok(known.includes(value), `${name} ${value}`);
    for (const city of popularCities) assert.ok(zone([name], city), `${name} ${city}`);
  }
});
test('시각이 없는 일정은 하루 종일이고 날짜가 없거나 취소한 일정은 뺀다', () => {
  const trip = { days: [day('2030-08-31', '바르셀로나', { time: '' }, { time: '09:00', cancelled: true }), { id: 'z', date: '', city: '바르셀로나', spots: [{ id: 'q', title: 'q', time: '09:00' }] }] };
  const result = build(trip), rows = lines(result);
  assert.ok(rows.includes('DTSTART;VALUE=DATE:20300831') && rows.includes('DTEND;VALUE=DATE:20300901'));
  assert.deepEqual([result.events.length, result.untimed, result.undated], [1, 1, 1]);
  assert.deepEqual([build(trip, { untimed: false }).events.length, build(trip, { untimed: false }).untimed], [0, 1]);
  assert.deepEqual(build({ days: [] }).events, []);
});
test('메모는 고를 때만 넣고 특수문자와 긴 줄을 규격대로 적는다', () => {
  const trip = { title: '봄; 여행, 둘', days: [day('2030-08-01', '바르셀로나', { title: `${'가나다라'.repeat(20)}, 끝`, time: '09:00', memo: '예약 A1', tip: '일찍; 가기', address: '거리 1\\2' })] };
  const secret = build(trip); assert.ok(!secret.text.includes('예약') && !secret.text.includes('DESCRIPTION'));
  const { text } = build(trip, { notes: true }), rows = lines({ text });
  assert.ok(rows.includes('DESCRIPTION:예약 A1\\n일찍\\; 가기') && rows.includes('X-WR-CALNAME:봄\\; 여행\\, 둘') && rows.includes('LOCATION:거리 1\\\\2'));
  assert.ok(rows.includes(`SUMMARY:${'가나다라'.repeat(20)}\\, 끝`));
  assert.ok(text.endsWith('END:VCALENDAR\r\n') && !/[^\r]\n/.test(text));
  for (const row of text.split('\r\n')) assert.ok(Buffer.byteLength(row) <= 75, row);
  assert.ok(!text.includes('�'));
});
test('같은 일정은 UID가 같고 끝 시각이 없으면 지어내지 않는다', () => {
  const trip = { planRevision: 4, days: [day('2030-08-01', '바르셀로나', { time: '09:00' })] }, rows = lines(build(trip));
  assert.ok(rows.includes('UID:t-2030-08-01-0@sulsul-travel') && rows.includes('SEQUENCE:4'));
  assert.ok(!rows.some(row => row.startsWith('DTEND')) && !rows.some(row => row.includes('VALARM')));
});
test('시간대를 한국과 비교해 적는다', () => {
  assert.match(Calendar.zoneText('Europe/Madrid', '2030-08-01'), /한국보다 7시간 느림$/); assert.match(Calendar.zoneText('Europe/Madrid', '2030-12-01'), /8시간 느림$/);
  assert.match(Calendar.zoneText('Asia/Katmandu', '2030-08-01'), /3시간 15분 느림$/); assert.match(Calendar.zoneText('Pacific/Auckland', '2030-01-01'), /4시간 빠름$/);
  assert.match(Calendar.zoneText('Asia/Tokyo', '2030-01-01'), /한국과 같은 시각$/); assert.equal(Calendar.zoneText('Asia/Seoul', '2030-01-01'), '한국 표준시');
});
