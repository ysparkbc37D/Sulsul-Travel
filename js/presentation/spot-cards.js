/* 일정 카드·하루 일정 줄·날짜 고르기 줄 (v2.3.2, 계획 4단계 23차).
 * js/presentation/companion-ui.js에서 옮겼다. 거점 상세(plan-blocks.js의 renderDetail)와 오늘 화면(today-view.js)이 함께 쓴다.
 * 예전 이름 → 새 이름:
 *   companionDate → date, companionDayPicker → dayPickerHtml, detectSpotCategoryKind → kind,
 *   renderCityTransitionBridge → bridgeHtml, companionSpot → spotHtml, companionTimeline → timelineHtml,
 *   companionMapQuery → mapQuery, openCompanionDirections → openDirections. window 전역 2개(detectSpotCategoryKind·
 *   renderCityTransitionBridge)는 지웠다.
 * 카드와 일정 줄의 인라인 처리기 20곳을 spotCard.* 동작으로 바꿨다. 동작은 다른 파일의 함수(moveCompanionSpotOrder·
 * openScheduleChange·openActivityJournal·openLiveInsert·moveLiveItem·openLiveMove·deferLiveItem·removeLiveItem·
 * restoreLiveItem·SulsulTravel.SpotRealignmentUI)를 부를 때 찾는다.
 * 셸 함수(getActiveTrip·escapeHtml·activityCardHtml)와 SulsulTravel.ScheduleChange·LiveItinerary도 부를 때 찾는다.
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};

  // 'YYYY-MM-DD…' → '7.1'. 날짜가 아니면 받은 글자를 그대로(없으면 '날짜 미정') 돌려준다. 넣는 쪽에서 escape한다.
  function date(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    return match ? `${Number(match[2])}.${Number(match[3])}` : String(value || '날짜 미정');
  }

  // 날짜 고르기 줄. screen이 'today'면 오늘 화면(today.selectDay), 아니면 거점 상세(planBlocks.selectDetailDay)의 날짜를 바꾼다.
  function dayPickerHtml(days, selected, screen) {
    const labelHtml = (day, dayIndex) => `<span>DAY ${Number(day.dayNum || dayIndex + 1)}</span><strong>${escapeHtml(date(day.date))}</strong><small>${escapeHtml(day.city || day.loc || '여행')}</small>`;
    const buttonHtml = ({ day, dayIndex }) => screen === 'today'
      ? `<button type="button" aria-pressed="${dayIndex === selected ? 'true' : 'false'}" data-on-click="today.selectDay" data-day="${Number(dayIndex)}">${labelHtml(day, dayIndex)}</button>`
      : `<button type="button" aria-pressed="${dayIndex === selected ? 'true' : 'false'}" data-on-click="planBlocks.selectDetailDay" data-day="${Number(dayIndex)}">${labelHtml(day, dayIndex)}</button>`;
    return `<div class="companion-day-picker" aria-label="여행 날짜 선택">${days.map(buttonHtml).join('')}</div>`;
  }

  // 일정 유형(숙소 체크인·아웃·짐 보관, 항공·열차·버스·배 이동, 일반).
  function kind(spot) {
    if (!spot) return { kind: 'normal' };
    const cat = String(spot.cat || '').toLowerCase();
    const text = `${spot.title || ''} ${spot.name || ''} ${spot.desc || ''} ${spot.memo || ''}`.toLowerCase();

    const isCheckout = /(체크아웃|checkout|check out)/i.test(text);
    const isLuggage = /(짐\s*맡기|짐\s*보관|코인락커|수하물|luggage|baggage|locker)/i.test(text);
    const isCheckin = (cat === 'lodging' || /(체크인|check-in|check in)/i.test(text)) && !isCheckout;
    const isLodgingGeneral = cat === 'lodging' || /(숙소|호텔|호스텔|리조트|에어비앤비|게스트하우스|hotel|hostel|resort|airbnb)/i.test(text);
    if (isCheckout) return { kind: 'lodging', subType: 'checkout', label: '체크아웃', icon: 'fa-solid fa-suitcase-rolling' };
    if (isCheckin) return { kind: 'lodging', subType: 'checkin', label: '체크인', icon: 'fa-solid fa-key' };
    if (isLuggage) return { kind: 'lodging', subType: 'luggage', label: '짐 보관', icon: 'fa-solid fa-boxes-packing' };
    if (isLodgingGeneral) return { kind: 'lodging', subType: 'stay', label: '숙소', icon: 'fa-solid fa-hotel' };

    const isFlight = cat === 'flight' || /(비행기|항공|공항|탑승|출국|입국|터미널|flight|airport|airline)/i.test(text);
    const isTrain = cat === 'train' || /(기차|열차|ktx|srt|고속철|신칸센|ave|renfe|유로스타|기차역|역사|station|train)/i.test(text);
    const isBus = cat === 'bus' || /(고속버스|시외버스|터미널|리무진|bus terminal|express bus)/i.test(text);
    const isFerry = cat === 'ferry' || /(페리|여객선|유람선|크루즈|항구|선착장|ferry|port|harbor)/i.test(text);
    const isTransitGeneral = cat === 'transport' || /(도시\s*이동|장거리\s*이동|이동\s*구간)/i.test(text);
    if (isFlight) return { kind: 'transit', subType: 'flight', label: '항공/공항', icon: 'fa-solid fa-plane-departure' };
    if (isTrain) return { kind: 'transit', subType: 'train', label: '열차/기차', icon: 'fa-solid fa-train' };
    if (isBus) return { kind: 'transit', subType: 'bus', label: '고속버스', icon: 'fa-solid fa-bus' };
    if (isFerry) return { kind: 'transit', subType: 'ferry', label: '선박/페리', icon: 'fa-solid fa-ship' };
    if (isTransitGeneral) return { kind: 'transit', subType: 'transit', label: '도시 간 이동', icon: 'fa-solid fa-route' };
    return { kind: 'normal' };
  }

  // 전날과 도시가 바뀌는 날 맨 앞의 이동 안내.
  function bridgeHtml(dayIndex) {
    const trip = getActiveTrip();
    if (!trip?.days || dayIndex <= 0) return '';
    const currentDay = trip.days[dayIndex];
    const prevDay = trip.days[dayIndex - 1];
    if (!prevDay?.city || !currentDay?.city || prevDay.city === currentDay.city) return '';
    return `
    <div class="companion-city-bridge" role="region" aria-label="도시 간 이동 안내">
      <div class="city-bridge-icon"><i class="fa-solid fa-plane-departure" aria-hidden="true"></i></div>
      <div class="city-bridge-content">
        <div class="city-bridge-title">
          <span class="city-bridge-name">${escapeHtml(prevDay.city)}</span>
          <i class="fa-solid fa-arrow-right-long text-amber-400" aria-hidden="true"></i>
          <span class="city-bridge-name is-dest">${escapeHtml(currentDay.city)}</span>
          <span class="city-bridge-tag">도시 이동일</span>
        </div>
        <p class="city-bridge-desc">체크아웃 시간 및 도시 간 이동 교통편(항공/기차/버스) 출발 시각을 확인하세요.</p>
      </div>
    </div>
  `;
  }

  const isRetired = spot => T.ScheduleChange.retired(spot);

  function statusText(spot) {
    if (spot.removed) return '일정에서 제거';
    if (spot.deferred) return '나중에 갈 곳';
    if (spot.completed) return '방문 완료';
    if (spot.cancelled) return '취소';
    if (spot.skipped) return '건너뜀';
    if (spot.fixed) return '고정 일정';
    return '';
  }

  // 날짜·카드 번호를 data-*로 단 버튼의 공통 속성.
  const posAttrHtml = (dayIndex, spotIndex) => `data-day="${Number(dayIndex)}" data-spot="${Number(spotIndex)}"`;

  function liveActionsHtml(spot, dayIndex, spotIndex) {
    const posHtml = posAttrHtml(dayIndex, spotIndex);
    if (!T.LiveItinerary.active(spot)) {
      return `<button type="button" class="companion-button" data-live-action="restore" data-on-click="spotCard.restore" ${posHtml}>일정으로 복구</button>`;
    }
    if (spot.completed) return '';
    return `<div class="live-item-actions" role="group" aria-label="일정 위치와 순서 편집">
      <button type="button" data-live-action="before" data-on-click="spotCard.insert" data-position="before" ${posHtml}>앞에 추가</button><button type="button" data-live-action="after" data-on-click="spotCard.insert" data-position="after" ${posHtml}>뒤에 추가</button>
      <button type="button" data-live-action="up" data-on-click="spotCard.liveMove" data-offset="-1" ${posHtml} aria-label="위로 이동">↑ 위로</button><button type="button" data-live-action="down" data-on-click="spotCard.liveMove" data-offset="1" ${posHtml} aria-label="아래로 이동">↓ 아래로</button>
      <button type="button" data-live-action="move" data-on-click="spotCard.moveTo" ${posHtml}>날짜·위치 이동</button><button type="button" data-live-action="defer" data-on-click="spotCard.defer" ${posHtml}>나중에 갈 곳</button><button type="button" data-live-action="remove" data-on-click="spotCard.remove" ${posHtml}>일정에서 제거</button></div>`;
  }

  // 일정 카드 한 장. today가 참이면 오늘 화면의 '지금 할 일' 강조를 붙이고, 카드에는 완료만 두고
  // 기록·길찾기·기사님은 더보기에 넣는다(v2.6.8, 네 버튼은 맨 위 다음 일정 카드에 있다). 완료한 일정은 기록도 바로 보인다.
  function spotHtml(spot, dayIndex, spotIndex, { today = false } = {}) {
    const status = statusText(spot);
    const spotKind = kind(spot);
    const special = spotKind.kind === 'lodging' || spotKind.kind === 'transit';
    const kindClassHtml = special ? escapeHtml(`is-${spotKind.kind}-spot ${spotKind.kind}-${spotKind.subType}`) : '';
    const kindBadgeHtml = special
      ? `<span class="companion-kind-badge ${escapeHtml(`is-${spotKind.kind} is-${spotKind.subType}`)}"><i class="${escapeHtml(spotKind.icon)}" aria-hidden="true"></i> ${escapeHtml(spotKind.label)}</span>`
      : '';

    const trip = getActiveTrip();
    const day = trip?.days?.[dayIndex];
    const block = trip?.planBlockMeta?.[day?.planBlockId];
    const lodgingText = spot.address || block?.lodging || '';
    const lodgingBannerHtml = (spotKind.kind === 'lodging' && lodgingText)
      ? `<div class="companion-lodging-banner"><i class="fa-solid fa-hotel text-amber-500" aria-hidden="true"></i> <span class="font-bold">숙소 안내:</span> <span>${escapeHtml(lodgingText)}</span></div>`
      : '';

    const totalDaySpots = day?.spots?.length || 1;
    const isFirstSpot = spotIndex === 0;
    const isLastSpot = spotIndex >= (totalDaySpots - 1);
    const nextSpotIndex = (day?.spots || []).findIndex(item => !item.completed && !isRetired(item));
    const isCurrentNextSpot = today && !spot.completed && (nextSpotIndex === spotIndex);
    const posHtml = posAttrHtml(dayIndex, spotIndex);
    const reorderCtrlsHtml = T.SpotRealignmentUI.isReorderMode() ? `
    <div class="companion-spot-reorder-ctrls no-print">
      <button type="button" class="reorder-btn" data-on-click="spotCard.move" data-dir="-1" ${posHtml} ${isFirstSpot ? 'disabled' : ''} aria-label="일정 위로 이동" title="위로"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>
      <button type="button" class="reorder-btn" data-on-click="spotCard.move" data-dir="1" ${posHtml} ${isLastSpot ? 'disabled' : ''} aria-label="일정 아래로 이동" title="아래로"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button>
    </div>
  ` : '';

    const completeHtml = `<button type="button" data-action="complete" ${isRetired(spot) ? 'disabled' : ''} data-on-click="scheduleTuning.toggleCompleted" ${posHtml} data-today="${today ? '1' : '0'}" aria-pressed="${spot.completed ? 'true' : 'false'}"><i class="fa-solid fa-check" aria-hidden="true"></i> ${spot.completed ? '완료 취소' : '완료'}</button>`;
    const recordHtml = `<button type="button" data-action="record" data-on-click="spotCard.record" ${posHtml}><i class="fa-solid fa-book-open" aria-hidden="true"></i> 기록</button>`;
    const moveHtml = `<button type="button" data-action="directions" data-on-click="spotCard.directions" ${posHtml}><i class="fa-solid fa-location-arrow" aria-hidden="true"></i> 길찾기</button>
      <button type="button" data-action="taxi" data-on-click="companionModals.openTaxi" ${posHtml}><i class="fa-solid fa-taxi" aria-hidden="true"></i> 기사님</button>`;
    const cardActionsHtml = !today ? completeHtml + recordHtml + moveHtml : spot.completed ? completeHtml + recordHtml : completeHtml;
    const menuActionsHtml = !today ? '' : spot.completed ? moveHtml : recordHtml + moveHtml;

    const tipHtml = spot.tip ? `<details class="companion-tip"><summary>여행 팁 보기</summary><p>${escapeHtml(spot.tip)}</p></details>` : '';
    // 오늘 화면은 팁과 완료를 한 줄에 둔다(v2.7.6). 카드마다 두 줄을 쓰면 하루가 화면 네 장을 넘었다. 팁을 펼치면 완료는 아래 줄로 내려간다.
    const actionsHtml = today
      ? `<div class="companion-spot-foot">${tipHtml}<div class="companion-spot-actions is-compact">${cardActionsHtml}</div></div>`
      : `<div class="companion-spot-actions">${cardActionsHtml}</div>`;

    const others = T.ScheduleOverlap.find(day).get(spot.id);
    const overlapHtml = others ? `<p class="schedule-overlap"><i class="fa-solid fa-clock" aria-hidden="true"></i> ${escapeHtml(T.ScheduleOverlap.text(others))}</p>` : '';

    return `<article data-spot-id="${escapeHtml(spot.id)}" class="companion-spot ${kindClassHtml} ${spot.completed ? 'is-completed' : ''} ${isCurrentNextSpot ? 'is-active-spot' : ''}">
    <div class="companion-spot-header">
      <div class="companion-spot-time"><time>${escapeHtml(spot.time || '시간 미정')}</time>${kindBadgeHtml}${status ? `<span class="companion-status">${escapeHtml(status)}</span>` : ''}${reorderCtrlsHtml}</div>
      <details class="companion-spot-more">
        <summary class="companion-spot-more-trigger" aria-label="일정 관리 더보기" title="수정·관리 더보기"><i class="fa-solid fa-ellipsis" aria-hidden="true"></i></summary>
        <div class="companion-spot-edit-actions">
          ${menuActionsHtml}
          <button type="button" class="companion-button" data-on-click="scheduleTuning.openEditSpot" ${posHtml}><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> 시간·내용 수정</button>
          <button type="button" class="companion-button" data-on-click="spotCard.move" data-dir="-1" ${posHtml} ${isFirstSpot ? 'disabled' : ''}><i class="fa-solid fa-arrow-up" aria-hidden="true"></i> 위로 이동</button>
          <button type="button" class="companion-button" data-on-click="spotCard.move" data-dir="1" ${posHtml} ${isLastSpot ? 'disabled' : ''}><i class="fa-solid fa-arrow-down" aria-hidden="true"></i> 아래로 이동</button>
          <button type="button" class="companion-button" data-action="change" data-on-click="spotCard.change" ${posHtml}><i class="fa-solid fa-shuffle" aria-hidden="true"></i> ${isRetired(spot) ? '복구·관리' : '취소·대체·지연'}</button>
        </div>
      </details>
    </div>
    <h4>${escapeHtml(spot.title || '새 일정')}</h4>
    ${overlapHtml}
    ${spot.cancelReason ? `<p class="companion-muted">취소 사유: ${escapeHtml(spot.cancelReason)}</p>` : ''}
    ${lodgingBannerHtml}
    ${spot.desc || spot.memo ? `<p>${escapeHtml(spot.desc || spot.memo)}</p>` : ''}
    ${today ? '' : tipHtml}
    ${spot.recordId ? activityCardHtml(spot, dayIndex, spotIndex) : ''}
    ${actionsHtml}
    ${liveActionsHtml(spot, dayIndex, spotIndex)}</article>`;
  }

  // 지도 검색어: 믿을 만한 좌표가 있으면 좌표, 번지까지 적은 주소가 있으면 주소, 없으면 '도시 장소명'.
  function mapQuery(day, spot) {
    const lat = Number(spot?.lat), lng = Number(spot?.lng);
    if (spot?.lat != null && spot?.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) && !spot.coordinateFallback) return `${lat},${lng}`;
    if (/\d/.test(spot?.address || '')) return spot.address;
    return [spot?.city || day?.city || day?.loc, spot?.title || spot?.name].filter(Boolean).join(' ');
  }

  // 구글 지도 길찾기. originIndex가 있으면 그 일정에서 출발한다.
  function openDirections(dayIndex, spotIndex, originIndex) {
    const day = getActiveTrip()?.days?.[dayIndex], spot = day?.spots?.[spotIndex];
    if (!spot) return;
    const url = new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api', '1');
    url.searchParams.set('destination', mapQuery(day, spot));
    if (Number.isInteger(originIndex) && day.spots[originIndex]) url.searchParams.set('origin', mapQuery(day, day.spots[originIndex]));
    root.open(url.href, '_blank', 'noopener,noreferrer');
  }

  // 하루 일정 줄: 도시 이동 안내 → 순서 도구 → (사이 추가 · 이동 경로 · 카드) 반복.
  function timelineHtml(items, dayIndex, options = {}) {
    const reorderMode = T.SpotRealignmentUI.isReorderMode();
    const toolbarHtml = (items && items.length > 1) ? `
    <div class="spot-reorder-toolbar no-print">
      <div class="flex items-center gap-1.5 font-bold text-slate-300">
        <i class="fa-solid fa-arrows-up-down text-amber-400" aria-hidden="true"></i>
        <span>일정 순서 조작</span>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" data-on-click="spotCard.toggleReorder" aria-pressed="${reorderMode ? 'true' : 'false'}" class="px-2 py-1 rounded-lg text-xs font-bold transition ${reorderMode ? 'bg-amber-500 text-slate-950 shadow' : 'bg-[#1e293b] text-slate-300 hover:text-white border border-[#334155]'}">
          <i class="fa-solid fa-up-down-left-right mr-1" aria-hidden="true"></i> ${reorderMode ? '순서 편집 완료' : '순서 편집'}
        </button>
        <button type="button" data-on-click="spotCard.realign" data-day="${Number(dayIndex)}" data-minutes="30" class="px-2 py-1 rounded-lg text-xs font-bold bg-[#1e293b] text-slate-300 hover:text-white border border-[#334155] transition" title="등록된 소요시간과 완료·고정 일정을 반영한 30분 기준 변경 미리보기">
          30분 정렬
        </button>
        <button type="button" data-on-click="spotCard.realign" data-day="${Number(dayIndex)}" data-minutes="60" class="px-2 py-1 rounded-lg text-xs font-bold bg-[#1e293b] text-slate-300 hover:text-white border border-[#334155] transition" title="등록된 소요시간과 완료·고정 일정을 반영한 1시간 기준 변경 미리보기">
          1시간 정렬
        </button>
      </div>
    </div>
  ` : '';
    const itemHtml = (item, index) => {
      const insertHtml = `<button type="button" class="live-between-insert" data-live-action="insert-between" data-on-click="spotCard.insert" data-position="before" ${posAttrHtml(dayIndex, item.spotIndex)}>+ 여기에 추가</button>`;
      const transitHtml = index
        ? `<button type="button" class="companion-transit" data-on-click="spotCard.directions" ${posAttrHtml(dayIndex, item.spotIndex)} data-origin="${Number(items[index - 1].spotIndex)}"><i class="fa-solid fa-route" aria-hidden="true"></i> ${options?.today ? '이동 경로 보기' : '이동 경로 · 지도에서 소요 시간 확인'}</button>`
        : '';
      return insertHtml + transitHtml + spotHtml(item.spot, dayIndex, item.spotIndex, options);
    };
    return bridgeHtml(dayIndex) + toolbarHtml + items.map(itemHtml).join('');
  }

  const day = element => Number(element.dataset.day);
  const spot = element => Number(element.dataset.spot);
  T.UiActions.define('spotCard', {
    move: (element, event) => moveCompanionSpotOrder(day(element), spot(element), Number(element.dataset.dir), event),
    change: (element, event) => openScheduleChange(day(element), spot(element), event),
    record: (element, event) => openActivityJournal(day(element), spot(element), event),
    directions: element => openDirections(day(element), spot(element), element.dataset.origin == null ? undefined : Number(element.dataset.origin)),
    insert: element => openLiveInsert(day(element), spot(element), element.dataset.position),
    liveMove: element => moveLiveItem(day(element), spot(element), Number(element.dataset.offset)),
    moveTo: element => openLiveMove(day(element), spot(element)),
    defer: element => deferLiveItem(day(element), spot(element)),
    remove: element => removeLiveItem(day(element), spot(element)),
    restore: element => restoreLiveItem(day(element), spot(element)),
    toggleReorder: () => T.SpotRealignmentUI.toggleReorderMode(),
    realign: element => realignSpotSchedule(day(element), Number(element.dataset.minutes))
  });

  T.SpotCards = Object.freeze({ date, dayPickerHtml, kind, bridgeHtml, spotHtml, timelineHtml, mapQuery, openDirections });
})(window);
