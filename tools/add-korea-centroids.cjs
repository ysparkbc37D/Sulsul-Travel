/* 대한민국 17개 시·도 및 250개 시·군·구 대표 위경도(lat, lng) 주입기 (일회성 빌드 도구).
 * 출처: southkorea/southkorea-maps (Apache-2.0), 원천: 통계청 KOSTAT 2018 행정구역 경계.
 * 사용법: node tools/add-korea-centroids.cjs <skorea-municipalities-2018-geo.json 경로> */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const INPUT = process.argv[2];
if (!INPUT || !fs.existsSync(INPUT)) {
  console.error('사용법: node tools/add-korea-centroids.cjs <skorea-municipalities-2018-geo.json>');
  process.exit(1);
}

const OUT_FILE = path.resolve(__dirname, '..', 'js', 'domain', 'korea-map-data.js');
const DATA = require(OUT_FILE);
const GEO = JSON.parse(fs.readFileSync(INPUT, 'utf8'));

// 2018 KOSTAT -> 2020 SGIS 명칭 보정
const NAME_ALIAS = {
  '23:남구': '미추홀구',
  '29:세종시': '세종특별자치시'
};

function ringAreaCentroid(ring) {
  let area2 = 0, cx = 0, cy = 0;
  let sx = 0, sy = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    const cross = x1 * y2 - x2 * y1;
    area2 += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
    sx += x1;
    sy += y1;
  }
  if (Math.abs(area2) < 1e-12) {
    return { area: 0, lng: sx / Math.max(1, n), lat: sy / Math.max(1, n) };
  }
  return { area: Math.abs(area2) / 2, lng: cx / (3 * area2), lat: cy / (3 * area2) };
}

function largestPolygonCentroid(geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let best = null;
  for (const poly of polys) {
    if (!poly || !poly[0] || poly[0].length < 3) continue;
    const c = ringAreaCentroid(poly[0]);
    if (!best || c.area > best.area) best = c;
  }
  return best;
}

function normKey(name) {
  return String(name || '').replace(/\s+/g, '');
}

const byPrefixAndName = new Map();
const byCode = new Map();
for (const feature of GEO.features || []) {
  const code = String(feature.properties?.code || '');
  const prefix = code.slice(0, 2);
  const rawName = String(feature.properties?.name || '').trim();
  const c = largestPolygonCentroid(feature.geometry);
  if (!c) continue;
  const lat = Math.round(c.lat * 1000) / 1000;
  const lng = Math.round(c.lng * 1000) / 1000;
  const aliased = NAME_ALIAS[`${prefix}:${rawName}`] || rawName;
  byPrefixAndName.set(`${prefix}:${normKey(rawName)}`, { lat, lng, code });
  byPrefixAndName.set(`${prefix}:${normKey(aliased)}`, { lat, lng, code });
  byCode.set(code, { lat, lng, name: rawName });
}

// 시·군·구 매칭
let matched = 0;
const missing = [];
const nextSigungus = DATA.sigungus.map(g => {
  const prefix = g.sidoId.replace(/^kr-/, '');
  const hit = byPrefixAndName.get(`${prefix}:${normKey(g.rawName)}`) || byPrefixAndName.get(`${prefix}:${normKey(g.name)}`);
  if (!hit) {
    missing.push(`${g.id}:${g.sidoShortName}:${g.rawName}`);
    return g;
  }
  assert.ok(hit.lat >= 33.0 && hit.lat <= 38.7, `위도 범위 오류: ${g.id} ${hit.lat}`);
  assert.ok(hit.lng >= 124.5 && hit.lng <= 132.0, `경도 범위 오류: ${g.id} ${hit.lng}`);
  matched++;
  return { ...g, lat: hit.lat, lng: hit.lng };
});

assert.equal(missing.length, 0, `매칭 누락 시군구: ${missing.join(', ')}`);
assert.equal(matched, DATA.sigungus.length, `전체 매칭 수 불일치: ${matched}/${DATA.sigungus.length}`);

// 시·도 대표 위경도 (인천은 옹진 백령도 제외하고 본토·강화 평균으로 계산해 지도 포커스 왜곡 방지)
const nextSidos = DATA.sidos.map(s => {
  const children = nextSigungus.filter(g => g.sidoId === s.id);
  const core = s.id === 'kr-23' ? children.filter(g => g.id !== 'kr-23-09') : children;
  const lat = Math.round((core.reduce((a, b) => a + b.lat, 0) / core.length) * 1000) / 1000;
  const lng = Math.round((core.reduce((a, b) => a + b.lng, 0) / core.length) * 1000) / 1000;
  assert.ok(lat >= 33.0 && lat <= 38.7 && lng >= 124.5 && lng <= 132.0, `시도 범위 오류: ${s.id} ${lat},${lng}`);
  return { ...s, lat, lng };
});

const nextData = {
  meta: {
    ...DATA.meta,
    centroidSource: 'southkorea/southkorea-maps KOSTAT (2018)'
  },
  sidos: nextSidos,
  sigungus: nextSigungus
};

const header = `/* 대한민국 17개 시·도 및 250개 시·군·구의 이름·식별자·라벨 위치·대표 위경도 (v2.7.0 경계선 분리, v3.0.6 위경도 보강).
 * 원천: 통계청 SGIS 오픈 API (2020 행정구역 경계), 가공: statgarten/maps (MIT License).
 * 대표 위경도: southkorea/southkorea-maps KOSTAT (2018, Apache-2.0) · tools/add-korea-centroids.cjs. */
(function (root) {
  'use strict';
  const DATA = ${JSON.stringify(nextData)};
  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.KoreaMapData = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})(typeof window !== 'undefined' ? window : globalThis);
`;

fs.writeFileSync(OUT_FILE, header, 'utf8');
console.log(JSON.stringify({ sidos: nextSidos.length, sigungus: matched, bytes: Buffer.byteLength(header, 'utf8') }));
