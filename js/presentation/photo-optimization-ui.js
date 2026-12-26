/* 사진 용량 최적화 창(SulsulTravel.PhotoOptimizationUI, v2.4.1 4단계 32차).
 * 기존 사진은 미리 비교하고 선택한 교체만 저장한다. 실패하면 원문과 미리보기를 유지한다.
 * - 창 안 버튼과 선택 상자는 인라인 처리기 대신 photoOptimization.* 화면 동작으로 잇는다. 그래서 ui-actions.js 뒤에 불러온다.
 * - 저장을 마치면 요약 줄도 지운다. v2.4.0은 목록이 비었는데 '1장 선택 · … 절감'이 그대로 남았다.
 * - '이전 보관본 정리 다시 시도'는 정리하는 동안 막고, 성공하면 성공 안내로 바꾼다. v2.4.0은 두 번 누르면 정리를
 *   두 번 돌렸고, 성공한 뒤에도 '정리를 마치지 못했습니다' 안내가 남았다.
 * - 정리가 남은 채 창을 다시 열면 남은 정리를 알려 준다. v2.4.0은 버튼만 보이고 설명이 없었다.
 * 다른 화면이 부르는 openPhotoOptimization·closePhotoOptimization 이름은 그대로 둔다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  // 앱 본문 스크립트가 나중에 SulsulTravel 객체를 새로 만들고, 검사는 하위 모듈을 바꿔 끼운다. 그래서 의존 모듈은 부를 때마다 찾는다.
  const ns = () => root.SulsulTravel;
  const state = { token: 0, phase: 'idle', items: [], baseRaw: null, baseState: null, controller: null, cleanup: null, cleaning: false };
  const READY_TEXT = '미리보기에서 예상 용량과 확대 이미지를 확인하세요.';
  const PENDING_CLEANUP_TEXT = '지난 최적화에서 이전 보관본 정리가 남았습니다. \'이전 보관본 정리 다시 시도\'를 눌러 주세요.';

  function sizeLabel(bytes) { return bytes < 1024 ? `${bytes}B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)}KB` : `${(bytes / 1024 / 1024).toFixed(2)}MB`; }
  function feedback(message) { const node = $('photo-opt-feedback'); if (node) node.textContent = message; }
  const busyPhase = phase => ['preview', 'saving'].includes(phase);
  function setBusy(phase) {
    state.phase = phase;
    const busy = busyPhase(phase);
    for (const id of ['photo-opt-scope', 'photo-opt-policy', 'photo-opt-preview']) $(id).disabled = busy;
    for (const input of document.querySelectorAll('#photo-opt-list input')) input.disabled = busy;
    $('photo-opt-cleanup').disabled = busy || state.cleaning;
    $('photo-opt-apply').disabled = busy || !state.items.some(item => item.include);
    $('modal-photo-optimization').setAttribute('aria-busy', String(busy));
    $('photo-opt-close').setAttribute('aria-label', phase === 'preview' ? '준비 취소' : '닫기');
  }
  // 후보·기준 원문·목록·요약 줄을 함께 지운다. 요약 줄만 남으면 이미 적용한 선택이 남은 것처럼 보인다.
  function clearPreview() {
    state.items = []; state.baseRaw = null; state.baseState = null;
    $('photo-opt-list').replaceChildren(); $('photo-opt-summary').textContent = '';
  }

  function ensureModal() {
    let modal = $('modal-photo-optimization'); if (modal) return modal;
    modal = document.createElement('div'); modal.id = 'modal-photo-optimization'; modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="photoOptimization.close"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="photo-opt-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="photo-opt-title">사진 용량 최적화</h3><p>확대해서 내용을 확인한 뒤 적용하세요.</p></div><button type="button" class="sheet-x" id="photo-opt-close" data-on-click="photoOptimization.close" aria-label="닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">
          <p class="ui-text">압축한 사진에서 원래 화질을 복원할 수 없으므로 필요한 원본은 먼저 백업하세요.</p>
          <div class="ui-part"><label for="photo-opt-scope">대상 여행</label><select id="photo-opt-scope" class="ui-field" data-on-change="photoOptimization.invalidate"></select></div>
          <div class="ui-part"><label for="photo-opt-policy">읽기 기준</label><select id="photo-opt-policy" class="ui-field" data-on-change="photoOptimization.invalidate"><option value="auto">용도별 · 지출은 글자 우선</option><option value="document">모두 글자·영수증 우선</option></select></div>
          <div class="ui-pair"><button type="button" class="companion-button" id="photo-opt-preview" data-on-click="photoOptimization.preview">절감 용량 미리보기</button><button type="button" class="companion-button" data-on-click="photoOptimization.backup">현재 원본 백업</button></div>
          <p id="photo-opt-summary" class="ui-text" role="status"></p><div id="photo-opt-list"></div>
        </div>
        <div class="sheet-sticky-actions sheet-column"><p id="photo-opt-feedback" class="sheet-feedback" role="status" aria-live="polite">미리보기에서 예상 용량과 확대 이미지를 확인하세요.</p><button type="button" class="companion-button" id="photo-opt-cleanup" data-on-click="photoOptimization.cleanup" hidden>이전 보관본 정리 다시 시도</button><button type="button" class="companion-button companion-primary" id="photo-opt-apply" disabled data-on-click="photoOptimization.apply">선택 사진 최적화 적용</button></div>
      </section>`;
    document.body.append(modal); return modal;
  }

  function open() {
    ensureModal();
    if (busyPhase(state.phase)) { openModal('modal-photo-optimization'); return; }
    const select = $('photo-opt-scope'); select.replaceChildren();
    for (const [value, label] of [['', '전체 여행'], ...State.trips.map(trip => [trip.id, trip.title])]) { const option = document.createElement('option'); option.value = value; option.textContent = label; select.append(option); }
    clearPreview(); setBusy('idle');
    $('photo-opt-cleanup').hidden = !state.cleanup;
    feedback(state.cleanup ? PENDING_CLEANUP_TEXT : READY_TEXT); openModal('modal-photo-optimization');
  }
  function close() {
    if (state.phase === 'saving') { feedback('저장과 보관본 정리를 마친 뒤 닫아 주세요.'); return false; }
    state.controller?.abort(); ++state.token; state.phase = 'idle'; state.items = [];
    closeModal('modal-photo-optimization', true); return true;
  }
  function editorsOpen() { return ['modal-expense', 'modal-activity-record', 'modal-moment-record'].some(id => { const modal = $(id); return modal && !modal.classList.contains('sheet-closed'); }); }
  function invalidate() {
    if (busyPhase(state.phase)) return;
    clearPreview(); setBusy('idle');
    feedback('대상이나 읽기 기준이 바뀌었습니다. 절감 용량 미리보기를 다시 눌러 주세요.');
  }
  function current() { return TripRepository.token() === state.baseRaw && JSON.stringify(State.trips) === state.baseState; }

  function renderPreview() {
    const list = $('photo-opt-list'); list.replaceChildren();
    const names = { expense: '지출 사진', journal: '하루 회고', activity: '일정 기록', moment: '순간 기록' };
    state.items.forEach((item, index) => {
      const row = document.createElement('article'); row.className = 'photo-opt-row';
      const input = document.createElement('input'); input.type = 'checkbox'; input.checked = item.include; input.setAttribute('aria-label', `${index + 1}번 사진 최적화 선택`); input.onchange = () => { item.include = input.checked; summary(); };
      const image = document.createElement('img'); image.src = item.previewThumbnail; image.alt = '압축 후 미리보기'; image.loading = 'lazy'; image.decoding = 'async';
      const info = document.createElement('div'), title = document.createElement('strong'), detail = document.createElement('p'), compare = document.createElement('button');
      const trip = State.trips.find(trip => trip.id === item.locator.tripId);
      title.textContent = `${trip?.title || '여행'} · ${names[item.locator.kind]} ${item.locator.photoIndex + 1}`;
      detail.textContent = `${sizeLabel(item.beforeBytes)} → ${sizeLabel(item.afterBytes)} · ${item.width}×${item.height}`;
      compare.type = 'button'; compare.className = 'companion-button'; compare.textContent = '확대 비교'; compare.onclick = () => showComparison(index);
      info.append(title, detail, compare); row.append(input, image, info); list.append(row);
    });
    summary();
  }
  function summary() {
    const selected = state.items.filter(item => item.include), before = selected.reduce((sum, item) => sum + item.beforeBytes, 0), after = selected.reduce((sum, item) => sum + item.afterBytes, 0);
    $('photo-opt-summary').textContent = selected.length ? `${selected.length}장 선택 · ${sizeLabel(before)} → ${sizeLabel(after)} · 약 ${sizeLabel(before - after)} 절감` : '적용할 사진을 선택하세요.';
    $('photo-opt-apply').disabled = state.phase === 'saving' || !selected.length;
  }

  async function preview() {
    if (busyPhase(state.phase)) return false;
    if (State.storageRecovery || editorsOpen()) { feedback('열린 기록 편집을 저장하고 닫은 뒤 다시 시작해 주세요. 손상된 저장 문서가 있다면 먼저 복원해 주세요.'); return false; }
    if (ns().expensePhotoRepository.missingReferences().length) { feedback('불러오지 못한 지출 사진이 있습니다. 원본을 다시 불러온 뒤 최적화해 주세요.'); return false; }
    const token = ++state.token, controller = new AbortController(); state.controller = controller; state.items = []; setBusy('preview');
    try {
      await restoreJournalOverflowEntries();
      if (token !== state.token) return false;
      state.baseRaw = TripRepository.token(); state.baseState = JSON.stringify(State.trips);
      const selected = $('photo-opt-scope').value, entries = ns().PhotoOptimization.enumerate(State.trips, selected ? { scopeTripId: selected } : {}), policy = $('photo-opt-policy').value;
      let failed = 0, unchanged = 0;
      for (let index = 0; index < entries.length; index++) {
        feedback(`사진 ${index + 1}/${entries.length} 용량과 확대 이미지를 준비하고 있습니다…`);
        await new Promise(resolve => setTimeout(resolve, 0));
        if (token !== state.token) return false;
        const locator = entries[index], preset = policy === 'document' || locator.kind === 'expense' ? 'document' : 'photo';
        try {
          const result = await ns().PhotoCompression.compressDataUrl(locator.source, { preset, existing: true, signal: controller.signal });
          if (!result.changed) { unchanged++; continue; }
          const beforeBytes = ns().PhotoOptimization.sourceBytes(locator.source) + ns().PhotoOptimization.sourceBytes(locator.thumbnail);
          let thumbnail = result.thumbnailDataUrl, afterBytes = result.bytes + result.thumbnailBytes;
          // 썸네일 추가로 전체 저장량이 늘지 않도록 전체 크기로 절감 여부를 판정한다.
          if (afterBytes > beforeBytes * .9) { thumbnail = null; afterBytes = result.bytes; }
          if (afterBytes > beforeBytes * .9) { unchanged++; continue; }
          state.items.push({ locator, source: result.dataUrl, thumbnail, previewThumbnail: result.thumbnailDataUrl, beforeBytes, afterBytes, width: result.width, height: result.height, include: true });
        } catch (error) { if (error.name === 'AbortError') throw error; failed++; }
      }
      if (token !== state.token) return false;
      if (!current()) throw new Error('사진을 준비하는 동안 여행이 변경됐습니다. 미리보기를 다시 만들어 주세요.');
      setBusy('ready'); renderPreview();
      feedback(`최적화 후보 ${state.items.length}장 · 이미 작은 사진 ${unchanged}장 · 처리하지 못한 사진 ${failed}장. 확대 비교 후 선택해 적용하세요.`); return true;
    } catch (error) { if (token === state.token) { setBusy('idle'); feedback(error.name === 'AbortError' ? '미리보기 준비를 취소했습니다.' : error.message || '사진을 준비하지 못했습니다. 원본은 유지됩니다.'); } return false; }
  }

  function showComparison(index) {
    const item = state.items[index]; if (!item) return;
    if (!$('modal-photo-comparison')) {
      const modal = document.createElement('div'); modal.id = 'modal-photo-comparison'; modal.className = 'sheet-container sheet-closed';
      modal.innerHTML = `<div class="sheet-scrim" data-on-click="photoOptimization.closeComparison"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="photo-compare-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="photo-compare-title">사진 확대 비교</h3><p id="photo-compare-info" role="status"></p></div><button type="button" class="sheet-x" data-on-click="photoOptimization.closeComparison" aria-label="확대 비교 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body"><div class="photo-compare-scroll"><img id="photo-compare-image" alt="선택한 사진 확대 비교"></div></div>
        <div class="sheet-sticky-actions sheet-row"><button type="button" id="photo-compare-before" class="companion-button">기존 사진</button><button type="button" id="photo-compare-after" class="companion-button">압축 후</button><button type="button" id="photo-compare-size" class="companion-button">실제 크기 보기</button></div>
      </section>`;
      document.body.append(modal);
    }
    const image = $('photo-compare-image'), info = $('photo-compare-info');
    image.style.maxWidth = '100%'; image.src = item.source; info.textContent = '압축 후 · 작은 글자와 금액을 확인하세요.';
    $('photo-compare-before').onclick = () => { image.src = item.locator.source; info.textContent = '기존 사진'; };
    $('photo-compare-after').onclick = () => { image.src = item.source; info.textContent = '압축 후 · 작은 글자와 금액을 확인하세요.'; };
    $('photo-compare-size').onclick = () => { image.style.maxWidth = image.style.maxWidth === 'none' ? '100%' : 'none'; };
    openModal('modal-photo-comparison');
  }

  // 정리하는 동안에는 다시 누를 수 없다. 성공하면 남아 있던 실패 안내를 성공 안내로 바꾼다.
  async function retryCleanup() {
    if (!state.cleanup) return true;
    if (state.cleaning) return false;
    const candidates = state.cleanup, button = $('photo-opt-cleanup');
    state.cleaning = true; if (button) button.disabled = true;
    try {
      const pendingIds = new Set(), pending = [State.journalPhotoDrafts, State.activityRecordEditor?.draft, State.momentRecordEditor?.draft], seen = new WeakSet();
      while (pending.length) { const value = pending.pop(); if (!value || typeof value !== 'object' || seen.has(value)) continue; seen.add(value); for (const [key, child] of Object.entries(value)) { if (key === 'mediaId' && typeof child === 'string') pendingIds.add(child); if (key === 'mediaIds' && Array.isArray(child)) child.forEach(id => pendingIds.add(id)); if (child && typeof child === 'object') pending.push(child); } }
      // 정리 기준은 지금 저장된 원문이다. 정리하는 동안 이 창이 다시 저장하면 멈춘다(다른 창의 저장은 버전 충돌로 이미 막힌다).
      const token = TripRepository.token(), storedRaw = await TripRepository.readRaw();
      if (TripRepository.token() !== token) throw new Error('사진 정리 전에 여행이 변경되었습니다. 다시 시도해 주세요.');
      await ns().PhotoCleanup.cleanup({ expectedRaw: storedRaw, isCurrent: () => TripRepository.token() === token, mediaIds: candidates.oldMediaIds.filter(id => !pendingIds.has(id)), expenseArchiveIds: candidates.oldExpenseArchiveIds, onExpenseDeleted: id => ns().expensePhotoRepository.cache.delete(id) });
      state.cleanup = null; if (button) button.hidden = true;
      feedback('이전 보관본 정리를 마쳤습니다.'); return true;
    } catch (error) { if (button) button.hidden = false; feedback(`사진은 저장했습니다. 이전 보관본 정리를 마치지 못했습니다. ${error.message || ''}`); return false; }
    finally { state.cleaning = false; if (button) button.disabled = busyPhase(state.phase); }
  }

  async function applyPhotoOptimization() {
    if (state.phase !== 'ready') return false;
    const chosen = state.items.filter(item => item.include); if (!chosen.length) return false;
    if (editorsOpen() || !current()) { feedback('미리보기 뒤 여행이나 편집 내용이 변경됐습니다. 입력을 보관하고 미리보기를 다시 만들어 주세요.'); return false; }
    setBusy('saving'); let committed = false;
    try {
      const plan = ns().PhotoOptimization.apply(State.trips, chosen.map(item => ({ locator: item.locator, before: item.locator.source, source: item.source, thumbnail: item.thumbnail })));
      for (const trip of plan.trips) if (plan.changedTrips.includes(trip.id)) { trip.revision = (trip.revision || 0) + 1; trip.updatedAt = new Date().toISOString(); }
      const prepared = await ns().expensePhotoRepository.prepare(plan.trips);
      if (!current()) throw new Error('사진을 저장하는 동안 여행이 변경됐습니다. 미리보기를 다시 만들어 주세요.');
      await TripRepository.saveAll(prepared, { expectedRaw: state.baseRaw }); committed = true;
      state.cleanup = { oldMediaIds: plan.oldMediaIds, oldExpenseArchiveIds: plan.oldExpenseArchiveIds };
      const cleaned = await retryCleanup();
      clearPreview(); setBusy('done');
      if (cleaned) feedback(`${plan.changedPhotos}장 최적화와 이전 보관본 정리를 완료했습니다. 확대 보기와 백업에 최적화한 사진이 사용됩니다.`);
      try { ns().HubView.render(); renderActiveTripWorkspace(); } catch (error) { console.warn('[사진 최적화 후 화면 갱신]', error); }
      return true;
    } catch (error) {
      if (committed) clearPreview();
      setBusy(committed ? 'done' : 'ready');
      feedback(committed ? '사진은 저장했습니다. 화면을 다시 열어 확인해 주세요.' : `저장하지 못했습니다. 원본과 미리보기를 유지합니다. ${error.message || ''}`); return false;
    }
  }

  T.ModalRules.define('modal-photo-optimization', { closeWith: () => close() });

  T.UiActions.define('photoOptimization', {
    open: () => open(),
    close: () => close(),
    invalidate: () => invalidate(),
    preview: () => preview(),
    backup: () => root.prepareTravelBackup(),
    cleanup: () => retryCleanup(),
    apply: () => applyPhotoOptimization(),
    closeComparison: () => closeModal('modal-photo-comparison')
  });

  // state는 검사와 진단용으로 읽는다(고정하지 않는다).
  T.PhotoOptimizationUI = Object.freeze({ state, open, close, invalidate, preview, apply: applyPhotoOptimization, retryCleanup, showComparison });
  // 예전 전역 이름. index.html의 설정 버튼과 셸의 closeModal이 부른다(경계 검사 UI02가 이 대입을 읽는다).
  root.openPhotoOptimization = open;
  root.closePhotoOptimization = close;
})(typeof window !== 'undefined' ? window : globalThis);
