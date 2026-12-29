// 해외 주요 13개국 행정구역(일본 도도부현·미국 주·유럽/대양주/아시아) 메타데이터와 지연 로드 SVG 경계 검사 (v3.0.5).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.SulsulTravel = {};
const data = require('../js/domain/world-subregions-data.js');
const paths = require('../js/domain/world-subregions-paths.js');

test('13개국 행정구역 수, 고유 식별자, SVG path 유한 좌표 검증', () => {
  assert.equal(data.meta.countryCount, 13);
  assert.equal(data.countryOf('JP').subregionIds.length, 47);
  assert.equal(data.countryOf('US').subregionIds.length, 51);
  assert.equal(data.countryOf('FR').subregionIds.length, 13);
  assert.equal(data.countryOf('IT').subregionIds.length, 20);
  assert.equal(data.countryOf('ES').subregionIds.length, 17);
  assert.equal(data.countryOf('GB').subregionIds.length, 4);
  assert.equal(data.countryOf('DE').subregionIds.length, 16);
  assert.equal(data.countryOf('CH').subregionIds.length, 26);
  assert.equal(data.countryOf('AU').subregionIds.length, 8);
  assert.equal(data.countryOf('CA').subregionIds.length, 13);

  const ids = new Set();
  for (const sub of data.subregions) {
    assert.ok(!ids.has(sub.id), `중복 id: ${sub.id}`);
    ids.add(sub.id);
    const d = paths[sub.id];
    assert.ok(typeof d === 'string' && d.startsWith('M') && d.endsWith('Z'), `${sub.id} path 누락`);
    const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    assert.ok(nums.length >= 6 && nums.every(Number.isFinite), `${sub.id} 좌표 오류`);
    assert.ok(Number.isFinite(sub.cx) && Number.isFinite(sub.cy), `${sub.id} 중심 좌표 오류`);
  }
});

test('주요 해외 도시가 올바른 행정구역으로 매핑되고 댕글링 참조가 없다', () => {
  assert.equal(data.subregionForCity('JP', '도쿄'), 'sub:JP:13');
  assert.equal(data.subregionForCity('JP', '오사카'), 'sub:JP:27');
  assert.equal(data.subregionForCity('JP', '삿포로'), 'sub:JP:01');
  assert.equal(data.subregionForCity('US', '뉴욕'), 'sub:US:ny');
  assert.equal(data.subregionForCity('US', '로스앤젤레스'), 'sub:US:ca');
  assert.equal(data.subregionForCity('US', '하와이'), 'sub:US:hi');
  assert.equal(data.subregionForCity('US', '워싱턴DC'), 'sub:US:dc');
  assert.equal(data.subregionForCity('FR', '파리'), 'sub:FR:ile-de-france');
  assert.equal(data.subregionForCity('IT', '로마'), 'sub:IT:lazio');
  assert.equal(data.subregionForCity('ES', '바르셀로나'), 'sub:ES:cataluna');
  assert.equal(data.subregionForCity('GB', '런던'), 'sub:GB:england');
  assert.equal(data.subregionForCity('GB', '에든버러'), 'sub:GB:scotland');

  for (const [cc, table] of Object.entries(data.cityToSubregion)) {
    for (const [city, subId] of Object.entries(table)) {
      assert.ok(data.subregionOf(subId), `댕글링 참조: ${cc} ${city} -> ${subId}`);
    }
  }
});

test('파일 크기 예산 및 오프라인 지연 로딩 구조 유지', () => {
  const dataSize = statSync(new URL('../js/domain/world-subregions-data.js', import.meta.url)).size;
  const pathSize = statSync(new URL('../js/domain/world-subregions-paths.js', import.meta.url)).size;
  assert.ok(dataSize < 60_000, `world-subregions-data.js 너무 큼: ${dataSize}`);
  assert.ok(pathSize < 240_000, `world-subregions-paths.js 너무 큼: ${pathSize}`);
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(page.includes('id="lazy-world-subregions"'));
  assert.ok(sw.includes('world-subregions-data.js'));
  assert.ok(sw.includes('world-subregions-paths.js'));
  assert.ok(sw.includes('world-subregions-loader.js'));
});
