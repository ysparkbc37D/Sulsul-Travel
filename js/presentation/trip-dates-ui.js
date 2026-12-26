/* 여행 기간과 하루 날짜를 맞추는 화면 (v2.8.3, SulsulTravel.TripDatesUI). 계산은 domain/trip-dates.js가 한다.
 *   decide(trip, settings)  기간을 바꾸기 전에 부른다. {delta, keep}을 돌려주고, 사용자가 닫으면 null을 돌려준다.
 *                           기간 길이가 같고 남긴 기록이 없으면 묻지 않고 옮긴다. 기록이 있거나 옮길지 분명하지 않으면 묻는다.
 *   apply(target, decision) 저장 명령 안에서 하루 날짜를 옮긴다.
 *   offerUndo(tripId, saved, decision)  옮긴 직후 되돌리기를 보인다.
 *   noticeHtml(trip)        이미 어긋난 여행에 보이는 안내. 저절로 고치지 않고 어느 쪽에 맞출지 묻는다.
 * 셸 함수(State·getActiveTrip·openModal·closeModal·commitTrip·requireSharedPlanEdit·renderActiveTripWorkspace)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const MODAL_ID = 'modal-trip-dates';
  let pending = null;

  // 같은 해면 '9.10–9.13', 해가 다르면 연도까지 적는다.
  function rangeText(first, last) {
    const year = date => date.slice(0, 4);
    const short = date => `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`;
    if (first === last) return short(first);
    return year(first) === year(last) ? `${short(first)}–${short(last)}` : `${year(first)}.${short(first)}–${year(last)}.${short(last)}`;
  }
  function recordCounts(trip) {
    return { records: T.TravelRecords.summary(trip).count, money: (trip.expenses || []).length + (trip.exchanges || []).length };
  }
  function keptText({ records, money }) {
    const parts = [records ? `기록 ${records}개` : '', money ? `지출·환전 ${money}건` : ''].filter(Boolean);
    return parts.length ? `남긴 ${parts.join('와 ')}의 날짜는 바꾸지 않습니다.` : '';
  }

  function settle(answer) {
    const resolve = pending;
    pending = null;
    resolve?.(answer);
  }
  function ask(trip, plan) {
    settle(null);
    let modal = root.document.getElementById(MODAL_ID);
    if (!modal) {
      modal = root.document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
    }
    // 초안 편집 창 위에 떠야 하므로 열 때마다 맨 뒤로 옮긴다.
    root.document.body.append(modal);
    const lines = [
      `하루 일정 ${plan.count}일: ${rangeText(plan.from.first, plan.from.last)} → ${rangeText(plan.to.first, plan.to.last)}`,
      keptText(recordCounts(trip)),
      plan.over ? `새 기간보다 ${plan.over}일 깁니다. 넘는 날의 일정도 지우지 않습니다.` : ''
    ].filter(Boolean);
    const linesHtml = lines.map(line => `<p class="ui-text">${escapeHtml(line)}</p>`).join('');
    const keepHintHtml = plan.keepsMismatch ? '<p class="ui-note">그대로 두면 여행 중 오늘 탭이 다른 날의 일정을 보여 줄 수 있어요.</p>' : '';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="trip-dates-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="trip-dates-title">하루 일정도 함께 옮길까요?</h3><p>여행 기간 ${escapeHtml(rangeText(plan.start, plan.end))}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="돌아가기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">${linesHtml}${keepHintHtml}</div>
        <div class="sheet-sticky-actions sheet-column"><button type="button" id="trip-dates-move" class="companion-button companion-primary" data-on-click="tripDates.answerMove">하루 일정도 옮기기</button><button type="button" id="trip-dates-keep" class="companion-button" data-on-click="tripDates.answerKeep">하루 날짜는 그대로 두기</button></div>
      </section>`;
    return new Promise(resolve => { pending = resolve; openModal(MODAL_ID); });
  }
  function answer(value) {
    settle(value);
    closeModal(MODAL_ID, true);
  }

  async function decide(trip, settings) {
    const plan = T.TripDates.moveFor(trip, settings);
    if (!plan) return { delta: 0, keep: false };
    const counts = recordCounts(trip);
    if (plan.certain && !counts.records && !counts.money) return { delta: plan.delta, keep: false, plan };
    const choice = await ask(trip, plan);
    if (!choice) return null;
    return choice === 'move' ? { delta: plan.delta, keep: false, plan } : { delta: 0, keep: true };
  }

  function apply(target, decision) {
    T.TripDates.move(target, decision.delta);
    const left = decision.keep ? T.TripDates.mismatch(target) : null;
    if (left) target.dateMismatchKept = left.signature; else delete target.dateMismatchKept;
  }

  function offerUndo(tripId, saved, message) {
    T.UndoDelete.offer({ message, restore: async () => {
      if (!await commitTrip(tripId, target => { T.TripDates.restore(target, saved); })) return false;
      refresh(tripId);
      return true;
    } });
  }
  // 하루 날짜를 옮겼으면 알리고 되돌리기를 보인다. 옮기지 않았으면 false.
  // 바로 이어서 초안을 만들 때는 undo를 끈다. 만드는 중에 되돌리면 여행이 바뀌어 초안이 버려진다.
  function announce(tripId, saved, decision, { undo = true } = {}) {
    if (!decision.delta) return false;
    const { to, count, over } = decision.plan;
    const message = `하루 일정 ${count}일도 함께 옮겼습니다 (${rangeText(to.first, to.last)}).`, overText = over ? `여행 기간보다 일정이 ${over}일 깁니다. 넘는 날의 일정은 지우지 않았습니다.` : '';
    if (undo) offerUndo(tripId, saved, message);
    if (!undo || over) showToast([undo ? '' : message, overText].filter(Boolean).join(' '), 6000);
    return true;
  }
  function refresh(tripId) {
    if (State.activeTripId === tripId) renderActiveTripWorkspace();
    T.HubView.render();
  }

  function noticeHtml(trip) {
    const found = T.TripDates.mismatch(trip);
    if (!found || T.TripDates.isKept(trip, found)) return '';
    const periodHtml = escapeHtml(rangeText(found.start, found.end)), daysHtml = escapeHtml(rangeText(found.first, found.last));
    return `<section class="trip-dates-notice" aria-label="여행 날짜 확인">
      <p><strong>여행 기간과 하루 날짜가 달라요</strong><br>여행 기간은 ${periodHtml}, 하루 일정은 ${daysHtml}입니다. 기록과 지출의 날짜는 바꾸지 않아요.</p>
      <div><button type="button" class="companion-button" data-on-click="tripDates.alignDays">하루 일정을 ${escapeHtml(rangeText(found.start, found.start))}에 맞추기</button>
      <button type="button" class="companion-button" data-on-click="tripDates.alignPeriod">여행 기간을 ${daysHtml}에 맞추기</button>
      <button type="button" class="companion-button" data-on-click="tripDates.keep">그대로 두기</button></div>
    </section>`;
  }

  async function settleMismatch(change, message) {
    const trip = getActiveTrip(), found = trip && T.TripDates.mismatch(trip);
    if (!found || !requireSharedPlanEdit()) return false;
    const saved = T.TripDates.capture(trip);
    if (!await commitTrip(trip.id, target => {
      const now = T.TripDates.mismatch(target);
      if (now) change(target, now);
    })) return false;
    refresh(trip.id);
    offerUndo(trip.id, saved, message(found));
    return true;
  }
  const alignDays = () => settleMismatch((target, now) => {
    T.TripDates.move(target, T.TripDates.daysBetween(now.first, now.start));
    delete target.dateMismatchKept;
  }, found => `하루 일정을 여행 기간에 맞췄습니다 (${rangeText(found.start, T.TripDates.addDays(found.last, T.TripDates.daysBetween(found.first, found.start)))}).`);
  const alignPeriod = () => settleMismatch(target => {
    Object.assign(target, T.TripDates.periodOfDays(target));
    delete target.dateMismatchKept;
  }, found => `여행 기간을 하루 일정에 맞췄습니다 (${rangeText(found.first, found.last)}).`);
  const keep = () => settleMismatch((target, now) => { target.dateMismatchKept = now.signature; }, () => '날짜를 그대로 두었습니다.');

  T.ModalRules.define(MODAL_ID, { onClosed: () => settle(null) });
  T.UiActions.define('tripDates', {
    answerMove: () => answer('move'),
    answerKeep: () => answer('keep'),
    alignDays: () => alignDays(),
    alignPeriod: () => alignPeriod(),
    keep: () => keep()
  });
  T.TripDatesUI = Object.freeze({ decide, apply, announce, noticeHtml, rangeText });
})(typeof window !== 'undefined' ? window : globalThis);
