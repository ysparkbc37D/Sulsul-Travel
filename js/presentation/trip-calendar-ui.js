/* 일정을 휴대폰 달력에 넣기 (v2.8.6, SulsulTravel.TripCalendarUI). 여행 도구 메뉴와 여행 사본 보내기 창에서 연다.
 * 달력 파일을 만드는 규칙과 시간대는 domain/trip-calendar.js에 있다. 어느 시각으로 넣는지 보여 준 뒤 파일을 만든다.
 * 셸 함수(State·getActiveTrip·openModal·escapeHtml)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-trip-calendar';
  const TYPE = 'text/calendar';
  let tripId = '';

  const currentTrip = () => State.trips.find(trip => trip.id === tripId);
  const feedback = message => { $('calendar-feedback').textContent = message; };
  const fileName = trip => `${String(trip.title || '여행 일정').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || '여행 일정'}.ics`;
  const options = () => ({ zones: $('calendar-zone').value === 'place', untimed: $('calendar-untimed').checked, notes: $('calendar-notes').checked });

  function open() {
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
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="calendar-heading">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="calendar-heading">달력에 넣기</h3><p>${escapeHtml(trip.title || '여행')}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="달력에 넣기 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">
          <p class="ui-text">휴대폰 달력이 읽는 파일(.ics)을 만듭니다. 받은 파일을 열어 달력에 추가하세요. 알림은 달력 앱에서 정한 대로 울립니다.</p>
          <div class="ui-part"><label for="calendar-zone">시각 기준</label>
            <select id="calendar-zone" class="ui-field" data-on-change="tripCalendar.update"><option value="place" selected>여행지 시각으로 맞추기</option><option value="plain">적힌 시각 그대로 (시간대 없음)</option></select>
            <ul id="calendar-zones" class="calendar-zones"></ul></div>
          <div>
            <label class="ui-check"><input id="calendar-untimed" type="checkbox" checked data-on-change="tripCalendar.update"> <span>시각이 없는 일정도 넣기<small id="calendar-untimed-help"></small></span></label>
            <label class="ui-check"><input id="calendar-notes" type="checkbox" data-on-change="tripCalendar.update"> <span>메모·팁도 넣기<small>예약 번호나 방 번호가 적혀 있는지 확인하세요.</small></span></label>
          </div>
          <details class="ui-more"><summary>${T.TravelSpirit.iconHtml('plus')} <span id="calendar-count"></span></summary><ul id="calendar-list" class="calendar-list"></ul></details>
          <p class="ui-note">일정을 고친 뒤 다시 넣으면 달력 앱에 따라 예전 일정이 남을 수 있습니다.</p>
        </div>
        <div class="sheet-sticky-actions"><p id="calendar-feedback" class="sheet-feedback" role="status" aria-live="polite"></p><div class="sheet-row"><button type="button" id="calendar-send" class="companion-button" data-on-click="tripCalendar.send" hidden>다른 앱으로 보내기</button><button type="button" id="calendar-download" class="companion-button companion-primary" data-on-click="tripCalendar.download">달력 파일 내려받기</button></div></div>
      </section>`;
    update();
    openModal(MODAL_ID);
  }

  // 시간대마다 일정이 몇 개인지 적는다. 모르는 일정은 어떻게 들어가는지 함께 알린다.
  function zoneLines(built, useZones) {
    const timed = built.events.filter(event => event.time);
    if (!timed.length) return [];
    if (!useZones) return ['시간대를 적지 않습니다. 넣을 때의 휴대폰 시간대로 읽는 달력도 있으니, 시차가 있는 여행이면 여행지 시각으로 맞추세요.'];
    const groups = new Map();
    for (const event of timed) if (event.zone) groups.set(event.zone, [...(groups.get(event.zone) || []), event]);
    const lines = [...groups].map(([zone, events]) => `${T.TripZone.zoneText(zone, events[0].date)} · 일정 ${events.length}개`);
    if (built.unknown) lines.push(`여행지의 시간대를 몰라 적힌 시각 그대로 넣는 일정 ${built.unknown}개`);
    return lines;
  }
  function update() {
    const trip = currentTrip();
    if (!trip) return;
    const chosen = options(), built = T.TripCalendar.build(trip, chosen);
    $('calendar-zones').innerHTML = zoneLines(built, chosen.zones).map(line => `<li>${escapeHtml(line)}</li>`).join('');
    $('calendar-untimed').disabled = !built.untimed;
    $('calendar-untimed-help').textContent = built.untimed ? `${built.untimed}개를 하루 종일 일정으로 넣습니다.` : '시각이 없는 일정이 없습니다.';
    $('calendar-count').textContent = `넣을 일정 ${built.events.length}개 보기`;
    $('calendar-list').innerHTML = built.events.map(event => `<li><time>${escapeHtml([T.TripText.dateText(event.date), event.time || '하루 종일'].join(' '))}</time> ${escapeHtml(event.title)}</li>`).join('');
    $('calendar-download').disabled = !built.events.length;
    $('calendar-send').hidden = !canSend(built, trip);
    $('calendar-send').disabled = !built.events.length;
    feedback(built.undated ? `날짜가 없는 일정 ${built.undated}개는 뺐습니다. 여행 날짜를 정하면 넣을 수 있습니다.` : built.events.length ? '' : '넣을 일정이 없습니다.');
  }

  const toFile = (built, trip) => new File([built.text], fileName(trip), { type: TYPE });
  function canSend(built, trip) {
    try { return typeof navigator.share === 'function' && navigator.canShare?.({ files: [toFile(built, trip)] }) === true; } catch (_) { return false; }
  }
  function download() {
    const trip = currentTrip();
    if (!trip) return false;
    const built = T.TripCalendar.build(trip, options());
    T.TripShare.download(built.text, fileName(trip), `${TYPE};charset=utf-8`);
    feedback(`일정 ${built.events.length}개를 담은 달력 파일을 만들었습니다. 내려받은 파일을 열어 달력에 추가하세요.`);
    return true;
  }
  async function send() {
    const trip = currentTrip();
    if (!trip) return false;
    try {
      await navigator.share({ files: [toFile(T.TripCalendar.build(trip, options()), trip)] });
      feedback('달력 파일을 보냈습니다.');
      return true;
    } catch (error) {
      return error?.name === 'AbortError' ? false : download();
    }
  }

  T.TripCalendarUI = Object.freeze({ open });
  T.UiActions.define('tripCalendar', { open: () => open(), update: () => update(), download: () => download(), send: () => send() });
})(typeof window !== 'undefined' ? window : globalThis);
