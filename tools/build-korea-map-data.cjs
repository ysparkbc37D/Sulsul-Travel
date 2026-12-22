/* 대한민국 17개 시·도 및 250개 시·군·구 SVG 지도 정적 데이터 생성기 (일회성 빌드 도구).
 * 출처: statgarten/maps (MIT License), 원천: 통계청 SGIS 오픈 API (2020 행정구역 경계).
 * 런타임 CDN/빌드 의존성 없이 로컬 정적 모듈(js/domain/korea-map-data.js, korea-map-paths.js)을 생성한다. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const BASE_URL = 'https://raw.githubusercontent.com/statgarten/maps/main/svg/simple/';
const OUT_FILE = path.resolve(__dirname, '..', 'js', 'domain', 'korea-map-data.js');
const PATHS_FILE = path.resolve(__dirname, '..', 'js', 'domain', 'korea-map-paths.js');

const SIDO_DEFS = [
  { id: 'kr-11', rawName: '서울특별시', name: '서울특별시', shortName: '서울', aliases: ['서울', '서울시'], file: '서울특별시_시군구_경계.svg' },
  { id: 'kr-21', rawName: '부산광역시', name: '부산광역시', shortName: '부산', aliases: ['부산', '부산시'], file: '부산광역시_시군구_경계.svg' },
  { id: 'kr-22', rawName: '대구광역시', name: '대구광역시', shortName: '대구', aliases: ['대구', '대구시'], file: '대구광역시_시군구_경계.svg' },
  { id: 'kr-23', rawName: '인천광역시', name: '인천광역시', shortName: '인천', aliases: ['인천', '인천시'], file: '인천광역시_시군구_경계.svg' },
  { id: 'kr-24', rawName: '광주광역시', name: '광주광역시', shortName: '광주', aliases: ['광주', '광주시'], file: '광주광역시_시군구_경계.svg' },
  { id: 'kr-25', rawName: '대전광역시', name: '대전광역시', shortName: '대전', aliases: ['대전', '대전시'], file: '대전광역시_시군구_경계.svg' },
  { id: 'kr-26', rawName: '울산광역시', name: '울산광역시', shortName: '울산', aliases: ['울산', '울산시'], file: '울산광역시_시군구_경계.svg' },
  { id: 'kr-29', rawName: '세종특별자치시', name: '세종특별자치시', shortName: '세종', aliases: ['세종', '세종시'], file: '세종특별자치시_시군구_경계.svg' },
  { id: 'kr-31', rawName: '경기도', name: '경기도', shortName: '경기', aliases: ['경기'], file: '경기도_시군구_경계.svg' },
  { id: 'kr-32', rawName: '강원도', name: '강원특별자치도', shortName: '강원', aliases: ['강원', '강원도'], file: '강원도_시군구_경계.svg' },
  { id: 'kr-33', rawName: '충청북도', name: '충청북도', shortName: '충북', aliases: ['충북'], file: '충청북도_시군구_경계.svg' },
  { id: 'kr-34', rawName: '충청남도', name: '충청남도', shortName: '충남', aliases: ['충남'], file: '충청남도_시군구_경계.svg' },
  { id: 'kr-35', rawName: '전라북도', name: '전북특별자치도', shortName: '전북', aliases: ['전북', '전라북도'], file: '전라북도_시군구_경계.svg' },
  { id: 'kr-36', rawName: '전라남도', name: '전라남도', shortName: '전남', aliases: ['전남'], file: '전라남도_시군구_경계.svg' },
  { id: 'kr-37', rawName: '경상북도', name: '경상북도', shortName: '경북', aliases: ['경북'], file: '경상북도_시군구_경계.svg' },
  { id: 'kr-38', rawName: '경상남도', name: '경상남도', shortName: '경남', aliases: ['경남'], file: '경상남도_시군구_경계.svg' },
  { id: 'kr-39', rawName: '제주특별자치도', name: '제주특별자치도', shortName: '제주', aliases: ['제주', '제주도'], file: '제주특별자치도_시군구_경계.svg' }
];

// 주요 관광 거점 시군구 초기 태그 힌트 (사용자가 자유롭게 수정·확장 가능)
const DEFAULT_TAGS_HINT = {
  '제주시': ['바다', '섬', '음식'],
  '서귀포시': ['바다', '섬', '자연'],
  '강릉시': ['바다', '카페', '음식'],
  '속초시': ['바다', '산', '온천'],
  '양양군': ['바다', '자연'],
  '고성군': ['바다', '자연'],
  '춘천시': ['산', '자연', '음식'],
  '경주시': ['역사', '골목'],
  '여수시': ['바다', '야경', '음식'],
  '전주시': ['역사', '음식', '골목'],
  '통영시': ['바다', '섬', '야경'],
  '거제시': ['바다', '섬'],
  '남해군': ['바다', '자연'],
  '해운대구': ['바다', '도시', '야경'],
  '수영구': ['바다', '카페'],
  '울릉군': ['섬', '바다', '자연'],
  '옹진군': ['섬', '바다'],
  '강화군': ['역사', '섬'],
  '종로구': ['역사', '골목', '도시'],
  '강남구': ['도시', '야경'],
  '마포구': ['골목', '카페', '도시'],
  '중구': ['도시', '역사'],
  '아산시': ['온천'],
  '예산군': ['온천', '음식'],
  '유성구': ['온천', '도시'],
  '충주시': ['온천', '산'],
  '울진군': ['바다', '온천'],
  '청송군': ['산', '온천'],
  '단양군': ['산', '자연'],
  '담양군': ['자연', '음식'],
  '순천시': ['자연', '역사'],
  '안동시': ['역사', '음식'],
  '부여군': ['역사'],
  '공주시': ['역사'],
  '목포시': ['바다', '골목', '음식'],
  '군산시': ['역사', '골목', '음식'],
  '보령시': ['바다', '섬'],
  '태안군': ['바다', '자연'],
  '신안군': ['섬', '바다'],
  '완도군': ['섬', '바다'],
  '진도군': ['섬', '바다'],
  '평창군': ['산', '힐링'],
  '인제군': ['산', '자연'],
  '가평군': ['자연', '힐링'],
  '양평군': ['자연', '힐링'],
  '파주시': ['자연', '골목']
};

function roundCoords(d) {
  return String(d || '')
    .replace(/-?\d+(?:\.\d+)?/g, n => String(Math.round(Number(n))))
    .replace(/\s+/g, ' ')
    .trim();
}

function subPathMetrics(subPath) {
  const nums = (subPath.match(/-?\d+/g) || []).map(Number);
  const deduped = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = nums[i], y = nums[i + 1];
    if (deduped.length >= 2 && deduped[deduped.length - 2] === x && deduped[deduped.length - 1] === y) {
      continue;
    }
    deduped.push(x, y);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX) || deduped.length < 4) {
    return { d: subPath, width: 0, height: 0, area: 0, cx: 400, cy: 400 };
  }
  const hasClose = /Z\s*$/i.test(subPath);
  const d = `M${deduped.join(' ')}${hasClose ? 'Z' : ''}`;
  const width = maxX - minX;
  const height = maxY - minY;
  return {
    d,
    width,
    height,
    area: Math.max(width, 0.5) * Math.max(height, 0.5),
    cx: Math.round((minX + maxX) / 2),
    cy: Math.round((minY + maxY) / 2)
  };
}

function optimizePathD(rawDs) {
  const combined = rawDs.map(roundCoords).filter(Boolean).join(' ');
  const parts = (combined.match(/M[^M]+/g) || []).map(s => s.trim()).filter(Boolean);
  if (!parts.length) return { d: combined, cx: 400, cy: 400 };
  const measured = parts.map(subPathMetrics);
  let largest = measured[0];
  for (const m of measured) {
    if (m.area > largest.area) largest = m;
  }
  // 다중 서브패스(섬 포함)가 2개 이상이고 본토/주요 섬이 존재하는 경우에만 2px×2px 미만 초미세 점 제외
  const filtered = measured.length > 1
    ? measured.filter(m => m === largest || m.width >= 2 || m.height >= 2)
    : measured;
  return {
    d: (filtered.length ? filtered : [largest]).map(m => m.d).join(''),
    cx: largest.cx,
    cy: largest.cy
  };
}

function parseSvgEntities(svgText) {
  const viewBox = ((svgText.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 800 800').trim();
  const inner = svgText
    .replace(/^[\s\S]*?<g id="[^"]*경계">\s*/, '')
    .replace(/\s*<\/g>\s*<\/svg>\s*$/, '');
  const items = [];
  let pos = 0;
  while (pos < inner.length) {
    const nextG = inner.indexOf('<g ', pos);
    const nextP = inner.indexOf('<path ', pos);
    if (nextG === -1 && nextP === -1) break;
    if (nextG !== -1 && (nextP === -1 || nextG < nextP)) {
      const endG = inner.indexOf('</g>', nextG);
      if (endG === -1) break;
      const block = inner.slice(nextG, endG + 4);
      const id = (block.match(/<g\s+id="([^"]+)"/) || [])[1];
      const ds = [...block.matchAll(/\bd="([^"]+)"/g)].map(m => m[1]);
      if (id && ds.length) {
        const opt = optimizePathD(ds);
        items.push({ rawName: id.trim(), path: opt.d, cx: opt.cx, cy: opt.cy });
      }
      pos = endG + 4;
    } else {
      const endP = inner.indexOf('/>', nextP);
      if (endP === -1) break;
      const block = inner.slice(nextP, endP + 2);
      const id = (block.match(/\bid="([^"]+)"/) || [])[1];
      const d = (block.match(/\bd="([^"]+)"/) || [])[1];
      if (id && d) {
        const opt = optimizePathD([d]);
        items.push({ rawName: id.trim(), path: opt.d, cx: opt.cx, cy: opt.cy });
      }
      pos = endP + 2;
    }
  }
  return { viewBox, items };
}

