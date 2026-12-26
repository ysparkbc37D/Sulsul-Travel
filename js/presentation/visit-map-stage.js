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

  // 권역마다 보여 줄 네모 [서, 남, 동, 북]. 아메리카는 태평양 건너편이라 180도를 넘는다.
  const HOME = Object.freeze([60, -25, 155, 55]);
  const VIEWS = Object.freeze({
    east_asia: Object.freeze([95, 18, 148, 50]), southeast_asia: Object.freeze([92, -11, 142, 24]), south_central_asia: Object.freeze([45, 5, 98, 52]),
    europe: Object.freeze([-12, 35, 42, 66]), americas: Object.freeze([190, -56, 326, 70]), oceania: Object.freeze([112, -48, 182, 0]), mideast_africa: Object.freeze([-20, -36, 62, 42])
  });
  const SPAN = 760, MARGIN = 120; // '전체'는 핀을 모두 담되 경도 76도보다 좁히지 않는다
  const PIN_GAP = 11;             // 이보다 가까운 핀은 하나만 보인다(화면 px)
  // 전국 지도에서 이웃과 겹치는 이름을 조금 옮긴다. 나머지는 지역 한가운데에 쓴다.
  const NAME_AT = Object.freeze({ 'kr-31': [326, 196], 'kr-23': [178, 170], 'kr-29': [300, 270], 'kr-34': [232, 300], 'kr-36': [272, 540] });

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

  // 다녀온 곳의 핀. 도시의 자리를 모르면 나라 한가운데 하나만 꽂는다.
  function pinsOf(states) {
    const map = ns().WorldMap, places = ns().PlaceCoords, pins = [];
    for (const [code, state] of states) {
      const cities = state.visits.filter(entry => entry.region.level !== 'country').flatMap(entry => {
        const at = entry.region.coords || places.locate(entry.region.name, [entry.region.countryName]);
        return at ? [{ at: map.point(at.lng, at.lat), weight: entry.visitCount }] : [];
      });
      if (cities.length) { pins.push(...cities); continue; }
      const box = places.bounds([state.visits[0]?.region.countryName]), at = !state.visited ? null
        : map.center(code) || (box && map.point((box[0][1] + box[1][1]) / 2, (box[0][0] + box[1][0]) / 2));
      if (at) pins.push({ at, weight: state.visitCount });
    }
    return pins.sort((a, b) => b.weight - a.weight);
  }

  function worldFrame(macro, points) {
    const map = ns().WorldMap;
    if (VIEWS[macro]) return map.frame(VIEWS[macro]);
    if (!points.length) return map.frame(HOME);
    const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
    let left = Math.min(...xs) - MARGIN, right = Math.max(...xs) + MARGIN, top = Math.min(...ys) - MARGIN, bottom = Math.max(...ys) + MARGIN;
    const wide = Math.max(0, SPAN - (right - left)) / 2, tall = Math.max(0, SPAN - (bottom - top)) / 2;
    return [left - wide, top - tall, right + wide, bottom + tall];
  }

  function worldSvgHtml(snap, macro) {
    const map = ns().WorldMap;
    if (!map) return '<svg class="vm-svg-map" data-map-level="world" viewBox="0 0 100 100" role="group" aria-label="세계 방문 지도"></svg>';
    const states = countryStates(snap), pins = pinsOf(states);
    const wished = [...states].filter(([, state]) => !state.visited).map(([code]) => map.center(code)).filter(Boolean);
    const [left, top, right, bottom] = worldFrame(macro, [...pins.map(pin => pin.at), ...wished]), room = Math.max(right - left, bottom - top);
    // 카드가 옆으로 길면 네모 바깥도 보인다. 그만큼 더 그리고, 아예 보이지 않는 나라는 뺀다.
    const near = box => box && box[0] < right + room && box[2] > left - room && box[1] < bottom + room && box[3] > top - room;
    const countries = new Map(snap.catalog.all.filter(region => region.level === 'country').map(region => [region.countryCode, region]));
    const seen = map.codes.filter(code => near(map.box(code)));
    const shapesHtml = seen.map(code => {
      const country = countries.get(code);
      if (!country || code === 'KR') return `<path class="vm-land" d="${escapeHtml(map.path(code))}"></path>`;
      const entry = states.get(code), state = statusOf(entry), count = entry?.visits.length || 0;
      const label = `${country.name} — ${state === 'visited' ? `다녀온 곳 ${count}` : state === 'wishlist' ? '찜' : '미방문'}`;
      // 기록이 없는 나라까지 Tab으로 돌면 수십 번을 눌러야 한다. 그 나라는 아래 목록에서 고른다.
      return `<path class="vm-region-path" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(country.id)}" data-state="${escapeHtml(state)}" data-level="${Number(levelOf(entry))}" role="button" tabindex="${state === 'none' ? '-1' : '0'}" aria-label="${escapeHtml(label)}" d="${escapeHtml(map.path(code))}"><title>${escapeHtml(label)}</title></path>`;
    }).join('');
    const pinsHtml = pins.map(({ at }) => `<g class="vm-pin vm-pin-off" data-x="${Number(at[0])}" data-y="${Number(at[1])}"><path d="M0 0C-3.6-4.4-5.6-7.2-5.6-10a5.6 5.6 0 1 1 11.2 0c0 2.8-2 5.6-5.6 10Z"></path><circle cy="-10" r="2.1"></circle></g>`).join('');
    // 이웃한 두 나라의 선 사이로 바다색이 비치지 않게 온 땅을 한 번 먼저 깐다.
    return `<svg class="vm-svg-map" data-map-level="world" viewBox="${Number(left)} ${Number(top)} ${Number(right - left)} ${Number(bottom - top)}" role="group" aria-label="세계 방문 지도">
      <path class="vm-ground" d="${escapeHtml(seen.map(map.path).join(''))}"></path>${shapesHtml}<g aria-hidden="true">${pinsHtml}</g></svg>`;
  }

  // ── 카드 ──
  const loaderOf = tab => tab === 'overseas' ? ns().WorldMapLoader : ns().KoreaMapLoader;

  // 받는 동안에도 같은 크기의 빈 지도와 지역 이름을 두어 화면이 밀리지 않게 한다(v2.7.0).
  function drawingHtml({ snap, tab, sidoId, macro, failed }) {
    const mapData = ns().KoreaMapData, sido = tab !== 'overseas' && sidoId ? mapData.sidos.find(item => item.id === sidoId) || mapData.sidos[0] : null;
    const svgHtml = tab === 'overseas' ? worldSvgHtml(snap, macro) : sido ? sidoSvgHtml(snap, mapData, sido) : nationalSvgHtml(snap, mapData);
    if (loaderOf(tab).ready()) return svgHtml;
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
  function settle(card) {
    const svg = card?.querySelector('.vm-svg-map'), scale = svg?.getScreenCTM?.()?.a, spirit = card?.querySelector('.vm-spirit');
    if (!scale || !spirit) return;
    svg.style.setProperty('--vm-unit', String(1 / scale));
    const names = [];
    card.querySelectorAll('.vm-map-label').forEach(label => {
      const box = label.getBoundingClientRect(), covered = names.some(name => crosses(name, box));
      label.classList.toggle('vm-label-off', covered);
      if (!covered) names.push(box);
    });
    const placed = [];
    card.querySelectorAll('.vm-pin').forEach(pin => {
      const x = Number(pin.dataset.x), y = Number(pin.dataset.y), crowded = placed.some(([a, b]) => Math.hypot(a - x, b - y) * scale < PIN_GAP);
      pin.classList.toggle('vm-pin-off', crowded);
      if (crowded) return;
      pin.setAttribute('transform', `translate(${x} ${y}) scale(${1 / scale})`);
      placed.push([x, y]);
    });
    // 지역 이름을 가리면 읽을 수 없으니 세우지 않는다. 핀은 덜 가리는 쪽을 고른다.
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

  T.VisitMapStage = Object.freeze({ cardHtml, redraw, settle, legendHtml, statusOf, countryStates, loaderOf });
})(typeof window !== 'undefined' ? window : globalThis);
