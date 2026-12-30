/* 좌표 역매칭 · 구글 지도 링크 파싱 · 구글 지도 아웃바운드 URL 생성 순수 도메인 (v3.0.6, SulsulTravel.PlaceLocator).
 * - GPS 좌표는 기기 내부에서만 정적 행정구역·도시 목록과 비교하며 서버로 보내지 않는다.
 * - 브라우저(classic script IIFE)와 Node 단위 테스트(CommonJS module.exports) 모두에서 동작한다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const EARTH_R_KM = 6371;
  const RAD = Math.PI / 180;

  const KOREA_BOUNDS = Object.freeze({ minLat: 33.0, maxLat: 38.75, minLng: 124.4, maxLng: 132.0 });
  const COORD_PAIR_RE = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
  const SHORT_HOST_RE = /^(?:maps\.app\.goo\.gl|goo\.gl)$/i;
  const GOOGLE_MAPS_HOST_RE = /^(?:www\.|maps\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/i;

  const cleanText = (v, max = 120) => String(v == null ? '' : v).trim().slice(0, max);
  const roundCoord = n => Math.round(Number(n) * 100000) / 100000;

  function validCoords(lat, lng) {
    const la = Number(lat), lo = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
    if (Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
    return { lat: roundCoord(la), lng: roundCoord(lo) };
  }

  function haversineKm(a, b) {
    if (!a || !b) return Infinity;
    const lat1 = Number(a.lat), lng1 = Number(a.lng), lat2 = Number(b.lat), lng2 = Number(b.lng);
    if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return Infinity;
    const dLat = (lat2 - lat1) * RAD;
    const dLng = (lng2 - lng1) * RAD;
    const s1 = Math.sin(dLat / 2), s2 = Math.sin(dLng / 2);
    const h = s1 * s1 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * s2 * s2;
    return 2 * EARTH_R_KM * Math.asin(Math.min(1, Math.sqrt(Math.max(0, h))));
  }

  function safeDecode(raw) {
    const text = String(raw || '').replace(/\+/g, ' ');
    try { return cleanText(decodeURIComponent(text), 80); }
    catch (_) { return cleanText(text, 80); }
  }

  function parseCoordsPair(raw) {
    const m = String(raw || '').match(COORD_PAIR_RE);
    return m ? validCoords(m[1], m[2]) : null;
  }

  function parseGoogleMapsUrl(urlStr) {
    let url;
    try { url = new URL(urlStr); }
    catch (_) { return null; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase();
    const isShort = (host === 'maps.app.goo.gl') || (host === 'goo.gl' && /^\/maps\b/i.test(url.pathname));
    if (isShort) {
      return { kind: 'short_url', coords: null, spotName: '', query: '', sourceUrl: url.href, needsResolve: true };
    }
    const isGoogle = GOOGLE_MAPS_HOST_RE.test(host) && (host.startsWith('maps.') || /^\/maps\b/i.test(url.pathname));
    if (!isGoogle) return null;

    const href = url.href;
    let coords = null;
    // 1. 핀 정확 좌표(!3d<lat>!4d<lng>) 최우선
    const pinMatches = [...href.matchAll(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/g)];
    if (pinMatches.length) {
      const last = pinMatches[pinMatches.length - 1];
      coords = validCoords(last[1], last[2]);
    }
    // 2. 뷰포트 중심(@<lat>,<lng>)
    if (!coords) {
      const atMatch = href.match(/@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/);
      if (atMatch) coords = validCoords(atMatch[1], atMatch[2]);
    }
    // 3. 쿼리 파라미터 (q, query, ll, destination, center, saddr, daddr)
    let queryText = '';
    for (const key of ['q', 'query', 'll', 'destination', 'center']) {
      const val = url.searchParams.get(key);
      if (!val) continue;
      const fromParam = parseCoordsPair(val);
      if (!coords && fromParam) coords = fromParam;
      else if (!queryText && !fromParam) queryText = cleanText(val, 80);
    }
    // 4. /place/<이름>/ 추출
    let spotName = '';
    const placeMatch = url.pathname.match(/\/place\/([^/]+)/i);
    if (placeMatch) {
      const decoded = safeDecode(placeMatch[1]);
      if (decoded && !parseCoordsPair(decoded)) spotName = decoded;
    }
    if (!spotName && queryText) spotName = queryText;

    return {
      kind: 'url',
      coords,
      spotName,
      query: queryText || spotName,
      sourceUrl: url.href,
      needsResolve: false
    };
  }

  function parseGoogleMapsInput(rawText) {
    const empty = { kind: 'none', coords: null, spotName: '', query: '', sourceUrl: '', needsResolve: false };
    const text = String(rawText || '').trim();
    if (!text) return empty;

    // 1. 순수 위경도 입력 ("37.5665, 126.9780" 또는 "37.5665 126.9780")
    const directCoords = parseCoordsPair(text);
    if (directCoords) {
      return { kind: 'coords', coords: directCoords, spotName: '', query: '', sourceUrl: '', needsResolve: false };
    }

    // 2. geo: URI
    if (/^geo:/i.test(text)) {
      const body = text.slice(4);
      const [coordPart, qs = ''] = body.split('?');
      const coords = parseCoordsPair(coordPart);
      let spotName = '';
      if (qs) {
        const params = new URLSearchParams(qs);
        const q = params.get('q') || '';
        const paren = q.match(/\(([^)]+)\)/);
        if (paren) spotName = cleanText(paren[1], 80);
        else if (q && !parseCoordsPair(q)) spotName = cleanText(q, 80);
      }
      if (coords) return { kind: 'coords', coords, spotName, query: spotName, sourceUrl: text, needsResolve: false };
      return empty;
    }

    // 3. 본문에 섞여 들어온 구글 지도 링크 추출(모바일 공유 문구 대응)
    const urlMatch = text.match(/https?:\/\/[^\s<>"']+/i);
    if (urlMatch) {
      const parsed = parseGoogleMapsUrl(urlMatch[0]);
      if (parsed) return parsed;
    }

    // 4. 프로토콜 없이 붙여 넣은 단축 링크 ("maps.app.goo.gl/...")
    if (SHORT_HOST_RE.test((text.split('/')[0] || '').trim())) {
      const parsed = parseGoogleMapsUrl(`https://${text}`);
      if (parsed) return parsed;
    }

    return empty;
  }

  function buildGoogleMapsUrl({ coords = null, spotName = '', region = null, directions = false } = {}) {
    const valid = coords ? validCoords(coords.lat, coords.lng) : null;
    const parts = [];
    const pushUnique = value => {
      const v = cleanText(value, 80);
      if (!v || parts.some(p => p.toLowerCase() === v.toLowerCase() || p.includes(v))) return;
      parts.push(v);
    };
    if (spotName) pushUnique(spotName);
    if (region) {
      pushUnique(region.name);
      if (region.countryCode === 'KR' && region.level === 'district') pushUnique(region.sidoShortName || region.sidoName);
      pushUnique(region.countryName);
    }
    const target = valid ? `${valid.lat},${valid.lng}` : (parts.join(', ') || '대한민국');
    const encoded = encodeURIComponent(target);
    return directions
      ? `https://www.google.com/maps/dir/?api=1&destination=${encoded}`
      : `https://www.google.com/maps/search/?api=1&query=${encoded}`;
  }

  function collectOverseasCities(catalog, countryCatalog, placeCoords) {
    const out = [];
    const countries = countryCatalog?.COUNTRY_DATABASE || [];
    if (!placeCoords?.names || !placeCoords?.locate) return out;
    for (const c of countries) {
      if (!c || c.code === 'KR') continue;
      for (const name of placeCoords.names(c.code)) {
        const located = placeCoords.locate(name, [c.name]);
        if (!located || located.code !== c.code) continue;
        const reg = catalog.all.find(r => r.level === 'city' && r.countryCode === c.code && r.name === name)
          || catalog.byId.get(`country:${c.code}`);
        if (!reg) continue;
        out.push({ region: reg, lat: Number(located.lat), lng: Number(located.lng), code: c.code, name });
      }
    }
    return out;
  }

  function inKoreaBox(lat, lng) {
    return lat >= KOREA_BOUNDS.minLat && lat <= KOREA_BOUNDS.maxLat && lng >= KOREA_BOUNDS.minLng && lng <= KOREA_BOUNDS.maxLng;
  }

  function findCountryByWorldMap(lat, lng, worldMap, catalog) {
    if (!worldMap?.codes || !worldMap?.path || !worldMap?.point) return null;
    const [x, y] = worldMap.point(lng, lat);
    const inRing = ring => {
      let odd = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) odd = !odd;
      }
      return odd;
    };
    const edgeDist = ring => {
      let best = Infinity;
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length];
        const dx = bx - ax, dy = by - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
        if (d < best) best = d;
      }
      return best;
    };
    const ringsOf = code => String(worldMap.path(code) || '').split('Z').filter(Boolean).map(seg => {
      const nums = (seg.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      const pts = [];
      for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
      return pts;
    });
    // 1차: 폴리곤 정밀 내부 판정
    for (let idx = worldMap.codes.length - 1; idx >= 0; idx--) {
      const code = worldMap.codes[idx];
      const box = worldMap.box?.(code);
      if (!box || x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
      const rings = ringsOf(code);
      if (rings.reduce((inside, r) => (r.length >= 3 && inRing(r)) ? !inside : inside, false)) {
        return catalog.byId.get(`country:${code}`) || null;
      }
    }
    // 2차: 항구·해안 도시 좌표가 단순화된 해안선 바로 바깥에 찍힌 경우 근접(<= 1.5칸, 약 0.15°) 국가로 폴백
    const MARGIN = 1.5;
    let bestCode = '', bestDist = MARGIN + 1e-6;
    for (let idx = worldMap.codes.length - 1; idx >= 0; idx--) {
      const code = worldMap.codes[idx];
      const box = worldMap.box?.(code);
      if (!box || x < box[0] - MARGIN || x > box[2] + MARGIN || y < box[1] - MARGIN || y > box[3] + MARGIN) continue;
      const rings = ringsOf(code);
      for (const r of rings) {
        if (r.length < 3) continue;
        const d = edgeDist(r);
        if (d < bestDist) { bestDist = d; bestCode = code; }
      }
    }
    return bestCode ? (catalog.byId.get(`country:${bestCode}`) || null) : null;
  }

  function locateRegionByCoords(lat, lng, deps = {}) {
    const coords = validCoords(lat, lng);
    if (!coords) return null;

    const travelPlaces = deps.travelPlaces || T.TravelPlaces || (typeof require === 'function' ? require('./travel-places.js') : null);
    const koreaMapData = deps.koreaMapData || T.KoreaMapData || (typeof require === 'function' ? require('./korea-map-data.js') : null);
    const worldSubregions = deps.worldSubregions || T.WorldSubregionsData || (typeof require === 'function' ? (() => { try { return require('./world-subregions-data.js'); } catch (_) { return null; } })() : null);
    const countryCatalog = deps.countryCatalog || T.CountryCatalog || (typeof require === 'function' ? require('./country-catalog.js') : null);
    const placeCoords = deps.placeCoords || T.PlaceCoords || (typeof require === 'function' ? require('./place-coords.js') : null);
    const worldMap = deps.worldMap || T.WorldMap || null;
    const catalog = deps.catalog || (travelPlaces ? travelPlaces.buildCatalog(deps.placeState || null) : null);
    if (!catalog) return null;

    const overseasCities = collectOverseasCities(catalog, countryCatalog, placeCoords);
    let bestAbroad = null;
    for (const item of overseasCities) {
      const d = haversineKm(coords, item);
      if (!bestAbroad || d < bestAbroad.dist) bestAbroad = { ...item, dist: d };
    }

    // 1. 대한민국 250개 시·군·구 최단 거리 역매칭 (대마도·후쿠오카 등 해외 섬과의 거리 비교로 오매칭 차단)
    if (inKoreaBox(coords.lat, coords.lng) && koreaMapData?.sigungus) {
      let bestKr = null;
      for (const g of koreaMapData.sigungus) {
        if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) continue;
        const d = haversineKm(coords, g);
        if (!bestKr || d < bestKr.dist) bestKr = { region: catalog.byId.get(g.id), dist: d };
      }
      // 독도(울릉군) 예외 처리: 한국 영역 동쪽 끝이지만 해외 주요 도시보다 울릉군에 가깝거나 특례 반경 이내
      const dokdoDist = haversineKm(coords, { lat: 37.24, lng: 131.87 });
      if (dokdoDist <= 15) {
        const ulleung = catalog.byId.get('kr-37-17');
        if (ulleung) return { region: ulleung, distanceKm: Math.round(dokdoDist * 10) / 10, confidence: 'high' };
      }
      // 백령도(옹진군) 예외 처리: 옹진군 대표 중심이 내륙 쪽 섬에 있을 수 있으므로 백령도 좌표 근접 시 옹진군 매칭
      const baengnyeongDist = haversineKm(coords, { lat: 37.96, lng: 124.67 });
      if (baengnyeongDist <= 28) {
        const ongjin = catalog.byId.get('kr-23-09');
        if (ongjin) return { region: ongjin, distanceKm: Math.round(baengnyeongDist * 10) / 10, confidence: 'high' };
      }
      const abroadDist = bestAbroad ? bestAbroad.dist : Infinity;
      if (bestKr?.region && bestKr.dist <= 45 && bestKr.dist < abroadDist) {
        return {
          region: bestKr.region,
          distanceKm: Math.round(bestKr.dist * 10) / 10,
          confidence: bestKr.dist <= 18 ? 'high' : 'medium'
        };
      }
    }

    // 2. 해외 주요 도시 근접(<= 45km)
    if (bestAbroad && bestAbroad.dist <= 45) {
      return {
        region: bestAbroad.region,
        distanceKm: Math.round(bestAbroad.dist * 10) / 10,
        confidence: bestAbroad.dist <= 20 ? 'high' : 'medium'
      };
    }

    // 3. 세계 지도 폴리곤 내부 판정(로드된 경우) — 인접국 Admin-1 오매칭 방지용으로 먼저 확인한다.
    const polyCountry = findCountryByWorldMap(coords.lat, coords.lng, worldMap, catalog);

    // 3-1. 해외 13개국 Admin-1 행정구역(<= 220km). 폴리곤으로 확인된 국가와 다르면 건너뛴다.
    if (worldSubregions?.SUBREGIONS) {
      let bestSub = null;
      for (const sub of worldSubregions.SUBREGIONS) {
        if (!Number.isFinite(sub.lat) || !Number.isFinite(sub.lng)) continue;
        if (polyCountry && sub.countryCode !== polyCountry.countryCode) continue;
        const d = haversineKm(coords, sub);
        if (!bestSub || d < bestSub.dist) bestSub = { sub, dist: d };
      }
      if (bestSub && bestSub.dist <= 220) {
        const reg = catalog.byId.get(bestSub.sub.id);
        if (reg) {
          return {
            region: reg,
            distanceKm: Math.round(bestSub.dist * 10) / 10,
            confidence: bestSub.dist <= 90 ? 'medium' : 'low'
          };
        }
      }
    }

    // 4. 세계 지도 폴리곤 내부 판정(로드된 경우)
    if (polyCountry) {
      return { region: polyCountry, distanceKm: 0, confidence: 'medium' };
    }

    // 5. 글로벌 폴백: <= 350km 최근접 도시
    if (bestAbroad && bestAbroad.dist <= 350) {
      return {
        region: bestAbroad.region,
        distanceKm: Math.round(bestAbroad.dist * 10) / 10,
        confidence: 'low'
      };
    }

    return null;
  }

  const api = Object.freeze({
    haversineKm,
    validCoords,
    parseGoogleMapsInput,
    buildGoogleMapsUrl,
    locateRegionByCoords
  });

  T.PlaceLocator = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
