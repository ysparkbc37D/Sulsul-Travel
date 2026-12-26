/* 달력 파일(.ics, SulsulTravel.TripCalendar)과 여행지 시간대(SulsulTravel.TripZone) 검사 (v2.8.6). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const name of ['live-itinerary', 'trip-dates', 'country-catalog', 'place-coords', 'trip-text', 'schedule-overlap', 'trip-adapter']) require(`../js/domain/${name}.js`);
const Zone = require('../js/domain/trip-zone.js'), Calendar = require('../js/domain/trip-calendar.js');
const { COUNTRY_DATABASE } = globalThis.SulsulTravel.CountryCatalog;
const day = (date, city, ...spots) => ({ id: `d${date}`, date, city, spots: spots.map((spot, index) => ({ id: `${date}-${index}`, title: '성당', ...spot })) });
const build = (trip, options) => Calendar.build({ id: 't', title: '여행', countries: ['스페인'], ...trip }, { now: 0, ...options });
const lines = result => result.text.replace(/\r\n /g, '').split('\r\n');
const zone = (countries, city, title = '성당', extra = {}) => Zone.zoneFor({ countries, ...extra }, { city }, { title });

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
  // 다른 나라에도 있는 이름 때문에 시간대를 모른다고 하지 않는다(v3.0.2)
  assert.equal(zone(['일본'], '디즈니랜드'), 'Asia/Tokyo'); assert.equal(zone(['모로코'], '사하라'), 'Africa/Casablanca'); assert.equal(zone(['대한민국'], '청도'), 'Asia/Seoul');
  assert.equal(zone(['스페인'], '바르셀로나', '인천 → 바르셀로나'), 'Asia/Seoul'); assert.equal(zone(['스페인'], '바르셀로나', '인천공항 출발'), 'Asia/Seoul');
  assert.equal(zone(['스페인'], '바르셀로나', '바르셀로나 → 인천'), 'Europe/Madrid'); assert.equal(zone(['스페인'], '바르셀로나', '공항 출발 (인천행)'), 'Europe/Madrid');
  assert.equal(Zone.zoneFor({ countries: ['스페인'] }, { city: '바르셀로나' }, { title: 'x', timeZone: 'Asia/Dubai' }), 'Asia/Dubai');
});
test('나라 목록의 시간대가 표준 자료와 맞고 빠진 나라가 없다', () => {
  for (const { code, name, popularCities } of COUNTRY_DATABASE) {
    const locale = new Intl.Locale('und', { region: code }), known = locale.getTimeZones ? locale.getTimeZones() : locale.timeZones;
    const mine = [Zone.ZONES[code], ...Object.keys(Zone.CITY_ZONES[code] || {})].filter(Boolean);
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
  assert.match(Zone.zoneText('Europe/Madrid', '2030-08-01'), /한국보다 7시간 느림$/); assert.match(Zone.zoneText('Europe/Madrid', '2030-12-01'), /8시간 느림$/);
  assert.match(Zone.zoneText('Asia/Katmandu', '2030-08-01'), /3시간 15분 느림$/); assert.match(Zone.zoneText('Pacific/Auckland', '2030-01-01'), /4시간 빠름$/);
  assert.match(Zone.zoneText('Asia/Tokyo', '2030-01-01'), /한국과 같은 시각$/); assert.equal(Zone.zoneText('Asia/Seoul', '2030-01-01'), '한국 표준시');
});
test('비행은 내리는 곳의 시계로 끝 시각을 적는다(v2.8.8)', () => {
  const ends = (title, time, date = '2030-08-01', extra = {}) => lines(build({ countries: ['프랑스'], days: [day(date, '파리', { title, time })], ...extra })).filter(row => /^DT(START|END)/.test(row)).map(row => row.split(':')[1]);
  // 인천 13:00(04:00Z) → 파리 18:30(16:30Z): 12시간 30분. v2.8.7은 끝을 한국 18:30으로 적어 5시간 30분짜리였다.
  assert.deepEqual(ends('인천 → 파리', '13:00~18:30'), ['20300801T040000Z', '20300801T163000Z']);
  assert.deepEqual(ends('파리 → 인천', '21:00~16:30'), ['20300801T190000Z', '20300802T073000Z'], '다음 날 한국에 내린다');
  assert.deepEqual(ends('인천 → 하와이', '21:00~10:30', '2030-08-01', { countries: ['미국'], days: [day('2030-08-01', '하와이', { title: '인천 → 호놀룰루 공항', time: '21:00~10:30' })] }), ['20300801T120000Z', '20300801T203000Z'], '날짜변경선을 넘으면 같은 날 아침에 내린다');
  assert.deepEqual(ends('에펠탑 → 개선문', '09:00~11:00'), ['20300801T070000Z', '20300801T090000Z'], '한 도시 안에서 걷는 일정');
  assert.deepEqual(ends('파리 → 런던', '09:00~09:30', '2030-08-01', { countries: ['프랑스', '영국'] }), ['20300801T070000Z', '20300801T083000Z']);
});
test('시계가 다른 곳에 내리는 이동을 알아본다(v2.9.5)', () => {
  const day = { date: '2030-08-01', city: '파리' }, trip = { countries: ['프랑스'] };
  assert.equal(Zone.crosses(trip, day, { title: '파리 → 인천' }), true);
  assert.equal(Zone.crosses(trip, day, { title: '에펠탑 → 개선문' }), false);
  assert.equal(Zone.crosses(trip, day, { title: '가상 저녁' }), false);
  assert.equal(Zone.crosses({}, { date: '2030-08-01', city: '이름 모를 마을' }, { title: '가상' }), false);
  assert.equal(Zone.crosses(trip, undefined, { title: '파리 → 인천' }), false);
});
test('여행에 시간대가 적혀 있지 않아도 도시로 시차를 알고, 모르면 지어내지 않는다(v2.8.8)', () => {
  const at = new Date('2030-08-01T01:30:00Z'), clock = (countries, city) => Zone.clock(Zone.zoneFor({ countries }, { city }, null), at);
  assert.deepEqual(clock(['태국'], '방콕'), { time: '08:30', gap: -120 }); assert.deepEqual(clock(['스페인'], '바르셀로나'), { time: '03:30', gap: -420 });
  assert.deepEqual(clock(['일본'], '오사카'), { time: '10:30', gap: 0 });
  assert.equal(Zone.zoneFor({ countries: ['미국'] }, { city: '가상시' }, null), '');
  assert.equal(Zone.zoneFor({}, { city: '이름 모를 마을' }, null), '');
  assert.equal(Zone.ofPlaces(['2030', '스페인', '바르셀로나', '여행']), 'Europe/Madrid'); assert.equal(Zone.ofPlaces(['미국', '뉴욕']), 'America/New_York'); assert.equal(Zone.ofPlaces(['미국']), ''); assert.equal(Zone.ofPlaces(['힐링', '여행']), '');
  assert.equal(Zone.gapText(Zone.gapOn('Europe/Paris', '2030-12-25')), '한국보다 8시간 느림'); assert.equal(Zone.gapText(0), '');
});
test('다음 일정까지 남은 시간은 그 일정이 있는 곳의 시계로 센다(v2.8.8)', () => {
  const trip = { countries: ['프랑스'] }, today = { date: '2030-08-01', city: '파리' }, now = new Date('2030-08-01T01:00:00Z'); // 한국 10:00, 파리 03:00
  const left = (spot, start, end = null) => { const seen = Zone.progress(trip, today, spot, { start, end }, now); return [start - seen.now, seen.end]; };
  assert.deepEqual(left({ title: '에펠탑' }, 9 * 60), [360, null]);
  assert.deepEqual(left({ title: '인천공항 출발' }, 13 * 60), [180, null]);
  assert.deepEqual(left({ title: '인천 → 파리' }, 13 * 60, 18 * 60 + 30), [180, 13 * 60 + 750]);
  assert.deepEqual(left({ title: '집 출발 ➔ 공항 이동', memo: '[출국 준비: 한국 KST 09:00] 여권' }, 11 * 60), [60, null], '여행을 만들 때 넣은 한국 시각 일정');
  assert.deepEqual(left({ title: '전화', memo: '한국 시각으로 저녁에 전화하기' }, 9 * 60), [360, null], '내가 적은 메모는 시간대를 바꾸지 않는다');
  assert.equal(Zone.progress({ countries: ['미국'] }, { date: '2030-08-01', city: '가상시' }, {}, { start: 0, end: null }, now), null);
});
