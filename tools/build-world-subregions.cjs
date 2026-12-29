/* 해외 주요 13개국 행정구역(일본 도도부현·미국 주·유럽/대양주/아시아 주·레지옹) SVG 정적 데이터 생성기 (일회성 빌드 도구).
 * 출처: Natural Earth 10m Admin-1 States & Provinces (Public Domain).
 * 런타임 CDN/빌드 의존성 없이 로컬 정적 모듈 두 개를 만든다:
 *   - js/domain/world-subregions-data.js   이름·식별자·라벨 좌표·도시→행정구역 매핑 (앱 시작 시 로드)
 *   - js/domain/world-subregions-paths.js  단순화된 SVG 경계 경로 (해외 나라 지도를 열 때만 지연 로드)
 * 사용법: node tools/build-world-subregions.cjs <ne_10m_admin_1.geojson 경로> */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const INPUT = process.argv[2];
if (!INPUT || !fs.existsSync(INPUT)) {
  console.error('사용법: node tools/build-world-subregions.cjs <ne_10m_admin_1.geojson>');
  process.exit(1);
}

const ROOT = path.resolve(__dirname, '..');
const OUT_DATA = path.join(ROOT, 'js', 'domain', 'world-subregions-data.js');
const OUT_PATHS = path.join(ROOT, 'js', 'domain', 'world-subregions-paths.js');

global.SulsulTravel = {};
require(path.join(ROOT, 'js', 'domain', 'country-catalog.js'));
const PlaceCoords = require(path.join(ROOT, 'js', 'domain', 'place-coords.js'));
const COUNTRIES_DB = global.SulsulTravel.CountryCatalog.COUNTRY_DATABASE;

// 프랑스·이탈리아·스페인·영국 광역 행정구역 한국어 명칭 사전
const GROUP_KO = {
  FR: {
    'Île-de-France': ['일드프랑스', '일드프랑스'],
    'Auvergne-Rhône-Alpes': ['오베르뉴론알프', '론알프'],
    'Bourgogne-Franche-Comté': ['부르고뉴프랑슈콩테', '부르고뉴'],
    'Bretagne': ['브르타뉴', '브르타뉴'],
    'Centre-Val de Loire': ['상트르발드루아르', '루아르'],
    'Corse': ['코르시카', '코르시카'],
    'Grand Est': ['그랑테스트', '그랑테스트'],
    'Hauts-de-France': ['오드프랑스', '오드프랑스'],
    'Normandie': ['노르망디', '노르망디'],
    'Nouvelle-Aquitaine': ['누벨아키텐', '아키텐'],
    'Occitanie': ['옥시타니', '옥시타니'],
    'Pays de la Loire': ['페이드라루아르', '페이드라루아르'],
    "Provence-Alpes-Côte-d'Azur": ['프로방스알프코트다쥐르', '프로방스']
  },
  IT: {
    'Abruzzo': ['아브루초주', '아브루초'],
    'Apulia': ['풀리아주', '풀리아'],
    'Basilicata': ['바실리카타주', '바실리카타'],
    'Calabria': ['칼라브리아주', '칼라브리아'],
    'Campania': ['캄파니아주', '캄파니아'],
    'Emilia-Romagna': ['에밀리아로마냐주', '에밀리아'],
    'Friuli-Venezia Giulia': ['프리울리베네치아줄리아주', '프리울리'],
    'Lazio': ['라치오주', '라치오'],
    'Liguria': ['리구리아주', '리구리아'],
    'Lombardia': ['롬바르디아주', '롬바르디아'],
    'Marche': ['마르케주', '마르케'],
    'Molise': ['몰리세주', '몰리세'],
    'Piemonte': ['피에몬테주', '피에몬테'],
    'Sardegna': ['사르데냐주', '사르데냐'],
    'Sicily': ['시칠리아주', '시칠리아'],
    'Toscana': ['토스카나주', '토스카나'],
    'Trentino-Alto Adige': ['트렌티노알토아디제주', '트렌티노'],
    'Umbria': ['움브리아주', '움브리아'],
    "Valle d'Aosta": ['발레다오스타주', '발레다오스타'],
    'Veneto': ['베네토주', '베네토']
  },
  ES: {
    'Andalucía': ['안달루시아', '안달루시아'],
    'Aragón': ['아라곤', '아라곤'],
    'Asturias': ['아스투리아스', '아스투리아스'],
    'Canary Is.': ['카나리아 제도', '카나리아'],
    'Cantabria': ['칸타브리아', '칸타브리아'],
    'Castilla y León': ['카스티야이레온', '카스티야레온'],
    'Castilla-La Mancha': ['카스티야라만차', '라만차'],
    'Cataluña': ['카탈루냐', '카탈루냐'],
    'Extremadura': ['에스트레마두라', '에스트레마두라'],
    'Foral de Navarra': ['나바라', '나바라'],
    'Galicia': ['갈리시아', '갈리시아'],
    'Islas Baleares': ['발레아레스 제도', '발레아레스'],
    'La Rioja': ['라리오하', '라리오하'],
    'Madrid': ['마드리드', '마드리드'],
    'Murcia': ['무르시아', '무르시아'],
    'País Vasco': ['바스크', '바스크'],
    'Valenciana': ['발렌시아', '발렌시아']
  },
  GB: {
    'England': ['잉글랜드', '잉글랜드'],
    'Scotland': ['스코틀랜드', '스코틀랜드'],
    'Wales': ['웨일스', '웨일스'],
    'Northern Ireland': ['북아일랜드', '북아일랜드']
  }
};

