/* 붙여넣은 글을 날짜별 일정으로 나누는 규칙(SulsulTravel.ItineraryLines) 검사 (v2.8.6). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../js/domain/itinerary-lines.js');
const days = ['2030-08-01', '2030-08-02', '2030-08-03', '2030-08-04'].map((date, index) => ({ id: `d${index}`, date, dayNum: index + 1 }));
const parse = (text, options = {}) => L.parse(text, { days, ...options });
const rows = result => result.groups.map(group => [group.dayIndex, ...group.entries.map(entry => `${entry.time || '-'} ${entry.title}`)]);

test('날짜 줄을 여러 모양으로 읽는다', () => {
  for (const head of ['2일차', 'Day 2', 'DAY2', 'D2', '둘째 날', '8월 2일', '8/2(금)', '8/2', '2030-08-02', '2030.8.2', '2030년 8월 2일 (금)', '📍 DAY 2 (8/2 금) 몬세라트', '## 2일차', '[2일차]', '[2일차 몬세라트]', '(2일차)']) {
    assert.deepEqual(rows(parse(`${head}\n09:00 몬세라트`)), [[1, '09:00 몬세라트']], head);
  }
  assert.deepEqual(rows(parse('마지막 날\n10:00 공항')), [[3, '10:00 공항']]);
  assert.deepEqual(rows(parse('2일차 09:00 몬세라트')), [[1, '09:00 몬세라트']], '한 줄에 날짜와 시각');
});
test('맨 위의 여행 이름과 기간은 일정으로 넣지 않는다', () => {
  const result = parse('[가상 오사카 여행]\n2030-08-01 ~ 2030-08-04\n8월 1일 ~ 8월 4일\n09:00 성당');
  assert.deepEqual([rows(result), result.skipped.length], [[[0, '09:00 성당']], 3]);
});
test('날짜처럼 보이는 숫자를 날짜로 읽지 않는다', () => {
  assert.deepEqual(rows(parse('1.5 시간 걷기\n1/2 정도 남기기\n2시간 산책\n3시장 구경')), [[0, '- 1.5 시간 걷기', '- 1/2 정도 남기기', '- 2시간 산책', '- 3시장 구경']]);
});
test('시각을 여러 모양으로 읽는다', () => {
  const cases = { '09:00 성당': '09:00', '9:05 성당': '09:05', '9시 성당': '09:00', '9시 30분 성당': '09:30', '9시반 성당': '09:30', '오후 2시~4시 성당': '14:00~16:00', '오전 11시 ~ 오후 1시 성당': '11:00~13:00', '09:00-11:00 성당': '09:00~11:00',
    '2:30 PM 성당': '14:30', '9am 성당': '09:00', '성당 (09:00)': '09:00', '성당 09:00': '09:00', '10시에 성당': '10:00', '익일 00:30 성당': '+1일 00:30', '25:30 성당': '+1일 01:30', '밤 12시 성당': '+1일 00:00', '낮 12시 성당': '12:00', '밤 11시~1시 성당': '23:00~+1일 01:00', '23:00~01:00 성당': '23:00~+1일 01:00' };
  for (const [line, time] of Object.entries(cases)) assert.deepEqual(rows(parse(line)), [[0, `${time} 성당`]], line);
});
test('나온 시각은 모두 일정에 저장할 수 있는 형식이다', () => {
  const { validTime } = require('../js/domain/live-itinerary.js');
  const { groups } = parse('밤 11시~1시 A\n25:30 B\n09:00~11:00 C\n익일 01:00 D\n오후 12시 E\n오전 12시 F\n29:59 G\n30:00 H');
  for (const entry of groups[0].entries) assert.ok(validTime(entry.time, { allowEmpty: true }), entry.time);
});
test('오전·오후를 줄여 적은 시각은 짐작하고 알린다', () => {
  const { groups: [group] } = parse('11시 A\n1시 B\n3시 C\n22:00 D\n01:00 E');
  assert.deepEqual(group.entries.map(entry => [entry.time, entry.guessed]), [['11:00', false], ['13:00', true], ['15:00', true], ['22:00', false], ['+1일 01:00', true]]);
  assert.deepEqual(rows(parse('14:00 도착\n1시 점심\n11시 우메다')), [[0, '14:00 도착', '13:00 점심', '11:00 우메다']], '순서가 섞여도 새벽 1시나 밤 11시로 만들지 않는다');
  assert.equal(parse('6시 기상').groups[0].entries[0].time, '06:00');
});
test('덧붙인 줄은 앞 일정의 메모가 된다', () => {
  const { groups: [group] } = parse('- 09:00 성당\n   · 탑 포함\n※ 예약 필수\n영업시간 09:00~18:00\nhttps://example.com/a\n- 구엘 공원');
  assert.deepEqual(group.entries.map(entry => [entry.title, entry.memo]), [['성당', '탑 포함\n※ 예약 필수\n영업시간 09:00~18:00\nhttps://example.com/a'], ['구엘 공원', '']]);
});
test('표와 두 줄로 나뉜 시각을 읽는다', () => {
  const table = parse('8/1\t09:00\t성당\t예약 완료\n\t11:00\t공원');
  assert.deepEqual(rows(table), [[0, '09:00 성당', '11:00 공원']]);
  assert.equal(table.groups[0].entries[0].memo, '예약 완료');
  assert.deepEqual(rows(parse('09:00\n성당\n11:00\n공원')), [[0, '09:00 성당', '11:00 공원']]);
});
test('날짜 옆의 글은 아래에 일정이 있으면 제목, 없으면 일정이다', () => {
  const titled = parse('1일차 도착하는 날\n09:00 성당');
  assert.deepEqual([rows(titled), titled.skipped], [[[0, '09:00 성당']], ['도착하는 날']]);
  assert.deepEqual(rows(parse('8월 1일 람블라스 → 시장 → 고딕 지구\n8월 2일 몬세라트')), [[0, '- 람블라스', '- 시장', '- 고딕 지구'], [1, '- 몬세라트']]);
  assert.deepEqual(rows(parse('10:00 인천 → 바르셀로나')), [[0, '10:00 인천 → 바르셀로나']], '화살표가 하나면 이동 일정이다');
});
test('이 앱이 보낸 글을 다시 붙여넣으면 같은 일정이 된다', () => {
  for (const name of ['live-itinerary', 'trip-dates', 'trip-adapter', 'country-catalog', 'trip-zone', 'trip-text']) require(`../js/domain/${name}.js`);
  const trip = { title: '가상 여행', startDate: '2030-08-01', endDate: '2030-08-04', days: days.map((day, index) => ({ ...day, city: '오사카', title: `오사카 · Day ${index + 1}`,
    spots: index === 1 ? [] : [{ id: `s${index}`, title: '성당', time: '09:00~11:00', memo: '탑 포함' }, { id: `t${index}`, title: '산책', time: '' }] })) };
  const text = globalThis.SulsulTravel.TripText.build(trip, { memo: true }).text, result = parse(text);
  assert.deepEqual(rows(result), [0, 2, 3].map(index => [index, '09:00~11:00 성당', '- 산책']));
  assert.equal(result.groups[0].entries[0].memo, '탑 포함');
});
test('여행에 없는 날은 고르게 남기고 날짜 없는 줄은 고른 날에 넣는다', () => {
  assert.deepEqual(parse('8월 9일\n10:00 귀국\n6일차\n쇼핑').groups.map(group => [group.dayIndex, group.label]), [[null, '8월 9일'], [null, '6일차']]);
  assert.deepEqual(rows(parse('성당', { dayIndex: 2 })), [[2, '- 성당']]);
  assert.deepEqual(rows(parse('1일차\nA\n2일차\nB\n1일차\nC')), [[0, '- A', '- C'], [1, '- B']], '같은 날은 한 묶음이다');
});
test('너무 긴 이름은 메모로 나누고 200개까지만 읽는다', () => {
  const long = parse(`09:00 성당 - ${'설명 '.repeat(40)}`).groups[0].entries[0];
  assert.equal(long.title, '성당'); assert.ok(long.memo.startsWith('설명'));
  assert.ok(parse('가'.repeat(500)).groups[0].entries[0].title.length <= 200);
  const many = parse(Array.from({ length: 230 }, (_, index) => `곳 ${index}`).join('\n'));
  assert.deepEqual([many.count, many.more], [200, 30]);
  assert.deepEqual(parse(' \n\t\n--- \n').count, 0);
});
test('넣는 명령은 시각이 있으면 시간순, 없으면 앞 줄 뒤에 둔다', () => {
  let next = 0;
  const command = L.toCommand([{ dayId: 'd0', entries: [{ title: 'A', time: '', cat: 'tour', memo: '' }, { title: 'B', time: '09:00', cat: 'tour', memo: '' }, { title: 'C', time: '', cat: 'tour', memo: '' }] }], () => `n${++next}`);
  assert.deepEqual(command.commands.map(({ position, anchorId }) => [position, anchorId]), [['end', undefined], ['time', undefined], ['after', 'n2']]);
});

test('밤 일정 다음의 새벽은 다음 날이고, 괄호 안의 안내 시각은 이름에 남긴다(v2.8.8)', () => {
  assert.deepEqual(rows(parse('22:00 야시장\n새벽 1시 숙소')), [[0, '22:00 야시장', '+1일 01:00 숙소']]);
  assert.deepEqual(rows(parse('오후 11시 공연\n오전 12시 30분 택시')), [[0, '23:00 공연', '+1일 00:30 택시']]);
  assert.deepEqual(rows(parse('새벽 5시 공항\n09:00 비행')), [[0, '05:00 공항', '09:00 비행']]);
  assert.deepEqual(rows(parse('14:00 도착\n새벽 1시 숙소')), [[0, '14:00 도착', '01:00 숙소']], '낮 일정 다음이면 순서를 섞어 적은 것으로 둔다');
  assert.deepEqual(rows(parse('기요미즈데라 (09:00 오픈)\n10:00 산책')), [[0, '- 기요미즈데라 (09:00 오픈)', '10:00 산책']]);
  assert.deepEqual(rows(parse('가상 식당 [마감 21:00] 18:30')), [[0, '18:30 가상 식당 [마감 21:00]']]);
  assert.deepEqual(rows(parse('성당 (09:00)\n공원 (10:00~11:00)')), [[0, '09:00 성당', '10:00~11:00 공원']]);
});
test('앞뒤를 바꿔 적은 시각은 시작만 남기고 그 사실을 알린다(v2.9.5)', () => {
  const entries = value => parse(value).groups[0].entries.map(entry => [entry.time, entry.reversed]);
  assert.deepEqual(entries('16:30~16:00 가상 산책\n23:00~01:00 가상 야간 버스\n09:00~10:00 가상 아침'), [['16:30', true], ['23:00~+1일 01:00', false], ['09:00~10:00', false]]);
});
