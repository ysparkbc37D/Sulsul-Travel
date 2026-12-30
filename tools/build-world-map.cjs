/* Natural Earth 50m Admin-0 기반 세계 지도 정적 데이터 생성기 (일회성 빌드 도구, v3.0.6).
 * 출처: Natural Earth 50m Admin-0 Countries (Public Domain).
 * 기존 js/domain/world-map.js의 API·국가 코드 집합(194개)·오버레이 순서를 보존하면서
 * 0.05°~0.1°급 정밀 해안선·주요 섬 윤곽선과 확대 세밀 경위선(15°/30°)을 생성한다.
 * 사용법: node tools/build-world-map.cjs <ne_50m_admin_0_countries.geojson> [dpTolerance] */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const INPUT = process.argv[2];
const DP_TOL = Number(process.argv[3] || 0.085);
if (!INPUT || !fs.existsSync(INPUT)) {
  console.error('사용법: node tools/build-world-map.cjs <ne_50m_admin_0_countries.geojson> [dpTolerance]');
  process.exit(1);
}

const OUT_FILE = path.resolve(__dirname, '..', 'js', 'domain', 'world-map.js');
const existingSrc = fs.readFileSync(OUT_FILE, 'utf8');

// 기존 LAND의 키 순서와 값(GF/RE 등 폴백용) 추출
const oldLandMatch = existingSrc.match(/const LAND = \{([\s\S]*?)\n  \};/);
if (!oldLandMatch) throw new Error('기존 LAND 블록을 찾지 못했습니다.');
const OLD_LAND = new Map();
for (const m of oldLandMatch[1].matchAll(/^\s*([A-Z]{2}):\s*'([^']+)'/gm)) {
  OLD_LAND.set(m[1], m[2]);
}
const TARGET_CODES = [...OLD_LAND.keys()];

// 알려진 여행 도시 좌표 로드 (작은 섬이라도 반드시 지도에 남긴다)
global.SulsulTravel = {};
require(path.resolve(__dirname, '..', 'js', 'domain', 'country-catalog.js'));
const PlaceCoords = require(path.resolve(__dirname, '..', 'js', 'domain', 'place-coords.js'));
const COUNTRIES_DB = global.SulsulTravel.CountryCatalog.COUNTRY_DATABASE;
const CITIES_BY_CODE = new Map();
for (const country of COUNTRIES_DB) {
  const pts = [];
  for (const name of PlaceCoords.names(country.code)) {
    const p = PlaceCoords.locate(name, [country.name]);
    if (p && p.code === country.code) pts.push({ name, lng: p.lng, lat: p.lat });
  }
  CITIES_BY_CODE.set(country.code, pts);
}

function pointNearRing(lng, lat, ring, pad = 0.25) {
  const b = ringBounds(ring);
  return lng >= b.minX - pad && lng <= b.maxX + pad && lat >= b.minY - pad && lat <= b.maxY + pad;
}

const NE = JSON.parse(fs.readFileSync(INPUT, 'utf8'));
const BY_CODE = new Map();
const EXTRA_FEATURES = [];

for (const f of NE.features || []) {
  const p = f.properties || {};
  if (p.ADM0_A3 === 'SOL' || p.NAME === 'Somaliland') {
    EXTRA_FEATURES.push({ code: 'SO', feature: f });
    continue;
  }
  if (p.ADM0_A3 === 'CYN' || p.NAME === 'N. Cyprus') {
    EXTRA_FEATURES.push({ code: 'CY', feature: f });
    continue;
  }
  const cands = [p.ISO_A2, p.ISO_A2_EH, p.POSTAL].filter(x => x && x !== '-99' && /^[A-Z]{2}$/.test(x));
  let assigned = false;
  for (const c of cands) {
    if (OLD_LAND.has(c) && !BY_CODE.has(c)) {
      BY_CODE.set(c, f);
      assigned = true;
      break;
    }
  }
  if (!assigned && p.NAME === 'Kosovo' && !BY_CODE.has('XK')) BY_CODE.set('XK', f);
  if (!assigned && p.NAME === 'France' && !BY_CODE.has('FR')) BY_CODE.set('FR', f);
  if (!assigned && p.NAME === 'Norway' && !BY_CODE.has('NO')) BY_CODE.set('NO', f);
}

// 점과 선분 사이 거리 (도 단위)
function perpDist(pt, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / len2));
  return Math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy));
}

