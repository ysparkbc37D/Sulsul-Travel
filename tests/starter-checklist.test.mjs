// 새 여행의 준비물은 그 여행이 가는 곳에 맞는다(v2.9.8). 예전에는 칠레만 가도 마추픽추 입장권이 '필수'로 들어갔다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const kept = globalThis.window;
globalThis.window = globalThis;
require('../js/destinations/pack-south-america.js');require('../js/destinations/pack-yunnan.js');
if (kept === undefined) delete globalThis.window; else globalThis.window = kept;
const south = globalThis.destinationPackSouthAmerica, yunnan = globalThis.YunnanPack;
const words = (pack, trip) => pack.starterChecklist(trip).map(item => item.text).join(' / ');

test('남미: 마추픽추·고산병·황열병은 갈 때만 넣는다', () => {
  const chile = words(south, {countries: ['칠레'], cities: ['산티아고']});
  assert.doesNotMatch(chile, /마추픽추|고산병|황열병/);assert.match(chile, /여권/);
  assert.match(words(south, {countries: ['칠레'], cities: ['산티아고', '아타카마']}), /고산병/);
  const lima = words(south, {countries: ['페루'], cities: ['리마']});
  assert.doesNotMatch(lima, /마추픽추|고산병/);assert.match(lima, /황열병/);
  const cusco = words(south, {countries: ['페루'], cities: ['쿠스코']});
  assert.match(cusco, /마추픽추/);assert.match(cusco, /고산병/);
  assert.match(words(south, {countries: ['페루'], cities: []}), /마추픽추/, '도시를 정하지 않은 페루 여행');
  assert.match(words(south, {title: '남미 한 바퀴', countries: [], cities: []}), /황열병/);
});

test('운남: 케이블카와 고속철은 그 도시에 갈 때만 넣는다', () => {
  assert.doesNotMatch(words(yunnan, {cities: ['쿤밍']}), /옥룡설산|고속철|고산병/);
  const two = words(yunnan, {cities: ['쿤밍', '리장']});
  assert.match(two, /옥룡설산/);assert.match(two, /고속철/);assert.match(two, /고산병/);
});

test('준비물과 고산 안내는 약의 양을 정해 주지 않는다', async () => {
  const {readFileSync} = await import('node:fs');
  for (const file of ['js/presentation/plan-timeline.js', 'js/destinations/pack-south-america.js', 'js/destinations/pack-yunnan.js', 'js/presentation/create-trip-ui.js'])
    assert.doesNotMatch(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), /\d+\s*mg\b|반\s*알|코카차 수시/, file);
});
