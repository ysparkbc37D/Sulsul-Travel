/* 계획·통계의 노선도 모달(노선도 & 지도)과 공용 여행 좌표 해석 (v2.1.7, 4단계 9차).
 * index.html 인라인 스크립트의 [4.5] 구역(약 1,000줄)을 옮기고 전역 상태 3종(__routeMapIsGlobalAllTrips·__routeMapFocusCountry·__globalTripBoundsMap)을
 * 모듈 안 변수로 옮겼다.
 * 도시의 자리는 PlaceCoords가 정한다(v2.8.9). 여기에 있던 도시 좌표표와 이름 일부로 찾던 길은 걷어냈다.
 * 셸 함수(getActiveTrip·isYunnanTrip·isSouthAmericaTrip·escapeHtml·openModal·closeModal·openTripWorkspace·switchView·switchTab·
 * navigateToInteractiveMap·showToast)와 전역 State·L은 부를 때 찾는다.
 * 여행 자료 값(국가·도시·장소·제목·커버 이모지)은 모두 escapeHtml 또는 textContent로 넣는다.
 * 동작은 data-on-click="routeMap.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);

  let currentTab = 'metro';
  let leafletInstance = null;
  let leafletMarkers = [];
  let isGlobalAllTrips = false;
  let focusCountry = null;
  let globalTripBoundsMap = {};
  let callerModal = null;
  let openingViaApi = false;

  const TRIP_PALETTES = [
    { stroke: '#f59e0b', fill: '#f59e0b', border: '#fbbf24' },
    { stroke: '#10b981', fill: '#10b981', border: '#34d399' },
    { stroke: '#0284c7', fill: '#0284c7', border: '#38bdf8' },
    { stroke: '#f43f5e', fill: '#f43f5e', border: '#fb7185' },
    { stroke: '#8b5cf6', fill: '#8b5cf6', border: '#a78bfa' }
  ];

  /* 노선도 카드의 대표 장소. [나라 코드, 도시들, 이모지, 대표 장소]. 도시와 나라는 PlaceCoords가 정한다. 이름이 비슷한 다른 도시에는 붙이지 않는다(키프로스 리마솔에 페루 리마의 안내가 붙던 일). */
  const STATION_PRESETS = [
    ['US', ['로스앤젤레스'], 'wave', '산타모니카 피어'],
    ['PE', ['리마'], 'wave', '미라플로레스 절벽 & 사랑의 공원'],
    ['PE', ['와카치나', '이카', '파라카스'], 'sun', '사막 오아시스 버기 & 샌드보딩'],
    ['PE', ['마추픽추'], 'mountain', '잉카 공중도시 망지기의 집'],
    ['PE', ['쿠스코'], 'temple', '아르마스 광장 & 12각의 돌'],
    ['BO', ['우유니'], 'spark', '우유니 소금사막 & 기차무덤'],
    ['BO', ['라파스'], 'city', '미 텔레페리코 케이블카 & 마녀시장'],
    ['CL', ['아타카마', '칼라마'], 'moon', '달의 계곡 & 사막 은하수'],
    ['CL', ['산티아고'], 'glass', '산 크리스토발 언덕 & 아르마스 광장'],
    ['CL', ['토레스델파이네', '푸에르토나탈레스'], 'mountain', '토레스 델 파이네 삼봉 트레킹'],
    ['AR', ['엘칼라파테'], 'snow', '페리토 모레노 대빙하 트레킹'],
    ['AR', ['엘찰텐'], 'mountain', '파타고니아 피츠로이 설산 뷰'],
    ['AR', ['부에노스아이레스'], 'food', '5월 광장 & 돈 훌리오 아사도'],
    ['AR', ['이과수'], 'wave', '악마의 목구멍 대폭포'],
    ['BR', ['이과수'], 'wave', '악마의 목구멍 대폭포'],
    ['BR', ['리우데자네이루'], 'star', '코르코바두 거대 예수상 & 코파카바나'],
    ['CN', ['쿤밍'], 'leaf', '석림 세계자연유산 & 취호공원'],
    ['CN', ['따리'], 'temple', '얼하이호 호수 & 숭성사 삼탑'],
    ['CN', ['리장'], 'mountain', '옥룡설산 빙천공원 & 여강고성'],
    ['CN', ['샹그릴라'], 'temple', '송찬림사 & 두커종 고성']
  ];

  const activeSpots = spots => (spots || []).filter(s => !s.skipped && !s.cancelled && !s.removed && !s.deferred);
  const firstWord = text => String(text || '').trim().split(/\s+/)[0] || '';

  // 여행마다 다른 색. 계획 탭의 전체 여행 보기도 이 색을 쓴다.
  const paletteOf = index => TRIP_PALETTES[index % TRIP_PALETTES.length];

  function updateCallerBtn() {
    const backBtn = $('btn-routemap-back-caller');
    if (backBtn) backBtn.classList.toggle('hidden', !callerModal);
  }

  // 자리를 아는 도시만 잇는다. 번호는 여행의 도시 순서다.
  function getTripGeoData(trip) {
    const latlngs = trip ? T.PlaceCoords.forTrip(trip).flatMap((place, index) => place.lat == null ? [] : [{ name: place.name, country: place.country, latlng: [place.lat, place.lng], zoom: place.zoom, idx: index + 1 }]) : [];
    return {
      latlngs,
      bounds: (latlngs.length > 0 && typeof L !== 'undefined') ? L.latLngBounds(latlngs.map(l => l.latlng)) : null
    };
  }

  /* Leaflet은 확대가 움직이는 0.25초 동안 온 이동 명령을 버린다. 움직임 없이 옮기라고 해도 버린다. 그래서 여행을 연달아 누르거나
   * 지도를 키우자마자 다른 여행을 열면 앞 여행의 자리에 머물렀다(v3.0.1). 확대 움직임 없이 옮기고, 이미 움직이는 중이면 끝난 뒤에 옮긴다. */
  const zooming = new WeakSet();
  const watchZoom = map => map.on('zoomanim', () => zooming.add(map)).on('zoomend', () => zooming.delete(map));
  const whenStill = (map, move) => { if (zooming.has(map)) map.once('zoomend', () => move()); else move(); };
  const fit = (bounds, padding, maxZoom) => whenStill(leafletInstance, () => leafletInstance.fitBounds(bounds, { padding: [padding, padding], maxZoom, animate: false }));
  const place = (center, zoom) => whenStill(leafletInstance, () => leafletInstance.setView(center, zoom, { animate: false }));

  function renderLeaflet(trip, isGlobal) {
    const container = $('routemap-leaflet-container');
    if (!container || typeof L === 'undefined') return;

    if (!leafletInstance) {
      leafletInstance = watchZoom(L.map('routemap-leaflet-container', {
        zoomControl: true,
        attributionControl: false,
        scrollWheelZoom: false
      })).setView([15.0, 10.0], 2);

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; OpenStreetMap'
      }).addTo(leafletInstance);
    }

    leafletInstance.invalidateSize();
    leafletMarkers.forEach(m => m.remove());
    leafletMarkers = [];

    const isGlobalMode = Boolean(isGlobal || isGlobalAllTrips);
    if (isGlobalMode) {
      const allTrips = (State.trips && State.trips.length > 0) ? State.trips : [getActiveTrip()].filter(Boolean);
      const allBoundsCoords = [];
      globalTripBoundsMap = {};

      allTrips.forEach((t, tIdx) => {
        const palette = paletteOf(tIdx);
        const geo = getTripGeoData(t);
        if (geo.bounds) globalTripBoundsMap[t.id] = geo.bounds;

        if (geo.latlngs.length > 0) {
          geo.latlngs.forEach(l => allBoundsCoords.push(l.latlng));
          if (geo.latlngs.length > 1) {
            const polyline = L.polyline(geo.latlngs.map(l => l.latlng), {
              color: palette.stroke, weight: 3.5, dashArray: '6, 6', opacity: 0.88
            }).addTo(leafletInstance);
            leafletMarkers.push(polyline);
          }
          geo.latlngs.forEach(l => {
            const marker = L.circleMarker(l.latlng, {
              radius: 8, fillColor: palette.fill, color: '#ffffff', weight: 2, opacity: 1, fillOpacity: 0.95
            }).addTo(leafletInstance);
            marker.bindPopup(`<div class="map-popup"><strong>${Number(l.idx)}. ${escapeHtml(l.name)}</strong><span>${escapeHtml(t.title || '')}</span><div><button type="button" class="ui-btn" data-on-click="routeMap.openTrip" data-trip="${escapeHtml(t.id)}" data-city="${escapeHtml(l.name)}">일정 보기</button><a class="ui-btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([l.name, l.country].filter(Boolean).join(', '))}" target="_blank" rel="noopener noreferrer">구글 지도</a></div></div>`);
            leafletMarkers.push(marker);
          });
        }
      });

      if (allBoundsCoords.length > 1) {
        fit(L.latLngBounds(allBoundsCoords), 50, 6);
      } else if (allBoundsCoords.length === 1) {
        place(allBoundsCoords[0], 5);
      }

      const linksContainer = $('modal-route-map-links');
      if (linksContainer) {
        linksContainer.innerHTML = `<button type="button" class="ui-btn" data-on-click="routeMap.zoomGlobal" data-trip="all">${iconHtml('globe')} 모두 보기</button>${allTrips.map((t, tIdx) => `<button type="button" class="ui-btn" data-on-click="routeMap.zoomGlobal" data-trip="${escapeHtml(t.id)}"><i class="route-tint" style="background:${escapeHtml(paletteOf(tIdx).stroke)}"></i> ${escapeHtml(firstWord(t.title) || '여행')} <small>도시 ${Number((t.cities && t.cities.length > 0) ? t.cities.length : (t.days ? t.days.length : 0))}곳</small></button>`).join('')}`;
      }
      return;
    }

    const active = trip || getActiveTrip();
    if (!active) return;
    const geo = getTripGeoData(active);
    const isYN = isYunnanTrip(active);
    const pinColor = isYN ? '#10b981' : '#f59e0b';
    const polyColor = isYN ? '#059669' : '#0284c7';

    geo.latlngs.forEach(l => {
      const marker = L.circleMarker(l.latlng, {
        radius: 8, fillColor: pinColor, color: '#ffffff', weight: 2, opacity: 1, fillOpacity: 0.9
      }).addTo(leafletInstance);
      marker.bindPopup(`<div class="map-popup"><strong>${Number(l.idx)}. ${escapeHtml(l.name)}</strong></div>`);
      leafletMarkers.push(marker);
    });

    if (geo.latlngs.length > 1) {
      const polyline = L.polyline(geo.latlngs.map(l => l.latlng), {
        color: polyColor, weight: 3, dashArray: '6, 6', opacity: 0.85
      }).addTo(leafletInstance);
      leafletMarkers.push(polyline);
      fit(polyline.getBounds(), 40, 12);
    } else if (geo.latlngs.length === 1) {
      place(geo.latlngs[0].latlng, geo.latlngs[0].zoom);
    }
  }

  function zoomGlobal(tripId) {
    if (!leafletInstance) return;
    if (!tripId || tripId === 'all') {
      const allTrips = (State.trips && State.trips.length > 0) ? State.trips : [getActiveTrip()].filter(Boolean);
      const allCoords = [];
      allTrips.forEach(t => { getTripGeoData(t).latlngs.forEach(l => allCoords.push(l.latlng)); });
      if (allCoords.length > 1) {
        fit(L.latLngBounds(allCoords), 50, 6);
      }
    } else if (globalTripBoundsMap[tripId]) {
      fit(globalTripBoundsMap[tripId], 40, 8);
    }
  }

  function selectTrip(tripId, cityKey) {
    callerModal = null;
    updateCallerBtn();
    closeModal('modal-route-map', true);
    if (tripId && State.activeTripId !== tripId) {
      openTripWorkspace(tripId);
    } else {
      switchView('workspace');
    }
    if (cityKey) {
      setTimeout(() => { navigateToInteractiveMap(cityKey); }, 150);
    }
  }

  function jumpToDay(dayNum, tripId) {
    callerModal = null;
    updateCallerBtn();
    closeModal('modal-route-map', true);
    if (tripId && State.activeTripId !== tripId) {
      openTripWorkspace(tripId);
    } else {
      switchTab('plan');
    }
    T.PlanBlocks.switchSubTab('timeline');
    setTimeout(() => {
      const trip = getActiveTrip();
      const days = trip?.days || [];
      let dayIdx = days.findIndex(d => Number(d.dayNum) === Number(dayNum));
      if (dayIdx < 0) dayIdx = Math.max(0, Math.min(days.length - 1, Number(dayNum) - 1));
      const body = $(`day-body-${dayIdx}`);
      if (body && body.classList.contains('hidden')) {
        T.PlanTimeline.toggleDay(dayIdx);
      }
      const target = $(`day-chevron-${dayIdx}`)?.closest('.timeline-day') || body;
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  }

  /* 그 도시에서 들른 곳의 이름. 이동과 숙소는 볼거리가 아니다(v3.0.0). v2.9.9까지는 맨 앞 일정을 써서 지도에서 '강릉 집 출발'을 찾았다. */
  const sightOf = spots => (spots || []).find(spot => spot.title && spot.cat !== 'lodging' && !T.TransitKind.moving(spot));
  const searchText = st => String(st.landmark || '').includes(st.cityName) ? st.landmark : `${st.cityName} ${st.landmark || ''}`.trim();

  function groupDaysIntoStations(days) {
    const stations = [];
    let current = null;
    days.forEach(d => {
      const cityClean = String(d.city || firstWord(d.title) || `Day ${d.dayNum}`).trim();
      const visible = activeSpots(d.spots);
      if (!current || current.cityName !== cityClean) {
        if (current) stations.push(current);
        current = {
          cityName: cityClean, startDay: d.dayNum, endDay: d.dayNum, spots: visible.slice(),
          country: '', flag: '', landmark: '', mark: '', markIcon: ''
        };
      } else {
        current.endDay = d.dayNum;
        current.spots = current.spots.concat(visible);
      }
    });
    if (current) stations.push(current);
    stations.forEach(st => { st.landmark = sightOf(st.spots)?.title || ''; });
    return stations;
  }

  /* 두 나라 사이를 무엇으로 갔는지. 옮기는 날과 그 전날의 이동 일정에 적힌 탈것만 말하고, 없으면 빈 글이다(v3.0.0).
   * v2.9.9까지는 나라 이름만 보고 정해 일본 → 대만이 '우등버스/열차'로 나왔다. */
  const RIDE_TEXT = Object.freeze({ plane: '비행기', boat: '배', train: '기차', bus: '버스' });
  function rideBetween(before, after, trip) {
    const spots = [after?.startDay, before?.endDay].flatMap(number => activeSpots((trip.days || []).find(day => Number(day.dayNum) === Number(number))?.spots || []));
    const rides = spots.filter(spot => T.TransitKind.moving(spot) && /→|➔|이동|출발|도착|탑승/.test(spot.title || spot.name || '')).map(spot => T.TransitKind.of(spot.title || spot.name, spot.desc || spot.memo));
    return Object.keys(RIDE_TEXT).find(ride => rides.includes(ride)) || '';
  }

  function enrichStation(st, trip) {
    const at = T.PlaceCoords.describe(st.cityName, trip?.countries), place = T.PlaceCoords.locate(st.cityName, trip?.countries);
    st.flag = at.flag || '';
    st.country = at.country;
    const preset = place && STATION_PRESETS.find(([code, cities]) => code === place.code && cities.includes(place.name));
    if (preset) {
      st.markIcon = preset[2];
      if (!st.landmark) st.landmark = preset[3];
    }
    const sight = st.landmark ? null : sightOf(st.spots);
    if (sight) {
      st.landmark = sight.title;
      if (sight.typeIcon) st.mark = sight.typeIcon;
    }
  }

  // 정거장 하나: 줄을 누르면 그날 일정으로, 오른쪽 핀은 구글 지도로 간다.
  const dayText = st => st.startDay === st.endDay ? `Day ${Number(st.startDay)}` : `Day ${Number(st.startDay)}~${Number(st.endDay)}`;
  const mapUrl = query => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  const mapLinkHtml = (city, query) => `<a class="ui-icon-btn" href="${escapeHtml(mapUrl(query))}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(city)} 구글 지도에서 보기">${iconHtml('pin')}</a>`;
  const markHtml = st => st.markIcon ? iconHtml(st.markIcon) : T.TravelSpirit.emblemHtml(st.mark);
  const stopHtml = (st, trip, dotHtml) => `<li class="route-stop"><span class="route-dot" aria-hidden="true">${dotHtml}</span>
      <button type="button" class="route-stop-main" data-on-click="routeMap.jumpDay" data-day="${Number(st.startDay)}" data-trip="${escapeHtml(trip.id)}"><strong>${escapeHtml(st.cityName)} <small>${escapeHtml(dayText(st))}</small></strong>${st.landmark ? `<span>${escapeHtml(st.landmark)}</span>` : ''}</button>
      ${mapLinkHtml(st.cityName, searchText(st))}</li>`;

  function renderGlobal(allTrips, country) {
    if (!allTrips || allTrips.length === 0) {
      allTrips = (State.trips && State.trips.length > 0) ? State.trips : [getActiveTrip()].filter(Boolean);
    }
    if (!allTrips || allTrips.length === 0) return;

    const activeFocus = country === undefined ? focusCountry : (country || null);
    focusCountry = activeFocus;

    const titleEl = $('modal-route-map-title');
    const subEl = $('modal-route-map-subtitle');
    const metroContainer = $('routemap-view-metro');

    const allCountries = new Set();
    const allCities = new Set();
    let totalDays = 0;
    allTrips.forEach(t => {
      (t.countries || []).forEach(c => allCountries.add(c));
      (t.cities || []).forEach(c => allCities.add(c));
      totalDays += (t.durationDays || (t.days ? t.days.length : 0) || 0);
    });

    const displayTrips = [...allTrips];
    if (activeFocus) {
      const needle = activeFocus.toLowerCase();
      displayTrips.sort((a, b) => {
        const aMatch = (a.countries || []).some(c => String(c).toLowerCase().includes(needle));
        const bMatch = (b.countries || []).some(c => String(c).toLowerCase().includes(needle));
        return aMatch === bMatch ? 0 : (aMatch ? -1 : 1);
      });
    }

    if (titleEl) titleEl.textContent = activeFocus ? `${activeFocus} 여행 노선도` : '모든 여행 노선도';
    if (subEl) subEl.textContent = `여행 ${allTrips.length}개 · ${allCountries.size}개국 · 도시 ${allCities.size}곳 · 모두 ${totalDays}일`;
    if (!metroContainer) return;

    const links = $('modal-route-map-links');
    if (links && currentTab === 'metro') links.innerHTML = '';
    const focusHtml = activeFocus ? `<div class="ui-tip route-focus">${iconHtml('pin')}<div>${escapeHtml(activeFocus)}에 다녀온 여행을 맨 앞에 두었습니다.</div><button type="button" class="ui-link" data-on-click="routeMap.resetFocus">모두 보기</button></div>` : '';
    const isFocused = trip => Boolean(activeFocus) && (trip.countries || []).some(c => String(c).toLowerCase().includes(activeFocus.toLowerCase()));

    metroContainer.innerHTML = `${focusHtml}<p class="ui-note">도시를 누르면 그 여행의 그날 일정으로 갑니다.</p>${displayTrips.map(trip => {
      const days = Number(trip.durationDays || (trip.days ? trip.days.length : 0) || 0);
      const stopsHtml = trip.days?.length
        ? groupDaysIntoStations(trip.days).map((st, index) => stopHtml(st, trip, `${Number(index + 1)}`)).join('')
        : (trip.cities || []).map((city, index) => `<li class="route-stop"><span class="route-dot" aria-hidden="true">${Number(index + 1)}</span><div class="route-stop-main"><strong>${escapeHtml(city)}</strong></div>${mapLinkHtml(city, `${city} ${trip.title || ''}`.trim())}</li>`).join('');
      return `<section class="ui-card${isFocused(trip) ? ' is-focus' : ''}">
          <div class="route-head"><span class="route-flag">${T.TravelSpirit.emblemHtml(trip.coverEmoji, 'globe')}</span><h4>${escapeHtml(trip.title || '여행')}<small>${escapeHtml([`${days}일`, (trip.countries || []).join(' · ')].filter(Boolean).join(' · '))}</small></h4><button type="button" class="ui-btn" data-on-click="routeMap.openTrip" data-trip="${escapeHtml(trip.id)}">열기</button></div>
          ${stopsHtml ? `<ol class="route-line">${stopsHtml}</ol>` : ''}
        </section>`;
    }).join('')}`;
  }

  function renderSingle(trip) {
    if (isGlobalAllTrips) {
      renderGlobal(State.trips, focusCountry);
      return;
    }
    const active = trip || getActiveTrip();
    if (!active) return;

    const titleEl = $('modal-route-map-title');
    const subEl = $('modal-route-map-subtitle');
    const metroContainer = $('routemap-view-metro');
    const linksContainer = $('modal-route-map-links');

    const days = active.days || [];
    const durationNum = Number(active.durationDays || days.length || 0);
    if (titleEl) titleEl.textContent = `${active.title || active.name || '여행'} 노선도`;
    if (subEl) {
      const countryList = (active.countries && active.countries.length > 0) ? active.countries.join(' · ') : '머문 도시';
      subEl.textContent = `${durationNum}일 · ${countryList}`;
    }

    let stations = [];
    if (days.length > 0) {
      stations = groupDaysIntoStations(days);
      stations.forEach(st => { st.landmark = ''; });
    } else {
      const cities = (active.cities && active.cities.length) ? active.cities : ['출발지', '도착지'];
      stations = cities.map((c, idx) => ({
        cityName: String(c), startDay: idx + 1, endDay: idx + 1, spots: [],
        country: '', flag: '', landmark: `${c} 중심가`, mark: '', markIcon: ''
      }));
    }

    stations.forEach(st => enrichStation(st, active));

    const countryGroups = [];
    stations.forEach((st, idx) => {
      const countryKey = st.country || '여정 구간';
      let grp = countryGroups.find(g => g.name === countryKey);
      if (!grp) {
        grp = { name: countryKey, flag: st.flag, stations: [] };
        countryGroups.push(grp);
      }
      grp.stations.push({ ...st, globalIdx: idx });
    });

    if (metroContainer) {
      metroContainer.innerHTML = `<p class="ui-note">${Number(countryGroups.length)}개국 · 도시 ${Number(stations.length)}곳 · ${Number(durationNum)}일. 도시를 누르면 그날 일정으로 갑니다.</p>${countryGroups.map((grp, index) => {
        const next = countryGroups[index + 1], ride = next ? rideBetween(grp.stations.at(-1), next.stations[0], active) : '';
        const rideHtml = next ? `<p class="route-ride">${iconHtml(ride || 'down')} ${escapeHtml(`${grp.name} → ${next.name}${ride ? ` · ${RIDE_TEXT[ride]}` : ''}`)}</p>` : '';
        const stopsHtml = grp.stations.map(st => stopHtml(st, active, markHtml(st))).join('');
        return `<section class="ui-card">
            <div class="route-head"><span class="route-flag">${T.TravelSpirit.emblemHtml(grp.flag, 'globe')}</span><h4>${escapeHtml(grp.name)}<small>도시 ${Number(grp.stations.length)}곳</small></h4></div>
            <ol class="route-line">${stopsHtml}</ol>
          </section>${rideHtml}`;
      }).join('')}`;
    }

    // 도시마다 지도 핀이 있어 한 여행의 노선도에는 바로가기를 따로 두지 않는다.
    if (linksContainer) linksContainer.innerHTML = '';
  }

  function switchTab(tab) {
    currentTab = tab === 'satellite' ? 'satellite' : 'metro';
    const btnMetro = $('btn-routemap-tab-metro');
    const btnSatellite = $('btn-routemap-tab-satellite');
    const viewMetro = $('routemap-view-metro');
    const viewSatellite = $('routemap-view-satellite');

    btnMetro?.setAttribute('aria-pressed', String(currentTab === 'metro'));
    btnSatellite?.setAttribute('aria-pressed', String(currentTab === 'satellite'));
    if (viewMetro) viewMetro.classList.toggle('hidden', currentTab !== 'metro');
    if (viewSatellite) viewSatellite.classList.toggle('hidden', currentTab !== 'satellite');

    if (currentTab === 'satellite') {
      setTimeout(() => {
        if (isGlobalAllTrips) renderLeaflet(null, true);
        else renderLeaflet(getActiveTrip(), false);
        if (leafletInstance) leafletInstance.invalidateSize();
      }, 80);
      setTimeout(() => { if (leafletInstance) leafletInstance.invalidateSize(); }, 300);
    } else if (isGlobalAllTrips) {
      renderGlobal(State.trips, focusCountry);
    }
  }

  function open(trip) {
    isGlobalAllTrips = false;
    focusCountry = null;
    callerModal = null;
    updateCallerBtn();
    renderSingle(trip || getActiveTrip());
    openingViaApi = true;
    try { openModal('modal-route-map'); } finally { openingViaApi = false; }
    switchTab('metro');
  }

  function openGlobal(country, fromModal) {
    isGlobalAllTrips = true;
    focusCountry = country || null;
    callerModal = fromModal || null;
    updateCallerBtn();
    const allTrips = (State.trips && State.trips.length > 0) ? State.trips : [getActiveTrip()].filter(Boolean);
    renderGlobal(allTrips, focusCountry);
    openingViaApi = true;
    try { openModal('modal-route-map'); } finally { openingViaApi = false; }
    switchTab(focusCountry ? 'metro' : 'satellite');
  }

  function focusCountryFromAnalytics(countryName) {
    closeModal('modal-analytics', true);
    openGlobal(countryName, 'modal-analytics');
  }

  function backToCaller() {
    const returnTo = callerModal || 'modal-analytics';
    callerModal = null;
    updateCallerBtn();
    closeModal('modal-route-map', true);
    openModal(returnTo);
  }

  function resetFocusCountry() {
    focusCountry = null;
    renderGlobal(State.trips, null);
  }

  function onModalOpened() {
    if (openingViaApi) return;
    renderSingle(getActiveTrip());
  }

  function onModalClosed() {
    if (!callerModal) return;
    const returnTo = callerModal;
    callerModal = null;
    updateCallerBtn();
    setTimeout(() => openModal(returnTo), 60);
  }

  const api = Object.freeze({
    paletteOf,
    watchZoom,
    whenStill,
    getTripGeoData,
    open,
    openGlobal,
    focusCountryFromAnalytics,
    switchTab,
    renderSingle,
    renderGlobal,
    resetFocusCountry,
    renderLeaflet,
    zoomGlobal,
    selectTrip,
    jumpToDay,
    backToCaller,
    state: () => ({ isGlobalAllTrips, focusCountry, currentTab, callerModal })
  });
  T.RouteMap = api;

  T.ModalRules.define('modal-route-map', { onOpened: () => onModalOpened(), onClosed: () => onModalClosed() });

  T.UiActions.define('routeMap', {
    openFromSettings: () => { closeModal('modal-settings', true); api.open(); },
    openGlobalFromAnalytics: () => { closeModal('modal-analytics', true); api.openGlobal(null, 'modal-analytics'); },
    focusCountry: element => api.focusCountryFromAnalytics(element.dataset.country || ''),
    switchTab: element => api.switchTab(element.dataset.tab || 'metro'),
    backToCaller: () => api.backToCaller(),
    resetFocus: () => api.resetFocusCountry(),
    zoomGlobal: element => api.zoomGlobal(element.dataset.trip || 'all'),
    openTrip: element => api.selectTrip(element.dataset.trip || null, element.dataset.city || null),
    jumpDay: element => api.jumpToDay(Number(element.dataset.day), element.dataset.trip || null)
  });
})(typeof window !== 'undefined' ? window : globalThis);
