/* 방문 지도 창 · 홈의 두 칸 카드 · 누적 통계의 방문 지역 (v2.6.4, v3.0.1에 다시 씀. SulsulTravel.VisitMapUI).
 * - 지도 카드는 visit-map-stage.js가 그리고, 10초 기록 창은 quick-visit-ui.js가 맡는다. 여기서는 무엇을 볼지 정하고 찜과 분위기를 저장한다.
 * - 완료한 여행에서 나온 방문과 직접 적은 기록을 합쳐 센다. 예시는 '예시'로 적고 세지 않는다.
 * - pick(done)은 지역을 고르러 온 지도다. 고른 지역의 id를, 고르지 않고 닫으면 빈 글자를 done에 넘긴다.
 * - 검색하는 동안 입력칸은 다시 만들지 않고 그 아래 목록만 바꾼다. 새로 만들면 한글 조합이 끊겨 '강'이 'ㄱ가강'이 된다(실록 206호).
 * - 불러올 때는 동작과 창 규칙만 등록하고 DOM/저장소를 건드리지 않는다(UI02 준수). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MAP_MODAL_ID = 'modal-visit-map';

  // 그림은 모두 여행정령 모듈이 그린다(v2.9.1). 이름을 모르면 빈 문자열이다.
  const iconHtml = name => ns().TravelSpirit.iconHtml(name);
  const emblemHtml = (flag, fallback) => ns().TravelSpirit.emblemHtml(flag, fallback);
  const tagIconHtml = tag => ns().TravelSpirit.tagIconHtml(tag);
  const visibilityIconHtml = id => ns().TravelSpirit.visibilityIconHtml(id);
  const stage = () => ns().VisitMapStage;
  const statusOf = entry => stage().statusOf(entry);
  const pressedHtml = on => on ? 'true' : 'false';

  const MACRO_REGIONS = Object.freeze([
    Object.freeze({ id: 'all', label: '전체' }),
    Object.freeze({ id: 'east_asia', label: '동아시아' }),
    Object.freeze({ id: 'southeast_asia', label: '동남아' }),
    Object.freeze({ id: 'europe', label: '유럽' }),
    Object.freeze({ id: 'americas', label: '미주' }),
    Object.freeze({ id: 'oceania', label: '대양주' }),
    Object.freeze({ id: 'south_central_asia', label: '중앙·남아시아' }),
    Object.freeze({ id: 'mideast_africa', label: '중동·아프리카' })
  ]);
  const LEVEL_LABEL = Object.freeze({ country: '국가', city: '시·도/도시', district: '시·군·구/장소' });
  const STATE_FILTERS = Object.freeze([['all', '전체'], ['visited', '방문'], ['wishlist', '찜'], ['none', '미방문']]);

  const ui = {
    tab: '',
    mapMode: 'svg',
    listOpen: false,
    selectedSidoId: null,
    selectedCountryCode: null,
    selectedRegionId: null,
    includeDerived: true,
    samplePreview: false,
    sidoChildFilter: 'all',
    sidoChildQuery: '',
    countryChildFilter: 'all',
    countryChildQuery: '',
    overseasMacro: 'all',
    overseasQuery: '',
    listFilter: 'all',
    listTagFilter: 'all',
    justSaved: null,
    hubJustSaved: null,
    mapBusy: false,
    mapFailed: false
  };
  let picked = null; // 지역을 고르러 온 동안 그 창이 기다리는 함수

  const notify = (msg, ms = 3000) => { if (typeof root.showToast === 'function') root.showToast(msg, ms); };

  function currentTrips() {
    if (typeof State !== 'undefined' && Array.isArray(State.trips)) return State.trips;
    if (Array.isArray(ns().State?.trips)) return ns().State.trips;
    return [];
  }

  function currentPlaceState() {
    const store = ns().PlaceStore;
    if (store && typeof store.getState === 'function') return store.getState();
    return ns().TravelPlaces ? ns().TravelPlaces.emptyState() : { schemaVersion: 1, customRegions: [], regionMeta: {}, visits: [], wishlist: [] };
  }

  function snapshot() {
    const domain = ns().TravelPlaces;
    return domain ? domain.resolveTimelineAndStats(currentPlaceState(), currentTrips(), { includeDerived: ui.includeDerived }) : null;
  }

  // 머리글 · 움직이는 본문 · 아래에 붙은 단추로 나눈다(v3.0.1).
  function ensureVisitMapModal() {
    if ($(MAP_MODAL_ID)) return;
    const modal = document.createElement('div');
    modal.id = MAP_MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="visitMap.close"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="visit-map-modal-title">
        <div class="sheet-sticky-header sheet-head">
          <h3 id="visit-map-modal-title">내 방문 지도</h3>
          <button type="button" class="sheet-x" data-on-click="visitMap.close" aria-label="방문 지도 창 닫기">${iconHtml('close')}</button>
        </div>
        <div id="visit-map-modal-body" class="sheet-scroll-body ui-stack"></div>
        <div id="visit-map-modal-actions" class="sheet-sticky-actions"></div>
      </section>`;
    document.body.append(modal);
  }

  // ── 1. 홈의 두 칸 카드 (#hub-visit-map-banner) ──
  let totals = null;
  const hubTotals = () => totals;
  const essaySummary = () => ns().TravelEssays && ns().EssayStore ? ns().TravelEssays.summarizeEssays(ns().EssayStore.getState()) : { total: 0, privateCount: 0, linkCount: 0, publicCount: 0 };
  const currentEssayState = () => ns().EssayStore?.getState?.() || null;
  const gravityOf = snap => ns().TravelGravity ? ns().TravelGravity.summarizeGravity(snap, currentEssayState()) : null;

  // 내 방문 지도 · 여행 에세이(v3.0.1) + 여행 취향 한 줄 · 오늘의 끌림(v3.0.8). 여기서 센 수를 상태 독(travel-level-ui.js)도 쓴다. 예시는 세지 않는다.
  function renderHubBanner() {
    const slot = $('hub-visit-map-banner'), snap = slot ? snapshot() : null;
    if (!snap) return null;
    totals = { visited: snap.counts.totalRegions, wished: snap.counts.wishlistCount, essays: essaySummary().total };
    const recentHtml = ui.hubJustSaved
      ? `<div class="hub-footprint-recent" role="status">${iconHtml('pin')}<span>방금 남긴 발자국 · <strong>${escapeHtml(ui.hubJustSaved.name)}</strong>${ui.hubJustSaved.oneLine ? ` · ${escapeHtml(ui.hubJustSaved.oneLine)}` : ''}</span><button type="button" class="ui-btn" data-on-click="visitMap.openFromHubRecent" data-region-id="${escapeHtml(ui.hubJustSaved.regionId)}">지도에서 보기</button></div>`
      : '';
    const gravity = gravityOf(snap);
    const today = gravity?.todayAttraction || null;
    const tasteLine = gravity?.tasteProfile?.line || '';
    const gravityHtml = gravity && (tasteLine || today)
      ? `<section class="hub-gravity-card" aria-label="여행 취향과 오늘의 끌림">
          <div class="hub-gravity-head">
            ${tasteLine ? `<p id="hub-taste-profile" class="hub-taste-line">${iconHtml('spark')}<span>${escapeHtml(tasteLine)}</span></p>` : '<span></span>'}
            <button type="button" id="btn-hub-open-gravity-map" class="ui-btn hub-gravity-open-btn" data-on-click="gravityMap.open">${iconHtml('orbit')}내 중력맵</button>
          </div>
          ${today ? `<button type="button" id="hub-today-attraction" class="hub-today-btn" data-on-click="visitMap.openTodayAttraction" data-region-id="${escapeHtml(today.regionId)}"><span class="hub-today-main"><small>오늘의 끌림</small><strong>${emblemHtml(today.flag, 'globe')} ${escapeHtml(today.name)}</strong><span>${escapeHtml(today.reasonLine)}</span></span>${iconHtml('next')}</button>` : ''}
        </section>`
      : '';
    slot.innerHTML = `<section class="hub-bento" aria-label="방문 지도와 에세이">
      <button type="button" id="btn-hub-open-visit-map" data-on-click="visitMap.open" class="hub-bento-card">${iconHtml('map')}<strong>내 방문 지도</strong><small>방문 ${Number(totals.visited)}곳 · 찜 ${Number(totals.wished)}곳</small></button>
      <button type="button" id="btn-hub-open-essays" data-on-click="essay.open" class="hub-bento-card">${iconHtml('notebook')}<strong>여행 에세이</strong><small>에세이 ${Number(totals.essays)}편</small></button>
    </section>${recentHtml}${gravityHtml}`;
    return snap;
  }

  // 기록이 바뀐 뒤 홈의 수를 모두 다시 쓴다.
  function refreshHub() {
    renderHubBanner();
    ns().TravelLevelUI?.renderBadge?.();
  }

  // ── 2. 지도 카드 ──
  const mapView = snap => ({ snap, tab: ui.tab, sidoId: ui.selectedSidoId, countryCode: ui.selectedCountryCode, macro: ui.overseasMacro, failed: ui.mapFailed, mapMode: ui.mapMode });
  const cardHtml = snap => stage().cardHtml(mapView(snap));
  const mapCard = () => $(MAP_MODAL_ID)?.querySelector('.vm-map-stage');

  function syncLeafletMount(snap) {
    if (ui.mapMode !== 'leaflet' || ui.selectedRegionId || ui.listOpen) {
      ns().VisitLeafletMap?.destroy?.();
      return;
    }
    const card = mapCard();
    if (!card || !snap) return;
    ns().VisitLeafletMap?.mount?.(card, {
      snap,
      tab: ui.tab,
      sidoId: ui.selectedSidoId,
      countryCode: ui.selectedCountryCode,
      globeView: stage().globeView?.(),
      picked: Boolean(picked)
    });
  }

  // 경계선이 도착하면 지도 자리만 바꾼다. 창 전체를 다시 그리면 그 사이 적던 장소 이름과 검색어의 초점이 사라진다.
  function redrawMapStage() {
    const card = mapCard(), snap = card ? snapshot() : null;
    if (!snap) return;
    stage().redraw(card, mapView(snap));
    syncLeafletMount(snap);
  }

  function ensureMapPaths() {
    if (ui.mapMode === 'leaflet') return;
    const loader = stage().loaderOf(ui.tab, ui.selectedCountryCode);
    if (loader.ready() || ui.mapFailed) return;
    loader.load().then(() => { ui.mapFailed = false; }, () => { ui.mapFailed = true; }).then(redrawMapStage);
  }

  function retryMap() {
    ui.mapFailed = false;
    redrawMapStage();
    ensureMapPaths();
  }

  // 핀과 여행정령의 자리는 카드 크기를 알아야 정해진다. 창이 열리거나 화면을 돌릴 때마다 다시 맞춘다.
  let sizeWatch = null;
  function watchMapCard() {
    sizeWatch?.disconnect();
    const card = mapCard();
    if (!card) return;
    sizeWatch ||= new ResizeObserver(entries => entries.forEach(entry => stage().settle(entry.target)));
    sizeWatch.observe(card);
  }

  // ── 3. 지역 이름으로 고르기 ──
  const chipHtml = (region, state, extraHtml = '') => `<button type="button" class="vm-chip" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(region.id)}" data-state="${escapeHtml(state)}">${escapeHtml(region.name)}${extraHtml}</button>`;
  const markHtml = entry => entry?.visited ? `<b>${Number(entry.visitCount)}</b>` : entry?.wishlisted ? iconHtml('heart') : '';
  const emptyHtml = text => `<p class="ui-none">${escapeHtml(text)}</p>`;

  function nationalPlacesHtml(snap) {
    const chipsHtml = snap.sidoProgress.map(item => `<button type="button" class="vm-chip" data-on-click="visitMap.selectSido" data-sido-id="${escapeHtml(item.sidoId)}" data-state="${escapeHtml(item.status)}">${escapeHtml(item.shortName)} <b>${Number(item.visitedSigunguCount)}/${Number(item.totalSigunguCount)}</b>${item.wishlistCount > 0 && item.status !== 'visited' ? iconHtml('heart') : ''}</button>`).join('');
    return `<section class="ui-part"><h4>시·도 바로가기</h4><div class="vm-chip-grid">${chipsHtml}</div></section>`;
  }

  const sidoOf = () => ns().KoreaMapData.sidos.find(item => item.id === ui.selectedSidoId) || ns().KoreaMapData.sidos[0];

  function sidoBarHtml(snap) {
    const sido = sidoOf(), progress = snap.sidoProgress.find(item => item.sidoId === sido.id);
    return `<div class="vm-place-bar">
      <button type="button" id="vm-back-national" class="ui-btn" data-on-click="visitMap.backToNational">${iconHtml('back')}전국</button>
      <p><strong>${escapeHtml(sido.name)}</strong><small>방문 시군구 ${Number(progress?.visitedSigunguCount || 0)} / ${Number(progress?.totalSigunguCount || 0)}</small></p>
      <button type="button" class="ui-btn" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(sido.id)}">시·도 기록</button>
    </div>`;
  }

  function sidoChipsHtml(snap) {
    const sido = sidoOf(), query = ui.sidoChildQuery.trim().toLowerCase();
    const children = [
      ...ns().KoreaMapData.sigungus.filter(item => item.sidoId === sido.id).map(item => snap.catalog.byId.get(item.id)).filter(Boolean),
      ...snap.catalog.all.filter(region => region.isCustom && region.sidoId === sido.id && region.isSample !== true)
    ];
    const chipsHtml = children.filter(region => {
      if (ui.sidoChildFilter !== 'all' && statusOf(snap.regionStates.get(region.id)) !== ui.sidoChildFilter) return false;
      return !query || region.name.toLowerCase().includes(query) || String(region.shortName || '').toLowerCase().includes(query);
    }).map(region => {
      const entry = snap.regionStates.get(region.id);
      return chipHtml(region, statusOf(entry), markHtml(entry));
    }).join('');
    return chipsHtml || emptyHtml('조건에 맞는 지역이 없습니다.');
  }

  function sidoPlacesHtml(snap) {
    const sido = sidoOf(), progress = snap.sidoProgress.find(item => item.sidoId === sido.id);
    const filtersHtml = STATE_FILTERS.map(([id, label]) => `<button type="button" data-on-click="visitMap.setSidoFilter" data-filter="${escapeHtml(id)}" aria-pressed="${pressedHtml(ui.sidoChildFilter === id)}">${escapeHtml(label)}</button>`).join('');
    const directHtml = progress?.hasSidoDirectVisit ? `<p class="ui-note">완료한 여행에서 <strong>${escapeHtml(sido.name)}</strong> 전체 방문이 나왔습니다. 시·군·구를 누르면 기록을 더할 수 있습니다.</p>` : '';
    return `<section class="ui-part">
      <h4>시·군·구</h4>${directHtml}
      <div class="spirit-seg" role="group" aria-label="시·군·구 골라 보기">${filtersHtml}</div>
      <input id="vm-sido-child-search" type="search" class="ui-field" data-on-input="visitMap.searchSidoChild" value="${escapeHtml(ui.sidoChildQuery)}" placeholder="${escapeHtml(sido.shortName)} 시·군·구 이름 찾기" aria-label="시군구 검색">
      <div id="vm-sido-results" class="vm-chip-grid">${sidoChipsHtml(snap)}</div>
      <details class="ui-more"><summary>${iconHtml('plus')}동네·장소 직접 추가</summary>
        <div class="ui-line"><input id="vm-custom-region-name" type="text" class="ui-field" placeholder="예: 주문진, 성산일출봉" aria-label="새 동네나 장소 이름"><button type="button" id="vm-custom-region-add" class="ui-btn" data-on-click="visitMap.addCustomUnderParent">추가</button></div>
      </details>
    </section>`;
  }

  // 권역은 지도와 아래 나라 목록을 함께 바꾼다.
  function macroChipsHtml() {
    const chipsHtml = MACRO_REGIONS.map(macro => `<button type="button" class="spirit-chip" data-on-click="visitMap.setOverseasMacro" data-macro="${escapeHtml(macro.id)}" aria-pressed="${pressedHtml(ui.overseasMacro === macro.id)}">${escapeHtml(macro.label)}</button>`).join('');
    return `<div class="ui-scroller" role="group" aria-label="지역 골라 보기">${chipsHtml}</div>`;
  }

  function countryCardHtml(snap, country, query) {
    const entry = snap.regionStates.get(country.id), cities = snap.catalog.all.filter(region => region.parentId === country.id);
    const visitedCities = cities.filter(city => snap.regionStates.get(city.id)?.visited).length;
    const shown = query ? cities.filter(city => city.name.toLowerCase().includes(query) || snap.regionStates.has(city.id)) : cities.slice(0, 8);
    const citiesHtml = shown.map(city => { const own = snap.regionStates.get(city.id); return chipHtml(city, statusOf(own), markHtml(own)); }).join('');
    const nameHtml = escapeHtml(country.name);
    return `<article class="vm-country">
      <div class="ui-line">
        <button type="button" class="vm-country-name" data-on-click="visitMap.selectCountry" data-country-code="${escapeHtml(country.countryCode)}">${emblemHtml(country.flag, 'globe')}<strong>${nameHtml}</strong>${visitedCities ? `<small>도시 ${Number(visitedCities)}곳</small>` : ''}</button>
        <button type="button" class="ui-icon-btn" data-on-click="visitMap.toggleWishlist" data-region-id="${escapeHtml(country.id)}" aria-pressed="${pressedHtml(entry?.wishlisted)}" aria-label="${nameHtml} 찜하기">${iconHtml('heart')}</button>
        <button type="button" class="ui-icon-btn" data-on-click="visitMap.openQuickForRegion" data-region-id="${escapeHtml(country.id)}" aria-label="${nameHtml} 발자국 남기기">${iconHtml('pencil')}</button>
      </div>
      ${citiesHtml ? `<div class="vm-chip-grid">${citiesHtml}</div>` : ''}
    </article>`;
  }

  function countryListHtml(snap) {
    const query = ui.overseasQuery.trim().toLowerCase(), has = text => String(text).toLowerCase().includes(query);
    const states = stage().countryStates(snap), score = country => { const own = states.get(country.countryCode); return (own?.visited ? 2 : 0) + (own?.wishlisted ? 1 : 0); };
    const cardsHtml = snap.catalog.all.filter(region => region.level === 'country' && region.countryCode !== 'KR')
      .filter(country => (ui.overseasMacro === 'all' || country.macroRegion === ui.overseasMacro) &&
        (!query || has(country.name) || (country.aliases || []).some(has) || snap.catalog.all.some(region => region.level === 'city' && region.parentId === country.id && has(region.name))))
      .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name, 'ko'))
      .slice(0, query ? 60 : (ui.overseasMacro === 'all' ? 50 : 100)).map(country => countryCardHtml(snap, country, query)).join('');
    return cardsHtml || emptyHtml('검색 결과에 맞는 나라가 없습니다.');
  }

  function countryBarHtml(snap) {
    const code = ui.selectedCountryCode, country = snap.catalog.byId.get(`country:${code}`);
    const ws = ns().WorldSubregionsData, subInfo = ws?.countryOf?.(code);
    const prog = snap.countrySubregionProgress?.get?.(code);
    const cityCount = snap.catalog.all.filter(r => r.level === 'city' && r.countryCode === code).length;
    const subText = prog ? `방문 ${prog.unitLabel} ${prog.visitedCount} / ${prog.totalCount}` : cityCount ? `${country?.name || code} 도시 ${cityCount}곳` : '국가 기록 · 도시 직접 추가 가능';
    const actionBtnHtml = picked
      ? `<button type="button" class="ui-btn" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(`country:${code}`)}">이 나라 고르기</button>`
      : `<button type="button" class="ui-btn" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(`country:${code}`)}">국가 기록</button>`;
    return `<div class="vm-place-bar">
      <button type="button" id="vm-back-world" class="ui-btn" data-on-click="visitMap.backToWorld">${iconHtml('back')}세계</button>
      <p><strong>${emblemHtml(country?.flag, 'globe')} ${escapeHtml(subInfo?.name || country?.name || code)}</strong><small>${escapeHtml(subText)}</small></p>
      ${actionBtnHtml}
    </div>`;
  }

  function countryChildChipsHtml(snap) {
    const code = ui.selectedCountryCode, query = ui.countryChildQuery.trim().toLowerCase();
    const ws = ns().WorldSubregionsData, subStates = snap.subregionStates || new Map();
    const subs = ws?.subregionsOfCountry?.(code) || [];
    if (subs.length) {
      const chips = subs.filter(sub => {
        const st = statusOf(subStates.get(sub.id));
        if (ui.countryChildFilter !== 'all' && st !== ui.countryChildFilter) return false;
        return !query || sub.name.toLowerCase().includes(query) || sub.shortName.toLowerCase().includes(query) || (sub.aliases || []).some(a => String(a).toLowerCase().includes(query));
      }).map(sub => {
        const st = subStates.get(sub.id);
        const reg = snap.catalog.byId.get(sub.id) || { id: sub.id, name: sub.name };
        return chipHtml(reg, statusOf(st), markHtml(st));
      }).join('');
      return chips || emptyHtml('조건에 맞는 세부 지역이 없습니다.');
    }
    const cities = snap.catalog.all.filter(r => r.level === 'city' && r.countryCode === code);
    if (!cities.length && !query && ui.countryChildFilter === 'all') {
      return emptyHtml('등록된 대표 도시가 없습니다. 위 “국가 기록”이나 아래 “도시·장소 직접 추가”로 바로 기록할 수 있습니다.');
    }
    const chips = cities.filter(city => {
      const st = statusOf(snap.regionStates.get(city.id));
      if (ui.countryChildFilter !== 'all' && st !== ui.countryChildFilter) return false;
      return !query || city.name.toLowerCase().includes(query);
    }).map(city => chipHtml(city, statusOf(snap.regionStates.get(city.id)), markHtml(snap.regionStates.get(city.id)))).join('');
    return chips || emptyHtml('조건에 맞는 도시가 없습니다.');
  }

  function countryPlacesHtml(snap) {
    const code = ui.selectedCountryCode, ws = ns().WorldSubregionsData, subInfo = ws?.countryOf?.(code);
    const filtersHtml = STATE_FILTERS.map(([id, label]) => `<button type="button" data-on-click="visitMap.setCountryFilter" data-filter="${escapeHtml(id)}" aria-pressed="${pressedHtml(ui.countryChildFilter === id)}">${escapeHtml(label)}</button>`).join('');
    const title = subInfo ? `${subInfo.name} ${subInfo.unitLabel}` : '대표 도시';
    const cities = snap.catalog.all.filter(r => r.level === 'city' && r.countryCode === code).slice(0, 12);
    const cityChipsHtml = cities.map(c => chipHtml(c, statusOf(snap.regionStates.get(c.id)), markHtml(snap.regionStates.get(c.id)))).join('');
    const cityRowHtml = subInfo && cities.length
      ? `<section class="ui-part"><h4>주요 도시 바로가기</h4><div class="vm-chip-grid">${cityChipsHtml}</div></section>`
      : '';
    return `<section class="ui-part">
      <h4>${escapeHtml(title)}</h4>
      <div class="spirit-seg" role="group" aria-label="세부 지역 골라 보기">${filtersHtml}</div>
      <input id="vm-country-child-search" type="search" class="ui-field" data-on-input="visitMap.searchCountryChild" value="${escapeHtml(ui.countryChildQuery)}" placeholder="지역 이름 찾기 (예: 도쿄, 캘리포니아)" aria-label="해외 세부 지역 검색">
      <div id="vm-country-results" class="vm-chip-grid">${countryChildChipsHtml(snap)}</div>
      <details class="ui-more"><summary>${iconHtml('plus')}도시·장소 직접 추가</summary>
        <div class="ui-line"><input id="vm-custom-region-name" type="text" class="ui-field" placeholder="예: 트리폴리, 모스크바, 테헤란" aria-label="새 도시나 장소 이름"><button type="button" id="vm-custom-region-add" class="ui-btn" data-on-click="visitMap.addCustomUnderParent">추가</button></div>
      </details>
    </section>${cityRowHtml}`;
  }

  function overseasPlacesHtml(snap) {
    return `<section class="ui-part">
      <h4>나라와 도시${picked ? '' : `<button type="button" class="ui-link" data-on-click="visitMap.openWorldRouteMap">${iconHtml('route')}세계 노선도</button>`}</h4>
      <input id="vm-overseas-search" type="search" class="ui-field" data-on-input="visitMap.searchOverseas" value="${escapeHtml(ui.overseasQuery)}" placeholder="나라 또는 도시 찾기 (예: 일본, 교토, 파리)" aria-label="해외 국가 및 도시 검색">
      <div id="vm-overseas-results" class="vm-countries">${countryListHtml(snap)}</div>
    </section>`;
  }

  // ── 4. 지도 화면 ──
  function samplePreviewHtml() {
    if (!ui.samplePreview) return '';
    const itemsHtml = (ns().TravelPlaces?.SAMPLE_PREVIEW_VISITS || []).map(item => `<article class="vm-visit-card">
      <div class="ui-line"><span class="vm-sample-pill">예시</span><strong>${escapeHtml(item.regionName)}</strong><small>${escapeHtml(item.date)}</small></div>
      <p>${escapeHtml(item.oneLine)}</p>
      <div class="ui-marks">${tagMarksHtml(item.tags)}</div>
    </article>`).join('');
    return `<section id="vm-sample-preview-box" class="vm-sample"><p class="ui-note"><strong>예시 데이터 미리보기</strong> · 지도 색과 방문 수, 통계에 넣지 않습니다.</p>${itemsHtml}</section>`;
  }

  function tagMarksHtml(tags) {
    const known = new Map((ns().TravelPlaces?.PLACE_TAGS || []).map(tag => [tag.id, tag]));
    return (tags || []).map(id => `<span class="ui-mark">${tagIconHtml(id)}${escapeHtml(known.get(id)?.label || id)}</span>`).join('');
  }

  function statsHtml(snap) {
    return `<div class="vm-stats" role="group" aria-label="내 기록 모아 보기">
      <button type="button" data-on-click="visitMap.openList" data-filter="visited">방문 <strong>${Number(snap.counts.totalRegions)}곳</strong></button>
      <button type="button" data-on-click="visitMap.openList" data-filter="wishlist">찜 <strong>${Number(snap.counts.wishlistCount)}곳</strong></button>
      <button type="button" data-on-click="essay.open">에세이 <strong>${Number(essaySummary().total)}편</strong></button>
    </div>`;
  }

  const basisNoteHtml = ({ counts }) => `<p class="ui-note">${ui.includeDerived ? '완료한 여행에서 나온 방문도 함께 셉니다. 직접 적은 기록과 겹치면 한 번만 셉니다.' : '직접 적은 기록만 셉니다.'}<br>직접 기록 ${Number(counts.manualVisits)}건 · 완료 여행 ${Number(counts.derivedVisits)}건 · 겹쳐서 합침 ${Number(counts.dedupedDerivedCount)}건 · 예시 제외 ${Number(counts.sampleExcludedCount)}건</p>`;

  function basisHtml(snap) {
    return `<section class="ui-part">
      <h4>세는 기준</h4>
      ${basisNoteHtml(snap)}
      <div class="ui-line">
        <button type="button" id="vm-toggle-derived" class="ui-btn" data-on-click="visitMap.toggleDerived" aria-pressed="${pressedHtml(ui.includeDerived)}">완료 여행 ${ui.includeDerived ? '포함' : '제외'}</button>
        <button type="button" id="vm-toggle-sample" class="ui-btn" data-on-click="visitMap.toggleSamplePreview" aria-pressed="${pressedHtml(ui.samplePreview)}">예시 ${ui.samplePreview ? '닫기' : '보기'}</button>
      </div>
      ${samplePreviewHtml()}
    </section>`;
  }

  // 국내/해외 → 요약 → 지도 → 권역(해외 세계 뷰) → 내 기록 수. 지역 이름과 세는 기준은 그 아래에 둔다.
  function mapHtml(snap) {
    const counts = snap.counts, overseas = ui.tab === 'overseas', inSido = !overseas && Boolean(ui.selectedSidoId), inCountry = overseas && Boolean(ui.selectedCountryCode);
    const tabsHtml = [['domestic', '국내'], ['overseas', '해외']].map(([id, label]) => `<button type="button" id="vm-tab-${escapeHtml(id)}" data-on-click="visitMap.switchTab" data-tab="${escapeHtml(id)}" aria-pressed="${pressedHtml(ui.tab === id)}">${escapeHtml(label)}</button>`).join('');
    const hint = ui.mapMode === 'leaflet'
      ? '지도를 눌러 그 자리에 바로 발자국을 남길 수 있습니다'
      : picked ? '기록할 곳을 눌러 주세요' : inCountry ? '지역을 누르면 발자국과 찜을 남길 수 있습니다' : overseas ? '지구본을 돌리거나 확대해 나라·도시를 눌러 보세요' : inSido ? '시·군·구를 누르거나 끌어 원하는 곳을 살펴보세요' : '시·도를 누르거나 확대하면 시·군·구 지도가 열립니다';
    const credit = ui.mapMode === 'leaflet'
      ? '상세 지도 © OpenStreetMap contributors'
      : inCountry && ns().WorldSubregionsData?.countryOf?.(ui.selectedCountryCode)
        ? `행정구역 경계: ${ns().WorldSubregionsData.meta.source}`
        : overseas ? '세계 지도 경계: Natural Earth 50m (Public Domain)' : `지도 경계: ${ns().KoreaMapData.meta.source}`;
    const customPlus = counts.domesticCustomVisited > 0 ? ` (+${Number(counts.domesticCustomVisited)})` : '';
    const savedBannerHtml = ui.justSaved
      ? `<div class="vm-just-saved" role="status">${iconHtml('check')}<span class="vm-just-saved-text"><strong>${escapeHtml(ui.justSaved.name)}</strong>${ui.justSaved.oneLine ? ` · ${escapeHtml(ui.justSaved.oneLine)}` : ' 발자국 완료'}</span><button type="button" class="ui-btn" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(ui.justSaved.regionId)}">기록 보기</button></div>`
      : '';
    const legendHtml = stage().legendHtml(ui.tab), placesHtml = inCountry ? countryPlacesHtml(snap) : overseas ? overseasPlacesHtml(snap) : inSido ? sidoPlacesHtml(snap) : nationalPlacesHtml(snap);
    return `<div class="spirit-seg vm-seg" role="group" aria-label="지도 범위">${tabsHtml}</div>
      <p id="vm-summary-counts" class="vm-pill"><span>${iconHtml('flag')}국내 ${Number(counts.domesticSigunguVisited)}/${Number(counts.domesticSigunguTotal)}${escapeHtml(customPlus)}</span> · <span>${iconHtml('globe')}해외 ${Number(counts.overseasRegions)}곳</span> · <span>${iconHtml('heart')}찜 ${Number(counts.wishlistCount)}곳</span></p>
      ${savedBannerHtml}
      ${inSido ? sidoBarHtml(snap) : inCountry ? countryBarHtml(snap) : ''}
      ${cardHtml(snap)}
      <p class="vm-hint">${escapeHtml(hint)}</p>
      ${overseas && !inCountry ? macroChipsHtml() : ''}
      ${statsHtml(snap)}
      ${legendHtml}
      ${placesHtml}
      ${basisHtml(snap)}
      <p class="vm-credit">${escapeHtml(credit)}</p>`;
  }

  // ── 5. 내 지역 목록 ──
  const LIST_FILTERS = Object.freeze([['all', '전체', 'list'], ['visited', '방문', 'flag'], ['wishlist', '찜', 'heart'], ['revisit', '또 가고 싶다', 'repeat'], ['recommend', '추천한다', 'thumb']]);
  const LIST_PASSES = Object.freeze({ all: () => true, visited: entry => entry.visited, wishlist: entry => entry.wishlisted, revisit: entry => entry.revisit, recommend: entry => entry.recommend });
  const signHtml = (on, icon, label) => on ? `<span role="img" aria-label="${escapeHtml(label)}">${iconHtml(icon)}</span>` : '';

  function listRowHtml(entry) {
    const line = entry.visits[0]?.oneLine || entry.wishlistReason || entry.region?.pathLabel || '';
    const signsHtml = signHtml(entry.wishlisted, 'heart', '찜') + signHtml(entry.revisit, 'repeat', '또 가고 싶다') + signHtml(entry.recommend, 'thumb', '추천한다');
    return `<button type="button" class="ui-row" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(entry.regionId)}">
      <span class="ui-row-main"><strong>${emblemHtml(entry.region?.flag)} ${escapeHtml(entry.region?.name || entry.regionId)}</strong><small>${escapeHtml(line)}</small></span>
      <span class="ui-row-side">${entry.visited ? `<b>방문 ${Number(entry.visitCount)}</b>` : ''}${signsHtml}</span>
    </button>`;
  }

  function listHtml(snap) {
    const rowsHtml = [...snap.regionStates.values()]
      .filter(entry => (entry.visited || entry.wishlisted) && LIST_PASSES[ui.listFilter](entry) && (ui.listTagFilter === 'all' || (entry.tags || []).includes(ui.listTagFilter)))
      .sort((a, b) => String(b.latestDate || '').localeCompare(String(a.latestDate || '')) || b.visitCount - a.visitCount)
      .map(listRowHtml).join('');
    const filtersHtml = LIST_FILTERS.map(([id, label, icon]) => `<button type="button" class="spirit-chip" data-on-click="visitMap.setListFilter" data-filter="${escapeHtml(id)}" aria-pressed="${pressedHtml(ui.listFilter === id)}">${iconHtml(icon)}${escapeHtml(label)}</button>`).join('');
    const tagsHtml = [{ id: 'all', label: '모든 분위기' }, ...(ns().TravelPlaces?.PLACE_TAGS || [])]
      .map(tag => `<button type="button" class="spirit-chip" data-on-click="visitMap.setListTagFilter" data-tag-id="${escapeHtml(tag.id)}" aria-pressed="${pressedHtml(ui.listTagFilter === tag.id)}">${tag.id === 'all' ? '' : tagIconHtml(tag.id)}${escapeHtml(tag.label)}</button>`).join('');
    return `<div class="vm-place-bar"><button type="button" class="ui-btn" data-on-click="visitMap.closeList">${iconHtml('back')}지도</button><p><strong>내 지역 목록</strong></p></div>
      <div class="ui-scroller" role="group" aria-label="기록 골라 보기">${filtersHtml}</div>
      <div class="ui-scroller" role="group" aria-label="분위기 골라 보기">${tagsHtml}</div>
      <section class="ui-rows">${rowsHtml || emptyHtml('조건에 맞는 기록이 없습니다. 아래 단추로 첫 지역을 남겨 보세요.')}</section>`;
  }

  // ── 6. 지역 상세 ──
  function visitEssayActionHtml(visit, regionId, essayDomain, essayState) {
    if (!essayDomain) return '';
    const linked = essayState ? essayDomain.findEssayByVisitId(essayState, visit.id) : null;
    if (linked) return `<button type="button" class="ui-btn" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(linked.id)}">${iconHtml('book')}연결된 에세이</button>`;
    return `<button type="button" class="ui-btn" data-on-click="essay.growFromVisit" data-visit-id="${escapeHtml(visit.id)}" data-region-id="${escapeHtml(regionId)}">${iconHtml('pencil')}에세이로 키우기</button>`;
  }

  function visitCardHtml(visit, region, essayDomain, essayState) {
    const derived = visit.source === 'derived';
    const places = ns().TravelPlaces, locator = ns().PlaceLocator;
    const dateLabel = places?.formatVisitDate ? places.formatVisitDate(visit) : (visit.date || '날짜 미기재');
    const sourceLabel = derived ? '완료한 여행에서 나온 기록'
      : visit.locationSource === 'gps' ? 'GPS로 남긴 기록'
        : visit.locationSource === 'google_maps' ? '구글 지도에서 가져온 기록'
          : visit.locationSource === 'map' ? '상세 지도에서 찍은 기록'
            : '직접 적은 기록';
    const marksHtml = [[visit.companion, 'people'], [visit.mood, 'bubble'], [visit.signals?.revisit && '또 가고 싶다', 'repeat'], [visit.signals?.recommend && '추천한다', 'thumb']]
      .filter(([label]) => label).map(([label, icon]) => `<span class="ui-mark">${iconHtml(icon)}${escapeHtml(label)}</span>`).join('');
    const spotLineHtml = visit.spotName || visit.coords
      ? `<p class="vm-spot-badge">${iconHtml('pin')}<span>${escapeHtml(visit.spotName || '지정 위치')}${visit.coords ? ` (${Number(visit.coords.lat).toFixed(4)}, ${Number(visit.coords.lng).toFixed(4)})` : ''}</span></p>`
      : '';
    const gMapUrl = (visit.coords || visit.spotName) && locator?.buildGoogleMapsUrl
      ? locator.buildGoogleMapsUrl({ coords: visit.coords, spotName: visit.spotName, region })
      : '';
    const gMapLinkHtml = gMapUrl ? `<a class="ui-btn" href="${escapeHtml(gMapUrl)}" target="_blank" rel="noopener noreferrer">${iconHtml('map')}구글 지도</a>` : '';
    const actionsHtml = derived
      ? `<button type="button" class="ui-btn" data-on-click="visitMap.openLinkedTrip" data-trip-id="${escapeHtml(visit.tripId)}">${iconHtml('suitcase')}연결된 여행 열기</button>`
      : `<button type="button" class="ui-btn" data-on-click="visitMap.editVisit" data-visit-id="${escapeHtml(visit.id)}">수정</button><button type="button" class="ui-btn" data-on-click="visitMap.deleteVisit" data-visit-id="${escapeHtml(visit.id)}">삭제</button>`;
    return `<article class="vm-visit-card">
      <div class="ui-line"><strong>${escapeHtml(dateLabel)}</strong><small>${escapeHtml(sourceLabel)}</small></div>
      ${spotLineHtml}
      <p>${escapeHtml(visit.oneLine || '방문 체크인')}</p>
      ${visit.photo ? `<img src="${escapeHtml(visit.photo)}" alt="${escapeHtml(region.name)} 방문 사진" class="vm-visit-photo">` : ''}
      ${marksHtml ? `<div class="ui-marks">${marksHtml}</div>` : ''}
      <div class="ui-line">${visitEssayActionHtml(visit, region.id, essayDomain, essayState)}${gMapLinkHtml}${actionsHtml}</div>
    </article>`;
  }

  function regionEssaysHtml(regionId, essayDomain, essayState) {
    if (!essayDomain) return '';
    const items = essayDomain.getEssaysByRegion(essayState, regionId), modes = essayDomain.VISIBILITY_MODES || {};
    const cardsHtml = items.map(item => `<article class="vm-visit-card">
      <div class="ui-line"><span class="es-vis-pill" data-vis="${escapeHtml(item.visibility)}">${visibilityIconHtml(item.visibility)} ${escapeHtml(modes[item.visibility]?.label || '비공개')}</span><small>${escapeHtml(item.date)}</small></div>
      <p><strong>${escapeHtml(item.title)}</strong></p>
      ${item.oneLine ? `<p>“${escapeHtml(item.oneLine)}”</p>` : ''}
      <div class="ui-line"><button type="button" class="ui-btn" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(item.id)}">${iconHtml('book')}읽기</button><button type="button" class="ui-btn" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(item.id)}">${iconHtml('letter')}엽서</button></div>
    </article>`).join('');
    return `<section id="vm-detail-essays-section" class="ui-part">
      <h4>이 지역의 내 에세이 (${Number(items.length)}편)<button type="button" id="vm-detail-write-essay" class="ui-link" data-on-click="essay.openNew" data-region-id="${escapeHtml(regionId)}">${iconHtml('plus')}새 에세이</button></h4>
      ${cardsHtml || emptyHtml('아직 이 지역에 모인 에세이가 없습니다. 방문 기록의 “에세이로 키우기”로 시작할 수 있습니다.')}
    </section>`;
  }

  function regionDetailHtml(snap, regionId) {
    const domain = ns().TravelPlaces, essayDomain = ns().TravelEssays, essayState = ns().EssayStore?.getState?.() || null;
    const region = snap.catalog.byId.get(regionId) || { id: regionId, name: regionId, pathLabel: regionId, flag: '', level: 'district', tags: [] };
    const entry = snap.regionStates.get(regionId) || { visitCount: 0, wishlisted: false, wishlistReason: '', tags: region.tags || [], visits: [] };
    const idHtml = escapeHtml(regionId), tags = entry.tags || region.tags || [];
    const tagsHtml = (domain?.PLACE_TAGS || []).map(tag => `<button type="button" class="spirit-chip" data-on-click="visitMap.toggleDetailTag" data-region-id="${idHtml}" data-tag-id="${escapeHtml(tag.id)}" aria-pressed="${pressedHtml(tags.includes(tag.id))}">${tagIconHtml(tag.id)}${escapeHtml(tag.label)}</button>`).join('');
    const visitsHtml = entry.visits.map(visit => visitCardHtml(visit, region, essayDomain, essayState)).join('');
    const reasonHtml = entry.wishlisted ? `<div class="ui-line"><input id="vm-wishlist-reason" type="text" class="ui-field" value="${escapeHtml(entry.wishlistReason || '')}" placeholder="가고 싶은 이유 한 줄 (선택)" aria-label="찜 이유 한 줄"><button type="button" class="ui-btn" data-on-click="visitMap.saveWishlistReason">저장</button></div>` : '';
    const latestCoords = entry.visits.find(v => v.coords)?.coords || region.coords || null;
    const regionEssayCount = essayDomain && essayState ? essayDomain.getEssaysByRegion(essayState, regionId).length : 0;
    const gravityScore = ns().TravelGravity?.scoreRegion?.(entry, regionEssayCount);
    const attractionLineHtml = gravityScore?.reasonLine ? `<p id="vm-detail-attraction-reason" class="vm-attraction-line">${iconHtml('spark')}<span>${escapeHtml(gravityScore.reasonLine)}</span></p>` : '';
    const locator = ns().PlaceLocator;
    const gMapUrl = locator?.buildGoogleMapsUrl?.({ region, coords: latestCoords }) || '';
    const gDirUrl = entry.wishlisted && locator?.buildGoogleMapsUrl ? locator.buildGoogleMapsUrl({ region, coords: latestCoords, directions: true }) : '';
    const gMapActionsHtml = `${gMapUrl ? `<a id="vm-detail-gmaps-link" class="ui-btn" href="${escapeHtml(gMapUrl)}" target="_blank" rel="noopener noreferrer">${iconHtml('map')}구글 지도</a>` : ''}${gDirUrl ? `<a id="vm-detail-gmaps-dir" class="ui-btn" href="${escapeHtml(gDirUrl)}" target="_blank" rel="noopener noreferrer">${iconHtml('route')}길찾기</a>` : ''}`;
    return `<div class="vm-place-bar"><button type="button" id="vm-detail-back" class="ui-btn" data-on-click="visitMap.closeRegionDetail">${iconHtml('back')}${ui.listOpen ? '목록' : '지도'}</button><p><small>${escapeHtml(LEVEL_LABEL[region.level] || '지역')}</small></p></div>
      <section class="vm-place">
        <h4 id="vm-detail-region-name">${emblemHtml(region.flag)} ${escapeHtml(region.name)}</h4>
        <p>${escapeHtml(region.pathLabel || region.name)} · 방문 ${Number(entry.visitCount)}회</p>
        ${attractionLineHtml}
        <div class="ui-line">
          <button type="button" id="vm-detail-wishlist-btn" class="ui-btn" data-on-click="visitMap.toggleWishlist" data-region-id="${idHtml}" aria-pressed="${pressedHtml(entry.wishlisted)}">${iconHtml('heart')}${entry.wishlisted ? '찜 해제' : '찜하기'}</button>
          <button type="button" id="vm-detail-create-trip" class="ui-btn" data-on-click="visitMap.createTrip" data-region-id="${idHtml}">${iconHtml('suitcase')}여행 만들기</button>
          ${gMapActionsHtml}
        </div>
        ${reasonHtml}
      </section>
      <section class="ui-part"><h4>방문 기록 (${Number(entry.visits.length)}건)</h4>${visitsHtml || emptyHtml('아직 이 지역의 방문 기록이 없습니다. 아래 단추로 첫 기록을 남겨 보세요.')}</section>
      <section class="ui-part"><h4>이곳의 분위기</h4><div class="vm-chip-grid">${tagsHtml}</div></section>
      ${regionEssaysHtml(regionId, essayDomain, essayState)}`;
  }

  // ── 7. 그리기와 화면 옮기기 ──
  // 아래에 붙은 단추. 지역을 고르러 온 동안에는 쓰던 글로 돌아가는 단추가 된다.
  function actionsHtml() {
    if (picked) return `<button type="button" id="vm-pick-cancel" class="companion-button" data-on-click="visitMap.close">${iconHtml('back')}고르지 않고 돌아가기</button>`;
    return `<button type="button" id="vm-quick-btn" class="companion-button companion-primary" data-on-click="visitMap.openQuickHere">${iconHtml('pencil')}${ui.selectedRegionId ? '이곳 발자국 남기기' : '발자국 남기기'}</button>`;
  }

  // 다시 그린 뒤에도 누르던 단추와 가로로 넘긴 칩 줄은 그 자리에 있다.
  const sameControl = (scope, old) => old.id ? $(old.id) : [...scope.querySelectorAll('[data-on-click]')].find(item => JSON.stringify(item.dataset) === JSON.stringify(old.dataset));

  function renderVisitMapModal() {
    ensureVisitMapModal();
    ns().VisitLeafletMap?.destroy?.();
    const body = $('visit-map-modal-body'), snap = snapshot();
    if (!snap) return;
    // 해외 기록만 있는 사람에게 빈 국내 지도부터 보이지 않는다.
    ui.tab ||= snap.counts.totalRegions && snap.counts.totalRegions === snap.counts.overseasRegions ? 'overseas' : 'domestic';
    const held = body.contains(document.activeElement) ? document.activeElement : null, rows = [...body.querySelectorAll('.ui-scroller')].map(row => row.scrollLeft);
    body.innerHTML = ui.selectedRegionId ? regionDetailHtml(snap, ui.selectedRegionId) : ui.listOpen ? listHtml(snap) : mapHtml(snap);
    $('visit-map-modal-actions').innerHTML = actionsHtml();
    body.querySelectorAll('.ui-scroller').forEach((row, index) => { row.scrollLeft = rows[index] || 0; });
    if (held) sameControl(body, held)?.focus({ preventScroll: true });
    watchMapCard();
    if (mapCard()) {
      ensureMapPaths();
      syncLeafletMount(snap);
    }
  }

  // 새 화면은 맨 위부터 보이고, 되돌아가면 보던 자리로 간다.
  let trail = [];
  function moveTo(place, { back = false } = {}) {
    const body = $('visit-map-modal-body'), held = body.contains(document.activeElement);
    if (!back) trail.push(body.scrollTop);
    Object.assign(ui, place);
    renderVisitMapModal();
    body.scrollTop = back ? trail.pop() || 0 : 0;
    if (held) (body.querySelector('.vm-place-bar button') || $(`vm-tab-${ui.tab}`)).focus({ preventScroll: true });
  }

  // ── 8. 누적 통계의 방문 지역 (#stat-lt-places-section) ──
  function renderAnalyticsSection() {
    const slot = $('stat-lt-places-section'), snap = slot ? snapshot() : null;
    if (!snap) return null;
    const counts = snap.counts, essays = essaySummary(), gravity = gravityOf(snap);
    const tagsHtml = snap.tagDistribution.slice(0, 8).map(tag => `<span class="ui-mark">${tagIconHtml(tag.id)}${escapeHtml(tag.label)} <b>${Number(tag.count)}곳</b></span>`).join('');
    const ranked = gravity?.topRegions || [];
    const topHtml = ranked.length
      ? ranked.map(region => `<button type="button" class="ui-row vm-gravity-row" data-on-click="visitMap.openRegionFromAnalytics" data-region-id="${escapeHtml(region.regionId)}"><span class="ui-row-main"><strong>${emblemHtml(region.flag, 'globe')} ${escapeHtml(region.name)}</strong><small>${escapeHtml(region.reasonLine)}</small></span>${iconHtml('next')}</button>`).join('')
      : snap.topAttractionRegions.slice(0, 6).map(region => {
        const reasons = [region.revisit && '또 가고', region.recommend && '추천', region.wishlisted && '찜', region.visitCount > 0 && `${region.visitCount}회`].filter(Boolean).join(' · ');
        return `<button type="button" class="vm-chip" data-on-click="visitMap.openRegionFromAnalytics" data-region-id="${escapeHtml(region.regionId)}">${emblemHtml(region.flag, 'globe')} ${escapeHtml(region.name)} <b>${escapeHtml(reasons)}</b></button>`;
      }).join('');
    const tasteHtml = gravity?.tasteProfile
      ? `<section class="ui-part"><h4>내 여행 취향 한 줄</h4><p id="stat-lt-taste-profile" class="vm-taste-box">${iconHtml('spark')}<span>${escapeHtml(gravity.tasteProfile.line)}</span></p><p class="ui-note">${escapeHtml(gravity.tasteProfile.basisLabel)}</p></section>`
      : '';
    const today = gravity?.todayAttraction;
    const todayHtml = today
      ? `<section class="ui-part"><h4>오늘의 끌림</h4><button type="button" id="stat-lt-today-attraction" class="ui-row vm-gravity-row" data-on-click="visitMap.openRegionFromAnalytics" data-region-id="${escapeHtml(today.regionId)}"><span class="ui-row-main"><strong>${emblemHtml(today.flag, 'globe')} ${escapeHtml(today.name)}</strong><small>${escapeHtml(today.reasonLine)}</small></span>${iconHtml('next')}</button><p class="ui-note">${escapeHtml(today.basisLabel)}</p></section>`
      : '';
    const cellsHtml = [['total', '방문 지역', `${counts.totalRegions}곳`], ['sigungu', '국내 시군구', `${counts.domesticSigunguVisited}/${counts.domesticSigunguTotal}`], ['overseas', '해외 지역', `${counts.overseasRegions}곳`], ['wishlist', '찜한 지역', `${counts.wishlistCount}곳`]]
      .map(([id, label, value]) => `<div class="vm-stat-cell"><span class="vm-stat-label">${escapeHtml(label)}</span><strong id="stat-lt-places-${escapeHtml(id)}" class="vm-stat-val">${escapeHtml(value)}</strong></div>`).join('');
    slot.innerHTML = `<section class="vm-analytics-card ui-stack" aria-label="방문 지역과 취향">
      <div class="ui-line"><strong><span class="icon-brass">${iconHtml('pin')}</span> 방문 지역과 취향</strong><button type="button" data-on-click="visitMap.openFromAnalytics" class="ui-btn">방문 지도 열기</button></div>
      <div class="vm-stat-grid">${cellsHtml}</div>
      ${basisNoteHtml(snap)}
      ${tasteHtml}
      ${todayHtml}
      <div class="ui-line"><p class="ui-note"><strong>여행 에세이 <span id="stat-lt-essays-total">${Number(essays.total)}편</span></strong><br>비공개 ${Number(essays.privateCount)} · 지인용 ${Number(essays.linkCount)} · 공개용 ${Number(essays.publicCount)} (예시 제외)</p><button type="button" data-on-click="essay.openFromAnalytics" class="ui-btn">에세이 열기</button></div>
      <section class="ui-part"><h4>방문한 곳의 분위기</h4><div id="stat-lt-place-tags" class="ui-marks">${tagsHtml || emptyHtml('방문한 지역에 분위기를 고르면 어떤 곳을 자주 찾는지 보입니다.')}</div></section>
      <section class="ui-part"><div class="ui-line gm-stat-head"><h4>마음이 끌린 곳</h4><button type="button" id="btn-stat-open-gravity-map" class="ui-btn" data-on-click="gravityMap.open">${iconHtml('orbit')}중력맵으로 보기</button></div><div id="stat-lt-place-attractions" class="${ranked.length ? 'ui-rows' : 'vm-chip-grid'}">${topHtml || emptyHtml('또 가고 싶다 · 추천한다 · 찜을 남기면 이곳에 모입니다.')}</div></section>
    </section>`;
    return snap;
  }

  const isMapOpen = () => $(MAP_MODAL_ID)?.classList.contains('sheet-closed') === false;
  function refreshAllViews() {
    refreshHub();
    ns().LifetimeAnalytics?.render?.();
    if (isMapOpen()) renderVisitMapModal();
  }

  function onQuickSaved({ region, oneLine } = {}) {
    if (!region) return;
    const saved = { regionId: region.id, name: region.name, oneLine: String(oneLine || '').trim() };
    if (!isMapOpen()) {
      ui.hubJustSaved = saved;
      refreshHub();
      return;
    }
    const wasOverseasGlobe = ui.tab === 'overseas' && !ui.selectedCountryCode && !ui.selectedRegionId && !ui.listOpen;
    ui.justSaved = saved;
    ui.hubJustSaved = null;
    ui.listOpen = false;
    ui.selectedRegionId = null;
    if (region.countryCode === 'KR') {
      ui.tab = 'domestic';
      ui.selectedCountryCode = null;
      if (region.sidoId) ui.selectedSidoId = region.sidoId;
      renderVisitMapModal();
    } else {
      ui.tab = 'overseas';
      ui.overseasMacro = 'all';
      const hasSubCountry = Boolean(ns().WorldSubregionsData?.countryOf?.(region.countryCode));
      if (hasSubCountry && (region.isSubregion || region.level === 'city')) {
        ui.selectedCountryCode = region.countryCode;
        ui.mapFailed = false;
        renderVisitMapModal();
      } else if (wasOverseasGlobe) {
        renderVisitMapModal();
        stage().focusRegion?.(region, mapCard());
      } else {
        ui.selectedCountryCode = null;
        stage().focusRegion?.(region, null);
        renderVisitMapModal();
      }
    }
    const body = $('visit-map-modal-body');
    if (body) body.scrollTop = 0;
  }

  // ── 9. 열고 닫기 ──
  function present({ tab = '', sidoId = null, countryCode = null, regionId = '' } = {}) {
    const region = regionId ? ns().TravelPlaces?.getRegionById(regionId, currentPlaceState()) : null;
    if (sidoId !== null) ui.selectedSidoId = sidoId || null;
    if (countryCode !== null) ui.selectedCountryCode = countryCode || null;
    if (region) {
      ui.tab = region.countryCode === 'KR' ? 'domestic' : 'overseas';
      ui.selectedSidoId = region.countryCode === 'KR' ? (region.sidoId || ui.selectedSidoId) : null;
      if (region.countryCode !== 'KR' && countryCode === null) ui.selectedCountryCode = null;
    }
    if (tab) ui.tab = tab;
    ui.selectedRegionId = regionId || null;
    ui.listOpen = false;
    ui.justSaved = null;
    ui.mapFailed = false;
    trail = [];
    renderVisitMapModal();
    root.openModal(MAP_MODAL_ID);
    $('visit-map-modal-body').scrollTop = 0;
  }

  function open(options = {}) {
    picked = null;
    present(options);
  }

  function pick(done) {
    picked = done;
    present();
    notify('지도에서 기록할 지역을 눌러 주세요.');
  }

  // 지역을 고르러 온 길이면 고른 지역(없으면 빈 글자)을 들고 돌아간다.
  function closeMapModal(regionId = '') {
    const done = picked;
    picked = null;
    ui.justSaved = null;
    ns().VisitLeafletMap?.destroy?.();
    root.closeModal(MAP_MODAL_ID, true);
    done?.(regionId);
    return true;
  }

  function openRegion(regionId) {
    if (!regionId) return;
    ui.justSaved = null;
    if (picked) closeMapModal(regionId);
    else moveTo({ selectedRegionId: regionId });
  }

  const SIDO_START = Object.freeze({ selectedRegionId: null, sidoChildFilter: 'all', sidoChildQuery: '' });
  const COUNTRY_START = Object.freeze({ selectedRegionId: null, countryChildFilter: 'all', countryChildQuery: '', mapFailed: false });
  function switchTab(tab) {
    trail = [];
    ui.justSaved = null;
    moveTo({ tab: tab === 'overseas' ? 'overseas' : 'domestic', selectedRegionId: null, mapFailed: false });
    trail = [];
  }
  const openSidoFromZoom = sidoId => moveTo({ ...SIDO_START, tab: 'domestic', selectedSidoId: sidoId });
  const openCountry = code => { if (!code || code === 'KR') return; ui.justSaved = null; moveTo({ ...COUNTRY_START, tab: 'overseas', selectedCountryCode: code }); };

  function change(place) {
    Object.assign(ui, place);
    renderVisitMapModal();
  }

  // 칠 때마다 입력칸 아래 목록만 바꾼다.
  function search(key, value, listId, listHtmlOf) {
    ui[key] = String(value || '');
    const snap = snapshot(), list = $(listId);
    if (snap && list) list.innerHTML = listHtmlOf(snap);
  }

  function openLinkedTrip(tripId) {
    if (!tripId) return;
    closeMapModal();
    if (typeof root.openTripWorkspace === 'function') root.openTripWorkspace(tripId);
  }

  // 지역 상세에서 새 여행 창을 연다. 나라·도시와 찜한 이유를 채워 둔다(v2.8.6).
  function createTripHere(regionId) {
    const snap = snapshot(), region = snap?.catalog.byId.get(regionId);
    if (!region) return;
    const { country, city } = ns().TravelPlaces.destinationOf(region);
    closeMapModal();
    ns().CreateTrip.openFor({ country, countryName: region.countryName || '', city, note: snap.regionStates.get(regionId)?.wishlistReason || '' });
  }

  function openWorldRouteMap() {
    closeMapModal();
    ns().RouteMap?.openGlobal?.();
  }

  // ── 10. 저장 ──
  // 한 번에 하나씩 저장한다. work(저장소, 도메인)가 돌려준 글로 알린다.
  async function save(failure, work) {
    const domain = ns().TravelPlaces, store = ns().PlaceStore;
    if (ui.mapBusy || !domain || !store) return false;
    ui.mapBusy = true;
    try {
      const message = await work(store, domain);
      refreshAllViews();
      if (message) notify(message);
      return true;
    } catch (error) {
      notify(`${failure} ${error?.message || ''}`);
      return false;
    } finally {
      ui.mapBusy = false;
    }
  }

  const toggleWishlist = regionId => save('저장하지 못했습니다.', async (store, domain) => {
    let wishlisted = false;
    await store.mutate(draft => {
      const result = domain.toggleWishlist(draft, regionId);
      wishlisted = result.wishlisted;
      return result.state;
    });
    return wishlisted ? '찜한 지역에 담았습니다.' : '찜한 지역에서 뺐습니다.';
  });

  const saveWishlistReason = () => save('저장하지 못했습니다.', async (store, domain) => {
    const regionId = ui.selectedRegionId, reason = $('vm-wishlist-reason')?.value || '';
    await store.mutate(draft => domain.setWishlistReason(draft, regionId, reason));
    return '가고 싶은 이유를 저장했습니다.';
  });

  const toggleDetailTag = (regionId, tagId) => save('태그를 저장하지 못했습니다.', async (store, domain) => {
    await store.mutate(draft => domain.toggleRegionTag(draft, regionId, tagId));
  });

  function addCustomFromMap() {
    const name = String($('vm-custom-region-name')?.value || '').trim();
    if (!name) { notify('추가할 동네·장소 이름을 입력해 주세요.'); return false; }
    return save('추가하지 못했습니다.', async (store, domain) => {
      let created = null;
      await store.mutate(draft => {
        const parentId = (ui.tab === 'overseas' && ui.selectedCountryCode) ? `country:${ui.selectedCountryCode}` : (ui.selectedSidoId || 'country:KR');
        const result = domain.createCustomRegion(draft, { name, parentId });
        created = result.region;
        return result.state;
      });
      openRegion(created.id);
      return `'${name}' 지역을 추가했습니다.`;
    });
  }

  function deleteVisit(visitId) {
    if (typeof confirm === 'function' && !confirm('이 방문 기록을 삭제할까요? 지운 직후 10초 동안 되돌릴 수 있습니다.')) return false;
    return save('삭제하지 못했습니다.', async (store, domain) => {
      let removed = null, at = 0;
      await store.mutate(draft => {
        at = draft.visits.findIndex(item => item.id === visitId); removed = draft.visits[at] || null;
        return domain.deleteVisit(draft, visitId);
      });
      if (!removed) return '방문 기록을 삭제했습니다.';
      ns().UndoDelete.offer({ message: '방문 기록을 삭제했습니다.', restore: async () => {
        await store.mutate(draft => { if (!draft.visits.some(item => item.id === removed.id)) draft.visits.splice(Math.min(at, draft.visits.length), 0, removed); });
        refreshAllViews();
      } });
      return '';
    });
  }

  // ── 11. 등록 ──
  T.ModalRules.define(MAP_MODAL_ID, { closeWith: () => closeMapModal() });

  T.UiActions.define('visitMap', {
    open: () => open(),
    openFromHubRecent: el => {
      const id = el.dataset.regionId || '';
      ui.hubJustSaved = null;
      refreshHub();
      open({ regionId: id });
    },
    openTodayAttraction: el => open({ regionId: el.dataset.regionId || '' }),
    openFromAnalytics: () => open(),
    openRegionFromAnalytics: el => open({ regionId: el.dataset.regionId || '' }),
    close: () => closeMapModal(),
    retryMap: () => retryMap(),
    switchTab: el => switchTab(el.dataset.tab),
    selectSido: el => moveTo({ ...SIDO_START, selectedSidoId: el.dataset.sidoId }),
    backToNational: () => moveTo({ ...SIDO_START, selectedSidoId: null }, { back: true }),
    selectCountry: el => openCountry(el.dataset.countryCode || String(el.dataset.regionId || '').replace(/^country:/, '')),
    backToWorld: () => moveTo({ ...COUNTRY_START, selectedCountryCode: null }, { back: true }),
    setCountryFilter: el => change({ countryChildFilter: el.dataset.filter }),
    searchCountryChild: el => search('countryChildQuery', el.value, 'vm-country-results', countryChildChipsHtml),
    selectRegion: el => openRegion(el.dataset.regionId),
    closeRegionDetail: () => moveTo({ selectedRegionId: null }, { back: true }),
    openList: el => { ui.justSaved = null; moveTo({ listOpen: true, listFilter: el.dataset.filter, listTagFilter: 'all' }); },
    closeList: () => moveTo({ listOpen: false }, { back: true }),
    toggleDerived: () => { change({ includeDerived: !ui.includeDerived }); refreshHub(); },
    toggleSamplePreview: () => change({ samplePreview: !ui.samplePreview }),
    setSidoFilter: el => change({ sidoChildFilter: el.dataset.filter }),
    searchSidoChild: el => search('sidoChildQuery', el.value, 'vm-sido-results', sidoChipsHtml),
    setOverseasMacro: el => {
      const macro = el.dataset.macro;
      ui.overseasMacro = macro;
      if (ui.tab === 'overseas' && !ui.selectedCountryCode && !ui.selectedRegionId && !ui.listOpen) {
        stage().setMacro(macro, false, mapCard());
        document.querySelectorAll('#visit-map-modal-body [data-on-click="visitMap.setOverseasMacro"]').forEach(btn => {
          btn.setAttribute('aria-pressed', pressedHtml(btn.dataset.macro === macro));
        });
        const list = $('vm-overseas-results'), snap = snapshot();
        if (list && snap) list.innerHTML = countryListHtml(snap);
      } else renderVisitMapModal();
    },
    zoomGlobe: el => stage().zoom(mapCard(), el.dataset.dir === 'out' ? 1 / 1.35 : 1.35),
    resetGlobe: () => stage().resetGlobe(mapCard(), false, ui.overseasMacro),
    zoomFlat: el => {
      if (ui.mapMode === 'leaflet') {
        if (el.dataset.dir === 'out') ns().VisitLeafletMap?.zoomOut?.();
        else ns().VisitLeafletMap?.zoomIn?.();
      } else {
        stage().zoomFlat(mapCard(), el.dataset.dir === 'out' ? 1 / 1.35 : 1.35);
      }
    },
    resetFlat: () => {
      if (ui.mapMode === 'leaflet') ns().VisitLeafletMap?.resetView?.();
      else stage().resetFlat(mapCard());
    },
    setMapMode: el => {
      const next = el.dataset.mode === 'leaflet' ? 'leaflet' : 'svg';
      if (ui.mapMode === next) return;
      ui.mapMode = next;
      renderVisitMapModal();
    },
    jumpFlatPreset: el => stage().setFlatPreset(mapCard(), el.dataset.presetId || 'all'),
    locateOnDetailMap: () => ns().VisitLeafletMap?.locateMe?.(),
    openQuickAtCoords: el => {
      const lat = Number(el.dataset.lat), lng = Number(el.dataset.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      ns().QuickVisitUI.open({ coords: { lat, lng }, locationSource: 'map' });
    },
    searchOverseas: el => search('overseasQuery', el.value, 'vm-overseas-results', countryListHtml),
    setListFilter: el => change({ listFilter: el.dataset.filter }),
    setListTagFilter: el => change({ listTagFilter: el.dataset.tagId }),
    toggleWishlist: el => toggleWishlist(el.dataset.regionId),
    saveWishlistReason: () => saveWishlistReason(),
    toggleDetailTag: el => toggleDetailTag(el.dataset.regionId, el.dataset.tagId),
    addCustomUnderParent: () => addCustomFromMap(),
    editVisit: el => ns().QuickVisitUI.open({ visitId: el.dataset.visitId }),
    deleteVisit: el => deleteVisit(el.dataset.visitId),
    openLinkedTrip: el => openLinkedTrip(el.dataset.tripId || ''),
    createTrip: el => createTripHere(el.dataset.regionId || ''),
    openWorldRouteMap: () => openWorldRouteMap(),
    openQuickHere: () => ns().QuickVisitUI.open({ regionId: ui.selectedRegionId || (ui.tab === 'overseas' && ui.selectedCountryCode ? `country:${ui.selectedCountryCode}` : '') || (ui.tab === 'domestic' && ui.selectedSidoId) || '' }),
    openQuickForRegion: el => picked ? closeMapModal(el.dataset.regionId) : ns().QuickVisitUI.open({ regionId: el.dataset.regionId })
  });

  T.VisitMapUI = Object.freeze({ ui, isOpen: isMapOpen, onQuickSaved, open, openSidoFromZoom, pick, close: closeMapModal, renderHubBanner, hubTotals, renderVisitMapModal, renderAnalyticsSection, refreshAllViews });
})(typeof window !== 'undefined' ? window : globalThis);
