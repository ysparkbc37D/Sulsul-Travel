/* 현장 일정 변경 창과 긴 글 상세(SulsulTravel.ScheduleChangeUI, v2.4.0 4단계 31차).
 * 일정 변경은 독립 화면에서 검토하고 기존 저장 명령(commitLiveSchedule)으로 확정한다.
 * - 창 안 버튼은 인라인 처리기 대신 scheduleChange.* 화면 동작으로 잇는다. 그래서 ui-actions.js 뒤에 불러온다.
 * - 취소·복구·지연 적용은 저장하는 동안 다시 누를 수 없다. v2.3.9는 두 번 누르면 첫 저장이 성공한 뒤
 *   두 번째가 낡은 revision으로 거절되어 '여행이 변경됐습니다' 안내가 성공 안내를 덮었다.
 * - 지연 시간 칸에서 Enter(휴대폰 자판의 이동·완료)를 누르면 변경안을 보여 준다. v2.3.9는 아무 반응이 없었다.
 * 다른 화면이 부르는 openScheduleChange·openReadableText·refreshScheduleViews 이름은 그대로 둔다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);
  let session = null, busy = false;

  function ensureModal() {
    if ($('modal-schedule-change')) return;
    const modal = document.createElement('div');
    modal.id = 'modal-schedule-change'; modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="scheduleChange.close"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="schedule-change-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="schedule-change-title"></h3><p id="schedule-change-meta"></p></div><button type="button" class="sheet-x" data-on-click="scheduleChange.close" aria-label="일정 변경 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">
          <p id="schedule-change-note" class="ui-text"></p>
          <div class="ui-pair"><button type="button" class="companion-button" data-on-click="scheduleChange.edit">시간·내용 수정</button><button type="button" id="schedule-replace" class="companion-button" data-on-click="scheduleChange.replace">다른 일정으로 대체</button></div>
          <label id="schedule-fixed-wrap" class="ui-check"><input id="schedule-fixed-confirm" type="checkbox"><span>고정 일정을 직접 변경하는 것을 확인했습니다.</span></label>
          <div class="ui-part"><label for="schedule-change-reason">변경 이유 <small>선택</small></label><input id="schedule-change-reason" class="ui-field" maxlength="300" placeholder="이동 지연, 휴식, 예약 취소 등"></div>
          <section id="schedule-delay-section" class="ui-card">
            <h4>이 일정부터 남은 일정 지연</h4>
            <p class="ui-note">완료·고정·기록·취소 일정은 그대로 둡니다. 변경안을 확인한 뒤 적용하세요.</p>
            <label class="ui-note" for="schedule-delay-minutes">지연 시간 (분)</label>
            <div class="ui-line"><input id="schedule-delay-minutes" class="ui-field" data-on-input="scheduleChange.invalidate" type="number" inputmode="numeric" enterkeyhint="go" min="1" max="720" step="1" value="30"><button type="button" class="ui-btn" id="schedule-delay-preview" data-on-click="scheduleChange.preview">지연 변경안 보기</button></div>
            <div id="schedule-delay-changes" class="ui-text"></div>
            <button type="button" id="schedule-delay-apply" class="companion-button companion-primary" hidden data-on-click="scheduleChange.applyDelay">변경안 적용</button>
          </section>
        </div>
        <div class="sheet-sticky-actions sheet-pair"><p id="schedule-change-feedback" class="sheet-feedback" role="status" aria-live="polite"></p><button type="button" class="companion-button is-danger" data-on-click="scheduleChange.remove">일정표에서 삭제</button><button type="button" id="schedule-cancel" class="companion-button" data-on-click="scheduleChange.cancel">이 일정 취소</button></div>
      </section>`;
    document.body.append(modal);
    $('schedule-delay-minutes').addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault(); previewDelay();
    });
  }

  function target() {
    const trip = getActiveTrip();
    if (!session || trip?.id !== session.tripId || trip.revision !== session.revision) throw new Error('계획이 변경되었습니다. 창을 닫고 현재 일정에서 다시 열어 주세요.');
    const dayIndex = trip.days.findIndex(day => day.id === session.dayId), spotIndex = trip.days[dayIndex]?.spots.findIndex(spot => spot.id === session.spotId);
    if (dayIndex < 0 || spotIndex < 0) throw new Error('대상 일정이 변경되었습니다. 다시 열어 주세요.');
    return { trip, day: trip.days[dayIndex], spot: trip.days[dayIndex].spots[spotIndex], dayIndex, spotIndex };
  }
  function feedback(error) { $('schedule-change-feedback').textContent = error?.message || String(error); return false; }
  function hidePreview() { $('schedule-delay-apply').hidden = true; $('schedule-delay-changes').replaceChildren(); }
  function invalidate() { if (session) session.preview = null; hidePreview(); }

  // 저장하는 동안 저장 버튼을 막는다. 끝나면 같은 일정을 보고 있을 때만 원래 상태로 돌린다(다른 일정을 열었으면 open이 정한 상태를 둔다).
  async function guarded(run) {
    if (busy) return false;
    busy = true;
    const owner = session, buttons = ['schedule-cancel', 'schedule-delay-apply'].map($).filter(Boolean), before = buttons.map(button => button.disabled);
    buttons.forEach(button => { button.disabled = true; });
    try { return await run(); }
    finally { busy = false; if (session === owner) buttons.forEach((button, index) => { button.disabled = before[index]; }); }
  }

  function refreshViews() {
    const y = root.scrollY, detail = $('plan-block-detail-scroll'), detailY = detail?.scrollTop || 0;
    const page = $('plan-block-detail-page'), detailOpen = page && !page.classList.contains('hidden');
    try {
      T.PlanBlocks.render(); renderTodayTab();
      if (State.activeTab === 'plan' && $('tab-content-plan').dataset.presentation === 'timeline' && !detailOpen) T.PlanTimeline.render();
      if (detailOpen && State.activePlanBlockId) T.PlanBlocks.renderDetail();
      if (State.activeTab === 'plan' && State.planSubTab === 'map') T.PlanMap.render();
      if (State.activeTab === 'plan' && State.planSubTab === 'cityguide') T.PlanGuides.renderCityGuides();
      root.scrollTo({ top: y, behavior: 'instant' }); if (detail) detail.scrollTop = detailY;
      requestAnimationFrame(() => { root.scrollTo({ top: y, behavior: 'instant' }); if (detail) detail.scrollTop = detailY; });
    } catch (error) { console.warn('[일정 화면 갱신]', error); showToast('변경은 저장했습니다. 화면을 다시 열어 확인해 주세요.'); }
  }

  function open(dayIndex, spotIndex, event) {
    event?.stopPropagation(); if (!requireSharedPlanEdit()) return;
    const trip = getActiveTrip(), day = trip?.days[dayIndex], spot = day?.spots[spotIndex]; if (!spot) return;
    ensureModal(); session = { tripId: trip.id, revision: trip.revision, dayId: day.id, spotId: spot.id, preview: null };
    $('schedule-change-title').textContent = spot.title;
    $('schedule-change-meta').textContent = [day.date, spot.time, day.city].filter(Boolean).join(' · ');
    $('schedule-change-note').textContent = spot.completed ? '방문 완료 일정입니다. 취소·대체하려면 먼저 완료를 취소하세요. 글과 사진은 유지됩니다.' : spot.fixed ? '고정은 AI 자동 조정에서 보호하는 기능입니다. 직접 수정할 수 있으며 취소·대체는 아래 확인이 필요합니다.' : '취소한 계획도 보관하고 다시 복구할 수 있습니다. 대체 시 원래 일정의 글·사진은 그대로 남습니다.';
    const retired = T.ScheduleChange.retired(spot);
    $('schedule-fixed-wrap').hidden = !spot.fixed;
    $('schedule-fixed-confirm').checked = false;
    $('schedule-replace').disabled = Boolean(spot.completed || retired);
    $('schedule-cancel').disabled = Boolean(spot.completed);
    $('schedule-cancel').textContent = retired ? '예정 일정으로 복구' : '이 일정 취소';
    $('schedule-delay-section').hidden = retired;
    $('schedule-delay-minutes').value = '30';
    $('schedule-change-reason').value = ''; $('schedule-change-feedback').textContent = '';
    hidePreview();
    openModal('modal-schedule-change');
  }
  function requireFixedConfirm(spot) { if (spot.fixed && !$('schedule-fixed-confirm').checked) throw new Error('고정 일정 변경 확인을 체크해 주세요.'); }

  function edit(replace) {
    try {
      const current = target();
      if (replace) { requireFixedConfirm(current.spot); if (current.spot.completed || T.ScheduleChange.retired(current.spot)) throw new Error('완료 또는 취소한 일정은 바로 대체할 수 없습니다.'); }
      closeModal('modal-schedule-change', true); T.ScheduleTuning.openEditSpotModal(current.dayIndex, current.spotIndex);
      if (replace) {
        $('modal-spot').dataset.replacement = 'true';
        $('spot-form-modal-title').textContent = '대체 일정 만들기';
        $('spot-form-notice').textContent = '저장하면 원래 일정은 취소로 보관하고 새 일정을 추가합니다. 원래 글·사진은 유지됩니다.';
        for (const id of ['title', 'address', 'memo', 'tip', 'cost']) $('spot-form-' + id).value = '';
        $('spot-form-fixed').checked = false;
      }
    } catch (error) { feedback(error); }
  }

  function cancel() {
    return guarded(async () => {
      try {
        const { trip, day, spot } = target(); if (spot.completed) throw new Error('완료를 취소한 다음 변경해 주세요.'); requireFixedConfirm(spot);
        const restore = T.ScheduleChange.retired(spot), reason = $('schedule-change-reason').value.trim();
        const command = restore ? { type: 'restore', tripId: trip.id, dayId: day.id, itemId: spot.id } : { type: 'update', tripId: trip.id, dayId: day.id, itemId: spot.id, changes: { skipped: true, cancelled: true, cancelReason: reason, cancelledAt: new Date().toISOString() } };
        if (!await commitLiveSchedule(command, trip.revision, '')) return feedback('변경을 저장하지 못했습니다. 입력을 유지했으니 다시 시도해 주세요.');
        closeModal('modal-schedule-change', true); refreshViews(); showToast(restore ? '예정 일정으로 복구했습니다. 대체 일정이 있다면 함께 확인해 주세요.' : '일정을 취소로 보관했습니다. 언제든 복구할 수 있습니다.'); return true;
      } catch (error) { return feedback(error); }
    });
  }

  function previewDelay() {
    try {
      const current = target(), preview = T.ScheduleChange.previewDelay(current.day, current.spot.id, Number($('schedule-delay-minutes').value));
      session.preview = preview;
      const area = $('schedule-delay-changes'); area.replaceChildren();
      for (const change of preview.changes) { const line = document.createElement('p'); line.textContent = `${change.title}: ${change.before} → ${change.after}`; area.append(line); }
      for (const warning of preview.warnings) { const line = document.createElement('p'); line.innerHTML = `${iconHtml('alert')} ${escapeHtml(warning)}`; area.append(line); }
      $('schedule-delay-apply').hidden = !preview.changes.length;
      $('schedule-change-feedback').textContent = preview.changes.length ? `${preview.changes.length}개 변경 · ${preview.preserved}개 보호. 예약·막차·겹치는 시간을 확인한 뒤 적용하세요.` : '변경 가능한 일정이 없습니다. 고정 일정은 직접 수정하거나 고정을 해제하세요.';
    } catch (error) { if (session) session.preview = null; $('schedule-delay-apply').hidden = true; feedback(error); }
  }

  function applyDelay() {
    return guarded(async () => {
      try {
        const { trip, day } = target(), preview = session.preview; if (!preview?.changes.length) throw new Error('먼저 변경안을 만들어 주세요.');
        const reason = $('schedule-change-reason').value.trim();
        for (const change of preview.changes) { const spot = day.spots.find(item => item.id === change.id); if (!spot || spot.time !== change.before || T.ScheduleChange.protectedSpot(spot)) throw new Error('검토 중 일정이 바뀌었습니다.'); }
        const commands = preview.changes.map(change => ({ type: 'update', dayId: day.id, itemId: change.id, changes: { time: change.after, ...(reason ? { replanNote: reason } : {}) } }));
        if (!await commitLiveSchedule({ type: 'batch', tripId: trip.id, commands }, trip.revision, '')) return feedback('저장하지 못했습니다. 변경안을 유지했으니 다시 시도해 주세요.');
        closeModal('modal-schedule-change', true); refreshViews(); showToast('남은 일정에 지연을 적용했습니다. 보호 일정은 유지됩니다.'); return true;
      } catch (error) { return feedback(error); }
    });
  }

  function remove() { try { const current = target(); requireFixedConfirm(current.spot); requestDeleteSpot(current.dayIndex, current.spotIndex); } catch (error) { feedback(error); } }

  function openReadable(title, text, meta = '') {
    let modal = $('modal-readable-text');
    if (!modal) {
      modal = document.createElement('div'); modal.id = 'modal-readable-text'; modal.className = 'sheet-container sheet-closed';
      modal.innerHTML = `<div class="sheet-scrim" data-on-click="scheduleChange.closeReadable"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="readable-text-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="readable-text-title"></h3><p id="readable-text-meta"></p></div><button type="button" class="sheet-x" data-on-click="scheduleChange.closeReadable" aria-label="상세 내용 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body"><p id="readable-text-body"></p></div>
        <div class="sheet-sticky-actions"><button type="button" class="companion-button" data-on-click="scheduleChange.closeReadable">확인</button></div>
      </section>`;
      document.body.append(modal);
    }
    $('readable-text-title').textContent = title; $('readable-text-body').textContent = text; $('readable-text-meta').textContent = meta; openModal('modal-readable-text');
  }

  T.ModalRules.define('modal-schedule-change', { dirty: () => T.ModalRules.filled('schedule-change-reason') });

  T.UiActions.define('scheduleChange', {
    close: () => closeModal('modal-schedule-change'),
    edit: () => edit(false),
    replace: () => edit(true),
    cancel: () => cancel(),
    invalidate: () => invalidate(),
    preview: () => previewDelay(),
    applyDelay: () => applyDelay(),
    remove: () => remove(),
    closeReadable: () => closeModal('modal-readable-text', true)
  });

  T.ScheduleChangeUI = Object.freeze({ open, edit, cancel, previewDelay, applyDelay, remove, invalidate, refreshViews, openReadable });
  // 예전 전역 이름. index.html의 인라인 처리기와 다른 화면이 부른다(경계 검사 UI02가 이 대입을 읽는다).
  root.openScheduleChange = open;
  root.openReadableText = openReadable;
  root.refreshScheduleViews = refreshViews;
})(typeof window !== 'undefined' ? window : globalThis);