function dpSimplify(pts, tol) {
  if (pts.length <= 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop();
    let maxD = -1, idx = -1;
    for (let i = lo + 1; i < hi; i++) {
      const d = perpDist(pts[i], pts[lo], pts[hi]);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > lo && idx < hi) {
      keep[idx] = 1;
      stack.push([lo, idx], [idx, hi]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}

const fmt = n => {
  const r = Math.round(n * 20) / 20; // 0.05도 단위 양자화로 파일 크기 최적화 + 디테일 보존
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, '');
};

function ringBounds(ring) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function ringArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

function simplifyRing(rawRing, tol, isHole = false) {
  // 닫힌 점 제거
  let pts = rawRing.map(([x, y]) => [x, y]);
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6) {
    pts.pop();
  }
  if (pts.length < 3) return null;
  // 둘레 기준 반으로 갈라 Douglas-Peucker 적용 (닫힌 고리의 시작점 왜곡 방지)
  let farIdx = 1, farD = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > farD) { farD = d; farIdx = i; }
  }
  const part1 = dpSimplify(pts.slice(0, farIdx + 1), tol);
  const part2 = dpSimplify([...pts.slice(farIdx), pts[0]], tol);
  const merged = [...part1.slice(0, -1), ...part2.slice(0, -1)];
  if (merged.length < 3) return null;
  // 양자화 후 연속 중복 제거
  const q = [];
  for (const [x, y] of merged) {
    const sx = fmt(x), sy = fmt(y);
    if (q.length && q[q.length - 1][0] === sx && q[q.length - 1][1] === sy) continue;
    q.push([sx, sy]);
  }
  if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
  if (q.length < 3) return null;
  // 홀은 너무 작은 호수/내해면 제외
  if (isHole && ringArea(merged) < 0.05) return null;
  return q.map(p => `${p[0]} ${p[1]}`).join(' ');
}

function polygonsOf(feature) {
  const g = feature?.geometry;
  if (!g) return [];
  return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
}

function extractRingsForCode(code, feature, tol) {
  const polys = polygonsOf(feature);
  const cities = CITIES_BY_CODE.get(code) || [];
  // 주요 땅 필터 (큰 나라는 아주 작은 무인도만 빼고, 여행 도시가 있는 섬은 항상 보존)
  const candidates = [];
  for (const poly of polys) {
    const outer = poly[0];
    if (!outer || outer.length < 3) continue;
    const b = ringBounds(outer);
    const hasCity = cities.some(c => pointNearRing(c.lng, c.lat, outer, 0.3));
    if (!hasCity) {
      // 프랑스 해외령(남미 프랑스령 기아나 등)은 별도 코드(GF)로 분리해 본토 시야 유지
      if (code === 'FR' && (b.cx < -10 || b.cy < 35)) continue;
      if (code === 'NL' && b.cy < 45) continue;
      if (code === 'GB' && (b.cy < 45 || b.cx < -15)) continue;
      if (code === 'NO' && b.cy < 50) continue;
      if (code === 'US' && b.cx > 160) continue;
      if (code === 'RU' && b.cx < 0) continue;
      if (code === 'FJ' && b.cx < 0) continue;
      if (code === 'KI' && b.cx < 0) continue;
      if (code === 'CL' && b.cx < -90) continue;
      if (code === 'ES' && b.cy < 20) continue;
      if (code === 'PT' && b.cx < -35) continue;
      if (code === 'NZ' && b.cy < -50 && b.w < 0.4) continue;
    }
    candidates.push({ poly, b, area: ringArea(outer), hasCity });
  }
  if (!candidates.length) return [];
  candidates.sort((a, b) => (b.hasCity - a.hasCity) || (b.area - a.area));
  const maxArea = Math.max(...candidates.map(c => c.area));
  const bigCountry = maxArea > 15;
  const maxRings = ['CA', 'RU', 'US', 'ID', 'JP', 'PH', 'GB', 'NO', 'GR', 'CL', 'HR', 'FI', 'SE', 'CN', 'AU', 'NZ', 'KR'].includes(code) ? 20 : (bigCountry ? 12 : 10);
  const minDim = bigCountry ? 0.22 : 0.08;
  const minArea = bigCountry ? 0.04 : 0.005;

  const picked = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.hasCity || c.area === maxArea || (picked.length < maxRings && (c.b.w >= minDim || c.b.h >= minDim) && c.area >= minArea)) {
      picked.push(c);
    }
  }
  const out = [];
  for (const c of picked) {
    // 작은 나라는 더 낮은 단순화 오차로 모양 유지
    const useTol = c.area < 1.5 ? Math.min(tol, 0.04) : (c.area < 8 ? Math.min(tol, 0.065) : tol);
    const outerStr = simplifyRing(c.poly[0], useTol, false);
    if (outerStr) out.push(outerStr);
    // 레소토(ZA 안 구멍) 같은 주요 구멍(내륙국)만 보존
    if (code === 'ZA') {
      for (let h = 1; h < c.poly.length; h++) {
        const hs = simplifyRing(c.poly[h], useTol, true);
        if (hs) out.push(hs);
      }
    }
  }
  return out;
}

