/* 계획 탭의 예약 확인·도시 안내 (v2.1.4, 계획 4단계 네 번째 화면 분리의 1차).
 * 예약 확인: 남미 팩은 예약 항목을, 그 밖의 여행은 준비 탭과 같은 준비물 목록을 보여 준다.
 * 도시 안내: 남미·운남 팩은 도시마다 카드 한 장, 그 밖의 여행은 일정에 넣은 장소를 날짜순으로 모은다.
 * 셸 함수(getActiveTrip·commitTrip·resolveTripPack·isSouthAmericaTrip·isYunnanTrip·escapeHtml)와 KB_TRAVEL·여행 팩 자료는 부를 때 찾는다.
 * 그리는 동안 여행 자료를 바꾸지 않는다(예전에는 예약 상태 객체가 없으면 화면을 그리며 만들어 넣었다).
 * 여행 자료 값(스팟 시간·비용·제목·메모, 준비물 이름)과 정적 자료 값을 모두 escapeHtml로 넣는다. 옮기기 전에는 스팟 시간·비용이 그대로 들어갔다.
 * 동작은 data-on-click·data-on-change="guides.*"로 잇는다. 준비물 체크·추가는 checklist.* 동작을 그대로 쓴다. 모양은 css/trip-plan.css에 있다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const FILTERS = ['all', 'urgent', 'scheduled', 'completed'];
  const $ = id => document.getElementById(id);
  const mapsUrl = query => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  const tipHtml = text => text ? `<p class="tip-box">${iconHtml('bulb')} <span>${escapeHtml(text)}</span></p>` : '';

  function header(prefix, title, desc, icon) {
    const titleEl = $(`${prefix}-header-title`), descEl = $(`${prefix}-header-desc`), iconEl = $(`${prefix}-header-icon`);
    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = desc;
    T.TravelSpirit.setIcon(iconEl, icon);
  }

  // ---- 예약 확인 ----
  // 팩에 적힌 https 주소만 연결한다. 일반 항목의 url은 '#' 자리표시자라 단추를 보이지 않는다.
  // 예약처 이름의 일부로 주소를 짐작하던 표는 지웠다(v2.9.6). 모든 항목에 url 칸이 생긴 뒤로 쓰인 적이 없고, 쓰였다면 틀린 곳으로 보냈다.
  const bookingUrl = guide => typeof guide.url === 'string' && /^https:\/\//i.test(guide.url) ? guide.url : '';

  function setBookingFilter(filter) {
    State.bookingGuideFilter = FILTERS.includes(filter) ? filter : 'all';
    for (const key of FILTERS) $(`btn-booking-filter-${key}`)?.setAttribute('aria-pressed', String(key === State.bookingGuideFilter));
    renderBookings();
  }

  async function toggleBooking(guideId) {
    const trip = getActiveTrip();
    if (!trip || !guideId) return false;
    const saved = await commitTrip(trip.id, target => {
      target.bookingStatuses = target.bookingStatuses || {};
      target.bookingStatuses[guideId] = !target.bookingStatuses[guideId];
    });
    // 저장에 실패해도 다시 그려 체크 표시를 저장된 상태로 되돌린다.
    renderBookings();
    return !!saved;
  }

  // 출발까지 남은 날. 출발일을 모르면 null이다.
  function daysLeft(trip) {
    const start = trip.startDate ? new Date(trip.startDate) : null, today = new Date();
    if (!start || isNaN(start.getTime())) return null;
    start.setHours(0, 0, 0, 0); today.setHours(0, 0, 0, 0);
    return Math.ceil((start.getTime() - today.getTime()) / 86400000);
  }
  // 머리 카드의 남은 날과 진행 막대. 두 목록이 함께 쓴다.
  function progress(left, done, total) {
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const dday = $('booking-dday-badge'), badge = $('booking-progress-badge'), bar = $('booking-progress-bar');
    if (dday) dday.textContent = left === null ? '출발일 미정' : left > 0 ? `출발 D-${left}` : left === 0 ? '오늘 출발 (D-Day)!' : `출발 D+${Math.abs(left)}`;
    if (badge) badge.textContent = `${done}/${total} 완료 (${pct}%)`;
    if (bar) bar.style.width = `${pct}%`;
  }

  // 모든 항목이 같은 말('예약 전 확인', '예약처에서 확인')이면 줄마다 되풀이하지 않는다. 기한·금액처럼 다른 것만 적는다(v3.0.1).
  function bookingRowHtml(guide) {
    const mark = guide.isCompleted ? '' : guide.isUrgent ? '지금 예약하세요' : guide.dNum ? `D-${guide.dNum} 오픈 예정` : '';
    const cost = /\d/.test(String(guide.cost || '')) ? ` · ${guide.cost}` : '', url = bookingUrl(guide);
    return `
      <li class="booking-guide-card" data-done="${guide.isCompleted ? '1' : '0'}">
        <label class="booking-check-row"><input type="checkbox" ${guide.isCompleted ? 'checked' : ''} data-on-change="guides.toggleBooking" data-guide="${escapeHtml(guide.id)}" aria-label="${escapeHtml(guide.title)} 예약 완료"></label>
        <div>
          <h4>${escapeHtml(guide.title)}${mark ? ` <span class="booking-mark" data-urgent="${guide.isUrgent ? '1' : '0'}">${escapeHtml(mark)}</span>` : ''}</h4>
          <p class="timeline-note">${escapeHtml(`${guide.target || '공식 누리집'}${cost}`)}</p>
          ${tipHtml(guide.tip)}
          ${url ? `<a class="panel-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">공식 누리집 ${iconHtml('external')}</a>` : ''}
        </div>
      </li>`;
  }

  // 남미 팩의 예약 대시보드. 항목과 제목은 팩(bookings.items·headerTitle)에서 읽는다(v1.9.0에 KB_TRAVEL.bookingGuides가
  // 비워진 뒤에도 이 화면은 빈 목록을 읽어 0개를 보여 줬다). 완료 상태는 여행의 bookingStatuses에서 읽기만 한다.
  function renderTimeAttack(trip, container, pack) {
    const bookings = pack?.bookings || {};
    header('booking', bookings.headerTitle || '여행 예약 확인', bookings.headerDesc || '예약 여부와 일정에 맞는 항목을 확인하세요.', 'ticket');
    const guides = Array.isArray(bookings.items) && bookings.items.length ? bookings.items
      : Array.isArray(root.KB_TRAVEL?.bookingGuides) ? root.KB_TRAVEL.bookingGuides : [];
    const statuses = trip.bookingStatuses || {}, left = daysLeft(trip);
    const items = guides.map((guide, index) => {
      const id = guide.id || `bg_${index}`, isCompleted = Boolean(statuses[id]);
      // "D-60"처럼 숫자가 있는 항목만 출발일 기준 마감을 계산한다. "예약 전 확인" 같은 항목에 기한을 지어내지 않는다.
      const dNum = /\d/.test(String(guide.dDay || '')) ? parseInt(String(guide.dDay).replace(/\D/g, ''), 10) : 0;
      const isUrgent = !isCompleted && (guide.status === 'urgent' || (dNum > 0 && left !== null && left <= dNum));
      return { ...guide, id, isCompleted, dNum, isUrgent, isScheduled: !isCompleted && !isUrgent };
    });
    progress(left, items.filter(item => item.isCompleted).length, items.length);
    const allButton = $('btn-booking-filter-all'); if (allButton) allButton.textContent = `전체 (${items.length})`;

    const filter = State.bookingGuideFilter || 'all';
    const visible = items.filter(item => filter === 'urgent' ? item.isUrgent : filter === 'scheduled' ? item.isScheduled : filter === 'completed' ? item.isCompleted : true);
    container.innerHTML = visible.length
      ? `<ul class="plan-rows">${visible.map(bookingRowHtml).join('')}</ul>`
      : '<p class="timeline-empty">여기에 해당하는 예약이 없습니다.</p>';
  }

  // 그 밖의 여행: 팩의 특별 안내와 준비물 점검. 준비물 체크·추가는 준비물 화면(checklist.*)과 같은 동작이고 줄 모양도 같다(css/trip-tabs.css).
  function renderTripChecklist(trip, container) {
    header('booking', '예약과 준비물', '준비 탭의 목록과 같습니다. 여기서 확인해도 함께 바뀝니다.', 'clip');
    const notice = resolveTripPack(trip)?.bookings?.specialNotice;
    const noticeTipsHtml = (notice?.tips || []).map(tip => `<li><strong>${escapeHtml(tip.title)}</strong> ${escapeHtml(tip.desc)}</li>`).join('');
    const checklist = Array.isArray(trip.checklist) ? trip.checklist : [], doneCount = checklist.filter(item => item.checked).length;
    // P1-2: 비남미 여행에서도 상단 D-Day 배지와 진행률을 실제 준비물 항목과 일치시킨다(v2.6.3).
    progress(daysLeft(trip), doneCount, checklist.length);
    const rowsHtml = checklist.map((item, index) => `
      <label class="checklist-row booking-check-row" data-done="${item.checked ? '1' : '0'}">
        <span class="checklist-check"><input type="checkbox" ${item.checked ? 'checked' : ''} data-on-change="checklist.toggle" data-index="${Number(index)}" aria-label="${escapeHtml(item.text)} 준비 완료"></span>
        <span class="checklist-detail"><span>${escapeHtml(item.text)}</span></span>
        ${item.urgent ? '<span class="checklist-badges"><span class="checklist-urgent">필수</span></span>' : ''}
      </label>`).join('');
    container.innerHTML = `
      ${notice ? `<section class="trip-panel"><h4 class="panel-title">${iconHtml('info')} ${escapeHtml(notice.title || '')}</h4><ul class="ui-list">${noticeTipsHtml}</ul></section>` : ''}
      <div class="panel-head"><h4 id="booking-checklist-count" class="panel-subtitle">준비물 (${Number(doneCount)}/${Number(checklist.length)} 완료)</h4>
        <button type="button" class="panel-link" data-on-click="checklist.add">${iconHtml('plus')} 준비물 추가</button></div>
      ${rowsHtml ? `<div class="checklist-rows">${rowsHtml}</div>` : '<p class="timeline-empty">아직 적어 둔 준비물이 없습니다.</p>'}`;
  }

  function renderBookings() {
    const trip = getActiveTrip(), container = $('booking-cards-container');
    if (!trip || !container) return;
    const listed = isSouthAmericaTrip(trip);
    // 거르기 단추는 예약 항목에만 쓴다. 준비물 목록에서는 눌러도 아무것도 걸러지지 않았다(v3.0.1).
    $('booking-filters')?.classList.toggle('hidden', !listed);
    if (listed) renderTimeAttack(trip, container, resolveTripPack(trip));
    else renderTripChecklist(trip, container);
  }

  // ---- 도시 안내 ----
  // 나라에 따라 '구글 지도에서 쿠스코 보기'처럼 여는 도시를 적는다.
  const mapsLinkHtml = (query, label) => `<a class="companion-button" href="${escapeHtml(mapsUrl(query))}" target="_blank" rel="noopener noreferrer">${iconHtml('map')} ${escapeHtml(label)}</a>`;
  const listHtml = lines => lines.map(line => `<li>${escapeHtml(line)}</li>`).join('');
  const cityHeadHtml = (flag, name, ...lines) => `<div class="city-head"><span class="city-flag" aria-hidden="true">${T.TravelSpirit.emblemHtml(flag, 'globe')}</span>
        <div><h4>${escapeHtml(name)}</h4><p>${escapeHtml(lines.filter(Boolean).join(' · '))}</p></div></div>`;

  function southAmericaCardHtml(dest) {
    // 번호는 긴급번호 표 한 곳에서 읽는다(v2.9.8). 도시 안내에 따로 적힌 대사관 번호가 틀려 있었다.
    const contact = T.EmergencyContacts.contacts(T.CountryCatalog.resolveCanonicalCountry(dest.country)?.country?.code);
    const name = String(dest.name || ''), foods = (dest.foods || []).join(', '), highlights = (dest.highlights || []).slice(0, 4);
    const lines = (contact?.lines || []).filter(line => ['police', 'ambulance'].includes(line.kind)).map(line => `${line.label} ${line.tel}`).join(' · ');
    return `
      <article class="city-guide-card trip-panel city-panel">
        ${cityHeadHtml(dest.flag, name, dest.nameEn, dest.country, dest.altitude)}
        ${highlights.length ? `<h5>가 볼 만한 곳</h5><ul>${listHtml(highlights)}</ul>` : ''}
        ${foods ? `<h5>먹거리</h5><p>${escapeHtml(foods)}</p>` : ''}
        ${tipHtml(dest.tips)}
        <div class="panel-actions">
          ${contact ? `<button type="button" class="companion-button" data-on-click="companionModals.openSos" data-code="${escapeHtml(contact.code)}">${iconHtml('call')} <span>긴급 연락처 (${escapeHtml(lines)})</span></button>` : ''}
          ${mapsLinkHtml(dest.googleMapsQuery || `${name} ${dest.country || ''}`, `구글 지도에서 ${name.split(' ')[0]} 보기`)}
        </div>
      </article>`;
  }

  function renderSouthAmericaCities(trip, pack, container) {
    // 제목은 팩의 일반 안내를 쓴다. 예전에는 개인 일정의 고정 날짜가 박힌 배너를 함께 그렸다(v1.9.0 공개 경계 정리에서 빠진 자리).
    header('cityguide', pack?.cities?.headerTitle || '도시 안내', pack?.cities?.headerDesc || '도시마다 가 볼 만한 곳과 먹거리, 안전 수칙을 모았습니다.', 'city');
    const all = pack?.cities?.items || [], mine = all.filter(dest => (trip.countries || []).includes(dest.country));
    container.innerHTML = (mine.length ? mine : all).map(southAmericaCardHtml).join('');
  }

  function renderYunnanCities(pack, container) {
    header('cityguide', pack.cities.headerTitle, pack.cities.headerDesc, 'mountain');
    container.innerHTML = (pack.cities.items || []).map(dest => {
      const name = String(dest.name || '');
      return `
      <article class="city-guide-card trip-panel city-panel">
        ${cityHeadHtml(pack.flag || '🇨🇳', name, dest.badge, dest.altitude)}
        ${dest.intro ? `<p>${escapeHtml(dest.intro)}</p>` : ''}
        ${dest.food ? `<h5>먹거리</h5><p>${escapeHtml(dest.food)}</p>` : ''}
        ${tipHtml(dest.caution)}
        <div class="panel-actions">${mapsLinkHtml(name, `구글 지도에서 ${name.split(' ')[0]} 보기`)}</div>
      </article>`;
    }).join('');
  }

  // 그 밖의 여행: 일정에 있는 장소(취소된 것은 뺀다)를 모아 보여 준다. 장소 값은 모두 여행 자료이므로 escape한다.
  function renderTripSpots(trip, container) {
    header('cityguide', '장소 모아 보기', '일정에 넣은 장소를 날짜순으로 모았습니다. 핀을 누르면 구글 지도에서 엽니다.', 'pin');
    const spots = [];
    for (const day of trip.days || []) for (const spot of day.spots || []) if (T.LiveItinerary.active(spot)) spots.push({ spot, day });
    const rowHtml = ({ spot, day }) => {
      const title = spot.title || spot.name || '';
      return `
      <li class="city-spot-card">
        <div>
          <p class="timeline-meta"><time>Day ${escapeHtml(day.dayNum ?? '')} · ${escapeHtml(spot.time || '시간 미정')}</time>${spot.cost ? `<span class="timeline-cost">${escapeHtml(T.PlanTimeline.costText(spot.cost))}</span>` : ''}</p>
          <h4>${escapeHtml(title)}</h4>
          ${spot.desc ? `<p class="timeline-note">${escapeHtml(spot.desc)}</p>` : ''}
          ${tipHtml(spot.tip)}
        </div>
        <a class="ui-icon-btn" href="${escapeHtml(mapsUrl(T.SpotCards.mapQuery(day, spot)))}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(title)} 구글 지도에서 보기" title="구글 지도에서 보기">${iconHtml('pin')}</a>
      </li>`;
    };
    container.innerHTML = spots.length ? `<ul class="plan-rows">${spots.map(rowHtml).join('')}</ul>` : '<p class="timeline-empty">아직 일정에 넣은 장소가 없습니다.</p>';
  }

  function renderCityGuides() {
    const trip = getActiveTrip(), container = $('cityguide-cards-container');
    if (!trip || !container) return;
    const pack = resolveTripPack(trip);
    if (isSouthAmericaTrip(trip)) renderSouthAmericaCities(trip, pack, container);
    else if (isYunnanTrip(trip) && pack?.cities) renderYunnanCities(pack, container);
    else renderTripSpots(trip, container);
  }

  const api = Object.freeze({ bookingUrl, setBookingFilter, toggleBooking, renderBookings, renderCityGuides });
  T.PlanGuides = api;

  T.UiActions.define('guides', {
    bookingFilter: element => api.setBookingFilter(element.dataset.filter),
    toggleBooking: element => api.toggleBooking(element.dataset.guide)
  });
})(typeof window !== 'undefined' ? window : globalThis);