function shortSigunguName(name) {
  if (name === '세종시') return '세종';
  if (name.includes(' ')) {
    // 예: '수원시 장안구' -> '수원 장안'
    const parts = name.split(/\s+/);
    const city = parts[0].replace(/시$/, '');
    const gu = parts.slice(1).join(' ');
    return `${city} ${gu}`;
  }
  if (name.length > 2 && /[시군구]$/.test(name)) {
    return name.slice(0, -1);
  }
  return name;
}

async function fetchSvg(filename) {
  const url = BASE_URL + encodeURIComponent(filename);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`SVG 다운로드 실패 (${res.status}): ${filename}`);
  return res.text();
}

async function build() {
  const nationalText = await fetchSvg('전국_시도_경계.svg');
  const national = parseSvgEntities(nationalText);
  if (national.items.length !== 17) {
    throw new Error(`전국 시·도 개수 불일치: 기대 17, 실제 ${national.items.length}`);
  }
  const nationalByName = new Map(national.items.map(item => [item.rawName, item]));

  const sidos = [];
  const sigungus = [];

  for (const def of SIDO_DEFS) {
    const nat = nationalByName.get(def.rawName);
    if (!nat) throw new Error(`전국 지도에서 시·도를 찾지 못함: ${def.rawName}`);
    const sidoText = await fetchSvg(def.file);
    const parsed = parseSvgEntities(sidoText);
    const sorted = [...parsed.items].sort((a, b) => a.rawName.localeCompare(b.rawName, 'ko'));
    const sigunguIds = [];

    sorted.forEach((item, index) => {
      const id = `${def.id}-${String(index + 1).padStart(2, '0')}`;
      const displayName = item.rawName === '세종시' ? '세종특별자치시' : item.rawName;
      sigunguIds.push(id);
      sigungus.push({
        id,
        sidoId: def.id,
        sidoName: def.name,
        sidoShortName: def.shortName,
        name: displayName,
        rawName: item.rawName,
        shortName: shortSigunguName(item.rawName),
        path: item.path,
        cx: item.cx,
        cy: item.cy,
        defaultTags: DEFAULT_TAGS_HINT[item.rawName] || []
      });
    });

    sidos.push({
      id: def.id,
      rawName: def.rawName,
      name: def.name,
      shortName: def.shortName,
      aliases: def.aliases,
      nationalPath: nat.path,
      nationalCx: nat.cx,
      nationalCy: nat.cy,
      viewBox: parsed.viewBox,
      sigunguIds
    });
  }

  if (sidos.length !== 17 || sigungus.length !== 250) {
    throw new Error(`행정구역 수 불일치: 시도=${sidos.length}, 시군구=${sigungus.length}`);
  }

  const payload = {
    meta: {
      source: '통계청 SGIS (2020) · statgarten/maps (MIT)',
      sidoCount: sidos.length,
      sigunguCount: sigungus.length,
      nationalViewBox: national.viewBox
    },
    sidos,
    sigungus
  };

  const sizes = writeFiles(payload).map(([file, bytes]) => `${path.basename(file)} ${(bytes / 1024).toFixed(1)} KB`);
  console.log(`생성 완료: 시도 ${sidos.length}개, 시군구 ${sigungus.length}개 (${sizes.join(', ')})`);
}

