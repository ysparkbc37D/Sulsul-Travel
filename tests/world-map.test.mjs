// 해외 방문 지도의 밑그림(v3.0.1). 어림으로 그린 그림이라, 앱이 아는 도시가 제 나라 안이나 바로 곁에 놓이는지를 잰다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.SulsulTravel = {};
require('../js/domain/country-catalog.js');
const PlaceCoords = require('../js/domain/place-coords.js');
const map = require('../js/domain/world-map.js');
const countries = globalThis.SulsulTravel.CountryCatalog.COUNTRY_DATABASE;
// 눈금: 경도 1도가 10칸이다. 아래의 '도'는 모두 이 칸을 10으로 나눈 값이다.
const rings = new Map(map.codes.map(code => [code, map.path(code).split('Z').filter(Boolean).map(part => {
  const numbers = part.match(/-?\d+(?:\.\d+)?/g).map(Number);
  return Array.from({ length: numbers.length / 2 }, (_, i) => [numbers[2 * i], numbers[2 * i + 1]]);
})]));
const inRing = (ring, x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
// 겹친 고리는 구멍이다(남아프리카공화국 안의 레소토).
const inCountry = (code, x, y) => rings.get(code).reduce((inside, ring) => inRing(ring, x, y) ? !inside : inside, false);
const toEdge = (code, x, y) => Math.min(...rings.get(code).flatMap(ring => ring.map(([ax, ay], i) => {
  const [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
})));

// 안도라처럼 아주 작은 나라는 큰 나라 위에 얹어 그린다. 표에서 큰 나라보다 뒤에 있어야 가려지지 않는다.
const laidOver = (small, big) => {
  const [left, top, right, bottom] = map.box(small);
  return (right - left) * (bottom - top) < 100 && map.codes.indexOf(small) > map.codes.indexOf(big);
};

test('나라 목록의 나라는 아주 작은 네 곳을 빼고 모두 그림이 있다', () => {
  const missing = countries.map(country => country.code).filter(code => !rings.has(code));
  assert.deepEqual(missing.sort(), ['HK', 'MC', 'MO', 'VA'], '이 네 곳은 점으로만 보인다');
  for (const [code, list] of rings) {
    assert.match(code, /^[A-Z]{2}$/);
    assert.ok(list.length && list.every(ring => ring.length >= 3 && ring.every(point => point.every(Number.isFinite))), code);
  }
});

test('앱이 아는 해외 도시는 제 나라 안이거나 0.35도 안쪽의 바닷가에 놓이고, 이웃 나라로 넘어가지 않는다', () => {
  let count = 0, inside = 0;
  const far = [], crossed = [];
  for (const country of countries) {
    if (!rings.has(country.code)) continue;
    for (const name of PlaceCoords.names(country.code)) {
      const place = PlaceCoords.locate(name, [country.name]);
      if (!place || place.code !== country.code) continue;
      const [x, y] = map.point(place.lng, place.lat);
      count++;
      if (inCountry(country.code, x, y)) inside++;
      else if (toEdge(country.code, x, y) > 3.5) far.push(`${country.name} ${name} ${(toEdge(country.code, x, y) / 10).toFixed(2)}도`);
      for (const code of map.codes) if (code !== country.code && !laidOver(country.code, code) && inCountry(code, x, y) && toEdge(code, x, y) > 1.5) crossed.push(`${country.name} ${name} → ${code} ${(toEdge(code, x, y) / 10).toFixed(2)}도`);
    }
  }
  assert.ok(count >= 250, `도시 ${count}곳`);
  assert.deepEqual(far, []);
  assert.deepEqual(crossed, []);
  assert.ok(inside / count > 0.85, `제 나라 안 ${inside}/${count}`);
});

test('나라의 가운데는 제 땅 안이고 다른 나라와 겹치지 않는다', () => {
  for (const code of map.codes) {
    const [x, y] = map.center(code), [left, top, right, bottom] = map.box(code);
    // 자리는 한 칸(0.1도) 단위로 맞춘다. 산마리노처럼 한 칸보다 작은 나라는 바로 곁도 괜찮다.
    assert.ok(inCountry(code, x, y) || toEdge(code, x, y) <= 1, `${code} 가운데가 땅 밖이다`);
    assert.ok(x >= left - 1 && x <= right + 1 && y >= top - 1 && y <= bottom + 1, code);
    for (const other of map.codes) if (other !== code) assert.ok(!inCountry(other, x, y) || laidOver(code, other), `${code}의 가운데가 ${other}에 가려진다`);
  }
});

test('이웃한 나라끼리 0.6도 넘게 겹치지 않는다', () => {
  const deep = [];
  for (const [code, list] of rings) for (const ring of list) for (const [x, y] of ring) for (const other of map.codes) {
    if (other !== code && !laidOver(code, other) && inCountry(other, x, y) && toEdge(other, x, y) > 6) deep.push(`${code} → ${other} (${x},${y}) ${(toEdge(other, x, y) / 10).toFixed(2)}도`);
  }
  assert.deepEqual(deep, []);
});

test('밑그림은 해외 지도를 열 때만 받고 오프라인 목록에도 있다', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const template = page.match(/<template id="lazy-world-map"><script defer src="(js\/domain\/world-map\.js\?v=[\d.]+)" integrity="sha384-[^"]+"><\/script><\/template>/);
  assert.ok(template, '주소와 무결성 해시가 template 안에 있어야 한다');
  assert.equal(page.split('domain/world-map.js?').length, 2, 'template 밖에서 불러오면 시작할 때 받는다');
  assert.ok(worker.includes(`'./${template[1]}'`), '오프라인에서도 열리도록 서비스 워커가 같은 주소를 미리 받는다');
  assert.ok(statSync(new URL('../js/domain/world-map.js', import.meta.url)).size < 260_000);
});

test('3D 정사영 지구본: 36개 시점 유한 좌표, 미주 표시, 대척점 중국 숨김 (v3.0.4)', () => {
  const numRe = /-?\d+(?:\.\d+)?/g;
  for (let lng = -180; lng < 180; lng += 40) {
    for (let lat = -60; lat <= 60; lat += 40) {
      const view = { lng, lat };
      const grat = map.globeGraticule(view);
      assert.ok(grat.startsWith('M'), `경위선 누락 (${lng},${lat})`);
      for (const n of grat.match(numRe).map(Number)) {
        assert.ok(Number.isFinite(n) && Math.abs(n) <= 1005, `경위선 좌표 범위 초과: ${n} (${lng},${lat})`);
      }
      for (const code of map.codes) {
        const d = map.globePath(code, view);
        if (!d) continue;
        assert.ok(d.startsWith('M') && d.endsWith('Z'), `${code} path 형식 오류`);
        for (const n of d.match(numRe).map(Number)) {
          assert.ok(Number.isFinite(n) && Math.abs(n) <= 1005, `${code} 좌표 범위 초과: ${n} (${lng},${lat})`);
        }
      }
    }
  }
  const usFront = map.globePath('US', { lng: -95, lat: 25 });
  assert.ok(usFront.length > 50, '미주 시점에서 미국이 보여야 한다');
  assert.equal(map.globePoint(-74.01, 40.71, { lng: -95, lat: 25 }).visible, true, '미주 시점에서 뉴욕 핀이 보여야 한다');

  const cnAntipode = map.globePath('CN', { lng: -60, lat: -35 });
  assert.equal(cnAntipode, '', '아르헨티나 시점에서 대척점 중국은 숨겨져야 한다');
  assert.equal(map.globePoint(116.4, 39.9, { lng: -60, lat: -35 }).visible, false, '대척점 핀은 숨겨져야 한다');

  const krGeo = map.centerGeo('KR');
  assert.ok(krGeo && krGeo.lng > 125 && krGeo.lng < 131 && krGeo.lat > 34 && krGeo.lat < 39, `KR centerGeo 오류: ${JSON.stringify(krGeo)}`);
});

test('세계 지도 모든 나라(194개국)가 TravelPlaces 카탈로그에 100% 등록되고 58개 추가국 기록·도출·GL 박스 정상 (v3.0.7)', () => {
  const TravelPlaces = require('../js/domain/travel-places.js');
  const catalog = TravelPlaces.buildCatalog();
  const missing = map.codes.filter(code => !catalog.byId.has(`country:${code}`));
  assert.deepEqual(missing, [], `미등록 국가: ${missing.join(', ')}`);
  assert.equal(TravelPlaces.EXTRA_WORLD_COUNTRIES.length, 58);

  // 그린란드(GL) 2D 박스가 날짜변경선 래핑으로 3766 폭으로 찢어지지 않아야 한다.
  const glBox = map.box('GL');
  assert.ok(glBox && (glBox[2] - glBox[0]) < 900, `GL 박스 폭 비정상: ${JSON.stringify(glBox)}`);

  // 주요 추가국 검색 · 방문 기록 · 커스텀 도시 추가 · 완료 여행 도출 · 통계 검증
  const spotCodes = [
    ['LY', '리비아', '트리폴리'],
    ['NG', '나이지리아', '라고스'],
    ['RU', '러시아', '모스크바'],
    ['UA', '우크라이나', '키이우'],
    ['IR', '이란', '테헤란'],
    ['VE', '베네수엘라', '카라카스'],
    ['GL', '그린란드', '누크']
  ];
  let state = TravelPlaces.emptyState();
  for (const [code, name, city] of spotCodes) {
    const found = TravelPlaces.searchRegions(name, { placeState: state, level: 'country' });
    assert.ok(found.some(r => r.id === `country:${code}`), `${name}(${code}) 검색 실패`);
    state = TravelPlaces.createVisit(state, { regionId: `country:${code}`, date: '2026-05-01', oneLine: `${name} 기록` }).state;
    const added = TravelPlaces.createCustomRegion(state, { name: city, parentId: `country:${code}` });
    assert.equal(added.region.countryCode, code);
    assert.equal(added.region.level, 'city');
    state = added.state;
  }
  const derived = TravelPlaces.deriveVisitsFromTrips([
    { id: 'cmp-ly', title: '리비아 출장', status: 'completed', startDate: '2024-02-01', endDate: '2024-02-03', countries: ['리비아'], cities: [], days: [] },
    { id: 'cmp-ru', title: '러시아 기차', status: 'completed', startDate: '2024-03-01', endDate: '2024-03-05', countries: ['러시아'], cities: [], days: [] }
  ], state);
  assert.ok(derived.some(v => v.regionId === 'country:LY'), '리비아 완료 여행 도출 실패');
  assert.ok(derived.some(v => v.regionId === 'country:RU'), '러시아 완료 여행 도출 실패');

  const snap = TravelPlaces.resolveTimelineAndStats(state, [], { includeDerived: true });
  assert.equal(snap.counts.overseasRegions, spotCodes.length);
});
