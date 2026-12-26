/* 여러 줄 붙여넣기 (v2.8.6, SulsulTravel.ItineraryPasteUI). 블로그·메모·표에서 복사한 일정을 날짜별로 나눠 확인한 뒤 한 번에 넣는다.
 * 세부 일정의 '여러 줄 붙여넣기', 빈 큰 계획, '새 일정 추가' 창에서 연다. 나누는 규칙은 domain/itinerary-lines.js에 있다.
 * 글은 이 기기 안에서만 읽는다. 넣기 전에는 여행을 바꾸지 않고, 넣은 뒤에는 한 번에 되돌릴 수 있다.
 * 셸 함수(getActiveTrip·requireSharedPlanEdit·commitLiveSchedule·openModal·closeModal·escapeHtml·showToast)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-itinerary-paste';
  const TIME_HELP = '시각은 비워 두거나 09:30, 09:30~10:00, +1일 00:30처럼 적어 주세요.';
  const REVERSED_HELP = '끝 시각이 시작 시각과 같거나 빨라요. 다음 날까지라면 끝에 +1일을 붙여 주세요.';
  let tripId = '', text = '', startDay = 0, groups = null, skipped = [], more = 0, saving = false;

  const currentTrip = () => { const trip = getActiveTrip(); return trip?.id === tripId ? trip : null; };
  const settle = (trip, group, entry) => T.LiveItinerary.settleTime(entry.time, { crosses: T.TripZone.crosses(trip, trip.days.find(day => day.id === group.dayId), { title: entry.title }) });
  const total = () => (groups || []).reduce((sum, group) => sum + group.entries.length, 0);
  const position = element => ({ group: groups?.[Number(element.dataset.group)], index: Number(element.dataset.entry) });

  function dayLabel(day, index) {
    return [`${Number(day.dayNum) || index + 1}일차`, T.TripText.dateText(day.date), day.city || day.loc].filter(Boolean).join(' · ');
  }
  function dayOptionsHtml(days, selectedId) {
    return days.map((day, index) => `<option value="${escapeHtml(day.id)}" ${day.id === selectedId ? 'selected' : ''}>${escapeHtml(dayLabel(day, index))}</option>`).join('');
  }

  function writeHtml(trip) {
    return `<div class="sheet-scroll-body ui-stack">
          <p class="ui-text">블로그나 메모에서 복사한 일정을 붙여넣으세요. 날짜와 시각을 찾아 나눠 드리고, 확인한 뒤에 넣습니다. 글은 이 기기 안에서만 읽습니다.</p>
          <div class="ui-part"><label for="paste-text">붙여넣을 글</label>
            <textarea id="paste-text" class="ui-field" rows="9" maxlength="40000" placeholder="1일차&#10;09:00 사그라다 파밀리아&#10;오후 1시 점심 라 보케리아&#10;&#10;8월 2일&#10;10:30 몬세라트" data-on-input="itineraryPaste.write">${escapeHtml(text)}</textarea></div>
          <div class="ui-part"><label for="paste-day">날짜가 적히지 않은 줄을 넣을 날</label>
            <select id="paste-day" class="ui-field" data-on-change="itineraryPaste.startDay">${dayOptionsHtml(trip.days, trip.days[startDay]?.id)}</select></div>
        </div>
        <div class="sheet-sticky-actions sheet-pair"><p id="paste-feedback" class="sheet-feedback" role="alert"></p><button type="button" class="companion-button" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}">취소</button><button type="button" class="companion-button companion-primary" data-on-click="itineraryPaste.split">나누어 보기</button></div>`;
  }

  const sameName = value => String(value || '').replace(/\s+/g, '').toLowerCase();
  function entryHtml(trip, group, groupIndex, entry, index) {
    const day = trip.days.find(item => item.id === group.dayId);
    const already = day?.spots?.some(spot => T.LiveItinerary.active(spot) && sameName(spot.title) === sameName(entry.title));
    const atHtml = `data-group="${Number(groupIndex)}" data-entry="${Number(index)}"`;
    const hints = [entry.guessed ? '오전·오후가 적혀 있지 않아 짐작한 시각입니다.' : '', entry.reversed ? '끝 시각이 시작보다 빨라 시작 시각만 남겼습니다.' : '', already ? '이날 같은 이름의 일정이 이미 있습니다.' : ''].filter(Boolean);
    const nameHtml = escapeHtml(entry.title || '이름 없는 일정');
    return `<li class="paste-entry">
        <input type="text" class="ui-field paste-time" value="${escapeHtml(entry.time)}" placeholder="시각 미정" maxlength="30" autocomplete="off" aria-label="${nameHtml} 시각" ${atHtml} data-on-input="itineraryPaste.time">
        <input type="text" class="ui-field paste-title" value="${escapeHtml(entry.title)}" maxlength="200" autocomplete="off" aria-label="일정 이름" ${atHtml} data-on-input="itineraryPaste.title">
        <button type="button" class="ui-icon-btn paste-drop" aria-label="${nameHtml} 빼기" ${atHtml} data-on-click="itineraryPaste.drop">${iconHtml('close')}</button>
        ${entry.memo ? `<p class="paste-memo">메모: ${escapeHtml(entry.memo)}</p>` : ''}
        ${hints.length ? `<p class="paste-hint">${escapeHtml(hints.join(' '))}</p>` : ''}
        ${index && !entry.time ? `<button type="button" class="ui-btn paste-merge" ${atHtml} data-on-click="itineraryPaste.merge">앞 일정의 메모로 옮기기</button>` : ''}
      </li>`;
  }
  function reviewHtml(trip) {
    const sectionsHtml = groups.map((group, groupIndex) => {
      const entriesHtml = group.entries.map((entry, index) => entryHtml(trip, group, groupIndex, entry, index)).join('');
      return `<section class="paste-group ${group.dayId ? '' : 'is-unset'}" aria-label="${escapeHtml(group.label || '날짜 없는 줄')}">
        <label for="paste-group-${Number(groupIndex)}">${escapeHtml(!group.label ? '날짜가 없는 줄을 넣을 날' : `‘${group.label}’ 줄을 넣을 날${group.unknown ? '. 이 여행에 없는 날이라 직접 골라야 합니다.' : ''}`)}</label>
        <select id="paste-group-${Number(groupIndex)}" class="ui-field" data-group="${Number(groupIndex)}" data-on-change="itineraryPaste.day">${group.dayId ? '' : '<option value="" selected>날을 골라 주세요</option>'}${dayOptionsHtml(trip.days, group.dayId)}</select>
        <ul>${entriesHtml}</ul>
      </section>`;
    }).join('');
    const skippedHtml = skipped.length ? `<details class="ui-more"><summary>${iconHtml('plus')} 넣지 않는 줄 ${Number(skipped.length)}개 보기</summary><ul class="paste-skipped">${skipped.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul></details>` : '';
    const count = total();
    return `<div class="sheet-scroll-body ui-stack">
          <p id="paste-summary" class="ui-text" tabindex="-1">일정 ${Number(count)}개를 찾았습니다. 틀린 곳은 여기서 고치세요. 아직 넣지 않았습니다.${more ? ` 한 번에 ${Number(T.ItineraryLines.MAX_ENTRIES)}개까지 넣을 수 있어 뒤의 ${Number(more)}개는 뺐습니다.` : ''}</p>
          ${sectionsHtml || '<p class="ui-text">넣을 일정이 남아 있지 않습니다. 글 고치기를 눌러 다시 나눠 보세요.</p>'}
          ${skippedHtml}
        </div>
        <div class="sheet-sticky-actions sheet-pair"><p id="paste-feedback" class="sheet-feedback" role="alert"></p><button type="button" class="companion-button" data-on-click="itineraryPaste.back">글 고치기</button><button type="button" id="paste-save" class="companion-button companion-primary" data-on-click="itineraryPaste.save" ${count ? '' : 'disabled'}>일정 ${Number(count)}개 넣기</button></div>`;
  }

  function render() {
    const trip = currentTrip();
    if (!trip) return;
    $(MODAL_ID).innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="paste-heading">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="paste-heading">여러 줄 붙여넣기</h3><p>${escapeHtml(trip.title || '여행')}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="여러 줄 붙여넣기 닫기">${iconHtml('close')}</button></div>
        ${groups ? reviewHtml(trip) : writeHtml(trip)}
      </section>`;
  }
  const feedback = (message, field) => { $('paste-feedback').textContent = message; field?.focus(); return false; };

  function open(dayIndex = null) {
    const trip = getActiveTrip();
    if (!trip || !requireSharedPlanEdit()) return false;
    if (!trip.days?.length) { showToast('날짜가 있는 여행을 먼저 만들어 주세요.'); return false; }
    const today = T.TripAdapter.resolveTripStage(trip) === 'ongoing' ? T.TripAdapter.resolveTodayDayIndex(trip) : 0;
    tripId = trip.id; text = ''; groups = null; skipped = []; more = 0;
    startDay = trip.days[dayIndex] ? dayIndex : trip.days[today] ? today : 0;
    if (!$(MODAL_ID)) {
      const modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
      document.body.append(modal);
    }
    render();
    openModal(MODAL_ID);
    return true;
  }

  function split() {
    const trip = currentTrip();
    if (!trip) return feedback('다른 여행으로 이동했습니다. 창을 닫고 다시 열어 주세요.');
    if (!text.trim()) return feedback('붙여넣은 글이 없습니다.', $('paste-text'));
    const found = T.ItineraryLines.parse(text, { days: trip.days, dayIndex: startDay });
    if (!found.count) return feedback('일정으로 읽을 줄을 찾지 못했습니다. 한 줄에 한 곳씩 적어 주세요.', $('paste-text'));
    groups = found.groups.map(group => ({ label: group.label, unknown: group.dayIndex === null, dayId: group.dayIndex === null ? '' : trip.days[group.dayIndex].id, entries: group.entries }));
    skipped = found.skipped;
    more = found.more;
    render();
    $('paste-summary').focus({ preventScroll: true });
    return true;
  }
  function back() {
    groups = null;
    render();
    $('paste-text').focus();
  }
  // 줄을 빼거나 합친 뒤에는 바로 뒤 줄에 초점을 둔다. 남은 줄이 없으면 요약에 둔다.
  function redraw(groupIndex, index) {
    groups = groups.filter(group => group.entries.length);
    const scroller = () => document.querySelector(`#${MODAL_ID} .sheet-scroll-body`);
    const top = scroller().scrollTop;
    render();
    scroller().scrollTop = top;
    const next = document.querySelector(`#${MODAL_ID} .paste-title[data-group="${Number(groupIndex)}"][data-entry="${Number(index)}"]`) || $('paste-summary');
    next.focus({ preventScroll: next.id !== 'paste-summary' });
  }
  function drop(element) {
    const { group, index } = position(element);
    group.entries.splice(index, 1);
    redraw(element.dataset.group, Math.min(index, group.entries.length - 1));
  }
  function merge(element) {
    const { group, index } = position(element), entry = group.entries[index], target = group.entries[index - 1];
    target.memo = [target.memo, entry.title, entry.memo].filter(Boolean).join('\n');
    group.entries.splice(index, 1);
    redraw(element.dataset.group, index - 1);
  }

  async function save() {
    if (saving) return false;
    const trip = currentTrip(), modal = $(MODAL_ID);
    if (!trip) return feedback('다른 여행으로 이동했습니다. 창을 닫고 다시 열어 주세요.');
    if (!requireSharedPlanEdit()) return false;
    modal.querySelectorAll('[aria-invalid]').forEach(element => element.removeAttribute('aria-invalid'));
    const stop = (selector, message) => { const field = modal.querySelector(selector); field.setAttribute('aria-invalid', 'true'); return feedback(message, field); };
    for (const [groupIndex, group] of groups.entries()) {
      if (!trip.days.some(day => day.id === group.dayId)) return stop(`#paste-group-${groupIndex}`, '넣을 날을 고르지 않은 묶음이 있습니다.');
      for (const [index, entry] of group.entries.entries()) {
        const at = `[data-group="${groupIndex}"][data-entry="${index}"]`;
        if (!entry.title.trim()) return stop(`.paste-title${at}`, '이름이 빈 일정이 있습니다. 이름을 적거나 빼 주세요.');
        if (!T.LiveItinerary.validTime(entry.time, { allowEmpty: true })) return stop(`.paste-time${at}`, TIME_HELP);
        // 일정 편집 창과 같은 규칙으로 본다. 밤을 넘기는 시각에는 +1일을 붙이고 앞뒤가 바뀐 시각만 알린다(v2.9.5).
        if (settle(trip, group, entry).reversed) return stop(`.paste-time${at}`, REVERSED_HELP);
      }
    }
    const count = total(), ids = new Set();
    const makeId = () => { const id = `spot_${root.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${ids.size}`}`; ids.add(id); return id; };
    const ready = groups.map(group => ({ dayId: group.dayId, entries: group.entries.map(entry => ({ ...entry, title: entry.title.trim(), time: settle(trip, group, entry).time, icon: T.SavedMarks.forCategory(entry.cat) })) }));
    T.PlanTimeline.expand(ready.map(group => group.dayId));
    saving = true;
    $('paste-save').disabled = true;
    try {
      if (!await commitLiveSchedule({ ...T.ItineraryLines.toCommand(ready, makeId), tripId }, trip.revision, '')) return feedback('넣지 못했습니다. 붙여넣은 글은 그대로 있습니다. 다시 눌러 주세요.');
    } finally {
      saving = false;
      if ($('paste-save')) $('paste-save').disabled = false;
    }
    const eventId = State.lastLiveScheduleChange.eventId, savedId = tripId;
    const overlaps = getActiveTrip().days.reduce((sum, day) => sum + [...T.ScheduleOverlap.find(day).keys()].filter(id => ids.has(id)).length, 0);
    closeModal(MODAL_ID, true);
    T.UndoDelete.offer({
      message: `일정 ${count}개를 넣었습니다.${overlaps ? ` 시간이 겹치는 일정이 ${overlaps}개 있습니다.` : ''}`,
      restore: () => commitLiveSchedule({ type: 'undo', tripId: savedId, eventId }, undefined, '')
    });
    return true;
  }

  T.ModalRules.define(MODAL_ID, {
    busy: () => saving && '일정을 넣는 중입니다.',
    dirty: () => Boolean(text.trim()),
    onClosed: () => { text = ''; groups = null; }
  });
  T.ItineraryPasteUI = Object.freeze({ open });
  T.UiActions.define('itineraryPaste', {
    open: element => open(element.dataset.day === undefined ? null : Number(element.dataset.day)),
    // '새 일정 추가' 창에서 넘어온다. 고른 날을 이어받는다. 적던 글이 있으면 그 창이 먼저 묻는다.
    fromSpotForm: () => { closeModal('modal-spot'); if ($('modal-spot').classList.contains('sheet-closed')) open(Number($('spot-form-day').value)); },
    write: element => { text = element.value; },
    startDay: element => { startDay = element.selectedIndex; },
    split: () => split(),
    back: () => back(),
    day: element => { groups[Number(element.dataset.group)].dayId = element.value; redraw(element.dataset.group, -1); $(element.id)?.focus(); },
    time: element => { const { group, index } = position(element); group.entries[index].time = element.value; },
    title: element => { const { group, index } = position(element); group.entries[index].title = element.value; },
    drop: element => drop(element),
    merge: element => merge(element),
    save: () => save()
  });
})(typeof window !== 'undefined' ? window : globalThis);
