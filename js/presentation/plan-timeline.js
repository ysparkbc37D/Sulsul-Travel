/* 계획 탭의 일정표(타임라인) (v2.1.5, 계획 4단계 네 번째 화면 분리의 2차).
 * 날마다 접고 펴는 카드다. 한 줄에 그림·시각·이름·완료만 두고 기록·지도·수정·고정·삭제는 더보기에 넣는다(v3.0.1, 오늘 탭의 줄과 같다).
 * 셸 함수(getActiveTrip·isYunnanTrip·escapeHtml·requestDeleteSpot)와 activity-journal.js의 activityCardHtml은 부를 때 찾는다.
 * 고도·날씨·복장은 아는 장소일 때만 알려 준다. 예전에는 모르는 장소에도 평지 고도와 맑은 날씨를 기본값으로 지어 모든 날에 보여 줬다.
 * 여행 자료 값(날짜·경로·도시·일차·장소)은 모두 escapeHtml로 넣는다. 옮기기 전에는 날짜·경로가 그대로 들어갔다.
 * 동작은 data-on-click="timeline.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. 모양은 css/trip-plan.css에 있다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);

  // 그날의 고도·날씨·복장. 장소·나라·달이 모두 맞는 안내만 있고(SulsulTravel.DayConditions), 모르면 각 값이 null이다.
  function dayConditions(day, trip = getActiveTrip()) {
    const { altitude, climate } = T.DayConditions.find(trip, day);
    return {
      altitude: altitude?.text ?? null,
      isCareNeeded: !!altitude?.care,
      weatherBadge: climate?.badge ?? null,
      weatherDetail: climate?.detail ?? null,
      outfitSummary: climate?.outfit ?? null,
      outfitDetail: climate?.outfitDetail ?? null
    };
  }

  // 제목에 화살표가 있는 이동 구간의 표시. 무엇을 타는지는 domain/transit-kind.js가 적힌 글로 가리고, 모르면 '이동 구간'이라고만 한다.
  const RIDES = Object.freeze({
    bus: ['bus', '버스 이동'], train: ['train', '열차 이동'], boat: ['boat', '배 이동'], plane: ['plane', '항공 이동'], car: ['car', '차로 이동']
  });
  const transitKind = (title, note) => RIDES[T.TransitKind.of(title, note)] || ['car', '이동 구간'];

  // '이동/교통' 일정이거나 이동하는 말이 있는 것만 구간으로 본다. 화살표만으로는 모른다('미술관 ➔ 카페').
  const isTransit = (spot, title) => /[➔→]/.test(title) && (T.TransitKind.moving(spot) || /이동|버스|기차|셔틀|투어/.test(title));

  const WEEKDAYS = '일월화수목금토';
  // '2030-04-01' → '4.1 (월)'. 날짜가 아니면 받은 글자를 그대로 쓴다. 넣는 쪽에서 escape한다.
  function dateText(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || '')), text = T.SpotCards.date(value);
    return match ? `${text} (${WEEKDAYS[new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).getUTCDay()]})` : text;
  }
  // 숫자로 적힌 비용은 원화다(domain/trip-starter.js). 외화로 셈하는 여행이면 그 통화로 얼마쯤인지 함께 적는다(v3.0.3). 글로 적힌 것은 그대로 보인다.
  function costText(cost, trip = getActiveTrip()) {
    if (typeof cost !== 'number') return String(cost);
    const base = T.CurrencyWallets.baseOf(trip), rate = Number(getCurrencyRate(base)), won = `${cost.toLocaleString()}원`;
    return base === 'KRW' || !(rate > 0) ? won : `${won} ≈ ${T.CurrencyWallets.formatAmount(cost / rate, base)}`;
  }
  const spotAttrsHtml = (dayIdx, spotIdx) => `data-day="${Number(dayIdx)}" data-spot="${Number(spotIdx)}"`;

  // 이동 구간은 출발지에서 도착지까지의 길을, 장소는 그 자리를 구글 지도로 연다.
  function mapUrl(spot, day, moving) {
    if (!moving) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(T.SpotCards.mapQuery(day, spot))}`;
    const parts = String(spot.title || '').split(/[➔→]/).map(part => part.trim());
    const at = name => encodeURIComponent(`${name} ${day.city || ''}`.trim());
    return `https://www.google.com/maps/dir/?api=1&origin=${at(parts[0] || '출발지')}&destination=${at(parts[parts.length - 1] || '도착지')}`;
  }

  // 겹치는 일정이 있으면 무엇과 겹치는지 적는다(v2.8.6). 막지 않는다.
  const overlapHtml = others => others ? `<p class="schedule-overlap">${iconHtml('clock')} ${escapeHtml(T.ScheduleOverlap.text(others))}</p>` : '';

  function moreHtml(spot, day, dayIdx, spotIdx, moving) {
    const attrsHtml = spotAttrsHtml(dayIdx, spotIdx), fixed = Boolean(spot.fixed);
    return `<details class="companion-spot-more">
          <summary class="companion-spot-more-trigger" aria-label="${escapeHtml(spot.title || '일정')} 더보기" title="더보기">${iconHtml('more')}</summary>
          <div class="companion-spot-edit-actions">
            <button type="button" data-on-click="activityJournal.open" ${attrsHtml}>${iconHtml('pencil')} <span>기록</span></button>
            <a href="${escapeHtml(mapUrl(spot, day, moving))}" target="_blank" rel="noopener noreferrer">${iconHtml(moving ? 'compass' : 'pin')} <span>${moving ? '길찾기' : '지도에서 보기'}</span></a>
            <button type="button" data-on-click="timeline.edit" ${attrsHtml}>${iconHtml('sliders')} <span>시간·내용 수정</span></button>
            <button type="button" data-on-click="timeline.toggleFixed" ${attrsHtml} aria-pressed="${fixed ? 'true' : 'false'}" title="고정하면 AI가 일정을 다시 짤 때 옮기지 않습니다">${iconHtml('fix')} <span>${fixed ? '고정 풀기' : '시간 고정'}</span></button>
            <button type="button" data-on-click="timeline.remove" ${attrsHtml}>${iconHtml('trash')} <span>삭제</span></button>
          </div>
        </details>`;
  }

  function spotHtml(spot, day, dayIdx, spotIdx, others) {
    const title = String(spot.title || ''), done = Boolean(spot.completed), moving = isTransit(spot, title);
    const [rideIcon, rideName] = moving ? transitKind(title, spot.desc) : ['', ''];
    const flags = [spot.fixed && '고정', spot.isDraft && '초안', String(spot.time || '').includes('+1일') && '다음 날'].filter(Boolean);
    const flagsHtml = flags.map(flag => `<span class="companion-status">${escapeHtml(flag)}</span>`).join('');
    const note = spot.desc || spot.memo || '';
    return `
      <li class="activity-timeline-spot ${moving ? 'timeline-transit' : ''} ${done ? 'is-completed' : ''}">
        <span class="timeline-mark" aria-hidden="true">${moving ? iconHtml(rideIcon) : T.TravelSpirit.spotIconHtml(spot)}</span>
        <div class="timeline-main">
          <p class="timeline-meta"><time>${escapeHtml(spot.time || '시간 미정')}</time>${moving ? `<span class="timeline-transit-kind companion-kind-badge">${escapeHtml(rideName)}</span>` : ''}${flagsHtml}${spot.cost ? `<span class="timeline-cost">${escapeHtml(costText(spot.cost))}</span>` : ''}</p>
          <h5 class="timeline-spot-title">${escapeHtml(title || '새 일정')}</h5>
        </div>
        <div class="companion-spot-actions is-compact"><button type="button" data-action="complete" data-on-click="timeline.toggleDone" ${spotAttrsHtml(dayIdx, spotIdx)} aria-pressed="${done ? 'true' : 'false'}" aria-label="${escapeHtml(title || '일정')} ${done ? '완료 취소' : '완료'}" title="${done ? '완료 취소' : '완료'}">${iconHtml('done')}</button></div>
        ${moreHtml(spot, day, dayIdx, spotIdx, moving)}
        ${overlapHtml(others)}
        ${note ? `<p class="timeline-note">${escapeHtml(note)}</p>` : ''}
        ${spot.tip ? `<p class="tip-box">${iconHtml('bulb')} <span>${escapeHtml(spot.tip)}</span></p>` : ''}
        ${spot.recordId ? activityCardHtml(spot, dayIdx, spotIdx) : ''}
      </li>`;
  }

  const CARE_TIPS = [
    ['cup', '따뜻한 차', ' 자주 마시기 (코카잎·코카차는 한국에서 마약류라 가져오면 안 됩니다)'],
    ['pill', '고산병약', ' 의사에게 처방받아 알려 준 대로만 복용'],
    ['drop', '수분 2L+ 섭취', ' & 무리한 보행/점프 금지 (첫날 금주 필수)'],
    ['wind', '산소(Oxígeno)', ' 두통·숨참이 심하면 바로 요청하고, 낮은 곳으로 내려가 진료받기']
  ];
  function careHtml() {
    const tipsHtml = CARE_TIPS.map(([icon, strong, rest]) => `<li>${iconHtml(icon)}<span><strong>${escapeHtml(strong)}</strong>${escapeHtml(rest)}</span></li>`).join('');
    return `<section class="timeline-altitude-care"><h5>${iconHtml('heart')} 안데스 고산병(Soroche) 안심 케어 수칙</h5><ul>${tipsHtml}</ul></section>`;
  }

  function dayHtml(day, dayIdx, expanded) {
    const info = dayConditions(day), indexHtml = Number(dayIdx);
    const labelHtml = escapeHtml(day.dayNum || dayIdx + 1);
    const overlaps = T.ScheduleOverlap.find(day);
    const listed = (day.spots || []).filter(spot => T.LiveItinerary.active(spot)), doneCount = listed.filter(spot => spot.completed).length;
    const spotsHtml = (day.spots || []).map((spot, spotIdx) => T.LiveItinerary.active(spot) ? spotHtml(spot, day, dayIdx, spotIdx, overlaps.get(spot.id)) : '').join('');
    const place = day.route || day.city || '', count = `일정 ${listed.length}개${doneCount ? ` · ${doneCount}개 완료` : ''}`;
    const flagsHtml = (overlaps.size ? '<span class="schedule-overlap-badge">시간이 겹쳐요</span>' : '')
      + (info.altitude ? `<span class="timeline-altitude">${iconHtml('mountain')} ${escapeHtml(info.altitude)}</span>` : '')
      + (info.weatherBadge ? `<span class="timeline-weather">${iconHtml('sun')} ${escapeHtml(info.weatherBadge)}</span>` : '');
    const outfitHtml = info.outfitDetail
      ? `<p class="timeline-outfit">${iconHtml('coat')} <span><strong>추천 복장</strong> ${escapeHtml(info.outfitDetail)}<small>${escapeHtml(info.weatherDetail)}</small></span></p>` : '';
    return `
      <section class="timeline-day">
        <div class="timeline-head" data-on-click="timeline.toggleDay" data-day="${indexHtml}">
          <div>
            <p class="timeline-when">DAY ${labelHtml} · ${escapeHtml(dateText(day.date))}</p>
            <h4>${escapeHtml(day.title || day.city || '여행')}</h4>
            <p class="timeline-route">${escapeHtml([place === day.title ? '' : place, count].filter(Boolean).join(' · '))}</p>
            ${flagsHtml ? `<p class="timeline-flags">${flagsHtml}</p>` : ''}
          </div>
          <div class="plan-day-header-actions">
            <button type="button" id="day-chevron-${indexHtml}" data-on-click="timeline.toggleDay" data-day="${indexHtml}" aria-expanded="${expanded ? 'true' : 'false'}" aria-controls="day-body-${indexHtml}" aria-label="Day ${labelHtml} 일정 ${expanded ? '접기' : '펼치기'}">${iconHtml('down')}</button>
          </div>
        </div>
        <div id="day-body-${indexHtml}" class="timeline-body ${expanded ? '' : 'hidden'}">
          ${info.isCareNeeded ? careHtml() : ''}
          ${outfitHtml}
          ${spotsHtml ? `<ol class="timeline-list">${spotsHtml}</ol>` : '<p class="timeline-empty">아직 넣은 일정이 없습니다.</p>'}
          <div class="timeline-foot">
            <button type="button" class="companion-button" data-on-click="timeline.addSpot" data-day="${indexHtml}" aria-label="Day ${labelHtml}에 일정 추가">${iconHtml('plus')} 이 날에 추가</button>
            <button type="button" class="companion-button" data-on-click="timeline.tune" data-day="${indexHtml}" aria-label="Day ${labelHtml} AI 튜닝">${iconHtml('sliders')} 이 날만 AI 튜닝</button>
          </div>
        </div>
      </section>`;
  }

  function yunnanBannerHtml(trip) {
    const placeholder = (trip.days || []).some(d => (d.spots || []).some(s => s.isDraft || (s.title && (s.title.includes('모닝 산책') || s.title.includes('맞춤 스팟')))));
    if (!placeholder) return '';
    return `
      <div class="timeline-offer">
        <div><strong>운남 추천 코스로 채우기</strong><p>쿤밍에서 샹그릴라까지 가는 길을 이 여행의 ${Number(trip.days.length)}일에 맞춰 앞에서부터 넣습니다.</p></div>
        <button type="button" class="companion-button" data-on-click="timeline.yunnanCourse">${iconHtml('mountain')} 추천 코스 넣기</button>
      </div>`;
  }

  function render() {
    const trip = getActiveTrip(), container = $('days-accordion-container'), count = $('timeline-count');
    if (!trip || !container) return;
    const days = Array.isArray(trip.days) ? trip.days : [];
    // 일정이 하나도 없으면 AI 초안 안내(#banner-ai-recommend)만 보인다.
    $('banner-ai-recommend')?.classList.toggle('hidden', days.length > 0);
    $('btn-toggle-all-tl')?.classList.toggle('hidden', !days.length);
    if (count) count.textContent = days.length ? `${days.length}일 · 일정 ${days.reduce((sum, day) => sum + (day.spots || []).filter(spot => T.LiveItinerary.active(spot)).length, 0)}개` : '';
    const expanded = Boolean(State.allTimelinesExpanded);
    container.innerHTML = (days.length && isYunnanTrip(trip) ? yunnanBannerHtml(trip) : '') + days.map((day, dayIdx) => dayHtml(day, dayIdx, expanded || openDays.has(day.id))).join('');
  }

  // 펼쳐 둔 날은 일정을 고친 뒤에도 펼쳐 둔다(v2.8.6). 예전에는 저장할 때마다 모두 접혀 방금 넣은 일정이 보이지 않았다.
  const openDays = new Set();
  const expand = dayIds => dayIds.forEach(id => openDays.add(id));

  function toggleDay(dayIdx) {
    const body = $(`day-body-${dayIdx}`), chevron = $(`day-chevron-${dayIdx}`);
    if (!body) return;
    const open = body.classList.toggle('hidden') === false, id = getActiveTrip()?.days?.[dayIdx]?.id;
    if (open) openDays.add(id); else openDays.delete(id);
    if (chevron) {
      chevron.setAttribute('aria-expanded', String(open));
      chevron.setAttribute('aria-label', chevron.getAttribute('aria-label').replace(/(펼치기|접기)$/, open ? '접기' : '펼치기'));
    }
  }

  function toggleAll() {
    State.allTimelinesExpanded = !State.allTimelinesExpanded;
    openDays.clear();
    const button = $('btn-toggle-all-tl');
    if (button) {
      button.innerHTML = `${iconHtml('updown')} ${State.allTimelinesExpanded ? '전체 접기' : '전체 펼치기'}`;
      button.setAttribute('aria-pressed', String(State.allTimelinesExpanded));
    }
    render();
  }

  const api = Object.freeze({ dayConditions, costText, render, toggleDay, toggleAll, expand });
  T.PlanTimeline = api;

  const day = element => Number(element.dataset.day), spot = element => Number(element.dataset.spot);
  T.UiActions.define('timeline', {
    toggleDay: element => api.toggleDay(day(element)),
    toggleAll: () => api.toggleAll(),
    toggleDone: (element, event) => T.ScheduleTuning.toggleSpotCompleted(day(element), spot(element), event),
    toggleFixed: (element, event) => T.ScheduleTuning.toggleSpotFixed(day(element), spot(element), event),
    edit: (element, event) => T.ScheduleTuning.openEditSpotModal(day(element), spot(element), event),
    remove: (element, event) => requestDeleteSpot(day(element), spot(element), event),
    tune: element => element.dataset.day === undefined ? T.ScheduleTuning.openScheduleTuningModal() : T.ScheduleTuning.openScheduleTuningModal(day(element)),
    addSpot: element => element.dataset.day === undefined ? T.ScheduleTuning.openAddSpotModal() : T.ScheduleTuning.openAddSpotToDay(day(element)),
    aiTrip: () => T.DraftStudio.open(),
    yunnanCourse: () => T.TripActions.applyCourse()
  });
})(typeof window !== 'undefined' ? window : globalThis);
