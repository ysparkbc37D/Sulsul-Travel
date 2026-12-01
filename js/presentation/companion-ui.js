/* Presentation adapters. Trip mutations continue through the existing repository actions. */
function companionDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return match ? `${Number(match[2])}.${Number(match[3])}` : String(value || '날짜 미정');
}

function renderCompanionPlan() {
  const trip = getActiveTrip();
  const container = document.getElementById('big-plan-container');
  if (!trip || !container) return;
  SulsulTravel.PlanBlocks.ensureStructure(trip);
  const blocks = SulsulTravel.PlanBlocks.buildBlocks(trip);
  const spots = (trip.days || []).flatMap(day => day.spots || []).filter(spot=>!SulsulTravel.ScheduleChange.retired(spot));
  const hasSpots = spots.length > 0;
  const aiButtonHtml = hasSpots
    ? `<div class="flex items-center gap-2 flex-wrap">
         <button type="button" class="companion-button companion-primary" data-on-click="scheduleTuning.open" data-day="all" title="전체 일정 재배치, 교통 지연/기상 변수 대응 및 템포 조율"><i class="fa-solid fa-bolt text-amber-400" aria-hidden="true"></i> AI 스마트 일정 튜닝</button>
         <button type="button" class="companion-button text-xs opacity-75 hover:opacity-100" data-on-click="draftStudio.open" title="여행 설정(국가/도시/기간) 및 초안 편집 스튜디오 열기"><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> 초안 편집</button>
       </div>`
    : `<button type="button" class="companion-button companion-primary" data-on-click="draftStudio.open" title="여행 기본 정보 기반 최초 AI 일정 초안 생성"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> AI 초안 만들기</button>`;
  container.innerHTML = `
    <section class="companion-intro">
      <div><p class="companion-eyebrow">PLAN YOUR JOURNEY</p><h3>우리의 큰 계획</h3>
      <p class="companion-muted">머무를 도시를 정하고, 하루의 여행을 채워 보세요.</p></div>
      ${aiButtonHtml}
      <div class="companion-metrics"><span><b>${blocks.length}</b>개 거점</span><span><b>${(trip.days || []).length}</b>일의 여행</span><span><b>${spots.length}</b>개 일정</span></div>
    </section>
    ${blocks.length ? `<div class="companion-route" aria-label="거점 바로가기">${blocks.map((block, index) => `<button onclick="scrollToPlanBlock(${index})" aria-label="${escapeHtml(block.title || block.place)} 거점으로 이동"><span>${String(index + 1).padStart(2, '0')}</span>${escapeHtml(block.title || block.place)}</button>`).join('<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>')}</div>` : ''}
    <div class="companion-section-title"><h3>우리의 여정</h3><span>도시를 눌러 하루 계획 보기</span></div>
    <div class="companion-block-list">${blocks.map((block, index) => {
      const items = block.days.flatMap(item => item.day.spots || []).filter(spot=>!SulsulTravel.ScheduleChange.retired(spot));
      const done = items.filter(spot => spot.completed).length;
      const highlights = (block.priorities.length ? block.priorities : items.filter(spot => !spot.completed).slice(0, 2).map(spot => spot.title));
      const first = block.days[0].dayIndex + 1;
      const last = block.days[block.days.length - 1].dayIndex + 1;
      return `<article class="companion-block" id="companion-block-${index}">
        <button type="button" class="companion-block-open" data-on-click="planBlocks.open" data-block-index="${index}" aria-label="${escapeHtml(block.title || block.place)} 세부 계획 열기">
          <span class="companion-number">${String(index + 1).padStart(2, '0')}</span>
          <span class="companion-block-copy"><span class="companion-block-meta">DAY ${first}${last !== first ? `–${last}` : ''} <span>· ${escapeHtml(companionDate(block.startDate))}${last !== first ? ` – ${escapeHtml(companionDate(block.endDate))}` : ''}</span></span>
            <span class="companion-block-heading">${escapeHtml(block.title || block.place)}</span>
            ${block.title && block.title !== block.place ? `<span class="companion-muted">${escapeHtml(block.place)}</span>` : ''}
            <span class="companion-block-summary">${escapeHtml(highlights.join(' · ') || '아직 빈 하루예요. 첫 일정을 채워 보세요.')}</span>
            <span class="companion-block-bottom"><span class="companion-status">${SulsulTravel.PlanBlocks.statusLabel(block.status)}</span><span>${block.days.length}일 체류 · ${items.length ? `${done}/${items.length} 완료` : '일정 미정'}</span></span>
          </span><i class="fa-solid fa-chevron-right companion-chevron" aria-hidden="true"></i>
        </button>
        <div class="companion-block-actions"><button type="button" data-on-click="planBlocks.editByIndex" data-block-index="${index}"><i class="fa-solid fa-pen" aria-hidden="true"></i> 큰 계획 편집</button><button type="button" data-on-click="planBlocks.regenerateByIndex" data-block-index="${index}"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> 이 구간 AI 재생성</button></div>
      </article>`;
    }).join('') || '<div class="companion-empty">아직 계획이 없어요. AI와 첫 여정을 만들어 보세요.</div>'}</div>`;
  SulsulTravel.PlanBlocks.setPresentation(document.getElementById('tab-content-plan').dataset.presentation || 'overview');
}

function companionDayPicker(days, selected, action) {
  return `<div class="companion-day-picker" aria-label="여행 날짜 선택">${days.map(({day, dayIndex}) => `<button aria-pressed="${dayIndex === selected}" onclick="${action}(${dayIndex})"><span>DAY ${day.dayNum || dayIndex + 1}</span><strong>${escapeHtml(companionDate(day.date))}</strong><small>${escapeHtml(day.city || day.loc || '여행')}</small></button>`).join('')}</div>`;
}

function selectCompanionDetailDay(dayIndex) {
  const block = SulsulTravel.PlanBlocks.getActive();
  if (!block?.days.some(item => item.dayIndex === dayIndex)) return;
  State.companionDetailSelection = { blockId: block.id, dayIndex };
  SulsulTravel.PlanBlocks.renderDetail();
  document.getElementById('plan-block-detail-scroll').scrollTop = 0;
  document.querySelector('#plan-block-detail-container .companion-day-picker [aria-pressed="true"]')?.focus({preventScroll:true});
}

/* ==========================================================================
   스팟 유형 감지 (숙소 체크인/아웃, 교통/이동, 일반)
   ========================================================================== */
