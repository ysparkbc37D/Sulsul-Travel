/* 여행 에세이 쓰기 창 (v2.6.6, v3.0.1에 essay-ui.js에서 나눔. SulsulTravel.EssayEditorUI).
 * 제목·한 줄·본문을 먼저 쓰고, 사진과 언제·어디·어느 여행은 그 아래에서 잇는다.
 * AI는 초안과 다듬은 글을 제안만 한다. 검토 창에서 받아들이면 ai-engine.js가 applyAiDraft를 부른다.
 * - 창 전체는 열 때만 그린다. 그 뒤로는 바뀐 칸만 다시 그려 쓰던 글과 보던 자리, 한글 조합을 지킨다(실록 206호). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-essay-editor';
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const pressedHtml = on => on ? 'true' : 'false';
  const catalogOf = () => T.TravelPlaces.buildCatalog(T.PlaceStore.getState());
  const essays = pick => T.EssayStore.read(state => pick(state.essays));
  const notify = message => root.showToast(message, 3000);
  const isOpen = () => $(MODAL_ID)?.classList.contains('sheet-closed') === false;

  // 저장 전에 쥐고 있는 글. essayId가 있으면 그 글을 고치는 중이다.
  // companion·mood·source…는 방문 기록에서 가져온 사정으로, AI 초안에만 쓰고 저장하지 않는다.
  const blank = () => ({ essayId: '', regionId: '', visitId: '', tripId: '', date: T.TravelEssays.localDateKey(), title: '', oneLine: '', body: '', originalBody: '', aiPolishedAt: '', photos: [], photoPlacements: [], photoCaptions: [], tags: [], visibility: 'private', companion: '', mood: '', sourceRegionName: '', sourceOneLine: '' });
  const draft = { saving: false, query: '', baseline: '' };
  const snapshot = () => JSON.stringify(['regionId', 'tripId', 'date', 'title', 'oneLine', 'body', 'photos', 'photoPlacements', 'photoCaptions', 'visibility'].map(key => draft[key]));

  // 저장된 글이나 넘겨받은 초안에서 아는 칸만 옮긴다.
  function reset({ essayId = '', regionId = '', tripId = '', draft: given = {} } = {}) {
    const saved = essayId ? essays(list => list.find(essay => essay.id === essayId && essay.isSample !== true)) : null, next = blank();
    const source = saved || { regionId, tripId, ...Object.fromEntries(Object.entries(given || {}).filter(([, value]) => value)) };
    for (const key of Object.keys(next)) if (source[key]) next[key] = Array.isArray(next[key]) ? [...source[key]] : source[key];
    next.photoPlacements = T.TravelEssays.normalizePhotoPlacements(source.photoPlacements, next.photos.length);
    next.photoCaptions = T.TravelEssays.normalizePhotoCaptions(source.photoCaptions, next.photos.length);
    const from = saved ? {} : source.sourceContext || {};
    Object.assign(draft, next, { essayId: saved?.id || '', companion: from.companion || '', mood: from.mood || '', sourceRegionName: from.regionName || '', sourceOneLine: from.sourceOneLine || '', saving: false, query: '' });
    draft.baseline = snapshot();
  }

  function ensureModal() {
    if ($(MODAL_ID)) return;
    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="essay.closeEditor"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="essay-editor-title">
        <div class="sheet-sticky-header sheet-head">
          <div><h3 id="essay-editor-title"></h3><p>짧은 한 줄에서 천천히 키워 보세요</p></div>
          <button type="button" class="sheet-x" data-on-click="essay.closeEditor" aria-label="에세이 편집 창 닫기">${iconHtml('close')}</button>
        </div>
        <div id="essay-editor-body" class="sheet-scroll-body ui-stack"></div>
        <div class="sheet-sticky-actions"><button type="button" id="essay-save-btn" class="companion-button companion-primary" data-on-click="essay.save"></button></div>
      </section>`;
    document.body.append(modal);
  }

  // ── 칸 하나씩 ──
  const helpersHtml = () => `${State.trips.some(trip => trip.id === draft.tripId) ? `<button type="button" id="essay-add-records-btn" class="spirit-chip" data-on-click="essay.addRecords">${iconHtml('suitcase')}여행 기록에서 담기</button>` : ''}
    <button type="button" id="essay-ai-draft-btn" class="spirit-chip" data-on-click="essay.aiDraft">${iconHtml('spark')}한 줄에서 AI 초안</button>
    <button type="button" id="essay-ai-polish-btn" class="spirit-chip" data-on-click="essay.aiPolish">${iconHtml('spark')}AI로 다듬기</button>`;

  function placementOptionsHtml(selectedSlot, bodyText) {
    const paras = T.TravelEssays.splitParagraphs(bodyText);
    const current = selectedSlot === -1 ? '-1' : (selectedSlot !== null && selectedSlot !== undefined && selectedSlot >= 0 ? String(selectedSlot) : 'end');
    const preview = text => {
      const compact = String(text || '').replace(/\s+/g, ' ').trim();
      return compact.length > 14 ? `${compact.slice(0, 14)}…` : compact;
    };
    const opts = [`<option value="-1"${current === '-1' ? ' selected' : ''}>맨 위 (대표 사진)</option>`];
    paras.forEach((p, idx) => {
      const val = String(idx);
      opts.push(`<option value="${Number(idx)}"${current === val ? ' selected' : ''}>${Number(idx + 1)}문단 뒤 · “${escapeHtml(preview(p))}”</option>`);
    });
    opts.push(`<option value="end"${current === 'end' ? ' selected' : ''}>본문 아래</option>`);
    return opts.join('');
  }

  function refreshPlacementOptions() {
    const bodyText = $('essay-body-input')?.value ?? draft.body;
    draft.body = bodyText;
    document.querySelectorAll('#es-editor-photos select.es-photo-slot').forEach(select => {
      const idx = Number(select.dataset.photoIdx);
      const slot = draft.photoPlacements[idx];
      select.innerHTML = placementOptionsHtml(slot, bodyText);
    });
  }

  function photosHtml() {
    const max = T.TravelEssays.MAX_PHOTOS;
    const bodyText = $('essay-body-input')?.value ?? draft.body;
    const cellsHtml = draft.photos.map((source, i) => {
      const slot = draft.photoPlacements[i];
      const caption = draft.photoCaptions[i] || '';
      return `<article class="es-photo-editor-item">
        <div class="es-photo-cell"><img src="${escapeHtml(source)}" alt="붙인 사진 ${Number(i + 1)}"><button type="button" class="es-photo-del" data-on-click="essay.removePhoto" data-photo-idx="${Number(i)}" aria-label="사진 ${Number(i + 1)} 빼기">${iconHtml('close')}</button></div>
        <div class="es-photo-editor-meta">
          <label class="es-photo-slot-label">사진 ${Number(i + 1)} 자리
            <select class="ui-field es-photo-slot" data-on-change="essay.setPhotoPlacement" data-photo-idx="${Number(i)}" aria-label="사진 ${Number(i + 1)} 놓을 자리">${placementOptionsHtml(slot, bodyText)}</select>
          </label>
          <input type="text" class="ui-field es-photo-caption" data-on-input="essay.setPhotoCaption" data-photo-idx="${Number(i)}" value="${escapeHtml(caption)}" maxlength="${Number(T.TravelEssays.MAX_CAPTION_LEN)}" placeholder="사진 한 줄 설명 (선택)" aria-label="사진 ${Number(i + 1)} 설명">
        </div>
      </article>`;
    }).join('');
    const addHtml = draft.photos.length < max ? `<label class="es-photo-add es-photo-add-wide">${iconHtml('camera')}<span>사진 더하기</span><input id="es-photo-input" type="file" accept="image/*" multiple data-on-change="essay.uploadPhoto" aria-label="에세이 사진 더하기"></label>` : '';
    return `<h4>사진 <small>${Number(draft.photos.length)}/${Number(max)} · 문단 사이에 넣을 수 있습니다</small></h4><div class="es-photo-editor-list">${cellsHtml}${addHtml}</div>`;
  }

  const regionChipHtml = (region, label) => `<button type="button" class="vm-chip" data-on-click="essay.selectRegion" data-region-id="${escapeHtml(region.id)}">${escapeHtml(label)}</button>`;
  function regionResultsHtml() {
    const query = draft.query.trim();
    if (!query) return '';
    return T.TravelPlaces.searchRegions(query, { placeState: T.PlaceStore.getState(), limit: 8 }).map(region => `<button type="button" class="ui-row" data-on-click="essay.selectRegion" data-region-id="${escapeHtml(region.id)}">
      <span class="ui-row-main"><strong>${T.TravelSpirit.emblemHtml(region.flag)} ${escapeHtml(region.name)}</strong><small>${escapeHtml(region.pathLabel)}</small></span><span class="ui-row-side"><b>고르기</b></span>
    </button>`).join('') || '<p class="ui-none">찾는 이름이 없습니다. 방문 지도에서 새 지역을 더할 수 있습니다.</p>';
  }
  function regionHtml() {
    const catalog = catalogOf(), region = catalog.byId.get(draft.regionId);
    if (region) return `<h4>어디</h4><div id="es-editor-region-pill" class="vm-place"><h4>${T.TravelSpirit.emblemHtml(region.flag)} ${escapeHtml(region.name)}</h4><button type="button" id="es-clear-region-btn" class="ui-btn" data-on-click="essay.clearRegion">지역 바꾸기</button><p>${escapeHtml(region.pathLabel)}</p></div>`;
    const chipsHtml = T.TravelPlaces.getFeaturedDomesticRegions(T.PlaceStore.getState(), catalog).slice(0, 6).map(item => regionChipHtml(item, `${item.sidoShortName} · ${item.name}`)).join('');
    return `<label for="es-region-search">어디</label><input id="es-region-search" type="search" class="ui-field" data-on-input="essay.searchRegion" value="${escapeHtml(draft.query)}" placeholder="시군구·도시·나라 (예: 강릉, 교토)">
      <div id="es-region-results" class="ui-rows">${regionResultsHtml()}</div><div class="vm-chip-grid">${chipsHtml}</div>`;
  }

  // 여행을 이으면 그 여행의 기록 탭에서 이 글을 찾을 수 있고, 순간 기록과 사진을 골라 담을 수 있다.
  function tripHtml() {
    const trips = [...State.trips].sort((a, b) => String(b.startDate || '').localeCompare(String(a.startDate || ''))), known = trips.some(trip => trip.id === draft.tripId);
    if (!trips.length && !draft.tripId) return '';
    const optionsHtml = trips.map(trip => `<option value="${escapeHtml(trip.id)}"${trip.id === draft.tripId ? ' selected' : ''}>${escapeHtml([trip.title || '이름 없는 여행', trip.startDate].filter(Boolean).join(' · '))}</option>`).join('');
    return `<section class="ui-part"><label for="essay-trip-select">어느 여행</label><select id="essay-trip-select" class="ui-field" data-on-change="essay.selectTrip"><option value="">여행과 잇지 않음</option>${draft.tripId && !known ? `<option value="${escapeHtml(draft.tripId)}" selected>지금은 없는 여행</option>` : ''}${optionsHtml}</select></section>`;
  }

  const visibilityNote = () => `${T.TravelEssays.VISIBILITY_MODES[draft.visibility].desc} ${T.TravelEssays.VISIBILITY_NOTE}`;

  function render() {
    ensureModal();
    const modesHtml = T.TravelEssays.VISIBILITY_LIST.map(mode => `<button type="button" data-on-click="essay.setEditorVis" data-vis="${escapeHtml(mode.id)}" aria-pressed="${pressedHtml(draft.visibility === mode.id)}">${T.TravelSpirit.visibilityIconHtml(mode.id)} ${escapeHtml(mode.label)}</button>`).join('');
    $('essay-editor-title').textContent = draft.essayId ? '에세이 고치기' : draft.visitId ? '한 줄에서 에세이로' : '새 여행 에세이';
    $('essay-editor-body').innerHTML = `${draft.sourceOneLine ? `<p class="ui-note">방문 기록에 남긴 한 줄: “${escapeHtml(draft.sourceOneLine)}”</p>` : ''}
      <section class="ui-part"><label for="essay-title-input">제목</label><input id="essay-title-input" type="text" class="ui-field es-title-field" value="${escapeHtml(draft.title)}" placeholder="예: 경포 해변의 새벽 공기"></section>
      <section class="ui-part"><label for="essay-oneline-input">한 줄 <small>엽서에 실립니다</small></label><input id="essay-oneline-input" type="text" class="ui-field" value="${escapeHtml(draft.oneLine)}" placeholder="예: 파도 소리만 남던 아침"></section>
      <section class="ui-part"><label for="essay-body-input">본문 <small>빈 줄로 문단을 나누면 사진 자리가 생깁니다</small></label><textarea id="essay-body-input" rows="8" class="ui-field es-body-field" data-on-input="essay.bodyInput" placeholder="그곳의 공기와 냄새, 마음에 남은 것을 적어 보세요.">${escapeHtml(draft.body)}</textarea><div id="es-editor-helpers" class="ui-scroller">${helpersHtml()}</div></section>
      <section id="es-editor-photos" class="ui-part">${photosHtml()}</section>
      <section class="ui-part"><label for="essay-date-input">언제</label><input id="essay-date-input" type="date" class="ui-field" value="${escapeHtml(draft.date)}"></section>
      <section id="es-editor-region" class="ui-part">${regionHtml()}</section>
      ${tripHtml()}
      <section class="ui-part"><h4>누구에게 보일 글인가요?</h4><div id="es-editor-vis-group" class="spirit-seg" role="group" aria-label="누구에게 보일 글인지 표시">${modesHtml}</div><p id="es-editor-vis-note" class="ui-note">${escapeHtml(visibilityNote())}</p></section>`;
    renderSave();
  }

  function renderSave() {
    const button = $('essay-save-btn');
    if (!button) return;
    button.disabled = draft.saving;
    button.textContent = draft.saving ? '저장하는 중' : draft.essayId ? '고친 글 저장' : '에세이 저장';
  }

  // ── 쓰기 ──
  function capture() {
    if (!$('essay-title-input')) return;
    Object.assign(draft, { title: $('essay-title-input').value, oneLine: $('essay-oneline-input').value, body: $('essay-body-input').value, date: $('essay-date-input').value || draft.date });
  }

  function setText(field, value) {
    draft[field] = value;
    $({ title: 'essay-title-input', oneLine: 'essay-oneline-input', body: 'essay-body-input' }[field]).value = value;
  }

  function open(options = {}) {
    reset(options);
    render();
    root.openModal(MODAL_ID);
  }

  // 방문 기록 하나로 쓴 글이 이미 있으면 새로 쓰지 않고 그 글을 연다.
  function openFromVisit(visitId, regionId) {
    const existing = visitId ? essays(list => T.TravelEssays.findEssayByVisitId({ essays: list }, visitId)) : null;
    if (existing) { T.EssayUI.open({ essayId: existing.id }); return; }
    const snap = T.TravelPlaces.resolveTimelineAndStats(T.PlaceStore.getState(), State.trips, { includeDerived: true });
    const visit = snap.visits.find(item => item.id === visitId) || { id: visitId, regionId };
    open({ draft: T.TravelEssays.buildDraftFromVisit(visit, snap.catalog.byId.get(visit.regionId || regionId) || null) });
  }

  function searchRegion(value) {
    draft.query = String(value || '');
    $('es-region-results').innerHTML = regionResultsHtml();
  }

  function setRegion(regionId) {
    capture();
    draft.regionId = regionId;
    draft.query = '';
    const region = catalogOf().byId.get(regionId);
    if (region && !draft.title.trim()) setText('title', `${region.name}에서의 기억`);
    $('es-editor-region').innerHTML = regionHtml();
    $(region ? 'es-clear-region-btn' : 'es-region-search').focus();
  }

  function setTrip(tripId) {
    draft.tripId = tripId;
    $('es-editor-helpers').innerHTML = helpersHtml();
  }

  function setVisibility(vis) {
    draft.visibility = T.TravelEssays.normalizeVisibility(vis);
    document.querySelectorAll('#es-editor-vis-group [data-vis]').forEach(button => button.setAttribute('aria-pressed', pressedHtml(button.dataset.vis === draft.visibility)));
    $('es-editor-vis-note').textContent = visibilityNote();
  }

  function setPhotos(photos, placements = null, captions = null) {
    const max = T.TravelEssays.MAX_PHOTOS;
    const nextPhotos = photos.slice(0, max);
    draft.photos = nextPhotos;
    draft.photoPlacements = T.TravelEssays.normalizePhotoPlacements(placements ?? draft.photoPlacements, nextPhotos.length);
    draft.photoCaptions = T.TravelEssays.normalizePhotoCaptions(captions ?? draft.photoCaptions, nextPhotos.length);
    $('es-editor-photos').innerHTML = photosHtml();
  }

  function removePhotoAt(idx) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= draft.photos.length) return;
    setPhotos(
      draft.photos.filter((_, i) => i !== idx),
      draft.photoPlacements.filter((_, i) => i !== idx),
      draft.photoCaptions.filter((_, i) => i !== idx)
    );
  }

  function setPhotoPlacement(idx, value) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= draft.photos.length) return;
    const slot = value === 'end' || value === '' ? null : Number(value);
    draft.photoPlacements[idx] = Number.isFinite(slot) ? (slot === -1 ? -1 : Math.max(0, Math.trunc(slot))) : null;
  }

  function setPhotoCaption(idx, value) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= draft.photos.length) return;
    draft.photoCaptions[idx] = String(value || '').slice(0, T.TravelEssays.MAX_CAPTION_LEN);
  }

  async function addPhotos(files) {
    try {
      const added = [];
      for (const file of [...files].slice(0, T.TravelEssays.MAX_PHOTOS - draft.photos.length)) {
        const packed = await T.PhotoCompression.compress(file, { preset: 'photo', maxDimension: 960 });
        added.push(await T.PhotoCompression.toDataUrl(packed.source));
      }
      const nextPlacements = [...draft.photoPlacements, ...added.map((_, i) => (draft.photos.length + i === 0 ? -1 : null))];
      const nextCaptions = [...draft.photoCaptions, ...added.map(() => '')];
      setPhotos([...draft.photos, ...added], nextPlacements, nextCaptions);
      return true;
    } catch (error) {
      notify(`사진을 불러오지 못했습니다. ${error?.message || ''}`);
      return false;
    }
  }

  // 여행 기록에서 고른 글과 사진을 쓰고 있는 글 뒤에 붙인다. 고르는 창은 trip-essays.js가 연다.
  function addContent({ text = '', photos = [], oneLine = '' } = {}) {
    capture();
    if (text) setText('body', [draft.body.trimEnd(), text].filter(Boolean).join('\n\n'));
    if (!draft.oneLine.trim()) setText('oneLine', oneLine);
    const nextPlacements = [...draft.photoPlacements, ...photos.map((_, i) => (draft.photos.length + i === 0 ? -1 : null))];
    const nextCaptions = [...draft.photoCaptions, ...photos.map(() => '')];
    setPhotos([...draft.photos, ...photos], nextPlacements, nextCaptions);
  }

  function addRecords() {
    capture();
    return T.TripEssays.openAppend({ tripId: draft.tripId, date: draft.date, photoCount: draft.photos.length, bodyLength: draft.body.length });
  }

  // ── AI ──
  function askAi(mode) {
    capture();
    if (mode === 'polish' && !draft.body.trim()) { notify('다듬을 본문을 먼저 적어 주세요.'); return null; }
    if (mode === 'expand' && !draft.oneLine.trim() && !draft.body.trim() && !draft.regionId) { notify('한 줄을 적거나 지역을 먼저 골라 주세요.'); return null; }
    const region = catalogOf().byId.get(draft.regionId);
    const context = {
      regionName: region?.name || draft.sourceRegionName, pathLabel: region?.pathLabel || draft.sourceRegionName, date: draft.date, oneLine: draft.oneLine, companion: draft.companion, mood: draft.mood,
      tags: [...new Set([...draft.tags, ...(region?.tags || [])])], currentBody: draft.body, mode
    };
    return root.startAiDraftJob({
      id: `essay:${mode}:${draft.essayId || draft.regionId || 'new'}:${Date.now()}`,
      tripId: draft.tripId || draft.essayId || 'standalone-essay',
      targetId: draft.essayId || draft.regionId || 'essay-editor',
      kind: mode === 'polish' ? 'essay-polish' : 'essay-draft',
      baseRevision: 0,
      input: {
        prompt: T.TravelEssays.buildAiEssayPrompt(context), mode, regionName: context.regionName || '독립 여행 에세이',
        sourceText: mode === 'polish' ? draft.body : draft.oneLine || draft.body || `${context.pathLabel || '여행지'} 방문 한 줄`,
        allowLocalFallback: true, localContext: context, expectedBody: draft.body, expectedOneLine: draft.oneLine
      }
    });
  }

  // 제안을 부탁한 뒤에 글을 더 고쳤으면 덮어쓰지 않는다.
  function applyAiDraft(job) {
    if (!isOpen()) return 'conflict';
    capture();
    const { expectedBody, expectedOneLine } = job.input || {};
    if ((expectedBody !== undefined && draft.body !== expectedBody) || (expectedOneLine !== undefined && draft.oneLine !== expectedOneLine)) return 'conflict';
    draft.originalBody ||= draft.body || draft.oneLine;
    draft.aiPolishedAt = new Date().toISOString();
    setText('body', String(job.draft?.text || ''));
    refreshPlacementOptions();
    return 'applied';
  }

  // ── 저장 ──
  async function save() {
    if (draft.saving) return false;
    capture();
    if (!draft.title.trim() && !draft.body.trim()) { notify('제목이나 본문을 적어 주세요.'); return false; }
    draft.saving = true;
    renderSave();
    try {
      const region = catalogOf().byId.get(draft.regionId), { regionId, visitId, tripId, date, title, oneLine, body, originalBody, aiPolishedAt, photos, photoPlacements, photoCaptions, visibility } = draft;
      const fields = { regionId, visitId, tripId, date, title, oneLine, body, originalBody, aiPolishedAt, photos, photoPlacements, photoCaptions, visibility, tags: [...new Set([...draft.tags, ...(region?.tags || [])])] };
      let saved = null;
      await T.EssayStore.mutate(state => {
        const result = draft.essayId ? T.TravelEssays.updateEssay(state, draft.essayId, fields) : T.TravelEssays.createEssay(state, fields);
        saved = result.essay;
        return result.state;
      });
      root.closeModal(MODAL_ID, true);
      T.UsageTelemetry?.recordEvent?.('essay_saved');
      T.EssayUI.refreshLinkedViews({ essayId: saved.id });
      notify(`‘${saved.title}’을(를) 저장했습니다.`);
      return true;
    } catch (error) {
      notify(`저장하지 못했습니다. ${error?.message || ''}`);
      return false;
    } finally {
      draft.saving = false;
      renderSave();
    }
  }

  function isDirty() {
    if (!isOpen()) return false;
    capture();
    return snapshot() !== draft.baseline;
  }

  // 앱이 꺼졌을 때 되살릴 글(v2.8.2)
  const DRAFT_FIELDS = Object.freeze(['regionId', 'visitId', 'tripId', 'date', 'title', 'oneLine', 'body', 'originalBody', 'photoPlacements', 'photoCaptions', 'tags', 'visibility', 'companion', 'mood', 'sourceRegionName', 'sourceOneLine']);
  T.DraftRecovery.define('essay', { modal: MODAL_ID, label: '여행 에세이',
    read: () => {
      capture();
      const text = [draft.title, draft.oneLine, draft.body].filter(value => String(value || '').trim()).join('\n');
      return text ? { essayId: draft.essayId, fields: Object.fromEntries(DRAFT_FIELDS.map(key => [key, draft[key]])), photoCount: draft.photos.length, text } : null;
    },
    restore: data => {
      open({ essayId: data.essayId });
      for (const key of DRAFT_FIELDS) if (key in data.fields) draft[key] = data.fields[key];
      draft.photoPlacements = T.TravelEssays.normalizePhotoPlacements(draft.photoPlacements, draft.photos.length);
      draft.photoCaptions = T.TravelEssays.normalizePhotoCaptions(draft.photoCaptions, draft.photos.length);
      render();
      return true;
    } });
  T.ModalRules.define(MODAL_ID, {
    busy: () => draft.saving && '에세이 저장을 마친 뒤 닫아 주세요.',
    dirty: () => isDirty()
  });

  T.UiActions.define('essay', {
    openNew: el => open({ regionId: el.dataset.regionId, tripId: el.dataset.tripId }),
    openEdit: el => open({ essayId: el.dataset.essayId }),
    closeEditor: () => root.closeModal(MODAL_ID, !draft.saving && !isDirty()), // 고친 것이 있으면 묻고, 없으면 바로 닫는다
    growFromVisit: el => openFromVisit(el.dataset.visitId, el.dataset.regionId),
    promoteFromJournal: () => T.TripEssays.start(),
    searchRegion: el => searchRegion(el.value),
    selectRegion: el => setRegion(el.dataset.regionId),
    clearRegion: () => setRegion(''),
    selectTrip: el => setTrip(el.value),
    setEditorVis: el => setVisibility(el.dataset.vis),
    bodyInput: () => refreshPlacementOptions(),
    uploadPhoto: el => addPhotos(el.files || []),
    removePhoto: el => removePhotoAt(Number(el.dataset.photoIdx)),
    setPhotoPlacement: el => setPhotoPlacement(Number(el.dataset.photoIdx), el.value),
    setPhotoCaption: el => setPhotoCaption(Number(el.dataset.photoIdx), el.value),
    addRecords: () => addRecords(),
    aiDraft: () => askAi('expand'),
    aiPolish: () => askAi('polish'),
    save: () => save()
  });

  T.EssayEditorUI = Object.freeze({ draft, open, openFromVisit, addContent, applyAiDraft });
})(typeof window !== 'undefined' ? window : globalThis);