function oldRingsNearUncoveredCities(code, ringStrings) {
  const cities = CITIES_BY_CODE.get(code) || [];
  if (!cities.length) return [];
  const WEST = -32;
  const wrap = lng => lng < WEST ? lng + 360 : lng;
  const across = lng => Math.round(lng * 10);
  const down = lat => Math.round(-Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 1800 / Math.PI);
  const toXY = r => {
    const shift = r.reduce((s, [lng]) => s + lng, 0) / r.length < WEST ? 360 : 0;
    return r.map(([lng, lat]) => [across(lng + shift), down(lat)]);
  };
  const parseRaw = s => {
    const nums = s.split(' ').map(Number), pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      let lng = nums[i];
      if (lng > 180) lng -= 360;
      pts.push([lng, nums[i + 1]]);
    }
    return pts;
  };
  const inRing = (ring, x, y) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) odd = !odd;
    }
    return odd;
  };
  const edgeDist = (ring, x, y) => Math.min(...ring.map(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  }));
  const covered = (ringList, c) => {
    const x = across(wrap(c.lng)), y = down(c.lat);
    return ringList.some(r => inRing(r, x, y) || edgeDist(r, x, y) <= 3.0);
  };

  const currentXY = ringStrings.map(s => toXY(parseRaw(s)));
  const missing = cities.filter(c => !covered(currentXY, c));
  if (!missing.length) return [];
  const oldStrs = (OLD_LAND.get(code) || '').split(';').filter(Boolean);
  const added = [];
  for (const s of oldStrs) {
    const rXY = toXY(parseRaw(s));
    if (missing.some(c => covered([rXY], c))) added.push(s);
  }
  return added;
}

const landLines = [];
for (const code of TARGET_CODES) {
  let rings = [];
  const f = BY_CODE.get(code);
  if (f) rings.push(...extractRingsForCode(code, f, DP_TOL));
  for (const ex of EXTRA_FEATURES) {
    if (ex.code === code) rings.push(...extractRingsForCode(code, ex.feature, DP_TOL));
  }
  if (rings.length) {
    rings.push(...oldRingsNearUncoveredCities(code, rings));
  }
  // 매칭 실패(GF, RE 등) 또는 지나치게 작아 소실된 경우 기존 윤곽선 유지
  const value = rings.length ? rings.join(';') : OLD_LAND.get(code);
  landLines.push(`    ${code}: '${value}'`);
}

// 기존 파일에서 LAND 블록과 globeGraticule만 교체
let nextSrc = existingSrc
  .replace(/\/\* 세계 지도 밑그림 \(v3\.0\.1/, '/* 세계 지도 밑그림 (v3.0.6, Natural Earth 50m 기반 정밀 해안선')
  .replace(/const LAND = \{[\s\S]*?\n  \};/, `const LAND = {\n${landLines.join(',\n')}\n  };`)
  .replace(
    'const across = lng => Math.round(lng * 10);',
    'const across = lng => Math.round(lng * 100) / 10;'
  )
  .replace(
    'const down = lat => Math.round(-Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 1800 / Math.PI);',
    'const down = lat => Math.round(-Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 18000 / Math.PI) / 10;'
  );

// 확대 시 15도 세밀 경위선 (view.zoom >= 1.8)
const oldGrat = `    for (let lo = -180; lo < 180; lo += 30) {
      const lngs = [], lats = [];
      for (let la = -75; la <= 75; la += 5) { lngs.push(lo); lats.push(la); }
      line(lngs, lats);
    }
    for (let la = -60; la <= 60; la += 30) {
      const lngs = [], lats = [];
      for (let lo = -180; lo <= 180; lo += 5) { lngs.push(lo); lats.push(la); }
      line(lngs, lats);
    }`;
const newGrat = `    const step = (view?.zoom || 1) >= 1.8 ? 15 : 30;
    for (let lo = -180; lo < 180; lo += step) {
      const lngs = [], lats = [];
      for (let la = -75; la <= 75; la += 5) { lngs.push(lo); lats.push(la); }
      line(lngs, lats);
    }
    for (let la = step === 15 ? -75 : -60; la <= (step === 15 ? 75 : 60); la += step) {
      const lngs = [], lats = [];
      for (let lo = -180; lo <= 180; lo += 5) { lngs.push(lo); lats.push(la); }
      line(lngs, lats);
    }`;
if (!nextSrc.includes(oldGrat)) {
  if (!nextSrc.includes('const step = (view?.zoom || 1) >= 1.8 ? 15 : 30;')) {
    throw new Error('globeGraticule 블록을 찾지 못했습니다.');
  }
} else {
  nextSrc = nextSrc.replace(oldGrat, newGrat);
}

fs.writeFileSync(OUT_FILE, nextSrc, 'utf8');
console.log(JSON.stringify({ codes: landLines.length, dpTol: DP_TOL, bytes: Buffer.byteLength(nextSrc, 'utf8') }));
