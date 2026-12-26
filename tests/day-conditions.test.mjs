import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../js/domain/country-catalog.js');
const { find } = require('../js/domain/day-conditions.js');
const Transfer = require('../js/domain/trip-transfer.js');
const look = (countries, date, city, ...spots) => {
  const found = find({ countries }, { title: `${city} 하루`, city, date, spots: spots.map(title => ({ title })) });
  return [found.altitude?.text ?? null, found.climate?.badge ?? null];
};

test('고도와 날씨 안내는 그 나라에서만 보인다(v2.9.6)', () => {
  assert.deepEqual(look(['페루'], '2031-05-01', '쿠스코'), ['해발 3,400m (고산)', '아침 5°C / 낮 20°C']);
  assert.deepEqual(look(['칠레'], '2031-05-01', '아타카마', '달의 계곡 노을'), ['해발 2,400m (주의)', '일교차 20°C 건조']);
  assert.deepEqual(look(['칠레'], '2031-05-01', '산티아고'), ['해발 570m', null]);
  for (const [country, city, spot] of [['스페인', '산티아고 데 콤포스텔라', '대성당'], ['요르단', '와디럼', '달의 계곡 지프'], ['스위스', '인터라켄', '융프라우 빙하'], ['아이슬란드', '레이캬비크', '빙하 하이킹'], ['일본', '오사카', '토레스 바'], ['일본', '도쿄', '페루 식당 쿠스코']]) assert.deepEqual(look([country], '2031-05-01', city, spot), [null, null], city);
});

test('여러 나라를 도는 여행은 그날의 도시가 있는 나라만 본다', () => {
  assert.deepEqual(look(['페루', '일본'], '2031-05-01', '도쿄', '쿠스코 식당'), [null, null]);
  assert.deepEqual(look(['페루', '일본'], '2031-05-01', '쿠스코')[0], '해발 3,400m (고산)');
  assert.deepEqual(look(['칠레', '스페인'], '2031-05-01', '산티아고 데 콤포스텔라'), [null, null]);
  assert.deepEqual(look(['아르헨티나', '칠레'], '2031-10-05', '엘 칼라파테', '모레노 빙하'), ['해발 200~1,000m', '체감 0~8°C 돌풍'], '목록에 없는 도시는 여행의 나라로 본다');
});

test('철을 타는 안내는 맞는 달에만, 날짜를 모르면 보이지 않는다', () => {
  assert.equal(look(['캐나다'], '2031-10-05', '밴쿠버')[1], '가을 10~15°C');
  for (const date of ['2031-01-10', '2031-07-10', '', undefined]) assert.equal(look(['캐나다'], date, '밴쿠버')[1], null, String(date));
  assert.equal(look(['아르헨티나'], '2031-01-10', '엘 찰텐', '피츠로이')[1], '강풍 대비', '한여름에는 0~8°C라고 하지 않는다');
  assert.equal(look(['아르헨티나'], '2031-07-10', '엘 찰텐', '피츠로이')[1], null);
});

test('나라를 적지 않은 여행은 도시로 나라를 알 때만 보이고, 빈 자료에도 멈추지 않는다', () => {
  assert.equal(look([], '2031-05-01', '쿠스코')[0], '해발 3,400m (고산)');
  assert.deepEqual(look(undefined, '2031-05-01', '가상시', '쿠스코 식당'), [null, null]);
  for (const [trip, day] of [[null, null], [{}, {}], [{ countries: ['없는 나라'] }, { spots: [null, {}] }]]) assert.deepEqual(find(trip, day), { altitude: null, climate: null });
});

test('받은 여행의 날짜나 준비물 이름이 글이 아니면 가져오지 않는다(v2.9.6)', () => {
  const trip = more => ({ title: '가상 여행', startDate: '2031-05-01', endDate: '2031-05-01', days: [], ...more });
  assert.ok(Transfer.validateTrip(trip({ checklist: [{ text: '여권' }, { text: null }] })));
  assert.throws(() => Transfer.validateTrip(trip({ startDate: { a: 1 } })), /여행 날짜 형식/);
  assert.throws(() => Transfer.validateTrip(trip({ endDate: 5 })), /여행 날짜 형식/);
  assert.throws(() => Transfer.validateTrip(trip({ checklist: [{ text: { a: 1 } }] })), /준비물 형식/);
});
