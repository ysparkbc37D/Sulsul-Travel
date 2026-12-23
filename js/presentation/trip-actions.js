/* 삭제 확인 창과 여행 삭제, 지난 일정으로 새 여행 만들기, 일정·지출 삭제 요청 (v2.3.8, 계획 4단계 화면 분리 29차).
 * index.html 인라인 스크립트의 [8] 안전 삭제 확인 창(showConfirmDelete·requestDeleteTrip·requestDeleteSpot·
 * requestDeleteExpense)을 SulsulTravel.TripActions 하나로 옮겼다. 확인 창은 준비물·통화·환전·기록 사진 삭제도 함께 쓴다.
 * 확인 버튼은 예전처럼 #confirm-delete-btn의 onclick 속성에 붙인다. 검사들이 이 속성을 직접 불러 저장 실패와 재시도를 확인한다.
 * 동작이 false를 돌려주면 창을 남겨 다시 누를 수 있게 하고, 누르는 동안은 한 번만 실행한다.
 * 여행 전체 복제(cloneTrip·duplicateTrip)는 v2.8.3에서 지웠다. v1.6.8에 버튼이 빠진 뒤로 부르는 화면이 없었고, 지난 지출·기록까지 복사했다.
 * 셸 함수(State·getActiveTrip·openModal·closeModal·showToast·isDemoTrip·persistDemoChoice·TripRepository·JournalOverflowRepository·
 * commitTripsCommand·commitTripCommand·commitLiveSchedule·requireSharedPlanEdit·renderActiveTripWorkspace)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  function confirmDelete(title, targetName, desc, onConfirm) {
    $('confirm-delete-title').innerText = title;
    $('confirm-delete-target').innerText = targetName;
    $('confirm-delete-desc').innerText = desc || '';
    const action = onConfirm;
    const btn = $('confirm-delete-btn');
    btn.onclick = async () => {
      if (btn.dataset.busy === 'true') return;
      btn.dataset.busy = 'true';
      try {
        const result = action ? await action() : true;
        if (result === false) return;
      } finally {
        delete btn.dataset.busy;
      }
      closeModal('modal-confirm-delete', true);
    };
    openModal('modal-confirm-delete');
  }

  function deleteTrip(tripId, event) {
    if (event) event.stopPropagation();
    const trip = State.trips.find(t => t.id === tripId);
    if (!trip) return;
    confirmDelete(
      '여행 다이어리를 삭제하시겠습니까?',
      trip.title,
      '이 기기의 여행 일정, 지출, 사진과 기록을 삭제합니다. 지운 직후 10초 동안 되돌릴 수 있습니다. 다른 사본이 사용하는 사진은 보존하며, 공유 서버와 외부 백업의 여행은 따로 관리해야 합니다.',
      async () => {
        const previousActiveTripId = State.activeTripId, index = State.trips.findIndex(t => t.id === tripId);
        const removeTrip = current => current.filter(t => t.id !== tripId);
        try {
          if (isDemoTrip(trip)) await persistDemoChoice(removeTrip, 'dismissed');
          else await TripRepository.saveAll(removeTrip);
        } catch (error) {
          showToast('삭제를 저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요.');
          return false;
        }
        State.activeTripId = State.trips.some(t => t.id === previousActiveTripId)
          ? previousActiveTripId
          : (State.trips[0]?.id || null);
        // 사진 보관본과 임시 일기는 되돌리기 시간이 끝난 뒤에 정리한다(undo-delete.js).
        T.UndoDelete.offerTrip(trip, index, { wasActive: previousActiveTripId === tripId });
        T.HubView.updateFilterDropdowns();
        T.HubView.render();
        return true;
      }
    );
  }

  /* 지난 여행의 일정으로 새 여행 만들기 (v2.8.3). 여행 관리 창에서 연다. 무엇을 가져오는지는 TripTransfer.planCopy가 정한다. */
  const REUSE_MODAL_ID = 'modal-trip-reuse';
  let reusing = false;
  function openReuse(tripId) {
    const trip = State.trips.find(t => t.id === tripId);
    if (!trip) return;
    let modal = $(REUSE_MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = REUSE_MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
      document.body.append(modal);
    }
    const spots = (trip.days || []).reduce((sum, day) => sum + (day.spots || []).filter(spot => !spot.removed && !spot.replacedBySpotId).length, 0);
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(REUSE_MODAL_ID)}"></div>
      <section class="sheet-box activity-sheet" role="dialog" aria-modal="true" aria-labelledby="trip-reuse-heading">
        <header class="activity-sheet-header"><div><p>${escapeHtml(trip.title || '여행')}</p><h3 id="trip-reuse-heading">이 일정으로 새 여행</h3></div><button type="button" class="companion-button" data-on-click="shell.closeModal" data-modal="${escapeHtml(REUSE_MODAL_ID)}">닫기</button></header>
        <div class="activity-sheet-body trip-reuse-body" data-trip-id="${escapeHtml(trip.id)}">
          <label for="trip-reuse-title">새 여행 이름</label><input id="trip-reuse-title" type="text" maxlength="80" value="${escapeHtml(trip.title || '여행')} (새 계획)">
          <label for="trip-reuse-start">출발일</label><input id="trip-reuse-start" type="date" aria-describedby="trip-reuse-start-help">
          <p id="trip-reuse-start-help">비워 두면 날짜 미정(버킷리스트)으로 둡니다. 나중에 초안 편집에서 정할 수 있어요.</p>
          <p><strong>가져와요</strong> ${Number((trip.days || []).length)}일 · 일정 ${Number(spots)}개, 거점, 준비물, 메모, 예산</p>
          <p><strong>두고 와요</strong> 지출·환전, 일기·사진, 완료·취소 표시</p>
          <p>메모는 그대로 가져옵니다. 지난 예약 번호가 있으면 새로 고쳐 주세요.</p>
          <button type="button" id="trip-reuse-submit" class="companion-button companion-primary" data-on-click="tripActions.reuse">새 여행 만들기</button>
        </div>
      </section>`;
    openModal(REUSE_MODAL_ID);
  }
  async function reuseTrip(tripId, { title = '', startDate = '' } = {}) {
    const trip = State.trips.find(t => t.id === tripId);
    if (!trip || reusing) return null;
    reusing = true;
    try {
      const copy = T.TripTransfer.planCopy(trip, { id: 'trip_' + Date.now(), title: title.trim() || `${trip.title} (새 계획)`, startDate });
      copy.createdAt = new Date().toISOString();
      if (!await commitTripsCommand(current => [copy, ...current], { bumpTripId: copy.id, activeTripId: copy.id })) return null;
      T.HubView.updateFilterDropdowns();
      T.HubView.render();
      return copy.id;
    } finally {
      reusing = false;
    }
  }
  async function submitReuse() {
    const body = document.querySelector(`#${REUSE_MODAL_ID} [data-trip-id]`), button = $('trip-reuse-submit');
    if (!body || button.disabled) return;
    button.disabled = true;
    const id = await reuseTrip(body.dataset.tripId, { title: $('trip-reuse-title').value, startDate: $('trip-reuse-start').value });
    button.disabled = false;
    if (!id) return;
    closeModal(REUSE_MODAL_ID, true);
    openTripWorkspace(id);
    switchTab('plan');
    showToast('새 여행을 만들었습니다. 지난 여행은 그대로 남아 있습니다.');
  }

  function deleteSpot(dayIdx, spotIdx, event) {
    event?.stopPropagation();
    if (!requireSharedPlanEdit()) return;
    const trip = getActiveTrip(), day = trip?.days[dayIdx], spot = day?.spots[spotIdx];
    if (!spot) return;
    const tripId = trip.id, revision = trip.revision, dayId = day.id, itemId = spot.id;
    confirmDelete('일정에서 제거하시겠습니까?', spot.title, '글·사진과 원래 계획은 남습니다. 제거 후 되돌리기 또는 보관 목록에서 복구할 수 있습니다.', async () => {
      if (!await commitLiveSchedule({ type: 'remove', tripId, dayId, itemId }, revision, '일정에서 제거했습니다. 되돌리기로 복구할 수 있습니다.')) return false;
      closeModal('modal-schedule-change', true);
      return true;
    });
  }

  /* 여행 안 목록(지출·환전·준비물·순간 기록)에서 지운 항목의 되돌리기. 저장하는 순간의 목록에 원래 자리로 넣는다. */
  function offerListItem({ tripId, field, item, index, message, refresh }) {
    T.UndoDelete.offer({ message, restore: async () => {
      if (!await commitTrip(tripId, target => {
        const list = Array.isArray(target[field]) ? target[field] : (target[field] = []);
        if (item.id && list.some(other => other.id === item.id)) return;
        list.splice(Math.min(index, list.length), 0, item);
      })) return false;
      refresh?.();
      return true;
    } });
  }

  function deleteExpense(expIdx, event) {
    if (event) event.stopPropagation();
    const trip = getActiveTrip();
    const exp = trip?.expenses?.[expIdx];
    if (!exp) return;
    const tripId = trip.id, revision = trip.revision, expenseId = exp.id;
    const label = exp.type === 'income' ? '수입' : '지출';
    confirmDelete(
      `${label} 내역을 삭제하시겠습니까?`,
      `${exp.title} (${exp.curr} ${(exp.amount || 0).toLocaleString()} · ≈ ₩${(exp.krw || 0).toLocaleString()})`,
      '가계부와 지갑 잔액에서 빠집니다. 지운 직후 10초 동안 되돌릴 수 있습니다.',
      async () => {
        let removed = null, at = 0;
        if (!await commitTripCommand({ tripId, expectedRevision: revision, change: target => {
          at = target.expenses.findIndex(item => item.id === expenseId);
          if (at < 0) throw new Error('삭제할 거래가 변경되었습니다.');
          removed = target.expenses.splice(at, 1)[0];
        } })) return false;
        renderActiveTripWorkspace();
        offerListItem({ tripId, field: 'expenses', item: removed, index: at, message: `‘${exp.title}’ ${label}을 삭제했습니다.`, refresh: renderActiveTripWorkspace });
        return true;
      }
    );
  }

  T.ModalRules.define('modal-confirm-delete', { busy: () => $('confirm-delete-btn')?.dataset.busy === 'true' && '삭제 처리를 마친 뒤 닫아 주세요.' });

  T.ModalRules.define(REUSE_MODAL_ID, { busy: () => reusing && '새 여행을 저장한 뒤 닫아 주세요.' });
  T.UiActions.define('tripActions', { reuse: () => submitReuse() });
  T.TripActions = Object.freeze({ confirmDelete, deleteTrip, openReuse, reuseTrip, deleteSpot, deleteExpense, offerListItem });
})(typeof window !== 'undefined' ? window : globalThis);
