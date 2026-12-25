/* 방문 지도 · 10초 방문 기록 · 지역 상세 · 통계 확장 UI (v2.6.4, 확장 1단계).
 * - 빈 상태에서 첫 지역 기록까지 30초 · 5탭 이내 흐름을 제공한다.
 * - 국내 17개 시·도 및 250개 시·군·구 SVG 지도 채우기와 찜 구분, 해외 국가/도시 기록, 완료 여행 도출 확인,
 *   예시 데이터 분리/제외 표기를 담당한다.
 * - 불러올 때는 UiActions.define('visitMap', ...)만 등록하고 DOM/저장소를 건드리지 않는다(UI02 준수).
 * - 모든 동적 문자열은 escapeHtml 또는 Number로 삽입한다(HTML01=0). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  const MAP_MODAL_ID = 'modal-visit-map';
  const QUICK_MODAL_ID = 'modal-quick-visit';

  // 그림은 모두 여행정령 모듈이 그린다(v2.9.1). 이름을 모르면 빈 문자열이다.
  const iconHtml = name => ns().TravelSpirit.iconHtml(name);
  const tagIconHtml = tag => ns().TravelSpirit.tagIconHtml(tag);
  const visibilityIconHtml = id => ns().TravelSpirit.visibilityIconHtml(id);
  const poseHtml = name => ns().TravelSpirit.poseHtml(name);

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

  const LEVEL_LABEL = Object.freeze({
    country: '국가',
    city: '시·도/도시',
    district: '시·군·구/장소'
  });

  const ui = {
    tab: 'domestic',
    selectedSidoId: null,
    selectedRegionId: null,
    includeDerived: true,
    samplePreview: false,
    sidoChildFilter: 'all',
    sidoChildQuery: '',
    overseasMacro: 'all',
    overseasQuery: '',
    listFilter: 'all',
    listTagFilter: 'all',
    mapBusy: false
  };

  const quick = {
    editVisitId: '',
    regionId: '',
    searchQuery: '',
    date: '',
    oneLine: '',
    revisit: false,
    recommend: false,
    wishlist: false,
    tags: [],
    companion: '',
    mood: '',
    tripId: '',
    photo: '',
    saving: false,
    pickingFromMap: false
  };

  const notify = (msg, ms = 3000) => {
    if (typeof root.showToast === 'function') root.showToast(msg, ms);
  };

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
    if (!domain) return null;
    return domain.resolveTimelineAndStats(currentPlaceState(), currentTrips(), { includeDerived: ui.includeDerived });
  }

  function visitedColorLevel(entry) {
    if (!entry || !entry.visited) return 0;
    if (entry.visitCount >= 3 || (entry.revisit && entry.recommend)) return 3;
    if (entry.visitCount >= 2 || entry.revisit || entry.recommend) return 2;
    return 1;
  }

  function statusForSido(sidoProg) {
    return sidoProg?.status || 'none';
  }

  function statusForRegion(entry) {
    if (!entry) return 'none';
    if (entry.visited) return 'visited';
    if (entry.wishlisted) return 'wishlist';
    return 'none';
  }

  function recentManualRegionIds(placeState, limit = 6) {
    const seen = new Set();
    const out = [];
    const sorted = [...(placeState.visits || [])]
      .filter(v => v && v.isSample !== true)
      .sort((a, b) => String(b.updatedAt || b.createdAt || b.date || '').localeCompare(String(a.updatedAt || a.createdAt || a.date || '')));
    for (const v of sorted) {
      if (!v.regionId || seen.has(v.regionId)) continue;
      seen.add(v.regionId);
      out.push(v.regionId);
      if (out.length >= limit) break;
    }
    return out;
  }

  function ensureVisitMapModal() {
    let modal = $(MAP_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = MAP_MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = [
      '<div class="sheet-scrim" data-on-click="visitMap.close"></div>',
      '<section class="sheet-box max-w-2xl w-full p-4 sm:p-5 space-y-3 max-h-[90vh] flex flex-col bg-[var(--surface)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="visit-map-modal-title">',
      '  <div class="sheet-handle sm:hidden shrink-0"></div>',
      '  <header class="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3 shrink-0">',
      '    <div class="min-w-0">',
      `      <h3 id="visit-map-modal-title" class="text-base font-black text-[var(--ink)] truncate">${iconHtml('map')} 내 방문 지도</h3>`,
      '      <p class="text-[11px] text-[var(--ink2)] truncate">어디를 갔는지보다, 어떤 장소에 끌리는지</p>',
      '    </div>',
      '    <div class="flex items-center gap-1.5 shrink-0">',
      '      <button type="button" id="vm-header-quick-btn" data-on-click="visitMap.openQuickFromMap" class="vm-btn vm-btn-primary vm-btn-sm"><i class="fa-solid fa-bolt" aria-hidden="true"></i><span>10초 기록</span></button>',
      '      <button type="button" data-on-click="visitMap.close" class="vm-btn vm-btn-sm" aria-label="방문 지도 창 닫기">✕</button>',
      '    </div>',
      '  </header>',
      '  <div id="visit-map-modal-body" class="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 custom-scrollbar"></div>',
      '</section>'
    ].join('');
    document.body.append(modal);
    return modal;
  }

  function ensureQuickVisitModal() {
    let modal = $(QUICK_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = QUICK_MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = [
      '<div class="sheet-scrim" data-on-click="visitMap.closeQuick"></div>',
      '<section class="sheet-box max-w-lg w-full p-4 sm:p-5 space-y-3 max-h-[90vh] flex flex-col bg-[var(--surface)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="quick-visit-modal-title">',
      '  <div class="sheet-handle sm:hidden shrink-0"></div>',
      '  <header class="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3 shrink-0">',
      `    ${poseHtml('pencil')}`,
      '    <div class="min-w-0 flex-1">',
      '      <h3 id="quick-visit-modal-title" class="text-base font-black text-[var(--ink)] truncate">10초 방문 기록</h3>',
      '      <p class="text-[11px] text-[var(--ink2)] truncate">지역을 고르고 한 줄과 끌림만 남기면 바로 저장됩니다</p>',
      '    </div>',
      '    <button type="button" data-on-click="visitMap.closeQuick" class="vm-btn vm-btn-sm" aria-label="10초 기록 창 닫기">✕</button>',
      '  </header>',
      '  <div id="quick-visit-modal-body" class="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 custom-scrollbar"></div>',
      '</section>'
    ].join('');
    document.body.append(modal);
    return modal;
  }

  function tagsPillsHtml(tags) {
    const domain = ns().TravelPlaces;
    const tagMap = new Map((domain?.PLACE_TAGS || []).map(t => [t.id, t]));
    return (tags || []).map(id => {
      const info = tagMap.get(id);
      const label = info ? info.label : id;
      return `<span class="px-2 py-0.5 rounded-full bg-[var(--surface2)] border border-[var(--line)] text-[11px] font-bold text-[var(--ink2)]">${tagIconHtml(id)} ${escapeHtml(label)}</span>`;
    }).join('');
  }

  // ── 1. 허브 진입 배너 (#hub-visit-map-banner) ──
  function renderHubBanner() {
    const slot = $('hub-visit-map-banner');
    if (!slot) return null;
    const snap = snapshot();
    if (!snap) return null;
    const c = snap.counts;
    const essaySummary = ns().TravelEssays && ns().EssayStore
      ? ns().TravelEssays.summarizeEssays(ns().EssayStore.getState())
      : { total: 0 };
    const subText = c.totalRegions === 0 && c.wishlistCount === 0 && essaySummary.total === 0
      ? '일정 없이도 다녀온 곳과 끌린 곳, 에세이를 모아 둡니다'
      : `국내 시군구 ${c.domesticSigunguVisited}/${c.domesticSigunguTotal} · 해외 ${c.overseasRegions}곳 · 찜 ${c.wishlistCount}곳 · 에세이 ${essaySummary.total}편 (예시 제외)`;

    slot.innerHTML = [
      '<section class="vm-hub-banner" aria-label="방문 지도 · 에세이 및 10초 기록">',
      '  <div class="vm-hub-map">',
      `    ${poseHtml('pin')}`,
      '    <div class="vm-hub-meta">',
      '      <h2 class="vm-hub-title">내 방문 지도</h2>',
      `      <span class="vm-hub-badge">방문 ${Number(c.totalRegions)}곳 · 찜 ${Number(c.wishlistCount)}곳 · 에세이 ${Number(essaySummary.total)}편</span>`,
      `      <p class="vm-hub-sub">${escapeHtml(subText)}</p>`,
      '      <div class="vm-hub-actions">',
      `        <button type="button" id="btn-hub-open-visit-map" data-on-click="visitMap.open" class="vm-btn vm-btn-ghost">${iconHtml('map')}<span>지도 보기</span></button>`,
      `        <button type="button" id="btn-hub-open-essays" data-on-click="essay.open" class="vm-btn vm-btn-ghost">${iconHtml('book')}<span>에세이</span></button>`,
      '      </div>',
      '    </div>',
      '  </div>',
      '  <button type="button" id="btn-hub-quick-visit" data-on-click="visitMap.openQuick" class="vm-hub-quick">',
      `    ${poseHtml('pencil')}`,
      '    <span class="vm-hub-quick-text"><strong>10초 기록</strong><span>다녀온 곳과 한 줄이면 끝나요</span></span>',
      '    <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>',
      '  </button>',
      '</section>'
    ].join('');
    return snap;
  }

  // ── 2. 방문 지도 SVG 및 패널 ──
  // 경계선은 처음 열 때 받는다(v2.7.0). 받는 동안에도 같은 크기의 빈 지도와 지역 이름을 두어 화면이 밀리지 않게 한다.
  const mapPathOf = id => ns().KoreaMapPaths?.[id] || '';

  function mapStageHtml(snap, mapData, sido = null) {
    const svgHtml = sido ? sidoDetailMapSvg(snap, mapData, sido) : nationalMapSvg(snap, mapData);
    if (ns().KoreaMapLoader.ready()) return svgHtml;
    const noticeHtml = ui.mapFailed
      ? '<span>지도 그림을 받지 못했습니다. 아래 지역 이름으로는 그대로 기록할 수 있습니다.</span><button type="button" class="vm-btn vm-btn-sm" data-on-click="visitMap.retryMap">지도 다시 받기</button>'
      : '<span>지도 그림을 받는 중입니다. 아래 지역 이름으로 바로 고를 수 있습니다.</span>';
    return `${svgHtml}<div class="vm-map-loading" role="status">${noticeHtml}</div>`;
  }

  // 지도 자리만 바꾼다. 창 전체를 다시 그리면 그 사이 적던 장소 이름과 검색어의 초점이 사라진다.
  function redrawMapStage() {
    const wrap = $(MAP_MODAL_ID)?.querySelector('.vm-svg-wrap'), mapData = ns().KoreaMapData;
    const snap = wrap && mapData ? snapshot() : null;
    if (!snap) return;
    wrap.innerHTML = mapStageHtml(snap, mapData, ui.selectedSidoId ? (mapData.sidos.find(s => s.id === ui.selectedSidoId) || mapData.sidos[0]) : null);
  }

  function ensureMapPaths() {
    const loader = ns().KoreaMapLoader;
    if (loader.ready() || ui.mapFailed) return;
    loader.load().then(() => { ui.mapFailed = false; }, () => { ui.mapFailed = true; }).then(redrawMapStage);
  }

  function retryMap() {
    ui.mapFailed = false;
    redrawMapStage();
    ensureMapPaths();
  }

  function nationalMapSvg(snap, mapData) {
    const sidoById = new Map(snap.sidoProgress.map(p => [p.sidoId, p]));
    const pathsHtml = (mapData.sidos || []).map(s => {
      const prog = sidoById.get(s.id);
      const st = statusForSido(prog);
      const lvl = st === 'visited'
        ? (prog.visitedSigunguCount >= 5 ? 3 : (prog.visitedSigunguCount >= 2 ? 2 : 1))
        : 0;
      const aria = `${s.name} — 방문 시군구 ${prog?.visitedSigunguCount || 0}/${s.sigunguIds.length}${st === 'wishlist' ? ' · 찜 포함' : ''}`;
      return `<path class="vm-region-path" data-on-click="visitMap.selectSido" data-sido-id="${escapeHtml(s.id)}" data-state="${escapeHtml(st)}" data-level="${Number(lvl)}" role="button" tabindex="0" aria-label="${escapeHtml(aria)}" d="${escapeHtml(mapPathOf(s.id))}"><title>${escapeHtml(aria)}</title></path>`;
    }).join('');

    const labelsHtml = (mapData.sidos || []).map(s => {
      const prog = sidoById.get(s.id);
      const text = prog && prog.visitedSigunguCount > 0 ? `${s.shortName} ${prog.visitedSigunguCount}` : s.shortName;
      return `<text class="vm-map-label" x="${Number(s.nationalCx)}" y="${Number(s.nationalCy)}">${escapeHtml(text)}</text>`;
    }).join('');

    return `<svg class="vm-svg-map" data-map-level="national" viewBox="${escapeHtml(mapData.meta.nationalViewBox)}" role="img" aria-label="대한민국 17개 시·도 방문 지도">${pathsHtml}${labelsHtml}</svg>`;
  }

  function sidoDetailMapSvg(snap, mapData, sido) {
    const sigungus = (mapData.sigungus || []).filter(g => g.sidoId === sido.id);
    const pathsHtml = sigungus.map(g => {
      const entry = snap.regionStates.get(g.id);
      const st = statusForRegion(entry);
      const lvl = visitedColorLevel(entry);
      const statusText = st === 'visited' ? `방문 ${entry.visitCount}회` : (st === 'wishlist' ? '찜' : '미방문');
      const aria = `${sido.shortName} ${g.name} — ${statusText}`;
      return `<path class="vm-region-path" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(g.id)}" data-state="${escapeHtml(st)}" data-level="${Number(lvl)}" role="button" tabindex="0" aria-label="${escapeHtml(aria)}" d="${escapeHtml(mapPathOf(g.id))}"><title>${escapeHtml(aria)}</title></path>`;
    }).join('');

    const showAllLabels = sigungus.length <= 16;
    const labelsHtml = sigungus
      .filter(g => showAllLabels || statusForRegion(snap.regionStates.get(g.id)) !== 'none')
      .map(g => `<text class="vm-map-label" x="${Number(g.cx)}" y="${Number(g.cy)}">${escapeHtml(g.shortName)}</text>`)
      .join('');

    return `<svg class="vm-svg-map" data-map-level="sido" data-sido-id="${escapeHtml(sido.id)}" viewBox="${escapeHtml(sido.viewBox)}" role="img" aria-label="${escapeHtml(sido.name)} 시·군·구 방문 지도">${pathsHtml}${labelsHtml}</svg>`;
  }

  function samplePreviewPanelHtml() {
    if (!ui.samplePreview) return '';
    const samples = ns().TravelPlaces?.SAMPLE_PREVIEW_VISITS || [];
    const itemsHtml = samples.map(item => [
      '<div class="vm-visit-card">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      `    <div class="flex items-center gap-1.5"><span class="vm-sample-pill">예시</span><strong class="text-xs">${escapeHtml(item.regionName)}</strong></div>`,
      `    <span class="text-[11px] text-[var(--ink2)] font-mono">${escapeHtml(item.date)}</span>`,
      '  </div>',
      `  <p class="text-xs text-[var(--ink)]">${escapeHtml(item.oneLine)}</p>`,
      `  <div class="flex items-center gap-1.5 flex-wrap">${tagsPillsHtml(item.tags)}</div>`,
      '</div>'
    ].join('')).join('');

    return [
      '<section id="vm-sample-preview-box" class="p-3 rounded-2xl border border-dashed border-[var(--vm-wish-stroke)] bg-[var(--vm-wish-fill)]/30 space-y-2">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <div class="flex items-center gap-1.5"><span class="vm-sample-pill">예시</span><strong class="text-xs text-[var(--ink)]">예시 데이터 미리보기</strong></div>',
      '    <span class="text-[11px] font-bold text-[var(--ink2)]">지도 색칠·방문 수·통계에서 제외됩니다</span>',
      '  </div>',
      `  <div class="space-y-2">${itemsHtml}</div>`,
      '</section>'
    ].join('');
  }

  function domesticTabHtml(snap) {
    const mapData = ns().KoreaMapData;
    if (!mapData) return '<p class="text-xs text-[var(--ink2)]">국내 지도 데이터를 불러오는 중입니다.</p>';

    if (!ui.selectedSidoId) {
      const sidoChipsHtml = (snap.sidoProgress || []).map(p => {
        const label = p.visitedSigunguCount > 0 ? `${p.shortName} ${p.visitedSigunguCount}/${p.totalSigunguCount}` : `${p.shortName} 0/${p.totalSigunguCount}`;
        const wishMark = p.wishlistCount > 0 && p.status !== 'visited' ? ' ♥\uFE0E' : '';
        return `<button type="button" class="vm-chip" data-on-click="visitMap.selectSido" data-sido-id="${escapeHtml(p.sidoId)}" data-state="${escapeHtml(p.status)}"><span>${escapeHtml(label)}${escapeHtml(wishMark)}</span><i class="fa-solid fa-chevron-right text-[10px] opacity-60" aria-hidden="true"></i></button>`;
      }).join('');

      return [
        '<div class="space-y-3">',
        '  <div class="vm-map-stage">',
        '    <div class="vm-map-toolbar">',
        '      <span class="text-xs font-extrabold text-[var(--ink)]">시·도를 눌러 시·군·구 지도를 여세요</span>',
        '      <div class="vm-legend"><span class="vm-legend-item"><span class="vm-legend-swatch vm-legend-visited"></span>방문</span><span class="vm-legend-item"><span class="vm-legend-swatch vm-legend-wish"></span>찜</span><span class="vm-legend-item"><span class="vm-legend-swatch vm-legend-none"></span>미방문</span></div>',
        '    </div>',
        `    <div class="vm-svg-wrap">${mapStageHtml(snap, mapData)}</div>`,
        `    <p class="vm-credit">지도 경계: ${escapeHtml(mapData.meta.source)}</p>`,
        '  </div>',
        '  <div class="space-y-1.5">',
        '    <div class="text-xs font-extrabold text-[var(--ink)]">전국 17개 시·도 바로가기</div>',
        `    <div class="vm-chip-grid">${sidoChipsHtml}</div>`,
        '  </div>',
        '</div>'
      ].join('');
    }

    const sido = mapData.sidos.find(s => s.id === ui.selectedSidoId) || mapData.sidos[0];
    const prog = snap.sidoProgress.find(p => p.sidoId === sido.id) || { visitedSigunguCount: 0, totalSigunguCount: 0, hasSidoDirectVisit: false };
    const sigungus = mapData.sigungus.filter(g => g.sidoId === sido.id);
    const customChildren = snap.catalog.all.filter(r => r.isCustom && r.sidoId === sido.id && r.isSample !== true);
    const allChildren = [...sigungus.map(g => snap.catalog.byId.get(g.id)).filter(Boolean), ...customChildren];

    const q = ui.sidoChildQuery.trim().toLowerCase();
    const filtered = allChildren.filter(reg => {
      const entry = snap.regionStates.get(reg.id);
      const st = statusForRegion(entry);
      if (ui.sidoChildFilter !== 'all' && st !== ui.sidoChildFilter) return false;
      if (q && !reg.name.toLowerCase().includes(q) && !String(reg.shortName || '').toLowerCase().includes(q)) return false;
      return true;
    });

    const chipsHtml = filtered.map(reg => {
      const entry = snap.regionStates.get(reg.id);
      const st = statusForRegion(entry);
      const badge = st === 'visited' ? ` (${entry.visitCount})` : (st === 'wishlist' ? ' ♥\uFE0E' : '');
      return `<button type="button" class="vm-chip" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(reg.id)}" data-state="${escapeHtml(st)}"><span>${escapeHtml(reg.name)}${escapeHtml(badge)}</span></button>`;
    }).join('');

    const sidoDirectNoticeHtml = prog.hasSidoDirectVisit
      ? `<div class="p-2.5 rounded-xl bg-[var(--surface2)] border border-[var(--line)] flex items-center justify-between gap-2 flex-wrap"><span class="text-xs text-[var(--ink)]">완료 여행에서 <strong>${escapeHtml(sido.name)}</strong> 단위 방문이 도출됐습니다. 세부 시군구를 눌러 기록을 더할 수 있어요.</span><button type="button" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(sido.id)}" class="vm-btn vm-btn-sm">시·도 기록 보기</button></div>`
      : '';

    const filterBtnsHtml = [
      ['all', '전체'],
      ['visited', '방문'],
      ['wishlist', '찜'],
      ['none', '미방문']
    ].map(([key, label]) => `<button type="button" class="vm-chip" data-on-click="visitMap.setSidoFilter" data-filter="${escapeHtml(key)}" aria-pressed="${ui.sidoChildFilter === key ? 'true' : 'false'}">${escapeHtml(label)}</button>`).join('');

    return [
      '<div class="space-y-3">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <div class="flex items-center gap-2 min-w-0">',
      '      <button type="button" id="vm-back-national" data-on-click="visitMap.backToNational" class="vm-btn vm-btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i><span>전국</span></button>',
      `      <div class="min-w-0"><strong class="text-sm font-black">${escapeHtml(sido.name)}</strong><div class="text-[11px] text-[var(--ink2)]">방문 시군구 ${Number(prog.visitedSigunguCount)} / ${Number(prog.totalSigunguCount)}</div></div>`,
      '    </div>',
      `    <button type="button" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(sido.id)}" class="vm-btn vm-btn-sm">시·도 상세/찜</button>`,
      '  </div>',
      sidoDirectNoticeHtml,
      '  <div class="vm-map-stage">',
      '    <div class="vm-map-toolbar">',
      '      <span class="text-xs font-bold text-[var(--ink2)]">시·군·구를 눌러 방문 기록을 남기세요</span>',
      '      <div class="vm-legend"><span class="vm-legend-item"><span class="vm-legend-swatch vm-legend-visited"></span>방문</span><span class="vm-legend-item"><span class="vm-legend-swatch vm-legend-wish"></span>찜</span><span class="vm-legend-item"><span class="vm-legend-swatch vm-legend-none"></span>미방문</span></div>',
      '    </div>',
      `    <div class="vm-svg-wrap">${mapStageHtml(snap, mapData, sido)}</div>`,
      `    <p class="vm-credit">지도 경계: ${escapeHtml(mapData.meta.source)}</p>`,
      '  </div>',
      '  <div class="space-y-2">',
      `    <div class="vm-chip-grid">${filterBtnsHtml}</div>`,
      `    <input id="vm-sido-child-search" type="search" class="vm-field" data-on-input="visitMap.searchSidoChild" value="${escapeHtml(ui.sidoChildQuery)}" placeholder="${escapeHtml(sido.shortName)} 내 시·군·구 이름 검색" aria-label="시군구 검색">`,
      `    <div class="vm-chip-grid">${chipsHtml || '<p class="text-xs text-[var(--ink2)]">조건에 맞는 지역이 없습니다.</p>'}</div>`,
      '  </div>',
      '  <details class="p-3 rounded-xl border border-[var(--line)] bg-[var(--surface2)]">',
      '    <summary class="text-xs font-bold cursor-pointer">+ 세부 동네·장소 직접 추가</summary>',
      '    <div class="mt-2 flex items-center gap-2 flex-wrap">',
      '      <input id="vm-custom-region-name" type="text" class="vm-field flex-1" placeholder="예: 주문진, 성산일출봉" aria-label="새 동네나 장소 이름">',
      `      <button type="button" id="vm-custom-region-add" data-on-click="visitMap.addCustomUnderParent" data-parent-id="${escapeHtml(sido.id)}" class="vm-btn vm-btn-primary vm-btn-sm">추가</button>`,
      '    </div>',
      '  </details>',
      '</div>'
    ].join('');
  }

  function overseasTabHtml(snap) {
    const q = ui.overseasQuery.trim().toLowerCase();
    const countries = snap.catalog.all.filter(r => r.level === 'country' && r.countryCode !== 'KR');
    const filtered = countries
      .filter(c => {
        if (ui.overseasMacro !== 'all' && c.macroRegion !== ui.overseasMacro) return false;
        if (!q) return true;
        const cities = snap.catalog.all.filter(x => x.level === 'city' && x.parentId === c.id);
        return c.name.toLowerCase().includes(q)
          || (c.aliases || []).some(a => a.toLowerCase().includes(q))
          || cities.some(ct => ct.name.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const ea = snap.regionStates.get(a.id);
        const eb = snap.regionStates.get(b.id);
        const score = e => (e?.visited ? 2 : 0) + (e?.wishlisted ? 1 : 0);
        return score(eb) - score(ea) || a.name.localeCompare(b.name, 'ko');
      });

    const macroBtnsHtml = MACRO_REGIONS.map(m => `<button type="button" class="vm-chip" data-on-click="visitMap.setOverseasMacro" data-macro="${escapeHtml(m.id)}" aria-pressed="${ui.overseasMacro === m.id ? 'true' : 'false'}">${escapeHtml(m.label)}</button>`).join('');

    const cardsHtml = filtered.slice(0, 40).map(country => {
      const entry = snap.regionStates.get(country.id);
      const cities = snap.catalog.all.filter(r => r.parentId === country.id);
      const matchedCities = q ? cities.filter(ct => ct.name.toLowerCase().includes(q) || Boolean(snap.regionStates.get(ct.id))) : cities.slice(0, 8);
      const visitedCityCount = cities.filter(ct => snap.regionStates.get(ct.id)?.visited).length;
      const cityChipsHtml = matchedCities.map(ct => {
        const ce = snap.regionStates.get(ct.id);
        const st = statusForRegion(ce);
        return `<button type="button" class="vm-chip" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(ct.id)}" data-state="${escapeHtml(st)}">${escapeHtml(ct.name)}${ce?.visited ? ` (${Number(ce.visitCount)})` : (ce?.wishlisted ? ` ${iconHtml('heart')}` : '')}</button>`;
      }).join('');
      const st = statusForRegion(entry);
      return [
        '<div class="p-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] space-y-2">',
        '  <div class="flex items-center justify-between gap-2 flex-wrap">',
        `    <button type="button" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(country.id)}" class="vm-btn vm-btn-sm" data-state="${escapeHtml(st)}"><span>${T.TravelSpirit.emblemHtml(country.flag, 'globe')} ${escapeHtml(country.name)}</span>${visitedCityCount > 0 ? `<span class="text-[11px] opacity-80">도시 ${Number(visitedCityCount)}곳</span>` : ''}</button>`,
        `    <div class="flex items-center gap-1.5"><button type="button" data-on-click="visitMap.toggleWishlist" data-region-id="${escapeHtml(country.id)}" class="vm-btn vm-btn-sm" aria-pressed="${entry?.wishlisted ? 'true' : 'false'}">${iconHtml('heart')} ${entry?.wishlisted ? '찜됨' : '찜'}</button><button type="button" data-on-click="visitMap.openQuickForRegion" data-region-id="${escapeHtml(country.id)}" class="vm-btn vm-btn-primary vm-btn-sm">기록</button></div>`,
        '  </div>',
        cityChipsHtml ? `<div class="vm-chip-grid">${cityChipsHtml}</div>` : '',
        '</div>'
      ].join('');
    }).join('');

    return [
      '<div class="space-y-3">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <p class="text-xs font-bold text-[var(--ink2)]">해외는 국가·도시 단위로 기록하고 세계 노선도와 이어집니다.</p>',
      '    <button type="button" data-on-click="visitMap.openWorldRouteMap" class="vm-btn vm-btn-sm"><i class="fa-solid fa-earth-americas" aria-hidden="true"></i><span>세계 노선도</span></button>',
      '  </div>',
      `  <input id="vm-overseas-search" type="search" class="vm-field" data-on-input="visitMap.searchOverseas" value="${escapeHtml(ui.overseasQuery)}" placeholder="국가 또는 해외 도시 검색 (예: 일본, 교토, 파리)" aria-label="해외 국가 및 도시 검색">`,
      `  <div class="vm-chip-grid">${macroBtnsHtml}</div>`,
      `  <div class="space-y-2">${cardsHtml || '<p class="text-xs text-[var(--ink2)]">검색 결과에 맞는 국가가 없습니다.</p>'}</div>`,
      '</div>'
    ].join('');
  }

  function listTabHtml(snap) {
    const domain = ns().TravelPlaces;
    const entries = [...snap.regionStates.values()].filter(e => e.visited || e.wishlisted);
    const filtered = entries.filter(e => {
      if (ui.listFilter === 'visited' && !e.visited) return false;
      if (ui.listFilter === 'wishlist' && !e.wishlisted) return false;
      if (ui.listFilter === 'revisit' && !e.revisit) return false;
      if (ui.listFilter === 'recommend' && !e.recommend) return false;
      if (ui.listTagFilter !== 'all' && !(e.tags || []).includes(ui.listTagFilter)) return false;
      return true;
    }).sort((a, b) => String(b.latestDate || '').localeCompare(String(a.latestDate || '')) || b.visitCount - a.visitCount);

    const filterBtnsHtml = [
      ['all', '전체'],
      ['visited', '방문'],
      ['wishlist', '찜', 'heart'],
      ['revisit', '또 가고 싶다', 'repeat'],
      ['recommend', '추천한다', 'thumb']
    ].map(([k, label, icon]) => `<button type="button" class="vm-chip" data-on-click="visitMap.setListFilter" data-filter="${escapeHtml(k)}" aria-pressed="${ui.listFilter === k ? 'true' : 'false'}">${iconHtml(icon)} ${escapeHtml(label)}</button>`).join('');

    const tagFilterBtnsHtml = [
      `<button type="button" class="vm-tag-btn" data-on-click="visitMap.setListTagFilter" data-tag-id="all" aria-pressed="${ui.listTagFilter === 'all' ? 'true' : 'false'}">전체 태그</button>`,
      ...(domain?.PLACE_TAGS || []).map(tag => `<button type="button" class="vm-tag-btn" data-on-click="visitMap.setListTagFilter" data-tag-id="${escapeHtml(tag.id)}" aria-pressed="${ui.listTagFilter === tag.id ? 'true' : 'false'}">${tagIconHtml(tag.id)} ${escapeHtml(tag.label)}</button>`)
    ].join('');

    const rowsHtml = filtered.map(e => {
      const reg = e.region;
      const latestLine = e.visits[0]?.oneLine || e.wishlistReason || '';
      return [
        `<button type="button" data-on-click="visitMap.selectRegion" data-region-id="${escapeHtml(e.regionId)}" class="vm-search-item">`,
        '  <div class="min-w-0 flex-1">',
        `    <div class="flex items-center gap-1.5 flex-wrap"><span class="text-xs font-black">${T.TravelSpirit.emblemHtml(reg?.flag)} ${escapeHtml(reg?.name || e.regionId)}</span><span class="text-[11px] text-[var(--ink2)]">${escapeHtml(reg?.pathLabel || '')}</span></div>`,
        latestLine ? `<div class="text-xs text-[var(--ink2)] truncate mt-0.5">${escapeHtml(latestLine)}</div>` : '',
        '  </div>',
        '  <div class="flex items-center gap-1 shrink-0">',
        e.visited ? `<span class="px-2 py-0.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent)] text-[11px] font-bold">방문 ${Number(e.visitCount)}</span>` : '',
        e.wishlisted ? `<span class="text-xs" role="img" aria-label="찜">${iconHtml('heart')}</span>` : '',
        e.revisit ? `<span class="text-xs" role="img" aria-label="또 가고 싶다">${iconHtml('repeat')}</span>` : '',
        e.recommend ? `<span class="text-xs" role="img" aria-label="추천한다">${iconHtml('thumb')}</span>` : '',
        '  </div>',
        '</button>'
      ].join('');
    }).join('');

    return [
      '<div class="space-y-3">',
      `  <div class="vm-chip-grid">${filterBtnsHtml}</div>`,
      `  <div class="vm-tag-row">${tagFilterBtnsHtml}</div>`,
      `  <div class="space-y-2">${rowsHtml || '<p class="text-xs text-[var(--ink2)] py-4 text-center">아직 조건에 맞는 기록이 없습니다. 상단 10초 기록으로 첫 지역을 남겨 보세요.</p>'}</div>`,
      '</div>'
    ].join('');
  }

  function visitEssayActionHtml(visit, regionId, essayDomain, essayState) {
    if (!essayDomain) return '';
    const linked = essayState ? essayDomain.findEssayByVisitId(essayState, visit.id) : null;
    if (linked) {
      return `<button type="button" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(linked.id)}" class="vm-btn vm-btn-sm">${iconHtml('book')} 연결된 에세이</button>`;
    }
    return `<button type="button" data-on-click="essay.growFromVisit" data-visit-id="${escapeHtml(visit.id)}" data-region-id="${escapeHtml(regionId)}" class="vm-btn vm-btn-sm">${iconHtml('pencil')} 에세이로 키우기</button>`;
  }

  function regionEssaysSectionHtml(regionId, essayDomain, essayState) {
    if (!essayDomain) return '';
    const items = essayDomain.getEssaysByRegion(essayState, regionId);
    const visModes = essayDomain.VISIBILITY_MODES || {};
    const listHtml = items.map(item => {
      const v = visModes[item.visibility] || visModes.private || { label: '비공개' };
      return [
        '<article class="es-card">',
        '  <div class="flex items-center justify-between gap-2 flex-wrap">',
        `    <div class="flex items-center gap-1.5 flex-wrap"><span class="es-vis-pill" data-vis="${escapeHtml(item.visibility)}">${visibilityIconHtml(item.visibility)} ${escapeHtml(v.label)}</span><span class="text-[11px] font-mono text-[var(--ink2)]">${escapeHtml(item.date)}</span></div>`,
        '    <div class="flex items-center gap-1.5">',
        `      <button type="button" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(item.id)}" class="vm-btn vm-btn-sm">${iconHtml('letter')} 엽서</button>`,
        `      <button type="button" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(item.id)}" class="vm-btn vm-btn-sm">읽기</button>`,
        '    </div>',
        '  </div>',
        `  <strong class="text-xs font-black text-[var(--ink)]">${escapeHtml(item.title)}</strong>`,
        item.oneLine ? `<p class="text-xs text-[var(--ink2)] leading-relaxed">“${escapeHtml(item.oneLine)}”</p>` : '',
        '</article>'
      ].join('');
    }).join('');

    return [
      '<section id="vm-detail-essays-section" class="es-region-section">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      `    <div class="text-xs font-extrabold text-[var(--ink)]">이 지역의 내 에세이 (${Number(items.length)}편 · 예시 제외)</div>`,
      `    <button type="button" id="vm-detail-write-essay" data-on-click="essay.openNew" data-region-id="${escapeHtml(regionId)}" class="vm-btn vm-btn-sm">+ 이 지역 에세이</button>`,
      '  </div>',
      `  <div class="space-y-2">${listHtml || '<p class="text-xs text-[var(--ink2)]">아직 이 지역에 모인 에세이가 없습니다. 위 방문 기록의 “에세이로 키우기”나 우측 버튼으로 써 보세요.</p>'}</div>`,
      '</section>'
    ].join('');
  }

  function regionDetailHtml(snap, regionId) {
    const domain = ns().TravelPlaces;
    const essayDomain = ns().TravelEssays;
    const essayState = ns().EssayStore?.getState?.() || null;
    const reg = snap.catalog.byId.get(regionId) || { id: regionId, name: regionId, pathLabel: regionId, flag: '📍', level: 'district', tags: [] };
    const entry = snap.regionStates.get(regionId) || { visited: false, visitCount: 0, wishlisted: false, wishlistReason: '', revisit: false, recommend: false, tags: reg.tags || [], visits: [] };
    const activeTags = entry.tags || reg.tags || [];

    const tagTogglesHtml = (domain?.PLACE_TAGS || []).map(tag => {
      const active = activeTags.includes(tag.id);
      return `<button type="button" class="vm-tag-btn" data-on-click="visitMap.toggleDetailTag" data-region-id="${escapeHtml(regionId)}" data-tag-id="${escapeHtml(tag.id)}" aria-pressed="${active ? 'true' : 'false'}">${tagIconHtml(tag.id)} ${escapeHtml(tag.label)}</button>`;
    }).join('');

    const visitsHtml = entry.visits.map(v => {
      const isDerived = v.source === 'derived';
      const photoHtml = v.photo ? `<img src="${escapeHtml(v.photo)}" alt="${escapeHtml(reg.name)} 방문 사진" class="vm-visit-photo">` : '';
      const metaBadgesHtml = [
        v.companion ? `<span class="px-2 py-0.5 rounded-full bg-[var(--surface2)] text-[11px] font-bold">${iconHtml('people')} ${escapeHtml(v.companion)}</span>` : '',
        v.mood ? `<span class="px-2 py-0.5 rounded-full bg-[var(--surface2)] text-[11px] font-bold">${iconHtml('bubble')} ${escapeHtml(v.mood)}</span>` : '',
        v.signals?.revisit ? `<span class="px-2 py-0.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent)] text-[11px] font-bold">${iconHtml('repeat')} 또 가고 싶다</span>` : '',
        v.signals?.recommend ? `<span class="px-2 py-0.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent)] text-[11px] font-bold">${iconHtml('thumb')} 추천한다</span>` : ''
      ].filter(Boolean).join('');

      const growHtml = visitEssayActionHtml(v, regionId, essayDomain, essayState);
      const actionsHtml = isDerived
        ? `<div class="flex items-center gap-1.5 flex-wrap">${growHtml}<button type="button" data-on-click="visitMap.openLinkedTrip" data-trip-id="${escapeHtml(v.tripId)}" class="vm-btn vm-btn-sm">연결된 여정 열기</button></div>`
        : `<div class="flex items-center gap-1.5 flex-wrap">${growHtml}<button type="button" data-on-click="visitMap.editVisit" data-visit-id="${escapeHtml(v.id)}" class="vm-btn vm-btn-sm">수정</button><button type="button" data-on-click="visitMap.deleteVisit" data-visit-id="${escapeHtml(v.id)}" class="vm-btn vm-btn-sm">삭제</button></div>`;

      return [
        '<article class="vm-visit-card">',
        '  <div class="flex items-center justify-between gap-2 flex-wrap">',
        `    <div class="flex items-center gap-1.5 flex-wrap"><span class="text-xs font-mono font-bold text-[var(--ink)]">${escapeHtml(v.date || '날짜 미기재')}</span><span class="px-2 py-0.5 rounded-full bg-[var(--surface2)] text-[11px] font-bold text-[var(--ink2)]">${isDerived ? '완료 여행 도출' : '직접 기록'}</span></div>`,
        `    ${actionsHtml}`,
        '  </div>',
        v.oneLine ? `<p class="text-sm font-semibold text-[var(--ink)] leading-relaxed">${escapeHtml(v.oneLine)}</p>` : '<p class="text-xs text-[var(--ink2)]">방문 체크인</p>',
        photoHtml,
        metaBadgesHtml ? `<div class="flex items-center gap-1.5 flex-wrap">${metaBadgesHtml}</div>` : '',
        isDerived ? '<p class="text-[11px] text-[var(--ink2)]">완료된 여행에서 자동 도출된 발자취입니다. 원본 여행은 변경되지 않습니다.</p>' : '',
        '</article>'
      ].join('');
    }).join('');

    const wishlistReasonHtml = entry.wishlisted ? [
      '<div class="flex items-center gap-2 flex-wrap">',
      `  <input id="vm-wishlist-reason" type="text" class="vm-field flex-1" value="${escapeHtml(entry.wishlistReason || '')}" placeholder="가고 싶은 이유 한 줄 (선택)" aria-label="찜 이유 한 줄">`,
      '  <button type="button" data-on-click="visitMap.saveWishlistReason" class="vm-btn vm-btn-sm">이유 저장</button>',
      '</div>'
    ].join('') : '';

    const essaysSectionHtml = regionEssaysSectionHtml(regionId, essayDomain, essayState);

    return [
      '<div class="space-y-3">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <button type="button" id="vm-detail-back" data-on-click="visitMap.closeRegionDetail" class="vm-btn vm-btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i><span>지도로 돌아가기</span></button>',
      `    <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--surface2)] text-[var(--ink2)]">${escapeHtml(LEVEL_LABEL[reg.level] || '지역')}</span>`,
      '  </div>',
      '  <section class="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface2)] space-y-2.5">',
      '    <div class="flex items-start justify-between gap-2 flex-wrap">',
      '      <div class="min-w-0">',
      `        <h4 id="vm-detail-region-name" class="text-base font-black text-[var(--ink)]">${T.TravelSpirit.emblemHtml(reg.flag)} ${escapeHtml(reg.name)}</h4>`,
      `        <p class="text-xs text-[var(--ink2)]">${escapeHtml(reg.pathLabel || reg.name)}</p>`,
      '      </div>',
      `      <span class="text-xs font-extrabold text-[var(--accent)]">방문 ${Number(entry.visitCount)}회</span>`,
      '    </div>',
      '    <div class="flex items-center gap-2 flex-wrap">',
      `      <button type="button" id="vm-detail-quick-record" data-on-click="visitMap.openQuickForRegion" data-region-id="${escapeHtml(regionId)}" class="vm-btn vm-btn-primary flex-1"><i class="fa-solid fa-bolt" aria-hidden="true"></i><span>이 지역 10초 기록</span></button>`,
      `      <button type="button" id="vm-detail-wishlist-btn" data-on-click="visitMap.toggleWishlist" data-region-id="${escapeHtml(regionId)}" class="vm-btn" aria-pressed="${entry.wishlisted ? 'true' : 'false'}">${iconHtml('heart')} ${entry.wishlisted ? '찜 해제' : '찜(가고 싶다)'}</button>`,
      `      <button type="button" id="vm-detail-create-trip" data-on-click="visitMap.createTrip" data-region-id="${escapeHtml(regionId)}" class="vm-btn flex-1"><i class="fa-solid fa-suitcase" aria-hidden="true"></i><span>이곳으로 여행 만들기</span></button>`,
      '    </div>',
      wishlistReasonHtml,
      '  </section>',
      '  <section class="space-y-1.5">',
      '    <div class="text-xs font-extrabold text-[var(--ink)]">지역 분위기 · 종류 태그 (복수 선택)</div>',
      `    <div class="vm-tag-row">${tagTogglesHtml}</div>`,
      '  </section>',
      '  <section class="space-y-2">',
      `    <div class="text-xs font-extrabold text-[var(--ink)]">방문 기록 (${Number(entry.visits.length)}건)</div>`,
      `    <div class="space-y-2">${visitsHtml || '<p class="text-xs text-[var(--ink2)] p-3 rounded-xl border border-[var(--line)]">아직 이 지역의 방문 기록이 없습니다. 위 버튼으로 10초 만에 첫 기록을 남겨 보세요.</p>'}</div>`,
      '  </section>',
      essaysSectionHtml,
      '</div>'
    ].join('');
  }

  function renderVisitMapModal() {
    ensureVisitMapModal();
    const body = $('visit-map-modal-body');
    if (!body) return;
    const snap = snapshot();
    if (!snap) return;

    const c = snap.counts;
    const summaryHtml = [
      '<section class="vm-summary-bar">',
      '  <div class="space-y-0.5 min-w-0">',
      `    <div id="vm-summary-counts" class="font-extrabold">방문 지역 ${Number(c.totalRegions)}곳 · 국내 시군구 ${Number(c.domesticSigunguVisited)}/${Number(c.domesticSigunguTotal)} · 해외 ${Number(c.overseasRegions)}곳 · 찜 ${Number(c.wishlistCount)}곳</div>`,
      `    <div class="vm-basis-note">기준: ${escapeHtml(snap.basis.label)} (수동 ${Number(c.manualVisits)}건 · 도출 ${Number(c.derivedVisits)}건 · 중복 통합 ${Number(c.dedupedDerivedCount)}건 · 예시 제외 ${Number(c.sampleExcludedCount)}건)</div>`,
      '  </div>',
      '  <div class="flex items-center gap-1.5 flex-wrap shrink-0">',
      `    <button type="button" id="vm-toggle-derived" data-on-click="visitMap.toggleDerived" class="vm-btn vm-btn-sm" aria-pressed="${ui.includeDerived ? 'true' : 'false'}">여행 도출: ${ui.includeDerived ? '포함' : '제외'}</button>`,
      `    <button type="button" id="vm-toggle-sample" data-on-click="visitMap.toggleSamplePreview" class="vm-btn vm-btn-sm" aria-pressed="${ui.samplePreview ? 'true' : 'false'}">예시 ${ui.samplePreview ? '닫기' : '보기'}</button>`,
      '  </div>',
      '</section>'
    ].join('');

    const sampleHtml = samplePreviewPanelHtml();
    if (ui.selectedRegionId) {
      const detailHtml = regionDetailHtml(snap, ui.selectedRegionId);
      body.innerHTML = `${summaryHtml}${sampleHtml}${detailHtml}`;
      return;
    }

    const tabsHtml = [
      '<div class="vm-tabs" role="tablist" aria-label="방문 지도 보기 방식">',
      `  <button type="button" id="vm-tab-domestic" class="vm-tab-btn" data-on-click="visitMap.switchTab" data-tab="domestic" aria-pressed="${ui.tab === 'domestic' ? 'true' : 'false'}">${iconHtml('pin')} 국내 시군구</button>`,
      `  <button type="button" id="vm-tab-overseas" class="vm-tab-btn" data-on-click="visitMap.switchTab" data-tab="overseas" aria-pressed="${ui.tab === 'overseas' ? 'true' : 'false'}">${iconHtml('globe')} 해외 국가·도시</button>`,
      `  <button type="button" id="vm-tab-list" class="vm-tab-btn" data-on-click="visitMap.switchTab" data-tab="list" aria-pressed="${ui.tab === 'list' ? 'true' : 'false'}">${iconHtml('list')} 내 지역 목록</button>`,
      '</div>'
    ].join('');

    let tabBodyHtml = '';
    if (ui.tab === 'overseas') tabBodyHtml = overseasTabHtml(snap);
    else if (ui.tab === 'list') tabBodyHtml = listTabHtml(snap);
    else tabBodyHtml = domesticTabHtml(snap);

    body.innerHTML = `${summaryHtml}${sampleHtml}${tabsHtml}${tabBodyHtml}`;
    if (ui.tab === 'domestic') ensureMapPaths();
  }

  // ── 3. 10초 방문 기록 모달 (#modal-quick-visit) ──
  function captureQuickFormInputs() {
    const dateEl = $('qv-date');
    const lineEl = $('qv-one-line');
    const tripEl = $('qv-trip-select');
    if (dateEl) quick.date = dateEl.value || quick.date;
    if (lineEl) quick.oneLine = lineEl.value;
    if (tripEl) quick.tripId = tripEl.value;
  }

  function quickSearchListHtml(snap) {
    const domain = ns().TravelPlaces;
    if (!domain) return '';
    const q = quick.searchQuery.trim();
    if (!q) return '';
    const matches = domain.searchRegions(q, { placeState: currentPlaceState(), limit: 10 }, snap.catalog);
    if (!matches.length) {
      return '<p class="text-xs text-[var(--ink2)] p-2">일치하는 지역이 없습니다. 아래에서 직접 추가해 보세요.</p>';
    }
    return matches.map(reg => `<button type="button" class="vm-search-item" data-on-click="visitMap.selectQuickRegion" data-region-id="${escapeHtml(reg.id)}"><span><strong>${T.TravelSpirit.emblemHtml(reg.flag)} ${escapeHtml(reg.name)}</strong> <span class="text-[11px] text-[var(--ink2)]">${escapeHtml(reg.pathLabel)}</span></span><span class="text-[11px] font-bold text-[var(--accent)]">선택</span></button>`).join('');
  }

  function renderQuickVisitModal() {
    ensureQuickVisitModal();
    const body = $('quick-visit-modal-body');
    if (!body) return;
    const domain = ns().TravelPlaces;
    const snap = snapshot();
    if (!domain || !snap) return;

    const placeState = currentPlaceState();
    const selectedReg = quick.regionId ? snap.catalog.byId.get(quick.regionId) : null;
    const featured = domain.getFeaturedDomesticRegions(placeState, snap.catalog);
    const recentIds = recentManualRegionIds(placeState, 5);
    const recentRegs = recentIds.map(id => snap.catalog.byId.get(id)).filter(Boolean);

    const recentChipsHtml = recentRegs.map(r => `<button type="button" class="vm-chip" data-on-click="visitMap.selectQuickRegion" data-region-id="${escapeHtml(r.id)}"><span>${iconHtml('clock')} ${escapeHtml(r.name)}</span></button>`).join('');
    const featuredChipsHtml = featured.map(r => `<button type="button" class="vm-chip" data-on-click="visitMap.selectQuickRegion" data-region-id="${escapeHtml(r.id)}"><span>${escapeHtml(r.sidoShortName)} · ${escapeHtml(r.name)}</span></button>`).join('');
    const searchResultsHtml = quickSearchListHtml(snap);

    const parentOptionsHtml = [
      '<option value="country:KR">🇰🇷 대한민국</option>',
      ...(ns().KoreaMapData?.sidos || []).map(s => `<option value="${escapeHtml(s.id)}">🇰🇷 대한민국 &gt; ${escapeHtml(s.name)}</option>`),
      ...snap.catalog.all.filter(r => r.level === 'country' && r.countryCode !== 'KR').map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.flag)} ${escapeHtml(c.name)}</option>`)
    ].join('');

    const regionPickerHtml = selectedReg
      ? [
          '<div id="qv-selected-region-pill" class="p-3 rounded-xl bg-[var(--accent-bg)] border border-[var(--accent-line)] flex items-center justify-between gap-2 flex-wrap">',
          `  <div class="min-w-0"><strong class="text-sm font-black text-[var(--ink)]">${T.TravelSpirit.emblemHtml(selectedReg.flag)} ${escapeHtml(selectedReg.name)}</strong><div class="text-[11px] text-[var(--ink2)] truncate">${escapeHtml(selectedReg.pathLabel)}</div></div>`,
          quick.editVisitId ? '' : '<button type="button" id="qv-change-region-btn" data-on-click="visitMap.clearQuickRegion" class="vm-btn vm-btn-sm">지역 바꾸기</button>',
          '</div>'
        ].join('')
      : [
          '<div class="space-y-2">',
          '  <label for="qv-region-search" class="text-xs font-extrabold text-[var(--ink)] block">1. 어디를 다녀오셨나요?</label>',
          '  <div class="flex items-center gap-1.5">',
          `    <input id="qv-region-search" type="search" class="vm-field flex-1" data-on-input="visitMap.searchQuickRegion" value="${escapeHtml(quick.searchQuery)}" placeholder="시군구·도시·국가 검색 (예: 강릉, 경주, 제주, 교토)">`,
          '    <button type="button" id="qv-pick-map-btn" data-on-click="visitMap.pickQuickFromMap" class="vm-btn vm-btn-sm shrink-0">지도</button>',
          '  </div>',
          searchResultsHtml ? `<div id="qv-search-results" class="vm-search-results">${searchResultsHtml}</div>` : '',
          recentChipsHtml ? `<div class="space-y-1"><div class="text-[11px] font-bold text-[var(--ink2)]">최근 기록 지역</div><div class="vm-chip-grid">${recentChipsHtml}</div></div>` : '',
          `  <div class="space-y-1"><div class="text-[11px] font-bold text-[var(--ink2)]">빠른 선택</div><div id="qv-quick-chips" class="vm-chip-grid">${featuredChipsHtml}</div></div>`,
          '  <details class="p-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface2)]">',
          '    <summary class="text-xs font-bold cursor-pointer">+ 목록에 없는 동네·장소 직접 추가</summary>',
          '    <div class="mt-2 space-y-2">',
          `      <select id="qv-custom-parent" class="vm-field" aria-label="상위 국가 또는 시·도">${parentOptionsHtml}</select>`,
          '      <div class="flex items-center gap-1.5">',
          '        <input id="qv-custom-name" type="text" class="vm-field flex-1" placeholder="지역·동네·장소 이름" aria-label="새 지역 이름">',
          '        <button type="button" id="qv-custom-add-btn" data-on-click="visitMap.addQuickCustomRegion" class="vm-btn vm-btn-primary vm-btn-sm">추가 후 선택</button>',
          '      </div>',
          '    </div>',
          '  </details>',
          '</div>'
        ].join('');

    const tagsHtml = (domain.PLACE_TAGS || []).map(tag => `<button type="button" class="vm-tag-btn" data-on-click="visitMap.toggleQuickTag" data-tag-id="${escapeHtml(tag.id)}" aria-pressed="${quick.tags.includes(tag.id) ? 'true' : 'false'}">${tagIconHtml(tag.id)} ${escapeHtml(tag.label)}</button>`).join('');
    const companionHtml = domain.COMPANION_OPTIONS.map(opt => `<button type="button" class="vm-chip" data-on-click="visitMap.selectQuickCompanion" data-value="${escapeHtml(opt)}" aria-pressed="${quick.companion === opt ? 'true' : 'false'}">${escapeHtml(opt)}</button>`).join('');
    const moodHtml = domain.MOOD_OPTIONS.map(opt => `<button type="button" class="vm-chip" data-on-click="visitMap.selectQuickMood" data-value="${escapeHtml(opt)}" aria-pressed="${quick.mood === opt ? 'true' : 'false'}">${escapeHtml(opt)}</button>`).join('');

    const nonSampleTrips = currentTrips().filter(t => t && t.isSample !== true && t.legacyExampleRetired !== true);
    const tripOptionsHtml = [
      '<option value="">연결 안 함 (단독 방문 기록)</option>',
      ...nonSampleTrips.map(t => `<option value="${escapeHtml(t.id)}"${quick.tripId === t.id ? ' selected' : ''}>${escapeHtml(t.title || t.id)}</option>`)
    ].join('');

    const photoPreviewHtml = quick.photo
      ? `<div class="space-y-1.5"><img src="${escapeHtml(quick.photo)}" alt="선택한 방문 사진" class="vm-visit-photo"><button type="button" data-on-click="visitMap.clearQuickPhoto" class="vm-btn vm-btn-sm">사진 빼기</button></div>`
      : '<input id="qv-photo-input" type="file" accept="image/*" class="vm-field" data-on-change="visitMap.handleQuickPhoto" aria-label="방문 사진 선택">';

    const titleEl = $('quick-visit-modal-title');
    if (titleEl) titleEl.textContent = quick.editVisitId ? '방문 기록 수정' : '10초 방문 기록';

    body.innerHTML = [
      '<div class="space-y-3">',
      regionPickerHtml,
      '  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">',
      '    <div>',
      '      <label for="qv-date" class="text-xs font-extrabold text-[var(--ink)] block mb-1">2. 방문 날짜</label>',
      `      <input id="qv-date" type="date" class="vm-field" value="${escapeHtml(quick.date || domain.localDateKey())}">`,
      '    </div>',
      '    <div class="sm:col-span-2">',
      '      <label for="qv-one-line" class="text-xs font-extrabold text-[var(--ink)] block mb-1">3. 기억에 남은 한 줄</label>',
      `      <input id="qv-one-line" type="text" class="vm-field" value="${escapeHtml(quick.oneLine)}" placeholder="예: 해변이 고요하고 바람이 좋았다">`,
      '    </div>',
      '  </div>',
      '  <div class="space-y-1.5">',
      '    <div class="text-xs font-extrabold text-[var(--ink)]">4. 이 장소에 끌리는 마음 (단순 토글)</div>',
      '    <div class="vm-signal-row">',
      `      <button type="button" id="qv-sig-revisit" class="vm-signal-btn" data-on-click="visitMap.toggleQuickSignal" data-signal="revisit" aria-pressed="${quick.revisit ? 'true' : 'false'}">${iconHtml('repeat')} 또 가고 싶다</button>`,
      `      <button type="button" id="qv-sig-recommend" class="vm-signal-btn" data-on-click="visitMap.toggleQuickSignal" data-signal="recommend" aria-pressed="${quick.recommend ? 'true' : 'false'}">${iconHtml('thumb')} 추천한다</button>`,
      `      <button type="button" id="qv-sig-wishlist" class="vm-signal-btn" data-on-click="visitMap.toggleQuickSignal" data-signal="wishlist" aria-pressed="${quick.wishlist ? 'true' : 'false'}">${iconHtml('heart')} 찜(가고 싶다)</button>`,
      '    </div>',
      '  </div>',
      '  <details class="p-3 rounded-xl border border-[var(--line)] bg-[var(--surface2)] space-y-2">',
      '    <summary class="text-xs font-bold cursor-pointer">종류 태그 · 사진 · 동행 · 기분 · 여행 연결 (선택)</summary>',
      '    <div class="pt-2 space-y-3">',
      `      <div class="space-y-1"><div class="text-[11px] font-bold text-[var(--ink2)]">장소 성격</div><div class="vm-tag-row">${tagsHtml}</div></div>`,
      `      <div class="space-y-1"><div class="text-[11px] font-bold text-[var(--ink2)]">동행</div><div class="vm-chip-grid">${companionHtml}</div></div>`,
      `      <div class="space-y-1"><div class="text-[11px] font-bold text-[var(--ink2)]">기분</div><div class="vm-chip-grid">${moodHtml}</div></div>`,
      `      <div class="space-y-1"><label for="qv-trip-select" class="text-[11px] font-bold text-[var(--ink2)] block">기존 여행과 연결</label><select id="qv-trip-select" class="vm-field">${tripOptionsHtml}</select></div>`,
      `      <div class="space-y-1"><div class="text-[11px] font-bold text-[var(--ink2)]">사진 (선택)</div>${photoPreviewHtml}</div>`,
      '    </div>',
      '  </details>',
      `  <button type="button" id="qv-submit-btn" data-on-click="visitMap.saveQuickVisit" class="vm-btn vm-btn-primary w-full" ${quick.saving ? 'disabled' : ''}>${quick.saving ? '저장 중…' : (quick.editVisitId ? '수정 내용 저장' : '저장하고 지도에 채우기')}</button>`,
      '</div>'
    ].join('');
  }

  // ── 4. 누적 통계 확장 (#stat-lt-places-section) ──
  function renderAnalyticsSection() {
    const slot = $('stat-lt-places-section');
    if (!slot) return null;
    const snap = snapshot();
    if (!snap) return null;
    const c = snap.counts;

    const tagsHtml = snap.tagDistribution.length
      ? snap.tagDistribution.slice(0, 8).map(t => `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--surface2)] border border-[var(--line)] text-xs font-bold text-[var(--ink)]">${tagIconHtml(t.id)}<span>${escapeHtml(t.label)}</span><span class="px-1.5 py-0.2 rounded-full bg-[var(--accent-bg)] text-[var(--accent)] text-[11px] font-mono">${Number(t.count)}곳</span></span>`).join('')
      : '<span class="text-xs text-[var(--ink2)]">방문 지역에 종류 태그를 붙이면 취향 분포가 보입니다.</span>';

    const topHtml = snap.topAttractionRegions.length
      ? snap.topAttractionRegions.slice(0, 6).map(r => {
          const reasonParts = [];
          if (r.revisit) reasonParts.push('또 가고');
          if (r.recommend) reasonParts.push('추천');
          if (r.wishlisted) reasonParts.push('찜');
          if (r.visitCount > 0) reasonParts.push(`${r.visitCount}회`);
          return `<button type="button" data-on-click="visitMap.openRegionFromAnalytics" data-region-id="${escapeHtml(r.regionId)}" class="vm-chip"><span>${T.TravelSpirit.emblemHtml(r.flag, 'globe')} ${escapeHtml(r.name)}</span><span class="text-[11px] text-[var(--accent)] font-bold">${escapeHtml(reasonParts.join(' · '))}</span></button>`;
        }).join('')
      : '<span class="text-xs text-[var(--ink2)]">또 가고 싶다 · 추천 · 찜으로 끌림 신호를 남기면 상위 지역이 모입니다.</span>';

    const essaySummary = ns().TravelEssays && ns().EssayStore
      ? ns().TravelEssays.summarizeEssays(ns().EssayStore.getState())
      : { total: 0, privateCount: 0, linkCount: 0, publicCount: 0 };

    slot.innerHTML = [
      '<section class="vm-analytics-card" aria-label="방문 지역과 취향 아카이브">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <div class="min-w-0">',
      '      <div class="text-xs font-black text-[var(--ink)] flex items-center gap-1.5"><i class="fa-solid fa-map-pin text-[var(--accent)]" aria-hidden="true"></i><span>방문 지역 · 끌림 아카이브</span></div>',
      `      <div class="text-[11px] text-[var(--ink2)] mt-0.5">기준: ${escapeHtml(snap.basis.label)}</div>`,
      '    </div>',
      '    <button type="button" data-on-click="visitMap.openFromAnalytics" class="vm-btn vm-btn-primary vm-btn-sm">방문 지도 열기</button>',
      '  </div>',
      '  <div class="vm-stat-grid">',
      `    <div class="vm-stat-cell"><div class="vm-stat-label">방문 지역</div><div id="stat-lt-places-total" class="vm-stat-val">${Number(c.totalRegions)}곳</div></div>`,
      `    <div class="vm-stat-cell"><div class="vm-stat-label">국내 시군구</div><div id="stat-lt-places-sigungu" class="vm-stat-val">${Number(c.domesticSigunguVisited)}/${Number(c.domesticSigunguTotal)}</div></div>`,
      `    <div class="vm-stat-cell"><div class="vm-stat-label">해외 지역</div><div id="stat-lt-places-overseas" class="vm-stat-val">${Number(c.overseasRegions)}곳</div></div>`,
      `    <div class="vm-stat-cell"><div class="vm-stat-label">찜한 지역</div><div id="stat-lt-places-wishlist" class="vm-stat-val">${Number(c.wishlistCount)}곳</div></div>`,
      '  </div>',
      `  <div class="text-[11px] text-[var(--ink2)]">집계 내역: 직접 기록 ${Number(c.manualVisits)}건 · 완료 여행 도출 ${Number(c.derivedVisits)}건 · 중복 통합 ${Number(c.dedupedDerivedCount)}건 · 예시 제외 ${Number(c.sampleExcludedCount)}건</div>`,
      '  <div class="p-3 rounded-xl bg-[var(--surface2)] border border-[var(--line)] flex items-center justify-between gap-2 flex-wrap">',
      '    <div class="min-w-0">',
      `      <div class="text-xs font-extrabold text-[var(--ink)]">독립 에세이 <strong id="stat-lt-essays-total" class="text-[var(--accent)]">${Number(essaySummary.total)}편</strong></div>`,
      `      <div class="text-[11px] text-[var(--ink2)]">비공개 ${Number(essaySummary.privateCount)} · 지인용 ${Number(essaySummary.linkCount)} · 공개용 ${Number(essaySummary.publicCount)} (예시 제외)</div>`,
      '    </div>',
      '    <button type="button" data-on-click="essay.openFromAnalytics" class="vm-btn vm-btn-sm">에세이 열기</button>',
      '  </div>',
      '  <div class="space-y-1.5">',
      '    <div class="text-xs font-extrabold text-[var(--ink)]">방문 지역 종류 태그 분포 (방문 기준 · 예시 제외)</div>',
      `    <div id="stat-lt-place-tags" class="flex items-center gap-1.5 flex-wrap">${tagsHtml}</div>`,
      '  </div>',
      '  <div class="space-y-1.5">',
      '    <div class="text-xs font-extrabold text-[var(--ink)]">끌림 신호 상위 지역 (예시 제외)</div>',
      `    <div id="stat-lt-place-attractions" class="vm-chip-grid">${topHtml}</div>`,
      '  </div>',
      '</section>'
    ].join('');
    return snap;
  }

  function refreshAllViews() {
    renderHubBanner();
    ns().LifetimeAnalytics?.render?.();
    const mapModal = $(MAP_MODAL_ID);
    if (mapModal && !mapModal.classList.contains('sheet-closed')) {
      renderVisitMapModal();
    }
  }

  // ── 5. 상태 전이 및 저장 액션 ──
  function open({ tab = null, sidoId = null, regionId = null } = {}) {
    if (tab) ui.tab = tab;
    if (sidoId !== null) ui.selectedSidoId = sidoId || null;
    ui.selectedRegionId = regionId || null;
    ui.mapFailed = false; // 지난번에 받지 못했어도 창을 새로 열면 다시 받아 본다.
    ensureVisitMapModal();
    renderVisitMapModal();
    root.openModal(MAP_MODAL_ID);
  }

  function closeMapModal() {
    root.closeModal(MAP_MODAL_ID, true);
    return true;
  }

  function switchTab(tab) {
    ui.tab = ['domestic', 'overseas', 'list'].includes(tab) ? tab : 'domestic';
    ui.selectedRegionId = null;
    renderVisitMapModal();
  }

  function selectSido(sidoId) {
    if (!sidoId) return;
    if (quick.pickingFromMap) {
      ui.selectedSidoId = sidoId;
      renderVisitMapModal();
      return;
    }
    ui.tab = 'domestic';
    ui.selectedSidoId = sidoId;
    ui.selectedRegionId = null;
    ui.sidoChildFilter = 'all';
    ui.sidoChildQuery = '';
    renderVisitMapModal();
  }

  function backToNational() {
    ui.selectedSidoId = null;
    ui.selectedRegionId = null;
    ui.sidoChildFilter = 'all';
    ui.sidoChildQuery = '';
    renderVisitMapModal();
  }

  function openRegionDetail(regionId) {
    if (!regionId) return;
    if (quick.pickingFromMap) {
      quick.pickingFromMap = false;
      closeMapModal();
      selectQuickRegion(regionId);
      ensureQuickVisitModal();
      root.openModal(QUICK_MODAL_ID);
      return;
    }
    ui.selectedRegionId = regionId;
    renderVisitMapModal();
  }

  function closeRegionDetail() {
    ui.selectedRegionId = null;
    renderVisitMapModal();
  }

  function toggleDerived() {
    ui.includeDerived = !ui.includeDerived;
    renderVisitMapModal();
    renderHubBanner();
  }

  function toggleSamplePreview() {
    ui.samplePreview = !ui.samplePreview;
    renderVisitMapModal();
  }

  function setSidoChildFilter(filter) {
    ui.sidoChildFilter = ['all', 'visited', 'wishlist', 'none'].includes(filter) ? filter : 'all';
    renderVisitMapModal();
  }

  function setSidoChildQuery(val) {
    ui.sidoChildQuery = String(val || '');
    renderVisitMapModal();
    const el = $('vm-sido-child-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  function setOverseasMacro(macro) {
    ui.overseasMacro = macro || 'all';
    renderVisitMapModal();
  }

  function setOverseasQuery(val) {
    ui.overseasQuery = String(val || '');
    renderVisitMapModal();
    const el = $('vm-overseas-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  function setListFilter(filter) {
    ui.listFilter = filter || 'all';
    renderVisitMapModal();
  }

  function setListTagFilter(tagId) {
    ui.listTagFilter = tagId || 'all';
    renderVisitMapModal();
  }

  async function toggleWishlist(regionId) {
    if (!regionId || ui.mapBusy) return false;
    const domain = ns().TravelPlaces;
    const store = ns().PlaceStore;
    if (!domain || !store) return false;
    ui.mapBusy = true;
    try {
      let wishlisted = false;
      await store.mutate(draft => {
        const res = domain.toggleWishlist(draft, regionId);
        wishlisted = res.wishlisted;
        return res.state;
      });
      refreshAllViews();
      notify(wishlisted ? '찜한 지역에 담았습니다.' : '찜한 지역에서 뺐습니다.');
      return true;
    } catch (error) {
      notify(`저장하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      ui.mapBusy = false;
    }
  }

  async function saveWishlistReason() {
    if (!ui.selectedRegionId || ui.mapBusy) return false;
    const domain = ns().TravelPlaces;
    const store = ns().PlaceStore;
    const reason = $('vm-wishlist-reason')?.value || '';
    ui.mapBusy = true;
    try {
      await store.mutate(draft => domain.setWishlistReason(draft, ui.selectedRegionId, reason));
      refreshAllViews();
      notify('가고 싶은 이유를 저장했습니다.');
      return true;
    } catch (error) {
      notify(`저장하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      ui.mapBusy = false;
    }
  }

  async function toggleDetailTag(regionId, tagId) {
    if (!regionId || !tagId || ui.mapBusy) return false;
    const domain = ns().TravelPlaces;
    const store = ns().PlaceStore;
    ui.mapBusy = true;
    try {
      await store.mutate(draft => domain.toggleRegionTag(draft, regionId, tagId));
      refreshAllViews();
      return true;
    } catch (error) {
      notify(`태그를 저장하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      ui.mapBusy = false;
    }
  }

  async function addCustomFromMap() {
    const domain = ns().TravelPlaces;
    const store = ns().PlaceStore;
    const nameInput = $('vm-custom-region-name');
    const name = String(nameInput?.value || '').trim();
    if (!name) { notify('추가할 동네·장소 이름을 입력해 주세요.'); return false; }
    const parentId = ui.selectedSidoId || 'country:KR';
    ui.mapBusy = true;
    try {
      let createdRegion = null;
      await store.mutate(draft => {
        const res = domain.createCustomRegion(draft, { name, parentId });
        createdRegion = res.region;
        return res.state;
      });
      if (createdRegion) ui.selectedRegionId = createdRegion.id;
      refreshAllViews();
      notify(`'${name}' 지역을 추가했습니다.`);
      return true;
    } catch (error) {
      notify(`추가하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      ui.mapBusy = false;
    }
  }

  async function deleteVisit(visitId) {
    if (!visitId || ui.mapBusy) return false;
    if (typeof confirm === 'function' && !confirm('이 방문 기록을 삭제할까요? 지운 직후 10초 동안 되돌릴 수 있습니다.')) return false;
    const domain = ns().TravelPlaces;
    const store = ns().PlaceStore;
    ui.mapBusy = true;
    try {
      let removed = null, at = 0;
      await store.mutate(draft => {
        at = draft.visits.findIndex(item => item.id === visitId); removed = draft.visits[at] || null;
        return domain.deleteVisit(draft, visitId);
      });
      refreshAllViews();
      if (removed) ns().UndoDelete.offer({ message: '방문 기록을 삭제했습니다.', restore: async () => {
        await store.mutate(draft => { if (!draft.visits.some(item => item.id === removed.id)) draft.visits.splice(Math.min(at, draft.visits.length), 0, removed); });
        refreshAllViews();
      } });
      else notify('방문 기록을 삭제했습니다.');
      return true;
    } catch (error) {
      notify(`삭제하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      ui.mapBusy = false;
    }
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
    ns().CreateTrip.openFor({ country, city, note: snap.regionStates.get(regionId)?.wishlistReason || '' });
  }

  function openWorldRouteMap() {
    closeMapModal();
    ns().RouteMap?.openGlobal?.();
  }

  // ── 6. 10초 방문 기록 모달 액션 ──
  function resetQuickDraft({ regionId = '', editVisitId = '' } = {}) {
    const domain = ns().TravelPlaces;
    const placeState = currentPlaceState();
    if (editVisitId) {
      const existing = (placeState.visits || []).find(v => v.id === editVisitId);
      if (existing) {
        const reg = domain?.getRegionById(existing.regionId, placeState);
        quick.editVisitId = existing.id;
        quick.regionId = existing.regionId;
        quick.searchQuery = '';
        quick.date = existing.date || domain?.localDateKey() || '';
        quick.oneLine = existing.oneLine || '';
        quick.revisit = Boolean(existing.signals?.revisit);
        quick.recommend = Boolean(existing.signals?.recommend);
        quick.wishlist = (placeState.wishlist || []).some(w => w.regionId === existing.regionId && !w.isSample);
        quick.tags = reg ? [...(reg.tags || [])] : [];
        quick.companion = existing.companion || '';
        quick.mood = existing.mood || '';
        quick.tripId = existing.tripId || '';
        quick.photo = existing.photo || '';
        quick.saving = false;
        quick.pickingFromMap = false;
        return;
      }
    }

    const reg = regionId ? domain?.getRegionById(regionId, placeState) : null;
    quick.editVisitId = '';
    quick.regionId = reg ? reg.id : '';
    quick.searchQuery = '';
    quick.date = domain ? domain.localDateKey() : '';
    quick.oneLine = '';
    quick.revisit = false;
    quick.recommend = false;
    quick.wishlist = reg ? (placeState.wishlist || []).some(w => w.regionId === reg.id && !w.isSample) : false;
    quick.tags = reg ? [...(reg.tags || [])] : [];
    quick.companion = '';
    quick.mood = '';
    quick.tripId = '';
    quick.photo = '';
    quick.saving = false;
    quick.pickingFromMap = false;
  }

  function openQuickVisit(options = {}) {
    resetQuickDraft(options);
    ensureQuickVisitModal();
    renderQuickVisitModal();
    root.openModal(QUICK_MODAL_ID);
  }

  function closeQuickModal(force = false) {
    if (quick.saving && !force) {
      notify('방문 기록 저장을 마친 뒤 닫아 주세요.');
      return false;
    }
    quick.pickingFromMap = false;
    root.closeModal(QUICK_MODAL_ID, true);
    return true;
  }

  function pickQuickFromMap() {
    captureQuickFormInputs();
    quick.pickingFromMap = true;
    closeQuickModal(true);
    ui.tab = 'domestic';
    ui.selectedRegionId = null;
    ensureVisitMapModal();
    renderVisitMapModal();
    root.openModal(MAP_MODAL_ID);
    notify('지도에서 기록할 지역을 눌러 주세요.');
  }

  function searchQuickRegion(val) {
    captureQuickFormInputs();
    quick.searchQuery = String(val || '');
    renderQuickVisitModal();
    const input = $('qv-region-search');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  function selectQuickRegion(regionId) {
    captureQuickFormInputs();
    const domain = ns().TravelPlaces;
    const placeState = currentPlaceState();
    const reg = domain?.getRegionById(regionId, placeState);
    if (!reg) return;
    quick.regionId = reg.id;
    quick.searchQuery = '';
    quick.tags = [...(reg.tags || [])];
    quick.wishlist = (placeState.wishlist || []).some(w => w.regionId === reg.id && !w.isSample);
    renderQuickVisitModal();
    $('qv-one-line')?.focus();
  }

  function clearQuickRegion() {
    captureQuickFormInputs();
    quick.regionId = '';
    renderQuickVisitModal();
    $('qv-region-search')?.focus();
  }

  async function addQuickCustomRegion() {
    captureQuickFormInputs();
    const name = String($('qv-custom-name')?.value || '').trim();
    const parentId = String($('qv-custom-parent')?.value || 'country:KR');
    if (!name) { notify('추가할 지역 이름을 입력해 주세요.'); return false; }
    const domain = ns().TravelPlaces;
    const store = ns().PlaceStore;
    if (!domain || !store) return false;
    try {
      let created = null;
      await store.mutate(draft => {
        const res = domain.createCustomRegion(draft, { name, parentId });
        created = res.region;
        return res.state;
      });
      if (created) {
        quick.regionId = created.id;
        quick.tags = [...(created.tags || [])];
        refreshAllViews();
        renderQuickVisitModal();
        notify(`'${created.name}' 지역을 추가해 선택했습니다.`);
      }
      return true;
    } catch (error) {
      notify(`지역을 추가하지 못했습니다. ${error?.message || ''}`);
      return false;
    }
  }

  function toggleQuickSignal(signal) {
    captureQuickFormInputs();
    if (signal === 'revisit') quick.revisit = !quick.revisit;
    else if (signal === 'recommend') quick.recommend = !quick.recommend;
    else if (signal === 'wishlist') quick.wishlist = !quick.wishlist;
    renderQuickVisitModal();
  }

  function toggleQuickTag(tagId) {
    captureQuickFormInputs();
    const idx = quick.tags.indexOf(tagId);
    if (idx >= 0) quick.tags.splice(idx, 1);
    else quick.tags.push(tagId);
    renderQuickVisitModal();
  }

  function selectQuickCompanion(val) {
    captureQuickFormInputs();
    quick.companion = quick.companion === val ? '' : val;
    renderQuickVisitModal();
  }

  function selectQuickMood(val) {
    captureQuickFormInputs();
    quick.mood = quick.mood === val ? '' : val;
    renderQuickVisitModal();
  }

  async function handleQuickPhoto(event) {
    captureQuickFormInputs();
    const file = event?.target?.files?.[0];
    if (!file) return false;
    try {
      const comp = ns().PhotoCompression;
      if (comp && typeof comp.compress === 'function' && typeof comp.toDataUrl === 'function') {
        const out = await comp.compress(file, { preset: 'photo', maxDimension: 720 });
        quick.photo = await comp.toDataUrl(out.source);
      } else {
        quick.photo = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('사진을 읽지 못했습니다.'));
          reader.readAsDataURL(file);
        });
      }
      renderQuickVisitModal();
      return true;
    } catch (error) {
      notify(`사진을 불러오지 못했습니다. ${error?.message || ''}`);
      return false;
    }
  }

  function clearQuickPhoto() {
    captureQuickFormInputs();
    quick.photo = '';
    renderQuickVisitModal();
  }

  async function saveQuickVisit() {
    if (quick.saving) return false;
    captureQuickFormInputs();
    if (!quick.regionId) {
      notify('다녀온 지역을 먼저 선택해 주세요.');
      return false;
    }
    const domain = ns().TravelPlaces;
    const store = ns().PlaceStore;
    if (!domain || !store) return false;

    quick.saving = true;
    renderQuickVisitModal();
    let savedRegionName = quick.regionId;
    try {
      await store.mutate(draft => {
        let next = draft;
        if (quick.editVisitId) {
          next = domain.updateVisit(next, quick.editVisitId, {
            date: quick.date,
            oneLine: quick.oneLine,
            photo: quick.photo,
            revisit: quick.revisit,
            recommend: quick.recommend,
            companion: quick.companion,
            mood: quick.mood,
            tripId: quick.tripId
          });
          next = domain.setRegionTags(next, quick.regionId, quick.tags);
          next = domain.toggleWishlist(next, quick.regionId, { desired: quick.wishlist }).state;
        } else {
          const created = domain.createVisit(next, {
            regionId: quick.regionId,
            date: quick.date,
            oneLine: quick.oneLine,
            photo: quick.photo,
            revisit: quick.revisit,
            recommend: quick.recommend,
            wishlist: quick.wishlist,
            tags: quick.tags,
            companion: quick.companion,
            mood: quick.mood,
            tripId: quick.tripId
          });
          next = created.state;
        }
        const reg = domain.getRegionById(quick.regionId, next);
        if (reg) savedRegionName = reg.name;
        return next;
      });
      closeQuickModal(true);
      refreshAllViews();
      notify(`${savedRegionName} 방문 기록을 저장했습니다.`);
      return true;
    } catch (error) {
      notify(`저장하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      quick.saving = false;
      const modal = $(QUICK_MODAL_ID);
      if (modal && !modal.classList.contains('sheet-closed')) renderQuickVisitModal();
    }
  }

  function isQuickDirty() {
    const modal = $(QUICK_MODAL_ID);
    if (!modal || modal.classList.contains('sheet-closed')) return false;
    captureQuickFormInputs();
    return Boolean(String(quick.oneLine || '').trim() || quick.photo);
  }

  // 앱이 꺼졌을 때 되살릴 글(v2.8.2). 지도에서 지역을 고르는 동안은 창이 닫혀 있어도 쓰는 중이다.
  const DRAFT_FIELDS = ['regionId', 'date', 'oneLine', 'revisit', 'recommend', 'wishlist', 'tags', 'companion', 'mood', 'tripId'];
  T.DraftRecovery.define('visit', { modal: QUICK_MODAL_ID, label: '방문 기록', active: () => quick.pickingFromMap,
    read: () => {
      captureQuickFormInputs();
      if (!String(quick.oneLine || '').trim()) return null;
      return { visitId: quick.editVisitId, fields: Object.fromEntries(DRAFT_FIELDS.map(key => [key, quick[key]])), photoCount: quick.photo ? 1 : 0, text: quick.oneLine };
    },
    restore: data => {
      const exists = (currentPlaceState().visits || []).some(visit => visit.id === data.visitId && visit.isSample !== true);
      openQuickVisit(exists ? { editVisitId: data.visitId } : { regionId: data.fields.regionId });
      for (const key of DRAFT_FIELDS) if (key in data.fields) quick[key] = data.fields[key];
      renderQuickVisitModal();
      return true;
    } });
  T.ModalRules.define(QUICK_MODAL_ID, {
    busy: () => quick.saving && '방문 기록 저장을 마친 뒤 닫아 주세요.',
    dirty: () => isQuickDirty()
  });

  T.UiActions.define('visitMap', {
    open: () => open(),
    openFromAnalytics: () => open(),
    retryMap: () => retryMap(),
    openRegionFromAnalytics: el => open({ regionId: el.dataset.regionId || '' }),
    close: () => closeMapModal(),
    switchTab: el => switchTab(el.dataset.tab || 'domestic'),
    selectSido: el => selectSido(el.dataset.sidoId || ''),
    backToNational: () => backToNational(),
    selectRegion: el => openRegionDetail(el.dataset.regionId || ''),
    closeRegionDetail: () => closeRegionDetail(),
    toggleDerived: () => toggleDerived(),
    toggleSamplePreview: () => toggleSamplePreview(),
    setSidoFilter: el => setSidoChildFilter(el.dataset.filter || 'all'),
    searchSidoChild: el => setSidoChildQuery(el.value),
    setOverseasMacro: el => setOverseasMacro(el.dataset.macro || 'all'),
    searchOverseas: el => setOverseasQuery(el.value),
    setListFilter: el => setListFilter(el.dataset.filter || 'all'),
    setListTagFilter: el => setListTagFilter(el.dataset.tagId || 'all'),
    toggleWishlist: el => toggleWishlist(el.dataset.regionId || ''),
    saveWishlistReason: () => saveWishlistReason(),
    toggleDetailTag: el => toggleDetailTag(el.dataset.regionId || '', el.dataset.tagId || ''),
    addCustomUnderParent: () => addCustomFromMap(),
    editVisit: el => openQuickVisit({ editVisitId: el.dataset.visitId || '' }),
    deleteVisit: el => deleteVisit(el.dataset.visitId || ''),
    openLinkedTrip: el => openLinkedTrip(el.dataset.tripId || ''),
    createTrip: el => createTripHere(el.dataset.regionId || ''),
    openWorldRouteMap: () => openWorldRouteMap(),
    openQuick: () => openQuickVisit(),
    openQuickFromMap: () => openQuickVisit({ regionId: ui.selectedRegionId || ui.selectedSidoId || '' }),
    openQuickForRegion: el => openQuickVisit({ regionId: el.dataset.regionId || '' }),
    closeQuick: () => closeQuickModal(),
    pickQuickFromMap: () => pickQuickFromMap(),
    searchQuickRegion: el => searchQuickRegion(el.value),
    selectQuickRegion: el => selectQuickRegion(el.dataset.regionId || ''),
    clearQuickRegion: () => clearQuickRegion(),
    addQuickCustomRegion: () => addQuickCustomRegion(),
    toggleQuickSignal: el => toggleQuickSignal(el.dataset.signal || ''),
    toggleQuickTag: el => toggleQuickTag(el.dataset.tagId || ''),
    selectQuickCompanion: el => selectQuickCompanion(el.dataset.value || ''),
    selectQuickMood: el => selectQuickMood(el.dataset.value || ''),
    handleQuickPhoto: (el, event) => handleQuickPhoto(event),
    clearQuickPhoto: () => clearQuickPhoto(),
    saveQuickVisit: () => saveQuickVisit()
  });

  T.VisitMapUI = Object.freeze({
    ui,
    quick,
    open,
    close: closeMapModal,
    openQuickVisit,
    closeQuickModal,
    renderHubBanner,
    renderVisitMapModal,
    renderQuickVisitModal,
    renderAnalyticsSection,
    refreshAllViews
  });
})(typeof window !== 'undefined' ? window : globalThis);