// 한국어 표기 정리 (Natural Earth 일부 어색한 번역 보정)
const NAME_KO_FIX = {
  'US-DC': ['워싱턴 D.C.', '워싱턴DC'],
  'US-NY': ['뉴욕주', '뉴욕'],
  'US-CA': ['캘리포니아주', '캘리포니아'],
  'US-HI': ['하와이주', '하와이'],
  'US-AK': ['알래스카주', '알래스카'],
  'US-WA': ['워싱턴주', '워싱턴'],
  'US-TX': ['텍사스주', '텍사스'],
  'US-FL': ['플로리다주', '플로리다'],
  'US-NV': ['네바다주', '네바다'],
  'US-IL': ['일리노이주', '일리노이'],
  'US-MA': ['매사추세츠주', '매사추세츠'],
  'US-OR': ['오리건주', '오리건'],
  'US-AZ': ['애리조나주', '애리조나'],
  'US-UT': ['유타주', '유타'],
  'US-CO': ['콜로라도주', '콜로라도'],
  'US-GA': ['조지아주', '조지아'],
  'US-PA': ['펜실베이니아주', '펜실베이니아'],
  'US-NJ': ['뉴저지주', '뉴저지'],
  'US-VA': ['버지니아주', '버지니아'],
  'AU-NT': ['노던 준주', '노던준주'],
  'AU-ACT': ['호주 수도 준주', '캔버라(ACT)'],
  'AU-NSW': ['뉴사우스웨일스주', '뉴사우스웨일스'],
  'AU-VIC': ['빅토리아주', '빅토리아'],
  'AU-QLD': ['퀸즐랜드주', '퀸즐랜드'],
  'AU-WA': ['서호주', '서호주'],
  'AU-SA': ['남호주', '남호주'],
  'AU-TAS': ['태즈메이니아주', '태즈메이니아'],
  'JP-13': ['도쿄도', '도쿄'],
  'JP-27': ['오사카부', '오사카'],
  'JP-26': ['교토부', '교토'],
  'JP-01': ['홋카이도', '홋카이도'],
  'JP-47': ['오키나와현', '오키나와'],
  'TW-TXG': ['타이중시', '타이중']
};