function detectSpotCategoryKind(spot) {
  if (!spot) return { kind: 'normal' };
  const cat = String(spot.cat || '').toLowerCase();
  const text = `${spot.title || ''} ${spot.name || ''} ${spot.desc || ''} ${spot.memo || ''}`.toLowerCase();

  // Lodging check
  const isCheckout = /(체크아웃|checkout|check out)/i.test(text);
  const isLuggage = /(짐\s*맡기|짐\s*보관|코인락커|수하물|luggage|baggage|locker)/i.test(text);
  const isCheckin = (cat === 'lodging' || /(체크인|check-in|check in)/i.test(text)) && !isCheckout;
  const isLodgingGeneral = cat === 'lodging' || /(숙소|호텔|호스텔|리조트|에어비앤비|게스트하우스|hotel|hostel|resort|airbnb)/i.test(text);

  if (isCheckout) return { kind: 'lodging', subType: 'checkout', label: '체크아웃', icon: 'fa-solid fa-suitcase-rolling' };
  if (isCheckin) return { kind: 'lodging', subType: 'checkin', label: '체크인', icon: 'fa-solid fa-key' };
  if (isLuggage) return { kind: 'lodging', subType: 'luggage', label: '짐 보관', icon: 'fa-solid fa-boxes-packing' };
  if (isLodgingGeneral) return { kind: 'lodging', subType: 'stay', label: '숙소', icon: 'fa-solid fa-hotel' };

  // Transit check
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

function renderCityTransitionBridge(dayIndex) {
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

function companionSpot(spot, dayIndex, spotIndex, {today = false} = {}) {
  const status = spot.removed ? '일정에서 제거' : spot.deferred ? '나중에 갈 곳' : spot.completed ? '방문 완료' : spot.cancelled ? '취소' : spot.skipped ? '건너뜀' : spot.fixed ? '고정 일정' : '';
  const spotKind = detectSpotCategoryKind(spot);
  let kindBadge = '';
  let kindClass = '';
  if (spotKind.kind === 'lodging') {
    kindClass = `is-lodging-spot lodging-${spotKind.subType}`;
    kindBadge = `<span class="companion-kind-badge is-lodging is-${spotKind.subType}"><i class="${spotKind.icon}" aria-hidden="true"></i> ${spotKind.label}</span>`;
  } else if (spotKind.kind === 'transit') {
    kindClass = `is-transit-spot transit-${spotKind.subType}`;
    kindBadge = `<span class="companion-kind-badge is-transit is-${spotKind.subType}"><i class="${spotKind.icon}" aria-hidden="true"></i> ${spotKind.label}</span>`;
  }

  const trip = getActiveTrip();
  const day = trip?.days?.[dayIndex];
  const block = trip?.planBlockMeta?.[day?.planBlockId];
  const lodgingText = spot.address || block?.lodging || '';
  const lodgingBanner = (spotKind.kind === 'lodging' && lodgingText)
    ? `<div class="companion-lodging-banner"><i class="fa-solid fa-hotel text-amber-500" aria-hidden="true"></i> <span class="font-bold">숙소 안내:</span> <span>${escapeHtml(lodgingText)}</span></div>`
    : '';

  const totalDaySpots = day?.spots?.length || 1;
  const isFirstSpot = spotIndex === 0;
  const isLastSpot = spotIndex >= (totalDaySpots - 1);
  const nextSpotIndex = (day?.spots || []).findIndex(s => !s.completed && !SulsulTravel.ScheduleChange.retired(s));
  const isCurrentNextSpot = today && !spot.completed && (nextSpotIndex === spotIndex);
  const reorderMode = Boolean(window.SulsulTravel?.SpotRealignmentUI?.isReorderMode?.());
  const reorderCtrls = reorderMode ? `
    <div class="companion-spot-reorder-ctrls no-print">
      <button type="button" class="reorder-btn" onclick="moveCompanionSpotOrder(${dayIndex},${spotIndex},-1,event)" ${isFirstSpot ? 'disabled' : ''} aria-label="일정 위로 이동" title="위로"><i class="fa-solid fa-arrow-up"></i></button>
      <button type="button" class="reorder-btn" onclick="moveCompanionSpotOrder(${dayIndex},${spotIndex},1,event)" ${isLastSpot ? 'disabled' : ''} aria-label="일정 아래로 이동" title="아래로"><i class="fa-solid fa-arrow-down"></i></button>
    </div>
  ` : '';

  return `<article data-spot-id="${escapeHtml(spot.id)}" class="companion-spot ${kindClass} ${spot.completed ? 'is-completed' : ''} ${isCurrentNextSpot ? 'is-active-spot' : ''}">
    <div class="companion-spot-header">
      <div class="companion-spot-time"><time>${escapeHtml(spot.time || '시간 미정')}</time>${kindBadge}${status ? `<span class="companion-status">${status}</span>` : ''}${reorderCtrls}</div>
      <details class="companion-spot-more">
        <summary class="companion-spot-more-trigger" aria-label="일정 관리 더보기" title="수정·관리 더보기"><i class="fa-solid fa-ellipsis" aria-hidden="true"></i></summary>
        <div class="companion-spot-edit-actions">
          <button type="button" class="companion-button" data-on-click="scheduleTuning.openEditSpot" data-day="${Number(dayIndex)}" data-spot="${Number(spotIndex)}"><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> 시간·내용 수정</button>
          <button class="companion-button" onclick="moveCompanionSpotOrder(${dayIndex},${spotIndex},-1,event)" ${isFirstSpot ? 'disabled' : ''}><i class="fa-solid fa-arrow-up" aria-hidden="true"></i> 위로 이동</button>
          <button class="companion-button" onclick="moveCompanionSpotOrder(${dayIndex},${spotIndex},1,event)" ${isLastSpot ? 'disabled' : ''}><i class="fa-solid fa-arrow-down" aria-hidden="true"></i> 아래로 이동</button>
          <button class="companion-button" data-action="change" onclick="openScheduleChange(${dayIndex},${spotIndex},event)"><i class="fa-solid fa-shuffle" aria-hidden="true"></i> ${SulsulTravel.ScheduleChange.retired(spot)?'복구·관리':'취소·대체·지연'}</button>
        </div>
      </details>
    </div>
    <h4>${escapeHtml(spot.title || '새 일정')}</h4>
    ${spot.cancelReason ? `<p class="companion-muted">취소 사유: ${escapeHtml(spot.cancelReason)}</p>` : ''}
    ${lodgingBanner}
    ${spot.desc || spot.memo ? `<p>${escapeHtml(spot.desc || spot.memo)}</p>` : ''}
    ${spot.tip ? `<details class="companion-tip"><summary>여행 팁 보기</summary><p>${escapeHtml(spot.tip)}</p></details>` : ''}
    ${spot.recordId ? activityCardHtml(spot, dayIndex, spotIndex) : ''}
    <div class="companion-spot-actions">
      <button type="button" data-action="complete" ${SulsulTravel.ScheduleChange.retired(spot)?'disabled':''} data-on-click="scheduleTuning.toggleCompleted" data-day="${Number(dayIndex)}" data-spot="${Number(spotIndex)}" data-today="${today ? '1' : '0'}" aria-pressed="${!!spot.completed}"><i class="fa-solid fa-check" aria-hidden="true"></i> ${spot.completed ? '완료 취소' : '완료'}</button>
      <button data-action="record" onclick="openActivityJournal(${dayIndex},${spotIndex},event)"><i class="fa-solid fa-book-open" aria-hidden="true"></i> 기록</button>
      <button data-action="directions" onclick="openCompanionDirections(${dayIndex},${spotIndex})"><i class="fa-solid fa-location-arrow" aria-hidden="true"></i> 길찾기</button>
      <button type="button" data-action="taxi" data-on-click="companionModals.openTaxi" data-day="${Number(dayIndex)}" data-spot="${Number(spotIndex)}"><i class="fa-solid fa-taxi" aria-hidden="true"></i> 기사님</button>
    </div>
    ${SulsulTravel.LiveItinerary.active(spot)&&!spot.completed?`<div class="live-item-actions" role="group" aria-label="일정 위치와 순서 편집">
      <button data-live-action="before" onclick="openLiveInsert(${dayIndex},${spotIndex},'before')">앞에 추가</button><button data-live-action="after" onclick="openLiveInsert(${dayIndex},${spotIndex},'after')">뒤에 추가</button>
      <button data-live-action="up" onclick="moveLiveItem(${dayIndex},${spotIndex},-1)" aria-label="위로 이동">↑ 위로</button><button data-live-action="down" onclick="moveLiveItem(${dayIndex},${spotIndex},1)" aria-label="아래로 이동">↓ 아래로</button>
      <button data-live-action="move" onclick="openLiveMove(${dayIndex},${spotIndex})">날짜·위치 이동</button><button data-live-action="defer" onclick="deferLiveItem(${dayIndex},${spotIndex})">나중에 갈 곳</button><button data-live-action="remove" onclick="removeLiveItem(${dayIndex},${spotIndex})">일정에서 제거</button></div>`:!SulsulTravel.LiveItinerary.active(spot)?`<button class="companion-button" data-live-action="restore" onclick="restoreLiveItem(${dayIndex},${spotIndex})">일정으로 복구</button>`:''}</article>`;
}

function companionMapQuery(day, spot) {
  const lat=Number(spot?.lat),lng=Number(spot?.lng);
  if (spot?.lat != null && spot?.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat)<=90 && Math.abs(lng)<=180 && (lat || lng) && !spot.coordinateFallback) return `${lat},${lng}`;
  return [spot?.city || day?.city || day?.loc,spot?.title || spot?.name].filter(Boolean).join(' ');
}
function openCompanionDirections(dayIndex,spotIndex,originIndex) {
  const day=getActiveTrip()?.days?.[dayIndex],spot=day?.spots?.[spotIndex];if(!spot)return;
  const url=new URL('https://www.google.com/maps/dir/');url.searchParams.set('api','1');url.searchParams.set('destination',companionMapQuery(day,spot));
  if(Number.isInteger(originIndex)&&day.spots[originIndex])url.searchParams.set('origin',companionMapQuery(day,day.spots[originIndex]));
  window.open(url.href,'_blank','noopener,noreferrer');
}
function companionTimeline(items,dayIndex,options={}) {
  const bridgeHtml = renderCityTransitionBridge(dayIndex);
  const reorderMode = Boolean(window.SulsulTravel?.SpotRealignmentUI?.isReorderMode?.());
  const reorderToolbarHtml = (items && items.length > 1) ? `
    <div class="spot-reorder-toolbar no-print">
      <div class="flex items-center gap-1.5 font-bold text-slate-300">
        <i class="fa-solid fa-arrows-up-down text-amber-400"></i>
        <span>일정 순서 조작</span>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" onclick="toggleSpotReorderMode()" class="px-2 py-1 rounded-lg text-xs font-bold transition ${reorderMode ? 'bg-amber-500 text-slate-950 shadow' : 'bg-[#1e293b] text-slate-300 hover:text-white border border-[#334155]'}">
          <i class="fa-solid fa-up-down-left-right mr-1"></i> ${reorderMode ? '순서 편집 완료' : '순서 편집'}
        </button>
        <button type="button" onclick="realignSpotSchedule(${dayIndex}, 30)" class="px-2 py-1 rounded-lg text-xs font-bold bg-[#1e293b] text-slate-300 hover:text-white border border-[#334155] transition" title="등록된 소요시간과 완료·고정 일정을 반영한 30분 기준 변경 미리보기">
          30분 정렬
        </button>
        <button type="button" onclick="realignSpotSchedule(${dayIndex}, 60)" class="px-2 py-1 rounded-lg text-xs font-bold bg-[#1e293b] text-slate-300 hover:text-white border border-[#334155] transition" title="등록된 소요시간과 완료·고정 일정을 반영한 1시간 기준 변경 미리보기">
          1시간 정렬
        </button>
      </div>
    </div>
  ` : '';
  const itemsHtml = items.map((item,index)=>`<button class="live-between-insert" data-live-action="insert-between" onclick="openLiveInsert(${dayIndex},${item.spotIndex},'before')">+ 여기에 추가</button>${index ? `<button class="companion-transit" onclick="openCompanionDirections(${dayIndex},${item.spotIndex},${items[index-1].spotIndex})"><i class="fa-solid fa-route" aria-hidden="true"></i> 이동 경로 · 지도에서 소요 시간 확인</button>`:''}${companionSpot(item.spot,dayIndex,item.spotIndex,options)}`).join('');
  return (bridgeHtml || '') + reorderToolbarHtml + itemsHtml;
}
function adjustCompanionDay(dayIndex,reason) {
  SulsulTravel.ScheduleTuning.openScheduleTuningModal(dayIndex);
  const input=document.getElementById('tuning-reason-input');if(input)input.value=reason;
}

function renderCompanionDetail() {
  const block = SulsulTravel.PlanBlocks.getActive();
  const container = document.getElementById('plan-block-detail-container');
  if (!block || !container) return;
  const selection = State.companionDetailSelection;
  const selected = selection?.blockId === block.id && block.days.some(item => item.dayIndex === selection.dayIndex)
    ? selection.dayIndex : block.days[0].dayIndex;
  const {day} = block.days.find(item => item.dayIndex === selected);
  document.getElementById('plan-block-detail-title').textContent = block.title || block.place;
  document.getElementById('plan-block-detail-meta').textContent = `${companionDate(block.startDate)} – ${companionDate(block.endDate)} · ${block.days.length}일 체류`;
  const pending = (day.spots || []).map((spot, spotIndex) => ({spot, spotIndex})).filter(item => !item.spot.completed && !SulsulTravel.ScheduleChange.retired(item.spot));
  const completed = (day.spots || []).map((spot, spotIndex) => ({spot, spotIndex})).filter(item => item.spot.completed && SulsulTravel.LiveItinerary.active(item.spot));
  container.innerHTML = `${companionDayPicker(block.days, selected, 'selectCompanionDetailDay')}
    ${renderLiveToolbar(selected)}
    ${block.lodging || block.notes || block.priorities.length ? `<details class="companion-context"><summary>숙소·꼭 하고 싶은 일·메모 <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary><div>${block.lodging ? `<p><b>숙소</b> ${escapeHtml(block.lodging)}</p>` : ''}${block.priorities.length ? `<p>${block.priorities.map(escapeHtml).join(' · ')}</p>` : ''}${block.notes ? `<p>${escapeHtml(block.notes)}</p>` : ''}</div></details>` : ''}
    <div class="companion-day-heading"><div><p class="companion-eyebrow">DAY ${day.dayNum || selected + 1} · ${escapeHtml(companionDate(day.date))}</p><h3>${escapeHtml(day.title || day.city || block.place)}</h3><p class="companion-muted">${pending.length}개 예정 · ${completed.length}개 완료</p></div><button type="button" class="companion-button" data-on-click="scheduleTuning.open" data-day="${Number(selected)}">이 날 조정</button></div>
    <div class="companion-timeline">${companionTimeline(pending,selected) || `<div class="companion-bento-empty"><div class="empty-icon-wrap"><i class="fa-regular fa-compass"></i></div><h4 class="companion-empty-title">${completed.length ? '이 날의 계획을 모두 마쳤어요 🎉' : '아직 일정이 비어있는 하루예요'}</h4><p class="companion-empty-desc">${completed.length ? '오늘 하루의 소중한 기억을 일기로 남겨 볼까요?' : '가고 싶은 장소를 추가하여 알찬 일정을 완성해 보세요.'}</p><div class="empty-actions"><button type="button" class="companion-button companion-primary" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(selected)}"><i class="fa-solid fa-plus"></i> 일정 추가하기</button><button type="button" class="companion-button" data-on-click="planBlocks.openJournal" data-day-index="${selected}"><i class="fa-solid fa-book-open"></i> 기억 남기기</button></div></div>`}</div>
    ${completed.length ? `<details class="companion-completed"><summary>완료한 일정 ${completed.length}개 보기 <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>${completed.map(item => companionSpot(item.spot, selected, item.spotIndex)).join('')}</details>` : ''}
    ${(day.spots||[]).some(spot=>SulsulTravel.ScheduleChange.retired(spot))?`<details class="companion-cancelled"><summary>보관·취소·나중에 갈 곳 ${day.spots.filter(spot=>SulsulTravel.ScheduleChange.retired(spot)).length}개 보기</summary>${day.spots.map((spot,spotIndex)=>({spot,spotIndex})).filter(item=>SulsulTravel.ScheduleChange.retired(item.spot)).map(item=>companionSpot(item.spot,selected,item.spotIndex)).join('')}</details>`:''}
    <button type="button" class="companion-button companion-record" data-on-click="planBlocks.openJournal" data-day-index="${selected}"><i class="fa-solid fa-book-open" aria-hidden="true"></i> 이 날의 기억 남기기</button>`;
}

function selectCompanionTodayDay(dayIndex) {
  const trip = getActiveTrip();
  if (!trip?.days?.[dayIndex]) return;
  State.companionTodaySelection = {tripId:trip.id, dayIndex};
  renderTodayTab();
  document.querySelector('#today-overview-container .companion-day-picker [aria-pressed="true"]')?.focus({preventScroll:true});
}

/* ==========================================================================
   실시간 카운트다운 HUD & 스마트 현장 상태 바 (Priority 2 Live HUD)
   ========================================================================== */
function parseSpotTimeRange(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const matches = [...timeStr.matchAll(/(\d{1,2}):(\d{2})/g)];
  if (!matches.length) return null;
  const startH = parseInt(matches[0][1], 10);
  const startM = parseInt(matches[0][2], 10);
  if (isNaN(startH) || isNaN(startM) || startH < 0 || startH > 23 || startM < 0 || startM > 59) return null;
  const startMinutes = startH * 60 + startM;
  let endMinutes = null;
  if (matches.length > 1) {
    const endH = parseInt(matches[1][1], 10);
    const endM = parseInt(matches[1][2], 10);
    if (!isNaN(endH) && !isNaN(endM) && endH >= 0 && endH <= 23 && endM >= 0 && endM <= 59) {
      endMinutes = endH * 60 + endM;
    }
  }
  return {
    startMinutes,
    endMinutes,
    startTimeStr: `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}`,
    endTimeStr: endMinutes != null ? `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}` : null
  };
}

function renderSpotCountdownBadge(next, day, trip, today, localTimeStr) {
  if (!day) return '';
  const isPreview = day.date !== today;

  if (isPreview) {
    if (day.date < today) {
      return `<span class="companion-countdown-badge is-past"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> 지난 여행일</span>`;
    }
    const d1 = new Date(today + 'T00:00:00');
    const d2 = new Date(day.date + 'T00:00:00');
    const diffDays = Math.max(1, Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)));
    return `<span class="companion-countdown-badge is-future"><i class="fa-regular fa-calendar-days" aria-hidden="true"></i> D-${diffDays}일 후</span>`;
  }

  // Today
  if (!next) {
    const activeSpots = (day.spots || []).filter(s => SulsulTravel.LiveItinerary.active(s));
    if (activeSpots.length > 0 && activeSpots.every(s => s.completed)) {
      return `<span class="companion-countdown-badge is-completed"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> 오늘 일정 완주! 🎉</span>`;
    }
    return `<span class="companion-countdown-badge is-empty"><i class="fa-solid fa-compass" aria-hidden="true"></i> 여정 준비 중</span>`;
  }

  if (!next.time) {
    return `<span class="companion-countdown-badge is-next"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> 다음 목적지</span>`;
  }

  const range = parseSpotTimeRange(next.time);
  if (!range) {
    return `<span class="companion-countdown-badge is-next"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${escapeHtml(next.time)}</span>`;
  }

  const [curH, curM] = (localTimeStr || '00:00').split(':').map(Number);
  const curMinutes = (curH || 0) * 60 + (curM || 0);

  // Case A: Before spot start time
  if (curMinutes < range.startMinutes) {
    const diff = range.startMinutes - curMinutes;
    if (diff <= 60) {
      return `<span class="companion-countdown-badge is-urgent" title="예정 시작 시각: ${range.startTimeStr}"><span class="badge-pulse-amber"></span>⏱️ ${diff}분 뒤 시작</span>`;
    }
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    const timeText = mins > 0 ? `${hours}시간 ${mins}분` : `${hours}시간`;
    return `<span class="companion-countdown-badge is-upcoming" title="예정 시작 시각: ${range.startTimeStr}"><i class="fa-regular fa-clock" aria-hidden="true"></i> ⏱️ ${timeText} 남음</span>`;
  }

  // Case B: Currently in progress
  const effectiveEndMinutes = range.endMinutes != null ? range.endMinutes : range.startMinutes + 60;
  if (curMinutes >= range.startMinutes && curMinutes <= effectiveEndMinutes) {
    const endText = range.endTimeStr || `${String(Math.floor(effectiveEndMinutes / 60)).padStart(2, '0')}:${String(effectiveEndMinutes % 60).padStart(2, '0')}`;
    return `<span class="companion-countdown-badge is-active" title="진행 중: ${range.startTimeStr}~${endText}"><span class="badge-pulse-green"></span>🟢 지금 진행 중 (${range.startTimeStr}~${endText})</span>`;
  }

  // Case C: Overdue / Passed start time
  const overdue = curMinutes - effectiveEndMinutes;
  if (overdue > 0) {
    const oh = Math.floor(overdue / 60);
    const om = overdue % 60;
    const overdueText = oh > 0 ? `${oh}시간 ${om > 0 ? `${om}분 ` : ''}` : `${om}분 `;
    return `<span class="companion-countdown-badge is-passed" title="예정 시각: ${range.startTimeStr}"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ⚠️ 예정 시각 ${overdueText}지남</span>`;
  }

  return `<span class="companion-countdown-badge is-next"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> ${range.startTimeStr}</span>`;
}

function getTripTimeInfo(timeZone) {
  const now = new Date();
  const tz = timeZone || 'Asia/Seoul';
  let localTime = '00:00';
  let seoulTime = '00:00';
  let diffHours = 0;
  try {
    localTime = SulsulTravel.TripAdapter.localTimeKey(now, tz);
    seoulTime = SulsulTravel.TripAdapter.localTimeKey(now, 'Asia/Seoul');

    const getParts = (tZone) => {
      const dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: tZone,
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
        hour12: false
      });
      const parts = dtf.formatToParts(now);
      const obj = {};
      parts.forEach(p => obj[p.type] = p.value);
      return new Date(Date.UTC(obj.year, obj.month - 1, obj.day, obj.hour % 24, obj.minute, obj.second));
    };

    const targetUtc = getParts(tz);
    const seoulUtc = getParts('Asia/Seoul');
    diffHours = Math.round((targetUtc.getTime() - seoulUtc.getTime()) / (1000 * 60 * 60));
  } catch (e) {
    diffHours = 0;
    localTime = SulsulTravel.TripAdapter.localTimeKey(now, 'Asia/Seoul');
    seoulTime = localTime;
  }

  let diffLabel = '한국과 시차 없음';
  if (diffHours > 0) {
    diffLabel = `한국보다 ${diffHours}시간 빠름 (서울 ${seoulTime})`;
  } else if (diffHours < 0) {
    diffLabel = `한국보다 ${Math.abs(diffHours)}시간 느림 (서울 ${seoulTime})`;
  }
  return { localTime, seoulTime, diffHours, diffLabel };
}

// 아는 장소일 때만 날씨·고도를 알려 준다(SulsulTravel.PlanTimeline.dayConditions). 모르면 값이 null이고 칩을 그리지 않는다.
// v2.1.5 전에는 모르는 장소에도 맑은 날씨와 평지 고도를 기본값으로 지어 보여 줬다.
function getTodayWeatherInfo(day) {
  const info = SulsulTravel.PlanTimeline.dayConditions(day);
  return {
    weatherBadge: info.weatherBadge,
    altitude: info.altitude,
    isCareNeeded: !!info.isCareNeeded,
    detail: [info.weatherDetail, info.outfitSummary].filter(Boolean).join(' · ')
  };
}

function renderTodaySmartHud(trip, day, dayIndex, today) {
  const timeInfo = getTripTimeInfo(trip?.timeZone);
  const city = day.city || day.loc || (trip.cities && trip.cities[0]) || '현지';

  const dayExpenses = (trip.expenses || []).filter(e => e.date === day.date && e.type !== 'income');
  let dayTotalKrw = 0;
  const currTotals = {};
  dayExpenses.forEach(e => {
    const curr = e.curr || e.currency || 'KRW';
    const amt = Number(e.amount) || 0;
    currTotals[curr] = (currTotals[curr] || 0) + amt;
    let krw = 0;
    if (e.krw != null && e.krw !== '' && Number.isFinite(Number(e.krw))) {
      krw = Number(e.krw);
    } else {
      const rate = typeof window.getCurrencyRate === 'function' ? window.getCurrencyRate(curr) : 1;
      krw = Math.round(amt * rate);
    }
    dayTotalKrw += krw;
  });

  let expenseValText = '₩0';
  let expenseSubText = '지출 기록 없음 (탭하여 등록)';
  if (dayExpenses.length > 0) {
    expenseValText = `₩${dayTotalKrw.toLocaleString()}`;
    const nonKrwCurrs = Object.keys(currTotals).filter(c => c !== 'KRW');
    if (nonKrwCurrs.length === 1) {
      const curr = nonKrwCurrs[0];
      const info = window.CURRENCY_INFO?.[curr] || {};
      const symbol = info.symbol || curr + ' ';
      expenseSubText = `${symbol}${currTotals[curr].toLocaleString()} · ${dayExpenses.length}건 기록`;
    } else if (nonKrwCurrs.length > 1) {
      expenseSubText = `외화 ${nonKrwCurrs.length}종 포함 · ${dayExpenses.length}건`;
    } else {
      expenseSubText = `총 ${dayExpenses.length}건 기록됨`;
    }
  }

  const activeSpots = (day.spots || []).filter(s => SulsulTravel.LiveItinerary.active(s));
  const totalSpots = activeSpots.length;
  const doneSpots = activeSpots.filter(s => s.completed).length;
  const pct = totalSpots > 0 ? Math.round((doneSpots / totalSpots) * 100) : 0;

  const weatherInfo = getTodayWeatherInfo(day, trip);

  let pacingMiniHtml = '';
  try {
    const walletData = (typeof getWalletData === 'function' ? getWalletData(trip) : (trip.wallet || {}));
    const pacing = calculateBudgetPacing(trip, walletData);
    if (pacing && pacing.totalBudgetKrw > 0) {
      pacingMiniHtml = `
        <div class="hud-pacing-mini" title="권장 일일 예산: ₩${pacing.dailyRecommendedBudget.toLocaleString()} (${pacing.statusLabel})">
          <span class="pacing-badge-mini status-${pacing.statusKey}">${pacing.statusLabel}</span>
          <span class="pacing-rec-val">권장 ₩${pacing.dailyRecommendedBudget.toLocaleString()}</span>
        </div>
      `;
    }
  } catch (e) {
    // optional pacing mini
  }

  return `
    <section class="today-smart-hud" aria-label="오늘의 현장 스마트 브리핑">
      <div class="today-smart-hud-grid">
        <div class="smart-hud-card hud-card-time">
          <div class="hud-card-header">
            <span class="hud-card-label"><i class="fa-regular fa-clock" aria-hidden="true"></i> 현지 시각</span>
            <span class="hud-city-badge">${escapeHtml(city)}</span>
          </div>
          <div class="hud-card-val">${timeInfo.localTime}</div>
          <div class="hud-card-sub" title="${escapeHtml(timeInfo.diffLabel)}">${escapeHtml(timeInfo.diffLabel)}</div>
        </div>

        <button type="button" class="smart-hud-card hud-card-expense" onclick="switchTab('expenses')" aria-label="오늘 지출 확인 (가계부로 이동)">
          <div class="hud-card-header">
            <span class="hud-card-label"><i class="fa-solid fa-wallet" aria-hidden="true"></i> 오늘 지출</span>
            <span class="hud-link-arrow"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span>
          </div>
          <div class="hud-card-val">${expenseValText}</div>
          <div class="hud-card-sub" title="${escapeHtml(expenseSubText)}">${escapeHtml(expenseSubText)}</div>
          ${pacingMiniHtml}
        </button>
      </div>

      <div class="today-smart-hud-footer">
        <div class="hud-progress-wrap">
          <div class="hud-progress-meta">
            <span class="hud-progress-label"><i class="fa-solid fa-list-check" aria-hidden="true"></i> 오늘 일정 완주</span>
            <span class="hud-progress-stat"><b>${doneSpots}</b>/${totalSpots} 완료 (${pct}%)</span>
          </div>
          <div class="hud-progress-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="hud-progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
        ${(weatherInfo.weatherBadge || weatherInfo.altitude) ? `<div class="hud-weather-chip ${weatherInfo.isCareNeeded ? 'is-care-needed' : ''}" title="${escapeHtml(weatherInfo.detail || '')}">
          ${weatherInfo.weatherBadge ? `<span class="hud-weather-main"><i class="fa-solid fa-cloud-sun text-amber-400" aria-hidden="true"></i> ${escapeHtml(weatherInfo.weatherBadge)}</span>` : ''}
          ${weatherInfo.altitude ? `<span class="hud-weather-extra">${escapeHtml(weatherInfo.altitude)}</span>` : ''}
        </div>` : ''}
      </div>
    </section>
  `;
}

function renderCompanionToday() {
  const trip = getActiveTrip();
  const container = document.getElementById('today-overview-container');
  if (!trip || !container) return;
  if (!trip.days?.length) {
    container.innerHTML = `
      <div class="companion-bento-empty">
        <div class="empty-icon-wrap"><i class="fa-solid fa-map-location-dot"></i></div>
        <h4 class="companion-empty-title">아직 생성된 여행 계획이 없어요</h4>
        <p class="companion-empty-desc">큰 계획 탭에서 첫 일정을 만들거나, AI 일정 스튜디오에서 순식간에 맞춤 일정을 생성해 보세요.</p>
        <div class="empty-actions">
          <button class="companion-button companion-primary" onclick="confirmResetAiDraft()"><i class="fa-solid fa-wand-magic-sparkles"></i> AI 일정 생성하기</button>
          <button class="companion-button" onclick="switchTab('plan')"><i class="fa-solid fa-calendar-plus"></i> 직접 일정 만들기</button>
        </div>
      </div>
    `;
    return;
  }
  const selected = State.companionTodaySelection;
  const dayIndex = selected?.tripId === trip.id && trip.days[selected.dayIndex] ? selected.dayIndex : resolveTodayDayIndex(trip);
  State.activeTodayDayIndex = dayIndex;
  const day = trip.days[dayIndex];
  const nextIndex = (day.spots || []).findIndex(spot => !spot.completed && !SulsulTravel.ScheduleChange.retired(spot));
  const next = day.spots?.[nextIndex];
  const done = (day.spots || []).filter(spot => spot.completed).length;
  const today = SulsulTravel.TripAdapter.localDateKey(new Date(), trip.timeZone);
  const localTime = SulsulTravel.TripAdapter.localTimeKey(new Date(), trip.timeZone);
  const preview = day.date !== today;
  const pending = (day.spots || []).map((spot,spotIndex)=>({spot,spotIndex})).filter(item=>!item.spot.completed && !SulsulTravel.ScheduleChange.retired(item.spot));
  const completed = (day.spots || []).map((spot,spotIndex)=>({spot,spotIndex})).filter(item=>item.spot.completed && SulsulTravel.LiveItinerary.active(item.spot));

  const countdownBadge = renderSpotCountdownBadge(next, day, trip, today, localTime);
  const smartHudHtml = renderTodaySmartHud(trip, day, dayIndex, today);

  let isCurrentSpotActive = false;
  if (next && next.time && !preview) {
    const range = parseSpotTimeRange(next.time);
    if (range) {
      const [curH, curM] = (localTime || '00:00').split(':').map(Number);
      const curMinutes = (curH || 0) * 60 + (curM || 0);
      const effectiveEndMinutes = range.endMinutes != null ? range.endMinutes : range.startMinutes + 60;
      if (curMinutes >= range.startMinutes && curMinutes <= effectiveEndMinutes) {
        isCurrentSpotActive = true;
      }
    }
  }

  const actionDeckHtml = `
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
      <button type="button" class="bento-action-pill" onclick="switchTab('expenses')" title="가계부 및 퀵 환율 계산기">
        <i class="fa-solid fa-coins text-emerald-500"></i> <span>환율·지출</span>
      </button>
    </div>
  `;

  let emptyTimelineHtml = '';
  if (completed.length > 0) {
    emptyTimelineHtml = `
      <div class="companion-bento-empty is-celebration">
        <div class="empty-icon-wrap"><i class="fa-solid fa-flag-checkered"></i></div>
        <h4 class="companion-empty-title">오늘의 모든 일정을 완주했어요! 🎉</h4>
        <p class="companion-empty-desc">오늘 만난 멋진 순간들과 기억들을 매거진이나 일기로 생생하게 간직해 보세요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="companionModals.openMagazine"><i class="fa-solid fa-book-open-reader"></i> 스토리 매거진 보기</button>
          <button class="companion-button" data-on-click="capsule.open"><i class="fa-solid fa-microphone"></i> 오늘의 감상 남기기</button>
          <button class="companion-button" onclick="switchTab('journal');SulsulTravel.JournalTab.selectDay(${dayIndex})"><i class="fa-solid fa-pen-fancy"></i> 하루 회고 작성</button>
        </div>
      </div>
    `;
  } else {
    emptyTimelineHtml = `
      <div class="companion-bento-empty">
        <div class="empty-icon-wrap"><i class="fa-regular fa-compass"></i></div>
        <h4 class="companion-empty-title">아직 일정이 비어있는 하루예요</h4>
        <p class="companion-empty-desc">새로운 설렘으로 이 날을 채워보세요. 가고 싶은 장소를 추가하거나 지도에서 명소를 둘러보실 수 있어요.</p>
        <div class="empty-actions">
          <button type="button" class="companion-button companion-primary" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(dayIndex)}"><i class="fa-solid fa-plus"></i> 첫 일정 추가하기</button>
          <button class="companion-button" data-on-click="capsule.open"><i class="fa-solid fa-microphone"></i> 음성 캡슐로 기록</button>
          <button class="companion-button" onclick="navigateToInteractiveMap()"><i class="fa-solid fa-map-pin"></i> 추천 명소 지도</button>
        </div>
      </div>
    `;
  }

  container.innerHTML = `<div class="companion-section-title"><h3>하루의 여행</h3><div class="flex items-center gap-1.5"><button class="companion-button" onclick="switchTab('expenses')"><i class="fa-solid fa-wallet" aria-hidden="true"></i> 지출</button><button class="companion-button" onclick="navigateToInteractiveMap()"><i class="fa-solid fa-map" aria-hidden="true"></i> 지도</button></div></div>
    ${companionDayPicker(trip.days.map((day,dayIndex)=>({day,dayIndex})), dayIndex, 'selectCompanionTodayDay')}
    ${preview ? `<p class="companion-preview">${day.date < today ? '지난 여행일을 보고 있어요' : '미리 보는 하루'} · ${escapeHtml(day.date)}</p>`:''}
    <section class="companion-next ${isCurrentSpotActive ? 'is-active' : ''}">
      <div class="companion-next-header">
        <p class="companion-eyebrow">${next ? 'NEXT STOP · 다음 일정' : 'YOUR DAY · 하루의 기록'}</p>
        ${countdownBadge}
      </div>
      <h3>${escapeHtml(next ? next.title || next.name || '일정 제목 미정' : (day.spots?.length ? '남은 예정이 없어요' : '이 하루는 아직 비어 있어요'))}</h3>
      <p>${escapeHtml(next?.time || companionDate(day.date))} · ${escapeHtml(day.city || day.loc || '여행')} · ${done}/${(day.spots||[]).filter(spot=>SulsulTravel.LiveItinerary.active(spot)).length} 완료</p>
      <div class="companion-next-actions">${next ? `<button class="companion-button companion-primary" onclick="openCompanionDirections(${dayIndex},${nextIndex})"><i class="fa-solid fa-location-arrow" aria-hidden="true"></i> 길찾기</button><button type="button" class="companion-button" data-on-click="companionModals.openTaxi" data-day="${Number(dayIndex)}" data-spot="${Number(nextIndex)}"><i class="fa-solid fa-taxi" aria-hidden="true"></i> 기사님</button><button class="companion-button" onclick="openActivityJournal(${dayIndex},${nextIndex},event)"><i class="fa-solid fa-book-open" aria-hidden="true"></i> 기록</button><button class="companion-button" onclick="completeTodaySpot(${dayIndex},${nextIndex},event)"><i class="fa-solid fa-check" aria-hidden="true"></i> 완료</button>`:`<button class="companion-button companion-primary" onclick="openMomentJournal(${dayIndex})">+ 순간 기록</button><button class="companion-button" onclick="switchTab('journal');SulsulTravel.JournalTab.selectDay(${dayIndex})">하루 회고</button>`}</div>
    </section>
    ${actionDeckHtml}
    ${smartHudHtml}
    ${renderLiveToolbar(dayIndex)}
    <div class="companion-change-reason" aria-label="상황에 맞게 일정 조정"><button onclick="adjustCompanionDay(${dayIndex},'비가 와서 실내 위주로 변경')">🌧️ 비가 와요</button><button onclick="adjustCompanionDay(${dayIndex},'교통 지연으로 남은 동선을 조정')">⏳ 이동 지연</button><button onclick="adjustCompanionDay(${dayIndex},'휴식 시간을 늘리고 무리하지 않는 일정으로 변경')">☕ 쉬고 싶어요</button><button type="button" data-on-click="scheduleTuning.open" data-day="${Number(dayIndex)}">⚙️ 직접 조정</button></div>
    <div class="companion-section-title"><h3>하루의 흐름</h3><button type="button" class="companion-button" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(dayIndex)}">+ 일정 추가</button></div>
    <div class="companion-timeline">${companionTimeline(pending,dayIndex,{today:true}) || emptyTimelineHtml}</div>
    ${completed.length ? `<details class="companion-completed"><summary>완료한 일정 ${completed.length}개 보기</summary>${completed.map(item=>companionSpot(item.spot,dayIndex,item.spotIndex,{today:true})).join('')}</details>`:''}
    ${(day.spots||[]).some(spot=>SulsulTravel.ScheduleChange.retired(spot))?`<details class="companion-cancelled"><summary>보관·취소·나중에 갈 곳 ${day.spots.filter(spot=>SulsulTravel.ScheduleChange.retired(spot)).length}개 보기</summary>${day.spots.map((spot,spotIndex)=>({spot,spotIndex})).filter(item=>SulsulTravel.ScheduleChange.retired(item.spot)).map(item=>companionSpot(item.spot,dayIndex,item.spotIndex)).join('')}</details>`:''}
    <button class="companion-button companion-record" onclick="openMomentJournal(${dayIndex})">+ 생각날 때 순간 기록</button>`;
}

// Keep sheets inside the visible area when a mobile keyboard reduces the viewport.
function updateCompanionViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const editing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  const keyboardOpen = editing && viewport.scale === 1 && innerHeight - viewport.height > 120;
  document.body.classList.toggle('companion-keyboard-open', keyboardOpen);
  document.documentElement.style.setProperty('--visual-height', `${viewport.height}px`);
  document.documentElement.style.setProperty('--visual-top', `${viewport.offsetTop}px`);
}
document.addEventListener('DOMContentLoaded', () => {
  // 로고·버전·글꼴 크기가 바뀌어도 데스크톱 고정 메뉴가 헤더 뒤로 들어가지 않는다.
  const header = document.querySelector('.companion-app-header');
  if (header) {
    const syncHeaderHeight = () => document.documentElement.style.setProperty('--app-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
    syncHeaderHeight();
    if (typeof ResizeObserver === 'function') new ResizeObserver(syncHeaderHeight).observe(header);
    else window.addEventListener('resize', syncHeaderHeight);
  }
  window.visualViewport?.addEventListener('resize', updateCompanionViewport);
  window.visualViewport?.addEventListener('scroll', updateCompanionViewport);
  document.addEventListener('focusin', updateCompanionViewport);
  document.addEventListener('focusout', () => requestAnimationFrame(updateCompanionViewport));
  updateCompanionViewport();

  // 일정 카드의 더보기 팝오버 바깥 클릭 시 자동 닫힘
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.companion-spot-more')) {
      document.querySelectorAll('.companion-spot-more[open]').forEach(d => d.removeAttribute('open'));
    }
  });
});

function scrollToPlanBlock(blockIndex) {
  const el = document.getElementById(`companion-block-${blockIndex}`);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('companion-block-focus');
    setTimeout(() => el.classList.remove('companion-block-focus'), 1400);
  } else {
    SulsulTravel.PlanBlocks.openBlock(blockIndex);
  }
}
window.scrollToPlanBlock = scrollToPlanBlock;

function confirmResetAiDraft() {
  if (window.SulsulTravel?.DraftStudio?.open) {
    window.SulsulTravel.DraftStudio.open();
  } else if (typeof openModal === 'function') {
    openModal('modal-ai-trip');
  }
}
window.confirmResetAiDraft = confirmResetAiDraft;

// 현지어 기사님 카드(#modal-taxi-card)는 js/presentation/companion-modals-ui.js(SulsulTravel.CompanionModals)로 옮겼다(v2.2.8, 4단계).
window.parseSpotTimeRange = parseSpotTimeRange;
window.renderSpotCountdownBadge = renderSpotCountdownBadge;
window.getTripTimeInfo = getTripTimeInfo;
window.getTodayWeatherInfo = getTodayWeatherInfo;
window.renderTodaySmartHud = renderTodaySmartHud;
window.detectSpotCategoryKind = detectSpotCategoryKind;
window.renderCityTransitionBridge = renderCityTransitionBridge;

// 실시간 카운트다운 & 현장 상태 자동 갱신 (오늘 탭이 활성화된 상태에서 60초마다 갱신)
(function () {
  if (typeof window === 'undefined') return;
  let hudTimer = null;
  if (!hudTimer) {
    hudTimer = setInterval(() => {
      try {
        if (window.State?.activeTab === 'today' && document.getElementById('today-overview-container')?.offsetParent !== null) {
          if (typeof renderCompanionToday === 'function') {
            renderCompanionToday();
          }
        }
      } catch (e) {
        // safe fallback
      }
    }, 60000);
  }
})();
// 긴급 SOS & 병원·약국 소통 카드(#modal-sos-emergency)는 js/presentation/companion-modals-ui.js(SulsulTravel.CompanionModals)로 옮겼다(v2.2.8, 4단계).

/* ==========================================================================
   아이디어 3: 가계부 일일 예산 소진 속도 (Burn-Rate) & 페이싱 HUD (Priority 4-3)
   ========================================================================== */
function calculateBudgetPacing(trip, walletData) {
  const totalDays = Math.max(1, trip?.days?.length || 1);
  
  let currentDayNum = 1;
  if (trip?.startDate) {
    const start = new Date(trip.startDate);
    const today = new Date();
    start.setHours(0,0,0,0);
    today.setHours(0,0,0,0);
    const diffDays = Math.floor((today - start) / (1000 * 60 * 60 * 24)) + 1;
    if (diffDays >= 1 && diffDays <= totalDays) {
      currentDayNum = diffDays;
    } else if (diffDays > totalDays) {
      currentDayNum = totalDays;
    }
  } else if (Number.isInteger(State?.activeTodayDayIndex)) {
    currentDayNum = Math.min(totalDays, State.activeTodayDayIndex + 1);
  }

  const remainingDays = Math.max(1, totalDays - currentDayNum + 1);

  const totalBudgetKrw = Number(walletData?.totalBudgetKrw || trip?.totalBudgetKrw || 0);
  const totalSpentKrw = Number(walletData?.totalSpentKrw || 0);

  let todaySpentKrw = 0;
  const currentDayIndex = currentDayNum - 1;
  const dayDate = trip?.days?.[currentDayIndex]?.date;
  const todayExpenses = (trip?.expenses || []).filter(e => {
    return e.dayIndex === currentDayIndex || (dayDate && e.date === dayDate);
  });
  todaySpentKrw = todayExpenses.reduce((sum, e) => {
    const rate = typeof getCurrencyRate === 'function' ? getCurrencyRate(e.currency || 'KRW') : 1;
    return sum + Math.round((Number(e.amount) || 0) * rate);
  }, 0);

  const remainingBudgetKrw = Math.max(0, totalBudgetKrw - totalSpentKrw + todaySpentKrw);
  const dailyRecommendedBudget = Math.round(remainingBudgetKrw / remainingDays);

  let burnRatio = 0;
  if (dailyRecommendedBudget > 0) {
    burnRatio = todaySpentKrw / dailyRecommendedBudget;
  } else if (todaySpentKrw > 0) {
    burnRatio = 2.0;
  }

  let statusKey = 'safe';
  let statusLabel = '양호 (안전한 소비 속도)';
  let barColor = '#10b981';

  if (burnRatio > 1.3) {
    statusKey = 'danger';
    statusLabel = '경고 (오늘 권장 예산 초과)';
    barColor = '#f43f5e';
  } else if (burnRatio > 1.0) {
    statusKey = 'warning';
    statusLabel = '주의 (내일 절약 권장)';
    barColor = '#f97316';
  } else if (burnRatio > 0.7) {
    statusKey = 'good';
    statusLabel = '적정 (균형 있는 소비)';
    barColor = '#f59e0b';
  }

  const pct = Math.min(100, Math.round(burnRatio * 100));

  return {
    totalDays,
    currentDayNum,
    remainingDays,
    totalBudgetKrw,
    totalSpentKrw,
    todaySpentKrw,
    remainingBudgetKrw,
    dailyRecommendedBudget,
    burnRatio,
    pct,
    statusKey,
    statusLabel,
    barColor
  };
}
window.calculateBudgetPacing = calculateBudgetPacing;

function updateBudgetPacingHud(trip, walletData) {
  const container = document.getElementById('budget-pacing-hud');
  if (!container) return;

  const pacing = calculateBudgetPacing(trip, walletData);

  if (pacing.totalBudgetKrw <= 0) {
    container.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="text-xs font-black text-white flex items-center gap-1.5">
          <i class="fa-solid fa-gauge-high text-amber-400"></i>
          <span>일일 예산 소진 속도 (Burn-Rate)</span>
        </span>
        <button type="button" data-on-click="budget.initialFunds" class="text-[10px] text-amber-400 hover:text-amber-300 font-bold px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 transition flex items-center gap-1 cursor-pointer">
          <i class="fa-solid fa-plus text-[9px]"></i> 목표 예산 설정하기
        </button>
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">
        목표 예산을 설정하시면 남은 여행 기간과 오늘 지출 속도를 실시간으로 분석하여 <b>일일 권장 지출액</b>과 <b>소진 페이싱 게이지</b>를 자동으로 안내해 드립니다.
      </p>
    `;
    return;
  }

  container.innerHTML = `
    <div class="flex items-center justify-between gap-2 flex-wrap">
      <span class="text-xs font-black text-white flex items-center gap-1.5">
        <i class="fa-solid fa-gauge-high text-amber-400"></i>
        <span>일일 예산 소진 속도 (Burn-Rate)</span>
      </span>
      <span class="pacing-badge status-${pacing.statusKey}">
        <i class="fa-solid fa-circle text-[7px]" aria-hidden="true"></i> ${pacing.statusLabel}
      </span>
    </div>

    <!-- 페이싱 프로그레스 바 -->
    <div class="pacing-progress-track">
      <div class="pacing-progress-bar" style="width: ${pacing.pct}%; background-color: ${pacing.barColor};"></div>
    </div>

    <div class="flex items-center justify-between gap-2 pt-0.5 flex-wrap text-[11px]">
      <div>
        <span class="text-slate-400">오늘 지출: </span>
        <span class="font-bold font-mono text-white">₩${pacing.todaySpentKrw.toLocaleString()}</span>
        <span class="text-slate-500 mx-1">/</span>
        <span class="text-slate-400">권장 한도: </span>
        <span class="font-bold font-mono text-amber-400">₩${pacing.dailyRecommendedBudget.toLocaleString()}</span>
        <span class="text-[10px] text-slate-400 ml-1">(${pacing.pct}%)</span>
      </div>
      <div class="text-slate-400">
        여정 <span class="font-bold text-white">Day ${pacing.currentDayNum}/${pacing.totalDays}</span> (남은 ${pacing.remainingDays}일간 일평균 <span class="text-emerald-400 font-bold font-mono">₩${pacing.dailyRecommendedBudget.toLocaleString()}</span> 가능)
      </div>
    </div>
  `;
}
window.updateBudgetPacingHud = updateBudgetPacingHud;

// 현장 퀵 캡슐(#modal-quick-capsule, 약 375줄)은 js/presentation/quick-capsule-ui.js(SulsulTravel.QuickCapsule)로 옮겼다(v2.2.9, 4단계).

// 여행 에디토리얼 매거진(#modal-story-magazine)은 js/presentation/companion-modals-ui.js(SulsulTravel.CompanionModals)로 옮겼다(v2.2.8, 4단계).
