/* 독립 여행 에세이 목록·상세·작성기(방문 한 줄 키우기 · AI 초안/다듬기) · 여행 엽서 카드 UI (v2.6.6, 확장 2단계).
 * - 비공개 일기(State.trips[].journals)와 분리된 독립 에세이 저장소(EssayStore)를 사용한다.
 * - 기본 표시는 비공개('private')이며, 예시 에세이는 '예시' 표기와 함께 모든 개수·통계에서 제외한다.
 * - 엽서 카드는 지도+사진+한 줄+앱 주소를 합성해 2탭(엽서 열기 → 공유)으로 전달한다.
 * - 불러올 때는 UiActions.define('essay', ...)만 등록하고 DOM/저장소를 건드리지 않는다(UI02 준수). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  const ESSAYS_MODAL_ID = 'modal-essays';
  const EDITOR_MODAL_ID = 'modal-essay-editor';
  const POSTCARD_MODAL_ID = 'modal-essay-postcard';

  const ui = {
    visFilter: 'all',
    searchQuery: '',
    selectedEssayId: '',
    samplePreview: false,
    busy: false
  };

  const editor = {
    editEssayId: '',
    regionId: '',
    regionSearch: '',
    visitId: '',
    tripId: '',
    date: '',
    title: '',
    oneLine: '',
    body: '',
    originalBody: '',
    aiPolishedAt: '',
    photos: [],
    tags: [],
    visibility: 'private',
    companion: '',
    mood: '',
    sourceRegionName: '',
    sourceOneLine: '',
    saving: false,
    baseline: ''
  };

  const postcardState = {
    essayId: '',
    isSample: false,
    theme: 'paper',
    blob: null,
    file: null,
    filename: '',
    data: null,
    mapFailed: false,
    renderSeq: 0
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

  function currentEssayState() {
    const store = ns().EssayStore;
    if (store && typeof store.getState === 'function') return store.getState();
    return ns().TravelEssays ? ns().TravelEssays.emptyState() : { schemaVersion: 1, essays: [], updatedAt: '' };
  }

  function buildRegionCatalog() {
    const places = ns().TravelPlaces;
    if (!places) return null;
    return places.buildCatalog(currentPlaceState());
  }

  function visMeta(visId) {
    const modes = ns().TravelEssays?.VISIBILITY_MODES;
    if (!modes) return { id: 'private', icon: '🔒', label: '비공개', badge: '비공개 에세이', desc: '' };
    return modes[visId] || modes.private;
  }

  function visPillHtml(visId) {
    const v = visMeta(visId);
    return `<span class="es-vis-pill" data-vis="${escapeHtml(v.id)}">${root.SulsulTravel.TravelSpirit.visibilityIconHtml(v.id)}<span>${escapeHtml(v.label)}</span></span>`;
  }

  function regionChipHtml(regionId, catalog) {
    if (!regionId) return '';
    const reg = catalog?.byId?.get(regionId);
    const labelHtml = reg ? `${T.TravelSpirit.emblemHtml(reg.flag)} ${escapeHtml(reg.name)}` : escapeHtml(regionId);
    return `<button type="button" class="vm-chip" data-on-click="essay.openRegion" data-region-id="${escapeHtml(regionId)}">${labelHtml}</button>`;
  }

  function ensureEssaysModal() {
    let modal = $(ESSAYS_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = ESSAYS_MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = [
      '<div class="sheet-scrim" data-on-click="essay.close"></div>',
      '<section class="sheet-box max-w-2xl w-full p-4 sm:p-5 space-y-3 max-h-[90vh] flex flex-col bg-[var(--surface)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="essay-modal-title">',
      '  <div class="sheet-handle sm:hidden shrink-0"></div>',
      '  <header class="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3 shrink-0">',
      '    <div class="min-w-0">',
      `      <h3 id="essay-modal-title" class="text-base font-black text-[var(--ink)] truncate">${T.TravelSpirit.iconHtml('pencil')} 여행 에세이</h3>`,
      '      <p class="text-[11px] text-[var(--ink2)] truncate">비공개 일기와 분리해 오래 남기고 나누는 취향의 기록</p>',
      '    </div>',
      '    <div class="flex items-center gap-1.5 shrink-0">',
      '      <button type="button" id="es-header-new-btn" data-on-click="essay.openNew" class="vm-btn vm-btn-primary vm-btn-sm"><i class="fa-solid fa-pen-nib" aria-hidden="true"></i><span>새 에세이</span></button>',
      '      <button type="button" data-on-click="essay.close" class="vm-btn vm-btn-sm" aria-label="에세이 목록 닫기">✕</button>',
      '    </div>',
      '  </header>',
      '  <div id="essay-modal-body" class="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 custom-scrollbar"></div>',
      '</section>'
    ].join('');
    document.body.append(modal);
    return modal;
  }

  function ensureEditorModal() {
    let modal = $(EDITOR_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = EDITOR_MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = [
      '<div class="sheet-scrim" data-on-click="essay.closeEditor"></div>',
      '<section class="sheet-box max-w-xl w-full p-4 sm:p-5 space-y-3 max-h-[90vh] flex flex-col bg-[var(--surface)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="essay-editor-title">',
      '  <div class="sheet-handle sm:hidden shrink-0"></div>',
      '  <header class="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3 shrink-0">',
      '    <div class="min-w-0">',
      `      <h3 id="essay-editor-title" class="text-base font-black text-[var(--ink)] truncate">${T.TravelSpirit.iconHtml('pencil')} 에세이 쓰기</h3>`,
      '      <p class="text-[11px] text-[var(--ink2)] truncate">짧은 한 줄에서 천천히 이야기로 키워 보세요 (기본: 비공개)</p>',
      '    </div>',
      '    <button type="button" data-on-click="essay.closeEditor" class="vm-btn vm-btn-sm" aria-label="에세이 편집 창 닫기">✕</button>',
      '  </header>',
      '  <div id="essay-editor-body" class="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 custom-scrollbar"></div>',
      '</section>'
    ].join('');
    document.body.append(modal);
    return modal;
  }

  function ensurePostcardModal() {
    let modal = $(POSTCARD_MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = POSTCARD_MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = [
      '<div class="sheet-scrim" data-on-click="essay.closePostcard"></div>',
      '<section class="sheet-box max-w-lg w-full p-4 sm:p-5 space-y-3 max-h-[90vh] flex flex-col bg-[var(--surface)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="essay-postcard-title">',
      '  <div class="sheet-handle sm:hidden shrink-0"></div>',
      '  <header class="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3 shrink-0">',
      '    <div class="min-w-0">',
      `      <h3 id="essay-postcard-title" class="text-base font-black text-[var(--ink)] truncate">${T.TravelSpirit.iconHtml('letter')} 여행 엽서 카드</h3>`,
      '      <p class="text-[11px] text-[var(--ink2)] truncate">지도·사진·한 줄·앱 주소가 담긴 엽서를 두 번 탭으로 공유합니다</p>',
      '    </div>',
      '    <button type="button" data-on-click="essay.closePostcard" class="vm-btn vm-btn-sm" aria-label="엽서 카드 창 닫기">✕</button>',
      '  </header>',
      '  <div id="essay-postcard-body" class="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1 custom-scrollbar"></div>',
      '</section>'
    ].join('');
    document.body.append(modal);
    return modal;
  }

  // ── 1. 에세이 목록 및 상세 렌더링 ──
  function samplePreviewHtml(catalog) {
    if (!ui.samplePreview) return '';
    const samples = ns().TravelEssays?.SAMPLE_PREVIEW_ESSAYS || [];
    const cardsHtml = samples.map(item => {
      const reg = item.regionId ? catalog?.byId?.get(item.regionId) : null;
      return [
        '<article class="es-card">',
        '  <div class="flex items-center justify-between gap-2 flex-wrap">',
        '    <div class="flex items-center gap-1.5 flex-wrap">',
        '      <span class="es-sample-pill">예시</span>',
        `      <strong class="text-xs font-black text-[var(--ink)]">${escapeHtml(item.title)}</strong>`,
        '    </div>',
        `    <span class="text-[11px] font-mono text-[var(--ink2)]">${escapeHtml(item.date)}</span>`,
        '  </div>',
        reg ? `<div class="text-[11px] text-[var(--ink2)]">${T.TravelSpirit.emblemHtml(reg.flag)} ${escapeHtml(reg.pathLabel)}</div>` : '',
        `  <p class="text-xs text-[var(--ink)] leading-relaxed">${escapeHtml(item.body)}</p>`,
        '  <div class="flex justify-end">',
        `    <button type="button" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(item.id)}" data-sample="true" class="vm-btn vm-btn-sm">${T.TravelSpirit.iconHtml('letter')} 예시 엽서 보기</button>`,
        '  </div>',
        '</article>'
      ].join('');
    }).join('');

    return [
      '<section id="essay-sample-preview-box" class="p-3 rounded-2xl border border-dashed border-[var(--vm-wish-stroke,#b45309)] bg-[var(--vm-wish-fill,#fef3c7)]/30 space-y-2">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <div class="flex items-center gap-1.5"><span class="es-sample-pill">예시</span><strong class="text-xs text-[var(--ink)]">예시 에세이 미리보기</strong></div>',
      '    <span class="text-[11px] font-bold text-[var(--ink2)]">편수·통계·공유에서 제외됩니다</span>',
      '  </div>',
      `  <div class="space-y-2">${cardsHtml}</div>`,
      '</section>'
    ].join('');
  }

  function listHtml(domain, state, catalog) {
    const items = domain.listEssays(state, {
      visibility: ui.visFilter,
      query: ui.searchQuery,
      includeSample: false
    });

    const filterTabsHtml = [
      ['all', '전체'],
      ...(domain.VISIBILITY_LIST || []).map(mode => [mode.id, mode.label])
    ].map(([id, label]) => `<button type="button" class="es-tab-btn" data-on-click="essay.setVisFilter" data-vis="${escapeHtml(id)}" aria-pressed="${ui.visFilter === id ? 'true' : 'false'}">${id === 'all' ? '' : T.TravelSpirit.visibilityIconHtml(id)} ${escapeHtml(label)}</button>`).join('');

    const cardsHtml = items.map(e => {
      const reg = e.regionId ? catalog?.byId?.get(e.regionId) : null;
      const excerpt = e.oneLine || String(e.body || '').replace(/\s+/g, ' ').slice(0, 90);
      const coverHtml = e.photos?.[0]
        ? `<img src="${escapeHtml(e.photos[0])}" alt="${escapeHtml(e.title)} 사진" class="es-cover-thumb">`
        : '';
      const visHtml = visPillHtml(e.visibility);
      const regHtml = reg
        ? `<button type="button" data-on-click="essay.openRegion" data-region-id="${escapeHtml(reg.id)}" class="text-[11px] font-bold text-[var(--accent)] hover:underline text-left">${T.TravelSpirit.emblemHtml(reg.flag)} ${escapeHtml(reg.pathLabel)}</button>`
        : '<span class="text-[11px] text-[var(--ink2)]">지역 미연결</span>';

      return [
        '<article class="es-card">',
        '  <div class="es-card-top">',
        '    <div class="min-w-0 flex-1 space-y-1">',
        `      <div class="flex items-center gap-1.5 flex-wrap">${visHtml}<span class="text-[11px] font-mono text-[var(--ink2)]">${escapeHtml(e.date)}</span></div>`,
        `      <h4 class="text-sm font-black text-[var(--ink)] break-words">${escapeHtml(e.title)}</h4>`,
        `      <div>${regHtml}</div>`,
        excerpt ? `<p class="text-xs text-[var(--ink2)] line-clamp-2 leading-relaxed">${escapeHtml(excerpt)}</p>` : '',
        '    </div>',
        `    ${coverHtml}`,
        '  </div>',
        '  <div class="flex items-center justify-end gap-1.5 flex-wrap">',
        `    <button type="button" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(e.id)}" class="vm-btn vm-btn-sm">${T.TravelSpirit.iconHtml('letter')} 엽서</button>`,
        `    <button type="button" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(e.id)}" class="vm-btn vm-btn-primary vm-btn-sm">읽기</button>`,
        '  </div>',
        '</article>'
      ].join('');
    }).join('');

    const emptyHtml = [
      '<div class="p-5 rounded-2xl border border-dashed border-[var(--line)] text-center space-y-2">',
      '  <p class="text-sm font-bold text-[var(--ink)]">아직 작성한 독립 에세이가 없습니다</p>',
      '  <p class="text-xs text-[var(--ink2)] leading-relaxed">방문 지도에서 남긴 한 줄을 에세이로 키우거나, 지금 바로 새 에세이를 써 보세요. 기본은 나만 보는 비공개입니다.</p>',
      '  <div class="pt-1 flex justify-center"><button type="button" data-on-click="essay.openNew" class="vm-btn vm-btn-primary">+ 첫 에세이 쓰기</button></div>',
      '</div>'
    ].join('');

    return [
      `<div class="es-tabs" role="tablist" aria-label="보일 사람 표시로 거르기">${filterTabsHtml}</div>`,
      `<input id="essay-search-input" type="search" class="vm-field" data-on-input="essay.search" value="${escapeHtml(ui.searchQuery)}" placeholder="제목·한 줄·본문·태그 검색" aria-label="에세이 검색">`,
      `<div id="essay-list-items" class="space-y-2.5">${cardsHtml || emptyHtml}</div>`
    ].join('');
  }

  function detailHtml(domain, essay, catalog) {
    const reg = essay.regionId ? catalog?.byId?.get(essay.regionId) : null;
    const visObj = visMeta(essay.visibility);
    const visButtonsHtml = (domain.VISIBILITY_LIST || []).map(v =>
      `<button type="button" class="es-vis-btn" data-on-click="essay.setDetailVis" data-essay-id="${escapeHtml(essay.id)}" data-vis="${escapeHtml(v.id)}" aria-pressed="${essay.visibility === v.id ? 'true' : 'false'}">${root.SulsulTravel.TravelSpirit.visibilityIconHtml(v.id)}<span>${escapeHtml(v.label)}</span></button>`
    ).join('');

    const photosHtml = (essay.photos || []).length
      ? `<div class="es-photo-grid">${essay.photos.map((src, idx) => `<div class="es-photo-cell"><img src="${escapeHtml(src)}" alt="에세이 사진 ${Number(idx + 1)}"></div>`).join('')}</div>`
      : '';

    const tagsHtml = (essay.tags || []).length
      ? `<div class="flex items-center gap-1.5 flex-wrap">${essay.tags.map(t => `<span class="px-2 py-0.5 rounded-full bg-[var(--surface2)] border border-[var(--line)] text-[11px] font-bold text-[var(--ink2)]">#${escapeHtml(t)}</span>`).join('')}</div>`
      : '';

    const regChipHtml = regionChipHtml(essay.regionId, catalog);
    const trip = essay.tripId ? currentTrips().find(item => item.id === essay.tripId) : null;
    const tripChipHtml = trip ? `<button type="button" class="vm-chip" data-on-click="essay.openTrip" data-trip-id="${escapeHtml(trip.id)}">${T.TravelSpirit.iconHtml('suitcase')} ${escapeHtml(trip.title || '여행')} 기록</button>` : '';
    // 읽으러 연 화면이므로 글을 먼저 보이고, 보낼 때와 표시를 바꿀 때 쓰는 칸은 글 뒤에 둔다.
    const visibilityHtml = [
      '  <section class="space-y-1.5">',
      '    <div class="text-xs font-extrabold text-[var(--ink)]">누구에게 보일 글인가요?</div>',
      `    <div id="es-detail-vis-group" class="es-vis-grid">${visButtonsHtml}</div>`,
      `    <p class="text-[11px] text-[var(--ink2)] leading-relaxed">${escapeHtml(visObj.desc)} ${escapeHtml(domain.VISIBILITY_NOTE)}</p>`,
      '  </section>'
    ].join('');
    const originalHtml = essay.originalBody && essay.originalBody !== essay.body
      ? `<details class="p-3 rounded-xl border border-[var(--line)] bg-[var(--surface2)]"><summary class="text-xs font-bold cursor-pointer text-[var(--ink2)]">AI 다듬기 전 원문 보기</summary><p class="text-xs text-[var(--ink)] whitespace-pre-wrap mt-2 leading-relaxed">${escapeHtml(essay.originalBody)}</p></details>`
      : '';

    return [
      '<div class="space-y-3">',
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <button type="button" id="es-detail-back" data-on-click="essay.backToList" class="vm-btn vm-btn-sm"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i><span>목록</span></button>',
      '    <div class="flex items-center gap-1.5 flex-wrap">',
      `      <button type="button" id="es-detail-postcard-btn" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(essay.id)}" class="vm-btn vm-btn-primary vm-btn-sm">${T.TravelSpirit.iconHtml('letter')} 엽서 카드</button>`,
      `      <button type="button" id="es-detail-edit-btn" data-on-click="essay.openEdit" data-essay-id="${escapeHtml(essay.id)}" class="vm-btn vm-btn-sm">수정</button>`,
      `      <button type="button" id="es-detail-delete-btn" data-on-click="essay.delete" data-essay-id="${escapeHtml(essay.id)}" class="vm-btn vm-btn-sm">삭제</button>`,
      '    </div>',
      '  </div>',
      '  <section class="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface2)] space-y-2.5">',
      `    <div class="flex items-center justify-between gap-2 flex-wrap"><span class="text-xs font-mono font-bold text-[var(--ink2)]">${escapeHtml(essay.date)}</span>${visPillHtml(essay.visibility)}</div>`,
      `    <h4 id="es-detail-title" class="text-lg font-black text-[var(--ink)] leading-snug break-words">${escapeHtml(essay.title)}</h4>`,
      essay.oneLine ? `<p id="es-detail-oneline" class="text-xs font-bold text-[var(--accent)] leading-relaxed">“${escapeHtml(essay.oneLine)}”</p>` : '',
      reg || trip ? `<div class="flex items-center gap-2 flex-wrap">${regChipHtml}${tripChipHtml}</div>` : '',
      tagsHtml,
      '  </section>',
      photosHtml,
      `<article id="es-detail-body" class="es-body-view">${escapeHtml(essay.body || essay.oneLine || '')}</article>`,
      originalHtml,
      '  <section id="es-send" class="es-send" aria-labelledby="es-send-title">',
      '    <div id="es-send-title" class="text-xs font-extrabold text-[var(--ink)]">이 글 보내기</div>',
      `    <p class="text-[11px] text-[var(--ink2)] leading-relaxed">${essay.visibility === 'private' ? '비공개로 표시한 글입니다. 보내면 받은 사람이 읽습니다. ' : ''}제목·날짜·지역·본문을 보냅니다. 사진은 들어가지 않습니다.</p>`,
      '    <div class="es-send-actions">',
      canShare() ? `      <button type="button" data-on-click="essay.sendText" class="vm-btn vm-btn-primary">${T.TravelSpirit.iconHtml('send')} 글 보내기</button>` : '',
      `      <button type="button" data-on-click="essay.copyText" class="vm-btn ${canShare() ? '' : 'vm-btn-primary'}">글 복사</button>`,
      '    </div>',
      '    <textarea id="es-send-manual" class="vm-field" rows="5" readonly hidden aria-label="보낼 글"></textarea>',
      '    <p id="es-send-feedback" class="text-[11px] text-[var(--ink2)]" role="status" aria-live="polite"></p>',
      '  </section>',
      visibilityHtml,
      '</div>'
    ].join('');
  }

  function renderEssaysModal() {
    ensureEssaysModal();
    const body = $('essay-modal-body');
    const domain = ns().TravelEssays;
    if (!body || !domain) return;

    const state = currentEssayState();
    const summary = domain.summarizeEssays(state);
    const catalog = buildRegionCatalog();

    const summaryHtml = [
      '<section class="es-summary-bar">',
      '  <div class="space-y-0.5 min-w-0">',
      `    <div id="es-summary-counts" class="font-extrabold">총 ${Number(summary.total)}편 · ${T.TravelSpirit.iconHtml('lock')} 비공개 ${Number(summary.privateCount)} · ${T.TravelSpirit.iconHtml('people')} 지인용 ${Number(summary.linkCount)} · ${T.TravelSpirit.iconHtml('globe')} 공개용 ${Number(summary.publicCount)}</div>`,
      `    <div class="text-[11px] text-[var(--ink2)]">기준: ${escapeHtml(summary.basisLabel)} · 비공개 일기와 분리 보관</div>`,
      '  </div>',
      `  <button type="button" id="es-toggle-sample-btn" data-on-click="essay.toggleSample" class="vm-btn vm-btn-sm" aria-pressed="${ui.samplePreview ? 'true' : 'false'}">예시 ${ui.samplePreview ? '닫기' : '보기'}</button>`,
      '</section>'
    ].join('');

    const sampleHtml = samplePreviewHtml(catalog);
    const activeEssay = ui.selectedEssayId
      ? state.essays.find(e => e.id === ui.selectedEssayId && e.isSample !== true)
      : null;

    if (ui.selectedEssayId && !activeEssay) ui.selectedEssayId = '';

    const mainHtml = activeEssay
      ? detailHtml(domain, activeEssay, catalog)
      : listHtml(domain, state, catalog);

    body.innerHTML = `${summaryHtml}${sampleHtml}${mainHtml}`;
  }

  // ── 2. 에세이 작성 / 수정 모달 ──
  function captureEditorInputs() {
    const titleEl = $('essay-title-input');
    const lineEl = $('essay-oneline-input');
    const dateEl = $('essay-date-input');
    const bodyEl = $('essay-body-input');
    if (titleEl) editor.title = titleEl.value;
    if (lineEl) editor.oneLine = lineEl.value;
    if (dateEl) editor.date = dateEl.value || editor.date;
    if (bodyEl) editor.body = bodyEl.value;
  }

  function editorSnapshot() {
    return JSON.stringify({
      regionId: editor.regionId,
      tripId: editor.tripId,
      date: editor.date,
      title: editor.title,
      oneLine: editor.oneLine,
      body: editor.body,
      photos: editor.photos,
      visibility: editor.visibility
    });
  }

  function resetEditorDraft(options = {}) {
    const domain = ns().TravelEssays;
    const state = currentEssayState();
    const todayKey = domain ? domain.localDateKey() : '';

    if (options.editEssayId) {
      const existing = (state.essays || []).find(e => e.id === options.editEssayId && e.isSample !== true);
      if (existing) {
        editor.editEssayId = existing.id;
        editor.regionId = existing.regionId || '';
        editor.regionSearch = '';
        editor.visitId = existing.visitId || '';
        editor.tripId = existing.tripId || '';
        editor.date = existing.date || todayKey;
        editor.title = existing.title || '';
        editor.oneLine = existing.oneLine || '';
        editor.body = existing.body || '';
        editor.originalBody = existing.originalBody || '';
        editor.aiPolishedAt = existing.aiPolishedAt || '';
        editor.photos = [...(existing.photos || [])];
        editor.tags = [...(existing.tags || [])];
        editor.visibility = existing.visibility || 'private';
        editor.companion = '';
        editor.mood = '';
        editor.sourceRegionName = '';
        editor.sourceOneLine = '';
        editor.saving = false;
        editor.baseline = editorSnapshot();
        return;
      }
    }

    const draft = options.draft || {};
    editor.editEssayId = '';
    editor.regionId = draft.regionId || options.regionId || '';
    editor.regionSearch = '';
    editor.visitId = draft.visitId || '';
    editor.tripId = draft.tripId || options.tripId || '';
    editor.date = draft.date || todayKey;
    editor.title = draft.title || '';
    editor.oneLine = draft.oneLine || '';
    editor.body = draft.body || '';
    editor.originalBody = draft.originalBody || '';
    editor.aiPolishedAt = '';
    editor.photos = [...(draft.photos || [])];
    editor.tags = [...(draft.tags || [])];
    editor.visibility = draft.visibility || 'private';
    editor.companion = draft.sourceContext?.companion || '';
    editor.mood = draft.sourceContext?.mood || '';
    editor.sourceRegionName = draft.sourceContext?.regionName || '';
    editor.sourceOneLine = draft.sourceContext?.sourceOneLine || '';
    editor.saving = false;
    editor.baseline = editorSnapshot();
  }

  function renderEditorModal() {
    ensureEditorModal();
    const body = $('essay-editor-body');
    const domain = ns().TravelEssays;
    const places = ns().TravelPlaces;
    if (!body || !domain) return;

    const titleHead = $('essay-editor-title');
    if (titleHead) {
      T.TravelSpirit.writeLabel(titleHead, editor.editEssayId
        ? '✏️ 에세이 수정'
        : (editor.visitId ? '✍️ 방문 한 줄에서 에세이 쓰기' : '✍️ 새 여행 에세이'));
    }

    const catalog = buildRegionCatalog();
    const selectedReg = editor.regionId ? catalog?.byId?.get(editor.regionId) : null;

    let regionHtml = '';
    if (selectedReg) {
      regionHtml = [
        '<div id="es-editor-region-pill" class="p-3 rounded-xl bg-[var(--accent-bg)] border border-[var(--accent-line)] flex items-center justify-between gap-2 flex-wrap">',
        `  <div class="min-w-0"><strong class="text-xs font-black text-[var(--ink)]">${T.TravelSpirit.emblemHtml(selectedReg.flag)} ${escapeHtml(selectedReg.name)}</strong><div class="text-[11px] text-[var(--ink2)] truncate">${escapeHtml(selectedReg.pathLabel)}</div></div>`,
        '  <button type="button" id="es-clear-region-btn" data-on-click="essay.clearRegion" class="vm-btn vm-btn-sm">지역 바꾸기</button>',
        '</div>'
      ].join('');
    } else {
      const q = editor.regionSearch.trim();
      const matches = q && places ? places.searchRegions(q, { placeState: currentPlaceState(), limit: 8 }, catalog) : [];
      const featured = places ? places.getFeaturedDomesticRegions(currentPlaceState(), catalog).slice(0, 6) : [];
      const matchHtml = matches.length
        ? `<div class="vm-search-results">${matches.map(r => `<button type="button" class="vm-search-item" data-on-click="essay.selectRegion" data-region-id="${escapeHtml(r.id)}"><span><strong>${T.TravelSpirit.emblemHtml(r.flag)} ${escapeHtml(r.name)}</strong> <span class="text-[11px] text-[var(--ink2)]">${escapeHtml(r.pathLabel)}</span></span><span class="text-[11px] font-bold text-[var(--accent)]">선택</span></button>`).join('')}</div>`
        : '';
      const quickChipsHtml = featured.map(r => `<button type="button" class="vm-chip" data-on-click="essay.selectRegion" data-region-id="${escapeHtml(r.id)}">${escapeHtml(r.sidoShortName)} · ${escapeHtml(r.name)}</button>`).join('');
      regionHtml = [
        '<div class="space-y-2">',
        '  <label for="es-region-search" class="text-xs font-extrabold text-[var(--ink)] block">연결 지역 (선택)</label>',
        `  <input id="es-region-search" type="search" class="vm-field" data-on-input="essay.searchRegion" value="${escapeHtml(editor.regionSearch)}" placeholder="시군구·도시·국가 검색 (예: 강릉, 제주, 교토)">`,
        matchHtml,
        quickChipsHtml ? `<div class="vm-chip-grid">${quickChipsHtml}</div>` : '',
        '</div>'
      ].join('');
    }

    // 여행을 이으면 그 여행의 기록 탭에서 이 글을 찾을 수 있고, 순간 기록과 사진을 골라 담을 수 있다.
    const trips = currentTrips(), linkedTrip = trips.find(trip => trip.id === editor.tripId);
    const tripOptionsHtml = trips.slice().sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || ''))).map(trip => `<option value="${escapeHtml(trip.id)}" ${trip.id === editor.tripId ? 'selected' : ''}>${escapeHtml([trip.title || '이름 없는 여행', trip.startDate].filter(Boolean).join(' · '))}</option>`).join('');
    const goneTripHtml = editor.tripId && !linkedTrip ? `<option value="${escapeHtml(editor.tripId)}" selected>지금은 없는 여행</option>` : '';
    const tripHtml = tripOptionsHtml || goneTripHtml ? `<div><label for="essay-trip-select" class="text-xs font-extrabold text-[var(--ink)] block mb-1">연결 여행 (선택)</label><select id="essay-trip-select" class="vm-field" data-on-change="essay.selectTrip"><option value="">여행과 잇지 않음</option>${goneTripHtml}${tripOptionsHtml}</select></div>` : '';

    const originNoteHtml = editor.sourceOneLine
      ? `<div class="p-2.5 rounded-xl bg-[var(--surface2)] border border-[var(--line)] text-xs text-[var(--ink2)]">남겼던 한 줄: <strong class="text-[var(--ink)]">“${escapeHtml(editor.sourceOneLine)}”</strong></div>`
      : '';

    const photosHtml = editor.photos.length
      ? `<div class="es-photo-grid">${editor.photos.map((src, idx) => `<div class="es-photo-cell"><img src="${escapeHtml(src)}" alt="첨부 사진 ${Number(idx + 1)}"><button type="button" class="es-photo-del" data-on-click="essay.removePhoto" data-photo-idx="${Number(idx)}" aria-label="사진 ${Number(idx + 1)} 삭제">✕</button></div>`).join('')}</div>`
      : '';

    const visButtonsHtml = (domain.VISIBILITY_LIST || []).map(v =>
      `<button type="button" class="es-vis-btn" data-on-click="essay.setEditorVis" data-vis="${escapeHtml(v.id)}" aria-pressed="${editor.visibility === v.id ? 'true' : 'false'}">${root.SulsulTravel.TravelSpirit.visibilityIconHtml(v.id)}<span>${escapeHtml(v.label)}</span></button>`
    ).join('');
    const activeVis = visMeta(editor.visibility);

    body.innerHTML = [
      '<div class="space-y-3">',
      originNoteHtml,
      regionHtml,
      tripHtml,
      '  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">',
      '    <div>',
      '      <label for="essay-date-input" class="text-xs font-extrabold text-[var(--ink)] block mb-1">날짜</label>',
      `      <input id="essay-date-input" type="date" class="vm-field" value="${escapeHtml(editor.date)}">`,
      '    </div>',
      '    <div class="sm:col-span-2">',
      '      <label for="essay-title-input" class="text-xs font-extrabold text-[var(--ink)] block mb-1">에세이 제목</label>',
      `      <input id="essay-title-input" type="text" class="vm-field" value="${escapeHtml(editor.title)}" placeholder="예: 경포 해변의 새벽 공기">`,
      '    </div>',
      '  </div>',
      '  <div>',
      '    <label for="essay-oneline-input" class="text-xs font-extrabold text-[var(--ink)] block mb-1">엽서·요약용 한 줄</label>',
      `    <input id="essay-oneline-input" type="text" class="vm-field" value="${escapeHtml(editor.oneLine)}" placeholder="엽서 카드에 실릴 한 문장">`,
      '  </div>',
      '  <div class="space-y-1.5">',
      '    <div class="flex items-center justify-between gap-2 flex-wrap">',
      '      <label for="essay-body-input" class="text-xs font-extrabold text-[var(--ink)]">에세이 본문</label>',
      '      <div class="flex items-center gap-1.5 flex-wrap">',
      linkedTrip ? `        <button type="button" id="essay-add-records-btn" data-on-click="essay.addRecords" class="vm-btn vm-btn-sm">${T.TravelSpirit.iconHtml('suitcase')} 여행 기록에서 담기</button>` : '',
      `        <button type="button" id="essay-ai-draft-btn" data-on-click="essay.aiDraft" class="vm-btn vm-btn-sm">${T.TravelSpirit.iconHtml('spark')} 한 줄에서 AI 초안</button>`,
      `        <button type="button" id="essay-ai-polish-btn" data-on-click="essay.aiPolish" class="vm-btn vm-btn-sm">${T.TravelSpirit.iconHtml('spark')} AI로 다듬기</button>`,
      '      </div>',
      '    </div>',
      `    <textarea id="essay-body-input" rows="7" class="vm-field" style="min-height:160px;line-height:1.7;" placeholder="그 장소에서 어떤 공기, 냄새, 마음의 결이 남았나요?">${escapeHtml(editor.body)}</textarea>`,
      '  </div>',
      '  <div class="space-y-2">',
      `    <div class="text-xs font-extrabold text-[var(--ink)]">사진 (${Number(editor.photos.length)}/${Number(domain.MAX_PHOTOS)})</div>`,
      photosHtml,
      editor.photos.length < domain.MAX_PHOTOS
        ? '<input id="es-photo-input" type="file" accept="image/*" multiple class="vm-field" data-on-change="essay.uploadPhoto" aria-label="에세이 사진 추가">'
        : '<p class="text-[11px] text-[var(--ink2)]">사진은 최대 6장까지 첨부할 수 있습니다.</p>',
      '  </div>',
      '  <div class="space-y-1.5">',
      '    <div class="text-xs font-extrabold text-[var(--ink)]">누구에게 보일 글인가요?</div>',
      `    <div class="es-vis-grid">${visButtonsHtml}</div>`,
      `    <p class="text-[11px] text-[var(--ink2)] leading-relaxed">${escapeHtml(activeVis.desc)} ${escapeHtml(domain.VISIBILITY_NOTE)}</p>`,
      '  </div>',
      `  <button type="button" id="essay-save-btn" data-on-click="essay.save" class="vm-btn vm-btn-primary w-full" ${editor.saving ? 'disabled' : ''}>${editor.saving ? '저장 중…' : (editor.editEssayId ? '에세이 수정 저장' : '에세이 저장하기')}</button>`,
      '</div>'
    ].join('');
  }

  // ── 3. 여행 엽서 카드 캔버스 합성 & 2탭 공유 ──
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    if (!raw) return [];
    const lines = [];
    let current = '';
    for (const ch of raw) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current.trim());
        current = ch === ' ' ? '' : ch;
        if (lines.length >= maxLines) break;
      } else {
        current = test;
      }
    }
    if (current.trim() && lines.length < maxLines) {
      lines.push(current.trim());
    } else if (lines.length === maxLines && current.trim()) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`;
    }
    return lines;
  }

  function drawDomesticMap(ctx, mapData, box, pal) {
    const { x, y, w, h } = box;
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 24);
    ctx.fillStyle = pal.mapBg;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip();

    if (mapData.kind === 'domestic' && Array.isArray(mapData.bgPaths) && mapData.bgPaths.length && typeof Path2D === 'function') {
      const parts = String(mapData.viewBox || '0 0 800 759').split(/\s+/).map(Number);
      const vx = Number.isFinite(parts[0]) ? parts[0] : 0;
      const vy = Number.isFinite(parts[1]) ? parts[1] : 0;
      const vw = Number.isFinite(parts[2]) && parts[2] > 0 ? parts[2] : 800;
      const vh = Number.isFinite(parts[3]) && parts[3] > 0 ? parts[3] : 759;
      const pad = 28;
      const scale = Math.min((w - pad * 2) / vw, (h - 70 - pad) / vh);
      const ox = x + (w - vw * scale) / 2 - vx * scale;
      const oy = y + (h - 46 - vh * scale) / 2 - vy * scale;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      for (const item of mapData.bgPaths) {
        if (!item.path) continue;
        const pathObj = new Path2D(item.path);
        ctx.fillStyle = item.isTarget ? pal.highlight : pal.mapFill;
        ctx.fill(pathObj);
        ctx.strokeStyle = item.isTarget ? pal.highlightStroke : pal.mapStroke;
        ctx.lineWidth = (item.isTarget ? 2.4 : 1.1) / scale;
        ctx.stroke(pathObj);
      }
      if (mapData.highlightPath) {
        const hl = new Path2D(mapData.highlightPath);
        ctx.fillStyle = pal.highlight;
        ctx.fill(hl);
        ctx.strokeStyle = pal.highlightStroke;
        ctx.lineWidth = 2.8 / scale;
        ctx.stroke(hl);
      }
      ctx.restore();
    } else {
      // 해외 여행지는 나침반 엠블럼과 국기로 표현
      const cx = x + w / 2;
      const cy = y + (h - 40) / 2;
      ctx.strokeStyle = pal.mapStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(w, h) * 0.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = pal.ink;
      ctx.font = '700 84px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mapData.flag || '🌎', cx, cy);
    }

    // 지도 박스 하단 지역 캡션
    ctx.fillStyle = pal.ink;
    ctx.font = '800 26px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(mapData.regionLabel || '', x + 22, y + h - 20, w - 44);
    ctx.restore();
  }

  function paintPostcardCanvas(canvas, postcard, theme, loadedImage = null) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width = 1080;
    const H = canvas.height = 1350;

    const pal = theme === 'forest'
      ? {
          outer: '#0d1915',
          card: '#15251f',
          border: '#2d463c',
          ink: '#f5f2ea',
          ink2: '#b0c2ba',
          accent: '#e2bd56',
          mapBg: '#101d18',
          mapFill: '#21372f',
          mapStroke: '#3b5b4e',
          highlight: '#e2bd56',
          highlightStroke: '#fff7d6'
        }
      : {
          outer: '#ede6d8',
          card: '#fcfaf4',
          border: '#d8cebc',
          ink: '#1e2b24',
          ink2: '#635e54',
          accent: '#2d6a4f',
          mapBg: '#f3ede0',
          mapFill: '#e2d9c6',
          mapStroke: '#baa98e',
          highlight: '#2d6a4f',
          highlightStroke: '#143b2a'
        };

    // 외곽 배경 + 엽서 프레임
    ctx.fillStyle = pal.outer;
    ctx.fillRect(0, 0, W, H);
    roundRectPath(ctx, 36, 36, W - 72, H - 72, 36);
    ctx.fillStyle = pal.card;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 상단 헤더
    ctx.fillStyle = pal.accent;
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SULSUL TRAVEL · ARCHIVE POSTCARD', 80, 108);

    ctx.fillStyle = pal.ink2;
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(postcard.date || '', W - 80, 108);

    // 지도 + 사진 영역
    const hasPhoto = Boolean(loadedImage);
    const mapInfo = { ...postcard.map, flag: postcard.flag, regionLabel: `${postcard.flag} ${postcard.map.regionLabel || postcard.regionName}` };
    if (hasPhoto) {
      // 좌측 사진 + 우측 지도
      const px = 80;
      const py = 148;
      const pw = 450;
      const ph = 490;
      ctx.save();
      roundRectPath(ctx, px, py, pw, ph, 24);
      ctx.fillStyle = pal.mapBg;
      ctx.fill();
      ctx.clip();
      const ir = loadedImage.width / Math.max(1, loadedImage.height);
      const br = pw / ph;
      let sw = loadedImage.width;
      let sh = loadedImage.height;
      let sx = 0;
      let sy = 0;
      if (ir > br) {
        sw = loadedImage.height * br;
        sx = (loadedImage.width - sw) / 2;
      } else {
        sh = loadedImage.width / br;
        sy = (loadedImage.height - sh) / 2;
      }
      ctx.drawImage(loadedImage, sx, sy, sw, sh, px, py, pw, ph);
      ctx.restore();
      ctx.save();
      roundRectPath(ctx, px, py, pw, ph, 24);
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      drawDomesticMap(ctx, mapInfo, { x: 554, y: 148, w: 446, h: 490 }, pal);
    } else {
      drawDomesticMap(ctx, mapInfo, { x: 80, y: 148, w: W - 160, h: 500 }, pal);
    }

    // 에디토리얼 본문 구역
    let cursorY = 716;
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.accent;
    ctx.font = '800 24px sans-serif';
    ctx.fillText(postcard.pathLabel || postcard.regionName || '나의 여행 기록', 80, cursorY, W - 160);
    cursorY += 56;

    ctx.fillStyle = pal.ink;
    ctx.font = '900 44px sans-serif';
    const titleLines = wrapCanvasText(ctx, postcard.title, W - 160, 2);
    for (const line of titleLines) {
      ctx.fillText(line, 80, cursorY);
      cursorY += 56;
    }

    cursorY += 16;
    ctx.fillStyle = pal.ink2;
    ctx.font = '600 32px sans-serif';
    const quoteLines = wrapCanvasText(ctx, `“${postcard.oneLine}”`, W - 160, 4);
    for (const line of quoteLines) {
      ctx.fillText(line, 80, cursorY);
      cursorY += 48;
    }

    if (postcard.tags?.length) {
      cursorY += 20;
      ctx.fillStyle = pal.accent;
      ctx.font = '700 24px sans-serif';
      ctx.fillText(postcard.tags.map(t => `#${t}`).join('  '), 80, Math.min(cursorY, 1170), W - 160);
    }

    // 하단 앱 주소 푸터
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(80, 1216);
    ctx.lineTo(W - 80, 1216);
    ctx.stroke();

    ctx.fillStyle = pal.ink;
    ctx.font = '800 28px serif';
    ctx.textAlign = 'left';
    ctx.fillText('Sulsul Travel', 80, 1268);

    ctx.fillStyle = pal.ink2;
    ctx.font = '700 23px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(postcard.appUrl || 'https://sulsul-travel.vercel.app', W - 80, 1268);
  }

  function snapshotPostcardBlob(canvas, postcard, seq) {
    if (!canvas || typeof canvas.toBlob !== 'function') return;
    const safeTitle = String(postcard.title || '여행엽서').replace(/[<>:"/\\|?*\s]+/g, '_').slice(0, 32) || '엽서';
    const filename = `sulsul_postcard_${safeTitle}.png`;
    canvas.toBlob(blob => {
      if (seq !== postcardState.renderSeq || !blob) return;
      postcardState.blob = blob;
      postcardState.filename = filename;
      postcardState.file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
    }, 'image/png');
  }

  // 국내 엽서는 지도 경계선이 있어야 완성된다(v2.7.0). 받는 동안에는 공유·저장을 막아 지도 없는 엽서가 나가지 않게 한다.
  // 끝내 받지 못하면 그 사실을 알리고 지도 없이 공유할 수 있게 연다. 기다려야 하면 true를 돌려준다.
  function waitForPostcardMap(postcard, seq) {
    const loader = ns().KoreaMapLoader;
    if (postcard.map.kind !== 'domestic' || loader.ready()) return false;
    if (postcardState.mapFailed) {
      setPostcardFeedback('지도 그림을 받지 못해 지도 없이 만들었습니다. 엽서를 다시 열면 한 번 더 받습니다.');
      return false;
    }
    const buttons = ['postcard-share-btn', 'postcard-download-btn'].map($).filter(Boolean);
    buttons.forEach(button => { button.disabled = true; });
    setPostcardFeedback('지도 그림을 받는 중입니다. 잠시만 기다려 주세요.');
    loader.load().catch(() => { postcardState.mapFailed = true; }).then(() => { if (seq === postcardState.renderSeq) renderPostcardModal(); });
    return true;
  }

  function renderPostcardModal() {
    ensurePostcardModal();
    const body = $('essay-postcard-body');
    const domain = ns().TravelEssays;
    if (!body || !domain) return;

    const sourceList = postcardState.isSample
      ? (domain.SAMPLE_PREVIEW_ESSAYS || [])
      : (currentEssayState().essays || []);
    const essay = sourceList.find(e => e.id === postcardState.essayId);
    if (!essay) {
      body.innerHTML = '<p class="text-xs text-[var(--ink2)]">엽서로 만들 에세이를 찾지 못했습니다.</p>';
      return;
    }

    const catalog = buildRegionCatalog();
    const postcard = domain.extractPostcardData(essay, { catalog });
    postcardState.data = postcard;
    postcardState.blob = null;
    postcardState.file = null;
    const seq = ++postcardState.renderSeq;

    const privacyHintHtml = essay.visibility === 'private' && !essay.isSample
      ? `<p class="text-[11px] font-bold text-[var(--ink2)] p-2.5 rounded-xl bg-[var(--surface2)] border border-[var(--line)]">${T.TravelSpirit.iconHtml('lock')} 비공개 에세이입니다 · 공유하기를 누르면 이 엽서 이미지에 담긴 정보만 선택한 앱으로 전달됩니다.</p>`
      : '';

    body.innerHTML = [
      '<div class="space-y-3">',
      privacyHintHtml,
      '  <div class="flex items-center justify-between gap-2 flex-wrap">',
      '    <span class="text-xs font-extrabold text-[var(--ink)]">엽서 스타일</span>',
      '    <div class="flex items-center gap-1.5">',
      `      <button type="button" class="vm-btn vm-btn-sm es-style-btn" data-on-click="essay.setPostcardTheme" data-theme="paper" aria-pressed="${postcardState.theme === 'paper' ? 'true' : 'false'}">웜 페이퍼</button>`,
      `      <button type="button" class="vm-btn vm-btn-sm es-style-btn" data-on-click="essay.setPostcardTheme" data-theme="forest" aria-pressed="${postcardState.theme === 'forest' ? 'true' : 'false'}">딥 포레스트</button>`,
      '    </div>',
      '  </div>',
      '  <div class="es-postcard-preview">',
      '    <canvas id="essay-postcard-canvas" class="es-postcard-canvas" width="1080" height="1350" aria-label="여행 엽서 카드 미리보기"></canvas>',
      '  </div>',
      '  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">',
      `    <button type="button" id="postcard-share-btn" data-on-click="essay.sharePostcard" class="vm-btn vm-btn-primary w-full">${T.TravelSpirit.iconHtml('send')} 엽서 공유하기</button>`,
      `    <button type="button" id="postcard-download-btn" data-on-click="essay.downloadPostcard" class="vm-btn w-full">${T.TravelSpirit.iconHtml('save')} 이미지 저장</button>`,
      '  </div>',
      '  <p id="postcard-feedback" class="text-[11px] text-[var(--ink2)] text-center" role="status" aria-live="polite">지도 · 한 줄 · 앱 주소가 포함된 엽서가 준비되었습니다.</p>',
      '</div>'
    ].join('');

    const canvas = $('essay-postcard-canvas');
    if (!canvas) return;
    if (waitForPostcardMap(postcard, seq)) { paintPostcardCanvas(canvas, postcard, postcardState.theme, null); return; }
    paintPostcardCanvas(canvas, postcard, postcardState.theme, null);
    snapshotPostcardBlob(canvas, postcard, seq);

    if (postcard.photo && typeof Image === 'function') {
      const img = new Image();
      img.onload = () => {
        if (seq !== postcardState.renderSeq) return;
        const currentCanvas = $('essay-postcard-canvas');
        if (!currentCanvas) return;
        paintPostcardCanvas(currentCanvas, postcard, postcardState.theme, img);
        snapshotPostcardBlob(currentCanvas, postcard, seq);
      };
      img.src = postcard.photo;
    }
  }

  function refreshLinkedViews() {
    ns().VisitMapUI?.refreshAllViews?.();
    ns().TripEssays?.refresh();
    ns().HubView?.renderEssayResults();
    const listModal = $(ESSAYS_MODAL_ID);
    if (listModal && !listModal.classList.contains('sheet-closed')) {
      renderEssaysModal();
    }
  }

  // ── 4. 액션 핸들러 ──
  function open({ visFilter = null, essayId = '' } = {}) {
    if (visFilter) ui.visFilter = visFilter;
    ui.selectedEssayId = essayId || '';
    ensureEssaysModal();
    renderEssaysModal();
    root.openModal(ESSAYS_MODAL_ID);
  }

  function closeListModal() {
    root.closeModal(ESSAYS_MODAL_ID, true);
    return true;
  }

  function backToList() {
    ui.selectedEssayId = '';
    renderEssaysModal();
  }

  function setVisFilter(vis) {
    ui.visFilter = ['all', 'private', 'link', 'public'].includes(vis) ? vis : 'all';
    renderEssaysModal();
  }

  function setSearchQuery(val) {
    ui.searchQuery = String(val || '');
    renderEssaysModal();
    const el = $('essay-search-input');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  function toggleSamplePreview() {
    ui.samplePreview = !ui.samplePreview;
    renderEssaysModal();
  }

  function openRegionOnMap(regionId) {
    if (!regionId) return;
    closeListModal();
    ns().VisitMapUI?.open?.({ regionId });
  }

  function openEditor({ essayId = '', regionId = '', tripId = '', draft = null } = {}) {
    resetEditorDraft({ editEssayId: essayId, regionId, tripId, draft });
    ensureEditorModal();
    renderEditorModal();
    root.openModal(EDITOR_MODAL_ID);
  }

  function closeEditorModal(force = false) {
    if (editor.saving && !force) {
      notify('에세이 저장을 마친 뒤 닫아 주세요.');
      return false;
    }
    if (!force && isDirty()) {
      if (typeof confirm === 'function' && !confirm('작성 중인 에세이가 있습니다. 저장하지 않고 창을 닫으시겠습니까?')) {
        return false;
      }
    }
    root.closeModal(EDITOR_MODAL_ID, true);
    return true;
  }

  function openFromVisitId(visitId, regionId = '') {
    const domain = ns().TravelEssays;
    if (!domain) return false;
    const essayState = currentEssayState();
    const existing = visitId ? domain.findEssayByVisitId(essayState, visitId) : null;
    if (existing) {
      open({ essayId: existing.id });
      return true;
    }
    const placeState = currentPlaceState();
    const places = ns().TravelPlaces;
    const snap = places ? places.resolveTimelineAndStats(placeState, currentTrips(), { includeDerived: true }) : null;
    const visit = (snap?.visits || []).find(v => v.id === visitId) || { regionId, id: visitId };
    const reg = (visit.regionId || regionId) ? snap?.catalog?.byId?.get(visit.regionId || regionId) : null;
    const draft = domain.buildDraftFromVisit(visit, reg);
    openEditor({ draft });
    return true;
  }

  // 여행 기록에서 고른 글과 사진을 쓰고 있는 글 뒤에 붙인다. 고르는 창은 trip-essays.js가 연다.
  function addContent({ text = '', photos = [], oneLine = '' } = {}) {
    captureEditorInputs();
    if (text) editor.body = [editor.body.trimEnd(), text].filter(Boolean).join('\n\n');
    if (!editor.oneLine.trim()) editor.oneLine = oneLine;
    editor.photos = [...editor.photos, ...photos].slice(0, ns().TravelEssays.MAX_PHOTOS);
    renderEditorModal();
  }
  function addRecords() {
    captureEditorInputs();
    return ns().TripEssays.openAppend({ tripId: editor.tripId, date: editor.date, photoCount: editor.photos.length, bodyLength: editor.body.length });
  }
  function selectEditorTrip(tripId) {
    captureEditorInputs();
    editor.tripId = tripId;
    renderEditorModal();
    $('essay-trip-select')?.focus();
  }
  function openLinkedTrip(tripId) {
    closeListModal();
    root.openTripWorkspace(tripId);
    root.switchTab('journal');
  }

  // 에세이를 글로 보낸다. 화면에 보이는 글이 그대로 나가므로 따로 미리 보이지 않는다.
  const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const sendFeedback = message => { const box = $('es-send-feedback'); if (box) box.textContent = message; };
  function selectedText() {
    const essay = currentEssayState().essays.find(item => item.id === ui.selectedEssayId);
    return essay ? ns().TravelEssays.shareText(essay, { place: buildRegionCatalog()?.byId?.get(essay.regionId)?.name || '' }) : '';
  }
  async function copyText() {
    const text = selectedText();
    if (!text) return false;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('복사 기능 없음');
      await navigator.clipboard.writeText(text);
      sendFeedback('글을 복사했습니다. 메신저에 붙여 넣으세요.');
      return true;
    } catch (_) {
      const manual = $('es-send-manual');
      if (manual) { manual.hidden = false; manual.value = text; manual.focus(); manual.setSelectionRange(0, text.length); }
      sendFeedback('자동 복사가 막혔습니다. 골라 둔 글을 길게 누르거나 Ctrl+C로 복사하세요.');
      return false;
    }
  }
  async function sendText() {
    const text = selectedText();
    if (!text) return false;
    if (!canShare()) return copyText();
    try {
      await navigator.share({ text });
      sendFeedback('공유 창으로 글을 보냈습니다.');
      return true;
    } catch (error) {
      if (error?.name === 'AbortError') return false;
      return copyText();
    }
  }

  function searchEditorRegion(val) {
    captureEditorInputs();
    editor.regionSearch = String(val || '');
    renderEditorModal();
    const el = $('es-region-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  function selectEditorRegion(regionId) {
    captureEditorInputs();
    editor.regionId = regionId || '';
    editor.regionSearch = '';
    const cat = buildRegionCatalog();
    const reg = editor.regionId ? cat?.byId?.get(editor.regionId) : null;
    if (reg && !editor.title.trim()) {
      editor.title = `${reg.name}에서의 기억`;
    }
    renderEditorModal();
  }

  function clearEditorRegion() {
    captureEditorInputs();
    editor.regionId = '';
    renderEditorModal();
    $('es-region-search')?.focus();
  }

  function setEditorVisibility(vis) {
    captureEditorInputs();
    editor.visibility = ns().TravelEssays?.normalizeVisibility?.(vis) || 'private';
    renderEditorModal();
  }

  async function setDetailVisibility(essayId, vis) {
    if (!essayId || ui.busy) return false;
    const domain = ns().TravelEssays;
    const store = ns().EssayStore;
    if (!domain || !store) return false;
    ui.busy = true;
    try {
      await store.mutate(draft => domain.setVisibility(draft, essayId, vis).state);
      refreshLinkedViews();
      const v = visMeta(vis);
      notify(`${v.icon} ${v.label} 표시로 바꿨습니다. 표시만으로 공개되지는 않습니다.`);
      return true;
    } catch (error) {
      notify(`변경하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      ui.busy = false;
    }
  }

  async function uploadEditorPhotos(event) {
    captureEditorInputs();
    const domain = ns().TravelEssays;
    const files = Array.from(event?.target?.files || []);
    if (!files.length || !domain) return false;
    try {
      const comp = ns().PhotoCompression;
      for (const file of files) {
        if (editor.photos.length >= domain.MAX_PHOTOS) break;
        let dataUrl = '';
        if (comp && typeof comp.compress === 'function' && typeof comp.toDataUrl === 'function') {
          const out = await comp.compress(file, { preset: 'photo', maxDimension: 960 });
          dataUrl = await comp.toDataUrl(out.source);
        } else {
          dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('사진을 읽지 못했습니다.'));
            reader.readAsDataURL(file);
          });
        }
        if (dataUrl) editor.photos.push(dataUrl);
      }
      renderEditorModal();
      return true;
    } catch (error) {
      notify(`사진을 불러오지 못했습니다. ${error?.message || ''}`);
      return false;
    }
  }

  function removeEditorPhoto(idx) {
    captureEditorInputs();
    if (!Number.isInteger(idx) || idx < 0 || idx >= editor.photos.length) return;
    editor.photos.splice(idx, 1);
    renderEditorModal();
  }

  async function requestAiDraft(mode = 'expand') {
    captureEditorInputs();
    const domain = ns().TravelEssays;
    if (!domain || typeof root.startAiDraftJob !== 'function') return null;

    if (mode === 'polish' && !editor.body.trim()) {
      notify('다듬을 에세이 본문을 먼저 적어 주세요.');
      return null;
    }
    if (mode === 'expand' && !editor.oneLine.trim() && !editor.body.trim() && !editor.regionId) {
      notify('지역을 선택하거나 한 줄 메모를 먼저 적어 주세요.');
      return null;
    }

    const cat = buildRegionCatalog();
    const reg = editor.regionId ? cat?.byId?.get(editor.regionId) : null;
    const localContext = {
      regionName: reg?.name || editor.sourceRegionName || '',
      pathLabel: reg?.pathLabel || editor.sourceRegionName || '',
      date: editor.date,
      oneLine: editor.oneLine,
      companion: editor.companion,
      mood: editor.mood,
      tags: [...new Set([...(editor.tags || []), ...(reg?.tags || [])])],
      currentBody: editor.body,
      mode
    };
    const prompt = domain.buildAiEssayPrompt(localContext);
    const sourceText = mode === 'polish'
      ? editor.body
      : (editor.oneLine || editor.body || `${localContext.pathLabel || '여행지'} 방문 한 줄`);

    return root.startAiDraftJob({
      id: `essay:${mode}:${editor.editEssayId || editor.regionId || 'new'}:${Date.now()}`,
      tripId: editor.tripId || editor.editEssayId || 'standalone-essay',
      targetId: editor.editEssayId || editor.regionId || 'essay-editor',
      kind: mode === 'polish' ? 'essay-polish' : 'essay-draft',
      baseRevision: 0,
      input: {
        prompt,
        mode,
        regionName: localContext.regionName || '독립 여행 에세이',
        sourceText,
        allowLocalFallback: true,
        localContext,
        expectedBody: editor.body,
        expectedOneLine: editor.oneLine
      }
    });
  }

  function applyAiDraft(job) {
    const modal = $(EDITOR_MODAL_ID);
    if (!modal || modal.classList.contains('sheet-closed')) return 'conflict';
    captureEditorInputs();
    const expBody = job?.input?.expectedBody;
    const expLine = job?.input?.expectedOneLine;
    if ((expBody !== undefined && editor.body !== expBody) || (expLine !== undefined && editor.oneLine !== expLine)) {
      return 'conflict';
    }
    editor.originalBody = editor.originalBody || editor.body || editor.oneLine;
    editor.body = String(job.draft?.text || '');
    editor.aiPolishedAt = new Date().toISOString();
    renderEditorModal();
    return 'applied';
  }

  async function saveEditor() {
    if (editor.saving) return false;
    captureEditorInputs();
    const domain = ns().TravelEssays;
    const store = ns().EssayStore;
    if (!domain || !store) return false;
    if (!editor.title.trim() && !editor.body.trim()) {
      notify('에세이 제목이나 본문을 입력해 주세요.');
      return false;
    }

    editor.saving = true;
    renderEditorModal();
    let savedEssay = null;
    try {
      const cat = buildRegionCatalog();
      const reg = editor.regionId ? cat?.byId?.get(editor.regionId) : null;
      const mergedTags = [...new Set([...(editor.tags || []), ...(reg?.tags || [])])];

      await store.mutate(draft => {
        if (editor.editEssayId) {
          const res = domain.updateEssay(draft, editor.editEssayId, {
            regionId: editor.regionId,
            visitId: editor.visitId,
            tripId: editor.tripId,
            date: editor.date,
            title: editor.title,
            oneLine: editor.oneLine,
            body: editor.body,
            originalBody: editor.originalBody,
            aiPolishedAt: editor.aiPolishedAt,
            photos: editor.photos,
            tags: mergedTags,
            visibility: editor.visibility
          });
          savedEssay = res.essay;
          return res.state;
        }
        const res = domain.createEssay(draft, {
          regionId: editor.regionId,
          visitId: editor.visitId,
          tripId: editor.tripId,
          date: editor.date,
          title: editor.title,
          oneLine: editor.oneLine,
          body: editor.body,
          originalBody: editor.originalBody,
          aiPolishedAt: editor.aiPolishedAt,
          photos: editor.photos,
          tags: mergedTags,
          visibility: editor.visibility
        });
        savedEssay = res.essay;
        return res.state;
      });
      editor.baseline = editorSnapshot();
      closeEditorModal(true);
      if (savedEssay) ui.selectedEssayId = savedEssay.id;
      refreshLinkedViews();
      notify(`‘${savedEssay?.title || '에세이'}’을(를) 저장했습니다.`);
      return true;
    } catch (error) {
      notify(`저장하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      editor.saving = false;
      const modal = $(EDITOR_MODAL_ID);
      if (modal && !modal.classList.contains('sheet-closed')) renderEditorModal();
    }
  }

  async function deleteEssayById(essayId) {
    if (!essayId || ui.busy) return false;
    if (typeof confirm === 'function' && !confirm('이 에세이를 삭제할까요? 연결된 방문 기록과 비공개 일기는 그대로 남습니다. 지운 직후 10초 동안 되돌릴 수 있습니다.')) {
      return false;
    }
    const domain = ns().TravelEssays;
    const store = ns().EssayStore;
    if (!domain || !store) return false;
    ui.busy = true;
    try {
      let removed = null, at = 0;
      await store.mutate(draft => {
        at = draft.essays.findIndex(item => item.id === essayId); removed = draft.essays[at] || null;
        return domain.deleteEssay(draft, essayId);
      });
      if (ui.selectedEssayId === essayId) ui.selectedEssayId = '';
      refreshLinkedViews();
      if (removed) ns().UndoDelete.offer({ message: '에세이를 삭제했습니다.', restore: async () => {
        await store.mutate(draft => { if (!draft.essays.some(item => item.id === removed.id)) draft.essays.splice(Math.min(at, draft.essays.length), 0, removed); });
        refreshLinkedViews();
      } });
      else notify('에세이를 삭제했습니다.');
      return true;
    } catch (error) {
      notify(`삭제하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      ui.busy = false;
    }
  }

  function openPostcard(essayId, { sample = false } = {}) {
    if (!essayId) return false;
    postcardState.essayId = essayId;
    postcardState.isSample = Boolean(sample);
    postcardState.mapFailed = false;
    ensurePostcardModal();
    renderPostcardModal();
    root.openModal(POSTCARD_MODAL_ID);
    return true;
  }

  function closePostcardModal() {
    root.closeModal(POSTCARD_MODAL_ID, true);
    return true;
  }

  function setPostcardTheme(theme) {
    postcardState.theme = theme === 'forest' ? 'forest' : 'paper';
    renderPostcardModal();
  }

  function canvasBlobReady() {
    if (postcardState.file && postcardState.blob) return Promise.resolve({ blob: postcardState.blob, file: postcardState.file, filename: postcardState.filename });
    const canvas = $('essay-postcard-canvas');
    if (!canvas || typeof canvas.toBlob !== 'function') return Promise.resolve(null);
    return new Promise(resolve => {
      const safeTitle = String(postcardState.data?.title || '여행엽서').replace(/[<>:"/\\|?*\s]+/g, '_').slice(0, 32) || '엽서';
      const filename = `sulsul_postcard_${safeTitle}.png`;
      canvas.toBlob(blob => {
        if (!blob) { resolve(null); return; }
        const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
        postcardState.blob = blob;
        postcardState.file = file;
        postcardState.filename = filename;
        resolve({ blob, file, filename });
      }, 'image/png');
    });
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'sulsul_postcard.png';
    try {
      document.body.append(a);
      a.click();
    } finally {
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  }

  function setPostcardFeedback(msg) {
    const fb = $('postcard-feedback');
    if (fb) fb.textContent = msg;
  }

  async function sharePostcard() {
    const data = postcardState.data;
    if (!data) return false;
    const shareText = `${data.title}\n“${data.oneLine}”\n${data.appUrl}`;
    const ready = postcardState.file && postcardState.blob
      ? { blob: postcardState.blob, file: postcardState.file, filename: postcardState.filename }
      : await canvasBlobReady();

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (ready?.file && (!navigator.canShare || navigator.canShare({ files: [ready.file] }))) {
          await navigator.share({ files: [ready.file], title: data.title, text: shareText });
        } else {
          await navigator.share({ title: data.title, text: shareText, url: data.appUrl });
        }
        setPostcardFeedback('여행 엽서를 공유 창으로 전달했습니다.');
        notify('여행 엽서를 공유했습니다.');
        return true;
      } catch (error) {
        if (error?.name === 'AbortError') {
          setPostcardFeedback('공유를 취소했습니다. 언제든 다시 공유하거나 이미지로 저장할 수 있습니다.');
          return false;
        }
      }
    }

    if (ready?.blob) {
      triggerBlobDownload(ready.blob, ready.filename);
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
    } catch (_) {}
    setPostcardFeedback('엽서 이미지를 저장하고 한 줄·앱 주소를 함께 준비했습니다.');
    notify('엽서 이미지를 저장했습니다.');
    return true;
  }

  async function downloadPostcard() {
    const ready = postcardState.file && postcardState.blob
      ? { blob: postcardState.blob, filename: postcardState.filename }
      : await canvasBlobReady();
    if (!ready?.blob) {
      notify('엽서 이미지를 준비하지 못했습니다.');
      return false;
    }
    triggerBlobDownload(ready.blob, ready.filename);
    setPostcardFeedback(`${ready.filename} 파일을 저장했습니다.`);
    notify('엽서 이미지를 저장했습니다.');
    return true;
  }

  function isDirty() {
    const modal = $(EDITOR_MODAL_ID);
    if (!modal || modal.classList.contains('sheet-closed')) return false;
    captureEditorInputs();
    return editorSnapshot() !== editor.baseline;
  }

  // 앱이 꺼졌을 때 되살릴 글(v2.8.2)
  const DRAFT_FIELDS = ['regionId', 'visitId', 'tripId', 'date', 'title', 'oneLine', 'body', 'originalBody', 'tags', 'visibility', 'companion', 'mood', 'sourceRegionName', 'sourceOneLine'];
  T.DraftRecovery.define('essay', { modal: EDITOR_MODAL_ID, label: '여행 에세이',
    read: () => {
      captureEditorInputs();
      if (![editor.title, editor.oneLine, editor.body].some(value => String(value || '').trim())) return null;
      return { essayId: editor.editEssayId, fields: Object.fromEntries(DRAFT_FIELDS.map(key => [key, editor[key]])), photoCount: editor.photos.length, text: [editor.title, editor.oneLine, editor.body].filter(Boolean).join('\n') };
    },
    restore: data => {
      const exists = (currentEssayState().essays || []).some(essay => essay.id === data.essayId && essay.isSample !== true);
      openEditor({ essayId: exists ? data.essayId : '' });
      for (const key of DRAFT_FIELDS) if (key in data.fields) editor[key] = data.fields[key];
      renderEditorModal();
      return true;
    } });
  T.ModalRules.define(EDITOR_MODAL_ID, {
    busy: () => editor.saving && '에세이 저장을 마친 뒤 닫아 주세요.',
    dirty: () => isDirty()
  });

  T.UiActions.define('essay', {
    open: () => open(),
    openFromAnalytics: () => open(),
    close: () => closeListModal(),
    openDetail: el => open({ essayId: el.dataset.essayId || '' }),
    backToList: () => backToList(),
    setVisFilter: el => setVisFilter(el.dataset.vis || 'all'),
    search: el => setSearchQuery(el.value),
    toggleSample: () => toggleSamplePreview(),
    openRegion: el => openRegionOnMap(el.dataset.regionId || ''),
    openNew: el => openEditor({ regionId: el.dataset.regionId || '', tripId: el.dataset.tripId || '' }),
    openEdit: el => openEditor({ essayId: el.dataset.essayId || '' }),
    closeEditor: () => closeEditorModal(),
    searchRegion: el => searchEditorRegion(el.value),
    selectRegion: el => selectEditorRegion(el.dataset.regionId || ''),
    clearRegion: () => clearEditorRegion(),
    setEditorVis: el => setEditorVisibility(el.dataset.vis || 'private'),
    setDetailVis: el => setDetailVisibility(el.dataset.essayId || '', el.dataset.vis || 'private'),
    uploadPhoto: (el, event) => uploadEditorPhotos(event),
    removePhoto: el => removeEditorPhoto(Number(el.dataset.photoIdx)),
    aiDraft: () => requestAiDraft('expand'),
    aiPolish: () => requestAiDraft('polish'),
    save: () => saveEditor(),
    delete: el => deleteEssayById(el.dataset.essayId || ''),
    growFromVisit: el => openFromVisitId(el.dataset.visitId || '', el.dataset.regionId || ''),
    promoteFromJournal: () => ns().TripEssays.start(),
    selectTrip: el => selectEditorTrip(el.value),
    addRecords: () => addRecords(),
    openTrip: el => openLinkedTrip(el.dataset.tripId || ''),
    sendText: () => sendText(),
    copyText: () => copyText(),
    openPostcard: el => openPostcard(el.dataset.essayId || '', { sample: el.dataset.sample === 'true' }),
    closePostcard: () => closePostcardModal(),
    setPostcardTheme: el => setPostcardTheme(el.dataset.theme || 'paper'),
    sharePostcard: () => sharePostcard(),
    downloadPostcard: () => downloadPostcard()
  });

  T.EssayUI = Object.freeze({
    ui,
    editor,
    postcardState,
    open,
    close: closeListModal,
    openEditor,
    closeEditor: closeEditorModal,
    openFromVisitId,
    addContent,
    openPostcard,
    closePostcard: closePostcardModal,
    applyAiDraft,
    renderEssaysModal,
    renderEditorModal,
    renderPostcardModal,
    refreshLinkedViews
  });
})(typeof window !== 'undefined' ? window : globalThis);
