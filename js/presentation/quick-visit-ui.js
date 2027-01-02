/* 발자국 남기기 창 (v2.6.4, v3.0.1 분리, v3.0.6 GPS·과거 2트랙·구글 지도 연동·에세이 직행. SulsulTravel.QuickVisitUI).
 * - 트랙 A(지금 여기): 버튼 1회로 현재 GPS 위치를 기기 내에서 시·군·구/행정구역/도시로 역매칭해 남기고 바로 에세이로 이어 쓸 수 있다.
 * - 트랙 B(과거 다녀온 곳): 지역 검색·지도 선택·구글 지도 링크/좌표 붙여넣기 + 날짜/연·월만 선택으로 가볍게 기록한다.
 * - 단추를 누르거나 검색하는 동안 창 전체를 다시 그리지 않는다. 다시 그리면 펼친 칸이 접히고 한글 조합이 끊긴다(실록 206호). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-quick-visit';
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const pressedHtml = on => on ? 'true' : 'false';
  const placeState = () => T.PlaceStore.getState();
  const notify = (message, opts) => root.showToast(message, typeof opts === 'object' ? opts : 3000);
  const isOpen = () => $(MODAL_ID)?.classList.contains('sheet-closed') === false;

  function showFeedback(message = '') {
    const el = $('qv-feedback');
    if (el) el.textContent = message;
  }
  function clearInvalid() {
    for (const id of ['qv-region-search', 'qv-custom-name']) $(id)?.removeAttribute('aria-invalid');
  }
  function refuse(inputId, message) {
    showFeedback(message);
    notify(message);
    const input = $(inputId);
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.scrollIntoView?.({ block: 'center' });
      input.focus?.();
    }
    return false;
  }

  // 저장 전에 쥐고 있는 내용. visitId가 있으면 그 기록을 고치는 중이다.
  const blank = () => ({
    visitId: '',
    regionId: '',
    query: '',
    date: T.TravelPlaces.localDateKey(),
    datePrecision: 'day',
    oneLine: '',
    spotName: '',
    coords: null,
    locationSource: 'manual',
    revisit: false,
    recommend: false,
    wishlist: false,
    tags: [],
    companion: '',
    mood: '',
    tripId: '',
    photo: ''
  });
  const draft = { saving: false, picking: false, locating: false, resolvingLink: false, parsedInput: null, lastAutoResolvedUrl: '' };

  function locateByCoords(lat, lng) {
    const locator = T.PlaceLocator;
    if (!locator?.locateRegionByCoords) return null;
    return locator.locateRegionByCoords(lat, lng, {
      placeState: placeState(),
      worldMap: T.WorldMap || null,
      worldSubregions: T.WorldSubregionsData || null,
      koreaMapData: T.KoreaMapData || null,
      countryCatalog: T.CountryCatalog || null,
      placeCoords: T.PlaceCoords || null
    });
  }

  // 그 지역에 이미 고른 분위기와 찜을 가져온다.
  function takeRegion(regionId) {
    const region = regionId ? T.TravelPlaces.getRegionById(regionId, placeState()) : null;
    if (!region) return false;
    Object.assign(draft, {
      regionId: region.id,
      query: '',
      parsedInput: null,
      tags: [...(region.tags || [])],
      wishlist: placeState().wishlist.some(item => item.regionId === region.id && !item.isSample)
    });
    return true;
  }

  function reset({ regionId = '', visitId = '', coords = null, spotName = '', locationSource = '' } = {}) {
    const visit = visitId ? placeState().visits.find(item => item.id === visitId) : null;
    Object.assign(draft, blank(), { saving: false, picking: false, locating: false, resolvingLink: false, parsedInput: null, lastAutoResolvedUrl: '' });
    let resolvedRegionId = visit?.regionId || regionId;
    if (!resolvedRegionId && coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lng))) {
      const hit = locateByCoords(Number(coords.lat), Number(coords.lng));
      if (hit?.region?.id) resolvedRegionId = hit.region.id;
    }
    takeRegion(resolvedRegionId);
    if (visit) {
      Object.assign(draft, {
        visitId: visit.id,
        regionId: visit.regionId,
        date: visit.date || draft.date,
        datePrecision: visit.datePrecision === 'month' ? 'month' : 'day',
        oneLine: visit.oneLine || '',
        spotName: visit.spotName || '',
        coords: visit.coords ? { lat: Number(visit.coords.lat), lng: Number(visit.coords.lng) } : null,
        locationSource: visit.locationSource || 'manual',
        revisit: Boolean(visit.signals?.revisit),
        recommend: Boolean(visit.signals?.recommend),
        companion: visit.companion || '',
        mood: visit.mood || '',
        tripId: visit.tripId || '',
        photo: visit.photo || ''
      });
    } else if (coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lng))) {
      draft.coords = { lat: Math.round(Number(coords.lat) * 100000) / 100000, lng: Math.round(Number(coords.lng) * 100000) / 100000 };
      if (spotName) draft.spotName = String(spotName).trim().slice(0, 80);
      draft.locationSource = locationSource || 'map';
    }
  }

  function ensureModal() {
    if ($(MODAL_ID)) return;
    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="visitMap.closeQuick"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="quick-visit-modal-title">
        <div class="sheet-sticky-header sheet-head">
          ${T.TravelSpirit.poseHtml('pencil')}
          <div><h3 id="quick-visit-modal-title">발자국 남기기</h3><p>여행 중 지금 위치로 남기거나, 과거 다녀온 곳을 찾아 기록해요</p></div>
          <button type="button" class="sheet-x" data-on-click="visitMap.closeQuick" aria-label="발자국 남기기 창 닫기">${iconHtml('close')}</button>
        </div>
        <div id="quick-visit-modal-body" class="sheet-scroll-body ui-stack"></div>
        <div class="sheet-sticky-actions">
          <p id="qv-match-hint" class="qv-match-hint" role="status" aria-live="polite"></p>
          <p id="qv-feedback" class="sheet-feedback" role="status" aria-live="polite"></p>
          <div class="qv-actions-row">
            <button type="button" id="qv-submit-btn" class="companion-button companion-primary" data-on-click="visitMap.saveQuickVisit"></button>
            <button type="button" id="qv-save-essay-btn" class="ui-btn" data-on-click="visitMap.saveQuickAndEssay">${iconHtml('notebook')}저장 후 에세이 쓰기</button>
          </div>
        </div>
      </section>`;
    document.body.append(modal);
  }

  // ── 그리기 ──
  const regionChipHtml = (region, label) => `<button type="button" class="vm-chip" data-on-click="visitMap.selectQuickRegion" data-region-id="${escapeHtml(region.id)}">${escapeHtml(label)}</button>`;

  function parsedSlotHtml() {
    const p = draft.parsedInput;
    if (!p || p.kind === 'none') return '';
    if (p.kind === 'short_url') {
      const btnText = draft.resolvingLink ? '링크 확인 중' : '단축 링크 위치 찾기';
      return `<div class="qv-parsed-card" role="status">
        <span>구글 지도 단축 링크를 감지했습니다.</span>
        <button type="button" id="qv-resolve-link-btn" class="ui-btn" data-on-click="visitMap.resolveQuickMapLink"${draft.resolvingLink ? ' disabled' : ''}>${iconHtml('link')}${escapeHtml(btnText)}</button>
      </div>`;
    }
    const label = p.spotName || (p.coords ? `${p.coords.lat.toFixed(4)}, ${p.coords.lng.toFixed(4)}` : p.query || '구글 지도 위치');
    return `<div class="qv-parsed-card" role="status">
      <span>구글 지도 위치: <strong>${escapeHtml(label)}</strong></span>
      <button type="button" id="qv-apply-parsed-btn" class="ui-btn" data-on-click="visitMap.applyParsedMapInput">${iconHtml('pin')}구글 지도 위치 적용</button>
    </div>`;
  }

  function resultsHtml() {
    const query = draft.query.trim();
    if (!query || (draft.parsedInput && draft.parsedInput.kind !== 'none')) return '';
    return T.TravelPlaces.searchRegions(query, { placeState: placeState(), limit: 10 }).map(region => `<button type="button" class="ui-row" data-on-click="visitMap.selectQuickRegion" data-region-id="${escapeHtml(region.id)}">
      <span class="ui-row-main"><strong>${T.TravelSpirit.emblemHtml(region.flag)} ${escapeHtml(region.name)}</strong><small>${escapeHtml(region.pathLabel)}</small></span><span class="ui-row-side"><b>고르기</b></span>
    </button>`).join('') || '<p class="ui-none">찾는 이름이 없습니다. 아래에서 직접 추가해 보세요.</p>';
  }

  function recentRegions(catalog) {
    const visits = placeState().visits.filter(visit => visit.isSample !== true && visit.regionId)
      .sort((a, b) => String(b.updatedAt || b.createdAt || b.date || '').localeCompare(String(a.updatedAt || a.createdAt || a.date || '')));
    return [...new Set(visits.map(visit => visit.regionId))].slice(0, 5).map(id => catalog.byId.get(id)).filter(Boolean);
  }

  function pickerHtml(catalog) {
    const recentHtml = recentRegions(catalog).map(region => regionChipHtml(region, region.name)).join('');
    const fromOverseas = Boolean(T.VisitMapUI?.isOpen?.() && T.VisitMapUI?.ui?.tab === 'overseas');
    const quickList = fromOverseas
      ? T.TravelPlaces.getFeaturedOverseasRegions(placeState(), catalog)
      : T.TravelPlaces.getFeaturedDomesticRegions(placeState(), catalog);
    const quickHtml = quickList.map(region => regionChipHtml(region, fromOverseas ? region.name : `${region.sidoShortName} · ${region.name}`)).join('');
    const parents = [{ id: 'country:KR', label: '🇰🇷 대한민국' }, ...T.KoreaMapData.sidos.map(sido => ({ id: sido.id, label: `🇰🇷 대한민국 > ${sido.name}` })),
      ...catalog.all.filter(region => region.level === 'country' && region.countryCode !== 'KR').map(country => ({ id: country.id, label: `${country.flag} ${country.name}` }))];
    const parentsHtml = parents.map(parent => `<option value="${escapeHtml(parent.id)}">${escapeHtml(parent.label)}</option>`).join('');
    const gpsLabel = draft.locating ? '위치 확인 중' : '지금 여기(GPS)';
    return `<section class="ui-part">
      <label for="qv-region-search">어디를 다녀오셨나요?</label>
      <input id="qv-region-search" type="search" class="ui-field" data-on-input="visitMap.searchQuickRegion" value="${escapeHtml(draft.query)}" placeholder="지역 검색 또는 구글 지도 링크·좌표 붙여넣기">
      <div class="qv-gps-bar">
        <button type="button" id="qv-gps-btn" data-on-click="visitMap.locateQuickGps" class="ui-btn"${draft.locating ? ' disabled' : ''}>${iconHtml('target')}${escapeHtml(gpsLabel)}</button>
        <button type="button" id="qv-pick-map-btn" data-on-click="visitMap.pickQuickFromMap" class="ui-btn">${iconHtml('map')}지도에서 고르기</button>
      </div>
      <div id="qv-parsed-slot">${parsedSlotHtml()}</div>
      <div id="qv-search-results" class="ui-rows">${resultsHtml()}</div>
      ${recentHtml ? `<h4>최근 기록한 곳</h4><div class="vm-chip-grid">${recentHtml}</div>` : ''}
      <h4>빠른 선택</h4><div id="qv-quick-chips" class="vm-chip-grid">${quickHtml}</div>
      <details class="ui-more"><summary>${iconHtml('plus')}목록에 없는 동네·장소 직접 추가</summary>
        <select id="qv-custom-parent" class="ui-field" aria-label="상위 국가 또는 시·도">${parentsHtml}</select>
        <div class="ui-line"><input id="qv-custom-name" type="text" class="ui-field" data-on-input="visitMap.clearQuickFeedback" placeholder="지역·동네·장소 이름" aria-label="새 지역 이름"><button type="button" id="qv-custom-add-btn" data-on-click="visitMap.addQuickCustomRegion" class="ui-btn">추가</button></div>
      </details>
    </section>`;
  }

  function coordsLineHtml(region) {
    if (!draft.coords) return '';
    const srcName = draft.locationSource === 'gps' ? 'GPS 위치' : draft.locationSource === 'google_maps' ? '구글 지도 핀' : '상세 지도 핀';
    const gUrl = T.PlaceLocator?.buildGoogleMapsUrl?.({ coords: draft.coords, spotName: draft.spotName, region }) || '';
    const gLinkHtml = gUrl ? `<a class="ui-btn" href="${escapeHtml(gUrl)}" target="_blank" rel="noopener noreferrer">${iconHtml('map')}구글 지도 확인</a>` : '';
    return `<div class="qv-coords-line"><span>${iconHtml('pin')}${escapeHtml(srcName)} · ${Number(draft.coords.lat).toFixed(4)}, ${Number(draft.coords.lng).toFixed(4)}</span>${gLinkHtml}<button type="button" class="ui-btn" data-on-click="visitMap.clearQuickCoords">좌표 빼기</button></div>`;
  }

  const pickedHtml = region => `<div id="qv-selected-region-pill" class="vm-place">
    <h4>${T.TravelSpirit.emblemHtml(region.flag)} ${escapeHtml(region.name)}</h4>
    ${draft.visitId ? '' : '<button type="button" id="qv-change-region-btn" data-on-click="visitMap.clearQuickRegion" class="ui-btn">지역 바꾸기</button>'}
    <p>${escapeHtml(region.pathLabel)}</p>
    <input id="qv-spot-name" type="text" class="ui-field" data-on-input="visitMap.spotNameInput" value="${escapeHtml(draft.spotName)}" placeholder="세부 장소명 (예: 경포 해변, 시부야 스카이 · 선택)" aria-label="세부 장소명">
    ${coordsLineHtml(region)}
  </div>`;

  function dateFieldHtml() {
    const monthMode = draft.datePrecision === 'month';
    const monthVal = /^\d{4}-\d{2}/.test(draft.date) ? draft.date.slice(0, 7) : T.TravelPlaces.localDateKey().slice(0, 7);
    const inputHtml = monthMode
      ? `<input id="qv-date-month" type="month" class="ui-field" value="${escapeHtml(monthVal)}" aria-label="다녀온 연월">`
      : `<input id="qv-date" type="date" class="ui-field" value="${escapeHtml(draft.date)}">`;
    return `<section id="qv-date-section" class="ui-part">
      <div class="qv-date-head">
        <label for="${monthMode ? 'qv-date-month' : 'qv-date'}">다녀온 날</label>
        <div class="spirit-seg qv-date-seg" role="group" aria-label="날짜 입력 방식">
          <button type="button" data-on-click="visitMap.setQuickDateMode" data-mode="day" aria-pressed="${pressedHtml(!monthMode)}">날짜</button>
          <button type="button" data-on-click="visitMap.setQuickDateMode" data-mode="month" aria-pressed="${pressedHtml(monthMode)}">연·월만</button>
        </div>
      </div>
      ${inputHtml}
    </section>`;
  }

  const SIGNALS = Object.freeze([['revisit', 'repeat', '또 가고 싶다'], ['recommend', 'thumb', '추천한다'], ['wishlist', 'heart', '찜']]);

  function moreHtml() {
    const tagsHtml = T.TravelPlaces.PLACE_TAGS.map(tag => `<button type="button" class="spirit-chip" data-on-click="visitMap.toggleQuickTag" data-tag-id="${escapeHtml(tag.id)}" aria-pressed="${pressedHtml(draft.tags.includes(tag.id))}">${T.TravelSpirit.tagIconHtml(tag.id)}${escapeHtml(tag.label)}</button>`).join('');
    const companionsHtml = T.TravelPlaces.COMPANION_OPTIONS.map(value => `<button type="button" class="spirit-chip" data-on-click="visitMap.selectQuickCompanion" data-value="${escapeHtml(value)}" aria-pressed="${pressedHtml(draft.companion === value)}">${escapeHtml(value)}</button>`).join('');
    const moodsHtml = T.TravelPlaces.MOOD_OPTIONS.map(value => `<button type="button" class="spirit-chip" data-on-click="visitMap.selectQuickMood" data-value="${escapeHtml(value)}" aria-pressed="${pressedHtml(draft.mood === value)}">${escapeHtml(value)}</button>`).join('');
    const tripsHtml = State.trips.filter(trip => trip.isSample !== true && trip.legacyExampleRetired !== true).map(trip => `<option value="${escapeHtml(trip.id)}"${draft.tripId === trip.id ? ' selected' : ''}>${escapeHtml(trip.title || trip.id)}</option>`).join('');
    return `<details class="ui-more"><summary>${iconHtml('plus')}분위기 · 동행 · 기분 · 여행 · 사진</summary>
      <h4>이곳의 분위기</h4><div class="vm-chip-grid">${tagsHtml}</div>
      <h4>누구와</h4><div class="vm-chip-grid">${companionsHtml}</div>
      <h4>기분</h4><div class="vm-chip-grid">${moodsHtml}</div>
      <label for="qv-trip-select">함께 묶을 여행</label><select id="qv-trip-select" class="ui-field"><option value="">묶지 않음</option>${tripsHtml}</select>
      <h4>사진</h4><div id="qv-photo">${photoHtml()}</div>
    </details>`;
  }

  const photoHtml = () => draft.photo
    ? `<img src="${escapeHtml(draft.photo)}" alt="선택한 방문 사진" class="vm-visit-photo"><button type="button" data-on-click="visitMap.clearQuickPhoto" class="ui-btn">사진 빼기</button>`
    : '<input id="qv-photo-input" type="file" accept="image/*" class="ui-field" data-on-change="visitMap.handleQuickPhoto" aria-label="방문 사진 선택">';

  function ongoingTrip() {
    const adapter = T.TripAdapter;
    const trips = (typeof State !== 'undefined' && Array.isArray(State.trips)) ? State.trips : [];
    return trips.find(trip => trip && trip.isSample !== true && trip.legacyExampleRetired !== true && (adapter?.resolveTripStage ? adapter.resolveTripStage(trip) : trip.status) === 'ongoing') || null;
  }

  function updateMatchHint() {
    const el = $('qv-match-hint');
    if (!el) return;
    const reg = draft.regionId ? T.TravelPlaces.getRegionById(draft.regionId, placeState()) : null;
    if (!reg) {
      el.textContent = '';
      return;
    }
    const loc = reg.countryCode === 'KR'
      ? (reg.sidoShortName ? `${reg.sidoShortName} · ${reg.name}` : reg.name)
      : `${reg.countryName} · ${reg.name}`;
    const trip = draft.tripId && typeof State !== 'undefined' ? State.trips.find(t => t.id === draft.tripId) : null;
    el.textContent = `저장 위치: 내 방문 지도(${loc}) + 여행 레벨 XP${trip ? ` + '${trip.title || '여행'}' 연결` : ''}`;
  }

  function render() {
    ensureModal();
    const catalog = T.TravelPlaces.buildCatalog(placeState()), region = catalog.byId.get(draft.regionId);
    const liveTrip = ongoingTrip();
    const liveChipHtml = liveTrip
      ? `<button type="button" id="qv-link-ongoing-btn" class="qv-trip-link-btn" data-on-click="visitMap.toggleQuickOngoingTrip" data-trip-id="${escapeHtml(liveTrip.id)}" aria-pressed="${pressedHtml(draft.tripId === liveTrip.id)}">${iconHtml('suitcase')}<span>진행 중 여행 '${escapeHtml(liveTrip.title || '내 여행')}'과 함께 묶기</span></button>`
      : '';
    const signalsHtml = SIGNALS.map(([id, icon, label]) => `<button type="button" id="qv-sig-${escapeHtml(id)}" class="vm-signal-btn" data-on-click="visitMap.toggleQuickSignal" data-signal="${escapeHtml(id)}" aria-pressed="${pressedHtml(draft[id])}">${iconHtml(icon)}${escapeHtml(label)}</button>`).join('');
    $('quick-visit-modal-title').textContent = draft.visitId ? '발자국 고치기' : '발자국 남기기';
    $('quick-visit-modal-body').innerHTML = `${region ? pickedHtml(region) : pickerHtml(catalog)}
      ${liveChipHtml}
      <section class="ui-part"><label for="qv-one-line">기억에 남은 한 줄</label><input id="qv-one-line" type="text" class="ui-field" value="${escapeHtml(draft.oneLine)}" placeholder="예: 해변이 고요하고 바람이 좋았다"></section>
      ${dateFieldHtml()}
      <div class="vm-signal-row" role="group" aria-label="이곳에 남긴 마음">${signalsHtml}</div>
      ${moreHtml()}`;
    renderSubmit();
    updateMatchHint();
  }

  function renderSubmit() {
    const button = $('qv-submit-btn');
    if (button) {
      button.disabled = draft.saving;
      button.textContent = draft.saving ? '저장하는 중' : draft.visitId ? '고친 발자국 저장' : '발자국 남기고 지도에 채우기';
    }
    const essayBtn = $('qv-save-essay-btn');
    if (essayBtn) essayBtn.disabled = draft.saving;
  }

  const mark = (selector, test) => document.querySelectorAll(`#quick-visit-modal-body ${selector}`).forEach(button => button.setAttribute('aria-pressed', pressedHtml(test(button.dataset))));

  // ── 고르고 적기 ──
  function capture() {
    if ($('qv-date-month')?.value) {
      draft.datePrecision = 'month';
      draft.date = `${$('qv-date-month').value}-01`;
    } else if ($('qv-date')) {
      draft.datePrecision = 'day';
      draft.date = $('qv-date').value || draft.date;
    }
    if ($('qv-one-line')) draft.oneLine = $('qv-one-line').value;
    if ($('qv-spot-name')) draft.spotName = $('qv-spot-name').value;
    if ($('qv-trip-select')) draft.tripId = $('qv-trip-select').value;
  }

  function updateGpsBtnState() {
    const btn = $('qv-gps-btn');
    if (!btn) return;
    btn.disabled = draft.locating;
    btn.innerHTML = `${iconHtml('target')}${escapeHtml(draft.locating ? '위치 확인 중' : '지금 여기(GPS)')}`;
  }

  function updateParsedSlot() {
    const slot = $('qv-parsed-slot');
    if (slot) slot.innerHTML = parsedSlotHtml();
  }

  function search(value) {
    draft.query = String(value || '');
    clearInvalid();
    showFeedback('');
    const parsed = T.PlaceLocator?.parseGoogleMapsInput?.(draft.query) || null;
    draft.parsedInput = parsed && parsed.kind !== 'none' ? parsed : null;
    updateParsedSlot();
    const list = $('qv-search-results');
    if (list) list.innerHTML = resultsHtml();
    if (draft.parsedInput?.kind === 'short_url' && draft.parsedInput.sourceUrl && draft.parsedInput.sourceUrl !== draft.lastAutoResolvedUrl && !draft.resolvingLink) {
      draft.lastAutoResolvedUrl = draft.parsedInput.sourceUrl;
      resolveShortLink();
    }
  }

  function applyResolvedPlace({ coords = null, spotName = '', query = '' }, source = 'google_maps') {
    capture();
    let matchedRegion = null;
    if (coords) {
      const hit = locateByCoords(coords.lat, coords.lng);
      if (hit?.region) matchedRegion = hit.region;
    }
    if (!matchedRegion && (spotName || query)) {
      const hits = T.TravelPlaces.searchRegions(spotName || query, { placeState: placeState(), limit: 5 });
      if (hits.length) matchedRegion = hits[0];
    }
    if (!matchedRegion) {
      showFeedback('위치에서 가까운 지역을 찾지 못했습니다. 목록에서 지역을 직접 선택해 주세요.');
      if (coords) {
        draft.coords = { lat: Number(coords.lat), lng: Number(coords.lng) };
        draft.locationSource = source;
      }
      if (spotName) draft.spotName = spotName;
      return false;
    }
    takeRegion(matchedRegion.id);
    if (coords) {
      draft.coords = { lat: Math.round(Number(coords.lat) * 100000) / 100000, lng: Math.round(Number(coords.lng) * 100000) / 100000 };
      draft.locationSource = source;
    }
    if (spotName) draft.spotName = String(spotName).trim().slice(0, 80);
    render();
    showFeedback('');
    notify(`${matchedRegion.name} 위치를 불러왔습니다.`);
    $('qv-one-line')?.focus();
    return true;
  }

  async function resolveShortLink() {
    const p = draft.parsedInput;
    if (!p || p.kind !== 'short_url' || draft.resolvingLink) return false;
    draft.resolvingLink = true;
    updateParsedSlot();
    showFeedback('구글 지도 단축 링크의 위치를 확인하고 있습니다.');
    try {
      const res = await fetch('/api/resolve-map-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: p.sourceUrl })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || '단축 링크를 해석하지 못했습니다.');
      }
      draft.resolvingLink = false;
      draft.parsedInput = { kind: 'url', coords: data.coords || null, spotName: data.spotName || '', query: data.query || '', sourceUrl: data.resolvedUrl || p.sourceUrl, needsResolve: false };
      return applyResolvedPlace(draft.parsedInput, 'google_maps');
    } catch (_) {
      draft.resolvingLink = false;
      updateParsedSlot();
      showFeedback('단축 링크를 풀지 못했습니다. 구글 지도에서 장소를 길게 눌러 좌표를 복사해 붙여 넣어 보세요.');
      return false;
    }
  }

  function locateGps() {
    if (draft.locating) return false;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showFeedback('이 기기에서는 GPS 위치 확인을 지원하지 않습니다.');
      notify('GPS 위치 확인을 지원하지 않습니다.');
      return false;
    }
    draft.locating = true;
    updateGpsBtnState();
    showFeedback('현재 위치를 확인하고 있습니다.');
    navigator.geolocation.getCurrentPosition(pos => {
      draft.locating = false;
      updateGpsBtnState();
      const lat = Number(pos.coords?.latitude), lng = Number(pos.coords?.longitude);
      const hit = locateByCoords(lat, lng);
      if (!hit?.region) {
        showFeedback('현재 위치 근처의 등록 지역을 찾지 못했습니다. 검색하거나 지도에서 골라 주세요.');
        return;
      }
      capture();
      takeRegion(hit.region.id);
      draft.coords = { lat: Math.round(lat * 100000) / 100000, lng: Math.round(lng * 100000) / 100000 };
      draft.locationSource = 'gps';
      render();
      showFeedback('');
      notify(`현재 위치: ${hit.region.name} 자동 선택`);
      $('qv-one-line')?.focus();
    }, err => {
      draft.locating = false;
      updateGpsBtnState();
      const msg = err?.code === 1
        ? '위치 권한이 거부되었습니다. 브라우저 설정에서 허용하거나 지역을 검색해 주세요.'
        : '현재 위치를 가져오지 못했습니다. 잠시 후 다시 시도하거나 검색해 주세요.';
      showFeedback(msg);
      notify(msg);
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    return true;
  }

  function selectRegion(regionId) {
    capture();
    clearInvalid();
    showFeedback('');
    if (!takeRegion(regionId)) return;
    render();
    $('qv-one-line').focus();
  }

  function clearRegion() {
    capture();
    clearInvalid();
    showFeedback('');
    draft.regionId = '';
    draft.coords = null;
    draft.spotName = '';
    draft.locationSource = 'manual';
    render();
    $('qv-region-search').focus();
  }

  function pickFromMap() {
    capture();
    draft.picking = true;
    root.closeModal(MODAL_ID, true);
    T.VisitMapUI.pick(regionId => {
      draft.picking = false;
      root.openModal(MODAL_ID);
      if (regionId) selectRegion(regionId);
    });
  }

  async function addRegion() {
    const name = String($('qv-custom-name').value || '').trim(), parentId = $('qv-custom-parent').value;
    if (!name) { notify('추가할 지역 이름을 입력해 주세요.'); return false; }
    try {
      let created = null;
      await T.PlaceStore.mutate(state => {
        const result = T.TravelPlaces.createCustomRegion(state, { name, parentId });
        created = result.region;
        return result.state;
      });
      T.VisitMapUI.refreshAllViews();
      selectRegion(created.id);
      notify(`'${created.name}' 지역을 추가해 골랐습니다.`);
      return true;
    } catch (error) {
      notify(`지역을 추가하지 못했습니다. ${error?.message || ''}`);
      return false;
    }
  }

  function setDateMode(mode) {
    capture();
    draft.datePrecision = mode === 'month' ? 'month' : 'day';
    const sec = $('qv-date-section');
    if (sec) sec.outerHTML = dateFieldHtml();
  }

  function toggleSignal(signal) {
    draft[signal] = !draft[signal];
    mark('[data-signal]', data => draft[data.signal]);
  }

  function toggleTag(tagId) {
    draft.tags = draft.tags.includes(tagId) ? draft.tags.filter(id => id !== tagId) : [...draft.tags, tagId];
    mark('[data-tag-id]', data => draft.tags.includes(data.tagId));
  }

  function choose(field, element) {
    draft[field] = draft[field] === element.dataset.value ? '' : element.dataset.value;
    for (const button of element.parentElement.children) button.setAttribute('aria-pressed', pressedHtml(draft[field] === button.dataset.value));
  }

  function setPhoto(photo) {
    draft.photo = photo;
    $('qv-photo').innerHTML = photoHtml();
  }

  async function readPhoto(file) {
    if (!file) return false;
    try {
      const packed = await T.PhotoCompression.compress(file, { preset: 'photo', maxDimension: 720 });
      setPhoto(await T.PhotoCompression.toDataUrl(packed.source));
      return true;
    } catch (error) {
      notify(`사진을 불러오지 못했습니다. ${error?.message || ''}`);
      return false;
    }
  }

  // ── 저장하고 닫기 ──
  function write(state, out) {
    const domain = T.TravelPlaces;
    const fields = {
      date: draft.date,
      datePrecision: draft.datePrecision,
      oneLine: draft.oneLine,
      spotName: draft.spotName,
      coords: draft.coords,
      locationSource: draft.locationSource,
      photo: draft.photo,
      revisit: draft.revisit,
      recommend: draft.recommend,
      companion: draft.companion,
      mood: draft.mood,
      tripId: draft.tripId
    };
    if (!draft.visitId) {
      const res = domain.createVisit(state, { ...fields, regionId: draft.regionId, wishlist: draft.wishlist, tags: draft.tags });
      if (out) out.visit = res.visit;
      return res.state;
    }
    if (out) out.visit = { id: draft.visitId, regionId: draft.regionId };
    const next = domain.setRegionTags(domain.updateVisit(state, draft.visitId, fields), draft.regionId, draft.tags);
    return domain.toggleWishlist(next, draft.regionId, { desired: draft.wishlist }).state;
  }

  async function save({ openEssay = false } = {}) {
    if (draft.saving) return false;
    capture();
    if (!draft.regionId) {
      if (draft.parsedInput && draft.parsedInput.kind !== 'none' && draft.parsedInput.kind !== 'short_url') {
        if (!applyResolvedPlace(draft.parsedInput, 'google_maps')) return false;
      }
    }
    if (!draft.regionId) {
      const searchVal = String($('qv-region-search')?.value || draft.query || '').trim();
      const customVal = String($('qv-custom-name')?.value || '').trim();
      if (searchVal) {
        const hits = T.TravelPlaces.searchRegions(searchVal, { placeState: placeState(), limit: 10 });
        const low = searchVal.toLowerCase();
        const nameExact = hits.filter(r => r.name.toLowerCase() === low || String(r.rawName || '').toLowerCase() === low);
        const exact = nameExact.length ? nameExact : hits.filter(r => String(r.shortName || '').toLowerCase() === low);
        const picked = exact.length === 1 ? exact[0] : (hits.length === 1 ? hits[0] : null);
        if (picked) {
          takeRegion(picked.id);
        } else {
          return refuse('qv-region-search', '목록에서 다녀온 지역을 선택해 주세요.');
        }
      } else if (customVal) {
        return refuse('qv-custom-name', '직접 추가 버튼을 먼저 눌러 지역을 등록해 주세요.');
      } else {
        return refuse('qv-region-search', '다녀온 지역을 먼저 골라 주세요.');
      }
    }
    clearInvalid();
    showFeedback('');
    const savedRegion = T.TravelPlaces.getRegionById(draft.regionId, placeState());
    const savedLine = draft.oneLine.trim();
    const name = savedRegion?.name || draft.regionId;
    const out = { visit: null };
    const wasEmpty = placeState().visits.filter(v => !v?.isSample).length === 0;
    draft.saving = true;
    renderSubmit();
    try {
      await T.PlaceStore.mutate(state => write(state, out));
      root.closeModal(MODAL_ID, true);
      T.UsageTelemetry?.recordEvent?.(wasEmpty ? 'first_region_recorded' : 'visit_recorded');
      T.VisitMapUI.refreshAllViews();
      T.VisitMapUI.onQuickSaved?.({ region: savedRegion, oneLine: savedLine });
      notify(`${name} 발자국을 방문 지도에 남겼습니다.`, { mark: 'check' });
      if (openEssay && out.visit?.id && T.EssayEditorUI?.openFromVisit) {
        T.EssayEditorUI.openFromVisit(out.visit.id, out.visit.regionId || draft.regionId);
      }
      return true;
    } catch (error) {
      notify(`저장하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      draft.saving = false;
      renderSubmit();
    }
  }

  function open(options = {}) {
    reset(options);
    render();
    clearInvalid();
    showFeedback('');
    root.openModal(MODAL_ID);
  }

  function isDirty() {
    if (!isOpen()) return false;
    capture();
    return Boolean(draft.oneLine.trim() || draft.photo || draft.spotName.trim());
  }

  const DRAFT_FIELDS = Object.freeze(['regionId', 'date', 'datePrecision', 'oneLine', 'spotName', 'coords', 'locationSource', 'revisit', 'recommend', 'wishlist', 'tags', 'companion', 'mood', 'tripId']);
  T.DraftRecovery.define('visit', { modal: MODAL_ID, label: '방문 기록', active: () => draft.picking,
    read: () => {
      capture();
      if (!String(draft.oneLine || '').trim() && !String(draft.spotName || '').trim()) return null;
      return { visitId: draft.visitId, fields: Object.fromEntries(DRAFT_FIELDS.map(key => [key, draft[key]])), photoCount: draft.photo ? 1 : 0, text: draft.oneLine || draft.spotName };
    },
    restore: data => {
      const exists = placeState().visits.some(visit => visit.id === data.visitId && visit.isSample !== true);
      open(exists ? { visitId: data.visitId } : { regionId: data.fields.regionId });
      for (const key of DRAFT_FIELDS) if (key in data.fields) draft[key] = data.fields[key];
      render();
      return true;
    } });
  T.ModalRules.define(MODAL_ID, {
    busy: () => draft.saving && '방문 기록 저장을 마친 뒤 닫아 주세요.',
    dirty: () => isDirty()
  });

  T.UiActions.define('visitMap', {
    openQuick: () => open(),
    closeQuick: () => root.closeModal(MODAL_ID, !draft.saving && !isDirty()),
    pickQuickFromMap: () => pickFromMap(),
    locateQuickGps: () => locateGps(),
    applyParsedMapInput: () => draft.parsedInput && applyResolvedPlace(draft.parsedInput, 'google_maps'),
    resolveQuickMapLink: () => resolveShortLink(),
    searchQuickRegion: el => search(el.value),
    spotNameInput: el => { draft.spotName = el.value; },
    clearQuickCoords: () => { draft.coords = null; draft.locationSource = 'manual'; render(); },
    setQuickDateMode: el => setDateMode(el.dataset.mode),
    clearQuickFeedback: () => { clearInvalid(); showFeedback(''); },
    selectQuickRegion: el => selectRegion(el.dataset.regionId),
    clearQuickRegion: () => clearRegion(),
    addQuickCustomRegion: () => addRegion(),
    toggleQuickSignal: el => toggleSignal(el.dataset.signal),
    toggleQuickOngoingTrip: el => {
      const id = el.dataset.tripId || '';
      draft.tripId = draft.tripId === id ? '' : id;
      el.setAttribute('aria-pressed', pressedHtml(draft.tripId === id));
      if ($('qv-trip-select')) $('qv-trip-select').value = draft.tripId;
      updateMatchHint();
    },
    toggleQuickTag: el => toggleTag(el.dataset.tagId),
    selectQuickCompanion: el => choose('companion', el),
    selectQuickMood: el => choose('mood', el),
    handleQuickPhoto: el => readPhoto(el.files?.[0]),
    clearQuickPhoto: () => setPhoto(''),
    saveQuickVisit: () => save(),
    saveQuickAndEssay: () => save({ openEssay: true })
  });

  T.QuickVisitUI = Object.freeze({ draft, open });
})(typeof window !== 'undefined' ? window : globalThis);
