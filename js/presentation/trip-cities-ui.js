/* '어느 날 어느 도시' 창 (v2.9.0, SulsulTravel.TripCitiesUI). 나누고 묶는 일은 domain/trip-cities.js가 한다.
 *   open()             창을 연다. 도시를 정하지 않은 날은 고른 순서대로 나눠 놓고, 저장해야 여행에 적힌다.
 *   hintHtml(trip)     '우리의 여정' 아래의 안내. 도시는 골랐는데 날에 정하지 않은 여행에만 보인다. 저절로 고치지 않는다.
 *   buttonHtml(trip)   '우리의 여정' 옆의 단추. 안내가 보일 때는 같은 단추를 두 번 두지 않는다
 * 도시가 바뀌는 날 하나만 고르면 그다음 날들이 따라간다. 셸 함수(State·getActiveTrip·openModal·closeModal·commitTrip 등)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const MODAL_ID = 'modal-trip-cities', NAME_LIMIT = 40;
  const $ = id => root.document.getElementById(id);
  // 열려 있는 창의 내용: { tripId, days:[{id,label}], names, cities, base, countries }
  let draft = null, saving = false;

  const state = () => JSON.stringify([draft?.names, draft?.cities]);
  const pinned = name => !T.TripCities.isVague(name);

  function optionsHtml(name) {
    const openHtml = pinned(name) ? '' : `<option value="" selected>정하지 않음</option>`;
    return openHtml + draft.cities.map(city => `<option value="${escapeHtml(city)}"${city === name ? ' selected' : ''}>${escapeHtml(city)}</option>`).join('');
  }
  // 목록을 새로 만들지 않고 값만 고친다. 고르던 칸의 초점이 남는다.
  function sync() {
    root.document.querySelectorAll(`#${MODAL_ID} select[data-day]`).forEach(select => {
      const index = Number(select.dataset.day), name = draft.names[index];
      select.innerHTML = optionsHtml(name);
      select.closest('li').classList.toggle('is-new-city', index > 0 && name !== draft.names[index - 1]);
    });
    const waiting = T.TripCities.unplaced(draft.cities, draft.names);
    $('trip-cities-waiting').innerHTML = waiting.length
      ? `<p>날짜가 없는 도시</p><ul>${waiting.map(city => `<li><span>${escapeHtml(city)}</span><button type="button" class="companion-button" data-on-click="tripCities.drop" data-city="${escapeHtml(city)}" aria-label="${escapeHtml(city)} 빼기">빼기</button></li>`).join('')}</ul>` : '';
  }
  function feedback(message) { $('trip-cities-feedback').textContent = message; }

  function open() {
    const trip = getActiveTrip();
    if (!trip?.days?.length || !requireSharedPlanEdit()) return;
    const names = T.TripCities.proposal(trip), filled = T.TripCities.undecided(trip).some(index => pinned(names[index]));
    draft = { tripId: trip.id, countries: trip.countries || [], names, cities: T.TripCities.cityList({ ...trip, days: names.map(city => ({ city })) }),
      days: trip.days.map((day, index) => ({ id: day.id, label: `${Number(day.dayNum) || index + 1}일차`, date: T.TripText.dateText(day.date) })) };
    draft.base = state();
    let modal = $(MODAL_ID);
    if (!modal) {
      modal = root.document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
      root.document.body.append(modal);
    }
    const rowsHtml = draft.days.map((day, index) => `<li><label for="trip-cities-day-${Number(index)}"><b>${escapeHtml(day.label)}</b> <span>${escapeHtml(day.date)}</span></label><select id="trip-cities-day-${Number(index)}" class="ui-field" data-on-change="tripCities.pick" data-day="${Number(index)}"></select></li>`).join('');
    const known = [...new Set(draft.countries.flatMap(country => T.PlaceCoords.names(T.CountryCatalog.resolveCountryInfo(country)?.code)))].filter(city => !draft.cities.includes(city));
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="trip-cities-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="trip-cities-title">어느 날 어느 도시에 있나요?</h3><p>${escapeHtml(trip.title || '여행')}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">
          <p class="ui-text">도시를 옮기는 날만 바꾸면 그다음 날도 따라갑니다.${filled ? ' <strong>정하지 않은 날은 고른 순서대로 나눠 놓았으니</strong> 맞게 바꿔 주세요.' : ''}</p>
          <ol class="trip-cities-days">${rowsHtml}</ol>
          <div id="trip-cities-waiting"></div>
          <div class="ui-part"><label for="trip-cities-new">다른 도시 추가</label>
            <div class="trip-cities-add"><input id="trip-cities-new" class="ui-field" type="text" maxlength="${Number(NAME_LIMIT)}" list="trip-cities-known" autocomplete="off" placeholder="도시 이름"><button type="button" class="ui-btn" data-on-click="tripCities.add">추가</button></div>
            <datalist id="trip-cities-known">${known.map(city => `<option value="${escapeHtml(city)}"></option>`).join('')}</datalist></div>
          <p class="ui-note">일정과 기록, 지출은 그 날에 그대로 있습니다.</p>
        </div>
        <div class="sheet-sticky-actions"><p id="trip-cities-feedback" class="sheet-feedback" role="status"></p><button type="button" id="trip-cities-save" class="companion-button companion-primary" data-on-click="tripCities.save">저장</button></div>
      </section>`;
    $('trip-cities-new').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); add(); } });
    sync();
    openModal(MODAL_ID);
  }

  function pick(select) {
    if (!draft || !select.value) return;
    draft.names = T.TripCities.changeFrom(draft.names, Number(select.dataset.day), select.value);
    feedback('');
    sync();
  }
  function add() {
    const input = $('trip-cities-new'), city = input.value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    if (!draft || !city) { input.focus(); return; }
    if (T.TripCities.isVague(city)) { feedback(`'${city}'은(는) 나라 이름이에요. 도시 이름을 적어 주세요.`); input.focus(); return; }
    if (!T.TripCities.unplaced([city], draft.cities).length) feedback(`'${city}'은(는) 이미 있어요.`);
    else { draft.cities.push(city); feedback(`'${city}'을(를) 더했어요. 머무는 날에서 골라 주세요.`); sync(); }
    input.value = '';
  }
  function drop(button) {
    if (!draft) return;
    draft.cities = draft.cities.filter(city => city !== button.dataset.city);
    sync();
    $('trip-cities-new').focus();
  }

  function summary(names) {
    const counts = new Map();
    names.filter(pinned).forEach(name => counts.set(name, (counts.get(name) || 0) + 1));
    return [...counts].map(([name, count]) => `${name} ${count}일`).join(' · ');
  }
  function refresh(tripId) {
    if (State.activeTripId === tripId) renderActiveTripWorkspace();
    T.HubView.render();
  }
  async function save() {
    const trip = getActiveTrip();
    if (!draft || saving || trip?.id !== draft.tripId || !requireSharedPlanEdit()) return false;
    // 적어만 두고 더하지 않은 도시는 버리지 않는다. 먼저 더하고, 며칠인지 고를 수 있게 창을 남긴다.
    if ($('trip-cities-new').value.trim()) { add(); $('trip-cities-new').focus(); return false; }
    const { tripId, days, cities } = draft, names = draft.names, chosen = new Map(days.map((day, index) => [day.id, names[index]]));
    saving = true;
    try {
      const before = T.TripCities.capture(trip);
      // 창을 연 사이에 날이 더해지거나 빠졌어도 같은 날에만 적는다.
      if (!await commitTrip(tripId, target => { T.TripCities.assign(target, target.days.map(day => { const name = chosen.get(day.id) || ''; return pinned(name) ? name : ''; }), cities); })) return false;
      closeModal(MODAL_ID, true);
      refresh(tripId);
      T.UndoDelete.offer({ message: `도시별 날짜를 정했습니다. ${summary(names)}`, restore: async () => {
        if (!await commitTrip(tripId, target => { T.TripCities.restore(target, before); })) return false;
        refresh(tripId);
        return true;
      } });
      return true;
    } finally { saving = false; }
  }

  function hintHtml(trip) {
    if (!T.TripCities.needsPlan(trip)) return '';
    const cities = T.TripCities.cityList(trip), names = cities.slice(0, 4).join(' · ') + (cities.length > 4 ? ` 외 ${cities.length - 4}곳` : '');
    return `<section class="trip-cities-hint" aria-label="도시별 날짜 정하기"><p><strong>${escapeHtml(names)}</strong><br>어느 날 어느 도시에 있는지 정하면 오늘 탭과 시간표, 지도 검색이 그 도시로 나옵니다.</p>
      <button type="button" class="companion-button" data-on-click="tripCities.open">도시별 날짜 정하기</button></section>`;
  }
  const buttonHtml = trip => trip?.days?.length && !T.TripCities.needsPlan(trip) ? '<button type="button" class="companion-button" data-on-click="tripCities.open">도시별 날짜</button>' : '';

  T.ModalRules.define(MODAL_ID, { busy: () => saving, dirty: () => !!draft && state() !== draft.base, onClosed: () => { draft = null; } });
  T.UiActions.define('tripCities', {
    open: () => open(),
    pick: element => pick(element),
    add: () => add(),
    drop: element => drop(element),
    save: () => save()
  });
  T.TripCitiesUI = Object.freeze({ open, hintHtml, buttonHtml });
})(typeof window !== 'undefined' ? window : globalThis);
