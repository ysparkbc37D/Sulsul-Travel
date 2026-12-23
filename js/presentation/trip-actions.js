/* 삭제 확인 창과 여행 삭제·복제, 일정·지출 삭제 요청 (v2.3.8, 계획 4단계 화면 분리 29차).
 * index.html 인라인 스크립트의 [8] 안전 삭제 확인 창(showConfirmDelete·requestDeleteTrip·duplicateTrip·requestDeleteSpot·
 * requestDeleteExpense)을 SulsulTravel.TripActions 하나로 옮겼다. 확인 창은 준비물·통화·환전·기록 사진 삭제도 함께 쓴다.
 * 확인 버튼은 예전처럼 #confirm-delete-btn의 onclick 속성에 붙인다. 검사들이 이 속성을 직접 불러 저장 실패와 재시도를 확인한다.
 * 동작이 false를 돌려주면 창을 남겨 다시 누를 수 있게 하고, 누르는 동안은 한 번만 실행한다.
 * 여행 복제는 일정·지출 ID를 그대로 둔다. 예전에는 모두 새 ID로 바꿔 사본의 일정 변경 기록(planHistory)이 없는 일정을 가리켰고,
 * 사본에서 '마지막 일정 변경 되돌리기'가 늘 "변경할 일정이 이동되거나 없어졌습니다"로 실패했다(v2.3.7에서 재현, 실록 143호).
 * ID는 여행 안에서만 겹치지 않으면 되고 여행 사이에서 같은 ID를 찾는 코드는 없다. ID가 없는 항목에만 새 ID를 준다.
 * 셸 함수(State·getActiveTrip·openModal·closeModal·showToast·isDemoTrip·persistDemoChoice·TripRepository·JournalOverflowRepository·
 * commitTripsCommand·commitTripCommand·commitLiveSchedule·requireSharedPlanEdit·renderActiveTripWorkspace)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const newId = prefix => prefix + Math.random().toString(36).slice(2, 11);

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

  // 사본은 원본과 같은 일정·지출 ID를 쓴다(위 설명). ID가 비어 있는 예전 항목만 새로 준다.
  function cloneTrip(trip, id) {
    const cloned = JSON.parse(JSON.stringify(trip));
    cloned.id = id;
    cloned.title = `${cloned.title} (사본)`;
    cloned.createdAt = new Date().toISOString();
    delete cloned.isSample;
    if (Array.isArray(cloned.expenses)) cloned.expenses = cloned.expenses.map(e => e.id ? e : { ...e, id: newId('exp_') });
    if (Array.isArray(cloned.days)) {
      cloned.days.forEach(day => {
        if (Array.isArray(day.spots)) day.spots = day.spots.map(s => s.id ? s : { ...s, id: newId('spot_') });
      });
    }
    return cloned;
  }

  async function duplicateTrip(tripId, event) {
    if (event) event.stopPropagation();
    const trip = State.trips.find(t => t.id === tripId);
    if (!trip) return;
    const cloned = cloneTrip(trip, 'trip_' + Date.now());
    if (!await commitTripsCommand(current => [cloned, ...current], { bumpTripId: cloned.id, activeTripId: cloned.id })) return;
    T.HubView.updateFilterDropdowns();
    T.HubView.render();
    showToast(`📋 [${cloned.title}] 여정이 성공적으로 복제되었습니다!`);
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

  T.TripActions = Object.freeze({ confirmDelete, deleteTrip, cloneTrip, duplicateTrip, deleteSpot, deleteExpense, offerListItem });
})(typeof window !== 'undefined' ? window : globalThis);
