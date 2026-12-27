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
 * v2.8.8: 현지 시각·시차·남은 시간은 domain/trip-zone.js에 묻는다. 여행에 적힌 시간대만 보던 때는 적는 곳이 없어 늘 '한국과 시차 없음'이었다.
 * 셸·다른 파일의 함수(getActiveTrip·escapeHtml·switchTab·SulsulTravel.SpotCards(일정 카드·날짜 고르기 줄, v2.3.2)·
 * renderLiveToolbar·openActivityJournal·openMomentJournal·navigateToInteractiveMap·
 * CURRENCY_INFO·SulsulTravel.BudgetPacing)와 전역 State는 부를 때 찾는다.
 * v3.0.1: 위에서부터 현장 카드(시각·남은 시간·오늘 쓴 돈) → 다음 일정 → 하루의 흐름 → 일정 다듬기 순서다. 모양은 css/trip-day.css에 있다.
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. 시계는 처음 그릴 때 켠다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const CONTAINER_ID = 'today-overview-container';
  const DAY_MINUTES = 24 * 60;
  let clockTimer = null;
  let rendered = null; // 마지막으로 그린 화면: {tripId, dateKey} (dateKey는 여행지 현지 날짜)

  const pad = value => String(value).padStart(2, '0');
  const container = () => root.document.getElementById(CONTAINER_ID);
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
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
    // '+1일 05:30'처럼 다음 날 새벽에 시작하는 일정
    const later = Number(/^\s*\+(\d)일/.exec(timeStr)?.[1] || 0) * DAY_MINUTES, startMinutes = later + startH * 60 + startM;
    let endMinutes = null, endTimeStr = null;
    if (matches.length > 1) {
      const endH = Number(matches[1][1]), endM = Number(matches[1][2]);
      if (endH <= 23 && endM <= 59) {
        endMinutes = later + endH * 60 + endM;
        endTimeStr = `${pad(endH)}:${pad(endM)}`;
        if (endMinutes < startMinutes) endMinutes += DAY_MINUTES;
      }
    }
    return { startMinutes, endMinutes, startTimeStr: `${pad(startH)}:${pad(startM)}`, endTimeStr, overnight: endMinutes != null && endMinutes >= DAY_MINUTES };
  }

  // 지금 이 일정이 어디쯤인지: before(시작 전) · active(진행 중) · passed(끝난 뒤). 끝 시각이 없으면 1시간짜리로 본다.
  function spotPhase(range, curMinutes, realEnd = null) {
    const end = realEnd ?? range.endMinutes ?? range.startMinutes + 60;
    if (curMinutes < range.startMinutes) return { phase: 'before', minutes: range.startMinutes - curMinutes, end };
    if (curMinutes <= end) return { phase: 'active', minutes: 0, end };
    return { phase: 'passed', minutes: curMinutes - end, end };
  }

  const durationText = minutes => {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return [h ? `${h}시간` : '', m ? `${m}분` : ''].filter(Boolean).join(' ');
  };

  // at: 그 일정이 있는 곳의 지금 시각('10:30') 또는 {now, end}(그날 0시부터의 분, nextMoment)
  function countdownBadgeHtml(next, day, today, at) {
    if (!day) return '';
    if (day.date !== today) {
      if (day.date < today) return `<span class="companion-countdown-badge is-past">${iconHtml('clock')} 지난 여행일</span>`;
      const diffDays = Math.max(1, Math.round((new Date(`${day.date}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000));
      return `<span class="companion-countdown-badge is-future">${iconHtml('calendar')} D-${Number(diffDays)}</span>`;
    }
    if (!next) {
      const activeSpots = (day.spots || []).filter(spot => T.LiveItinerary.active(spot));
      if (activeSpots.length && activeSpots.every(spot => spot.completed)) return `<span class="companion-countdown-badge is-completed">${iconHtml('flag')} 오늘 일정 완주!</span>`;
      return `<span class="companion-countdown-badge is-empty">${iconHtml('compass')} 여정 준비 중</span>`;
    }
    if (!next.time) return `<span class="companion-countdown-badge is-next">${iconHtml('pin')} 다음 목적지</span>`;
    const range = parseTimeRange(next.time);
    if (!range) return `<span class="companion-countdown-badge is-next">${iconHtml('pin')} ${escapeHtml(next.time)}</span>`;
    const {phase, minutes, end} = typeof at === 'string' ? spotPhase(range, minutesOf(at)) : spotPhase(range, at.now, at.end);
    const startHtml = escapeHtml(range.startTimeStr);
    if (phase === 'before') {
      if (minutes <= 60) return `<span class="companion-countdown-badge is-urgent" title="예정 시작 시각: ${startHtml}">${iconHtml('clock')} ${Number(minutes)}분 뒤 시작</span>`;
      return `<span class="companion-countdown-badge is-upcoming" title="예정 시작 시각: ${startHtml}">${iconHtml('clock')} ${escapeHtml(durationText(minutes))} 남음</span>`;
    }
    if (phase === 'active') {
      const endHtml = escapeHtml(range.endTimeStr || `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`);
      return `<span class="companion-countdown-badge is-active" title="진행 중: ${startHtml}~${endHtml}">${iconHtml('clock')} 지금 진행 중 (${startHtml}~${endHtml})</span>`;
    }
    return `<span class="companion-countdown-badge is-passed" title="예정 시각: ${startHtml}">${iconHtml('alert')} 예정 시각 ${escapeHtml(durationText(minutes))} 지남</span>`;
  }

  // 여행지의 지금 시각과 한국과의 시차. 시간대를 모르는 곳이면 지어내지 않고 휴대폰 시각이라고 밝힌다(v2.8.8).
  function tripTimeInfo(timeZone, now = new Date()) {
    if (!timeZone) return { localTime: T.TripAdapter.localTimeKey(now), diffLabel: '시차를 몰라 휴대폰 시각이에요' };
    const { time, gap } = T.TripZone.clock(timeZone, now), label = T.TripZone.gapText(gap);
    return { localTime: time, diffLabel: label ? `${label} (서울 ${T.TripAdapter.localTimeKey(now, T.TripZone.SEOUL)})` : '한국과 시차 없음' };
  }
  // 국내 여행에서는 시차를 말할 일이 없다. 그 자리에 오늘 날짜를 보인다(v3.0.0).
  function clockInfo(trip, day, now = new Date()) {
    const info = tripTimeInfo(T.TripZone.zoneFor(trip, day, null), now);
    if (!T.TripCities.isHome(trip)) return { ...info, label: '현지 시각' };
    return { ...info, label: '지금 시각', diffLabel: new Intl.DateTimeFormat('ko-KR', { timeZone: T.TripZone.SEOUL, month: 'long', day: 'numeric', weekday: 'long' }).format(now) };
  }
  // 다음 일정까지 얼마나 남았는지는 그 일정이 있는 곳의 시계로 센다. 인천에서 떠나는 비행은 한국 시각이다.
  function nextMoment(trip, day, next, now) {
    const range = parseTimeRange(next?.time);
    return (range && T.TripZone.progress(trip, day, next, { start: range.startMinutes, end: range.endMinutes }, now)) || { now: minutesOf(T.TripAdapter.localTimeKey(now, trip.timeZone)), end: null };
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
    const byCurrency = {}, base = T.CurrencyWallets.baseOf(trip);
    let totalKrw = 0, total = 0;
    expenses.forEach(expense => {
      const curr = expense.curr || expense.currency || 'KRW';
      const amount = Number(expense.amount) || 0;
      byCurrency[curr] = (byCurrency[curr] || 0) + amount;
      totalKrw += T.BudgetPacing.expenseKrw(expense);
      total += T.BudgetPacing.expenseIn(expense, base);
    });
    const value = T.CurrencyWallets.formatAmount(total, base);
    if (!expenses.length) return { value, sub: '아직 적은 지출이 없어요', spent: 0 };
    // 외화로 셈하는 여행이면 그 통화를 크게, 원화를 작게 적는다(v3.0.3).
    if (base !== 'KRW') return { value, sub: `≈ ₩${Math.round(totalKrw).toLocaleString()} · ${expenses.length}건 기록`, spent: total };
    const foreign = Object.keys(byCurrency).filter(curr => curr !== 'KRW');
    let sub = `총 ${expenses.length}건 기록됨`;
    if (foreign.length === 1) {
      const curr = foreign[0], symbol = CURRENCY_INFO[curr]?.symbol || `${curr} `;
      sub = `${symbol}${byCurrency[curr].toLocaleString()} · ${expenses.length}건 기록`;
    } else if (foreign.length > 1) {
      sub = `외화 ${foreign.length}종 포함 · ${expenses.length}건`;
    }
    return { value, sub, spent: total };
  }

  // 현장 카드 한 장(v3.0.1): 지금 시각과 남은 시간, 그날 쓴 돈과 하루 권장 금액. 날씨·고도는 아는 곳일 때만 한 줄 더 있다.
  // preview: 오늘이 아닌 날을 보고 있으면 지출 문구를 "이 날"로 부르고 막대도 그날 쓴 돈으로 그린다. 지난 날에는 권장 금액이 없다. 시각은 늘 지금이다.
  function smartHudHtml(trip, day, { preview = false, past = false, badgeHtml = '' } = {}) {
    const timeInfo = clockInfo(trip, day);
    const city = day.city || day.loc || trip.cities?.[0] || '여행지';
    const which = preview ? '이 날' : '오늘';
    const expense = dayExpenseSummary(trip, day);
    const pace = past ? null : T.BudgetPacing.mini(trip, preview ? expense.spent : null), paceHtml = pace?.textHtml || '', barHtml = pace?.barHtml || '';
    const weather = weatherInfo(day);
    const weatherHtml = (weather.weatherBadge || weather.altitude) ? `<p class="hud-weather-chip ${weather.isCareNeeded ? 'is-care-needed' : ''}" title="${escapeHtml(weather.detail || '')}">
        ${iconHtml(weather.isCareNeeded ? 'alert' : 'cloud')} ${weather.weatherBadge ? `<span class="hud-weather-main">${escapeHtml(weather.weatherBadge)}</span>` : ''}
        ${weather.altitude ? `<span class="hud-weather-extra">${escapeHtml(weather.altitude)}</span>` : ''}
      </p>` : '';
    const headHtml = preview
      ? `<h3 class="companion-preview">${past ? '지난 여행일을 보고 있어요' : '미리 보는 하루'} · ${escapeHtml(day.date)}</h3>`
      : '<h3>오늘의 현장</h3>';
    return `
    <section class="today-smart-hud" aria-label="현장 정보">
      <div class="hud-head">${headHtml}<span class="hud-city-badge">${iconHtml('pin')} ${escapeHtml(city)}</span></div>
      <div class="hud-now">
        <p class="hud-clock"><span class="hud-card-label">${escapeHtml(timeInfo.label)}</span> <strong data-today-clock>${escapeHtml(timeInfo.localTime)}</strong> <span data-today-offset>${escapeHtml(timeInfo.diffLabel)}</span></p>
        ${badgeHtml}
      </div>
      <button type="button" class="hud-card-expense" data-on-click="shell.switchTab" data-tab="expenses">
        <span class="hud-money"><span><span class="hud-card-label">${escapeHtml(which)} 지출</span> <strong class="hud-card-val">${escapeHtml(expense.value)}</strong></span>${paceHtml}</span>${barHtml}
        <span class="hud-card-sub">${escapeHtml(expense.sub)}</span><span class="sr-only">지출 탭으로 이동</span>
      </button>
      ${weatherHtml}
    </section>
  `;
  }

  function emptyTripHtml() {
    return `
      <div class="companion-bento-empty">
        ${T.TravelSpirit.poseHtml('map')}
        <h4 class="companion-empty-title">아직 생성된 여행 계획이 없어요</h4>
        <p class="companion-empty-desc">일정 탭에서 첫 일정을 만들거나, AI 일정 스튜디오에서 맞춤 일정을 만들어 보세요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="draftStudio.open">${iconHtml('spark')} AI 일정 만들기</button>
          <button type="button" class="companion-button" data-on-click="shell.switchTab" data-tab="plan">${iconHtml('calendar')} 직접 일정 만들기</button>
        </div>
      </div>
    `;
  }

  function emptyTimelineHtml(dayIndex, celebrate) {
    if (celebrate) return `
      <div class="companion-bento-empty is-celebration">
        ${T.TravelSpirit.poseHtml('pin')}
        <h4 class="companion-empty-title">오늘의 모든 일정을 완주했어요!</h4>
        <p class="companion-empty-desc">오늘 만난 순간들을 하루 회고나 매거진으로 간직해 보세요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="today.openJournal" data-day="${Number(dayIndex)}">${iconHtml('pencil')} 하루 회고 작성</button>
          <button type="button" class="companion-button" data-on-click="capsule.open">${iconHtml('mic')} 오늘의 감상 남기기</button>
          <button type="button" class="companion-button" data-on-click="companionModals.openMagazine">${iconHtml('book')} 스토리 매거진 보기</button>
        </div>
      </div>
    `;
    return `
      <div class="companion-bento-empty">
        ${T.TravelSpirit.poseHtml('map')}
        <h4 class="companion-empty-title">아직 일정이 비어 있는 하루예요</h4>
        <p class="companion-empty-desc">가고 싶은 장소를 추가하거나 지도에서 둘러보고 이 날을 채워 보세요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(dayIndex)}">${iconHtml('plus')} 첫 일정 추가하기</button>
          <button type="button" class="companion-button" data-on-click="capsule.open">${iconHtml('mic')} 음성 캡슐로 기록</button>
          <button type="button" class="companion-button" data-on-click="today.openMap">${iconHtml('map')} 지도에서 찾기</button>
        </div>
      </div>
    `;
  }

  // [아이콘, 단추 글, 일정 튜닝 창에 미리 채울 사유]
  const REASONS = Object.freeze([
    ['rain', '비가 와요', '비가 와서 실내 위주로 변경'],
    ['clock', '이동 지연', '교통 지연으로 남은 동선을 조정'],
    ['cup', '쉬고 싶어요', '휴식 시간을 늘리고 무리하지 않는 일정으로 변경']
  ]);

  // 네 버튼은 다음 일정 카드에만 둔다(v2.6.8). 아래 '하루의 흐름' 카드는 완료와 더보기만 보인다.
  // 남은 일정이 없어도 숙소로 돌아갈 때 쓰도록 마지막 일정의 기사님 카드를 남긴다.
  function nextActionsHtml(dayIndex, nextIndex, spotCount) {
    const spotHtml = Number(nextIndex < 0 ? spotCount - 1 : nextIndex), dayHtml = Number(dayIndex);
    const taxiHtml = spotHtml < 0 ? '' : `<button type="button" class="companion-button" data-on-click="companionModals.openTaxi" data-day="${dayHtml}" data-spot="${spotHtml}">${iconHtml('car')} <span>기사님</span></button>`;
    if (nextIndex < 0) return `<button type="button" class="companion-button" data-on-click="today.moment" data-day="${dayHtml}">${iconHtml('camera')} <span>순간 기록</span></button><button type="button" class="companion-button" data-on-click="today.openJournal" data-day="${dayHtml}">${iconHtml('pencil')} <span>하루 회고</span></button>${taxiHtml}`;
    return `<button type="button" class="companion-button" data-on-click="today.directions" data-day="${dayHtml}" data-spot="${spotHtml}">${iconHtml('compass')} <span>길찾기</span></button>${taxiHtml}<button type="button" class="companion-button" data-on-click="today.record" data-day="${dayHtml}" data-spot="${spotHtml}">${iconHtml('pencil')} <span>기록</span></button><button type="button" class="companion-button" data-on-click="today.complete" data-day="${dayHtml}" data-spot="${spotHtml}">${iconHtml('done')} <span>완료</span></button>`;
  }

  // 다음 일정 카드의 윗줄과 아랫줄. 시작 시각은 윗줄에, 끝 시각이 있으면 전체 시간을 아랫줄에 적는다.
  const nextLabel = active => active ? '지금 일정' : '다음 일정';
  function nextHtml(day, next, active, actionsHtml) {
    const title = next ? next.title || next.name || '일정 제목 미정' : (day.spots?.length ? '남은 예정이 없어요' : '이 하루는 아직 비어 있어요');
    const time = String(next?.time || ''), start = time.split('~')[0].trim();
    const where = [next ? (time.includes('~') ? time : '') : T.SpotCards.date(day.date), day.city || day.loc || '여행'].filter(Boolean).join(' · ');
    return `<section class="companion-next ${active ? 'is-active' : ''}">
      <p class="companion-eyebrow">${next ? `<span data-next-label>${escapeHtml(nextLabel(active))}</span>${start ? ` · ${escapeHtml(start)}` : ''}` : '하루의 기록'}</p>
      <div class="companion-next-title">${next ? T.TravelSpirit.spotIconHtml(next) : iconHtml('book')}<h3>${escapeHtml(title)}</h3></div>
      <p class="companion-next-where">${escapeHtml(where)}</p>
      <div class="companion-next-actions">${actionsHtml}</div>
    </section>`;
  }

  // 지금 시각에 다음 일정이 진행 중인지(오늘 화면일 때만).
  function nextIsActive(next, preview, moment) {
    if (!next?.time || preview) return false;
    const range = parseTimeRange(next.time);
    return !!range && spotPhase(range, moment.now, moment.end).phase === 'active';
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
    const preview = day.date !== today, moment = nextMoment(trip, day, next, now);
    const indexed = (day.spots || []).map((spot, spotIndex) => ({ spot, spotIndex }));
    const pending = indexed.filter(item => !item.spot.completed && !retired(item.spot));
    const completed = indexed.filter(item => item.spot.completed && live(item.spot));
    const retiredItems = indexed.filter(item => retired(item.spot));
    const editing = Boolean(State.liveOrderEditing), past = day.date < today;
    const timelineHtml = T.SpotCards.timelineHtml(pending, dayIndex, { today: true }) || emptyTimelineHtml(dayIndex, completed.length > 0);
    const reasonsHtml = REASONS.map(([icon, label, reason]) => `<button type="button" class="spirit-chip" data-on-click="today.adjust" data-day="${Number(dayIndex)}" data-reason="${escapeHtml(reason)}">${iconHtml(icon)} ${escapeHtml(label)}</button>`).join('');
    const pickerHtml = T.SpotCards.dayPickerHtml(trip.days.map((item, index) => ({ day: item, dayIndex: index })), dayIndex, 'today', today);
    const toolbarHtml = renderLiveToolbar(dayIndex);
    const completedHtml = completed.map(item => T.SpotCards.spotHtml(item.spot, dayIndex, item.spotIndex, { today: true })).join('');
    const retiredHtml = retiredItems.map(item => T.SpotCards.spotHtml(item.spot, dayIndex, item.spotIndex)).join('');

    const badgeHtml = countdownBadgeHtml(next, day, today, moment);
    const hudHtml = smartHudHtml(trip, day, { preview, past, badgeHtml });
    const cardHtml = nextHtml(day, next, nextIsActive(next, preview, moment), nextActionsHtml(dayIndex, nextIndex, (day.spots || []).length));
    const tuneHtml = `<section class="today-tune" aria-label="일정 다듬기">
      <h3>일정 다듬기</h3>
      ${editing ? '' : toolbarHtml}
      <div class="companion-change-reason" aria-label="상황에 맞게 일정 조정">${reasonsHtml}<button type="button" class="spirit-chip" data-on-click="scheduleTuning.open" data-day="${Number(dayIndex)}">${iconHtml('sliders')} 직접 조정</button></div>
    </section>`;

    // 일정 줄(.companion-timeline)은 이 칸의 바로 아래 자식이다. 순서를 고치는 동안에는 도구가 줄 위로 올라온다.
    target.innerHTML = `${T.TripDatesUI.noticeHtml(trip)}${hudHtml}
    ${cardHtml}
    <div class="companion-section-title"><h3>하루의 흐름</h3>${liveCount ? `<p class="hud-progress-stat"><span class="hud-progress-label sr-only">${preview ? '이 날' : '오늘'} 일정 완주</span> <b>${Number(doneCount)}</b>/${Number(liveCount)} 완료</p>` : ''}<div>${liveCount ? `<button type="button" class="spirit-chip" data-on-click="tripText.open" data-day="${Number(dayIndex)}" aria-label="이 날 일정을 글로 보내기">${iconHtml('send')}<span>글로 보내기</span></button>` : ''}<button type="button" class="spirit-chip" data-on-click="today.openMap" aria-label="지도로 보기">${iconHtml('map')}<span>지도</span></button></div></div>
    ${pickerHtml}
    ${editing ? toolbarHtml : ''}
    <div class="companion-timeline">${timelineHtml}</div>
    ${completed.length ? `<details class="companion-completed"><summary>완료한 일정 ${Number(completed.length)}개 보기 ${iconHtml('down')}</summary>${completedHtml}</details>` : ''}
    ${retiredItems.length ? `<details class="companion-cancelled"><summary>보관·취소·나중에 갈 곳 ${Number(retiredItems.length)}개 보기 ${iconHtml('down')}</summary>${retiredHtml}</details>` : ''}
    ${tuneHtml}
    <button type="button" class="companion-button companion-record" data-on-click="today.moment" data-day="${Number(dayIndex)}">${iconHtml('camera')} 생각날 때 순간 기록</button>`;
    T.SpotCards.revealDay(target);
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
    const day = trip.days[State.activeTodayDayIndex];
    if (!day) return;
    const info = clockInfo(trip, day, now);
    const clock = target.querySelector('[data-today-clock]');
    if (clock) clock.textContent = info.localTime;
    const offset = target.querySelector('[data-today-offset]');
    if (offset) offset.textContent = info.diffLabel;
    const next = (day.spots || []).find(spot => !spot.completed && !T.ScheduleChange.retired(spot));
    const preview = day.date !== today, moment = nextMoment(trip, day, next, now);
    const badge = target.querySelector('.today-smart-hud .companion-countdown-badge');
    if (badge) badge.outerHTML = countdownBadgeHtml(next, day, today, moment);
    const active = nextIsActive(next, preview, moment), label = target.querySelector('[data-next-label]');
    target.querySelector('.companion-next')?.classList.toggle('is-active', active);
    if (label) label.textContent = nextLabel(active);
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
    // 날짜 줄은 다음 일정 카드 아래에 있다. 위의 두 카드 높이가 바뀌어도 누른 자리가 움직이지 않게 그만큼 되돌린다.
    const topOf = () => container()?.querySelector('.companion-day-picker')?.getBoundingClientRect().top || 0, before = topOf();
    render();
    if (before) root.scrollBy({ top: topOf() - before, behavior: 'instant' });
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
    directions: element => T.SpotCards.openDirections(Number(element.dataset.day), Number(element.dataset.spot)),
    record: (element, event) => openActivityJournal(Number(element.dataset.day), Number(element.dataset.spot), event),
    complete: (element, event) => complete(Number(element.dataset.day), Number(element.dataset.spot), event),
    moment: element => openMomentJournal(Number(element.dataset.day)),
    openJournal: element => openJournal(Number(element.dataset.day)),
    adjust: element => adjust(Number(element.dataset.day), element.dataset.reason || ''),
    openMap: () => navigateToInteractiveMap()
  });
})(typeof window !== 'undefined' ? window : globalThis);
