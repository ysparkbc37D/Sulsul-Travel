/* 여행과 에세이를 잇는 화면 (v2.8.5, SulsulTravel.TripEssays).
 * - 기록 탭의 '에세이로 옮겨 쓰기'와 에세이 편집기의 '여행 기록에서 담기'에서 순간·일정 기록·하루 회고와 사진을 고르는 창을 연다.
 *   무엇을 어떤 순서로 엮는지는 SulsulTravel.EssaySource에 있다. 원래 기록은 고치지 않고 사진은 사본을 만든다.
 * - 기록 탭 위쪽에 '이 여행의 에세이' 목록을 둔다. 에세이가 없으면 보이지 않는다.
 * 셸 함수(State·getActiveTrip·openModal·closeModal·escapeHtml·showToast)와 다른 화면 파일은 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-essay-source';
  const COPY_LENGTH = 240000; // 이보다 긴(약 180KB) 사진만 다시 줄인다. 기록 사진은 대개 이미 줄여 둔 것이다.
  let view = null; // {trip, groups, texts, photos, open, labels, append, room, bodyLength, busy}

  // ── 1. 기록 탭의 '이 여행의 에세이' ──
  // 저장소의 문서를 그대로 받으므로 고치지 않는다. 날짜 순서다.
  function list(tripId) {
    return T.EssayStore.read(state => state.essays.filter(essay => essay.tripId === tripId && essay.isSample !== true))
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }
  function rowHtml(essay) {
    const photoHtml = essay.photos?.[0] ? `<img src="${escapeHtml(essay.photos[0])}" alt="" loading="lazy">` : `<span class="journal-trip-essay-icon">${iconHtml('pencil')}</span>`;
    const about = [essay.date, essay.oneLine && essay.oneLine !== essay.title ? essay.oneLine : ''].filter(Boolean).join(' · ');
    return `<li><button type="button" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(essay.id)}">${photoHtml}<span><strong>${escapeHtml(essay.title)}</strong><small>${escapeHtml(about)}</small></span></button></li>`;
  }
  function render() {
    const box = $('journal-trip-essays'), trip = getActiveTrip();
    if (!box) return;
    const essays = trip ? list(trip.id).reverse() : [];
    const open = box.dataset.tripId === trip?.id && !!box.querySelector('details')?.open;
    box.dataset.tripId = trip?.id || '';
    box.hidden = !essays.length;
    box.innerHTML = essays.length ? `<details ${open ? 'open' : ''}><summary><span>이 여행의 에세이 ${Number(essays.length)}편</span><small>${escapeHtml(essays[0].title)}</small></summary>
      <ul>${essays.map(rowHtml).join('')}</ul>
      <button type="button" class="companion-button" data-on-click="essay.openNew" data-trip-id="${escapeHtml(trip.id)}">새 에세이 쓰기</button></details>` : '';
  }
  // 에세이를 저장하거나 지운 뒤. 쓰고 있는 하루 회고를 건드리지 않도록 목록과 내보내기 칸만 다시 그린다.
  function refresh() {
    render();
    T.JournalTab?.mountStoryTools?.();
  }

  // ── 2. 담을 기록 고르기 ──
  const maxPhotos = () => T.TravelEssays.MAX_PHOTOS;
  const feedback = message => { const box = $('essay-source-feedback'); if (box) box.textContent = message; };
  // 다른 곳의 사진 주소는 사본을 만들 수 없어 고르지 못한다. 자주 부르므로 앞부분만 보고, 사진 전체는 옮길 때 확인한다.
  const copyable = item => Array.from({ length: item.photoCount }, (_, index) => index).filter(index => /^data:image\/(?:jpeg|png|webp);base64,/.test(item.entry.photos?.[index]));

  function unsavedReflections(trip) {
    const drafts = {};
    (trip.days || []).forEach((day, index) => {
      const text = State.journalTextDrafts?.[T.TripAdapter.journalDraftKey(trip, index)];
      if (typeof text === 'string') drafts[index] = text;
    });
    return drafts;
  }
  // 사진 자리가 모자라 고르지 못한 장수를 돌려준다.
  function choose(group, on) {
    let left = 0;
    for (const item of group.items) {
      if (item.text) view.texts[on ? 'add' : 'delete'](item.id);
      for (const index of copyable(item)) {
        const key = T.EssaySource.photoKey(item, index);
        if (!on) view.photos.delete(key); else if (view.photos.has(key) || view.photos.size < view.room) view.photos.add(key); else left += 1;
      }
    }
    return left;
  }
  const leftText = left => left ? `에세이 사진은 ${maxPhotos()}장까지라 이날 사진 ${left}장은 고르지 않았습니다. 다른 사진을 빼면 고를 수 있습니다.` : '';
  const groupChosen = group => group.items.some(item => view.texts.has(item.id) || copyable(item).some(index => view.photos.has(T.EssaySource.photoKey(item, index))));

  // 기록 탭에서 새 에세이를 쓴다. 옮길 기록이 하나뿐이면 묻지 않고 바로 옮긴다.
  function start() {
    const trip = getActiveTrip();
    if (!trip) return false;
    const groups = T.EssaySource.groups(trip, { drafts: unsavedReflections(trip) }), items = groups.flatMap(group => group.items);
    const dayIndex = Number.isInteger(State.activeJournalDay) ? State.activeJournalDay : 0;
    if (!items.length) return startBlank(trip, dayIndex);
    view = { trip, groups, texts: new Set(), photos: new Set(), open: new Set(), labels: true, append: false, room: maxPhotos(), bodyLength: 0, dayIndex, busy: false };
    const today = groups.find(group => group.dayIndex === dayIndex);
    let left = 0;
    if (today) { left = choose(today, true); view.open.add(today.key); }
    if (items.length === 1 && today && copyable(items[0]).length <= view.room) return apply();
    show();
    if (left) feedback(leftText(left));
    return true;
  }
  function startBlank(trip, dayIndex) {
    const day = trip.days?.[dayIndex];
    T.EssayEditorUI.open({ draft: T.TravelEssays.buildDraftFromJournal({ trip, day: day ? { ...day, title: T.TripText.dayTitle(day) } : null }) });
    return true;
  }
  // 쓰고 있는 에세이에 더 담는다. 무엇을 담을지는 비워 두고, 에세이 날짜의 기록을 펼쳐 보인다.
  function openAppend({ tripId, date = '', photoCount = 0, bodyLength = 0 }) {
    const trip = State.trips.find(item => item.id === tripId);
    if (!trip) return false;
    const groups = T.EssaySource.groups(trip, { drafts: unsavedReflections(trip) });
    if (!groups.length) { showToast('이 여행에는 아직 옮길 기록이 없습니다.'); return false; }
    const near = groups.find(group => group.date === date) || (groups.length === 1 ? groups[0] : null);
    view = { trip, groups, texts: new Set(), photos: new Set(), open: new Set(near ? [near.key] : []), labels: true, append: true, room: maxPhotos() - photoCount, bodyLength, dayIndex: near?.dayIndex ?? -1, busy: false };
    return show();
  }

  function itemHtml(group, item, groupAt, itemAt) {
    const label = [item.time, item.place].filter(Boolean).join(' ') || item.kindLabel, photos = copyable(item), left = item.photoCount - photos.length;
    const textHtml = item.text
      ? `<label class="essay-source-text"><input type="checkbox" data-on-change="tripEssays.pickText" data-group="${Number(groupAt)}" data-item="${Number(itemAt)}" ${view.texts.has(item.id) ? 'checked' : ''}><span><strong>${escapeHtml(label)}</strong>${label === item.kindLabel ? '' : `<small>${escapeHtml(item.kindLabel)}</small>`}<span>${escapeHtml(item.text)}</span></span></label>`
      : `<p class="essay-source-only"><strong>${escapeHtml(label)}</strong> · 사진만 남긴 기록</p>`;
    const photosHtml = photos.length ? `<div class="essay-source-photos">${photos.map(index => `<label><input type="checkbox" data-on-change="tripEssays.pickPhoto" data-group="${Number(groupAt)}" data-item="${Number(itemAt)}" data-photo="${Number(index)}" aria-label="${escapeHtml(label)} 사진 ${Number(index + 1)}" ${view.photos.has(T.EssaySource.photoKey(item, index)) ? 'checked' : ''}><img src="${escapeHtml(T.MediaRepository.photoSource(item.entry, index, { thumbnail: true }))}" alt="" loading="lazy"></label>`).join('')}</div>` : '';
    const leftHtml = left > 0 ? `<p class="essay-source-only">사진 ${Number(left)}장은 이 기기에 원본이 없어 옮길 수 없습니다.</p>` : '';
    return `<li>${textHtml}${photosHtml}${leftHtml}</li>`;
  }
  function groupBodyHtml(group, groupAt) {
    const itemsHtml = group.items.map((item, itemAt) => itemHtml(group, item, groupAt, itemAt)).join('');
    return `<button type="button" class="companion-button" data-on-click="tripEssays.toggleAll" data-group="${Number(groupAt)}">${groupChosen(group) ? '이날 모두 빼기' : '이날 모두 고르기'}</button><ul>${itemsHtml}</ul>`;
  }
  const countText = group => {
    const texts = group.items.filter(item => item.text).length, photos = group.items.reduce((sum, item) => sum + copyable(item).length, 0);
    return [texts ? `글 ${texts}개` : '', photos ? `사진 ${photos}장` : ''].filter(Boolean).join(' · ');
  };
  function show() {
    let modal = $(MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
      document.body.append(modal);
    }
    const { trip, groups, append } = view;
    const today = append || groups.some(group => group.dayIndex === view.dayIndex);
    const daysHtml = groups.map((group, groupAt) => {
      const open = view.open.has(group.key);
      return `<section class="essay-source-day"><h4><button type="button" data-on-click="tripEssays.toggleDay" data-group="${Number(groupAt)}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="essay-source-day-${Number(groupAt)}"><span>${escapeHtml(group.heading)}</span><small>${escapeHtml(countText(group))}</small></button></h4><div id="essay-source-day-${Number(groupAt)}" ${open ? '' : 'hidden'}>${open ? groupBodyHtml(group, groupAt) : ''}</div></section>`;
    }).join('');
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="essay-source-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="essay-source-title">에세이에 담을 기록 고르기</h3><p>${escapeHtml(trip.title || '여행')}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="기록 고르기 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body essay-source-body">
          <p>고른 글과 사진을 시간 순서로 옮깁니다. 원래 기록은 그대로 남습니다.</p>
          ${today ? '' : '<p>이날은 옮길 기록이 없습니다. 다른 날의 기록을 고르거나 빈 글로 시작하세요.</p>'}
          <label class="ui-check"><input type="checkbox" data-on-change="tripEssays.setLabels" checked><span>글 앞에 시각과 장소도 적기</span></label>
          ${daysHtml}
        </div>
        <div class="sheet-sticky-actions">
          <p id="essay-source-count" class="sheet-feedback" role="status" aria-live="polite"></p>
          <p id="essay-source-feedback" class="sheet-feedback" role="status" aria-live="polite"></p>
          <div class="sheet-row">${append ? '' : '<button type="button" class="companion-button" data-on-click="tripEssays.blank">빈 글로 시작</button>'}<button type="button" id="essay-source-apply" class="companion-button companion-primary" data-on-click="tripEssays.apply">에세이에 담기</button></div>
        </div>
      </section>`;
    updateCount();
    openModal(MODAL_ID);
    return true;
  }

  const composed = () => T.EssaySource.compose(view.trip, view.groups, view);
  const overLimit = picked => view.bodyLength + picked.text.length + 2 > T.TravelEssays.MAX_BODY_LEN;
  function updateCount() {
    const picked = composed(), button = $('essay-source-apply');
    $('essay-source-count').textContent = `고른 글 ${picked.texts}개 · 사진 ${picked.photos.length}장${view.append ? ` (더 담을 수 있는 사진 ${view.room}장)` : ` / 최대 ${view.room}장`} · ${picked.text.length.toLocaleString()}자`;
    feedback(overLimit(picked) ? `본문은 ${T.TravelEssays.MAX_BODY_LEN.toLocaleString()}자까지 담을 수 있습니다. 고른 글을 줄여 주세요.` : '');
    button.disabled = view.busy || overLimit(picked) || !(picked.texts || picked.photos.length);
    button.textContent = view.busy ? '사진을 옮기는 중…' : '에세이에 담기';
    return picked;
  }
  function targetOf(element) {
    const group = view.groups[Number(element.dataset.group)];
    return { group, item: group.items[Number(element.dataset.item)] };
  }
  const syncDayButton = element => {
    const box = element.closest('.essay-source-day'), { group } = targetOf(element);
    box.querySelector('[data-on-click="tripEssays.toggleAll"]').textContent = groupChosen(group) ? '이날 모두 빼기' : '이날 모두 고르기';
  };
  function pickText(element) {
    view.texts[element.checked ? 'add' : 'delete'](targetOf(element).item.id);
    syncDayButton(element);
    updateCount();
  }
  function pickPhoto(element) {
    const key = T.EssaySource.photoKey(targetOf(element).item, Number(element.dataset.photo));
    const full = element.checked && view.photos.size >= view.room;
    if (full) element.checked = false;
    view.photos[element.checked ? 'add' : 'delete'](key);
    syncDayButton(element);
    updateCount();
    if (full) feedback(view.append ? `에세이 사진은 ${maxPhotos()}장까지라 더 담을 수 없습니다. 고른 사진이나 에세이의 사진을 빼 주세요.` : `에세이 사진은 ${maxPhotos()}장까지입니다. 다른 사진을 빼면 고를 수 있습니다.`);
  }
  function toggleAll(element) {
    const groupAt = Number(element.dataset.group), group = view.groups[groupAt];
    const left = choose(group, !groupChosen(group));
    const box = $(`essay-source-day-${groupAt}`);
    for (const input of box.querySelectorAll('input')) {
      const { item } = targetOf(input);
      input.checked = input.dataset.photo === undefined ? view.texts.has(item.id) : view.photos.has(T.EssaySource.photoKey(item, Number(input.dataset.photo)));
    }
    element.textContent = groupChosen(group) ? '이날 모두 빼기' : '이날 모두 고르기';
    updateCount();
    if (left) feedback(leftText(left));
  }
  // 날은 처음 펼칠 때 그린다. 긴 여행의 사진을 한꺼번에 그리지 않는다.
  function toggleDay(element) {
    const groupAt = Number(element.dataset.group), group = view.groups[groupAt], box = $(`essay-source-day-${groupAt}`);
    const open = box.hidden;
    if (open && !box.innerHTML) box.innerHTML = groupBodyHtml(group, groupAt);
    box.hidden = !open;
    element.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  async function copyPhotos(list) {
    const photos = [];
    let failed = 0;
    for (const { entry, index } of list) {
      try {
        const source = T.MediaRepository.photoSource(entry, index).replace(/\s/g, '');
        photos.push(source.length > COPY_LENGTH ? (await T.PhotoCompression.compressDataUrl(source, { preset: 'photo', maxDimension: 960 })).dataUrl : source);
      } catch (_) { failed += 1; }
    }
    return { photos, failed };
  }
  async function apply() {
    if (!view || view.busy) return false;
    const current = view, picked = composed(), modal = $(MODAL_ID), shown = !!modal && !modal.classList.contains('sheet-closed');
    current.busy = true;
    if (shown) updateCount();
    const { photos, failed } = await copyPhotos(picked.photos);
    current.busy = false;
    if (view !== current) return false;
    view = null;
    if (shown) closeModal(MODAL_ID, true);
    if (current.append) T.EssayEditorUI.addContent({ text: picked.text, photos, oneLine: picked.firstLine });
    else T.EssayEditorUI.open({ draft: T.TravelEssays.buildDraftFromJournal({ trip: current.trip, day: picked.day, text: picked.text, photos, oneLine: picked.firstLine }) });
    if (failed) showToast(`사진 ${failed}장은 읽지 못해 옮기지 못했습니다. 글과 다른 사진은 담았습니다.`, 5000);
    else if (current.append) showToast(`에세이에 담았습니다. ${[picked.texts ? `글 ${picked.texts}개` : '', photos.length ? `사진 ${photos.length}장` : ''].filter(Boolean).join(' · ')}`);
    return true;
  }
  function blank() {
    const { trip, dayIndex } = view;
    closeModal(MODAL_ID, true);
    return startBlank(trip, dayIndex);
  }

  T.ModalRules.define(MODAL_ID, {
    busy: () => view?.busy && '사진을 옮기고 있습니다. 잠시만 기다려 주세요.',
    onClosed: () => { view = null; }
  });
  T.UiActions.define('tripEssays', {
    pickText: element => pickText(element),
    pickPhoto: element => pickPhoto(element),
    toggleAll: element => toggleAll(element),
    toggleDay: element => toggleDay(element),
    setLabels: element => { view.labels = element.checked; updateCount(); },
    apply: () => apply(),
    blank: () => blank()
  });
  T.TripEssays = Object.freeze({ list, render, refresh, start, openAppend });
})(typeof window !== 'undefined' ? window : globalThis);
