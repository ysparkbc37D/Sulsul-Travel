/* 일정을 글로 보내기 (v2.8.4). 앱을 쓰지 않는 동행도 메신저에서 바로 읽도록 하루 또는 전체 일정을 글로 보낸다.
 * 오늘 화면의 '하루의 흐름'과 여행 사본 보내기 창에서 연다. 글을 만드는 규칙은 SulsulTravel.TripText에 있다.
 * 보낼 글을 그대로 보여 준 뒤 휴대폰 공유 창이나 복사로 보낸다. 메모와 비용은 창을 열 때마다 꺼져 있다.
 * 셸 함수(State·getActiveTrip·openModal·escapeHtml·showToast)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-trip-text';
  const LONG_TEXT = 3000; // 이보다 길면 하루씩 보내는 방법을 알린다
  let tripId = '';

  const currentTrip = () => State.trips.find(trip => trip.id === tripId);
  const feedback = message => { $('trip-text-feedback').textContent = message; };
  const canShare = () => typeof navigator.share === 'function';

  function optionText(day, index) {
    const date = T.TripText.dateText(day.date);
    return [`${Number(day.dayNum) || index + 1}일차`, date, day.city || day.loc].filter(Boolean).join(' · ');
  }
  function open(dayIndex = null) {
    const trip = getActiveTrip();
    if (!trip) return;
    tripId = trip.id;
    let modal = $(MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
      document.body.append(modal);
    }
    const days = trip.days || [], chosen = days[dayIndex] ? dayIndex : null;
    const optionsHtml = days.map((day, index) => `<option value="${Number(index)}" ${index === chosen ? 'selected' : ''}>${escapeHtml(optionText(day, index))}</option>`).join('');
    const sendHtml = canShare() ? '<button type="button" class="companion-button companion-primary" data-on-click="tripText.send">보내기</button>' : '';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="trip-text-heading">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="trip-text-heading">일정을 글로 보내기</h3><p>${escapeHtml(trip.title || '여행')}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="글로 보내기 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">
          <p class="ui-text">앱을 쓰지 않는 동행도 메신저에서 바로 읽을 수 있습니다. 보낸 뒤에 고친 일정은 따라가지 않습니다.</p>
          <div class="ui-part"><label for="trip-text-range">보낼 일정</label>
            <select id="trip-text-range" class="ui-field" data-on-change="tripText.update"><option value="all" ${chosen === null ? 'selected' : ''}>전체 일정 · ${Number(days.length)}일</option>${optionsHtml}</select></div>
          <div>
            <label class="ui-check"><input id="trip-text-memo" type="checkbox" data-on-change="tripText.update"> <span>메모·팁·숙소도 넣기<small id="trip-text-memo-help"></small></span></label>
            <label class="ui-check"><input id="trip-text-cost" type="checkbox" data-on-change="tripText.update"> <span>예상 비용도 넣기<small id="trip-text-cost-help"></small></span></label>
          </div>
          <div class="ui-part"><label for="trip-text-preview">보낼 글</label>
            <textarea id="trip-text-preview" class="ui-field" rows="9" readonly aria-describedby="trip-text-count"></textarea>
            <p id="trip-text-count" class="ui-note"></p></div>
        </div>
        <div class="sheet-sticky-actions"><p id="trip-text-feedback" class="sheet-feedback" role="status" aria-live="polite"></p><div class="sheet-row"><button type="button" class="companion-button ${canShare() ? '' : 'companion-primary'}" data-on-click="tripText.copy">글 복사</button>${sendHtml}</div></div>
      </section>`;
    update();
    openModal(MODAL_ID);
  }

  // 고른 범위와 내용으로 글을 다시 만든다. 넣을 것이 없는 칸은 끄고 이유를 적는다.
  function update() {
    const trip = currentTrip();
    if (!trip) return;
    const range = $('trip-text-range').value, memo = $('trip-text-memo'), cost = $('trip-text-cost');
    const options = { dayIndex: range === 'all' ? null : Number(range) };
    const found = T.TripText.build(trip, options);
    for (const [input, has] of [[memo, found.notes], [cost, found.costs]]) { input.disabled = !has; if (!has) input.checked = false; }
    $('trip-text-memo-help').textContent = found.notes ? '예약 번호나 방 번호가 적혀 있는지 아래 글에서 확인하세요.' : '적어 둔 메모가 없습니다.';
    $('trip-text-cost-help').textContent = found.costs ? '' : '적어 둔 비용이 없습니다.';
    const { text, spots, left } = T.TripText.build(trip, { ...options, memo: memo.checked, cost: cost.checked });
    $('trip-text-preview').value = text;
    $('trip-text-count').textContent = [`일정 ${spots}개, ${text.length.toLocaleString()}자입니다.`,
      left ? `취소하거나 보류한 일정 ${left}개는 뺐습니다.` : '',
      text.length > LONG_TEXT ? '글이 깁니다. 메신저에서 접히거나 나뉠 수 있으니 하루씩 보내 보세요.' : ''].filter(Boolean).join(' ');
    feedback('');
  }

  async function copy() {
    const preview = $('trip-text-preview');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('복사 기능 없음');
      await navigator.clipboard.writeText(preview.value);
      feedback('글을 복사했습니다. 메신저에 붙여 넣으세요.');
      showToast('일정 글을 복사했습니다.');
      return true;
    } catch (_) {
      // 권한이 막혔거나 복사 기능이 없는 브라우저. 글을 골라 두어 바로 복사할 수 있게 한다.
      preview.focus();
      preview.setSelectionRange(0, preview.value.length);
      feedback('자동 복사가 막혔습니다. 골라 둔 글을 길게 누르거나 Ctrl+C로 복사하세요.');
      return false;
    }
  }
  async function send() {
    if (!canShare()) return copy();
    try {
      await navigator.share({ text: $('trip-text-preview').value });
      feedback('공유 창으로 일정을 보냈습니다.');
      return true;
    } catch (error) {
      if (error?.name === 'AbortError') return false;
      return copy();
    }
  }

  T.TripTextUI = Object.freeze({ open });
  T.UiActions.define('tripText', {
    open: element => open(element.dataset.day === undefined ? null : Number(element.dataset.day)),
    update: () => update(),
    copy: () => copy(),
    send: () => send()
  });
})(typeof window !== 'undefined' ? window : globalThis);
