/* 큰 계획 카드·계획 블록 상세·일정 서브탭 전환(v2.1.8, 계획 4단계).
 * v2.3.3(4단계 24차): companion-ui.js의 큰 계획 화면(renderCompanionPlan → render)·거점 상세 본문(renderCompanionDetail →
 * renderDetail)·날짜 고르기(selectCompanionDetailDay → selectDetailDay)·거점 바로가기(scrollToPlanBlock → jumpToBlock,
 * 동작 planBlocks.jump)를 이 파일로 옮겼다. 일정 카드는 SulsulTravel.SpotCards(spot-cards.js)를 부른다.
 * index.html과 companion-ui.js에 흩어져 있던 큰 계획 구조 해석·편집 모달·구간 상세 열기/닫기·
 * 계획 보기 방식(거점별 여정/전체 시간표/지도·가이드)·4대 서브탭 전환을 한 모듈로 모은다.
 * 셸 함수와 전역 State는 부를 때 찾고, 파일을 불러올 때는 문서에 손대지 않고 동작만 등록한다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  const STATUS_LABELS = Object.freeze({
    draft: '초안',
    review: '함께 검토 중',
    confirmed: '확정',
    completed: '여행 완료'
  });

  const VALID_SUBTABS = Object.freeze(['timeline', 'map', 'booking', 'cityguide']);

  const KNOWN_PLACES = Object.freeze([
    [/귀국|일상 복귀|한국 공항 도착|인천공항.*도착/, '귀로'],
    [/리우|리오|rio|코파카바나|이파네마|코르코바두|슈가로프/, '리우데자네이루'],
    [/이과수|iguazu|악마의 목구멍/, '이과수'],
    [/부에노스|buenos|레콜레타|팔레르모|카미니토/, '부에노스아이레스'],
    [/쿠스코|마추픽추|machu|cusco|성스러운 계곡|아구아스 칼리엔테스/, '쿠스코·마추픽추'],
    [/파라카스|와카치나|huacachina|paracas|이카\b/, '파라카스·와카치나'],
    [/리마|lima/, '리마'],
    [/로스앤젤레스|los angeles|\bla\b|산타모니카|할리우드/, '로스앤젤레스'],
    [/샹그릴라|shangri|송찬림사|보달랍궁/, '샹그릴라'],
    [/호도협|tiger leaping/, '호도협'],
    [/리장|여강|옥룡설산|수허고진|lijiang/, '리장·옥룡설산'],
    [/따리|대리|얼하이|dali|erhai/, '따리·얼하이'],
    [/쿤밍|곤명|석림|kunming|stone forest/, '쿤밍·석림'],
    [/타이베이|taipei|지우펀|스펀/, '타이베이·근교'],
    [/가오슝|kaohsiung/, '가오슝'],
    [/타이중|taichung/, '타이중'],
    [/세부|cebu|막탄/, '세부·막탄'],
    [/보홀|bohol/, '보홀']
  ]);

  let savingEdit = false;

  function inferPlace(day) {
    if (!day) return '여정 전반';
    if (day.blockPlace) return day.blockPlace;
    if (day.hub) return day.hub;
    if (day.hubName) return day.hubName;
    if (day.city && !['여정 전반', '도시', '여행지'].includes(day.city)) {
      const explicitCity = String(day.city)
        .split(/[→➔]/).pop()
        .split('·')[0]
        .replace(/\([^)]*\)/g, '')
        .trim();
      if (explicitCity && explicitCity.length >= 2) return explicitCity;
    }
    const sources = [day.loc, day.cityName, day.city, day.route, day.title]
      .filter(Boolean)
      .map(value => String(value).toLowerCase());
    for (const source of sources) {
      const matched = KNOWN_PLACES.find(([pattern]) => pattern.test(source));
      if (matched) return matched[1];
    }
    const explicit = String(day.city || day.cityName || day.loc || day.route || '')
      .split(/[→➔]/).pop()
      .split('·').pop()
      .replace(/\([^)]*\)/g, '')
      .trim();
    return explicit || '여정 전반';
  }

  function ensureStructure(trip) {
    if (!trip?.days?.length) return false;
    let changed = false;
    if (!trip.planBlockMeta || typeof trip.planBlockMeta !== 'object') {
      trip.planBlockMeta = {};
      changed = true;
    }
    let previousPlace = '';
    let previousId = '';
    trip.days.forEach((day, dayIndex) => {
      const place = inferPlace(day);
      if (!day.planBlockId) {
        day.planBlockId = previousId && previousPlace === place
          ? previousId
          : `pb_${String(trip.id || 'trip').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30)}_${dayIndex}`;
        changed = true;
      }
      previousPlace = place;
      previousId = day.planBlockId;
    });
    return changed;
  }

  function buildBlocks(trip) {
    if (!trip?.days?.length) return [];
    ensureStructure(trip);
    const blocks = [];
    trip.days.forEach((day, dayIndex) => {
      const id = day.planBlockId;
      const meta = trip.planBlockMeta?.[id] || {};
      const last = blocks[blocks.length - 1];
      if (last && last.id === id) {
        last.days.push({ day, dayIndex });
        if (!meta.endDate) last.endDate = day.date || last.endDate;
        return;
      }
      blocks.push({
        id,
        place: meta.place || inferPlace(day),
        title: meta.title || '',
        startDate: meta.startDate || day.date || `Day ${dayIndex + 1}`,
        endDate: meta.endDate || day.date || `Day ${dayIndex + 1}`,
        lodging: meta.lodging || '',
        priorities: Array.isArray(meta.priorities) ? meta.priorities : [],
        notes: meta.notes || '',
        status: meta.status || 'draft',
        days: [{ day, dayIndex }]
      });
    });
    return blocks;
  }

  function statusLabel(status) {
    return STATUS_LABELS[status] || '초안';
  }

  function statusClass(status) {
    if (status === 'completed') return 'sulsul-badge-emerald bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 font-bold';
    if (status === 'confirmed') return 'sulsul-badge-sky bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800 font-bold';
    if (status === 'review') return 'sulsul-badge-amber bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 font-bold';
    return 'bg-stone-100 text-stone-700 border-stone-300 dark:bg-white/10 dark:text-white dark:border-white/20 font-bold';
  }

  function setPresentation(mode = 'overview') {
    const panel = $('tab-content-plan');
    if (!panel) return;
    panel.dataset.presentation = mode;
    document.querySelectorAll('[data-plan-presentation]').forEach(button => {
      const selected = mode === 'booking' || mode === 'cityguide' ? 'map' : mode;
      button.setAttribute('aria-pressed', String(button.dataset.planPresentation === selected));
    });
  }

  function switchSubTab(subTabId) {
    const active = VALID_SUBTABS.includes(subTabId) ? subTabId : 'timeline';
    State.planSubTab = active;
    setPresentation(active);
    VALID_SUBTABS.forEach(st => {
      const btn = $(`btn-subtab-${st}`);
      const view = $(`subtab-view-${st}`);
      const isActive = st === active;
      if (btn) {
        btn.className = isActive
          ? 'px-3 py-1.5 rounded-lg text-xs font-bold subtab-active shadow-sm flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer'
          : 'px-3 py-1.5 rounded-lg text-xs font-bold subtab-inactive flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer';
        btn.setAttribute('aria-pressed', String(isActive));
      }
      if (view) view.classList.toggle('hidden', !isActive);
    });

    const timelineActions = $('plan-timeline-actions');
    if (timelineActions) timelineActions.classList.toggle('hidden', active !== 'timeline');

    if (active === 'timeline') T.PlanTimeline.render();
    if (active === 'map') T.PlanMap.render();
    else if (active === 'booking') T.PlanGuides.renderBookings();
    else if (active === 'cityguide') T.PlanGuides.renderCityGuides();
  }

  function openPresentation(mode) {
    if (mode === 'overview') setPresentation(mode);
    else switchSubTab(mode);
  }

  const isRetired = spot => T.ScheduleChange.retired(spot);
  const twoDigitHtml = index => String(Number(index) + 1).padStart(2, '0');
  const blockNameHtml = block => escapeHtml(block.title || block.place);

  // 기간 표기: 하루 구간이면 '7.1' 하나만, 여러 날이면 '7.1 – 7.3'. 넣는 쪽에서 escape한다.
  function periodText(block) {
    const start = T.SpotCards.date(block.startDate);
    return block.days.length > 1 ? `${start} – ${T.SpotCards.date(block.endDate)}` : start;
  }

  function blockCardHtml(block, index) {
    const items = block.days.flatMap(item => item.day.spots || []).filter(spot => !isRetired(spot));
    const doneCount = items.filter(spot => spot.completed).length;
    const highlights = block.priorities.length ? block.priorities : items.filter(spot => !spot.completed).slice(0, 2).map(spot => spot.title);
    const firstNum = block.days[0].dayIndex + 1;
    const lastNum = block.days[block.days.length - 1].dayIndex + 1;
    const indexHtml = Number(index);
    return `<article class="companion-block" id="companion-block-${indexHtml}">
        <button type="button" class="companion-block-open" data-on-click="planBlocks.open" data-block-index="${indexHtml}" aria-label="${blockNameHtml(block)} 세부 계획 열기">
          <span class="companion-number">${twoDigitHtml(index)}</span>
          <span class="companion-block-copy"><span class="companion-block-meta">DAY ${firstNum}${lastNum !== firstNum ? `–${lastNum}` : ''} <span>· ${escapeHtml(periodText(block))}</span></span>
            <span class="companion-block-heading">${blockNameHtml(block)}</span>
            ${block.title && block.title !== block.place ? `<span class="companion-muted">${escapeHtml(block.place)}</span>` : ''}
            <span class="companion-block-summary">${escapeHtml(highlights.filter(Boolean).join(' · ') || '아직 빈 하루예요. 첫 일정을 채워 보세요.')}</span>
            <span class="companion-block-bottom"><span class="companion-status">${escapeHtml(statusLabel(block.status))}</span><span>${Number(block.days.length)}일 체류 · ${items.length ? `${doneCount}/${Number(items.length)} 완료` : '일정 미정'}</span></span>
          </span><i class="fa-solid fa-chevron-right companion-chevron" aria-hidden="true"></i>
        </button>
        <div class="companion-block-actions"><button type="button" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(block.days[0].dayIndex)}"><i class="fa-solid fa-plus" aria-hidden="true"></i> 일정 추가</button><button type="button" data-on-click="planBlocks.editByIndex" data-block-index="${indexHtml}"><i class="fa-solid fa-pen" aria-hidden="true"></i> 큰 계획 편집</button><button type="button" data-on-click="planBlocks.regenerateByIndex" data-block-index="${indexHtml}" aria-label="${blockNameHtml(block)} 구간 AI 재생성" title="이 구간 AI 재생성"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i></button></div>
      </article>`;
  }

  const routeButtonHtml = (block, index) => `<button type="button" data-on-click="planBlocks.jump" data-block-index="${Number(index)}" aria-label="${blockNameHtml(block)} 거점으로 이동"><span>${twoDigitHtml(index)}</span>${blockNameHtml(block)}</button>`;

  // 큰 계획(거점별 여정) 화면. 예전 companion-ui.js의 renderCompanionPlan(v2.3.3에서 옮김).
  function render() {
    const trip = getActiveTrip();
    const container = $('big-plan-container');
    if (!trip || !container) return;
    ensureStructure(trip);
    const blocks = buildBlocks(trip);
    const spots = (trip.days || []).flatMap(day => day.spots || []).filter(spot => !isRetired(spot));
    // 일정 추가가 주 버튼이고 AI는 보조다(v2.6.8). 여행 중이면 오늘, 아니면 첫날에 추가하도록 연다(창에서 바꿀 수 있다).
    const addDay = T.TripAdapter.resolveTripStage(trip) === 'ongoing' ? T.TripAdapter.resolveTodayDayIndex(trip) : 0;
    // 빈 일정으로 시작한 여행은 직접 채우기가 주 버튼이다(v2.8.6).
    const aiFirst = trip.planSource !== 'manual' || !trip.days?.length;
    const draftHtml = `<button type="button" class="companion-button ${aiFirst ? 'companion-primary' : ''}" data-on-click="draftStudio.open" title="여행 기본 정보 기반 최초 AI 일정 초안 생성"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> AI 초안 만들기</button>`;
    const addHtml = `<button type="button" class="companion-button ${spots.length || !aiFirst ? 'companion-primary' : ''}" data-on-click="scheduleTuning.openAddSpot" data-day="${Number(addDay)}"><i class="fa-solid fa-plus" aria-hidden="true"></i> 일정 추가</button>`;
    const actionsHtml = spots.length
      ? `<div class="companion-intro-actions">
         ${addHtml}
         <button type="button" class="companion-button" data-on-click="scheduleTuning.open" data-day="all" title="전체 일정 재배치, 교통 지연/기상 변수 대응 및 템포 조율"><i class="fa-solid fa-bolt" aria-hidden="true"></i> AI 튜닝</button>
         <button type="button" class="companion-button" data-on-click="draftStudio.open" title="여행 설정(국가/도시/기간) 및 초안 편집 스튜디오 열기"><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> 초안 편집</button>
       </div>`
      : `<div class="companion-intro-actions">${aiFirst ? draftHtml : ''}${trip.days?.length ? `${addHtml}<button type="button" class="companion-button" data-on-click="itineraryPaste.open"><i class="fa-solid fa-paste" aria-hidden="true"></i> 여러 줄 붙여넣기</button>` : ''}${aiFirst ? '' : draftHtml}</div>`;
    const routeHtml = blocks.length
      ? `<div class="companion-route" aria-label="거점 바로가기">${blocks.map(routeButtonHtml).join('<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>')}</div>`
      : '';
    const blocksHtml = blocks.map(blockCardHtml).join('') || '<div class="companion-empty">아직 계획이 없어요. 첫 일정을 채워 보세요.</div>';
    container.innerHTML = `${T.TripDatesUI.noticeHtml(trip)}
    <section class="companion-intro">
      <div><p class="companion-eyebrow">PLAN YOUR JOURNEY</p><h3>우리의 큰 계획</h3>
      <p class="companion-muted">머무를 도시를 정하고, 하루의 여행을 채워 보세요.</p></div>
      ${actionsHtml}
      <div class="companion-metrics"><span><b>${Number(blocks.length)}</b>개 거점</span><span><b>${Number((trip.days || []).length)}</b>일의 여행</span><span><b>${Number(spots.length)}</b>개 일정</span></div>
    </section>
    ${routeHtml}
    <div class="companion-section-title"><div><h3>우리의 여정</h3><span class="companion-muted">도시를 눌러 하루 계획 보기</span></div>${T.TripCitiesUI.buttonHtml(trip)}</div>${T.TripCitiesUI.hintHtml(trip)}
    <div class="companion-block-list">${blocksHtml}</div>`;
    setPresentation($('tab-content-plan').dataset.presentation || 'overview');
  }

  // 거점 바로가기: 카드로 스크롤해 잠깐 강조한다. 카드가 없으면(다른 보기) 그 거점 상세를 연다.
  function jumpToBlock(blockIndex) {
    const el = $(`companion-block-${blockIndex}`);
    if (!el) { openBlock(blockIndex); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('companion-block-focus');
    setTimeout(() => el.classList.remove('companion-block-focus'), 1400);
  }

  // 거점 상세의 날짜 고르기.
  function selectDetailDay(dayIndex) {
    const block = getActive();
    if (!block?.days.some(item => item.dayIndex === dayIndex)) return;
    State.companionDetailSelection = { blockId: block.id, dayIndex };
    renderDetail();
    $('plan-block-detail-scroll').scrollTop = 0;
    document.querySelector('#plan-block-detail-container .companion-day-picker [aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  // 홈 검색에서 고른 장소를 그날 계획에서 보여 준다(v2.7.9). 완료한 일정처럼 접힌 곳에 있으면 펼친다.
  function revealSpot(dayIndex, spotId) {
    const block = buildBlocks(getActiveTrip()).find(item => item.days.some(entry => entry.dayIndex === dayIndex));
    if (!block) return false;
    State.planBlockReturnY = window.scrollY;
    State.companionDetailSelection = { blockId: block.id, dayIndex };
    showDetail(block.id);
    const card = [...document.querySelectorAll('#plan-block-detail-container [data-spot-id]')].find(element => element.dataset.spotId === spotId);
    if (!card) return false;
    for (let parent = card.closest('details'); parent; parent = parent.parentElement?.closest('details')) parent.open = true;
    card.scrollIntoView({ block: 'center' });
    card.classList.add('companion-block-focus');
    setTimeout(() => card.classList.remove('companion-block-focus'), 2400);
    card.tabIndex = -1;
    card.focus({ preventScroll: true });
    return true;
  }

  function emptyDayHtml(selected, finished) {
    const dayHtml = Number(selected);
    return `<div class="companion-bento-empty"><div class="empty-icon-wrap"><i class="fa-regular fa-compass" aria-hidden="true"></i></div><h4 class="companion-empty-title">${finished ? '이 날의 계획을 모두 마쳤어요' : '아직 일정이 비어있는 하루예요'}</h4><p class="companion-empty-desc">${finished ? '오늘 하루의 소중한 기억을 일기로 남겨 볼까요?' : '가고 싶은 장소를 추가하여 알찬 일정을 완성해 보세요.'}</p><div class="empty-actions"><button type="button" class="companion-button companion-primary" data-on-click="scheduleTuning.openAddSpot" data-day="${dayHtml}"><i class="fa-solid fa-plus" aria-hidden="true"></i> 일정 추가하기</button><button type="button" class="companion-button" data-on-click="planBlocks.openJournal" data-day-index="${dayHtml}"><i class="fa-solid fa-book-open" aria-hidden="true"></i> 기억 남기기</button></div></div>`;
  }

  // 거점 상세 본문. 예전 companion-ui.js의 renderCompanionDetail(v2.3.3에서 옮김).
  function detailHtml(block, selected) {
    const { day } = block.days.find(item => item.dayIndex === selected);
    const indexed = (day.spots || []).map((spot, spotIndex) => ({ spot, spotIndex }));
    const pending = indexed.filter(item => !item.spot.completed && !isRetired(item.spot));
    const completed = indexed.filter(item => item.spot.completed && T.LiveItinerary.active(item.spot));
    const retired = indexed.filter(item => isRetired(item.spot));
    const dayHtml = Number(selected);
    const contextHtml = block.lodging || block.notes || block.priorities.length
      ? `<details class="companion-context"><summary>숙소·꼭 하고 싶은 일·메모 <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary><div>${block.lodging ? `<p><b>숙소</b> ${escapeHtml(block.lodging)}</p>` : ''}${block.priorities.length ? `<p>${escapeHtml(block.priorities.join(' · '))}</p>` : ''}${block.notes ? `<p>${escapeHtml(block.notes)}</p>` : ''}</div></details>`
      : '';
    const liveToolbarHtml = renderLiveToolbar(selected);
    const cardHtml = item => T.SpotCards.spotHtml(item.spot, selected, item.spotIndex);
    const completedHtml = completed.length
      ? `<details class="companion-completed"><summary>완료한 일정 ${Number(completed.length)}개 보기 <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>${completed.map(cardHtml).join('')}</details>`
      : '';
    const retiredHtml = retired.length
      ? `<details class="companion-cancelled"><summary>보관·취소·나중에 갈 곳 ${Number(retired.length)}개 보기</summary>${retired.map(cardHtml).join('')}</details>`
      : '';
    const timelineHtml = T.SpotCards.timelineHtml(pending, selected) || emptyDayHtml(selected, completed.length > 0);
    return `${T.SpotCards.dayPickerHtml(block.days, selected, 'detail')}
    ${liveToolbarHtml}
    ${contextHtml}
    <div class="companion-day-heading"><div><p class="companion-eyebrow">DAY ${Number(day.dayNum || selected + 1)} · ${escapeHtml(T.SpotCards.date(day.date))}</p><h3>${escapeHtml(day.title || day.city || block.place)}</h3><p class="companion-muted">${Number(pending.length)}개 예정 · ${Number(completed.length)}개 완료</p></div><button type="button" class="companion-button" data-on-click="scheduleTuning.open" data-day="${dayHtml}">이 날 조정</button></div>
    <div class="companion-timeline">${timelineHtml}</div>
    ${completedHtml}
    ${retiredHtml}
    <button type="button" class="companion-button companion-record" data-on-click="planBlocks.openJournal" data-day-index="${dayHtml}"><i class="fa-solid fa-book-open" aria-hidden="true"></i> 이 날의 기억 남기기</button>`;
  }

  function renderDetailBody() {
    const block = getActive();
    const container = $('plan-block-detail-container');
    if (!block || !container) return;
    const selection = State.companionDetailSelection;
    const selected = selection?.blockId === block.id && block.days.some(item => item.dayIndex === selection.dayIndex)
      ? selection.dayIndex : block.days[0].dayIndex;
    $('plan-block-detail-title').textContent = block.title || block.place;
    $('plan-block-detail-meta').textContent = `${periodText(block)} · ${block.days.length}일 체류`;
    container.innerHTML = detailHtml(block, selected);
  }

  // 창을 연 여행. 그 여행이 지워지면 활성 여행이 다른 여행으로 바뀌므로, 남은 창의 단추가 다른 여행을 고치지 못하게 한다(v2.9.5).
  let detailTripId = null;

  function getActive() {
    const trip = getActiveTrip();
    if (!trip || !State.activePlanBlockId || (detailTripId && detailTripId !== trip.id)) return null;
    return buildBlocks(trip).find(block => block.id === State.activePlanBlockId) || null;
  }

  function hideDetail({ restoreScroll = true } = {}) {
    const page = $('plan-block-detail-page');
    if (page) {
      page.classList.add('hidden');
      page.classList.remove('flex');
      page.setAttribute('aria-hidden', 'true');
    }
    State.activePlanBlockId = null;
    detailTripId = null;
    if (!document.querySelector('.sheet-container:not(.sheet-closed)')) document.body.style.overflow = '';
    if (page) T.ModalFocus.closed('plan-block-detail-page');
    if (restoreScroll) requestAnimationFrame(() => window.scrollTo({ top: State.planBlockReturnY || 0, behavior: 'auto' }));
  }

  function renderDetail() {
    const page = $('plan-block-detail-page');
    if (State.activePlanBlockId && !getActive()) {
      if (page && !page.classList.contains('hidden')) hideDetail({ restoreScroll: false });
      return;
    }
    renderDetailBody();
  }

  function showDetail(blockId, { pushHistory = true } = {}) {
    const trip = getActiveTrip();
    if (!trip) return;
    const block = buildBlocks(trip).find(item => item.id === blockId);
    if (!block) return;
    State.activePlanBlockId = block.id;
    detailTripId = trip.id;
    const page = $('plan-block-detail-page');
    if (!page) return;
    page.classList.remove('hidden');
    page.classList.add('flex');
    page.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    renderDetail();
    T.ModalFocus.opened('plan-block-detail-page');
    if (pushHistory && !T.MobileNavigation?.active && history.state?.stRoute !== 'plan-block') {
      history.pushState({ ...(history.state || {}), stRoute: 'plan-block', tripId: trip.id, blockId: block.id }, '');
    }
  }

  function openBlock(blockIndex) {
    const trip = getActiveTrip();
    if (!trip) return;
    const block = buildBlocks(trip)[blockIndex];
    if (!block) return;
    State.planBlockReturnY = window.scrollY;
    showDetail(block.id);
  }

  function closeDetail() {
    if (T.MobileNavigation?.active) { hideDetail(); return; }
    if (history.state?.stRoute === 'plan-block') history.back();
    else hideDetail();
  }

  function openEditByIndex(blockIndex) {
    if (!requireSharedPlanEdit()) return;
    const trip = getActiveTrip();
    if (!trip) return;
    const block = buildBlocks(trip)[blockIndex];
    if (!block) return;
    State.planBlockReturnY = window.scrollY;
    showDetail(block.id);
    openEdit(block);
  }

  function openActive() {
    const block = getActive();
    if (block) showDetail(block.id, { pushHistory: false });
  }

  function openActiveEdit() {
    const block = getActive();
    if (block) openEdit(block);
  }

  function setStatus(status) {
    const safe = Object.prototype.hasOwnProperty.call(STATUS_LABELS, status) ? status : 'draft';
    const sel = $('plan-block-edit-status');
    if (sel) sel.value = safe;
    const desc = $('plan-block-status-desc');
    if (desc) desc.textContent = `${STATUS_LABELS[safe]} 적용됨`;
    document.querySelectorAll('#plan-block-status-chips .plan-status-pill').forEach(btn => {
      const selected = btn.dataset.status === safe;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
  }

  function syncSingleDayEndDate(value) {
    const endDateInput = $('plan-block-edit-end-date');
    if (endDateInput && endDateInput.disabled) {
      endDateInput.value = value;
    }
  }

  function editFormSnapshot() {
    return JSON.stringify(['title', 'place', 'start-date', 'end-date', 'lodging', 'priorities', 'notes', 'status']
      .map(key => $(`plan-block-edit-${key}`)?.value || ''));
  }

  function openEdit(block) {
    if (!requireSharedPlanEdit()) return;
    const singleDay = block.days.length === 1;
    $('plan-block-edit-id').value = block.id;
    $('plan-block-edit-title').value = block.title || '';
    $('plan-block-edit-place').value = block.place || '';
    $('plan-block-edit-start-date').value = block.startDate || '';
    const endDateInput = $('plan-block-edit-end-date');
    endDateInput.value = singleDay ? (block.startDate || block.endDate || '') : (block.endDate || '');
    endDateInput.disabled = singleDay;
    endDateInput.title = singleDay ? '하루 구간은 시작일과 종료일이 같습니다.' : '';
    $('plan-block-edit-lodging').value = block.lodging || '';
    $('plan-block-edit-priorities').value = block.priorities.join('\n');
    $('plan-block-edit-notes').value = block.notes || '';
    setStatus(block.status || 'draft');
    $('modal-plan-block-edit').dataset.snapshot = editFormSnapshot();
    openModal('modal-plan-block-edit');
  }

  function collectEditForm() {
    const rawStatus = $('plan-block-edit-status')?.value || 'draft';
    return {
      title: $('plan-block-edit-title').value.trim().slice(0, 80),
      place: $('plan-block-edit-place').value.trim().slice(0, 60),
      startDate: $('plan-block-edit-start-date').value.trim().slice(0, 40),
      endDate: $('plan-block-edit-end-date').value.trim().slice(0, 40),
      lodging: $('plan-block-edit-lodging').value.trim().slice(0, 140),
      priorities: $('plan-block-edit-priorities').value.split(/\r?\n/).map(item => item.trim()).filter(Boolean).slice(0, 12),
      notes: $('plan-block-edit-notes').value.trim().slice(0, 600),
      status: Object.prototype.hasOwnProperty.call(STATUS_LABELS, rawStatus) ? rawStatus : 'draft'
    };
  }

  function describeEditChanges(block, form) {
    const changes = [];
    if ((block.title || '') !== form.title) changes.push(`카드 제목: ${form.title || '제목 없음'}`);
    if ((block.place || '') !== form.place) changes.push(`거점: ${form.place}`);
    if ((block.startDate || '') !== form.startDate || (block.endDate || '') !== form.endDate) changes.push(`기간: ${form.startDate || '미정'} ~ ${form.endDate || form.startDate || '미정'}`);
    if ((block.lodging || '') !== form.lodging) changes.push(`숙소/체류: ${form.lodging || '지정 없음'}`);
    if (JSON.stringify(block.priorities || []) !== JSON.stringify(form.priorities)) changes.push(`우선 경험: ${form.priorities.join(', ') || '지정 없음'}`);
    if ((block.notes || '') !== form.notes) changes.push(`위험·예약 메모: ${form.notes || '없음'}`);
    return changes.join('\n') || '저장된 큰 계획 기준으로 동선과 세부 일정을 다시 설계';
  }

  function syncDayDates(block, startDate, endDate) {
    const count = block.days.length;
    if (!count || !startDate) return false;
    if (count === 1) {
      block.days[0].day.date = startDate;
      return true;
    }
    const startDay = /^Day\s*(\d+)$/i.exec(startDate);
    const endDay = /^Day\s*(\d+)$/i.exec(endDate);
    if (startDay && endDay && Number(endDay[1]) - Number(startDay[1]) + 1 === count) {
      block.days.forEach((item, index) => { item.day.date = `Day ${Number(startDay[1]) + index}`; });
      return true;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      const startMs = Date.parse(`${startDate}T00:00:00Z`);
      const endMs = Date.parse(`${endDate}T00:00:00Z`);
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && Math.round((endMs - startMs) / 86400000) + 1 === count) {
        block.days.forEach((item, index) => { item.day.date = new Date(startMs + index * 86400000).toISOString().slice(0, 10); });
        return true;
      }
    }
    return false;
  }

  async function submitEdit({ regenerate = false } = {}) {
    if (savingEdit) return;
    if (!requireSharedPlanEdit()) return;
    const trip = getActiveTrip();
    const id = $('plan-block-edit-id')?.value;
    const block = buildBlocks(trip).find(item => item.id === id);
    if (!trip || !block) return;
    const form = collectEditForm();
    if (block.days.length === 1) {
      form.endDate = form.startDate;
    }
    if (!form.place) { showToast('거점을 입력해 주세요.'); return; }
    const changeSummary = describeEditChanges(block, form);
    savingEdit = true;
    try {
      // 저장에 실패하면 편집 창과 입력을 그대로 두고 State도 바꾸지 않는다.
      const saved = await commitTrip(trip.id, target => {
        target.planBlockMeta = target.planBlockMeta || {};
        target.planBlockMeta[id] = {
          ...(target.planBlockMeta[id] || {}),
          ...form
        };
        const targetBlock = buildBlocks(target).find(item => item.id === id);
        // 하루 날짜를 고치면 여행 기간도 따라간다. 예전에는 기간이 옛 날짜에 남아 여행 중에 '완료'로 보였다(실록 188호).
        const before = { ...target, days: target.days.map(day => ({ date: day.date })) };
        if (targetBlock) syncDayDates(targetBlock, form.startDate, form.endDate || form.startDate);
        if (T.TripDates.follow(target, before)) delete target.dateMismatchKept;
        // 거점 이름을 바꿨을 때만 도시 목록이 따라간다. v2.8.9까지는 메모만 고쳐도 고른 도시가 지워지고 거점 이름만 남았다.
        T.TripCities.renamePlace(target, block.days.map(item => item.dayIndex), block.place, form.place, splitTravelList(form.place));
        if (!target.subtitle || target.subtitle === '자유여행') target.subtitle = form.title || form.place || '사용자 계획';
        if (Array.isArray(target.concepts) && target.concepts.length === 1 && target.concepts[0] === '자유여행') target.concepts = [];
      });
      if (!saved) return;
      closeModal('modal-plan-block-edit', true);
      renderActiveTripWorkspace();
      if (regenerate) {
        await T.ScheduleTuning.startPlanBlockAiRegeneration(id, changeSummary);
      } else {
        showToast('✅ 큰 계획을 저장했습니다. 필요할 때 이 카드만 AI 재생성할 수 있습니다.');
      }
    } finally {
      savingEdit = false;
    }
  }

  function openActiveReplan() {
    const block = getActive();
    if (!block) return;
    const first = block.days[0].dayIndex;
    const last = block.days[block.days.length - 1].dayIndex;
    State.replanReturnBlockId = block.id;
    T.ScheduleTuning.openScheduleTuningModal(first, last);
  }

  function regenerateByIndex(blockIndex) {
    if (!requireSharedPlanEdit()) return;
    const trip = getActiveTrip();
    if (!trip) return;
    const block = buildBlocks(trip)[blockIndex];
    if (!block) return;
    State.planBlockReturnY = window.scrollY;
    showDetail(block.id);
    void T.ScheduleTuning.startPlanBlockAiRegeneration(block.id, '저장된 큰 계획 기준으로 동선과 세부 일정을 다시 설계');
  }

  function openActiveAddSpot() {
    const block = getActive();
    const selection = State.companionDetailSelection;
    if (block) {
      const targetDay = selection?.blockId === block.id && block.days.some(item => item.dayIndex === selection.dayIndex)
        ? selection.dayIndex
        : block.days[0].dayIndex;
      T.ScheduleTuning.openAddSpotToDay(targetDay);
    }
  }

  function openJournal(dayIndex) {
    hideDetail({ restoreScroll: false });
    switchTab('journal');
    T.JournalTab.selectDay(dayIndex);
  }

  T.ModalRules.define('modal-plan-block-edit', {
    dirty: () => { const saved = $('modal-plan-block-edit')?.dataset.snapshot; return Boolean(saved && saved !== editFormSnapshot()); }
  });

  T.UiActions.define('planBlocks', {
    presentation: element => openPresentation(element.dataset.planPresentation),
    subtab: element => switchSubTab(element.dataset.subtab),
    open: element => openBlock(Number(element.dataset.blockIndex)),
    closeDetail: () => closeDetail(),
    editByIndex: element => openEditByIndex(Number(element.dataset.blockIndex)),
    editActive: () => openActiveEdit(),
    replanActive: () => openActiveReplan(),
    regenerateByIndex: element => regenerateByIndex(Number(element.dataset.blockIndex)),
    addSpotActive: () => openActiveAddSpot(),
    openJournal: element => openJournal(Number(element.dataset.dayIndex)),
    selectDetailDay: element => selectDetailDay(Number(element.dataset.day)),
    jump: element => jumpToBlock(Number(element.dataset.blockIndex)),
    setStatus: element => setStatus(element.dataset.status),
    syncSingleDayEndDate: element => syncSingleDayEndDate(element.value),
    submitEdit: element => submitEdit({ regenerate: element.dataset.regenerate === 'true' })
  });

  T.PlanBlocks = Object.freeze({
    inferPlace,
    ensureStructure,
    buildBlocks,
    statusLabel,
    statusClass,
    setPresentation,
    openPresentation,
    switchSubTab,
    render,
    getActive,
    renderDetail,
    selectDetailDay,
    jumpToBlock,
    revealSpot,
    showDetail,
    openBlock,
    hideDetail,
    closeDetail,
    openEditByIndex,
    openActive,
    openActiveEdit,
    setStatus,
    openEdit,
    editFormSnapshot,
    syncDayDates,
    submitEdit,
    openActiveReplan,
    regenerateByIndex,
    openActiveAddSpot,
    openJournal
  });
})(typeof window !== 'undefined' ? window : globalThis);
