/* 창 제어 (v2.7.1, js/app/main.js에서 나눔): 여닫기, 작성 중 이탈 확인, 저장 중 닫기 막기, 뒤로가기와 키보드.
 * 고전 스크립트라 여기서 선언한 이름은 예전과 같은 전역이다. main.js보다 먼저 실행되므로 State·showToast는 불러올 때가 아니라 부를 때만 쓴다.
 * popstate·keydown 처리기는 다른 화면 파일의 처리기보다 뒤에 등록되어야 한다. 스크립트 목록에서 main.js 바로 앞에 둔다. */
// ==========================================
// [14] 모달 제어 (Sulsul Invariant R-9, R-15)
// ==========================================
let lastModalActionTime = 0;

function isModalFormDirty(modalId) {
  if (modalId === 'modal-activity-record') return activityEditorDirty();
  if (modalId === 'modal-schedule-change') return Boolean(document.getElementById('schedule-change-reason')?.value.trim());
  if (modalId === 'modal-create-trip') {
    const title = document.getElementById('trip-form-title');
    const countries = document.getElementById('trip-form-countries');
    const style = document.getElementById('trip-form-style');
    return (title && title.value.trim().length > 0) ||
           (countries && countries.value.trim().length > 0) ||
           (style && style.value.trim().length > 0);
  }
  if (modalId === 'modal-spot') {
    const title = document.getElementById('spot-form-title');
    const memo = document.getElementById('spot-form-memo');
    const cost = document.getElementById('spot-form-cost');
    return (title && title.value.trim().length > 0) ||
           (memo && memo.value.trim().length > 0) ||
           (cost && cost.value.trim().length > 0);
  }
  if (modalId === 'modal-expense') {
    const form = SulsulTravel.ExpenseEditor.state;
    return form.saving || form.photosLoading || (form.baseline != null && SulsulTravel.ExpenseEditor.snapshot() !== form.baseline);
  }
  if (modalId === 'modal-exchange') {
    const fromAmt = document.getElementById('exch-form-from-amount');
    const toAmt = document.getElementById('exch-form-to-amount');
    return Boolean((fromAmt && fromAmt.value.trim().length > 0) || (toAmt && toAmt.value.trim().length > 0));
  }
  if (modalId === 'modal-plan-block-edit') {
    const modal = document.getElementById(modalId);
    return Boolean(modal?.dataset.snapshot && modal.dataset.snapshot !== SulsulTravel.PlanBlocks.editFormSnapshot());
  }
  if (modalId === 'modal-quick-visit') {
    return Boolean(SulsulTravel.VisitMapUI?.isQuickDirty?.());
  }
  if (modalId === 'modal-essay-editor') {
    return Boolean(SulsulTravel.EssayUI?.isDirty?.());
  }
  return false;
}

function openModal(modalId) {
  if (modalId === 'modal-settings') renderDemoOnboarding();
  lastModalActionTime = Date.now();
  const m = document.getElementById(modalId);
  if (m) {
    m.classList.remove('sheet-closed');
    document.body.style.overflow = 'hidden';
    syncToastPosition();
  }
  if (modalId === 'modal-ai-chat') {
    SulsulTravel.SettingsUI.updateAiChatStatusBadge();
    SulsulTravel.AiChat.bindInput();
    SulsulTravel.AiChat.syncWelcome?.();
  }
  if (modalId === 'modal-route-map') {
    SulsulTravel.RouteMap.onModalOpened();
  }
  if (m) SulsulTravel.MobileNavigation?.opened(modalId);
}

