/* 방문 지도 2층 상세 실지도 (v3.0.6, SulsulTravel.VisitLeafletMap).
 * 이미 내장된 로컬 vendor/leaflet과 OpenStreetMap 타일을 사용해 온라인 상태에서 도로·해안·도시·정밀 발자국 핀을 보여 준다.
 * 오프라인이거나 타일을 받지 못하면 안전 안내와 색칠 지도로 돌아가기 버튼을 띄운다.
 * 불러올 때는 모듈만 등록하고 DOM/저장소를 건드리지 않는다(UI02 준수). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};
  const iconHtml = name => ns().TravelSpirit.iconHtml(name);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  let instance = null;
  let hostEl = null;
  let tileErrorShown = false;
  let loadedTile = false;
  let currentMarkerLayer = null;
  let myPosMarker = null;
  let initialCenter = [36.2, 127.8];
  let initialZoom = 7;
  const zooming = new WeakSet();

  const whenStill = (map, move) => {
    if (!map) return;
    if (zooming.has(map)) map.once('zoomend', () => move());
    else move();
  };

  function resolveInitialView({ tab, sidoId, countryCode, globeView }) {
    const korea = ns().KoreaMapData;
    const ws = ns().WorldSubregionsData;
    const places = ns().PlaceCoords;
    const worldMap = ns().WorldMap;

    if (tab !== 'overseas') {
      if (sidoId && korea?.sidos) {
        const sido = korea.sidos.find(s => s.id === sidoId);
        if (sido && Number.isFinite(sido.lat) && Number.isFinite(sido.lng)) {
          const isMetro = ['kr-11', 'kr-21', 'kr-22', 'kr-23', 'kr-24', 'kr-25', 'kr-26', 'kr-29'].includes(sidoId);
          return { center: [sido.lat, sido.lng], zoom: isMetro ? 11 : (sidoId === 'kr-39' ? 10 : 9), bounds: null };
        }
      }
      return { center: [36.2, 127.8], zoom: 7, bounds: null };
    }

    if (countryCode) {
      const subs = ws?.subregionsOfCountry?.(countryCode) || [];
      const subCoords = subs.filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng)).map(s => [s.lat, s.lng]);
      if (subCoords.length >= 2) {
        if (countryCode === 'US') return { center: [39.5, -98.35], zoom: 4, bounds: [[24.5, -125], [49.4, -66.9]] };
        return { center: subCoords[0], zoom: 5, bounds: subCoords };
      }
      const catalogCountry = ns().CountryCatalog?.COUNTRY_DATABASE?.find(c => c.code === countryCode);
      const box = catalogCountry && places?.bounds?.([catalogCountry.name]);
      if (box) return { center: [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2], zoom: 5, bounds: box };
      const geo = worldMap?.centerGeo?.(countryCode);
      if (geo) return { center: [geo.lat, geo.lng], zoom: 5, bounds: null };
    }

    const gv = globeView || { lat: 24, lng: 120, zoom: 1 };
    return {
      center: [clamp(Number(gv.lat) || 24, -70, 75), clamp(Number(gv.lng) || 120, -180, 180)],
      zoom: clamp(Math.round((Number(gv.zoom) || 1) * 2.2), 2, 6),
      bounds: null
    };
  }

  function regionCoords(region) {
    if (!region) return null;
    if (region.coords && Number.isFinite(Number(region.coords.lat)) && Number.isFinite(Number(region.coords.lng))) {
      return [Number(region.coords.lat), Number(region.coords.lng)];
    }
    if (region.countryCode === 'KR') {
      const korea = ns().KoreaMapData;
      const g = korea?.sigungus?.find(x => x.id === region.id);
      if (g && Number.isFinite(g.lat) && Number.isFinite(g.lng)) return [g.lat, g.lng];
      const s = korea?.sidos?.find(x => x.id === (region.sidoId || region.id));
      if (s && Number.isFinite(s.lat) && Number.isFinite(s.lng)) return [s.lat, s.lng];
    }
    const sub = ns().WorldSubregionsData?.subregionOf?.(region.id);
    if (sub && Number.isFinite(sub.lat) && Number.isFinite(sub.lng)) return [sub.lat, sub.lng];
    const at = ns().PlaceCoords?.locate?.(region.name, [region.countryName]);
    if (at) return [Number(at.lat), Number(at.lng)];
    if (region.level === 'country') {
      const g = ns().WorldMap?.centerGeo?.(region.countryCode);
      if (g) return [Number(g.lat), Number(g.lng)];
    }
    return null;
  }

  function setOfflineBanner(show, message = '') {
    if (!hostEl) return;
    let banner = hostEl.querySelector('.vm-leaflet-offline');
    if (!show) {
      banner?.remove();
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.className = 'vm-leaflet-offline';
      banner.setAttribute('role', 'status');
      hostEl.append(banner);
    }
    const text = message || '인터넷 연결이 없어 상세 지도 타일을 불러올 수 없습니다.';
    banner.innerHTML = `<p>${escapeHtml(text)}</p><button type="button" class="ui-btn" data-on-click="visitMap.setMapMode" data-mode="svg">${iconHtml('map')}색칠 지도로 돌아가기</button>`;
  }

  function buildMarkerIcon(kind) {
    const cls = kind === 'spot' ? 'vm-lm-spot' : kind === 'wishlist' ? 'vm-lm-wish' : kind === 'me' ? 'vm-lm-me' : 'vm-lm-visit';
    return L.divIcon({
      className: `vm-lm-pin ${cls}`,
      html: '<span></span>',
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      popupAnchor: [0, -10]
    });
  }

  function renderMarkers(snap) {
    if (!instance || !currentMarkerLayer || !snap) return;
    currentMarkerLayer.clearLayers();
    const locator = ns().PlaceLocator;
    const places = ns().TravelPlaces;

    // 1. 정밀 좌표가 있는 개별 발자국 핀
    const spottedRegionIds = new Set();
    for (const v of snap.visits || []) {
      if (v.isSample || !v.coords) continue;
      const lat = Number(v.coords.lat), lng = Number(v.coords.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const reg = snap.catalog.byId.get(v.regionId);
      spottedRegionIds.add(v.regionId);
      const title = v.spotName || reg?.name || '발자국';
      const dateStr = places?.formatVisitDate ? places.formatVisitDate(v) : (v.date || '');
      const gUrl = locator?.buildGoogleMapsUrl?.({ coords: v.coords, spotName: v.spotName, region: reg }) || '';
      const popupHtml = `<div class="vm-lm-popup">
        <strong>${escapeHtml(title)}</strong>
        <small>${escapeHtml([reg?.name, dateStr].filter(Boolean).join(' · '))}</small>
        ${v.oneLine ? `<p>${escapeHtml(v.oneLine)}</p>` : ''}
        <div class="vm-lm-actions">
          <button type="button" class="ui-btn" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(v.regionId)}">기록 보기</button>
          ${gUrl ? `<a class="ui-btn" href="${escapeHtml(gUrl)}" target="_blank" rel="noopener noreferrer">구글 지도</a>` : ''}
        </div>
      </div>`;
      L.marker([lat, lng], { icon: buildMarkerIcon('spot') }).bindPopup(popupHtml).addTo(currentMarkerLayer);
    }

    // 2. 지역/도시 단위 방문·찜 마커
    for (const entry of snap.regionStates.values()) {
      if (!(entry.visited || entry.wishlisted)) continue;
      if (entry.visited && spottedRegionIds.has(entry.regionId) && entry.visitCount <= 1) continue;
      const reg = entry.region;
      const pt = regionCoords(reg);
      if (!pt) continue;
      const stateLabel = entry.visited ? `방문 ${Number(entry.visitCount)}회` : '찜한 지역';
      const gUrl = locator?.buildGoogleMapsUrl?.({ region: reg }) || '';
      const popupHtml = `<div class="vm-lm-popup">
        <strong>${escapeHtml(reg?.name || entry.regionId)}</strong>
        <small>${escapeHtml(stateLabel)}</small>
        <div class="vm-lm-actions">
          <button type="button" class="ui-btn" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(entry.regionId)}">기록 보기</button>
          ${gUrl ? `<a class="ui-btn" href="${escapeHtml(gUrl)}" target="_blank" rel="noopener noreferrer">구글 지도</a>` : ''}
        </div>
      </div>`;
      L.marker(pt, { icon: buildMarkerIcon(entry.visited ? 'visited' : 'wishlist') }).bindPopup(popupHtml).addTo(currentMarkerLayer);
    }
  }

  function handleEmptyMapClick(event, snap) {
    if (!instance) return;
    const lat = Math.round(event.latlng.lat * 100000) / 100000;
    const lng = Math.round(event.latlng.lng * 100000) / 100000;
    const locator = ns().PlaceLocator;
    const hit = locator?.locateRegionByCoords?.(lat, lng, { catalog: snap?.catalog, worldMap: ns().WorldMap }) || null;
    const label = hit?.region ? `${hit.region.name} 부근` : `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
    const gUrl = locator?.buildGoogleMapsUrl?.({ coords: { lat, lng } }) || '';
    const popupHtml = `<div class="vm-lm-popup">
      <strong>${escapeHtml(label)}</strong>
      <small>${escapeHtml(`${lat.toFixed(4)}, ${lng.toFixed(4)}`)}</small>
      <div class="vm-lm-actions">
        <button type="button" class="ui-btn" data-on-click="visitMap.openQuickAtCoords" data-lat="${Number(lat)}" data-lng="${Number(lng)}">${iconHtml('pencil')}여기에 발자국 남기기</button>
        ${gUrl ? `<a class="ui-btn" href="${escapeHtml(gUrl)}" target="_blank" rel="noopener noreferrer">구글 지도</a>` : ''}
      </div>
    </div>`;
    L.popup().setLatLng(event.latlng).setContent(popupHtml).openOn(instance);
  }

  function destroy() {
    if (instance) {
      try { instance.remove(); } catch (_) {}
      instance = null;
    }
    currentMarkerLayer = null;
    myPosMarker = null;
    hostEl = null;
    tileErrorShown = false;
    loadedTile = false;
  }

  function mount(stageEl, options = {}) {
    destroy();
    if (!stageEl || typeof L === 'undefined') {
      if (stageEl) {
        hostEl = stageEl.querySelector('.vm-leaflet-host');
        setOfflineBanner(true, '상세 지도 엔진을 불러오지 못했습니다.');
      }
      return false;
    }
    hostEl = stageEl.querySelector('.vm-leaflet-host');
    if (!hostEl) return false;

    let canvas = hostEl.querySelector('.vm-leaflet-canvas');
    if (!canvas) {
      canvas = document.createElement('div');
      canvas.className = 'vm-leaflet-canvas';
      canvas.setAttribute('role', 'region');
      canvas.setAttribute('aria-label', '상세 실지도');
      hostEl.prepend(canvas);
    }

    const view = resolveInitialView(options);
    initialCenter = view.center;
    initialZoom = view.zoom;

    instance = L.map(canvas, { zoomControl: false, attributionControl: true, worldCopyJump: true });
    instance.on('zoomanim', () => zooming.add(instance)).on('zoomend', () => zooming.delete(instance));
    if (view.bounds) {
      instance.fitBounds(view.bounds, { padding: [20, 20], maxZoom: 12, animate: false });
    } else {
      instance.setView(view.center, view.zoom, { animate: false });
    }

    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap'
    });
    tiles.on('tileload', () => {
      loadedTile = true;
      if (tileErrorShown) { tileErrorShown = false; setOfflineBanner(false); }
    });
    tiles.on('tileerror', () => {
      if (!loadedTile && !tileErrorShown) {
        tileErrorShown = true;
        setOfflineBanner(true);
      }
    });
    tiles.addTo(instance);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      tileErrorShown = true;
      setOfflineBanner(true);
    }

    currentMarkerLayer = L.layerGroup().addTo(instance);
    renderMarkers(options.snap);
    instance.on('click', event => handleEmptyMapClick(event, options.snap));
    setTimeout(() => { try { instance?.invalidateSize(); } catch (_) {} }, 60);
    return true;
  }

  function zoomIn() { if (instance) whenStill(instance, () => instance.zoomIn()); }
  function zoomOut() { if (instance) whenStill(instance, () => instance.zoomOut()); }
  function resetView() { if (instance) whenStill(instance, () => instance.setView(initialCenter, initialZoom, { animate: false })); }
  function invalidate() { if (instance) try { instance.invalidateSize(); } catch (_) {} }

  function locateMe() {
    if (!instance) return false;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      root.showToast?.('이 기기에서는 위치 확인을 지원하지 않습니다.', 3000);
      return false;
    }
    navigator.geolocation.getCurrentPosition(pos => {
      if (!instance) return;
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      if (myPosMarker) myPosMarker.remove();
      myPosMarker = L.marker([lat, lng], { icon: buildMarkerIcon('me') })
        .bindPopup(`<div class="vm-lm-popup"><strong>현재 위치</strong><div class="vm-lm-actions"><button type="button" class="ui-btn" data-on-click="visitMap.openQuickAtCoords" data-lat="${Number(lat)}" data-lng="${Number(lng)}">${iconHtml('pencil')}여기에 발자국 남기기</button></div></div>`)
        .addTo(instance);
      whenStill(instance, () => instance.setView([lat, lng], Math.max(instance.getZoom(), 12), { animate: false }));
    }, () => {
      root.showToast?.('현재 위치를 가져오지 못했습니다. 위치 권한을 확인해 주세요.', 3000);
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 });
    return true;
  }

  T.VisitLeafletMap = Object.freeze({ mount, destroy, zoomIn, zoomOut, resetView, invalidate, locateMe, isActive: () => Boolean(instance) });
})(typeof window !== 'undefined' ? window : globalThis);
