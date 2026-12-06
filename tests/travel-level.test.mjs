import test from 'node:test';
import assert from 'node:assert/strict';
import TravelLevel from '../js/domain/travel-level.js';

const { requiredXP, levelForXP, calculate, TIERS } = TravelLevel;

test('TravelLevel API·TIERS는 고정이고 XP 곡선은 단조 증가하며 이진 탐색이 정확하다', () => {
  assert.equal(Object.isFrozen(TravelLevel), true);
  assert.equal(Object.isFrozen(TIERS), true);
  assert.equal(requiredXP(1), 0);
  let prev = -1;
  for (const lv of [1, 2, 5, 10, 11, 30, 100, 300, 700, 1000, 1005]) {
    const xp = requiredXP(lv);
    assert.ok(xp > prev, `requiredXP(${lv}) must strictly increase`);
    assert.equal(levelForXP(xp).level, lv);
    prev = xp;
  }
  assert.equal(levelForXP(0).title, '여행 입문자');
  assert.equal(levelForXP(requiredXP(10)).title, '길 위 탐험가');
  assert.equal(levelForXP(requiredXP(30)).title, '여권 수집가');
  assert.equal(levelForXP(requiredXP(100)).title, '대륙 항해사');
  assert.equal(levelForXP(requiredXP(1000)).title, '전설의 방랑자');
});

test('가상 예제(isSample: true)는 레벨·XP·업적 계산에서 완전히 제외된다', () => {
  const sampleOnly = [{
    id: 'demo-1',
    isSample: true,
    countries: ['대만'],
    cities: ['타이베이', '타이중'],
    days: [{ dayNum: 1, spots: [{ completed: true }] }],
    expenses: [{ amount: 100 }],
    checklist: [{ checked: true }]
  }];
  const res = calculate(sampleOnly);
  assert.equal(res.level, 1);
  assert.equal(res.totalXP, 0);
  assert.equal(res.stats.tripCount, 0);
  assert.equal(res.stats.sampleExcludedCount, 1);
  assert.equal(res.unlockedCount, 0);
});

test('실제 여행 데이터로 6대 영역 XP·업적·캡(가계부 30건·준비물 20개)을 순수 계산한다', () => {
  const realTrips = [
    {
      id: 't1',
      stage: 'completed',
      countries: ['일본', '태국', '스페인'],
      cities: ['도쿄', '방콕', '바르셀로나'],
      days: Array.from({ length: 7 }, (_, i) => ({
        dayNum: i + 1,
        city: i < 3 ? '도쿄' : '방콕',
        spots: [{ id: `s-${i}`, completed: true }]
      })),
      journals: { '2025-01-01': { text: '첫 기록', photos: ['p1', 'p2'] } },
      expenses: Array.from({ length: 40 }, (_, i) => ({ id: `e-${i}`, amount: 1000 })),
      checklist: Array.from({ length: 25 }, (_, i) => ({ id: `c-${i}`, checked: true }))
    }
  ];
  const snapshotBefore = JSON.stringify(realTrips);
  const res = calculate(realTrips);
  assert.equal(JSON.stringify(realTrips), snapshotBefore, '입력 여행 배열을 변형하지 않아야 한다');

  // trips: 80 + 120 = 200
  // destinations: 3*150 + 3*60 = 630
  // days: 7*25 + 7*15 = 280
  // records: 1*40 + 2*20 = 80
  // finances: min(40, 30)*10 = 300
  // packing: min(25, 20)*5 = 100
  // total = 1590 XP
  assert.equal(res.totalXP, 1590);
  assert.ok(res.level >= 10, `1590 XP should reach Lv.10+, got Lv.${res.level}`);
  assert.equal(res.title, '길 위 탐험가');

  const unlockedIds = new Set(res.achievements.filter(a => a.unlocked).map(a => a.id));
  assert.equal(unlockedIds.has('first_trip'), true);
  assert.equal(unlockedIds.has('completed_trip'), true);
  assert.equal(unlockedIds.has('world_3'), true);
  assert.equal(unlockedIds.has('budget_pro'), true);
  assert.equal(unlockedIds.has('long_voyage'), true);
  assert.equal(unlockedIds.has('world_10'), false);
});