function closeModal(modalId, force = false, {fromNavigation = false} = {}) {
  if (modalId === 'modal-photo-optimization' && !force) return closePhotoOptimization();
  if (modalId === 'modal-voucher-import' && !force && SulsulTravel.VoucherImportUI?.isApplying?.()) return false;
  if (modalId === 'modal-travel-backup' && !force) return closeTravelBackupModal();
  if (modalId === 'modal-replan-review' && !force && SulsulTravel.ScheduleTuning?.isApplying?.()) { showToast('일정 조정 적용을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-confirm-delete' && !force && document.getElementById('confirm-delete-btn')?.dataset.busy === 'true') { showToast('삭제 처리를 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-quick-capsule' && !force && State.capsuleEditor?.busy) { showToast('캡슐 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-quick-visit' && !force && SulsulTravel.VisitMapUI?.isQuickSaving?.()) { showToast('방문 기록 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-essay-editor' && !force && SulsulTravel.EssayUI?.isSaving?.()) { showToast('에세이 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-spot' && !force && document.getElementById('spot-form-submit-btn')?.disabled) { showToast('일정 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-expense' && !force && SulsulTravel.ExpenseEditor.state.saving) { showToast('지출 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-activity-record' && !force && State.activityRecordEditor?.saving) { showToast('일정 기록 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-moment-record') return closeMomentJournal(force);
  const now = Date.now();
  // Scrim 터치 연타 및 미세 클릭 오차 방지 (350ms 쓰로틀 가드, force인 경우 즉시 통과)
  if (!force && !fromNavigation && (now - lastModalActionTime < 350)) {
    return;
  }

  // Sulsul-Diary 실록 4.4.1 교훈: 작성 중 폼 Dirty State 이탈 방어
  if (!force && isModalFormDirty(modalId)) {
    const leave = confirm('작성 중인 내용이 있습니다. 저장하지 않고 창을 닫으시겠습니까?');
    if (!leave) return;
  }

  lastModalActionTime = now;
  const m = document.getElementById(modalId);
  if (m) {
    if(modalId==='modal-collaboration-review')cancelRemoteTravelReview();
    if(modalId==='modal-collaboration-review' && !SulsulTravel.MobileNavigation?.active && !State.handlingCollaborationPop && history.state?.stCollaborationReview)history.back();
    m.classList.add('sheet-closed');
    SulsulTravel.MobileNavigation?.closed(modalId);
    if (modalId === 'modal-expense') SulsulTravel.ExpenseEditor.state.sessionId = null;
    if (modalId === 'modal-quick-capsule') SulsulTravel.QuickCapsule.stopVoice({ discard: true });
    // ✕·바깥·Esc로 닫혀도 검토 중이던 AI 초안은 버린다(남으면 다음 AI 요청이 모두 막힌다, v2.3.6).
    if (modalId === 'modal-ai-draft-review') SulsulTravel.AiDraft.dropClosedReview();
    if (modalId === 'modal-replan-review') SulsulTravel.ScheduleTuning?.dropClosedReview?.();
    if (modalId === 'modal-activity-record') {
      closeActivityPhotoViewer();
      State.activityRecordEditor = null;
      if (!SulsulTravel.MobileNavigation?.active && !State.handlingActivityPop && history.state?.stActivitySheet) history.back();
    }
    const anyOpen = document.querySelector('.sheet-container:not(.sheet-closed)');
    if (!anyOpen) document.body.style.overflow = document.getElementById('plan-block-detail-page')?.classList.contains('hidden') ? '' : 'hidden';
    syncToastPosition();

    // 이전 호출 모달(예: modal-analytics) 복원 처리
    if (modalId === 'modal-route-map') {
      SulsulTravel.RouteMap.onModalClosed();
    }
  }
}

function safeCloseModal(modalId, force = false) {
  closeModal(modalId, force);
}

window.addEventListener('popstate', async event => {
  if (SulsulTravel.MobileNavigation?.active) return;
  const sharedReview=document.getElementById('modal-collaboration-review');
  if(sharedReview && !sharedReview.classList.contains('sheet-closed') && !event.state?.stCollaborationReview){State.handlingCollaborationPop=true;closeModal('modal-collaboration-review',true);State.handlingCollaborationPop=false;return;}
  const activitySheet = document.getElementById('modal-activity-record');
  if (activitySheet && !activitySheet.classList.contains('sheet-closed')) {
    if (!document.getElementById('activity-record-viewer').hidden) {
      closeActivityPhotoViewer();
      history.pushState({...history.state,stActivitySheet:true},''); return;
    }
    if (!document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed')) {
      await rejectActiveAiDraft(); history.pushState({...history.state,stActivitySheet:true},''); return;
    }
    State.handlingActivityPop = true;
    closeModal('modal-activity-record');
    State.handlingActivityPop = false;
    if (!activitySheet.classList.contains('sheet-closed')) history.pushState({...history.state,stActivitySheet:true},'');
    return;
  }
  const detailPage = document.getElementById('plan-block-detail-page');
  const detailOpen = detailPage && !detailPage.classList.contains('hidden');
  const openSheet = [...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].pop();
  if (detailOpen && openSheet) {
    State.handlingPopState = true;
    if (openSheet.id === 'modal-replan-review') SulsulTravel.ScheduleTuning.rejectPendingReplan();
    else if (openSheet.id === 'modal-ai-draft-review') await rejectActiveAiDraft();
    else closeModal(openSheet.id);
    State.handlingPopState = false;
    const trip = getActiveTrip();
    if (trip && State.activePlanBlockId) {
      history.pushState({ ...(event.state || {}), stRoute: 'plan-block', tripId: trip.id, blockId: State.activePlanBlockId }, '');
    }
    return;
  }
  if (event.state?.stRoute === 'plan-block' && event.state.blockId) {
    SulsulTravel.PlanBlocks.showDetail(event.state.blockId, { pushHistory: false });
    return;
  }
  if (detailOpen) SulsulTravel.PlanBlocks.hideDetail();
});

window.addEventListener('keydown', (e) => {
  // 1) 모달 닫기 (Escape): 최상단 모달부터 데이터 보호 검사 후 안전하게 닫기
  if (e.key === 'Escape') {
    if (!document.getElementById('expense-photo-viewer').hidden && !document.getElementById('modal-expense').classList.contains('sheet-closed')) {
      SulsulTravel.ExpenseEditor.closePhotoViewer(); return;
    }
    if (!document.getElementById('activity-record-viewer').hidden && !document.getElementById('modal-activity-record').classList.contains('sheet-closed')) {
      closeActivityPhotoViewer(); return;
    }
    const openContainers = Array.from(document.querySelectorAll('.sheet-container:not(.sheet-closed)'));
    if (openContainers.length > 0) {
      const topModal = openContainers[openContainers.length - 1];
      if (topModal && topModal.id) {
        safeCloseModal(topModal.id);
      }
    }
    return;
  }

  // 2) 텍스트 입력창 포커스 중일 때는 탐색 키 무시
  const activeEl = document.activeElement;
  if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT' || activeEl.isContentEditable)) {
    return;
  }

  // 3) 모달 열려 있을 때는 방향키 무시
  const anyModalOpen = document.querySelector('.sheet-container:not(.sheet-closed)');
  if (anyModalOpen) return;

  // 4) 워크스페이스 상태에서 ArrowLeft / ArrowRight 키로 일차(Day) 탐색 지원 (Sulsul-Diary 실록 4.4.4)
  if (State.currentView === 'workspace') {
    const trip = getActiveTrip();
    if (!trip || !trip.days || trip.days.length <= 1) return;

    if (e.key === 'ArrowLeft') {
      if (State.activeJournalDay > 0) {
        SulsulTravel.JournalTab.selectDay(State.activeJournalDay - 1);
        showToast(`◀ Day ${State.activeJournalDay + 1} (${trip.days[State.activeJournalDay].title || ''})`);
      }
    } else if (e.key === 'ArrowRight') {
      if (State.activeJournalDay < trip.days.length - 1) {
        SulsulTravel.JournalTab.selectDay(State.activeJournalDay + 1);
        showToast(`Day ${State.activeJournalDay + 1} (${trip.days[State.activeJournalDay].title || ''}) ▶`);
      }
    }
  }
});
