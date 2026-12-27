/* 방문 지도의 그림 카드 (v3.0.1, SulsulTravel.VisitMapStage). 시·도 17곳, 시·도 하나의 시·군·구, 세계 나라를 SVG로 그린다.
 * 그림만 맡는다. 무엇을 보고 있는지는 visit-map-ui.js가 알고 넘긴다. 경계선은 볼 때 받는다(국내 korea-map-paths.js, 해외 world-map.js).
 *   cardHtml(view)      지도 카드. view = { snap, tab, sidoId, macro, failed }
 *   redraw(card, view)  카드 안의 그림만 바꾼다
 *   settle(card)        카드 크기가 정해진 뒤 부른다. 글자와 핀을 화면에서 같은 크기로 맞추고, 이름을 가리지 않는 아래 모서리에 여행정령을 세운다
 *   legendHtml(tab)     색 읽는 법
 *   statusOf(entry)     visited · wishlist · none
 *   countryStates(snap) 나라 코드 → 그 나라와 도시의 기록을 모은 것
 *   loaderOf(tab)       그 지도의 경계선을 받는 일(ready · load) */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};

  // 지구본 첫 시점과 권역별 시점 ({ lng, lat, zoom }).
  const GLOBE_R = 1000, GLOBE_PAD = 1060, MIN_ZOOM = 1, MAX_ZOOM = 3.2, DRAG_PX = 7;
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
  const PIN_GAP = 11;             // 이보다 가까운 핀은 하나만 보인다(화면 px)
  // 전국 지도에서 이웃과 겹치는 이름을 조금 옮긴다. 나머지는 지역 한가운데에 쓴다.
  const NAME_AT = Object.freeze({ 'kr-31': [326, 196], 'kr-23': [178, 170], 'kr-29': [300, 270], 'kr-34': [232, 300], 'kr-36': [272, 540] });
  const iconHtml = name => ns().TravelSpirit.iconHtml(name);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const wrapLng = lng => ((((lng + 180) % 360) + 360) % 360) - 180;
  const globe = { lng: GLOBE_HOME.lng, lat: GLOBE_HOME.lat, zoom: GLOBE_HOME.zoom, raf: 0, anim: 0 };
  const globeView = () => ({ lng: globe.lng, lat: globe.lat, zoom: globe.zoom });
  const globeBox = () => { const half = Math.round(GLOBE_PAD / globe.zoom); return `${-half} ${-half} ${half * 2} ${half * 2}`; };
  const reduceMotion = () => Boolean(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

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
      return `<path class="vm-region-path" data-on-click="visitMap.selectSido" data-sido-id="${escapeHtml(sido.id)}" data-state="${escapeHtml(state)}" data-level="${Number(level)}" role="button" tabindex="0" aria-label="${escapeHtml(label)}" d="${escapeHtml(koreaPath(sido.id))}"><title>${escapeHtml(label)}</title></path>`;
    }).join('');
    // 이름이 겹치면 앞의 것만 보이므로(settle) 기록이 있는 곳을 먼저 쓴다.
    const busy = sido => Number((progress.get(sido.id)?.status || 'none') !== 'none');
    const labelsHtml = [...mapData.sidos].sort((a, b) => busy(b) - busy(a)).map(sido => {
      const visited = progress.get(sido.id)?.visitedSigunguCount || 0, [x, y] = NAME_AT[sido.id] || [sido.nationalCx, sido.nationalCy];
      return `<text class="vm-map-label" x="${Number(x)}" y="${Number(y)}">${escapeHtml(sido.shortName)}${visited ? ` ${Number(visited)}` : ''}</text>`;
    }).join('');
    return `<svg class="vm-svg-map" data-map-level="national" viewBox="${escapeHtml(mapData.meta.nationalViewBox)}" role="group" aria-label="대한민국 17개 시·도 방문 지도">${pathsHtml}${labelsHtml}</svg>`;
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
    return `<svg class="vm-svg-map" data-map-level="sido" data-sido-id="${escapeHtml(sido.id)}" viewBox="${escapeHtml(sido.viewBox)}" role="group" aria-label="${escapeHtml(sido.name)} 시·군·구 방문 지도">${pathsHtml}${labelsHtml}</svg>`;
  }

  // ── 해외 ──
  // 도시에 남긴 기록은 나라 기록에 더해지지 않는다. 나라 하나에 적힌 곳을 모아 색을 정한다.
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

  // 다녀온 곳의 핀(경위도). 도시의 자리를 모르면 나라 한가운데 하나만 꽂는다.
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

  function worldSvgHtml(snap) {
    const map = ns().WorldMap;
    if (!map) return '<svg class="vm-svg-map" data-map-level="world" viewBox="-1060 -1060 2120 2120" role="group" aria-label="세계 방문 지도"></svg>';
    const states = countryStates(snap), pins = pinsOf(states);
    const countries = new Map(snap.catalog.all.filter(region => region.level === 'country').map(region => [region.countryCode, region]));
    const view = globeView(), groundParts = [];
    const shapesHtml = map.codes.map(code => {
      const d = map.globePath(code, view), backCls = d ? '' : ' vm-back';
      if (d) groundParts.push(d);
      const country = countries.get(code);
      if (!country || code === 'KR') return `<path class="vm-land${escapeHtml(backCls)}" data-code="${escapeHtml(code)}" d="${escapeHtml(d)}"></path>`;
      const entry = states.get(code), state = statusOf(entry), count = entry?.visits.length || 0;
      const label = `${country.name} — ${state === 'visited' ? `다녀온 곳 ${count}` : state === 'wishlist' ? '찜' : '미방문'}`;
      // 기록이 없는 나라까지 Tab으로 돌면 수십 번을 눌러야 한다. 그 나라는 아래 목록에서 고른다.
      return `<path class="vm-region-path${escapeHtml(backCls)}" data-code="${escapeHtml(code)}" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(country.id)}" data-state="${escapeHtml(state)}" data-level="${Number(levelOf(entry))}" role="button" tabindex="${state === 'none' ? '-1' : '0'}" aria-label="${escapeHtml(label)}" d="${escapeHtml(d)}"><title>${escapeHtml(label)}</title></path>`;
    }).join('');
    const pinsHtml = pins.map(({ lng, lat }) => {
      const pt = map.globePoint(lng, lat, view);
      return `<g class="vm-pin vm-pin-off" data-lng="${Number(lng)}" data-lat="${Number(lat)}" data-x="${Number(pt.x)}" data-y="${Number(pt.y)}" data-visible="${pt.visible ? '1' : '0'}"><path d="M0 0C-3.6-4.4-5.6-7.2-5.6-10a5.6 5.6 0 1 1 11.2 0c0 2.8-2 5.6-5.6 10Z"></path><circle cy="-10" r="2.1"></circle></g>`;
    }).join('');
    const graticule = map.globeGraticule(view);
    // 이웃한 두 나라의 선 사이로 바다색이 비치지 않게 온 땅을 한 번 먼저 깐다.
    return `<svg class="vm-svg-map" data-map-level="world" data-globe-lng="${Number(view.lng.toFixed(1))}" data-globe-lat="${Number(view.lat.toFixed(1))}" data-globe-zoom="${Number(view.zoom.toFixed(2))}" viewBox="${escapeHtml(globeBox())}" role="group" aria-label="돌려 보는 세계 방문 지도">
      <defs><clipPath id="vm-globe-clip"><circle cx="0" cy="0" r="${Number(GLOBE_R)}"></circle></clipPath><radialGradient id="vm-globe-ocean" cx="35%" cy="30%" r="72%"><stop offset="0%" class="vm-ocean-hi"></stop><stop offset="100%" class="vm-ocean-lo"></stop></radialGradient></defs>
      <circle cx="0" cy="0" r="${Number(GLOBE_R)}" fill="url(#vm-globe-ocean)"></circle>
      <g clip-path="url(#vm-globe-clip)"><path class="vm-graticule" d="${escapeHtml(graticule)}"></path><path class="vm-ground" d="${escapeHtml(groundParts.join(''))}"></path>${shapesHtml}</g>
      <circle class="vm-globe-rim" cx="0" cy="0" r="${Number(GLOBE_R)}"></circle>
      <g class="vm-pins" aria-hidden="true">${pinsHtml}</g></svg>`;
  }

  function globeToolsHtml() {
    return `<div class="vm-globe-tools" role="group" aria-label="지구본 조작">
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.zoomGlobe" data-dir="in" aria-label="지구본 확대">${iconHtml('plus')}</button>
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.zoomGlobe" data-dir="out" aria-label="지구본 축소">${iconHtml('minus')}</button>
      <button type="button" class="vm-globe-btn" data-on-click="visitMap.resetGlobe" aria-label="지구본 처음 위치로">${iconHtml('undo')}</button>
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
    settlePins(card, svg);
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

  function bindGlobe(card) {
    if (!card || card.dataset.globeBound) return;
    card.dataset.globeBound = '1';
    const pointers = new Map();
    let startPos = null, lastPos = null, startZoom = globe.zoom, startDist = 0, dragged = false, suppressClick = false;
    const isWorld = () => Boolean(card.querySelector('.vm-svg-map[data-map-level="world"]'));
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
      if (!isWorld() || event.target.closest('.vm-globe-tools') || (event.pointerType === 'mouse' && event.button !== 0)) return;
      stopAnim();
      suppressClick = false;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        startPos = lastPos = { x: event.clientX, y: event.clientY };
        dragged = false;
      } else if (pointers.size === 2) {
        dragged = true;
        startDist = pinchDist();
        startZoom = globe.zoom;
        try { card.setPointerCapture(event.pointerId); } catch (_) {}
      }
    });
    card.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId) || !isWorld()) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2 && startDist > 8) {
        const dist = pinchDist();
        if (dist > 0) { globe.zoom = clamp(startZoom * (dist / startDist), MIN_ZOOM, MAX_ZOOM); scheduleGlobe(card); }
        return;
      }
      if (!lastPos || !startPos) return;
      const dx = event.clientX - lastPos.x, dy = event.clientY - lastPos.y;
      if (!dragged && Math.hypot(event.clientX - startPos.x, event.clientY - startPos.y) >= DRAG_PX) {
        dragged = true;
        card.classList.add('is-dragging');
        try { card.setPointerCapture(event.pointerId); } catch (_) {}
      }
      if (!dragged) return;
      lastPos = { x: event.clientX, y: event.clientY };
      const rect = card.getBoundingClientRect(), span = Math.max(120, Math.min(rect.width, rect.height));
      const degPerPx = (180 / span) / globe.zoom;
      globe.lng = wrapLng(globe.lng - dx * degPerPx);
      globe.lat = clamp(globe.lat + dy * degPerPx, -82, 82);
      scheduleGlobe(card);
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
      if (!isWorld()) return;
      event.preventDefault();
      stopAnim();
      globe.zoom = clamp(globe.zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12), MIN_ZOOM, MAX_ZOOM);
      scheduleGlobe(card);
    }, { passive: false });
    card.addEventListener('keydown', event => {
      if (!isWorld() || event.target.closest('.vm-globe-tools')) return;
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
  const loaderOf = tab => tab === 'overseas' ? ns().WorldMapLoader : ns().KoreaMapLoader;

  // 받는 동안에도 같은 크기의 빈 지도와 지역 이름을 두어 화면이 밀리지 않게 한다(v2.7.0).
  function drawingHtml({ snap, tab, sidoId, failed }) {
    const mapData = ns().KoreaMapData, sido = tab !== 'overseas' && sidoId ? mapData.sidos.find(item => item.id === sidoId) || mapData.sidos[0] : null;
    const svgHtml = tab === 'overseas' ? worldSvgHtml(snap) : sido ? sidoSvgHtml(snap, mapData, sido) : nationalSvgHtml(snap, mapData);
    if (loaderOf(tab).ready()) return tab === 'overseas' ? `${svgHtml}${globeToolsHtml()}` : svgHtml;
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

  function settle(card) {
    const svg = card?.querySelector('.vm-svg-map'), spirit = card?.querySelector('.vm-spirit');
    if (!svg || !spirit) return;
    const scale = settlePins(card, svg);
    if (!scale) return;
    const isWorld = svg.dataset.mapLevel === 'world';
    if (isWorld) bindGlobe(card);
    const names = [];
    card.querySelectorAll('.vm-map-label').forEach(label => {
      const box = label.getBoundingClientRect(), covered = names.some(name => crosses(name, box));
      label.classList.toggle('vm-label-off', covered);
      if (!covered) names.push(box);
    });
    // 지역 이름을 가리면 읽을 수 없으니 세우지 않는다. 지구본에서는 오른쪽 조작 단추를 피해 왼쪽에 선다.
    if (isWorld && card.querySelector('.vm-globe-tools')) {
      spirit.dataset.side = 'left';
      spirit.hidden = false;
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
    const steps = tab === 'overseas' ? '기록이 많은 나라일수록 진합니다' : '다녀온 곳이 많을수록 진합니다';
    return `<p class="vm-legend"><span class="vm-legend-item"><i data-level="1"></i><i data-level="2"></i><i data-level="3"></i>방문</span><span class="vm-legend-item"><i data-state="wishlist"></i>찜</span><small>${escapeHtml(steps)}</small></p>`;
  }

  T.VisitMapStage = Object.freeze({ cardHtml, redraw, settle, legendHtml, statusOf, countryStates, loaderOf, setMacro, focusRegion, zoom, resetGlobe, globeView });
})(typeof window !== 'undefined' ? window : globalThis);
