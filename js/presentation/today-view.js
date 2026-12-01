/* 오늘 화면(하루의 여행)과 현장 HUD (v2.3.0, 계획 4단계 21차).
 * js/presentation/companion-ui.js에서 옮겼다. 예전 이름 → 새 이름:
 *   renderCompanionToday → render, selectCompanionTodayDay → selectDay, parseSpotTimeRange → parseTimeRange,
 *   renderSpotCountdownBadge → countdownBadgeHtml, getTripTimeInfo → tripTimeInfo, getTodayWeatherInfo → weatherInfo,
 *   renderTodaySmartHud → smartHudHtml, adjustCompanionDay → adjust, 셸의 completeTodaySpot → complete.
 * 함께 고친 것(v2.2.9에서 같은 조작으로 재현):
 *   - 현지 시각과 남은 시간 배지가 처음 그린 값에 멈춰 있었다. 1분 갱신이 window.State를 봤는데 State는 셸의 const라
 *     창 속성이 아니어서 v2.0.0부터 한 번도 돌지 않았다. 이제 분이 바뀔 때 시각·시차·배지만 바꾼다(tick).
 *     화면 전체를 다시 그리지 않으므로 펼친 목록·더보기 메뉴·포커스가 그대로 남는다. 여행지 날짜가 바뀌면 다시 그린다.
 *   - 30분·45분 단위 시차(인도·네팔·애들레이드)를 시간 단위로 반올림해 보여 줬다.
 *   - 자정을 넘기는 일정(23:00~01:00)이 진행 중인데 "예정 시각 22시간 30분 지남"으로 보였다.
 *   - 다른 날을 미리 볼 때 HUD가 그날 지출과 완주를 "오늘"이라고 불렀다.
 * 셸·다른 파일의 함수(getActiveTrip·escapeHtml·switchTab·companionDate·companionDayPicker·companionTimeline·companionSpot·
 * renderLiveToolbar·openCompanionDirections·openActivityJournal·openMomentJournal·navigateToInteractiveMap·
 * calculateBudgetPacing·getCurrencyRate·CURRENCY_INFO)와 전역 State는 부를 때 찾는다.
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. 시계는 처음 그릴 때 켠다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const CONTAINER_ID = 'today-overview-container';
  const SEOUL = 'Asia/Seoul';
  const DAY_MINUTES = 24 * 60;
  let clockTimer = null;
  let rendered = null; // 마지막으로 그린 화면: {tripId, dateKey} (dateKey는 여행지 현지 날짜)

  const pad = value => String(value).padStart(2, '0');
  const container = () => root.document.getElementById(CONTAINER_ID);
  const minutesOf = clock => {
    const [h, m] = String(clock || '00:00').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  // "09:00"·"14:30~16:00"·"23:00~01:00"을 분으로 읽는다. 끝이 시작보다 이르면 다음 날 끝나는 일정으로 본다.
  function parseTimeRange(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return null;
    const matches = [...timeStr.matchAll(/(\d{1,2}):(\d{2})/g)];
    if (!matches.length) return null;
    const startH = Number(matches[0][1]), startM = Number(matches[0][2]);
    if (startH > 23 || startM > 59) return null;
    const startMinutes = startH * 60 + startM;
    let endMinutes = null, endTimeStr = null;
    if (matches.length > 1) {
      const endH = Number(matches[1][1]), endM = Number(matches[1][2]);
      if (endH <= 23 && endM <= 59) {
        endMinutes = endH * 60 + endM;
        endTimeStr = `${pad(endH)}:${pad(endM)}`;
        if (endMinutes < startMinutes) endMinutes += DAY_MINUTES;
      }
    }
    return { startMinutes, endMinutes, startTimeStr: `${pad(startH)}:${pad(startM)}`, endTimeStr, overnight: endMinutes != null && endMinutes >= DAY_MINUTES };
  }

  // 지금 이 일정이 어디쯤인지: before(시작 전) · active(진행 중) · passed(끝난 뒤). 끝 시각이 없으면 1시간짜리로 본다.
  function spotPhase(range, curMinutes) {
    const end = range.endMinutes != null ? range.endMinutes : range.startMinutes + 60;
    if (curMinutes < range.startMinutes) return { phase: 'before', minutes: range.startMinutes - curMinutes, end };
    if (curMinutes <= end) return { phase: 'active', minutes: 0, end };
    return { phase: 'passed', minutes: curMinutes - end, end };
  }

  const durationText = minutes => {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return [h ? `${h}시간` : '', m ? `${m}분` : ''].filter(Boolean).join(' ');
  };

  function countdownBadgeHtml(next, day, today, localTime) {
    if (!day) return '';
    if (day.date !== today) {
      if (day.date < today) return '<span class="companion-countdown-badge is-past"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> 지난 여행일</span>';
      const diffDays = Math.max(1, Math.round((new Date(`${day.date}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000));
      return `<span class="companion-countdown-badge is-future"><i class="fa-regular fa-calendar-days" aria-hidden="true"></i> D-${Number(diffDays)}일 후</span>`;
    }
    if (!next) {
      const activeSpots = (day.spots || []).filter(spot => T.LiveItinerary.active(spot));
      if (activeSpots.length && activeSpots.every(spot => spot.completed)) return '<span class="companion-countdown-badge is-completed"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> 오늘 일정 완주! 🎉</span>';
      return '<span class="companion-countdown-badge is-empty"><i class="fa-solid fa-compass" aria-hidden="true"></i> 여정 준비 중</span>';
    }
    if (!next.time) return '<span class="companion-countdown-badge is-next"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> 다음 목적지</span>';
    const range = parseTimeRange(next.time);
    if (!range) return `<span class="companion-countdown-badge is-next"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${escapeHtml(next.time)}</span>`;
    const {phase, minutes, end} = spotPhase(range, minutesOf(localTime));
    const startHtml = escapeHtml(range.startTimeStr);
    if (phase === 'before') {
      if (minutes <= 60) return `<span class="companion-countdown-badge is-urgent" title="예정 시작 시각: ${startHtml}"><span class="badge-pulse-amber"></span>⏱️ ${Number(minutes)}분 뒤 시작</span>`;
      return `<span class="companion-countdown-badge is-upcoming" title="예정 시작 시각: ${startHtml}"><i class="fa-regular fa-clock" aria-hidden="true"></i> ⏱️ ${escapeHtml(durationText(minutes))} 남음</span>`;
    }
    if (phase === 'active') {
      const endHtml = escapeHtml(range.endTimeStr || `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`);
      return `<span class="companion-countdown-badge is-active" title="진행 중: ${startHtml}~${endHtml}"><span class="badge-pulse-green"></span>🟢 지금 진행 중 (${startHtml}~${endHtml})</span>`;
    }
    return `<span class="companion-countdown-badge is-passed" title="예정 시각: ${startHtml}"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ⚠️ 예정 시각 ${escapeHtml(durationText(minutes))} 지남</span>`;
  }

  // 그 시간대의 벽시계를 분 단위로 센다. 날짜까지 넣으므로 날짜 변경선을 넘어도 차이가 맞다.
  function zoneClockMinutes(now, timeZone) {
    const parts = {};
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false })
      .formatToParts(now).forEach(part => { parts[part.type] = part.value; });
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour) % 24, Number(parts.minute)) / 60000;
  }

  // 현지 시각과 한국과의 시차. 시차는 분 단위로 계산해 30분·45분 시차도 그대로 보여 준다.
  function tripTimeInfo(timeZone, now = new Date()) {
    const tz = timeZone || SEOUL;
    const seoulTime = T.TripAdapter.localTimeKey(now, SEOUL);
    let localTime = seoulTime, diffMinutes = 0;
    try {
      localTime = T.TripAdapter.localTimeKey(now, tz);
      diffMinutes = Math.round(zoneClockMinutes(now, tz) - zoneClockMinutes(now, SEOUL));
    } catch (_) {
      localTime = seoulTime;
      diffMinutes = 0;
    }
    const span = durationText(Math.abs(diffMinutes));
    const diffLabel = diffMinutes > 0 ? `한국보다 ${span} 빠름 (서울 ${seoulTime})` : diffMinutes < 0 ? `한국보다 ${span} 느림 (서울 ${seoulTime})` : '한국과 시차 없음';
    return { localTime, seoulTime, diffMinutes, diffLabel };
  }

  // 아는 장소일 때만 날씨·고도를 알려 준다(SulsulTravel.PlanTimeline.dayConditions). 모르면 값이 null이고 칩을 그리지 않는다.
  // v2.1.5 전에는 모르는 장소에도 맑은 날씨와 평지 고도를 기본값으로 지어 보여 줬다.
  function weatherInfo(day) {
    const info = T.PlanTimeline.dayConditions(day);
    return {
      weatherBadge: info.weatherBadge,
      altitude: info.altitude,
      isCareNeeded: !!info.isCareNeeded,
      detail: [info.weatherDetail, info.outfitSummary].filter(Boolean).join(' · ')
    };
  }

  function dayExpenseSummary(trip, day) {
    const expenses = (trip.expenses || []).filter(expense => expense.date === day.date && expense.type !== 'income');
    const byCurrency = {};
    let totalKrw = 0;
    expenses.forEach(expense => {
      const curr = expense.curr || expense.currency || 'KRW';
      const amount = Number(expense.amount) || 0;
      byCurrency[curr] = (byCurrency[curr] || 0) + amount;
      const stored = expense.krw != null && expense.krw !== '' && Number.isFinite(Number(expense.krw));
      totalKrw += stored ? Number(expense.krw) : Math.round(amount * getCurrencyRate(curr));
    });
    if (!expenses.length) return { value: '₩0', sub: '지출 기록 없음 (탭하여 등록)' };
    const foreign = Object.keys(byCurrency).filter(curr => curr !== 'KRW');
    let sub = `총 ${expenses.length}건 기록됨`;
    if (foreign.length === 1) {
      const curr = foreign[0], symbol = CURRENCY_INFO[curr]?.symbol || `${curr} `;
      sub = `${symbol}${byCurrency[curr].toLocaleString()} · ${expenses.length}건 기록`;
    } else if (foreign.length > 1) {
      sub = `외화 ${foreign.length}종 포함 · ${expenses.length}건`;
    }
    return { value: `₩${totalKrw.toLocaleString()}`, sub };
  }

  // 예산 소진 속도(calculateBudgetPacing)는 아직 companion-ui.js에 있다. 다음 차례에 옮긴다.
  function pacingMiniHtml(trip) {
    try {
      const pacing = calculateBudgetPacing(trip, trip.wallet || {});
      if (!pacing || !(pacing.totalBudgetKrw > 0)) return '';
      const recommendedHtml = escapeHtml(pacing.dailyRecommendedBudget.toLocaleString());
      return `<div class="hud-pacing-mini" title="권장 일일 예산: ₩${recommendedHtml} (${escapeHtml(pacing.statusLabel)})"><span class="pacing-badge-mini status-${escapeHtml(pacing.statusKey)}">${escapeHtml(pacing.statusLabel)}</span><span class="pacing-rec-val">권장 ₩${recommendedHtml}</span></div>`;
    } catch (_) {
      return '';
    }
  }

  // preview: 오늘이 아닌 날을 보고 있으면 지출·완주 문구를 "이 날"로 부른다. 현지 시각은 늘 지금이다.
  function smartHudHtml(trip, day, { preview = false } = {}) {
    const timeInfo = tripTimeInfo(trip?.timeZone);
    const city = day.city || day.loc || trip.cities?.[0] || '현지';
    const which = preview ? '이 날' : '오늘';
    const expense = dayExpenseSummary(trip, day);
    const activeSpots = (day.spots || []).filter(spot => T.LiveItinerary.active(spot));
    const totalCount = activeSpots.length;
    const doneCount = activeSpots.filter(spot => spot.completed).length;
    const donePct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
    const weather = weatherInfo(day);
    const weatherHtml = (weather.weatherBadge || weather.altitude) ? `<div class="hud-weather-chip ${weather.isCareNeeded ? 'is-care-needed' : ''}" title="${escapeHtml(weather.detail || '')}">
          ${weather.weatherBadge ? `<span class="hud-weather-main"><i class="fa-solid fa-cloud-sun text-amber-400" aria-hidden="true"></i> ${escapeHtml(weather.weatherBadge)}</span>` : ''}
          ${weather.altitude ? `<span class="hud-weather-extra">${escapeHtml(weather.altitude)}</span>` : ''}
        </div>` : '';
    return `
    <section class="today-smart-hud" aria-label="오늘의 현장 스마트 브리핑">
      <div class="today-smart-hud-grid">
        <div class="smart-hud-card hud-card-time">
          <div class="hud-card-header">
            <span class="hud-card-label"><i class="fa-regular fa-clock" aria-hidden="true"></i> 현지 시각</span>
            <span class="hud-city-badge">${escapeHtml(city)}</span>
          </div>
          <div class="hud-card-val" data-today-clock>${escapeHtml(timeInfo.localTime)}</div>
          <div class="hud-card-sub" data-today-offset title="${escapeHtml(timeInfo.diffLabel)}">${escapeHtml(timeInfo.diffLabel)}</div>
        </div>

        <button type="button" class="smart-hud-card hud-card-expense" data-on-click="shell.switchTab" data-tab="expenses" aria-label="${escapeHtml(which)} 지출 확인 (가계부로 이동)">
          <div class="hud-card-header">
            <span class="hud-card-label"><i class="fa-solid fa-wallet" aria-hidden="true"></i> ${escapeHtml(which)} 지출</span>
            <span class="hud-link-arrow"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span>
          </div>
          <div class="hud-card-val">${escapeHtml(expense.value)}</div>
          <div class="hud-card-sub" title="${escapeHtml(expense.sub)}">${escapeHtml(expense.sub)}</div>
          ${pacingMiniHtml(trip)}
        </button>
      </div>

      <div class="today-smart-hud-footer">
        <div class="hud-progress-wrap">
          <div class="hud-progress-meta">
            <span class="hud-progress-label"><i class="fa-solid fa-list-check" aria-hidden="true"></i> ${escapeHtml(which)} 일정 완주</span>
            <span class="hud-progress-stat"><b>${doneCount}</b>/${totalCount} 완료 (${donePct}%)</span>
          </div>
          <div class="hud-progress-bar" role="progressbar" aria-valuenow="${donePct}" aria-valuemin="0" aria-valuemax="100">
            <div class="hud-progress-fill" style="width:${donePct}%"></div>
          </div>
        </div>
        ${weatherHtml}
      </div>
    </section>
  `;
  }

  function emptyTripHtml() {
    return `
      <div class="companion-bento-empty">
        <div class="empty-icon-wrap"><i class="fa-solid fa-map-location-dot"></i></div>
        <h4 class="companion-empty-title">아직 생성된 여행 계획이 없어요</h4>
        <p class="companion-empty-desc">큰 계획 탭에서 첫 일정을 만들거나, AI 일정 스튜디오에서 순식간에 맞춤 일정을 생성해 보세요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="draftStudio.open"><i class="fa-solid fa-wand-magic-sparkles"></i> AI 일정 생성하기</button>
          <button type="button" class="companion-button" data-on-click="shell.switchTab" data-tab="plan"><i class="fa-solid fa-calendar-plus"></i> 직접 일정 만들기</button>
        </div>
      </div>
    `;
  }

  function actionDeckHtml(dayIndex, nextIndex) {
    return `
    <div class="today-bento-actions-deck no-print" aria-label="현장 빠른 액션 덱">
      <button type="button" class="bento-action-pill pill-sos" data-on-click="companionModals.openSos" title="긴급 SOS 비상 연락망 & 의사소통">
        <i class="fa-solid fa-triangle-exclamation animate-pulse"></i> <span>긴급 SOS</span>
      </button>
      <button type="button" class="bento-action-pill" data-on-click="companionModals.openTaxi" data-day="${Number(dayIndex)}" data-spot="${nextIndex >= 0 ? Number(nextIndex) : 0}" title="현지어 기사님 카드">
        <i class="fa-solid fa-taxi text-amber-500"></i> <span>기사님 카드</span>
      </button>
      <button type="button" class="bento-action-pill pill-capsule" data-on-click="capsule.open" title="1-Tap 길거리 음성/사진 퀵 캡슐">
        <i class="fa-solid fa-microphone text-rose-500"></i> <span>퀵 캡슐</span>
      </button>
      <button type="button" class="bento-action-pill" data-on-click="companionModals.openMagazine" title="에디토리얼 스토리 매거진">
        <i class="fa-solid fa-book-open-reader text-indigo-500"></i> <span>스토리 매거진</span>
      </button>
      <button type="button" class="bento-action-pill" data-on-click="shell.switchTab" data-tab="expenses" title="가계부 및 퀵 환율 계산기">
        <i class="fa-solid fa-coins text-emerald-500"></i> <span>환율·지출</span>
      </button>
    </div>
  `;
  }

  function emptyTimelineHtml(dayIndex, celebrate) {
    if (celebrate) return `
      <div class="companion-bento-empty is-celebration">
        <div class="empty-icon-wrap"><i class="fa-solid fa-flag-checkered"></i></div>
        <h4 class="companion-empty-title">오늘의 모든 일정을 완주했어요! 🎉</h4>
        <p class="companion-empty-desc">오늘 만난 멋진 순간들과 기억들을 매거진이나 일기로 생생하게 간직해 보세요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="companionModals.openMagazine"><i class="fa-solid fa-book-open-reader"></i> 스토리 매거진 보기</button>
          <button type="button" class="companion-button" data-on-click="capsule.open"><i class="fa-solid fa-microphone"></i> 오늘의 감상 남기기</button>
          <button type="button" class="companion-button" data-on-click="today.openJournal" data-day="${Number(dayIndex)}"><i class="fa-solid fa-pen-fancy"></i> 하루 회고 작성</button>
        </div>
      </div>
    `;
    return `
      <div class="companion-bento-empty">
        <div class="empty-icon-wrap"><i class="fa-regular fa-compass"></i></div>
        <h4 class="companion-empty-title">아직 일정이 비어있는 하루예요</h4>
        <p class="companion-empty-desc">새로운 설렘으로 이 날을 채워보세요. 가고 싶은 장소를 추가하거나 지도에서 명소를 둘러보실 수 있어요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(dayIndex)}"><i class="fa-solid fa-plus"></i> 첫 일정 추가하기</button>
          <button type="button" class="companion-button" data-on-click="capsule.open"><i class="fa-solid fa-microphone"></i> 음성 캡슐로 기록</button>
          <button type="button" class="companion-button" data-on-click="today.openMap"><i class="fa-solid fa-map-pin"></i> 추천 명소 지도</button>
        </div>
      </div>
    `;
  }

  const REASONS = Object.freeze([
    ['🌧️ 비가 와요', '비가 와서 실내 위주로 변경'],
    ['⏳ 이동 지연', '교통 지연으로 남은 동선을 조정'],
    ['☕ 쉬고 싶어요', '휴식 시간을 늘리고 무리하지 않는 일정으로 변경']
  ]);

  function nextActionsHtml(dayIndex, nextIndex, hasNext) {
    const dayIdx = Number(dayIndex);
    if (!hasNext) return `<button type="button" class="companion-button companion-primary" data-on-click="today.moment" data-day="${dayIdx}">+ 순간 기록</button><button type="button" class="companion-button" data-on-click="today.openJournal" data-day="${dayIdx}">하루 회고</button>`;
    const spotIdx = Number(nextIndex);
    return `<button type="button" class="companion-button companion-primary" data-on-click="today.directions" data-day="${dayIdx}" data-spot="${spotIdx}"><i class="fa-solid fa-location-arrow" aria-hidden="true"></i> 길찾기</button><button type="button" class="companion-button" data-on-click="companionModals.openTaxi" data-day="${dayIdx}" data-spot="${spotIdx}"><i class="fa-solid fa-taxi" aria-hidden="true"></i> 기사님</button><button type="button" class="companion-button" data-on-click="today.record" data-day="${dayIdx}" data-spot="${spotIdx}"><i class="fa-solid fa-book-open" aria-hidden="true"></i> 기록</button><button type="button" class="companion-button" data-on-click="today.complete" data-day="${dayIdx}" data-spot="${spotIdx}"><i class="fa-solid fa-check" aria-hidden="true"></i> 완료</button>`;
  }

  // 지금 시각에 다음 일정이 진행 중인지(오늘 화면일 때만).
  function nextIsActive(next, preview, localTime) {
    if (!next?.time || preview) return false;
    const range = parseTimeRange(next.time);
    return !!range && spotPhase(range, minutesOf(localTime)).phase === 'active';
  }

  function render() {
    const trip = getActiveTrip();
    const target = container();
    if (!trip || !target) return;
    ensureClock();
    if (!trip.days?.length) {
      target.innerHTML = emptyTripHtml();
      rendered = { tripId: trip.id, dateKey: T.TripAdapter.localDateKey(new Date(), trip.timeZone) };
      return;
    }
    const selected = State.companionTodaySelection;
    const dayIndex = selected?.tripId === trip.id && trip.days[selected.dayIndex] ? selected.dayIndex : T.TripAdapter.resolveTodayDayIndex(trip);
    State.activeTodayDayIndex = dayIndex;
    const day = trip.days[dayIndex];
    const live = spot => T.LiveItinerary.active(spot);
    const retired = spot => T.ScheduleChange.retired(spot);
    const nextIndex = (day.spots || []).findIndex(spot => !spot.completed && !retired(spot));
    const next = day.spots?.[nextIndex];
    const doneCount = (day.spots || []).filter(spot => spot.completed).length;
    const liveCount = (day.spots || []).filter(live).length;
    const now = new Date();
    const today = T.TripAdapter.localDateKey(now, trip.timeZone);
    const localTime = T.TripAdapter.localTimeKey(now, trip.timeZone);
    const preview = day.date !== today;
    const indexed = (day.spots || []).map((spot, spotIndex) => ({ spot, spotIndex }));
    const pending = indexed.filter(item => !item.spot.completed && !retired(item.spot));
    const completed = indexed.filter(item => item.spot.completed && live(item.spot));
    const retiredItems = indexed.filter(item => retired(item.spot));
    const title = next ? next.title || next.name || '일정 제목 미정' : (day.spots?.length ? '남은 예정이 없어요' : '이 하루는 아직 비어 있어요');
    const timelineHtml = companionTimeline(pending, dayIndex, { today: true }) || emptyTimelineHtml(dayIndex, completed.length > 0);
    const reasonsHtml = REASONS.map(([label, reason]) => `<button type="button" data-on-click="today.adjust" data-day="${Number(dayIndex)}" data-reason="${escapeHtml(reason)}">${escapeHtml(label)}</button>`).join('');
    const pickerHtml = companionDayPicker(trip.days.map((item, index) => ({ day: item, dayIndex: index })), dayIndex, 'today');
    const toolbarHtml = renderLiveToolbar(dayIndex);
    const completedHtml = completed.map(item => companionSpot(item.spot, dayIndex, item.spotIndex, { today: true })).join('');
    const retiredHtml = retiredItems.map(item => companionSpot(item.spot, dayIndex, item.spotIndex)).join('');

    target.innerHTML = `<div class="companion-section-title"><h3>하루의 여행</h3><div class="flex items-center gap-1.5"><button type="button" class="companion-button" data-on-click="shell.switchTab" data-tab="expenses"><i class="fa-solid fa-wallet" aria-hidden="true"></i> 지출</button><button type="button" class="companion-button" data-on-click="today.openMap"><i class="fa-solid fa-map" aria-hidden="true"></i> 지도</button></div></div>
    ${pickerHtml}
    ${preview ? `<p class="companion-preview">${day.date < today ? '지난 여행일을 보고 있어요' : '미리 보는 하루'} · ${escapeHtml(day.date)}</p>` : ''}
    <section class="companion-next ${nextIsActive(next, preview, localTime) ? 'is-active' : ''}">
      <div class="companion-next-header">
        <p class="companion-eyebrow">${next ? 'NEXT STOP · 다음 일정' : 'YOUR DAY · 하루의 기록'}</p>
        ${countdownBadgeHtml(next, day, today, localTime)}
      </div>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(next?.time || companionDate(day.date))} · ${escapeHtml(day.city || day.loc || '여행')} · ${doneCount}/${liveCount} 완료</p>
      <div class="companion-next-actions">${nextActionsHtml(dayIndex, nextIndex, !!next)}</div>
    </section>
    ${actionDeckHtml(dayIndex, nextIndex)}
    ${smartHudHtml(trip, day, { preview })}
    ${toolbarHtml}
    <div class="companion-change-reason" aria-label="상황에 맞게 일정 조정">${reasonsHtml}<button type="button" data-on-click="scheduleTuning.open" data-day="${Number(dayIndex)}">⚙️ 직접 조정</button></div>
    <div class="companion-section-title"><h3>하루의 흐름</h3><button type="button" class="companion-button" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(dayIndex)}">+ 일정 추가</button></div>
    <div class="companion-timeline">${timelineHtml}</div>
    ${completed.length ? `<details class="companion-completed"><summary>완료한 일정 ${Number(completed.length)}개 보기</summary>${completedHtml}</details>` : ''}
    ${retiredItems.length ? `<details class="companion-cancelled"><summary>보관·취소·나중에 갈 곳 ${Number(retiredItems.length)}개 보기</summary>${retiredHtml}</details>` : ''}
    <button type="button" class="companion-button companion-record" data-on-click="today.moment" data-day="${Number(dayIndex)}">+ 생각날 때 순간 기록</button>`;
    rendered = { tripId: trip.id, dateKey: today };
  }

  // 시계: 분이 바뀔 때마다 시각·시차·배지만 바꾼다. 여행이 바뀌었거나 여행지 날짜가 넘어가면 다시 그린다.
  function tick() {
    const target = container();
    if (State.activeTab !== 'today' || !target || target.offsetParent === null) return;
    const trip = getActiveTrip();
    if (!trip) return;
    const now = new Date();
    const today = T.TripAdapter.localDateKey(now, trip.timeZone);
    if (!rendered || rendered.tripId !== trip.id || rendered.dateKey !== today) { render(); return; }
    if (!trip.days?.length) return;
    const info = tripTimeInfo(trip.timeZone, now);
    const clock = target.querySelector('[data-today-clock]');
    if (clock) clock.textContent = info.localTime;
    const offset = target.querySelector('[data-today-offset]');
    if (offset) { offset.textContent = info.diffLabel; offset.title = info.diffLabel; }
    const day = trip.days[State.activeTodayDayIndex];
    if (!day) return;
    const next = (day.spots || []).find(spot => !spot.completed && !T.ScheduleChange.retired(spot));
    const preview = day.date !== today;
    const badge = target.querySelector('.companion-next-header .companion-countdown-badge');
    if (badge) badge.outerHTML = countdownBadgeHtml(next, day, today, info.localTime);
    target.querySelector('.companion-next')?.classList.toggle('is-active', nextIsActive(next, preview, info.localTime));
  }

  function scheduleTick() {
    clockTimer = root.setTimeout(() => { tick(); scheduleTick(); }, 60000 - (Date.now() % 60000) + 250);
  }

  // 처음 그릴 때 한 번 켠다. 화면으로 돌아오면(잠금 해제·탭 전환) 곧바로 맞춘다.
  function ensureClock() {
    if (clockTimer) return;
    scheduleTick();
    root.document.addEventListener('visibilitychange', () => { if (!root.document.hidden) tick(); });
  }

  function selectDay(dayIndex) {
    const trip = getActiveTrip();
    if (!trip?.days?.[dayIndex]) return;
    State.companionTodaySelection = { tripId: trip.id, dayIndex };
    render();
    container()?.querySelector('.companion-day-picker [aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  async function complete(dayIndex, spotIndex, event) {
    await T.ScheduleTuning.toggleSpotCompleted(dayIndex, spotIndex, event);
    render();
  }

  // 상황 버튼: 일정 튜닝 창을 그 날로 열고 사유를 미리 채운다(창을 열 때 사유 칸이 비워지므로 연 뒤에 채운다).
  function adjust(dayIndex, reason) {
    T.ScheduleTuning.openScheduleTuningModal(dayIndex);
    const input = root.document.getElementById('tuning-reason-input');
    if (input) input.value = reason;
  }

  function openJournal(dayIndex) {
    switchTab('journal');
    T.JournalTab.selectDay(dayIndex);
  }

  const api = Object.freeze({ render, selectDay, complete, adjust, tick, parseTimeRange, countdownBadgeHtml, tripTimeInfo, weatherInfo, smartHudHtml });
  T.TodayView = api;

  T.UiActions.define('today', {
    selectDay: element => selectDay(Number(element.dataset.day)),
    directions: element => openCompanionDirections(Number(element.dataset.day), Number(element.dataset.spot)),
    record: (element, event) => openActivityJournal(Number(element.dataset.day), Number(element.dataset.spot), event),
    complete: (element, event) => complete(Number(element.dataset.day), Number(element.dataset.spot), event),
    moment: element => openMomentJournal(Number(element.dataset.day)),
    openJournal: element => openJournal(Number(element.dataset.day)),
    adjust: element => adjust(Number(element.dataset.day), element.dataset.reason || ''),
    openMap: () => navigateToInteractiveMap()
  });
})(typeof window !== 'undefined' ? window : globalThis);
