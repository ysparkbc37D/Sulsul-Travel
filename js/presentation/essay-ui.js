/* 여행 에세이 목록과 읽기 창 (v2.6.6, v3.0.1에 다시 씀. SulsulTravel.EssayUI).
 * 비공개 일기(State.trips[].journals)와 따로 EssayStore에 담긴 글을 찾고, 읽고, 글로 보낸다.
 * 쓰기는 essay-editor-ui.js, 엽서는 postcard-ui.js, 여행 기록과 잇는 화면은 trip-essays.js가 맡는다.
 * - 예시 에세이는 '예시'로 표시하고 모든 개수와 통계에서 뺀다.
 * - 찾는 동안 입력칸을 다시 그리지 않는다. 다시 그리면 한글 조합이 끊긴다(실록 206호). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-essays';
  const FEW = 5; // 이보다 적으면 거르기와 찾기를 두지 않는다. 홈의 여행 목록과 같은 기준이다.
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const pressedHtml = on => on ? 'true' : 'false';
  // 저장된 문서를 그대로 읽는다. 사진까지 베끼지 않도록 하되 고치지 않는다.
  const essayState = () => T.EssayStore.read(state => state);
  const catalogOf = () => T.TravelPlaces.buildCatalog(T.PlaceStore.getState());
  const notify = message => root.showToast(message, 3000);
  const isOpen = () => $(MODAL_ID)?.classList.contains('sheet-closed') === false;
  const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // listTop은 글을 읽고 돌아왔을 때 목록을 되돌려 둘 자리
  const ui = { visFilter: 'all', query: '', essayId: '', samples: false, listTop: 0, busy: false };
  const selected = () => ui.essayId ? essayState().essays.find(essay => essay.id === ui.essayId && essay.isSample !== true) || null : null;

  function ensureModal() {
    if ($(MODAL_ID)) return;
    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="essay.close"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="essay-modal-title">
        <div class="sheet-sticky-header sheet-head">
          ${T.TravelSpirit.poseHtml('pencil')}
          <div><h3 id="essay-modal-title">여행 에세이</h3><p id="es-summary-counts"></p></div>
          <button type="button" class="sheet-x" data-on-click="essay.close" aria-label="에세이 목록 닫기">${iconHtml('close')}</button>
        </div>
        <div id="essay-modal-body" class="sheet-scroll-body ui-stack"></div>
        <div id="essay-modal-actions" class="sheet-sticky-actions"></div>
      </section>`;
    document.body.append(modal);
  }

  // ── 함께 쓰는 조각 ──
  const dateText = date => String(date || '').replace(/-/g, '.');
  const placeHtml = region => region ? `${T.TravelSpirit.emblemHtml(region.flag)} ${escapeHtml(region.name)}` : '';
  function visPillHtml(id) {
    const mode = T.TravelEssays.VISIBILITY_MODES[id] || T.TravelEssays.VISIBILITY_MODES.private;
    return `<span class="es-vis-pill" data-vis="${escapeHtml(mode.id)}">${T.TravelSpirit.visibilityIconHtml(mode.id)}${escapeHtml(mode.label)}</span>`;
  }

  // ── 목록 ──
  function cardHtml(essay, catalog) {
    const region = catalog.byId.get(essay.regionId), line = essay.oneLine || String(essay.body || '').replace(/\s+/g, ' ').slice(0, 90);
    const photoHtml = essay.photos?.[0] ? `<img src="${escapeHtml(essay.photos[0])}" alt="" loading="lazy">` : '';
    return `<article class="es-card">
      <button type="button" class="es-card-open" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(essay.id)}">
        <span class="es-card-text"><strong>${escapeHtml(essay.title)}</strong><small>${escapeHtml(dateText(essay.date))}${region ? ` · ${placeHtml(region)}` : ''}</small>${line ? `<span>${escapeHtml(line)}</span>` : ''}</span>${photoHtml}
      </button>
      <div class="ui-line">${visPillHtml(essay.visibility)}<button type="button" class="ui-link" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(essay.id)}">${iconHtml('letter')}엽서</button></div>
    </article>`;
  }

  function itemsHtml() {
    const state = essayState(), catalog = catalogOf();
    const found = T.TravelEssays.listEssays(state, { visibility: ui.visFilter, query: ui.query, includeSample: false });
    if (found.length) return found.map(essay => cardHtml(essay, catalog)).join('');
    return T.TravelEssays.summarizeEssays(state).total
      ? '<p class="ui-none">찾는 글이 없습니다. 낱말을 줄이거나 ‘전체’를 눌러 보세요.</p>'
      : `<div class="es-empty">${iconHtml('pencil')}<strong>아직 쓴 에세이가 없습니다</strong><p>방문 지도에 남긴 한 줄을 이야기로 키우거나, 아래에서 바로 새 글을 쓸 수 있습니다. 처음에는 나만 보는 글로 둡니다.</p></div>`;
  }

  function samplesHtml(catalog) {
    const cardsHtml = !ui.samples ? '' : T.TravelEssays.SAMPLE_PREVIEW_ESSAYS.map(essay => `<article class="es-card">
      <div class="ui-line"><span class="vm-sample-pill es-sample-pill">예시</span><small>${escapeHtml(dateText(essay.date))} · ${placeHtml(catalog.byId.get(essay.regionId))}</small></div>
      <strong>${escapeHtml(essay.title)}</strong><p>${escapeHtml(essay.body)}</p>
      <button type="button" class="ui-btn" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(essay.id)}" data-sample="true">${iconHtml('letter')}예시 엽서 보기</button>
    </article>`).join('');
    return `<section class="ui-part">
      <button type="button" id="es-toggle-sample-btn" class="ui-link es-samples" data-on-click="essay.toggleSample" aria-expanded="${pressedHtml(ui.samples)}">${iconHtml(ui.samples ? 'hide' : 'eye')}${ui.samples ? '예시 에세이 닫기' : '예시 에세이 보기'}</button>
      ${ui.samples ? `<div id="essay-sample-preview-box" class="es-list"><p class="ui-note">어떻게 쓰는지 보여 드리는 예시입니다. 편수와 통계, 공유에는 들어가지 않습니다.</p>${cardsHtml}</div>` : ''}
    </section>`;
  }

  function listHtml(total) {
    const chipsHtml = [{ id: 'all', label: '전체' }, ...T.TravelEssays.VISIBILITY_LIST].map(mode => `<button type="button" class="spirit-chip" data-on-click="essay.setVisFilter" data-vis="${escapeHtml(mode.id)}" aria-pressed="${pressedHtml(ui.visFilter === mode.id)}">${mode.id === 'all' ? '' : T.TravelSpirit.visibilityIconHtml(mode.id)}${escapeHtml(mode.label)}</button>`).join('');
    const toolsHtml = total >= FEW || ui.query || ui.visFilter !== 'all' ? `<div id="es-filter" class="ui-scroller" role="group" aria-label="보일 사람 표시로 거르기">${chipsHtml}</div>
      <input id="essay-search-input" type="search" class="ui-field" data-on-input="essay.search" value="${escapeHtml(ui.query)}" placeholder="제목·한 줄·본문·태그에서 찾기" aria-label="에세이 찾기">` : '';
    return `${toolsHtml}<div id="essay-list-items" class="es-list">${itemsHtml()}</div>${samplesHtml(catalogOf())}`;
  }

  // ── 읽기 ──
  // 읽으러 연 화면이라 글이 먼저다. 사진은 지정한 자리(맨 위 대표·문단 사이·본문 아래)에 놓는다(v3.0.8).
  function detailHtml(essay) {
    const region = catalogOf().byId.get(essay.regionId), trip = essay.tripId ? State.trips.find(item => item.id === essay.tripId) : null;
    const flow = T.TravelEssays.composeFlow(essay);
    const pictureHtml = (source, number, caption = '') => `<img src="${escapeHtml(source)}" alt="${escapeHtml(caption || `에세이 사진 ${Number(number)}`)}">`;
    const coverHtml = flow.cover.map(item => `<figure class="es-cover">${pictureHtml(item.src, item.photoIndex + 1, item.caption)}${item.caption ? `<figcaption>${escapeHtml(item.caption)}</figcaption>` : ''}</figure>`).join('');
    const bodyFlowHtml = flow.items.length
      ? flow.items.map(item => item.type === 'paragraph'
        ? `<p class="es-para">${escapeHtml(item.text)}</p>`
        : `<figure class="es-inline-photo" data-photo-idx="${Number(item.photoIndex)}">${pictureHtml(item.src, item.photoIndex + 1, item.caption)}${item.caption ? `<figcaption>${escapeHtml(item.caption)}</figcaption>` : ''}</figure>`).join('')
      : escapeHtml(essay.oneLine || '');
    const trailingHtml = flow.trailing.length
      ? `<div class="es-photo-grid">${flow.trailing.map(item => `<figure class="es-photo-cell">${pictureHtml(item.src, item.photoIndex + 1, item.caption)}${item.caption ? `<figcaption class="es-grid-cap">${escapeHtml(item.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`
      : '';
    const linksHtml = `${region ? `<button type="button" class="vm-chip" data-on-click="essay.openRegion" data-region-id="${escapeHtml(region.id)}">${placeHtml(region)}</button>` : ''}${trip ? `<button type="button" class="vm-chip" data-on-click="essay.openTrip" data-trip-id="${escapeHtml(trip.id)}">${iconHtml('suitcase')}${escapeHtml(trip.title || '여행')} 기록</button>` : ''}`;
    const tagsHtml = (essay.tags || []).map(tag => `<span class="ui-mark">#${escapeHtml(tag)}</span>`).join('');
    const mode = T.TravelEssays.VISIBILITY_MODES[essay.visibility] || T.TravelEssays.VISIBILITY_MODES.private;
    const modesHtml = T.TravelEssays.VISIBILITY_LIST.map(item => `<button type="button" data-on-click="essay.setDetailVis" data-vis="${escapeHtml(item.id)}" aria-pressed="${pressedHtml(item.id === mode.id)}">${T.TravelSpirit.visibilityIconHtml(item.id)} ${escapeHtml(item.label)}</button>`).join('');
    const originalHtml = essay.originalBody && essay.originalBody !== essay.body ? `<details class="ui-more"><summary>${iconHtml('plus')}AI 다듬기 전 원문 보기</summary><p class="es-body">${escapeHtml(essay.originalBody)}</p></details>` : '';
    return `<div class="ui-line es-bar"><button type="button" id="es-detail-back" class="ui-link" data-on-click="essay.backToList">${iconHtml('back')}목록으로</button><button type="button" id="es-detail-delete-btn" class="ui-icon-btn" data-on-click="essay.delete" data-essay-id="${escapeHtml(essay.id)}" aria-label="이 에세이 지우기">${iconHtml('trash')}</button></div>
      <article class="es-read">
        ${coverHtml}
        <div class="ui-line"><small>${escapeHtml(dateText(essay.date))}</small>${visPillHtml(essay.visibility)}</div>
        <h4 id="es-detail-title">${escapeHtml(essay.title)}</h4>
        ${essay.oneLine ? `<p id="es-detail-oneline">${escapeHtml(essay.oneLine)}</p>` : ''}
        <div id="es-detail-body" class="es-body es-body-flow">${bodyFlowHtml}</div>
        ${trailingHtml}
        ${linksHtml ? `<div class="vm-chip-grid">${linksHtml}</div>` : ''}${tagsHtml ? `<div class="ui-marks">${tagsHtml}</div>` : ''}
      </article>
      ${originalHtml}
      <section id="es-send" class="ui-part" aria-labelledby="es-send-title">
        <h4 id="es-send-title">이 글 보내기</h4>
        <p class="ui-note">${essay.visibility === 'private' ? '비공개로 둔 글입니다. 보내면 받은 사람이 읽습니다. ' : ''}제목·날짜·지역·본문을 글로 보냅니다. 사진은 들어가지 않습니다.</p>
        <div class="ui-line es-send-actions">${canShare() ? `<button type="button" class="ui-btn" data-on-click="essay.sendText">${iconHtml('send')}글 보내기</button>` : ''}<button type="button" class="ui-btn" data-on-click="essay.copyText">${iconHtml('copy')}글 복사</button></div>
        <textarea id="es-send-manual" class="ui-field" rows="5" readonly hidden aria-label="보낼 글"></textarea>
        <p id="es-send-feedback" class="ui-note" role="status" aria-live="polite"></p>
      </section>
      <section class="ui-part">
        <h4>누구에게 보일 글인가요?</h4>
        <div id="es-detail-vis-group" class="spirit-seg" role="group" aria-label="누구에게 보일 글인지 표시">${modesHtml}</div>
        <p class="ui-note">${escapeHtml(mode.desc)} ${escapeHtml(T.TravelEssays.VISIBILITY_NOTE)}</p>
      </section>`;
  }

  // ── 그리기 ──
  function render() {
    ensureModal();
    const summary = T.TravelEssays.summarizeEssays(essayState()), essay = selected(), actions = $('essay-modal-actions');
    if (!essay) ui.essayId = '';
    $('es-summary-counts').textContent = `총 ${summary.total}편 · 비공개 ${summary.privateCount} · 지인용 ${summary.linkCount} · 공개용 ${summary.publicCount}`;
    $('essay-modal-body').innerHTML = essay ? detailHtml(essay) : listHtml(summary.total);
    actions.classList.toggle('sheet-pair', Boolean(essay));
    actions.innerHTML = essay
      ? `<button type="button" id="es-detail-edit-btn" class="companion-button" data-on-click="essay.openEdit" data-essay-id="${escapeHtml(essay.id)}">${iconHtml('pencil')}고치기</button><button type="button" id="es-detail-postcard-btn" class="companion-button companion-primary" data-on-click="essay.openPostcard" data-essay-id="${escapeHtml(essay.id)}">${iconHtml('letter')}엽서 만들기</button>`
      : `<button type="button" id="es-new-btn" class="companion-button companion-primary" data-on-click="essay.openNew">${iconHtml('pencil')}새 에세이 쓰기</button>`;
  }

  function open({ visFilter = '', essayId = '' } = {}) {
    const wasOpen = isOpen();
    if (visFilter) ui.visFilter = visFilter;
    if (wasOpen && !ui.essayId) ui.listTop = $('essay-modal-body').scrollTop;
    if (!wasOpen) ui.listTop = 0;
    ui.essayId = essayId;
    render();
    if (!wasOpen) root.openModal(MODAL_ID);
    $('essay-modal-body').scrollTop = essayId ? 0 : ui.listTop;
  }

  function close() {
    root.closeModal(MODAL_ID, true);
    return true;
  }

  // 에세이나 방문 기록이 바뀌면 그것을 보여 주는 다른 화면도 함께 고친다. essayId를 주면 열려 있는 창이 그 글로 간다.
  function refreshLinkedViews({ essayId = '' } = {}) {
    if (essayId) ui.essayId = essayId;
    T.VisitMapUI.refreshAllViews();
    T.TripEssays.refresh();
    T.HubView.renderEssayResults();
    if (isOpen()) render();
  }

  function setFilter(vis) {
    ui.visFilter = vis;
    $('essay-list-items').innerHTML = itemsHtml();
    document.querySelectorAll('#es-filter [data-vis]').forEach(button => button.setAttribute('aria-pressed', pressedHtml(button.dataset.vis === vis)));
  }

  function search(value) {
    ui.query = String(value || '');
    $('essay-list-items').innerHTML = itemsHtml();
  }

  function toggleSamples() {
    ui.samples = !ui.samples;
    render();
    $('es-toggle-sample-btn').focus();
  }

  function openRegion(regionId) {
    close();
    T.VisitMapUI.open({ regionId });
  }

  function openTrip(tripId) {
    close();
    root.openTripWorkspace(tripId);
    root.switchTab('journal');
  }

  // ── 글로 보내기 ──
  // 화면에 보이는 글이 그대로 나가므로 따로 미리 보이지 않는다.
  const sendFeedback = message => { $('es-send-feedback').textContent = message; };
  function sentText() {
    const essay = selected();
    return essay ? T.TravelEssays.shareText(essay, { place: catalogOf().byId.get(essay.regionId)?.name || '' }) : '';
  }

  async function copyText() {
    const text = sentText();
    if (!text) return false;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('복사 기능 없음');
      await navigator.clipboard.writeText(text);
      sendFeedback('글을 복사했습니다. 메신저에 붙여 넣으세요.');
      return true;
    } catch (_) {
      const manual = $('es-send-manual');
      Object.assign(manual, { hidden: false, value: text });
      manual.focus();
      manual.setSelectionRange(0, text.length);
      sendFeedback('자동 복사가 막혔습니다. 골라 둔 글을 길게 누르거나 Ctrl+C로 복사하세요.');
      return false;
    }
  }

  async function sendText() {
    const text = sentText();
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

  // ── 표시 바꾸기와 지우기 ──
  // 저장하는 동안 다시 누르지 못하게 하고, 못 하면 이유를 알린다.
  async function save(failure, work) {
    if (ui.busy) return false;
    ui.busy = true;
    try {
      await work();
      return true;
    } catch (error) {
      notify(`${failure} ${error?.message || ''}`);
      return false;
    } finally {
      ui.busy = false;
    }
  }

  const setVisibility = vis => save('바꾸지 못했습니다.', async () => {
    const top = $('essay-modal-body').scrollTop;
    await T.EssayStore.mutate(draft => T.TravelEssays.setVisibility(draft, ui.essayId, vis).state);
    refreshLinkedViews();
    $('essay-modal-body').scrollTop = top;
    $('es-detail-vis-group').querySelector(`[data-vis="${CSS.escape(vis)}"]`)?.focus({ preventScroll: true });
    notify(`‘${T.TravelEssays.VISIBILITY_MODES[vis].label}’로 표시했습니다. 표시만으로 공개되지는 않습니다.`);
  });

  function remove(essayId) {
    if (ui.busy || !confirm('이 에세이를 지울까요? 이어 둔 방문 기록과 비공개 일기는 그대로 남습니다. 지운 직후 10초 동안 되돌릴 수 있습니다.')) return false;
    return save('지우지 못했습니다.', async () => {
      let removed = null, at = 0;
      await T.EssayStore.mutate(draft => {
        at = draft.essays.findIndex(essay => essay.id === essayId);
        removed = draft.essays[at] || null;
        return T.TravelEssays.deleteEssay(draft, essayId);
      });
      if (ui.essayId === essayId) ui.essayId = '';
      refreshLinkedViews();
      if (removed) T.UndoDelete.offer({ message: '에세이를 삭제했습니다.', restore: async () => {
        await T.EssayStore.mutate(draft => { if (!draft.essays.some(essay => essay.id === removed.id)) draft.essays.splice(Math.min(at, draft.essays.length), 0, removed); });
        refreshLinkedViews();
      } });
    });
  }

  T.UiActions.define('essay', {
    open: () => open(),
    openFromAnalytics: () => open(),
    close: () => close(),
    openDetail: el => open({ essayId: el.dataset.essayId }),
    backToList: () => open(),
    setVisFilter: el => setFilter(el.dataset.vis),
    search: el => search(el.value),
    toggleSample: () => toggleSamples(),
    openRegion: el => openRegion(el.dataset.regionId),
    openTrip: el => openTrip(el.dataset.tripId),
    setDetailVis: el => setVisibility(el.dataset.vis),
    delete: el => remove(el.dataset.essayId),
    sendText: () => sendText(),
    copyText: () => copyText()
  });

  T.EssayUI = Object.freeze({ ui, open, close, refreshLinkedViews });
})(typeof window !== 'undefined' ? window : globalThis);
