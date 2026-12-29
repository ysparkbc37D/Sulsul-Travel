/* 10초 방문 기록 창 (v2.6.4, v3.0.1에 visit-map-ui.js에서 나눔. SulsulTravel.QuickVisitUI).
 * 지역을 고르고 한 줄만 남기면 저장된다. 처음 쓰는 사람도 다섯 번 안에 눌러 끝낸다.
 * - 지도에서 고르기는 VisitMapUI.pick이 맡는다. 고르는 동안 창은 닫히지만 쓰던 글은 그대로 두고, 고르지 않고 돌아와도 이어 쓴다.
 * - 단추를 누르거나 검색하는 동안 창을 다시 그리지 않는다. 다시 그리면 펼친 칸이 접히고 한글 조합이 끊긴다(실록 206호). */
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
  const blank = () => ({ visitId: '', regionId: '', query: '', date: T.TravelPlaces.localDateKey(), oneLine: '', revisit: false, recommend: false, wishlist: false, tags: [], companion: '', mood: '', tripId: '', photo: '' });
  const draft = { saving: false, picking: false };

  // 그 지역에 이미 고른 분위기와 찜을 가져온다.
  function takeRegion(regionId) {
    const region = regionId ? T.TravelPlaces.getRegionById(regionId, placeState()) : null;
    if (!region) return false;
    Object.assign(draft, { regionId: region.id, query: '', tags: [...(region.tags || [])], wishlist: placeState().wishlist.some(item => item.regionId === region.id && !item.isSample) });
    return true;
  }

  function reset({ regionId = '', visitId = '' } = {}) {
    const visit = visitId ? placeState().visits.find(item => item.id === visitId) : null;
    Object.assign(draft, blank(), { saving: false, picking: false });
    takeRegion(visit?.regionId || regionId);
    if (visit) Object.assign(draft, {
      visitId: visit.id, regionId: visit.regionId, date: visit.date || draft.date, oneLine: visit.oneLine || '', revisit: Boolean(visit.signals?.revisit), recommend: Boolean(visit.signals?.recommend),
      companion: visit.companion || '', mood: visit.mood || '', tripId: visit.tripId || '', photo: visit.photo || ''
    });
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
          <div><h3 id="quick-visit-modal-title">발자국 남기기</h3><p>다녀온 곳을 내 방문 지도에 채우고, 여행 레벨에 쌓아요</p></div>
          <button type="button" class="sheet-x" data-on-click="visitMap.closeQuick" aria-label="발자국 남기기 창 닫기">${iconHtml('close')}</button>
        </div>
        <div id="quick-visit-modal-body" class="sheet-scroll-body ui-stack"></div>
        <div class="sheet-sticky-actions"><p id="qv-match-hint" class="qv-match-hint" role="status" aria-live="polite"></p><p id="qv-feedback" class="sheet-feedback" role="status" aria-live="polite"></p><button type="button" id="qv-submit-btn" class="companion-button companion-primary" data-on-click="visitMap.saveQuickVisit"></button></div>
      </section>`;
    document.body.append(modal);
  }

  // ── 그리기 ──
  const regionChipHtml = (region, label) => `<button type="button" class="vm-chip" data-on-click="visitMap.selectQuickRegion" data-region-id="${escapeHtml(region.id)}">${escapeHtml(label)}</button>`;

  function resultsHtml() {
    const query = draft.query.trim();
    if (!query) return '';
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
    return `<section class="ui-part">
      <label for="qv-region-search">어디를 다녀오셨나요?</label>
      <div class="ui-line"><input id="qv-region-search" type="search" class="ui-field" data-on-input="visitMap.searchQuickRegion" value="${escapeHtml(draft.query)}" placeholder="시군구·도시·나라 (예: 강릉, 교토)"><button type="button" id="qv-pick-map-btn" data-on-click="visitMap.pickQuickFromMap" class="ui-btn">${iconHtml('map')}지도</button></div>
      <div id="qv-search-results" class="ui-rows">${resultsHtml()}</div>
      ${recentHtml ? `<h4>최근 기록한 곳</h4><div class="vm-chip-grid">${recentHtml}</div>` : ''}
      <h4>빠른 선택</h4><div id="qv-quick-chips" class="vm-chip-grid">${quickHtml}</div>
      <details class="ui-more"><summary>${iconHtml('plus')}목록에 없는 동네·장소 직접 추가</summary>
        <select id="qv-custom-parent" class="ui-field" aria-label="상위 국가 또는 시·도">${parentsHtml}</select>
        <div class="ui-line"><input id="qv-custom-name" type="text" class="ui-field" data-on-input="visitMap.clearQuickFeedback" placeholder="지역·동네·장소 이름" aria-label="새 지역 이름"><button type="button" id="qv-custom-add-btn" data-on-click="visitMap.addQuickCustomRegion" class="ui-btn">추가</button></div>
      </details>
    </section>`;
  }

  const pickedHtml = region => `<div id="qv-selected-region-pill" class="vm-place"><h4>${T.TravelSpirit.emblemHtml(region.flag)} ${escapeHtml(region.name)}</h4>${draft.visitId ? '' : '<button type="button" id="qv-change-region-btn" data-on-click="visitMap.clearQuickRegion" class="ui-btn">지역 바꾸기</button>'}<p>${escapeHtml(region.pathLabel)}</p></div>`;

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
      <section class="ui-part"><label for="qv-date">다녀온 날</label><input id="qv-date" type="date" class="ui-field" value="${escapeHtml(draft.date)}"></section>
      <div class="vm-signal-row" role="group" aria-label="이곳에 남긴 마음">${signalsHtml}</div>
      ${moreHtml()}`;
    renderSubmit();
    updateMatchHint();
  }

  function renderSubmit() {
    const button = $('qv-submit-btn');
    button.disabled = draft.saving;
    button.textContent = draft.saving ? '저장하는 중' : draft.visitId ? '고친 발자국 저장' : '발자국 남기고 지도에 채우기';
  }

  // 고른 단추의 표시만 바꾼다.
  const mark = (selector, test) => document.querySelectorAll(`#quick-visit-modal-body ${selector}`).forEach(button => button.setAttribute('aria-pressed', pressedHtml(test(button.dataset))));

  // ── 고르고 적기 ──
  function capture() {
    if ($('qv-date')) draft.date = $('qv-date').value || draft.date;
    if ($('qv-one-line')) draft.oneLine = $('qv-one-line').value;
    if ($('qv-trip-select')) draft.tripId = $('qv-trip-select').value;
  }

  function search(value) {
    draft.query = String(value || '');
    clearInvalid();
    showFeedback('');
    $('qv-search-results').innerHTML = resultsHtml();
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
  function write(state) {
    const domain = T.TravelPlaces, fields = { date: draft.date, oneLine: draft.oneLine, photo: draft.photo, revisit: draft.revisit, recommend: draft.recommend, companion: draft.companion, mood: draft.mood, tripId: draft.tripId };
    if (!draft.visitId) return domain.createVisit(state, { ...fields, regionId: draft.regionId, wishlist: draft.wishlist, tags: draft.tags }).state;
    const next = domain.setRegionTags(domain.updateVisit(state, draft.visitId, fields), draft.regionId, draft.tags);
    return domain.toggleWishlist(next, draft.regionId, { desired: draft.wishlist }).state;
  }

  async function save() {
    if (draft.saving) return false;
    capture();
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
    draft.saving = true;
    renderSubmit();
    try {
      await T.PlaceStore.mutate(write);
      root.closeModal(MODAL_ID, true);
      T.VisitMapUI.refreshAllViews();
      T.VisitMapUI.onQuickSaved?.({ region: savedRegion, oneLine: savedLine });
      notify(`${name} 발자국을 방문 지도에 남겼습니다.`, { mark: 'check' });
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
    return Boolean(draft.oneLine.trim() || draft.photo);
  }

  // 앱이 꺼졌을 때 되살릴 글(v2.8.2). 지도에서 지역을 고르는 동안은 창이 닫혀 있어도 쓰는 중이다.
  const DRAFT_FIELDS = Object.freeze(['regionId', 'date', 'oneLine', 'revisit', 'recommend', 'wishlist', 'tags', 'companion', 'mood', 'tripId']);
  T.DraftRecovery.define('visit', { modal: MODAL_ID, label: '방문 기록', active: () => draft.picking,
    read: () => {
      capture();
      if (!String(draft.oneLine || '').trim()) return null;
      return { visitId: draft.visitId, fields: Object.fromEntries(DRAFT_FIELDS.map(key => [key, draft[key]])), photoCount: draft.photo ? 1 : 0, text: draft.oneLine };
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
    closeQuick: () => root.closeModal(MODAL_ID, !draft.saving && !isDirty()), // 적은 것이 있으면 묻고, 없으면 바로 닫는다
    pickQuickFromMap: () => pickFromMap(),
    searchQuickRegion: el => search(el.value),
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
    saveQuickVisit: () => save()
  });

  T.QuickVisitUI = Object.freeze({ draft, open });
})(typeof window !== 'undefined' ? window : globalThis);