const COUNTRY_CONFIGS = [
  { code: 'JP', unitLabel: '도도부현', tol: 0.055, minRingArea: 0.008 },
  { code: 'US', unitLabel: '주', tol: 0.14, minRingArea: 0.03, inset: 'US' },
  { code: 'TW', unitLabel: '시·현', tol: 0.02, minRingArea: 0.001, filter: f => f.properties.iso_3166_2 !== 'TW-KIN' && f.properties.iso_3166_2 !== 'TW-LIE' },
  { code: 'FR', unitLabel: '레지옹', tol: 0.075, minRingArea: 0.015, groupBy: 'region', filter: f => f.properties.geonunit === 'France' },
  { code: 'IT', unitLabel: '주', tol: 0.06, minRingArea: 0.01, groupBy: 'region' },
  { code: 'ES', unitLabel: '자치주', tol: 0.075, minRingArea: 0.012, groupBy: 'region', filter: f => f.properties.region !== 'Ceuta' && f.properties.region !== 'Melilla', inset: 'ES' },
  { code: 'GB', unitLabel: '구성국', tol: 0.075, minRingArea: 0.015, groupBy: 'geonunit' },
  { code: 'DE', unitLabel: '주', tol: 0.06, minRingArea: 0.006 },
  { code: 'CH', unitLabel: '주', tol: 0.025, minRingArea: 0.001 },
  { code: 'AU', unitLabel: '주·준주', tol: 0.16, minRingArea: 0.04, filter: f => ['AU-WA', 'AU-NT', 'AU-SA', 'AU-QLD', 'AU-NSW', 'AU-VIC', 'AU-TAS', 'AU-ACT'].includes(f.properties.iso_3166_2) && f.properties.name !== 'Lord Howe Island' },
  { code: 'CA', unitLabel: '주·준주', tol: 0.25, minRingArea: 0.08 },
  { code: 'CN', unitLabel: '성·직할시', tol: 0.15, minRingArea: 0.03, filter: f => f.properties.iso_3166_2 && !/^CN-(HK|MO|TW)/.test(f.properties.iso_3166_2) },
  { code: 'NZ', unitLabel: '지역', tol: 0.065, minRingArea: 0.01, filter: f => f.properties.region === 'North Island' || f.properties.region === 'South Island' }
];

const mercX = lng => lng;
const mercY = lat => -Math.log(Math.tan(Math.PI / 4 + Math.max(-80, Math.min(80, lat)) * Math.PI / 360)) * 180 / Math.PI;

function ringsOfGeom(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates[0]];
  if (geom.type === 'MultiPolygon') return geom.coordinates.map(poly => poly[0]);
  return [];
}

function ringAreaSigned(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    s += ax * by - bx * ay;
  }
  return s / 2;
}

// 인접 폴리곤의 공유 내부 경계(반대 방향 반변)를 상쇄해 광역 외곽 고리를 복원한다.
function dissolveRings(rings) {
  const Q = 1000;
  const keyPt = ([x, y]) => `${Math.round(x * Q)},${Math.round(y * Q)}`;
  const ptMap = new Map();
  const edges = new Map();

  for (const raw of rings) {
    if (raw.length < 3) continue;
    const pts = raw.slice();
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    if (ringAreaSigned(pts) < 0) pts.reverse(); // 일관된 반시계 방향
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ka = keyPt(a), kb = keyPt(b);
      if (ka === kb) continue;
      ptMap.set(ka, a);
      ptMap.set(kb, b);
      const rev = `${kb}|${ka}`, fwd = `${ka}|${kb}`;
      if (edges.has(rev)) {
        const cnt = edges.get(rev) - 1;
        if (cnt <= 0) edges.delete(rev);
        else edges.set(rev, cnt);
      } else {
        edges.set(fwd, (edges.get(fwd) || 0) + 1);
      }
    }
  }

  const adj = new Map();
  for (const [ek, cnt] of edges) {
    const [ka, kb] = ek.split('|');
    if (!adj.has(ka)) adj.set(ka, []);
    for (let i = 0; i < cnt; i++) adj.get(ka).push(kb);
  }

  const out = [];
  for (const [start, nexts] of adj) {
    while (nexts.length) {
      const ringKeys = [start];
      let cur = nexts.pop(), guard = 0;
      while (cur && cur !== start && guard++ < 50000) {
        ringKeys.push(cur);
        const list = adj.get(cur);
        if (!list || !list.length) break;
        cur = list.pop();
      }
      if (cur === start && ringKeys.length >= 3) {
        out.push(ringKeys.map(k => ptMap.get(k)));
      }
    }
  }
  return out;
}

function perpDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (!dx && !dy) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function dpSimplify(pts, tol) {
  if (pts.length <= 3) return pts;
  let maxD = 0, idx = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDist(pts[i], pts[0], pts[end]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > tol) {
    const left = dpSimplify(pts.slice(0, idx + 1), tol);
    const right = dpSimplify(pts.slice(idx), tol);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

function simplifyRing(ring, tol) {
  const open = ring.slice();
  if (open.length > 1 && open[0][0] === open[open.length - 1][0] && open[0][1] === open[open.length - 1][1]) open.pop();
  if (open.length <= 4) return open;
  // 가장 먼 두 점으로 나눠 닫힌 고리 단순화
  let farIdx = Math.floor(open.length / 2), best = 0;
  for (let i = 1; i < open.length; i++) {
    const d = Math.hypot(open[i][0] - open[0][0], open[i][1] - open[0][1]);
    if (d > best) { best = d; farIdx = i; }
  }
  const a = dpSimplify(open.slice(0, farIdx + 1), tol);
  const b = dpSimplify([...open.slice(farIdx), open[0]], tol);
  const merged = [...a.slice(0, -1), ...b.slice(0, -1)];
  return merged.length >= 3 ? merged : open.slice(0, 3);
}

function pointInRing(ring, x, y) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}

function edgeDist(ring, x, y) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

function deepCenter(rings) {
  const big = rings.reduce((a, b) => Math.abs(ringAreaSigned(b)) > Math.abs(ringAreaSigned(a)) ? b : a);
  const xs = big.map(p => p[0]), ys = big.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  let best = [(minX + maxX) / 2, (minY + maxY) / 2], far = -1;
  for (let i = 1; i < 12; i++) {
    for (let j = 1; j < 12; j++) {
      const x = minX + (maxX - minX) * i / 12, y = minY + (maxY - minY) * j / 12;
      if (!pointInRing(big, x, y)) continue;
      const d = edgeDist(big, x, y);
      if (d > far) { far = d; best = [x, y]; }
    }
  }
  return best;
}

function slug(raw) {
  return String(raw || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'r';
}

function shortKo(name, code) {
  let s = name;
  if (code === 'JP') s = name.replace(/[도부현]$/, '');
  else if (code === 'TW') s = name.replace(/[시현]$/, '');
  else if (code === 'US') s = name.replace(/주$/, '');
  else if (code === 'IT' || code === 'DE' || code === 'CH') s = name.replace(/주$/, '');
  else if (code === 'CN') s = name.replace(/\s*(성|자치구|직할시|시)$/, '');
  return s.trim();
}

// 알래스카·하와이(미국), 카나리아 제도(스페인)를 본토 아래쪽에 깔끔히 배치하는 투영 변환
function transformGeoPoint(code, itemKey, lng, lat) {
  let mx = mercX(lng), my = mercY(lat);
  if (code === 'US') {
    if (itemKey === 'US-AK') {
      const adjLng = lng > 0 ? lng - 360 : lng;
      mx = -124 + (adjLng + 170) * 0.34;
      my = mercY(24) + (mercY(lat) - mercY(55)) * 0.24;
    } else if (itemKey === 'US-HI') {
      mx = -104 + (lng + 160) * 1.1;
      my = mercY(25) + (mercY(lat) - mercY(21)) * 1.1;
    }
  } else if (code === 'ES' && itemKey === 'Canary Is.') {
    mx = -9.5 + (lng + 18) * 0.7;
    my = mercY(35.3) + (mercY(lat) - mercY(28.5)) * 0.7;
  } else if (code === 'JP' && lng > 150) {
    return null;
  } else if (code === 'US' && itemKey !== 'US-AK' && itemKey !== 'US-HI' && (lng < -130 || lng > -65)) {
    return null;
  } else if (code === 'CA' && lng > 0) {
    return null;
  }
  return [mx, my];
}

const geo = JSON.parse(fs.readFileSync(INPUT, 'utf8'));
const countriesOut = [];
const subregionsOut = [];
const pathsOut = {};
const cityToSubregion = {};

for (const cfg of COUNTRY_CONFIGS) {
  let feats = geo.features.filter(f => f.properties.iso_a2 === cfg.code);
  if (cfg.filter) feats = feats.filter(cfg.filter);

  const groups = new Map();
  if (cfg.groupBy) {
    for (const f of feats) {
      const k = f.properties[cfg.groupBy];
      if (!k) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(f);
    }
  } else {
    for (const f of feats) {
      const k = f.properties.iso_3166_2 || `${cfg.code}-${slug(f.properties.name)}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(f);
    }
  }

  const items = [];
  for (const [key, list] of groups) {
    let rawRings = list.flatMap(f => ringsOfGeom(f.geometry));
    if (cfg.groupBy) rawRings = dissolveRings(rawRings);

    const ranked = rawRings.map(r => ({ r, area: Math.abs(ringAreaSigned(r)) })).sort((a, b) => b.area - a.area);
    const keptGeo = ranked.filter((x, i) => i === 0 || x.area >= cfg.minRingArea).slice(0, 8).map(x => x.r);
    if (!keptGeo.length) continue;

    const projRings = [];
    for (const ring of keptGeo) {
      const mapped = [];
      let drop = false;
      for (const [lng, lat] of ring) {
        const pt = transformGeoPoint(cfg.code, key, lng, lat);
        if (!pt) { drop = true; break; }
        mapped.push(pt);
      }
      if (!drop && mapped.length >= 3) {
        const simp = simplifyRing(mapped, cfg.tol);
        if (simp.length >= 3) projRings.push(simp);
      }
    }
    if (!projRings.length) continue;

    const first = list[0].properties;
    let name, shortName, aliases = [];
    if (cfg.groupBy && GROUP_KO[cfg.code]?.[key]) {
      [name, shortName] = GROUP_KO[cfg.code][key];
      aliases = [key];
    } else if (NAME_KO_FIX[key]) {
      [name, shortName] = NAME_KO_FIX[key];
      aliases = [first.name, first.postal].filter(Boolean);
    } else {
      name = String(first.name_ko || first.name).trim();
      if (cfg.code === 'US' && !name.endsWith('주') && key !== 'US-DC') name = `${name}주`;
      shortName = shortKo(name, cfg.code);
      aliases = [first.name, first.postal].filter(Boolean);
    }

    const codeSlug = cfg.groupBy ? slug(key) : String(key).replace(`${cfg.code}-`, '').toLowerCase();
    const id = `sub:${cfg.code}:${codeSlug}`;
    const geoCenter = deepCenter(keptGeo);
    items.push({ id, key, countryCode: cfg.code, name, shortName, aliases: [...new Set(aliases.filter(a => a && a !== name && a !== shortName))], geoRings: keptGeo, projRings, lng: Math.round(geoCenter[0] * 100) / 100, lat: Math.round(geoCenter[1] * 100) / 100 });
  }

  const allPts = items.flatMap(it => it.projRings.flat());
  const minX = Math.min(...allPts.map(p => p[0])), maxX = Math.max(...allPts.map(p => p[0]));
  const minY = Math.min(...allPts.map(p => p[1])), maxY = Math.max(...allPts.map(p => p[1]));
  const spanX = Math.max(0.01, maxX - minX), spanY = Math.max(0.01, maxY - minY);
  const PAD = 24, TARGET = 760;
  const scale = TARGET / Math.max(spanX, spanY);
  const w = Math.round(spanX * scale + PAD * 2), h = Math.round(spanY * scale + PAD * 2);
  const toSvg = ([x, y]) => [Math.round((x - minX) * scale + PAD), Math.round((y - minY) * scale + PAD)];

  const subregionIds = [];
  const validItems = [];
  for (const it of items) {
    let svgRings = it.projRings.map(ring => {
      const pts = [];
      for (const p of ring) {
        const sp = toSvg(p);
        if (!pts.length || pts[pts.length - 1][0] !== sp[0] || pts[pts.length - 1][1] !== sp[1]) pts.push(sp);
      }
      return pts;
    }).filter(r => r.length >= 3);
    // 워싱턴 D.C.처럼 축척상 2px 미만으로 뭉개지는 수도·특구는 클릭 가능한 작은 마름모로 남긴다.
    if (!svgRings.length) {
      const [dx, dy] = toSvg([mercX(it.lng), mercY(it.lat)]);
      svgRings = [[[dx, dy - 4], [dx + 4, dy], [dx, dy + 4], [dx - 4, dy]]];
    }

    const d = svgRings.map(r => `M${r.map(p => `${p[0]} ${p[1]}`).join('L')}Z`).join('');
    const [cx, cy] = deepCenter(svgRings).map(Math.round);
    pathsOut[it.id] = d;
    subregionIds.push(it.id);
    validItems.push(it);
    subregionsOut.push([it.id, cfg.code, it.name, it.shortName, cx, cy, it.lng, it.lat, ...(it.aliases.length ? [it.aliases] : [])]);
  }

  const countryInfo = COUNTRIES_DB.find(c => c.code === cfg.code);
  countriesOut.push({
    code: cfg.code,
    name: countryInfo?.name || cfg.code,
    unitLabel: cfg.unitLabel,
    viewBox: `0 0 ${w} ${h}`,
    box: [Math.round(minX * 1000) / 1000, Math.round(minY * 1000) / 1000, Math.round(scale * 1000) / 1000, PAD],
    inset: cfg.inset || '',
    subregionIds
  });

  const cityNames = new Set([...(countryInfo?.popularCities || []), ...PlaceCoords.names(cfg.code)]);
  const countryCityMap = {};
  for (const cityName of cityNames) {
    const loc = PlaceCoords.locate(cityName, [countryInfo?.name || cfg.code]);
    if (!loc || loc.code !== cfg.code) continue;
    let hit = validItems.find(it => it.geoRings.some(r => pointInRing(r, loc.lng, loc.lat)));
    if (!hit) {
      let bestD = Infinity;
      for (const it of validItems) {
        const d = Math.min(...it.geoRings.map(r => edgeDist(r, loc.lng, loc.lat)));
        if (d < bestD) { bestD = d; hit = it; }
      }
      if (bestD > 1.5) hit = null;
    }
    if (hit) countryCityMap[cityName] = hit.id;
  }
  cityToSubregion[cfg.code] = countryCityMap;
}

const dataSource = `/* 해외 주요 13개국 세부 행정구역 메타데이터 (v3.0.5, SulsulTravel.WorldSubregionsData).
 * 출처: Natural Earth 10m Admin-1 States & Provinces (Public Domain).
 * 생성 스크립트: tools/build-world-subregions.cjs (무의존성 오프라인 번들).
 * 경계선(SVG path)은 js/domain/world-subregions-paths.js에 분리해 나라 지도를 열 때만 지연 로드한다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const COUNTRIES = Object.freeze(${JSON.stringify(countriesOut)});
  const RAW_SUBREGIONS = ${JSON.stringify(subregionsOut)};
  const SUBREGIONS = Object.freeze(RAW_SUBREGIONS.map(([id, countryCode, name, shortName, cx, cy, lng, lat, aliases]) =>
    Object.freeze({ id, countryCode, name, shortName, aliases: Object.freeze(aliases || []), cx, cy, lng, lat })
  ));
  const CITY_TO_SUBREGION = Object.freeze(${JSON.stringify(cityToSubregion)});
  const COUNTRY_MAP = new Map(COUNTRIES.map(c => [c.code, c]));
  const SUBREGION_MAP = new Map(SUBREGIONS.map(s => [s.id, s]));

  function countryOf(code) { return COUNTRY_MAP.get(String(code || '').toUpperCase()) || null; }
  function subregionOf(id) { return SUBREGION_MAP.get(id) || null; }
  function subregionsOfCountry(code) {
    const c = countryOf(code);
    return c ? c.subregionIds.map(id => SUBREGION_MAP.get(id)).filter(Boolean) : [];
  }
  function subregionForCity(code, cityName) {
    const table = CITY_TO_SUBREGION[String(code || '').toUpperCase()];
    if (!table || !cityName) return null;
    return table[String(cityName).trim()] || null;
  }
  function projectCity(code, lng, lat) {
    const c = countryOf(code);
    if (!c) return null;
    const mercY = la => -Math.log(Math.tan(Math.PI / 4 + Math.max(-80, Math.min(80, la)) * Math.PI / 360)) * 180 / Math.PI;
    let mx = Number(lng), my = mercY(Number(lat));
    if (c.inset === 'US') {
      if (lat > 50) { const adj = lng > 0 ? lng - 360 : lng; mx = -124 + (adj + 170) * 0.34; my = mercY(24) + (my - mercY(55)) * 0.24; }
      else if (lng < -140 && lat < 30) { mx = -104 + (lng + 160) * 1.1; my = mercY(25) + (my - mercY(21)) * 1.1; }
    } else if (c.inset === 'ES' && lng < -12 && lat < 32) {
      mx = -9.5 + (lng + 18) * 0.7; my = mercY(35.3) + (my - mercY(28.5)) * 0.7;
    }
    const [minX, minY, scale, pad] = c.box;
    return [Math.round((mx - minX) * scale + pad), Math.round((my - minY) * scale + pad)];
  }

  const api = Object.freeze({
    meta: Object.freeze({ source: 'Natural Earth 10m Admin-1 (Public Domain)', countryCount: COUNTRIES.length, subregionCount: SUBREGIONS.length }),
    countries: COUNTRIES,
    subregions: SUBREGIONS,
    cityToSubregion: CITY_TO_SUBREGION,
    countryOf,
    subregionOf,
    subregionsOfCountry,
    subregionForCity,
    projectCity
  });
  T.WorldSubregionsData = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
`;

const pathsSource = `/* 해외 주요 13개국 세부 행정구역 SVG 경계선 (v3.0.5, SulsulTravel.WorldSubregionsPaths).
 * 앱을 시작할 때는 받지 않는다. js/presentation/world-subregions-loader.js가 나라 세부 지도를 열 때 받는다.
 * 출처: Natural Earth 10m Admin-1 States & Provinces (Public Domain). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const PATHS = Object.freeze(${JSON.stringify(pathsOut)});
  T.WorldSubregionsPaths = PATHS;
  if (typeof module !== 'undefined' && module.exports) module.exports = PATHS;
})(typeof window !== 'undefined' ? window : globalThis);
`;

fs.writeFileSync(OUT_DATA, dataSource, 'utf8');
fs.writeFileSync(OUT_PATHS, pathsSource, 'utf8');

console.log(`생성 완료: ${countriesOut.length}개국, ${subregionsOut.length}개 행정구역`);
console.log(`  data : ${OUT_DATA} (${fs.statSync(OUT_DATA).size} bytes)`);
console.log(`  paths: ${OUT_PATHS} (${fs.statSync(OUT_PATHS).size} bytes)`);
for (const c of countriesOut) {
  const mapped = Object.keys(cityToSubregion[c.code] || {}).length;
  console.log(`  ${c.code} (${c.name}): ${c.subregionIds.length} ${c.unitLabel}, viewBox=${c.viewBox}, 매핑 도시 ${mapped}곳`);
}
