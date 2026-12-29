/* 방문 지도의 그림 카드 (v3.0.5, SulsulTravel.VisitMapStage).
 * 국내 17개 시·도 / 250개 시·군·구, 해외 3D 정사영 지구본(확대 LOD), 해외 나라 세부 지도(13개국 283개 행정구역 폴리곤 + 180+국 도시 마커)를 그린다.
 * 경계선은 볼 때만 지연 로드한다(korea-map-paths.js, world-map.js, world-subregions-paths.js). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};

  // 지구본 첫 시점과 권역별 시점 ({ lng, lat, zoom }).
  const GLOBE_R = 1000, GLOBE_PAD = 1060, MIN_ZOOM = 1, MAX_ZOOM = 3.6, DRAG_PX = 7;
  const GLOBE_HOME = Object.freeze({ lng: 120, lat: 24, zoom: 1 });
  const GLOBE_VIEWS = Object.freeze({
    all: GLOBE_HOME,
    east_asia: Object.freeze({ lng: 122, lat: 34, zoom: 2 }),
    southeast_asia: Object.freeze({ lng: 112, lat: 8, zoom: 1.9 }),
    south_central_asia: Object.freeze({ lng: 74, lat: 28, zoom: 1.85 }),
    europe: Object.freeze({ lng: 14, lat: 50, zoom: 2.15 }),
    americas: Object.freeze({ lng: -92, lat: 18, zoom: 1.15 }),
    oceania: Object.freeze({ lng: 148, lat: -24, zoom: 1.8 }),
    mideast_africa: Object.freeze({ lng: 24, lat: 6, zoom: 1.35 })
  });
  const LOD_COUNTRY_LABEL_ZOOM = 1.35;
  const LOD_CITY_ZOOM = 1.85;
  const PIN_GAP = 11;
  const FLAT_MAX_ZOOM = 3.5;
  const NAME_AT = Object.freeze({ 'kr-31': [326, 196], 'kr-23': [178, 170], 'kr-29': [300, 270], 'kr-34': [232, 300], 'kr-36': [272, 540] });

  const iconHtml = name => ns().TravelSpirit.iconHtml(name);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const wrapLng = lng => ((((lng + 180) % 360) + 360) % 360) - 180;
  const reduceMotion = () => Boolean(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const globe = { lng: GLOBE_HOME.lng, lat: GLOBE_HOME.lat, zoom: GLOBE_HOME.zoom, raf: 0, anim: 0 };
  const flat = { key: '', zoom: 1, cx: 0, cy: 0, raf: 0 };
  let worldMeta = { countries: [], cities: [], visitedCodes: new Set() };

  const globeView = () => ({ lng: globe.lng, lat: globe.lat, zoom: globe.zoom });
  const globeBox = () => { const half = Math.round(GLOBE_PAD / globe.zoom); return `${-half} ${-half} ${half * 2} ${half * 2}`; };

  function levelOf(entry) {
    if (!entry || !entry.visited) return 0;
    if (entry.visitCount >= 3 || (entry.revisit && entry.recommend)) return 3;
    if (entry.visitCount >= 2 || entry.revisit || entry.recommend) return 2;
    return 1;
  }
  function statusOf(entry) {
    if (!entry) return 'none';
    if (entry.visited) return 'visited';
    return entry.wishlisted ? 'wishlist' : 'none';
  }

  // ── 국내 ──
  const koreaPath = id => ns().KoreaMapPaths?.[id] || '';

  function nationalSvgHtml(snap, mapData) {
    const progress = new Map(snap.sidoProgress.map(item => [item.sidoId, item]));
    const pathsHtml = mapData.sidos.map(sido => {
      const own = progress.get(sido.id), state = own?.status || 'none', visited = own?.visitedSigunguCount || 0;
      const level = state !== 'visited' ? 0 : visited >= 5 ? 3 : visited >= 2 ? 2 : 1;
      const label = `${sido.name} — 방문 시군구 ${visited}/${sido.sigunguIds.length}${state === 'wishlist' ? ' · 찜 포함' : ''}`;
      return `<path class="vm-region-path" data-on-click="visitMap.selectSido" data-sido-id="${escapeHtml(sido.id)}" data-cx="${Number(sido.nationalCx)}" data-cy="${Number(sido.nationalCy)}" data-state="${escapeHtml(state)}" data-level="${Number(level)}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" d="${escapeHtml(koreaPath(sido.id))}"><title>${escapeHtml(label)}</title></path>`;
    }).join('');
    const busy = sido => Number((progress.get(sido.id)?.status || 'none') !== 'none');
    const labelsHtml = [...mapData.sidos].sort((a, b) => busy(b) - busy(a)).map(sido => {
      const visited = progress.get(sido.id)?.visitedSigunguCount || 0, [x, y] = NAME_AT[sido.id] || [sido.nationalCx, sido.nationalCy];
      return `<text class="vm-map-label" x="${Number(x)}" y="${Number(y)}">${escapeHtml(sido.shortName)}${visited ? ` ${Number(visited)}` : ''}</text>`;
    }).join('');
    const vb = mapData.meta.nationalViewBox;
    return `<svg class="vm-svg-map" data-map-level="national" data-base-viewbox="${escapeHtml(vb)}" data-flat-key="national" viewBox="${escapeHtml(vb)}" role="group" aria-label="대한민국 17개 시·도 방문 지도">${pathsHtml}${labelsHtml}</svg>`;
  }

  function sidoSvgHtml(snap, mapData, sido) {
    const children = mapData.sigungus.filter(item => item.sidoId === sido.id), stateOf = item => statusOf(snap.regionStates.get(item.id));
    const pathsHtml = children.map(item => {
      const entry = snap.regionStates.get(item.id), state = statusOf(entry);
      const label = `${sido.shortName} ${item.name} — ${state === 'visited' ? `방문 ${entry.visitCount}회` : state === 'wishlist' ? '찜' : '미방문'}`;
      return `<path class="vm-region-path" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(item.id)}" data-state="${escapeHtml(state)}" data-level="${Number(levelOf(entry))}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" d="${escapeHtml(koreaPath(item.id))}"><title>${escapeHtml(label)}</title></path>`;
    }).join('');
    const labelsHtml = [...children].sort((a, b) => (stateOf(b) !== 'none') - (stateOf(a) !== 'none'))
      .map(item => `<text class="vm-map-label" x="${Number(item.cx)}" y="${Number(item.cy)}">${escapeHtml(item.shortName)}</text>`).join('');
    const vb = sido.viewBox;
    return `<svg class="vm-svg-map" data-map-level="sido" data-sido-id="${escapeHtml(sido.id)}" data-base-viewbox="${escapeHtml(vb)}" data-flat-key="${escapeHtml(`sido:${sido.id}`)}" viewBox="${escapeHtml(vb)}" role="group" aria-label="${escapeHtml(sido.name)} 시·군·구 방문 지도">${pathsHtml}${labelsHtml}</svg>`;
  }

  // ── 해외 나라별 세부 지도 (13개국 Admin-1 폴리곤 + 180+국 도시 마커) ──
  function countrySubregionsSvgHtml(snap, countryCode) {
    const ws = ns().WorldSubregionsData, paths = ns().WorldSubregionsPaths || {};
    const country = ws.countryOf(countryCode), subs = ws.subregionsOfCountry(countryCode);
    const subStates = snap.subregionStates || new Map();
    const pathsHtml = subs.map(sub => {
      const st = subStates.get(sub.id), state = statusOf(st);
      const extra = st?.cityVisitedCount ? ` (도시 ${st.cityVisitedCount}곳)` : '';
      const label = `${country.name} ${sub.name} — ${state === 'visited' ? `방문 ${st.visitCount}회${extra}` : state === 'wishlist' ? '찜' : '미방문'}`;
      return `<path class="vm-region-path" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(sub.id)}" data-state="${escapeHtml(state)}" data-level="${Number(levelOf(st))}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" d="${escapeHtml(paths[sub.id] || '')}"><title>${escapeHtml(label)}</title></path>`;
    }).join('');
    const busy = sub => Number(statusOf(subStates.get(sub.id)) !== 'none');
    const labelsHtml = [...subs].sort((a, b) => busy(b) - busy(a)).map(sub => {
      const st = subStates.get(sub.id), cnt = st?.visited ? st.visitCount : 0;
      return `<text class="vm-map-label" x="${Number(sub.cx)}" y="${Number(sub.cy)}">${escapeHtml(sub.shortName)}${cnt ? ` ${Number(cnt)}` : ''}</text>`;
    }).join('');
    // 방문한 도시 핀 (행정구역 지도 위 정확한 위치)
    const places = ns().PlaceCoords;
    const pinsHtml = [];
    for (const entry of snap.regionStates.values()) {
      const reg = entry.region;
      if (!reg || reg.countryCode !== countryCode || reg.level !== 'city' || !entry.visited) continue;
      const at = reg.coords || places?.locate?.(reg.name, [reg.countryName]);
      if (!at) continue;
      const pt = ws.projectCity(countryCode, at.lng, at.lat);
      if (!pt) continue;
      pinsHtml.push(`<g class="vm-pin vm-pin-off" data-x="${Number(pt[0])}" data-y="${Number(pt[1])}" data-visible="1"><path d="M0 0C-3.6-4.4-5.6-7.2-5.6-10a5.6 5.6 0 1 1 11.2 0c0 2.8-2 5.6-5.6 10Z"></path><circle cy="-10" r="2.1"></circle></g>`);
    }
    const vb = country.viewBox, pinsJoinedHtml = pinsHtml.join('');
    return `<svg class="vm-svg-map" data-map-level="country" data-country-code="${escapeHtml(countryCode)}" data-subregion-count="${Number(subs.length)}" data-base-viewbox="${escapeHtml(vb)}" data-flat-key="${escapeHtml(`country:${countryCode}`)}" viewBox="${escapeHtml(vb)}" role="group" aria-label="${escapeHtml(`${country.name} ${country.unitLabel} 방문 지도`)}">${pathsHtml}${labelsHtml}<g aria-hidden="true">${pinsJoinedHtml}</g></svg>`;
  }

  function countryCitySvgHtml(snap, countryCode) {
    const map = ns().WorldMap, places = ns().PlaceCoords, catalog = snap.catalog;
    const country = catalog.all.find(r => r.level === 'country' && r.countryCode === countryCode);
    if (!map || !country) return '<svg class="vm-svg-map" data-map-level="country" viewBox="0 0 100 100" role="group" aria-label="국가 지도"></svg>';
    const box = map.box(countryCode);
    if (!box) return '<svg class="vm-svg-map" data-map-level="country" viewBox="0 0 100 100" role="group" aria-label="국가 지도"></svg>';
    const [bx1, by1, bx2, by2] = box, bw = Math.max(20, bx2 - bx1), bh = Math.max(20, by2 - by1);
    const pad = Math.max(bw, bh) * 0.22;
    const left = Math.round(bx1 - pad), top = Math.round(by1 - pad), width = Math.round(bw + pad * 2), height = Math.round(bh + pad * 2);
    const vb = `${left} ${top} ${width} ${height}`;
    const cState = countryStates(snap).get(countryCode), state = statusOf(cState);
    const cities = catalog.all.filter(r => r.level === 'city' && r.countryCode === countryCode);
    const shownCities = cities.filter(r => {
      const st = snap.regionStates.get(r.id);
      return st?.visited || st?.wishlisted;
    });
    for (const c of cities) {
      if (shownCities.length >= 12) break;
      if (!shownCities.some(s => s.id === c.id)) shownCities.push(c);
    }
    const dotsHtml = shownCities.map(city => {
      const at = city.coords || places?.locate?.(city.name, [country.name]);
      if (!at) return '';
      const [x, y] = map.point(at.lng, at.lat);
      const st = statusOf(snap.regionStates.get(city.id));
      const label = `${country.name} ${city.name} — ${st === 'visited' ? '방문' : st === 'wishlist' ? '찜' : '미방문'}`;
      return `<g class="vm-city-dot" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(city.id)}" data-state="${escapeHtml(st)}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" transform="translate(${Number(x)} ${Number(y)})"><circle r="4.5"></circle><text y="-8">${escapeHtml(city.name)}</text></g>`;
    }).join('');
    return `<svg class="vm-svg-map" data-map-level="country" data-country-code="${escapeHtml(countryCode)}" data-base-viewbox="${escapeHtml(vb)}" data-flat-key="${escapeHtml(`country:${countryCode}`)}" viewBox="${escapeHtml(vb)}" role="group" aria-label="${escapeHtml(`${country.name} 도시 방문 지도`)}">
      <path class="vm-region-path" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(country.id)}" data-state="${escapeHtml(state)}" data-level="${Number(levelOf(cState))}" d="${escapeHtml(map.path(countryCode))}"></path>
      ${dotsHtml}</svg>`;
  }

  // ── 해외 3D 지구본 ──
  function countryStates(snap) {
    const states = new Map();
    for (const entry of snap.regionStates.values()) {
      const code = entry.region?.countryCode;
      if (!code || code === 'KR' || !(entry.visited || entry.wishlisted)) continue;
      const own = states.get(code) || { visited: false, wishlisted: false, revisit: false, recommend: false, visitCount: 0, visits: [] };
      own.visited ||= entry.visited; own.wishlisted ||= entry.wishlisted; own.revisit ||= entry.revisit; own.recommend ||= entry.recommend;
      own.visitCount += entry.visitCount;
      if (entry.visited) own.visits.push(entry);
      states.set(code, own);
    }
    return states;
  }

  function pinsOf(states) {
    const map = ns().WorldMap, places = ns().PlaceCoords, pins = [];
    for (const [code, state] of states) {
      if (!state.visited) continue;
      const cities = state.visits.filter(entry => entry.region.level !== 'country').flatMap(entry => {
        const at = entry.region.coords || places?.locate?.(entry.region.name, [entry.region.countryName]);
        return at ? [{ lng: Number(at.lng), lat: Number(at.lat), weight: entry.visitCount }] : [];
      });
      if (cities.length) { pins.push(...cities); continue; }
      const box = places?.bounds?.([state.visits[0]?.region.countryName]), center = map.centerGeo?.(code);
      const at = center || (box ? { lng: (box[0][1] + box[1][1]) / 2, lat: (box[0][0] + box[1][0]) / 2 } : null);
      if (at) pins.push({ lng: Number(at.lng), lat: Number(at.lat), weight: state.visitCount });
    }
    return pins.sort((a, b) => b.weight - a.weight);
  }

  function buildWorldMeta(snap, states) {
    const map = ns().WorldMap, ws = ns().WorldSubregionsData, places = ns().PlaceCoords;
    const countryDb = new Map((ns().CountryCatalog?.COUNTRY_DATABASE || []).map(c => [c.code, c]));
    const visitedCodes = new Set([...states].filter(([, s]) => s.visited).map(([code]) => code));
    const countries = [];
    for (const region of snap.catalog.all) {
      if (region.level !== 'country' || region.countryCode === 'KR') continue;
      const code = region.countryCode, geo = map?.centerGeo?.(code);
      if (!geo) continue;
      const sub = ws?.countryOf?.(code);
      countries.push({
        code,
        name: region.name,
        lng: geo.lng,
        lat: geo.lat,
        visited: visitedCodes.has(code),
        wished: Boolean(states.get(code)?.wishlisted),
        hasSub: Boolean(sub),
        unitLabel: sub?.unitLabel || '',
        totalCount: sub?.subregionIds?.length || 0
      });
    }
    // 지구본 확대 LOD에 표시할 주요 도시(방문·찜 도시 + 주요 인기 도시 최대 4개/국)
    const cityMap = new Map();
    const pushCity = (reg, priority) => {
      if (!reg || reg.countryCode === 'KR' || reg.level !== 'city') return;
      if (cityMap.has(reg.id) && cityMap.get(reg.id).priority >= priority) return;
      const at = reg.coords || places?.locate?.(reg.name, [reg.countryName]);
      if (!at) return;
      cityMap.set(reg.id, { id: reg.id, code: reg.countryCode, name: reg.name, lng: Number(at.lng), lat: Number(at.lat), priority, visited: priority >= 2 });
    };
    for (const entry of snap.regionStates.values()) {
      if (entry.visited || entry.wishlisted) pushCity(entry.region, entry.visited ? 3 : 2);
    }
    for (const [code, info] of countryDb) {
      if (code === 'KR') continue;
      const top = (info.popularCities || []).slice(0, ws?.countryOf?.(code) ? 4 : 2);
      for (const name of top) {
        const reg = snap.catalog.all.find(r => r.level === 'city' && r.countryCode === code && r.name === name);
        if (reg) pushCity(reg, ws?.countryOf?.(code) ? 1 : 0);
      }
    }
    worldMeta = { countries, cities: [...cityMap.values()].sort((a, b) => b.priority - a.priority), visitedCodes };
  }

  function renderGlobeLod(card, svg, view, scale) {
    const map = ns().WorldMap;
    const labelsLayer = svg.querySelector('.vm-globe-labels');
    const citiesLayer = svg.querySelector('.vm-globe-cities');
    const enterBtn = card.querySelector('.vm-globe-enter');
    if (!labelsLayer || !citiesLayer || !map) return;

    const placed = [];
    const hit = (x, y, w, h) => placed.some(b => x - w / 2 < b.r && x + w / 2 > b.l && y - h / 2 < b.b && y + h / 2 > b.t);
    const addBox = (x, y, w, h) => placed.push({ l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 });
    const half = GLOBE_PAD / view.zoom;

    // 1. 나라 이름표 (zoom >= 1.35)
    let labelHtml = '';
    if (view.zoom >= LOD_COUNTRY_LABEL_ZOOM) {
      const ranked = [...worldMeta.countries].sort((a, b) => (b.visited - a.visited) || (b.hasSub - a.hasSub));
      let count = 0;
      for (const c of ranked) {
        if (count >= 18) break;
        const pt = map.globePoint(c.lng, c.lat, view);
        if (!pt.visible || Math.abs(pt.x) > half * 0.9 || Math.abs(pt.y) > half * 0.9) continue;
        const px = pt.x * scale, py = pt.y * scale, bw = c.name.length * 11 + 10, bh = 18;
        if (hit(px, py, bw, bh)) continue;
        addBox(px, py, bw, bh);
        labelHtml += `<text class="vm-globe-label" x="${Number(pt.x)}" y="${Number(pt.y)}">${escapeHtml(c.name)}</text>`;
        count++;
      }
    }
    labelsLayer.innerHTML = labelHtml;

    // 2. 주요 도시 점 + 이름표 (zoom >= 1.85)
    let cityHtml = '';
    if (view.zoom >= LOD_CITY_ZOOM) {
      let count = 0;
      const cityPlaced = [];
      const cityHit = (x, y, w) => cityPlaced.some(b => x < b.r && x + w > b.l && y - 9 < b.b && y + 9 > b.t);
      for (const city of worldMeta.cities) {
        if (count >= 16) break;
        const pt = map.globePoint(city.lng, city.lat, view);
        if (!pt.visible || Math.abs(pt.x) > half * 0.88 || Math.abs(pt.y) > half * 0.88) continue;
        const px = pt.x * scale, py = pt.y * scale, bw = city.name.length * 10 + 20;
        if (cityHit(px, py, bw)) continue;
        cityPlaced.push({ l: px - 6, r: px + bw, t: py - 9, b: py + 9 });
        const inv = (1 / scale).toFixed(2);
        const aria = `${city.name} 발자국 남기기`;
        cityHtml += `<g class="vm-globe-city" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(city.id)}" role="button" tabindex="0" aria-label="${escapeHtml(aria)}" transform="translate(${Number(pt.x)} ${Number(pt.y)})"><circle r="${Number((4 * Number(inv)).toFixed(2))}"></circle><text x="${Number((7 * Number(inv)).toFixed(2))}">${escapeHtml(city.name)}</text></g>`;
        count++;
      }
    }
    citiesLayer.innerHTML = cityHtml;

    // 3. 중앙 국가 원탭 세부 지도 진입 칩 (zoom >= 1.85)
    if (enterBtn) {
      if (view.zoom < LOD_CITY_ZOOM) {
        enterBtn.hidden = true;
      } else {
        let best = null, bestDist = 290;
        for (const c of worldMeta.countries) {
          const pt = map.globePoint(c.lng, c.lat, view);
          if (!pt.visible) continue;
          const dist = Math.hypot(pt.x, pt.y);
          if (dist < bestDist) { bestDist = dist; best = c; }
        }
        if (best) {
          enterBtn.hidden = false;
          enterBtn.dataset.countryCode = best.code;
          enterBtn.dataset.regionId = `country:${best.code}`;
          enterBtn.textContent = best.hasSub
            ? `${best.name} 세부 지도 열기 (${best.unitLabel} ${best.totalCount})`
            : `${best.name} 도시 지도 열기`;
        } else {
          enterBtn.hidden = true;
        }
      }
    }
  }

  function worldSvgHtml(snap) {
    const map = ns().WorldMap;
    if (!map) return '<svg class="vm-svg-map" data-map-level="world" viewBox="-1060 -1060 2120 2120" role="group" aria-label="세계 방문 지도"></svg>';
    const states = countryStates(snap), pins = pinsOf(states);
    buildWorldMeta(snap, states);
    const countries = new Map(snap.catalog.all.filter(region => region.level === 'country').map(region => [region.countryCode, region]));
    const view = globeView(), groundParts = [];
    const shapesHtml = map.codes.map(code => {
      const d = map.globePath(code, view), backCls = d ? '' : ' vm-back';
      if (d) groundParts.push(d);
      const country = countries.get(code);
      if (!country || code === 'KR') return `<path class="vm-land${escapeHtml(backCls)}" data-code="${escapeHtml(code)}" d="${escapeHtml(d)}"></path>`;
      const entry = states.get(code), state = statusOf(entry), count = entry?.visits.length || 0;
      const label = `${country.name} — ${state === 'visited' ? `다녀온 곳 ${count}` : state === 'wishlist' ? '찜' : '미방문'}`;
      return `<path class="vm-region-path${escapeHtml(backCls)}" data-code="${escapeHtml(code)}" data-on-click="visitMap.selectCountry" data-country-code="${escapeHtml(code)}" data-region-id="${escapeHtml(country.id)}" data-state="${escapeHtml(state)}" data-level="${Number(levelOf(entry))}" role="button" tabindex="${state === 'none' ? '-1' : '0'}" aria-label="${escapeHtml(label)}" d="${escapeHtml(d)}"><title>${escapeHtml(label)}</title></path>`;
    }).join('');
    const pinsHtml = pins.map(({ lng, lat }) => {
      const pt = map.globePoint(lng, lat, view);
      return `<g class="vm-pin vm-pin-off" data-lng="${Number(lng)}" data-lat="${Number(lat)}" data-x="${Number(pt.x)}" data-y="${Number(pt.y)}" data-visible="${pt.visible ? '1' : '0'}"><path d="M0 0C-3.6-4.4-5.6-7.2-5.6-10a5.6 5.6 0 1 1 11.2 0c0 2.8-2 5.6-5.6 10Z"></path><circle cy="-10" r="2.1"></circle></g>`;
    }).join('');
    const graticule = map.globeGraticule(view);
    return `<svg class="vm-svg-map" data-map-level="world" data-globe-lng="${Number(view.lng.toFixed(1))}" data-globe-lat="${Number(view.lat.toFixed(1))}" data-globe-zoom="${Number(view.zoom.toFixed(2))}" viewBox="${escapeHtml(globeBox())}" role="group" aria-label="돌려 보는 세계 방문 지도">
      <defs><clipPath id="vm-globe-clip"><circle cx="0" cy="0" r="${Number(GLOBE_R)}"></circle></clipPath><radialGradient id="vm-globe-ocean" cx="35%" cy="30%" r="72%"><stop offset="0%" class="vm-ocean-hi"></stop><stop offset="100%" class="vm-ocean-lo"></stop></radialGradient></defs>
      <circle cx="0" cy="0" r="${Number(GLOBE_R)}" fill="url(#vm-globe-ocean)"></circle>
      <g clip-path="url(#vm-globe-clip)"><path class="vm-graticule" d="${escapeHtml(graticule)}"></path><path class="vm-ground" d="${escapeHtml(groundParts.join(''))}"></path>${shapesHtml}</g>
      <circle class="vm-globe-rim" cx="0" cy="0" r="${Number(GLOBE_R)}"></circle>
      <g class="vm-globe-labels" aria-hidden="true"></g>
      <g class="vm-globe-cities"></g>
      <g class="vm-pins" aria-hidden="true">${pinsHtml}</g></svg>`;
  }

  function globeToolsHtml() {
    return `<button type="button" class="vm-globe-enter" data-on-click="visitMap.selectCountry" data-country-code="" hidden></button>
    <div class="vm-globe-tools" role="group" aria-label="지구본 조작">
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.zoomGlobe" data-dir="in" aria-label="지구본 확대">${iconHtml('plus')}</button>
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.zoomGlobe" data-dir="out" aria-label="지구본 축소">${iconHtml('minus')}</button>
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.resetGlobe" aria-label="지구본 처음 위치로">${iconHtml('undo')}</button>
    </div>`;
  }

  function flatToolsHtml() {
    return `<div class="vm-map-tools" role="group" aria-label="지도 확대 축소">
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.zoomFlat" data-dir="in" aria-label="지도 확대">${iconHtml('plus')}</button>
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.zoomFlat" data-dir="out" aria-label="지도 축소">${iconHtml('minus')}</button>
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.resetFlat" aria-label="지도 전체 보기">${iconHtml('undo')}</button>
    </div>`;
  }

  // ── 지구본 움직임 ──
  function stopAnim() {
    if (globe.anim) { root.cancelAnimationFrame(globe.anim); globe.anim = 0; }
  }

  function updateGlobe(card) {
    const svg = card?.querySelector('.vm-svg-map[data-map-level="world"]'), map = ns().WorldMap;
    if (!svg || !map) return;
    const view = globeView(), groundParts = [];
    svg.setAttribute('viewBox', globeBox());
    svg.dataset.globeLng = view.lng.toFixed(1);
    svg.dataset.globeLat = view.lat.toFixed(1);
    svg.dataset.globeZoom = view.zoom.toFixed(2);
    const grat = svg.querySelector('.vm-graticule');
    if (grat) grat.setAttribute('d', map.globeGraticule(view));
    svg.querySelectorAll('[data-code]').forEach(path => {
      const d = map.globePath(path.dataset.code, view);
      if (d) { path.setAttribute('d', d); path.classList.remove('vm-back'); groundParts.push(d); }
      else { path.setAttribute('d', ''); path.classList.add('vm-back'); }
    });
    const ground = svg.querySelector('.vm-ground');
    if (ground) ground.setAttribute('d', groundParts.join(''));
    svg.querySelectorAll('.vm-pin').forEach(pin => {
      const pt = map.globePoint(Number(pin.dataset.lng), Number(pin.dataset.lat), view);
      pin.dataset.x = String(pt.x);
      pin.dataset.y = String(pt.y);
      pin.dataset.visible = pt.visible ? '1' : '0';
    });
    const scale = settlePins(card, svg);
    if (scale) renderGlobeLod(card, svg, view, scale);
  }

  function scheduleGlobe(card) {
    if (globe.raf) return;
    globe.raf = root.requestAnimationFrame(() => { globe.raf = 0; updateGlobe(card); });
  }

  function animateTo(card, target, snap = false) {
    stopAnim();
    const goal = { lng: wrapLng(target.lng), lat: clamp(target.lat, -82, 82), zoom: clamp(target.zoom, MIN_ZOOM, MAX_ZOOM) };
    const hasSvg = Boolean(card?.querySelector('.vm-svg-map[data-map-level="world"]'));
    if (snap || reduceMotion() || !hasSvg) {
      Object.assign(globe, goal);
      if (hasSvg) updateGlobe(card);
      return;
    }
    const start = { lng: globe.lng, lat: globe.lat, zoom: globe.zoom };
    const dLng = ((goal.lng - start.lng + 540) % 360) - 180;
    const t0 = performance.now(), dur = 360;
    const tick = now => {
      const p = Math.min(1, (now - t0) / dur), ease = 1 - (1 - p) ** 3;
      globe.lng = wrapLng(start.lng + dLng * ease);
      globe.lat = clamp(start.lat + (goal.lat - start.lat) * ease, -82, 82);
      globe.zoom = clamp(start.zoom + (goal.zoom - start.zoom) * ease, MIN_ZOOM, MAX_ZOOM);
      updateGlobe(card);
      globe.anim = p < 1 ? root.requestAnimationFrame(tick) : 0;
    };
    globe.anim = root.requestAnimationFrame(tick);
  }

  const setMacro = (macro, snap = false, card = null) => animateTo(card, GLOBE_VIEWS[macro] || GLOBE_HOME, snap);
  const zoom = (card, factor) => animateTo(card, { lng: globe.lng, lat: globe.lat, zoom: globe.zoom * factor }, false);
  const resetGlobe = (card, snap = false, macro = 'all') => animateTo(card, GLOBE_VIEWS[macro] || GLOBE_HOME, snap);

  function focusRegion(region, card = null) {
    if (!region || region.countryCode === 'KR') return;
    const map = ns().WorldMap, places = ns().PlaceCoords;
    const target = region.coords || places?.locate?.(region.name, [region.countryName]) || map?.centerGeo?.(region.countryCode) || GLOBE_HOME;
    animateTo(card, { lng: Number(target.lng), lat: Number(target.lat), zoom: Math.max(globe.zoom, 1.55) }, !card);
  }

  // ── 2D 지도 줌·팬 (전국 · 시·도 · 해외 나라 세부 지도) ──
  function parseBox(str) {
    const nums = String(str || '').trim().split(/\s+/).map(Number);
    return nums.length === 4 && nums.every(Number.isFinite) ? nums : null;
  }
  function syncFlatKey(svg) {
    const key = svg?.dataset.flatKey || '';
    if (!key || flat.key === key) return parseBox(svg?.dataset.baseViewbox);
    const base = parseBox(svg.dataset.baseViewbox);
    if (!base) return null;
    flat.key = key; flat.zoom = 1; flat.cx = base[0] + base[2] / 2; flat.cy = base[1] + base[3] / 2;
    return base;
  }
  function applyFlat(card, svg) {
    const base = syncFlatKey(svg);
    if (!base) return;
    const [bx, by, bw, bh] = base;
    const w = bw / flat.zoom, h = bh / flat.zoom;
    const minCx = bx + w / 2, maxCx = bx + bw - w / 2;
    const minCy = by + h / 2, maxCy = by + bh - h / 2;
    flat.cx = flat.zoom <= 1.001 ? bx + bw / 2 : clamp(flat.cx, Math.min(minCx, maxCx), Math.max(minCx, maxCx));
    flat.cy = flat.zoom <= 1.001 ? by + bh / 2 : clamp(flat.cy, Math.min(minCy, maxCy), Math.max(minCy, maxCy));
    svg.setAttribute('viewBox', `${(flat.cx - w / 2).toFixed(1)} ${(flat.cy - h / 2).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
    svg.dataset.flatZoom = flat.zoom.toFixed(2);
    settlePins(card, svg);
    settleLabels(card);
  }
  function zoomFlat(card, factor) {
    const svg = card?.querySelector('.vm-svg-map:not([data-map-level="world"])');
    if (!svg) return;
    syncFlatKey(svg);
    const next = clamp(flat.zoom * factor, 1, FLAT_MAX_ZOOM);
    // 전국 지도에서 크게 확대하면 가운데 시·도의 시·군·구 지도로 자연스럽게 들어간다.
    if (svg.dataset.mapLevel === 'national' && next >= 1.5 && factor > 1) {
      let best = null, bestDist = Infinity;
      svg.querySelectorAll('path[data-sido-id]').forEach(p => {
        const d = Math.hypot(Number(p.dataset.cx) - flat.cx, Number(p.dataset.cy) - flat.cy);
        if (d < bestDist) { bestDist = d; best = p.dataset.sidoId; }
      });
      if (best && ns().VisitMapUI?.openSidoFromZoom) {
        flat.zoom = 1;
        ns().VisitMapUI.openSidoFromZoom(best);
        return;
      }
    }
    flat.zoom = next;
    applyFlat(card, svg);
  }
  function resetFlat(card) {
    const svg = card?.querySelector('.vm-svg-map:not([data-map-level="world"])');
    if (!svg) return;
    const base = parseBox(svg.dataset.baseViewbox);
    if (!base) return;
    flat.zoom = 1; flat.cx = base[0] + base[2] / 2; flat.cy = base[1] + base[3] / 2;
    applyFlat(card, svg);
  }

  function bindGlobe(card) {
    if (!card || card.dataset.globeBound) return;
    card.dataset.globeBound = '1';
    const pointers = new Map();
    let startPos = null, lastPos = null, startZoom = 1, startDist = 0, dragged = false, suppressClick = false;
    const worldSvg = () => card.querySelector('.vm-svg-map[data-map-level="world"]');
    const flatSvg = () => card.querySelector('.vm-svg-map:not([data-map-level="world"])');
    const pinchDist = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const endPointer = event => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) startDist = 0;
      if (pointers.size === 0) {
        if (dragged) suppressClick = true;
        dragged = false; startPos = null; lastPos = null;
        card.classList.remove('is-dragging');
      }
    };
    card.addEventListener('pointerdown', event => {
      if (event.target.closest('.vm-globe-tools,.vm-map-tools,.vm-globe-enter') || (event.pointerType === 'mouse' && event.button !== 0)) return;
      const wSvg = worldSvg(), fSvg = flatSvg();
      if (!wSvg && !fSvg) return;
      stopAnim();
      suppressClick = false;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        startPos = lastPos = { x: event.clientX, y: event.clientY };
        dragged = false;
      } else if (pointers.size === 2) {
        dragged = true;
        startDist = pinchDist();
        startZoom = wSvg ? globe.zoom : flat.zoom;
        try { card.setPointerCapture(event.pointerId); } catch (_) {}
      }
    });
    card.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const wSvg = worldSvg(), fSvg = flatSvg();
      if (!wSvg && !fSvg) return;
      if (pointers.size === 2 && startDist > 8) {
        const dist = pinchDist();
        if (dist > 0) {
          if (wSvg) { globe.zoom = clamp(startZoom * (dist / startDist), MIN_ZOOM, MAX_ZOOM); scheduleGlobe(card); }
          else { syncFlatKey(fSvg); flat.zoom = clamp(startZoom * (dist / startDist), 1, FLAT_MAX_ZOOM); applyFlat(card, fSvg); }
        }
        return;
      }
      if (!lastPos || !startPos) return;
      if (!wSvg && flat.zoom <= 1.01) return;
      const dx = event.clientX - lastPos.x, dy = event.clientY - lastPos.y;
      if (!dragged && Math.hypot(event.clientX - startPos.x, event.clientY - startPos.y) >= DRAG_PX) {
        dragged = true;
        card.classList.add('is-dragging');
        try { card.setPointerCapture(event.pointerId); } catch (_) {}
      }
      if (!dragged) return;
      lastPos = { x: event.clientX, y: event.clientY };
      if (wSvg) {
        const rect = card.getBoundingClientRect(), span = Math.max(120, Math.min(rect.width, rect.height));
        const degPerPx = (180 / span) / globe.zoom;
        globe.lng = wrapLng(globe.lng - dx * degPerPx);
        globe.lat = clamp(globe.lat + dy * degPerPx, -82, 82);
        scheduleGlobe(card);
      } else {
        const scale = fSvg.getScreenCTM?.()?.a || 1;
        syncFlatKey(fSvg);
        flat.cx -= dx / scale;
        flat.cy -= dy / scale;
        applyFlat(card, fSvg);
      }
    });
    card.addEventListener('pointerup', endPointer);
    card.addEventListener('pointercancel', endPointer);
    card.addEventListener('click', event => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    card.addEventListener('wheel', event => {
      const wSvg = worldSvg(), fSvg = flatSvg();
      if (!wSvg && !fSvg) return;
      event.preventDefault();
      stopAnim();
      const factor = event.deltaY < 0 ? 1.14 : 1 / 1.14;
      if (wSvg) { globe.zoom = clamp(globe.zoom * factor, MIN_ZOOM, MAX_ZOOM); scheduleGlobe(card); }
      else zoomFlat(card, factor);
    }, { passive: false });
    card.addEventListener('keydown', event => {
      if (!worldSvg() || event.target.closest('.vm-globe-tools,.vm-globe-enter')) return;
      const step = 15 / Math.sqrt(globe.zoom);
      if (event.key === 'ArrowLeft') globe.lng = wrapLng(globe.lng - step);
      else if (event.key === 'ArrowRight') globe.lng = wrapLng(globe.lng + step);
      else if (event.key === 'ArrowUp') globe.lat = clamp(globe.lat + step, -82, 82);
      else if (event.key === 'ArrowDown') globe.lat = clamp(globe.lat - step, -82, 82);
      else if (event.key === '+' || event.key === '=') globe.zoom = clamp(globe.zoom * 1.25, MIN_ZOOM, MAX_ZOOM);
      else if (event.key === '-') globe.zoom = clamp(globe.zoom / 1.25, MIN_ZOOM, MAX_ZOOM);
      else if (event.key === '0' || event.key === 'Home') Object.assign(globe, GLOBE_HOME);
      else return;
      event.preventDefault();
      stopAnim();
      updateGlobe(card);
    });
  }

  // ── 카드 ──
  function loaderOf(tab, countryCode = '') {
    if (tab === 'overseas' && countryCode) {
      return ns().WorldSubregionsData?.countryOf?.(countryCode) ? ns().WorldSubregionsLoader : ns().WorldMapLoader;
    }
    return tab === 'overseas' ? ns().WorldMapLoader : ns().KoreaMapLoader;
  }

  function drawingHtml({ snap, tab, sidoId, countryCode, failed }) {
    const mapData = ns().KoreaMapData, ws = ns().WorldSubregionsData;
    const isCountry = tab === 'overseas' && Boolean(countryCode);
    const hasSub = isCountry && Boolean(ws?.countryOf?.(countryCode));
    const sido = tab !== 'overseas' && sidoId ? mapData.sidos.find(item => item.id === sidoId) || mapData.sidos[0] : null;
    const svgHtml = isCountry
      ? (hasSub ? countrySubregionsSvgHtml(snap, countryCode) : countryCitySvgHtml(snap, countryCode))
      : tab === 'overseas'
        ? worldSvgHtml(snap)
        : sido ? sidoSvgHtml(snap, mapData, sido) : nationalSvgHtml(snap, mapData);
    const ready = loaderOf(tab, countryCode).ready();
    if (ready) return tab === 'overseas' && !isCountry ? `${svgHtml}${globeToolsHtml()}` : `${svgHtml}${flatToolsHtml()}`;
    const noticeHtml = failed
      ? '<span>지도 그림을 받지 못했습니다. 아래 지역 이름으로는 그대로 기록할 수 있습니다.</span><button type="button" class="ui-btn vm-btn-sm" data-on-click="visitMap.retryMap">지도 다시 받기</button>'
      : '<span>지도 그림을 받는 중입니다. 아래 지역 이름으로 바로 고를 수 있습니다.</span>';
    return `${svgHtml}<div class="vm-map-loading" role="status">${noticeHtml}</div>`;
  }

  const cardHtml = view => `<div class="vm-map-stage"><div class="vm-svg-wrap">${drawingHtml(view)}</div><span class="vm-spirit" aria-hidden="true" hidden>${T.TravelSpirit.poseHtml('pin')}</span></div>`;

  function redraw(card, view) {
    const wrap = card?.querySelector('.vm-svg-wrap');
    if (wrap) wrap.innerHTML = drawingHtml(view);
    settle(card);
  }

  const crosses = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  function settlePins(card, svg) {
    const scale = svg?.getScreenCTM?.()?.a;
    if (!scale) return 0;
    svg.style.setProperty('--vm-unit', String(1 / scale));
    const placed = [];
    card.querySelectorAll('.vm-pin').forEach(pin => {
      if (pin.dataset.visible === '0') { pin.classList.add('vm-pin-off'); return; }
      const x = Number(pin.dataset.x), y = Number(pin.dataset.y), crowded = placed.some(([a, b]) => Math.hypot(a - x, b - y) * scale < PIN_GAP);
      pin.classList.toggle('vm-pin-off', crowded);
      if (crowded) return;
      pin.setAttribute('transform', `translate(${x} ${y}) scale(${1 / scale})`);
      placed.push([x, y]);
    });
    return scale;
  }

  function settleLabels(card) {
    const names = [];
    card.querySelectorAll('.vm-map-label').forEach(label => {
      const box = label.getBoundingClientRect(), covered = names.some(name => crosses(name, box));
      label.classList.toggle('vm-label-off', covered);
      if (!covered) names.push(box);
    });
    return names;
  }

  function settle(card) {
    const svg = card?.querySelector('.vm-svg-map'), spirit = card?.querySelector('.vm-spirit');
    if (!svg || !spirit) return;
    const scale = settlePins(card, svg);
    if (!scale) return;
    bindGlobe(card);
    const isWorld = svg.dataset.mapLevel === 'world';
    if (isWorld) renderGlobeLod(card, svg, globeView(), scale);
    else syncFlatKey(svg);
    const names = isWorld ? [] : settleLabels(card);
    if (isWorld || card.querySelector('.vm-map-tools')) {
      spirit.dataset.side = 'left';
      spirit.hidden = !isWorld && names.length > 0;
      return;
    }
    const pins = [...card.querySelectorAll('.vm-pin:not(.vm-pin-off)')].map(pin => pin.getBoundingClientRect());
    spirit.hidden = false;
    const best = ['left', 'right'].map(side => {
      spirit.dataset.side = side;
      const box = spirit.getBoundingClientRect();
      return { side, names: names.filter(item => crosses(item, box)).length, pins: pins.filter(item => crosses(item, box)).length };
    }).sort((a, b) => a.names - b.names || a.pins - b.pins)[0];
    spirit.dataset.side = best.side;
    spirit.hidden = best.names > 0;
  }

  function legendHtml(tab) {
    const steps = tab === 'overseas' ? '기록이 많은 곳일수록 진합니다' : '다녀온 곳이 많을수록 진합니다';
    return `<p class="vm-legend"><span class="vm-legend-item"><i data-level="1"></i><i data-level="2"></i><i data-level="3"></i>방문</span><span class="vm-legend-item"><i data-state="wishlist"></i>찜</span><small>${escapeHtml(steps)}</small></p>`;
  }

  T.VisitMapStage = Object.freeze({ cardHtml, redraw, settle, legendHtml, statusOf, countryStates, loaderOf, setMacro, focusRegion, zoom, resetGlobe, zoomFlat, resetFlat, globeView });
})(typeof window !== 'undefined' ? window : globalThis);
