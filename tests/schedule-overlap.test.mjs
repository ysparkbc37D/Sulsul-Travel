/* 하루 안에서 겹치는 시각 찾기(SulsulTravel.ScheduleOverlap)와 여러 일정을 한 번에 넣기(LiveItinerary batch) 검사 (v2.8.6). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Live = require('../js/domain/live-itinerary.js');
const Overlap = require('../js/domain/schedule-overlap.js');
const spot = (id, time, extra = {}) => ({ id, title: id.toUpperCase(), time, ...extra });
const pairs = (...spots) => Object.fromEntries([...Overlap.find({ spots })].map(([id, others]) => [id, others.map(other => other.id).join('')]));

test('겹치는 일정만 서로 가리킨다', () => {
  assert.deepEqual(pairs(spot('a', '09:00~11:00'), spot('b', '09:30'), spot('c', '11:00')), { a: 'b', b: 'a' }, '끝나는 시각에 시작하면 겹치지 않는다');
  assert.deepEqual(pairs(spot('a', '09:00'), spot('b', '09:00'), spot('c', '09:01')), { a: 'b', b: 'a' }, '같은 시각에 시작한다');
  assert.deepEqual(pairs(spot('a', '09:00~18:00'), spot('b', '10:00~11:00'), spot('c', '13:00')), { a: 'bc', b: 'a', c: 'a' });
  assert.deepEqual(pairs(spot('a', '23:00~01:00'), spot('b', '+1일 00:30')), { a: 'b', b: 'a' }, '자정을 넘는다');
});
test('지우거나 다녀온 일정, 시각이 없거나 시계가 다른 일정은 겹침을 알리지 않는다', () => {
  for (const extra of [{ removed: true }, { cancelled: true }, { deferred: true }, { skipped: true }, { completed: true }]) assert.deepEqual(pairs(spot('a', '09:00~11:00'), spot('b', '09:30', extra)), {}, JSON.stringify(extra));
  assert.deepEqual(pairs(spot('a', ''), spot('b', ''), spot('c', '오전')), {});
  assert.deepEqual(pairs(spot('a', '13:00 (서울)~18:00 (파리)'), spot('b', '15:00')), {});
  assert.deepEqual(pairs(spot('a', '13:00~18:00', { isDateLine: true }), spot('b', '15:00')), {});
});
test('무엇과 겹치는지 글로 적는다', () => {
  assert.equal(Overlap.text([spot('a', '09:00~11:00')]), '시간이 겹쳐요: 09:00~11:00 A');
  assert.equal(Overlap.text([spot('a', '09:00'), spot('b', '09:00')]), '시간이 겹쳐요: 09:00 A 외 1개');
  assert.equal(Overlap.text(undefined), '');
});

const trip = () => ({ id: 't', days: [{ id: 'd1', spots: [spot('x', '10:00'), spot('y', '12:00')] }, { id: 'd2', spots: [] }] });
const insert = (dayId, id, time, extra) => ({ type: 'insert', dayId, item: { id, title: id, time }, position: 'time', ...extra });
const order = value => value.days.map(day => day.spots.filter(Live.active).map(item => item.id).join(''));
test('여러 일정을 한 번에 넣고 한 번에 되돌린다', () => {
  const target = trip();
  const result = Live.apply(target, { type: 'batch', commands: [insert('d1', 'b', '11:00'), insert('d1', 'a', '09:00'), insert('d1', 'c', '', { position: 'after', anchorId: 'a' }), insert('d2', 'e', '08:00')] });
  assert.deepEqual(order(target), ['acxby', 'e']);
  assert.deepEqual([target.planHistory.length, target.planHistory[0].type, target.planHistory[0].title, target.planRevision, result.affectedDayIds], [1, 'batch', '일정 4개 추가', 1, ['d1', 'd2']]);
  Live.validateMetadata(target);
  Live.apply(target, { type: 'undo', eventId: result.eventId });
  assert.deepEqual(order(target), ['xy', '']);
});
test('묶음 넣기는 하나라도 틀리면 여행을 바꾸지 않는다', () => {
  for (const [commands, message] of [
    [[insert('d1', 'a', '09:00'), insert('d1', 'a', '10:00')], /ID가 중복/], [[insert('d1', 'a', '09:00'), insert('d9', 'b', '10:00')], /날짜가 변경/],
    [[insert('d1', 'a', '9시')], /시간 형식/], [[insert('d1', 'a', '09:00'), { type: 'update', dayId: 'd1', itemId: 'x', changes: { title: 'z' } }], /일괄 조정/]]) {
    const target = trip(), before = JSON.stringify(target);
    assert.throws(() => Live.apply(target, { type: 'batch', commands }), message);
    assert.equal(JSON.stringify(target), before);
  }
});
test('시각에 맞춘 자리는 시각이 같으면 뒤, 없으면 끝이다', () => {
  const target = trip();
  Live.apply(target, insert('d1', 'a', '10:00'));
  Live.apply(target, insert('d1', 'b', ''));
  assert.equal(order(target)[0], 'xayb');
  Live.apply(target, { type: 'update', dayId: 'd1', itemId: 'y', changes: { time: '08:00' }, position: 'time' });
  assert.equal(order(target)[0], 'yxab');
});