// 이름·식별자·라벨 위치는 앱이 시작할 때 쓰고, 경계선(전체의 약 90%)은 방문 지도·엽서를 열 때만 쓴다(v2.7.0). 그래서 두 파일로 쓴다.
function renderSources(payload) {
  const sidos = payload.sidos.map(({ nationalPath, ...rest }) => rest);
  const sigungus = payload.sigungus.map(({ path: line, ...rest }) => rest);
  const paths = Object.fromEntries([...payload.sidos.map(s => [s.id, s.nationalPath]), ...payload.sigungus.map(g => [g.id, g.path])]);
  const credit = [
    ' * 원천: 통계청 SGIS 오픈 API (2020 행정구역 경계), 가공: statgarten/maps (MIT License).',
    ' * 생성 스크립트: tools/build-korea-map-data.cjs (무의존성 오프라인 번들). */',
    '(function (root) {',
    "  'use strict';"
  ];
  const data = [
    '/* 대한민국 17개 시·도 및 250개 시·군·구의 이름·식별자·라벨 위치 (v2.7.0에서 경계선을 korea-map-paths.js로 나눔).',
    ...credit,
    '  const DATA = ' + JSON.stringify({ meta: payload.meta, sidos, sigungus }) + ';',
    '  Object.freeze(DATA.meta);',
    '  DATA.sidos.forEach(s => { Object.freeze(s.aliases); Object.freeze(s.sigunguIds); Object.freeze(s); });',
    '  Object.freeze(DATA.sidos);',
    '  DATA.sigungus.forEach(g => { Object.freeze(g.defaultTags); Object.freeze(g); });',
    '  Object.freeze(DATA.sigungus);',
    '  Object.freeze(DATA);',
    '  root.SulsulTravel = root.SulsulTravel || {};',
    '  root.SulsulTravel.KoreaMapData = DATA;',
    "  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;",
    "})(typeof window !== 'undefined' ? window : globalThis);",
    ''
  ].join('\n');
  const lines = [
    '/* 대한민국 시·도(전국 지도)와 시·군·구(시·도 지도)의 SVG 경계선. 지역 식별자 → path (v2.7.0).',
    ' * 앱을 시작할 때는 받지 않는다. js/presentation/korea-map-loader.js가 방문 지도·엽서를 열 때 받는다.',
    ...credit,
    '  root.SulsulTravel = root.SulsulTravel || {};',
    '  root.SulsulTravel.KoreaMapPaths = Object.freeze(' + JSON.stringify(paths) + ');',
    "  if (typeof module !== 'undefined' && module.exports) module.exports = root.SulsulTravel.KoreaMapPaths;",
    "})(typeof window !== 'undefined' ? window : globalThis);",
    ''
  ].join('\n');
  return [[OUT_FILE, data], [PATHS_FILE, lines]];
}

function writeFiles(payload) {
  return renderSources(payload).map(([file, source]) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, source, 'utf8');
    return [file, Buffer.byteLength(source, 'utf8')];
  });
}

if (require.main === module) build().catch(error => {
  console.error(error);
  process.exit(1);
});

module.exports = { renderSources, writeFiles };
