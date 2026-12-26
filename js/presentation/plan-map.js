/* 계획 탭의 여행 지도(Leaflet). v2.1.6에 index.html에서 옮겼고 v2.8.9에 자리 정하는 법을 바꾸었다.
 * 지도는 언제나 이 여행의 도시를 보인다. 자리는 PlaceCoords, 도시 안내는 SulsulGeo.destinationsOf가 준다. 여기서 좌표를 짐작하지 않는다.
 *   도시가 둘 이상이면 모두 들어오게, 하나면 그 도시로 연다. 자리를 아는 도시가 없으면 나라 전체를, 나라도 모르면 세계 지도를 연다.
 *   자리를 모르는 도시에는 핀을 세우지 않고 카드에 모른다고 적는다. '지도에서 위치 정하기'로 정한 자리는 여행의 placePins에 담는다.
 * 셸 함수(getActiveTrip·resolveTripPack·commitTrip·showToast·escapeHtml)와 전역 State·L은 부를 때 찾는다.
 * 여행 자료 값(도시명·제목·이모지·일정)은 모두 escapeHtml 또는 textContent로 넣는다.
 * 전체 여행 보기 상태(allTripsActive)는 모듈 안에 두고, 지도를 다시 그릴 때 선과 버튼 상태를 함께 되돌린다.
 * 동작은 data-on-click="planMap.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  let allTripsActive = false;
  let shown = null;   // 카드에 보이는 도시 {tripId, name, pinned}
  let picking = null; // 위치를 정하는 중인 도시 {tripId, name}

  const everyTrip = () => (State.trips && State.trips.length > 0) ? State.trips : [getActiveTrip()].filter(Boolean);
  const destinationsOf = trip => root.SulsulGeo.destinationsOf(trip, resolveTripPack(trip));
  const placed = dests => dests.filter(dest => dest.lat != null);
  const pointsOf = dests => placed(dests).map(dest => [dest.lat, dest.lng]);

  // 단추에는 누르면 보일 것을 적고, 지도 아래에는 지금 보이는 것과 쓰는 법을 적는다. 지도 자료의 출처도 여기서 밝힌다.
  function syncAllTripsButton() {
    const label = $('btn-toggle-all-trips-label'), note = $('map-view-note');
    $('btn-toggle-all-trips-map')?.setAttribute('aria-pressed', allTripsActive ? 'true' : 'false');
    if (label) label.textContent = allTripsActive ? '현재 여정만 보기' : '전체 여행 궤적';
    T.TravelSpirit.setIcon($('icon-all-trips'), allTripsActive ? 'target' : 'globe');
    if (note) note.textContent = `${allTripsActive ? `여행 ${everyTrip().length}개의 도시를 함께 보여 줍니다. 여행마다 색이 다릅니다.` : '지도를 끌어 옮기고 두 손가락으로 키웁니다. 화면은 지도 밖을 밀어 내립니다.'} 지도 © OpenStreetMap`;
  }

  function clearLayers() {
    if (!State.map) return;
    if (Array.isArray(State.mapMarkers)) {
      State.mapMarkers.forEach(m => State.map.removeLayer(m));
    }
    State.mapMarkers = [];
    if (State.mapPolyline) {
      State.map.removeLayer(State.mapPolyline);
      State.mapPolyline = null;
    }
    if (Array.isArray(State.extraPolylines)) {
      State.extraPolylines.forEach(p => State.map.removeLayer(p));
    }
    State.extraPolylines = [];
  }

  // 움직임 줄이기를 켠 기기에서는 날아가지 않고 바로 옮긴다.
  const canFly = (fly, size) => Boolean(fly && size.x && size.y && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* 점들이 모두 들어오게 맞춘다. 지도가 숨어 있으면(크기 0) Leaflet이 확대를 잴 수 없어, 휴대전화 지도 크기로 어림잡아 자리만 맞춘다.
   * 날아가는 때가 아니면 확대 움직임을 쓰지 않고, 이미 움직이는 중이면 끝난 뒤에 옮긴다(까닭은 RouteMap.whenStill에 있다). */
  function frameNow(points, { maxZoom = 12, fly = false } = {}) {
    const bounds = L.latLngBounds(points), size = State.map.getSize();
    if (size.x && size.y) {
      if (canFly(fly, size)) State.map.flyToBounds(bounds, { padding: [40, 40], duration: 1.2, maxZoom });
      else State.map.fitBounds(bounds, { padding: [40, 40], maxZoom, animate: false });
      return;
    }
    const spread = Math.max(bounds.getEast() - bounds.getWest(), (bounds.getNorth() - bounds.getSouth()) * 1.6, 0.01);
    State.map.setView(bounds.getCenter(), Math.max(1, Math.min(maxZoom, Math.floor(Math.log2(360 * 280 / (256 * spread))))), { animate: false });
  }
  function moveNow(center, zoom, fly) {
    if (canFly(fly, State.map.getSize())) State.map.flyTo(center, zoom, { animate: true, duration: 1.2 });
    else State.map.setView(center, zoom, { animate: false });
  }
  const frame = (points, options) => T.RouteMap.whenStill(State.map, () => frameNow(points, options));
  const moveTo = (center, zoom, fly) => T.RouteMap.whenStill(State.map, () => moveNow(center, zoom, fly));
  function showTrip(trip, dests, fly = false) {
    const points = pointsOf(dests);
    if (points.length > 1) return frame(points, { fly });
    if (points.length === 1) return moveTo(points[0], placed(dests)[0].zoom, fly);
    const country = T.PlaceCoords.bounds(trip?.countries);
    if (country) frame(country, { maxZoom: 9, fly }); else moveTo([20, 0], 2, fly);
  }

  function chipHtml(dest, trip) {
    const missingHtml = dest.lat == null && !dest.wide ? ' · 위치 모름' : '';
    return `<button type="button" class="spirit-chip" data-on-click="planMap.focusCity" data-city="${escapeHtml(dest.id)}" data-trip="${escapeHtml(trip.id)}">${T.TravelSpirit.emblemHtml(dest.flag || trip.coverEmoji)} <span>${escapeHtml(dest.name)}${missingHtml}</span></button>`;
  }
  // 카드에 보이는 도시의 칩을 표시한다. 칩을 새로 만들지 않아 누른 칩의 초점이 남는다.
  function markChips() {
    document.querySelectorAll('#map-quick-cities button').forEach(chip => {
      chip.setAttribute('aria-pressed', String(chip.dataset.trip === shown?.tripId && chip.dataset.city === shown?.name));
    });
  }
  function renderChips() {
    const box = $('map-quick-cities'), active = getActiveTrip();
    if (!box) return;
    box.innerHTML = (allTripsActive
      ? everyTrip().flatMap(trip => placed(destinationsOf(trip)).slice(0, 4).map(dest => chipHtml(dest, trip)))
      : destinationsOf(active).map(dest => chipHtml(dest, active))).join('');
    markChips();
  }

  function markerPopupHtml(title, subtitle, query) {
    return `<div class="map-popup"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(subtitle || '')}</span><div><a class="ui-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer">구글 지도 길찾기</a></div></div>`;
  }

  function addPin(dest, trip, number, colors, subtitle) {
    const iconHtml = `<div class="gold-marker-pin" style="background:${escapeHtml(colors.fill)};border-color:${escapeHtml(colors.border)};">${Number(number)}</div>`;
    const icon = L.divIcon({ html: iconHtml, className: 'custom-gold-pin', iconSize: [32, 32], iconAnchor: [16, 16] });
    const marker = L.marker([dest.lat, dest.lng], { icon, title: dest.name, alt: dest.name }).addTo(State.map).bindPopup(markerPopupHtml(dest.name, subtitle, dest.googleMapsQuery));
    marker.on('click', () => { if (!picking) focusCity(dest.id, trip.id); });
    State.mapMarkers.push(marker);
  }
  const addLine = (points, color) => L.polyline(points, { color, weight: 3, opacity: 0.85, dashArray: '6, 8', smoothFactor: 1 }).addTo(State.map);

  // 안내가 없는 도시의 카드에는 그 도시에 넣은 일정을 보인다.
  function ownSpots(trip, name) {
    return (trip?.days || []).flatMap(day => (day.spots || []).filter(spot => T.LiveItinerary.active(spot) && [spot.city, day.city, day.subCity].includes(name)).map(spot => spot.title)).filter(Boolean).slice(0, 4);
  }
  function noteFor(dest) {
    if (dest.wide) return '도시를 정하지 않은 여행이라 나라 전체를 보여 줍니다. 도시를 정하면 핀이 생깁니다.';
    if (dest.lat == null) return '이 도시가 지도 어디에 있는지 모릅니다. 위치를 한 번 정해 두면 다음부터 그 자리를 보여 줍니다.';
    return dest.pinned ? '직접 정한 위치입니다.' : '';
  }
  function updateCityCard(dest, trip) {
    const text = (id, value) => { const el = $(id); if (el) { el.textContent = value; el.classList.toggle('hidden', !value); } };
    shown = { tripId: trip.id, name: dest.name, pinned: dest.pinned };
    if ($('map-city-flag')) $('map-city-flag').innerHTML = T.TravelSpirit.emblemHtml(dest.flag || trip.coverEmoji);
    text('map-city-name', dest.name);
    text('map-city-altitude', dest.badge);
    text('map-city-currency', dest.currency ? `통화: ${dest.currency}` : '');
    text('map-city-note', noteFor(dest));
    const guided = dest.highlights.length > 0, lines = guided ? dest.highlights : ownSpots(trip, dest.name);
    text('map-city-spots-title', guided ? '가 볼 만한 곳' : dest.wide ? '이 여행에 넣은 일정' : '이 도시에 넣은 일정');
    if ($('map-city-spots')) $('map-city-spots').innerHTML = lines.length ? lines.map(line => `<li>${escapeHtml(line)}</li>`).join('') : '<li>아직 없습니다. 일정 탭에서 더할 수 있습니다.</li>';
    text('map-city-foods', dest.foods.join(', '));
    text('map-city-tips', dest.tips);
    $('map-city-foods-box')?.classList.toggle('hidden', !dest.foods.length && !dest.tips);
    const link = $('btn-google-maps-link'), mine = trip.id === getActiveTrip()?.id;
    if (link) link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest.googleMapsQuery)}`;
    text('btn-map-pick', !mine || dest.wide ? '' : dest.lat == null ? '지도에서 위치 정하기' : '위치 바꾸기');
    $('btn-map-cities')?.classList.toggle('hidden', !mine || !dest.wide || !trip.days?.length);
    text('btn-map-unpin', mine && dest.pinned ? '정한 위치 지우기' : '');
  }

  // 위치 정하기: 단추를 누른 뒤 지도를 한 번 누르면 그 자리가 이 여행의 그 도시 자리가 된다.
  function setPicking(next) {
    picking = next;
    $('map-pick-bar')?.classList.toggle('hidden', !next);
    if (next && $('map-pick-text')) $('map-pick-text').textContent = `지도에서 '${next.name}' 자리를 누르세요. 확대해서 누르면 더 정확합니다.`;
    $('leaflet-route-map')?.classList.toggle('is-picking', !!next);
  }
  async function savePin(target, spot) {
    const saved = await commitTrip(target.tripId, trip => {
      const pins = { ...(trip.placePins || {}) };
      if (spot) pins[target.name] = spot; else delete pins[target.name];
      trip.placePins = pins;
    });
    if (!saved || getActiveTrip()?.id !== target.tripId) return;
    render();
    focusCity(target.name, target.tripId);
    showToast(spot ? `'${target.name}' 위치를 정했습니다.` : `'${target.name}'에 정해 둔 위치를 지웠습니다.`);
  }
  // 자리를 모르는 도시는 나라 전체에서 고르게 하고, 아는 도시는 보던 자리에서 바꾸게 한다.
  function pickPlace() {
    const trip = getActiveTrip();
    if (!State.map || !trip || shown?.tripId !== trip.id) return;
    setPicking({ tripId: trip.id, name: shown.name });
    $('leaflet-route-map')?.scrollIntoView({ block: 'center' });
    if (destinationsOf(trip).find(dest => dest.id === shown.name)?.lat == null) showTrip(trip, [], true);
  }
  async function placeHere(latlng) {
    if (!picking) return;
    const target = picking, at = latlng.wrap(), round = value => Math.round(value * 10000) / 10000;
    setPicking(null);
    await savePin(target, [round(at.lat), round(at.lng)]);
  }

  function render() {
    const mapContainer = $('leaflet-route-map');
    const trip = getActiveTrip();
    if (!mapContainer || !trip || typeof L === 'undefined') return;

    allTripsActive = false;
    syncAllTripsButton();
    setPicking(null);

    const dests = destinationsOf(trip);

    if (!State.map) {
      State.map = T.RouteMap.watchZoom(L.map('leaflet-route-map', { zoomControl: true, attributionControl: false, scrollWheelZoom: false })).setView([20, 0], 2);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap' }).addTo(State.map);
      State.map.on('click', event => placeHere(event.latlng));
    } else {
      // 숨어 있는 동안 화면을 돌리면 지도가 자기 크기를 0으로 기억해, 다시 열 때 이동 계산이 NaN 오류로 멈췄다(v2.7.3).
      State.map.invalidateSize({ animate: false });
    }

    clearLayers();
    const colors = T.RouteMap.paletteOf(0), points = pointsOf(dests);
    if (points.length > 1) State.mapPolyline = addLine(points, colors.stroke);
    dests.forEach((dest, index) => { if (dest.lat != null) addPin(dest, trip, index + 1, colors, dest.badge || dest.country); });
    showTrip(trip, dests);

    const first = dests[0];
    if (first) updateCityCard(first, trip);
    $('card-dynamic-city')?.classList.toggle('hidden', !first);
    renderChips();

    setTimeout(() => {
      if (State.map) State.map.invalidateSize();
    }, 200);
  }

  function focusCity(name, tripId) {
    const active = getActiveTrip(), trips = [everyTrip().find(trip => trip.id === tripId), active].filter(Boolean);
    for (const trip of trips) {
      const dest = destinationsOf(trip).find(item => item.id === name);
      if (!dest) continue;
      if (State.map) { if (dest.lat != null) moveTo([dest.lat, dest.lng], dest.zoom, true); else showTrip(trip, [], true); }
      updateCityCard(dest, trip);
      markChips();
      return;
    }
  }

  function resetView() {
    if (!State.map) return;
    const points = allTripsActive ? everyTrip().flatMap(trip => pointsOf(destinationsOf(trip))) : [];
    if (points.length > 1) frame(points, { maxZoom: 6, fly: true });
    else showTrip(getActiveTrip(), destinationsOf(getActiveTrip()), true);
  }

  function renderAllTrips() {
    if (!State.map || typeof L === 'undefined') return;
    clearLayers();
    setPicking(null);
    const trips = everyTrip(), all = [];
    trips.forEach((trip, tripIndex) => {
      const colors = T.RouteMap.paletteOf(tripIndex), dests = destinationsOf(trip), points = pointsOf(dests);
      all.push(...points);
      if (points.length > 1) State.extraPolylines.push(addLine(points, colors.stroke));
      dests.forEach((dest, index) => { if (dest.lat != null) addPin(dest, trip, index + 1, colors, trip.title || ''); });
    });
    renderChips();
    if (all.length) frame(all, { maxZoom: 6 });
  }

  function toggleAllTrips() {
    if (!State.map) return;
    allTripsActive = !allTripsActive;
    if (allTripsActive) {
      syncAllTripsButton();
      renderAllTrips();
    } else {
      render();
    }
  }

  const api = Object.freeze({
    render,
    focusCity,
    resetView,
    toggleAllTrips,
    renderAllTrips,
    isAllTripsActive: () => allTripsActive
  });
  T.PlanMap = api;

  T.UiActions.define('planMap', {
    resetView: () => api.resetView(),
    toggleAllTrips: () => api.toggleAllTrips(),
    focusCity: element => api.focusCity(element.dataset.city, element.dataset.trip || null),
    pickPlace: () => pickPlace(),
    cancelPick: () => setPicking(null),
    unpin: async () => { if (shown?.pinned) await savePin(shown, null); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
