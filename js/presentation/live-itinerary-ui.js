/* 현장 일정 직접 편집 (v2.4.3, 계획 4단계 34차: SulsulTravel.LiveItineraryUI).
 * 현장에서 순서와 날짜를 직접 바꾸고 변경 이력과 기준 계획을 확인한다.
 * 이동 창·이력 창·툴바의 버튼은 data-on-click/data-on-change="liveEdit.*" 동작으로 잇는다. 그래서 ui-actions.js 뒤에 불러온다.
 * 다른 화면이 부르는 이름(renderLiveToolbar(plan-blocks·today-view), openLiveInsert·moveLiveItem·openLiveMove·deferLiveItem·
 * removeLiveItem·restoreLiveItem(spot-cards))은 전역으로 그대로 내보낸다.
 * 셸·다른 파일의 함수(getActiveTrip·escapeHtml·showToast·openModal·closeModal·requireSharedPlanEdit·commitLiveSchedule·
 * syncLiveSpotPosition)와 전역 State는 부를 때 찾는다. 다른 모듈은 부를 때마다 root.SulsulTravel에서 찾는다(실록 146호). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel;
  const $ = id => document.getElementById(id);
  // state는 검사와 진단용으로 읽는다(고정하지 않는다). move는 이동 창을 연 일정, saving은 이 화면이 저장 중인지, offered는 아래 막대로 되돌릴 수 있는 변경이다.
  const state = { move: null, saving: false, offered: '' };

  // 이 화면의 저장(이동·순서·보류·제거·복구·되돌리기)은 한 번에 하나만 한다.
  // v2.4.2는 두 번 누르면 두 번째 저장이 같은 revision으로 나가 거절되고, 첫 저장은 성공했는데도
  // '편집을 시작한 뒤 여행이 변경됐습니다' 안내를 7초 동안 띄웠다.
  async function exclusive(run) {
    if (state.saving) return false;
    state.saving = true;
    try { return await run(); } finally { state.saving = false; }
  }

  function target(dayIndex, spotIndex) {
    const trip = getActiveTrip(), day = trip?.days?.[dayIndex], item = day?.spots?.[spotIndex];
    return trip && day ? { trip, day, item, dayIndex, spotIndex } : null;
  }

  function active(item) { return ns().LiveItinerary.active(item); }

  function scheduleError(message, feedbackId) {
    const feedback = feedbackId && $(feedbackId);
    if (feedback) feedback.textContent = message;
    else showToast(message);
    return false;
  }

  // 방금 저장한 변경을 알리면서 바로 되돌리게 한다(v3.0.2). 막대가 사라진 뒤에는 도구 줄의 '변경 되돌리기'가 같은 일을 한다.
  function offerUndo(message) {
    const { eventId } = State.lastLiveScheduleChange, tripId = getActiveTrip().id;
    state.offered = eventId;
    T.UndoDelete.offer({ message, restore: () => commitLiveSchedule({ type: 'undo', tripId, eventId }, undefined, '') });
  }

  function openInsert(dayIndex, spotIndex, position = 'after') {
    if (!requireSharedPlanEdit()) return false;
    const found = target(dayIndex, spotIndex);
    if (!found) return false;
    if (!['before', 'after', 'start', 'end'].includes(position)) position = 'end';
    if ((position === 'before' || position === 'after') && !found.item) position = 'end';
    ns().ScheduleTuning.openAddSpotToDay(dayIndex);
    const modal = $('modal-spot');
    if (!modal || modal.classList.contains('sheet-closed')) return false;
    modal.dataset.tripId = found.trip.id;
    modal.dataset.targetDayId = found.day.id;
    modal.dataset.position = position;
    modal.dataset.anchorId = position === 'before' || position === 'after' ? found.item.id : '';
    const positionField = $('spot-form-position');
    if (positionField) positionField.value = position;
    const anchorField = $('spot-form-anchor');
    if (anchorField) anchorField.value = modal.dataset.anchorId;
    if (typeof root.syncLiveSpotPosition === 'function') root.syncLiveSpotPosition(false);
    return true;
  }

  function ensureMoveModal() {
    if ($('modal-live-move')) return;
    const modal = document.createElement('div');
    modal.id = 'modal-live-move';
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="liveEdit.closeMove"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit live-sheet" role="dialog" aria-modal="true" aria-labelledby="live-move-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="live-move-title">다른 날짜·위치로 이동</h3><p id="live-move-item"></p></div><button type="button" class="sheet-x" data-on-click="liveEdit.closeMove" aria-label="일정 이동 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">
          <p class="ui-note">순서와 날짜를 바꿔도 기존 시각은 유지됩니다. 글과 사진도 그대로 보존합니다. 시각은 이동 후 시간·내용 수정에서 바꿀 수 있습니다.</p>
          <div class="ui-part"><label for="live-move-day">옮길 날짜</label><select id="live-move-day" class="ui-field" data-on-change="liveEdit.positions"></select></div>
          <div class="ui-part"><label for="live-move-position">목록에 넣을 위치</label><select id="live-move-position" class="ui-field"></select></div>
        </div>
        <div class="sheet-sticky-actions sheet-pair"><p id="live-move-feedback" class="sheet-feedback" role="status" aria-live="polite"></p><button type="button" class="companion-button" data-on-click="liveEdit.closeMove">취소</button><button type="button" id="live-move-save" class="companion-button companion-primary" data-on-click="liveEdit.saveMove">이 위치로 이동</button></div>
      </section>`;
    document.body.append(modal);
  }

  function openMove(dayIndex, spotIndex) {
    if (!requireSharedPlanEdit()) return false;
    const found = target(dayIndex, spotIndex);
    if (!found?.item) return false;
    if (!active(found.item)) return scheduleError('보류·제거한 일정은 먼저 복구한 뒤 이동해 주세요.');
    ensureMoveModal();
    state.move = { tripId: found.trip.id, revision: found.trip.revision, dayId: found.day.id, itemId: found.item.id };
    $('live-move-item').textContent = [found.item.time || '시간 미정', found.item.title || '일정'].join(' · ');
    const days = $('live-move-day');
    days.replaceChildren();
    found.trip.days.forEach((day, index) => {
      const option = document.createElement('option');
      option.value = day.id;
      option.textContent = [`Day ${day.dayNum || index + 1}`, day.date, day.city || day.title].filter(Boolean).join(' · ');
      days.append(option);
    });
    days.value = found.day.id;
    $('live-move-feedback').textContent = '';
    $('live-move-save').disabled = false;
    updateMovePositions();
    openModal('modal-live-move');
    days.focus({ preventScroll: true });
    return true;
  }

  function closeMove() {
    if (state.saving) return false;
    state.move = null;
    closeModal('modal-live-move');
    return true;
  }

  function updateMovePositions() {
    const session = state.move, trip = getActiveTrip(), select = $('live-move-position');
    if (!session || !select) return;
    select.replaceChildren();
    const day = trip?.id === session.tripId && trip.days.find(item => item.id === $('live-move-day').value);
    if (!day) return;
    for (const item of (day.spots || []).filter(item => item.id !== session.itemId && active(item) && !item.completed)) {
      const option = document.createElement('option');
      option.value = 'before:' + item.id;
      option.textContent = `${item.time || '시간 미정'} ${item.title || '일정'} 앞`;
      select.append(option);
    }
    const end = document.createElement('option');
    end.value = 'end';
    end.textContent = '이 날짜의 맨 끝';
    select.append(end);
    select.value = 'end';
  }

  function saveMove() {
    return exclusive(async () => {
      if (!requireSharedPlanEdit()) return false;
      const session = state.move, trip = getActiveTrip();
      if (!session || trip?.id !== session.tripId) return scheduleError('이동 창을 열었던 여행으로 돌아가 다시 시도해 주세요.', 'live-move-feedback');
      const targetDayId = $('live-move-day').value;
      const selected = $('live-move-position').value;
      const command = { type: 'move', tripId: session.tripId, dayId: session.dayId, itemId: session.itemId, targetDayId, position: selected === 'end' ? 'end' : 'before' };
      if (selected.startsWith('before:')) command.anchorId = selected.slice(7);
      if (!trip.days.some(day => day.id === targetDayId) || (!selected.startsWith('before:') && selected !== 'end')) return scheduleError('옮길 날짜와 위치를 선택해 주세요.', 'live-move-feedback');
      const button = $('live-move-save');
      if (button) button.disabled = true;
      try {
        if (!await commitLiveSchedule(command, session.revision, '')) return scheduleError('이동을 저장하지 못했습니다. 계획이 바뀌었다면 창을 다시 열고, 저장 공간 문제라면 다시 시도해 주세요.', 'live-move-feedback');
      } finally { if (button) button.disabled = false; }
      closeModal('modal-live-move', true);
      state.move = null;
      offerUndo('일정을 고른 자리로 옮겼습니다.');
      return true;
    });
  }

  // 카드의 '위로·아래로'. 완료했거나 뺀 일정은 건너뛰고 앞뒤 일정과 자리를 바꾼다. 시각은 그대로다.
  function moveItem(dayIndex, spotIndex, offset) {
    return exclusive(async () => {
      if (!requireSharedPlanEdit()) return false;
      const found = target(dayIndex, spotIndex);
      if (!found?.item || ![-1, 1].includes(offset)) return false;
      const items = (found.day.spots || []).filter(item => active(item) && !item.completed), index = items.findIndex(item => item.id === found.item.id), anchor = items[index + offset];
      if (index < 0) return scheduleError('완료했거나 뺀 일정은 순서를 옮길 수 없습니다.');
      if (!anchor) return scheduleError(offset < 0 ? '이미 첫 일정입니다.' : '이미 마지막 일정입니다.');
      if (!await commitLiveSchedule({ type: 'move', tripId: found.trip.id, dayId: found.day.id, itemId: found.item.id, targetDayId: found.day.id, anchorId: anchor.id, position: offset < 0 ? 'before' : 'after' }, found.trip.revision, '')) return false;
      offerUndo(`일정을 ${offset < 0 ? '위로' : '아래로'} 옮겼습니다.`);
      return true;
    });
  }

  function changeStatus(type, dayIndex, spotIndex) {
    return exclusive(async () => {
      if (!requireSharedPlanEdit()) return false;
      const found = target(dayIndex, spotIndex);
      if (!found?.item) return false;
      const command = { type, tripId: found.trip.id, dayId: found.day.id, itemId: found.item.id }, revision = found.trip.revision;
      if (found.item.fixed && type !== 'restore') {
        if (!confirm(`[${found.item.title || '고정 일정'}] 고정 일정을 ${type === 'remove' ? '제거' : '보류'}할까요?\n진행할 일정에서 빠지며 글과 사진은 보존됩니다. 변경 되돌리기 또는 복구로 다시 가져올 수 있습니다.`)) return false;
      }
      if (!requireSharedPlanEdit()) return false;
      if (!await commitLiveSchedule(command, revision, type === 'restore' ? '일정을 되살렸습니다.' : '')) return false;
      closeModal('modal-schedule-change', true);
      if (type !== 'restore') offerUndo(type === 'remove' ? '일정을 뺐습니다. 글과 사진은 그대로 있습니다.' : '나중에 갈 곳으로 옮겼습니다.');
      return true;
    });
  }

  const remove = (dayIndex, spotIndex) => changeStatus('remove', dayIndex, spotIndex);
  const defer = (dayIndex, spotIndex) => changeStatus('defer', dayIndex, spotIndex);
  const restore = (dayIndex, spotIndex) => changeStatus('restore', dayIndex, spotIndex);

  function metadataError(trip) {
    if (!trip) return '';
    try {
      ns().LiveItinerary.validateMetadata(trip);
      return '';
    } catch (_) {
      return '변경 이력을 확인할 수 없습니다. 일정과 글·사진은 그대로 보존됩니다. 원본 백업을 보관하고 정상 백업으로 복원해 주세요.';
    }
  }

  function latestChange(trip) {
    if (metadataError(trip)) return null;
    return [...(trip?.planHistory || [])].reverse().find(entry => entry.type !== 'undo' && !entry.undoneBy);
  }

  function undo() {
    return exclusive(async () => {
      if (!requireSharedPlanEdit()) return false;
      const trip = getActiveTrip(), entry = latestChange(trip);
      if (metadataError(trip)) return scheduleError(metadataError(trip));
      if (!entry) return scheduleError('되돌릴 일정 변경이 없습니다.');
      const result = await commitLiveSchedule({ type: 'undo', tripId: trip.id, eventId: entry.id }, trip.revision, '마지막 일정 변경을 되돌렸습니다.');
      if (result && state.offered === entry.id) T.UndoDelete.dismiss(); // 이미 되돌린 변경을 막대가 다시 권하지 않는다.
      if (result && $('modal-live-history') && !$('modal-live-history').classList.contains('sheet-closed')) renderHistory();
      return result;
    });
  }

  function orderEditingHelp(editing) {
    return `${editing ? '카드에서 앞뒤 추가·이동·보류·제거를 선택하세요.' : '순서·위치 편집을 열면 사이에 추가·이동·보류·제거를 할 수 있어요.'} 순서·날짜 이동은 시각을 바꾸지 않습니다.`;
  }

  // 고치는 동안에는 도구를 일정 줄 바로 위로 올린다. 다시 그린 뒤 같은 단추로 초점을 돌려주고 일정 줄이 보이게 한다(v3.0.1).
  function moveToolbar() {
    const page = $('plan-block-detail-page'), inDetail = Boolean(page) && !page.classList.contains('hidden');
    const view = inDetail ? $('plan-block-detail-container') : State.activeTab === 'today' ? $('today-overview-container') : null;
    if (!view?.querySelector('[data-live-action="order-mode"]')) return;
    if (inDetail) T.PlanBlocks.renderDetail(); else T.TodayView.render();
    const button = view.querySelector('[data-live-action="order-mode"]');
    button?.focus({ preventScroll: true });
    (State.liveOrderEditing ? button?.closest('.live-toolbar') : view.querySelector(inDetail ? '.companion-day-heading' : '.companion-section-title'))?.scrollIntoView({ block: 'start' });
  }

  function toggleEditing() {
    State.liveOrderEditing = !Boolean(State.liveOrderEditing);
    document.body.classList.toggle('live-order-editing', State.liveOrderEditing);
    document.querySelectorAll('[data-live-action="order-mode"]').forEach(button => {
      button.setAttribute('aria-pressed', String(State.liveOrderEditing));
      button.textContent = State.liveOrderEditing ? '순서·위치 편집 마치기' : '순서·위치 편집';
    });
    document.querySelectorAll('[data-live-order-help]').forEach(note => { note.textContent = orderEditingHelp(State.liveOrderEditing); });
    moveToolbar();
    return State.liveOrderEditing;
  }

  // 거점 상세는 아래에 늘 떠 있는 '일정 추가'가 있어 insert를 끄고 부른다.
  function renderToolbar(dayIndex, { insert = true } = {}) {
    const trip = getActiveTrip();
    if (!trip?.days?.[dayIndex]) return '';
    const issue = metadataError(trip), last = latestChange(trip), editing = Boolean(State.liveOrderEditing);
    document.body.classList.toggle('live-order-editing', editing);
    const pressed = editing ? 'true' : 'false', orderLabel = editing ? '순서·위치 편집 마치기' : '순서·위치 편집';
    const undoStateHtml = last ? '' : 'disabled';
    const issueHtml = issue ? `<p class="live-help" role="status">${escapeHtml(issue)}</p>` : '';
    const insertHtml = insert ? `<button class="companion-button companion-primary" data-live-toolbar="insert" data-on-click="liveEdit.insert" data-day="${Number(dayIndex)}">+ 일정 추가</button>` : '';
    return `<div class="live-toolbar" aria-label="현장 일정 편집">${insertHtml}<button class="companion-button" data-live-action="order-mode" aria-pressed="${escapeHtml(pressed)}" data-on-click="liveEdit.orderMode">${escapeHtml(orderLabel)}</button><button class="companion-button" data-live-toolbar="undo" data-on-click="liveEdit.undo" ${undoStateHtml}>변경 되돌리기</button><button class="companion-button" data-live-toolbar="history" data-on-click="liveEdit.history">변경 이력·기준 계획</button><p class="live-help" data-live-order-help>${escapeHtml(orderEditingHelp(editing))}</p>${issueHtml}</div>`;
  }

  function ensureHistoryModal() {
    if ($('modal-live-history')) return;
    const modal = document.createElement('div');
    modal.id = 'modal-live-history';
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="liveEdit.closeHistory"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit live-sheet" role="dialog" aria-modal="true" aria-labelledby="live-history-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="live-history-title">변경 이력·기준 계획</h3><p>현장에서 바꾼 계획</p></div><button type="button" class="sheet-x" data-on-click="liveEdit.closeHistory" aria-label="변경 이력 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack" id="live-history-body"></div>
        <div class="sheet-sticky-actions"><button type="button" id="live-history-undo" class="companion-button" data-live-toolbar="undo" data-on-click="liveEdit.undo">마지막 변경 되돌리기</button></div>
      </section>`;
    document.body.append(modal);
  }

  function historyDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '시각 미정' : date.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function historySummary(entry, trip) {
    const patch = entry.inverse?.[0], before = patch?.before, after = patch?.after;
    const dayLabel = id => {
      const day = trip.days.find(item => item.id === id) || trip.planBaseline?.days?.find(item => item.id === id);
      return day ? [day.date, day.city || day.title].filter(Boolean).join(' ') : '이전 날짜';
    };
    const parts = [];
    if (before?.dayId && after?.dayId && before.dayId !== after.dayId) parts.push(`${dayLabel(before.dayId)} → ${dayLabel(after.dayId)}`);
    else if (after?.position?.dayId) parts.push(dayLabel(after.position.dayId));
    if (entry.type === 'move') parts.push('시각을 유지하며 목록 위치 이동');
    if (before?.fields && after?.fields && Object.prototype.hasOwnProperty.call(before.fields, 'time') && before.fields.time !== after.fields.time) parts.push(`${before.fields.time || '시간 미정'} → ${after.fields.time || '시간 미정'}`);
    if (entry.type === 'remove' || entry.type === 'defer') parts.push('글·사진 보존 · 복구 가능');
    return parts.join(' · ');
  }

  function renderHistory() {
    const trip = getActiveTrip(), body = $('live-history-body');
    if (!body || !trip) return;
    body.replaceChildren();
    const undoButton = $('live-history-undo');
    undoButton.disabled = true;
    const intro = document.createElement('p');
    intro.className = 'live-help';
    intro.textContent = '직접 편집한 계획의 변경 이력입니다. 글과 사진의 원문은 일정 변경과 별도로 보존됩니다.';
    body.append(intro);
    const issue = metadataError(trip);
    if (issue) {
      const notice = document.createElement('p');
      notice.className = 'live-help';
      notice.setAttribute('role', 'status');
      notice.textContent = issue;
      body.append(notice);
      return;
    }
    const changes = trip.planHistory || [], last = latestChange(trip);
    undoButton.disabled = !last;
    const list = document.createElement('ol');
    list.className = 'live-history-list';
    const names = { insert: '일정 추가', update: '시간·내용 수정', move: '날짜·순서 이동', remove: '일정 제거', defer: '일정 보류', restore: '일정 복구', replace: '일정 대체', undo: '변경 되돌리기', batch: '일정 묶음' };
    for (const entry of [...changes].reverse()) {
      const row = document.createElement('li');
      row.className = 'live-history-entry';
      const title = document.createElement('strong');
      title.textContent = [names[entry.type] || '일정 변경', entry.title].filter(Boolean).join(' · ');
      const detail = document.createElement('p');
      detail.textContent = `${historyDate(entry.at)}${entry.undoneBy ? ' · 되돌린 변경' : ''}`;
      row.append(title, detail);
      const summary = historySummary(entry, trip);
      if (summary) { const change = document.createElement('p'); change.textContent = summary; row.append(change); }
      list.append(row);
    }
    if (!changes.length) { const empty = document.createElement('li'); empty.className = 'live-help'; empty.textContent = '아직 직접 편집한 변경 이력이 없습니다.'; list.append(empty); }
    body.append(list);
    const baseline = document.createElement('section');
    baseline.className = 'live-baseline';
    const heading = document.createElement('h4');
    heading.textContent = '처음 변경할 때 보관한 계획';
    const note = document.createElement('p');
    note.className = 'live-help';
    note.textContent = trip.planBaseline ? `${historyDate(trip.planBaseline.capturedAt)}에 당시 저장된 계획을 보관했습니다. 출발 전 원본을 보증하는 자료가 아니며, 이전 수정은 이미 반영되어 있을 수 있습니다.` : '첫 직접 변경을 저장할 때 당시 계획을 보관합니다. 출발 전 원본을 자동으로 복원하는 기능은 아닙니다.';
    baseline.append(heading, note);
    for (const day of trip.planBaseline?.days || []) {
      const details = document.createElement('details'), summary = document.createElement('summary'), items = document.createElement('ol');
      summary.textContent = [`Day ${day.dayNum || ''}`, day.date, day.city || day.title].filter(Boolean).join(' · ');
      for (const item of day.spots || []) {
        const line = document.createElement('li');
        line.textContent = `${item.time || '시간 미정'} · ${item.title || '일정'}${item.completed ? ' · 완료' : ''}`;
        items.append(line);
      }
      if (!day.spots?.length) { const line = document.createElement('li'); line.textContent = '등록한 일정이 없습니다.'; items.append(line); }
      details.append(summary, items);
      baseline.append(details);
    }
    body.append(baseline);
  }

  function openHistory() {
    if (!getActiveTrip()) return false;
    ensureHistoryModal();
    renderHistory();
    openModal('modal-live-history');
    return true;
  }

  T.UiActions.define('liveEdit', {
    insert: element => openInsert(Number(element.dataset.day), null, 'end'),
    orderMode: () => toggleEditing(),
    undo: () => undo(),
    history: () => openHistory(),
    closeHistory: () => closeModal('modal-live-history'),
    closeMove: () => closeMove(),
    positions: () => updateMovePositions(),
    saveMove: () => saveMove()
  });

  T.LiveItineraryUI = Object.freeze({ state, offerUndo, openInsert, openMove, closeMove, updateMovePositions, saveMove, moveItem, changeStatus, remove, defer, restore, undo, latestChange, metadataError, toggleEditing, renderToolbar, renderHistory, openHistory });
  // 예전 전역 이름. 거점 상세(plan-blocks)·오늘 화면(today-view)의 툴바와 일정 카드(spot-cards)의 동작이 부른다(경계 검사 UI02가 이 대입을 읽는다).
  root.renderLiveToolbar = renderToolbar;
  root.openLiveInsert = openInsert;
  root.moveLiveItem = moveItem;
  root.openLiveMove = openMove;
  root.deferLiveItem = defer;
  root.removeLiveItem = remove;
  root.restoreLiveItem = restore;
})(typeof window !== 'undefined' ? window : globalThis);
