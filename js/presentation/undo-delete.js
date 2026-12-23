/* 삭제 되돌리기 (v2.7.8, SulsulTravel.UndoDelete).
 * 지운 직후 화면 아래에 '되돌리기'를 10초 동안 보인다. 한 번에 하나만 두고, 새로 지우면 앞의 삭제는 확정한다.
 *   offer({ message, restore, finalize })
 *     restore()   지운 것을 다시 저장한다. false를 돌려주거나 던지면 실패로 알리고 버튼을 남긴다.
 *     finalize()  되돌리지 않기로 정해진 뒤 할 정리(여행의 사진 보관본 등). 되돌렸으면 부르지 않는다.
 * 여행을 지울 때 사진 보관본까지 바로 지우면 되돌려도 사진이 없다. 그래서 정리를 미루고, 미룬 여행 ID를 기기에 적어 둔다.
 * 정리하기 전에 앱이 닫히면 다음 실행이 이어서 정리한다(sweep). 다른 창에서 아직 되돌릴 수 있는 여행을 건드리지 않도록
 * 되돌리기는 EXPIRES_MS까지만 받고, 다음 실행은 그보다 오래된 것만 정리한다(실록 183호).
 * 지운 자료는 이 화면의 메모리에만 있다. 앱을 닫으면 되돌릴 수 없다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const VISIBLE_MS = 10000, EXPIRES_MS = 4 * 60 * 1000, SWEEP_AFTER_MS = 6 * 60 * 1000;
  const PENDING_KEY = 'st_deleted_trip_cleanup_v1';
  let current = null, timer = null;

  const bar = () => root.document.getElementById('undo-bar');
  function ensureBar() {
    let element = bar();
    if (element) return element;
    element = root.document.createElement('div');
    element.id = 'undo-bar';
    element.hidden = true;
    element.innerHTML = '<p id="undo-bar-text" role="status"></p><button type="button" id="undo-bar-action" data-on-click="undoDelete.undo">되돌리기</button><button type="button" id="undo-bar-close" data-on-click="undoDelete.dismiss" aria-label="되돌리기 닫기">✕</button>';
    // 읽거나 누르려는 동안에는 사라지지 않는다.
    for (const name of ['pointerenter', 'focusin']) element.addEventListener(name, stopTimer);
    for (const name of ['pointerleave', 'focusout']) element.addEventListener(name, () => { if (current && !current.busy) startTimer(); });
    root.document.body.append(element);
    return element;
  }
  function stopTimer() { if (timer) root.clearTimeout(timer); timer = null; }
  function startTimer() { stopTimer(); timer = root.setTimeout(dismiss, VISIBLE_MS); }
  const holdsFocus = () => !!bar()?.contains(root.document.activeElement);
  // 초점이 막대에 있었으면 지운 자리 가까이로 돌려준다. 그냥 숨기면 키보드 초점이 화면 맨 위로 돌아간다(v2.8.0).
  function hide(held = holdsFocus()) { stopTimer(); const element = bar(); if (element) element.hidden = true; if (held) T.ModalFocus?.leaveUndoBar(); }

  function settle(job) {
    try { Promise.resolve(job.finalize?.()).catch(error => console.warn('[삭제 정리]', error?.message || error)); }
    catch (error) { console.warn('[삭제 정리]', error?.message || error); }
  }
  // 되돌리지 않기로 한다. 되돌리는 중이면 그대로 둔다.
  function dismiss() {
    const job = current;
    if (!job || job.busy) return false;
    current = null; hide(); settle(job);
    return true;
  }

  function offer({ message, restore, finalize }) {
    const previous = current;
    current = { restore, finalize, at: Date.now(), busy: false };
    if (previous && !previous.busy) settle(previous);
    const element = ensureBar();
    element.hidden = false;
    root.document.getElementById('undo-bar-text').textContent = message;
    root.document.getElementById('undo-bar-action').disabled = false;
    startTimer();
  }

  async function undo() {
    const job = current;
    if (!job || job.busy) return false;
    if (Date.now() - job.at > EXPIRES_MS) { dismiss(); showToast('되돌릴 수 있는 시간이 지났습니다.'); return false; }
    job.busy = true; stopTimer();
    const button = root.document.getElementById('undo-bar-action'), held = holdsFocus();
    button.disabled = true;
    let restored = false;
    // 저장 명령이 false를 돌려줄 때는 그 명령이 까닭을 이미 알렸다.
    try { restored = await job.restore() !== false; }
    catch (error) { console.warn('[되돌리기]', error); showToast(`되돌리지 못했습니다. ${error?.message || ''}`, 5000); }
    job.busy = false;
    if (current !== job) { if (!restored) settle(job); return restored; }
    button.disabled = false;
    if (!restored) { if (held) button.focus({ preventScroll: true }); else startTimer(); return false; }
    current = null; hide(held);
    showToast('되돌렸습니다.');
    return true;
  }

  // ---- 지운 여행의 보조 자료(사진 보관본·임시 일기) 정리 ----
  function pending() {
    try { const value = JSON.parse(root.localStorage.getItem(PENDING_KEY) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
    catch (_) { return {}; }
  }
  function setPending(tripId, at) {
    const next = pending();
    if (at) next[tripId] = at; else delete next[tripId];
    try { if (Object.keys(next).length) root.localStorage.setItem(PENDING_KEY, JSON.stringify(next)); else root.localStorage.removeItem(PENDING_KEY); } catch (_) {}
  }
  async function cleanTrip(tripId) {
    // 같은 ID의 여행이 다시 있으면(되돌리기·복원) 지우지 않는다.
    if (State.trips.some(trip => trip.id === tripId)) { setPending(tripId, 0); return; }
    await JournalOverflowRepository?.deleteTrip(tripId);
    await T.mediaRepository.prune(State.trips, { tripId });
    setPending(tripId, 0);
  }
  /* 여행을 지운 뒤 부른다. index는 지우기 전 목록에서의 자리다. */
  function offerTrip(trip, index, { wasActive = false } = {}) {
    setPending(trip.id, Date.now());
    offer({
      message: `‘${trip.title || '이름 없는 여행'}’ 여행을 삭제했습니다.`,
      restore: async () => {
        const back = current => current.some(item => item.id === trip.id) ? current : [...current.slice(0, index), trip, ...current.slice(index)];
        if (!await commitTripsCommand(back, wasActive ? { activeTripId: trip.id } : {})) return false;
        setPending(trip.id, 0);
        T.HubView.updateFilterDropdowns(); T.HubView.render();
        return true;
      },
      finalize: () => cleanTrip(trip.id).catch(error => {
        console.warn('[Storage] Deleted trip cleanup failed:', error?.message || error);
        showToast('여행은 삭제했지만 남은 사진 정리를 마치지 못했습니다. 다음에 앱을 열 때 다시 정리합니다.', 5000);
      })
    });
  }
  // 앱을 시작할 때: 되돌릴 시간이 지났는데 정리하지 못한 여행을 이어서 정리한다. 여행을 읽지 못한 상태에서는 하지 않는다.
  async function sweep(now = Date.now()) {
    if (State.storageRecovery) return 0;
    let cleaned = 0;
    for (const [tripId, at] of Object.entries(pending())) {
      if (now >= Number(at) && now - Number(at) < SWEEP_AFTER_MS) continue;
      try { await cleanTrip(tripId); cleaned++; } catch (error) { console.warn('[Storage] Deleted trip cleanup postponed:', error?.message || error); }
    }
    return cleaned;
  }

  T.UiActions.define('undoDelete', { undo: () => undo(), dismiss: () => dismiss() });
  T.UndoDelete = Object.freeze({ offer, offerTrip, undo, dismiss, sweep, isOpen: () => !!current });
})(typeof window !== 'undefined' ? window : globalThis);
