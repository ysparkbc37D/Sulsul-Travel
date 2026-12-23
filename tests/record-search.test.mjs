import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { expenseMatches, expenseIndexes, findSpots } = createRequire(import.meta.url)('../js/domain/record-search.js');
const ramen = { title: '라멘 Ichiran', memo: '심야 할인', cat: 'food', amount: 1290, krw: 11610, curr: 'JPY', date: '2030-08-12', payMethod: 'cash', type: 'expense' };

test('지출 찾기: 이름·메모·분류·통화·결제를 대소문자와 순서 없이 찾고, 띄어 쓴 낱말은 모두 맞아야 한다', () => {
  for (const query of ['', '  ', '라멘', 'ichiran', '할인 라멘', '식비', '식사 현금', 'jpy', '지출']) assert.equal(expenseMatches(ramen, query), true, query);
  for (const query of ['우동', '라멘 우동', '교통', '카드', '수입']) assert.equal(expenseMatches(ramen, query), false, query);
});
test('지출 찾기: 금액은 앞자리로, 날짜는 월·일로 찾고 숫자가 아무 데나 걸리지 않는다', () => {
  for (const query of ['1290', '1,290', '11610', '₩11,610', '12', '2030-08', '8월', '12일', '8월12일', '8월 12일', '8/12', '8.12']) assert.equal(expenseMatches(ramen, query), true, query);
  for (const query of ['290', '610', '1', '8', '2030-09', '9월', '8/13', '30', '9월 12일']) assert.equal(expenseMatches(ramen, query), false, query);
});
test('지출 찾기: 전체 목록의 순번을 돌려주고 빠진 값에도 멈추지 않는다', () => {
  assert.deepEqual(expenseIndexes([{ title: '우동' }, ramen, {}, null, { title: '라멘', type: 'income' }], '라멘'), [1, 4]);
  assert.deepEqual(expenseIndexes(undefined, '라멘'), []);
});
test('장소 찾기: 이름에 있는 것을 먼저, 취소한 일정은 빼고, 한 글자로는 찾지 않는다', () => {
  const trips = [{ id: 'a', days: [{ spots: [{ id: 's1', title: '시장', memo: '파란 고래 식당 옆' }, { id: 's2', title: '파란고래 식당', cancelled: true }] }, {}] }, { id: 'b', days: [{ spots: [null, { id: 's3', title: '고래 식당' }] }] }, null];
  const found = findSpots(trips, '고래 식당', { isActive: spot => !spot.cancelled });
  assert.deepEqual(found.map(hit => [hit.trip.id, hit.dayIndex, hit.spot.id]), [['b', 0, 's3'], ['a', 0, 's1']]);
  assert.deepEqual(findSpots(trips, '고'), []);
  assert.deepEqual(findSpots(trips, ''), []);
});
