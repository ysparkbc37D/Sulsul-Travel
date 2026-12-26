/* 내 여행 허브 화면: 필터·검색·정렬·보기 전환·대표 사진·여행 카드 렌더링 (v2.2.0, 계획 4단계 12차).
 * index.html의 #view-hub 제어 및 카드 렌더링 로직(약 970줄)을 분리했다.
 * 셸 함수(renderDemoOnboarding·compareTripsLatestFirst·resolveCanonicalCountry·resolveCountryInfo·
 * getCountryFlag·cleanCityName·escapeHtml·commitTrip·openTripWorkspace·navigateToInteractiveMap·
 * openTripPdfReport·requestDeleteTrip·openCreateTripModal·showToast·requireSharedPlanEdit)와
 * 전역 State는 부를 때 찾는다.
 * 모든 여행 자료 값은 escapeHtml 또는 textContent로 넣고, 동작은 data-on-click/change/input="hub.*"로 잇는다.
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  let coverUploadTripId = null;
  // 검색·필터를 펼칠지(v2.6.8). null이면 여행 수로 정한다. 직접 여닫으면 앱을 다시 열 때까지 그대로 둔다.
  let filtersOpen = null;
  const FILTERS_AUTO_OPEN = 5;
  const TRIP_MENU_ID = 'modal-hub-trip-menu';

  const VALID_STATUSES = Object.freeze(['all', 'ongoing', 'planned', 'completed', 'bucketlist']);

  function isSafeCoverUrl(url) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed || /["'<>\\\r\n()]/.test(trimmed)) return false;
    return /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
      /^blob:/i.test(trimmed);
  }

  function tripDurationDays(trip) {
    let dur = Number(trip?.durationDays) || (Array.isArray(trip?.days) ? trip.days.length : 0);
    if (!dur && trip?.startDate && trip?.endDate) {
      const diff = Math.ceil((new Date(trip.endDate) - new Date(trip.startDate)) / 86400000) + 1;
      if (Number.isFinite(diff) && diff > 0) dur = diff;
    }
    return dur;
  }

  function tripSpentKrw(trip) {
    let spent = 0;
    (trip?.expenses || []).forEach(e => {
      if (e && e.type !== 'income') {
        const val = e.krw !== undefined
          ? Number(e.krw)
          : (e.amountKrw !== undefined ? Number(e.amountKrw) : (Number(e.amount) || 0));
        if (Number.isFinite(val)) spent += val;
      }
    });
    return spent;
  }

  function tripBudgetKrw(trip) {
    return T.LifetimeAnalytics.tripBudgetKrw(trip);
  }

  const formatManwon = krw => T.CurrencyWallets.formatManwon(krw);

  function render() {
    renderDemoOnboarding();
    T.VisitMapUI?.renderHubBanner?.(); // 방문·찜·에세이 수를 세어 두 칸 카드에 쓰고, 상태 독이 그 수를 다시 쓴다
    T.TravelLevelUI?.renderBadge?.();
    T.LifetimeAnalytics.render();
    renderCards();
  }

  function setStatusFilter(status) {
    const safe = VALID_STATUSES.includes(status) ? status : 'all';
    State.hubFilters.status = safe;
    VALID_STATUSES.forEach(s => {
      $(`tab-filter-${s}`)?.setAttribute('aria-pressed', String(s === safe));
    });
    renderCards();
  }

  function onCountryChange() {
    const countrySelect = $('hub-filter-country');
    if (countrySelect) {
      State.hubFilters.country = countrySelect.value;
    }
    State.hubFilters.city = 'all';
    updateFilterDropdowns();
    renderCards();
  }

  function onFilterChange() {
    const searchInput = $('hub-search-input');
    const countrySelect = $('hub-filter-country');
    const citySelect = $('hub-filter-city');
    const conceptSelect = $('hub-filter-concept');
    const sortSelect = $('hub-filter-sort');

    if (searchInput) State.hubFilters.search = searchInput.value.trim().toLowerCase();
    if (countrySelect) State.hubFilters.country = countrySelect.value;
    if (citySelect) State.hubFilters.city = citySelect.value;
    if (conceptSelect) State.hubFilters.concept = conceptSelect.value;
    if (sortSelect) State.hubFilters.sort = sortSelect.value;

    renderCards();
  }

  function resetFilters() {
    State.hubFilters = {
      status: 'all',
      search: '',
      country: 'all',
      city: 'all',
      concept: 'all',
      sort: 'latest'
    };
    const sInput = $('hub-search-input');
    const cSelect = $('hub-filter-country');
    const ctSelect = $('hub-filter-city');
    const cpSelect = $('hub-filter-concept');
    const stSelect = $('hub-filter-sort');
    if (sInput) sInput.value = '';
    if (cSelect) cSelect.value = 'all';
    if (ctSelect) ctSelect.value = 'all';
    if (cpSelect) cpSelect.value = 'all';
    if (stSelect) stSelect.value = 'latest';

    updateFilterDropdowns();
    setStatusFilter('all');
  }

  function updateViewModeButton() {
    const btn = $('btn-hub-view-mode');
    if (!btn) return;
    // 그림은 지금 보기가 아니라 누르면 바뀔 보기를 나타낸다.
    const list = State.hubViewMode === 'list';
    btn.innerHTML = list ? T.TravelSpirit.iconHtml('square') : T.TravelSpirit.iconHtml('list');
    btn.title = list ? '카드로 크게 보기' : '목록으로 짧게 보기';
    btn.setAttribute('aria-label', btn.title);
  }

  function toggleViewMode() {
    State.hubViewMode = State.hubViewMode === 'grid' ? 'list' : 'grid';
    localStorage.setItem('st_hub_view_mode', State.hubViewMode);
    updateViewModeButton();
    renderCards();
  }

  function updateFilterDropdowns() {
    const countrySelect = $('hub-filter-country');
    const citySelect = $('hub-filter-city');
    if (!countrySelect) return;

    const countriesSet = new Set();
    const countryOptionValues = new Set();
    const citiesSet = new Set();
    const selCountry = State.hubFilters.country || 'all';

    (State.trips || []).forEach(t => {
      const tCountries = t.countries || [];
      tCountries.forEach(c => {
        const resolved = resolveCanonicalCountry(c);
        const canonicalName = resolved && resolved.canonicalName ? resolved.canonicalName : c;
        if (canonicalName && canonicalName.trim()) countriesSet.add(canonicalName.trim());
      });
    });

    // 1. 국가 드롭다운 갱신 (국기 + 표준 국가명 + 통화 코드)
    const countryOptions = ['<option value="all">국가</option>'];
    Array.from(countriesSet).sort().forEach(c => {
      const cInfo = resolveCountryInfo(c);
      const flag = cInfo ? cInfo.flag : '';
      const curr = cInfo ? ` (${cInfo.currency})` : '';
      const displayName = cInfo ? cInfo.name : c;
      countryOptionValues.add(displayName);
      countryOptions.push(`<option value="${escapeHtml(displayName)}">${escapeHtml(flag)} ${escapeHtml(displayName)}${escapeHtml(curr)}</option>`);
    });
    countrySelect.innerHTML = countryOptions.join('');

    // 선택된 국가가 삭제된 여행 등으로 목록에서 사라졌으면 'all'로 안전 초기화한다.
    let activeCountry = selCountry;
    if (activeCountry && activeCountry !== 'all' && countryOptionValues.has(activeCountry)) {
      countrySelect.value = activeCountry;
    } else {
      activeCountry = 'all';
      State.hubFilters.country = 'all';
      countrySelect.value = 'all';
    }

    // 도시 수집: 유효한 국가 필터 기준
    (State.trips || []).forEach(t => {
      const tCountries = t.countries || [];
      const matchCountry = activeCountry === 'all' ||
        tCountries.some(c => {
          const resolved = resolveCanonicalCountry(c);
          const name = resolved && resolved.canonicalName ? resolved.canonicalName : c;
          return name.toLowerCase() === activeCountry.toLowerCase() || name.toLowerCase().includes(activeCountry.toLowerCase());
        }) ||
        (t.cities || []).some(ct => {
          const resolved = resolveCanonicalCountry(ct);
          return resolved && resolved.canonicalName && resolved.canonicalName.toLowerCase() === activeCountry.toLowerCase();
        });

      if (matchCountry) {
        (t.cities || []).forEach(ct => {
          const cl = cleanCityName(ct);
          if (cl && !countriesSet.has(cl)) citiesSet.add(cl);
        });
        (t.days || []).forEach(d => {
          const cl = cleanCityName(d.city);
          if (cl && !countriesSet.has(cl)) citiesSet.add(cl);
        });
      }
    });

    // 2. 도시 드롭다운 갱신
    if (citySelect) {
      const cityOptions = ['<option value="all">도시</option>'];
      Array.from(citiesSet).sort().forEach(ct => {
        cityOptions.push(`<option value="${escapeHtml(ct)}">${escapeHtml(ct)}</option>`);
      });
      citySelect.innerHTML = cityOptions.join('');
      if (State.hubFilters.city && citiesSet.has(State.hubFilters.city)) {
        citySelect.value = State.hubFilters.city;
      } else {
        State.hubFilters.city = 'all';
        citySelect.value = 'all';
      }
    }
  }

  function renderActiveChips() {
    const container = $('hub-active-chips');
    if (!container) return;

    const chips = [];
    const f = State.hubFilters;
    for (const status of VALID_STATUSES) {
      $(`tab-filter-${status}`)?.setAttribute('aria-pressed', String(f.status === status));
    }
    const advancedCount = ['country', 'city', 'concept'].filter(key => f[key] && f[key] !== 'all').length;
    const count = $('hub-filter-count');
    if (count) {
      count.hidden = advancedCount === 0;
      count.textContent = String(advancedCount);
      count.closest('details')?.querySelector('summary')?.setAttribute(
        'aria-label',
        advancedCount ? `상세 필터, ${advancedCount}개 적용 중` : '상세 필터'
      );
    }

    const set = value => value && value !== 'all';
    const statusLabels = { ongoing: '여행 중', planned: '예정', completed: '완료', bucketlist: '버킷리스트' };
    const sortLabels = { 'date-asc': '출발일 빠른순', 'budget-desc': '예산 높은순', 'budget-asc': '예산 낮은순' };
    if (set(f.status)) chips.push(['status', statusLabels[f.status] || f.status]);
    if (f.search) chips.push(['search', `"${f.search}"`]);
    if (set(f.country)) chips.push(['country', `${resolveCountryInfo(f.country)?.flag || ''} ${f.country}`.trim()]);
    if (set(f.city)) chips.push(['city', f.city]);
    if (set(f.concept)) chips.push(['concept', `#${f.concept}`]);
    if (f.sort && f.sort !== 'latest') chips.push(['sort', sortLabels[f.sort] || f.sort]);

    container.hidden = chips.length === 0;
    container.innerHTML = chips.map(([key, text]) => `<button type="button" class="spirit-chip" data-on-click="hub.removeFilter" data-filter-key="${escapeHtml(key)}" aria-label="${escapeHtml(text)} 조건 풀기"><span>${escapeHtml(text)}</span>${T.TravelSpirit.iconHtml('close')}</button>`).join('')
      + (chips.length > 1 ? '<button type="button" class="hub-chip-clear" data-on-click="hub.resetFilters">모두 풀기</button>' : '');
  }

  function removeFilter(key) {
    if (key === 'status') {
      setStatusFilter('all');
    } else if (key === 'search') {
      State.hubFilters.search = '';
      const el = $('hub-search-input');
      if (el) el.value = '';
      onFilterChange();
    } else if (key === 'country') {
      State.hubFilters.country = 'all';
      State.hubFilters.city = 'all';
      const cEl = $('hub-filter-country');
      if (cEl) cEl.value = 'all';
      updateFilterDropdowns();
      onFilterChange();
    } else if (key === 'city') {
      State.hubFilters.city = 'all';
      const ctEl = $('hub-filter-city');
      if (ctEl) ctEl.value = 'all';
      onFilterChange();
    } else if (key === 'concept') {
      State.hubFilters.concept = 'all';
      const cpEl = $('hub-filter-concept');
      if (cpEl) cpEl.value = 'all';
      onFilterChange();
    } else if (key === 'sort') {
      State.hubFilters.sort = 'latest';
      const sEl = $('hub-filter-sort');
      if (sEl) sEl.value = 'latest';
      onFilterChange();
    }
  }

  // 카드의 작은 그림: 직접 고른 대표 사진 → 가장 이른 기록 사진 → 정령이 사는 풍경 한 조각.
  function resolveCover(trip) {
    if (trip?.coverPhoto && isSafeCoverUrl(trip.coverPhoto)) return { type: 'custom', url: trip.coverPhoto.trim(), isCustom: true };
    const recordPhoto = trip && T.TravelRecords.firstPhoto(trip);
    const recordPhotoUrl = recordPhoto && T.MediaRepository.photoSource(recordPhoto.record.entry, recordPhoto.index);
    if (recordPhotoUrl && isSafeCoverUrl(recordPhotoUrl)) return { type: 'journal', url: recordPhotoUrl, isJournalPhoto: true };
    return { type: 'scene' };
  }

  // 풍경 조각은 네 가지다. 여행마다 정해져 있어 다시 그려도 바뀌지 않는다.
  const SCENE_CROPS = 4;
  const sceneCrop = id => [...String(id || '')].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) % 9973, 7) % SCENE_CROPS;

  function thumbHtml(trip) {
    const cover = resolveCover(trip);
    return cover.url
      ? `<img class="trip-card-thumb" src="${escapeHtml(cover.url)}" alt="" decoding="async">`
      : `<span class="trip-card-thumb is-scene" data-scene="${Number(sceneCrop(trip.id))}" aria-hidden="true"></span>`;
  }

  function handleCoverUpload(tripId, event) {
    const input = event?.target;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = async () => {
        const targetW = 800;
        const targetH = 450;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');

        const imgRatio = img.width / img.height;
        const targetRatio = targetW / targetH;
        let sWidth, sHeight, sx, sy;
        if (imgRatio > targetRatio) {
          sHeight = img.height;
          sWidth = img.height * targetRatio;
          sx = (img.width - sWidth) / 2;
          sy = 0;
        } else {
          sWidth = img.width;
          sHeight = img.width / targetRatio;
          sx = 0;
          sy = (img.height - sHeight) / 2;
        }
        ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, targetW, targetH);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);

        if (await commitTrip(tripId, target => { target.coverPhoto = compressedDataUrl; })) {
          renderCards();
          showToast('여행 대표 사진이 등록되었습니다!', { mark: 'camera' });
        }
      };
      img.onerror = () => {
        showToast('이미지를 읽지 못했습니다. 다른 사진 파일을 선택해 주세요.');
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    if (input) input.value = '';
  }

  function triggerCoverUpload(tripId, event) {
    if (event) event.stopPropagation();
    if (!tripId) return;
    coverUploadTripId = tripId;
    let input = $('hub-cover-upload-input');
    if (!input) {
      input = document.createElement('input');
      input.id = 'hub-cover-upload-input';
      input.type = 'file';
      input.accept = 'image/*';
      input.className = 'hidden';
      input.addEventListener('change', e => {
        if (coverUploadTripId) handleCoverUpload(coverUploadTripId, e);
      });
      document.body.appendChild(input);
    }
    input.value = '';
    input.click();
  }

  async function removeCover(tripId, event) {
    if (event) event.stopPropagation();
    if (!tripId) return;
    if (confirm('등록된 대표 사진을 삭제하고 기본 테마로 변경하시겠습니까?')) {
      if (await commitTrip(tripId, target => { delete target.coverPhoto; })) {
        renderCards();
        showToast('기본 테마로 복원되었습니다.');
      }
    }
  }

  function renderDDayBadge(trip, now) {
    const stage = T.TripAdapter.resolveTripStage(trip, now);
    const state = stage === 'bucketlist' ? 'bucket' : stage;
    const diff = Math.round((Date.parse(trip.startDate) - Date.parse(T.TripAdapter.localDateKey(now, trip.timeZone))) / 86400000);
    const label = stage === 'planned' ? `D-${diff}` : stage === 'ongoing' ? '여행 중' : stage === 'completed' ? '완료' : '버킷리스트';
    return `<span class="travel-status" data-status="${escapeHtml(state)}">${escapeHtml(label)}</span>`;
  }

  const dayCount = (now, trip) => Math.round((Date.parse(trip.startDate) - Date.parse(T.TripAdapter.localDateKey(now, trip.timeZone))) / 86400000);

  // 상태마다 카드 색과 아래쪽 4px 막대가 얼마나 찼는지. 막대는 여행이 어디쯤 왔는지를, 카드 안의 막대는 예산을 뜻한다.
  function tripProgress(trip, now) {
    const stage = T.TripAdapter.resolveTripStage(trip, now), days = tripDurationDays(trip);
    if (stage === 'bucketlist') {
      const planned = trip.days ? trip.days.length : 0;
      return { cls: 'trip-st-bucket', pct: planned ? Math.min(100, planned * 12) : 15, desc: `버킷리스트 여정 (${planned}개 일정 계획 중)` };
    }
    if (!trip.startDate) return { cls: 'trip-st-planned', pct: 0, desc: '' };
    const diff = dayCount(now, trip), span = days || 1;
    if (stage === 'ongoing') {
      const day = Math.min(span, Math.max(1, -diff + 1)), pct = Math.min(100, Math.max(8, Math.round((day / span) * 100)));
      return { cls: 'trip-st-ongoing', pct, desc: `여행 진행 중 ${pct}% (${day}/${span}일차, 남은 일정 ${Math.max(0, span - day)}일)` };
    }
    if (stage === 'planned') return { cls: 'trip-st-planned', pct: Math.max(10, Math.min(95, Math.round(((60 - Math.min(60, diff)) / 60) * 100))), desc: `D-${diff} · 여행 시작까지 ${diff}일 남음` };
    return { cls: 'trip-st-completed', pct: 100, desc: `여행 완료 (총 ${days}일 여정 완료)` };
  }

  const dotted = value => String(value || '').replace(/-/g, '.');
  function datesText(trip) {
    const days = tripDurationDays(trip);
    if (!trip.startDate) return days ? `날짜 미정 (${days}일)` : '날짜 미정';
    // 같은 해면 뒤쪽 연도는 적지 않는다: 2026.12.24 – 12.29 (6일)
    const start = dotted(trip.startDate), end = dotted(trip.endDate), sameYear = end.slice(0, 5) === start.slice(0, 5);
    return `${start} – ${(sameYear ? end.slice(5) : end) || '미정'}${days ? ` (${days}일)` : ''}`;
  }

  // 나라(국기) → 도시 → 취향 순서. 한 줄에 못 들어가는 것은 보이지 않는다(css/home.css).
  function tagsHtml(trip) {
    const countries = (trip.countries || []).map(name => {
      const resolved = resolveCanonicalCountry(name);
      return { name: resolved?.canonicalName || name, flag: resolved?.country ? resolved.country.flag : getCountryFlag(name) };
    });
    const known = new Set(countries.map(country => country.name));
    const cities = (trip.cities || []).filter(city => !known.has(city)); // 도시 국가(싱가포르)는 한 번만
    return [
      trip.isSample ? '<span class="hub-sample-badge">가상 기능 예제</span>' : '',
      ...countries.map(country => `<span>${T.TravelSpirit.emblemHtml(country.flag, 'globe')} ${escapeHtml(country.name)}</span>`),
      ...cities.slice(0, 3).map(city => `<span>${escapeHtml(city)}</span>`),
      ...(trip.concepts || []).slice(0, 3).map(concept => `<span>#${escapeHtml(concept)}</span>`)
    ].join('');
  }

  // 여행 카드 하나(v3.0.1): 위(제목·상태·그림) → 가운데(날짜·국기·이름표) → 아래(지출/예산·행동). 목록 보기는 같은 내용을 한 덩어리로 줄인다.
  function cardHtml(trip, now, list) {
    const spent = tripSpentKrw(trip), budget = tripBudgetKrw(trip), progress = tripProgress(trip, now);
    const pct = budget > 0 ? Math.round((spent / budget) * 100) : 0, over = pct > 100 ? 1 : 0;
    const badgeHtml = renderDDayBadge(trip, now), idHtml = escapeHtml(trip.id), titleHtml = escapeHtml(trip.title);
    const budgetText = budget > 0 ? `/ ₩${formatManwon(budget)} (${pct}%)` : list ? '/ 미설정' : '/ 예산 미설정';
    const headHtml = `<h3 class="trip-card-title"><button type="button" class="hub-trip-open" data-on-click="hub.openTrip" data-trip-id="${idHtml}" aria-label="${titleHtml} 여행 열기"><span>${titleHtml}</span></button>${badgeHtml}</h3>
        <p class="trip-card-dates">${escapeHtml(datesText(trip))}</p>`;
    const moneyHtml = `<p><strong>₩${escapeHtml(formatManwon(spent))}</strong> ${escapeHtml(budgetText)}</p>`;
    const actionsHtml = `<div class="trip-card-actions">
        <button type="button" data-on-click="hub.openMap" data-trip-id="${idHtml}" aria-label="${titleHtml} 경로 지도" title="경로 지도">${T.TravelSpirit.iconHtml('route')}</button>
        <button type="button" data-on-click="hub.openMenu" data-trip-id="${idHtml}" aria-haspopup="dialog" aria-label="${titleHtml} 여행 관리" title="대표 사진·PDF·삭제">${T.TravelSpirit.iconHtml('more')}</button>
      </div>`;
    const bodyHtml = list
      ? `<div class="trip-card-main">${headHtml}<div class="trip-card-money">${moneyHtml}</div></div>${actionsHtml}`
      : `<div class="trip-card-top"><div class="trip-card-main">${headHtml}</div>${thumbHtml(trip)}</div>
      <div class="trip-card-tags">${tagsHtml(trip)}</div>
      <div class="trip-card-foot">
        <div class="trip-card-money">${moneyHtml}<span class="spirit-bar" data-over="${Number(over)}" aria-hidden="true"><i style="width:${Number(Math.min(100, pct))}%"></i></span></div>
        ${actionsHtml}
      </div>`;
    return `<article class="trip-card trip-st-card ${escapeHtml(progress.cls)}" data-on-click="hub.openTrip" data-trip-id="${idHtml}">
      ${bodyHtml}
      <div class="trip-bottom-bar" title="${escapeHtml(progress.desc)}"><i style="width:${Number(progress.pct)}%"></i></div>
    </article>`;
  }

  // 기본 정렬에서 맨 위에 둘 여행: 진행 중, 없으면 가장 가까운 예정.
  function leadTrip(trips, now) {
    const stageOf = trip => T.TripAdapter.resolveTripStage(trip, now);
    return trips.find(trip => stageOf(trip) === 'ongoing')
      || trips.filter(trip => stageOf(trip) === 'planned').sort((a, b) => dayCount(now, a) - dayCount(now, b))[0]
      || null;
  }

  // 여행 목록 머리와 검색·필터 묶음. 여행이 적으면 접어 첫 여행이 첫 화면에 보이게 한다.
  function syncListHead() {
    const count = (State.trips || []).length;
    const open = count > 0 && (filtersOpen ?? count >= FILTERS_AUTO_OPEN);
    const head = $('hub-list-head'), panel = $('hub-filter-panel');
    if (head) head.hidden = count === 0;
    if (panel) panel.hidden = !open;
    $('hub-filter-toggle')?.setAttribute('aria-expanded', String(open));
  }

  function toggleFilters() {
    filtersOpen = Boolean($('hub-filter-panel')?.hidden);
    syncListHead();
    if (filtersOpen) $('hub-search-input')?.focus({ preventScroll: true });
  }

  // 카드마다 있던 사진·PDF·삭제를 한 창에 모은다. 삭제가 자주 쓰는 버튼 옆에 있지 않게 한다(v2.6.8).
  function openTripMenu(tripId) {
    const trip = (State.trips || []).find(item => item.id === tripId);
    if (!trip) return;
    let modal = $(TRIP_MENU_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = TRIP_MENU_ID;
      modal.className = 'sheet-container sheet-closed';
      document.body.appendChild(modal);
    }
    const custom = resolveCover(trip).isCustom;
    const idHtml = escapeHtml(trip.id);
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="hub.closeMenu"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="hub-trip-menu-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="hub-trip-menu-title">${escapeHtml(trip.title || '여행')}</h3><p>여행 관리</p></div><button type="button" class="sheet-x" data-on-click="hub.closeMenu" aria-label="여행 관리 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body"><div class="hub-trip-menu ui-rows">
          <button type="button" class="ui-row" data-on-click="hub.uploadCover" data-trip-id="${idHtml}">${T.TravelSpirit.iconHtml('camera')} <span class="ui-row-main"><strong>${custom ? '대표 사진 변경' : '대표 사진 등록'}</strong></span></button>
          ${custom ? `<button type="button" class="ui-row" data-on-click="hub.removeCover" data-trip-id="${idHtml}">${T.TravelSpirit.iconHtml('undo')} <span class="ui-row-main"><strong>기본 표지로 되돌리기</strong></span></button>` : ''}
          <button type="button" class="ui-row" data-on-click="hub.openPdf" data-trip-id="${idHtml}">${T.TravelSpirit.iconHtml('doc')} <span class="ui-row-main"><strong>PDF 여행 보고서</strong></span></button>
          <button type="button" class="ui-row" data-on-click="hub.reuseTrip" data-trip-id="${idHtml}">${T.TravelSpirit.iconHtml('copy')} <span class="ui-row-main"><strong>이 일정으로 새 여행</strong></span></button>
          <button type="button" class="ui-row is-danger" data-on-click="hub.deleteTrip" data-trip-id="${idHtml}">${T.TravelSpirit.iconHtml('trash')} <span class="ui-row-main"><strong>여행 삭제</strong></span></button>
        </div></div>
        <div class="sheet-sticky-actions"><button type="button" class="companion-button" data-on-click="hub.closeMenu">닫기</button></div>
      </section>`;
    openModal(TRIP_MENU_ID);
  }

  function closeTripMenu() {
    const modal = $(TRIP_MENU_ID);
    if (modal && !modal.classList.contains('sheet-closed')) closeModal(TRIP_MENU_ID, true);
  }

  // 검색어가 든 장소. 누르면 그 여행의 그날 계획을 열고 장소를 보여 준다.
  const SPOT_RESULTS = 12;
  function renderSpotResults(hits) {
    const box = $('hub-spot-results');
    if (!box) return;
    box.hidden = !hits.length;
    if (!hits.length) { box.innerHTML = ''; return; }
    const rowsHtml = hits.slice(0, SPOT_RESULTS).map(({ trip, day, dayIndex, spot }) => {
      const where = [trip.title || '이름 없는 여행', `Day ${day.dayNum || dayIndex + 1}`, day.date].filter(Boolean).join(' · ');
      return `<li><button type="button" data-on-click="hub.openSpot" data-trip-id="${escapeHtml(trip.id)}" data-day="${Number(dayIndex)}" data-spot-id="${escapeHtml(spot.id || '')}">${T.TravelSpirit.iconHtml('pin')}<span><strong>${escapeHtml(spot.title || '이름 없는 장소')}</strong><small>${escapeHtml(where)}</small></span></button></li>`;
    }).join('');
    const restHtml = hits.length > SPOT_RESULTS ? `<p>${Number(hits.length - SPOT_RESULTS)}곳이 더 있습니다. 낱말을 더 적으면 좁혀집니다.</p>` : '';
    box.innerHTML = `<h3>찾은 장소 ${Number(hits.length)}곳</h3><ul>${rowsHtml}</ul>${restHtml}`;
  }

  // 검색어가 든 에세이(v2.8.5). 여행과 잇지 않은 글도 있으므로 여행 필터와 상관없이 보인다.
  function renderEssayResults() {
    const box = $('hub-essay-results');
    if (!box) return;
    const hits = T.EssayStore.read(state => T.RecordSearch.findEssays(state.essays, State.hubFilters?.search).map(({ essay }) => ({ id: essay.id, title: essay.title, about: [essay.date, essay.oneLine === essay.title ? '' : essay.oneLine].filter(Boolean).join(' · ') })));
    box.hidden = !hits.length;
    if (!hits.length) { box.innerHTML = ''; return; }
    const rowsHtml = hits.slice(0, SPOT_RESULTS).map(essay => `<li><button type="button" data-on-click="essay.openDetail" data-essay-id="${escapeHtml(essay.id)}">${T.TravelSpirit.iconHtml('pencil')}<span><strong>${escapeHtml(essay.title)}</strong><small>${escapeHtml(essay.about)}</small></span></button></li>`).join('');
    const restHtml = hits.length > SPOT_RESULTS ? `<p>${Number(hits.length - SPOT_RESULTS)}편이 더 있습니다. 낱말을 더 적으면 좁혀집니다.</p>` : '';
    box.innerHTML = `<h3>찾은 에세이 ${Number(hits.length)}편</h3><ul>${rowsHtml}</ul>${restHtml}`;
  }

  function openSpot(tripId, dayIndex, spotId) {
    if (!(State.trips || []).some(trip => trip.id === tripId)) return;
    openTripWorkspace(tripId);
    switchTab('plan');
    T.PlanBlocks.revealSpot(dayIndex, spotId);
  }

  function renderCards() {
    const grid = $('trip-cards-grid');
    if (!grid) return;

    syncListHead();

    renderActiveChips();

    const list = State.hubViewMode === 'list';
    grid.className = list ? 'trip-cards is-list' : 'trip-cards';

    const trips = State.trips || [];
    const now = new Date();
    let countOngoing = 0;
    let countPlanned = 0;
    let countCompleted = 0;
    let countBucketlist = 0;

    trips.forEach(trip => {
      const stage = T.TripAdapter.resolveTripStage(trip, now);
      if (stage === 'ongoing') countOngoing++;
      else if (stage === 'planned') countPlanned++;
      else if (stage === 'completed') countCompleted++;
      else countBucketlist++;
    });

    const elAll = $('count-filter-all');
    const elOngoing = $('count-filter-ongoing');
    const elPlanned = $('count-filter-planned');
    const elCompleted = $('count-filter-completed');
    const elBucketlist = $('count-filter-bucketlist');
    if (elAll) elAll.textContent = String(trips.length);
    if (elOngoing) elOngoing.textContent = String(countOngoing);
    if (elPlanned) elPlanned.textContent = String(countPlanned);
    if (elCompleted) elCompleted.textContent = String(countCompleted);
    if (elBucketlist) elBucketlist.textContent = String(countBucketlist);

    // 여행 정보에 없어도 일정에 든 장소 이름이 맞으면 그 여행을 보인다(v2.7.9). 다른 필터에 걸린 여행의 장소는 아래에서 뺀다.
    const spotHits = T.RecordSearch.findSpots(trips, State.hubFilters.search, { isActive: T.LiveItinerary.active });
    const spotTrips = new Set(spotHits.map(hit => hit.trip));

    const filtered = trips.filter(trip => {
      if (State.hubFilters.status !== 'all') {
        if (T.TripAdapter.resolveTripStage(trip, now) !== State.hubFilters.status) return false;
      }

      if (State.hubFilters.search) {
        const q = State.hubFilters.search;
        const searchCorpus = [
          trip.title,
          trip.subtitle,
          trip.style,
          (trip.countries || []).join(' '),
          (trip.cities || []).join(' '),
          (trip.concepts || []).join(' '),
          trip.wishlist || ''
        ].join(' ').toLowerCase();
        if (!searchCorpus.includes(q) && !spotTrips.has(trip)) return false;
      }

      if (State.hubFilters.country && State.hubFilters.country !== 'all') {
        const targetCountry = State.hubFilters.country.toLowerCase();
        const matchCountry = (trip.countries || []).some(c => {
          const res = resolveCanonicalCountry(c);
          const name = res && res.canonicalName ? res.canonicalName.toLowerCase() : String(c).toLowerCase();
          return name === targetCountry || name.includes(targetCountry);
        }) ||
        (trip.cities || []).some(ct => {
          const res = resolveCanonicalCountry(ct);
          return res && res.canonicalName && res.canonicalName.toLowerCase() === targetCountry;
        });
        if (!matchCountry) return false;
      }

      if (State.hubFilters.city && State.hubFilters.city !== 'all') {
        const targetCity = State.hubFilters.city.toLowerCase();
        const matchCity = (trip.cities || []).some(c => String(c).toLowerCase() === targetCity || String(c).toLowerCase().includes(targetCity)) ||
          (trip.days || []).some(d => (cleanCityName(d.city) || '').toLowerCase() === targetCity || (d.city || '').toLowerCase().includes(targetCity)) ||
          (trip.title || '').toLowerCase().includes(targetCity);
        if (!matchCity) return false;
      }

      if (State.hubFilters.concept && State.hubFilters.concept !== 'all') {
        const matchConcept = (trip.concepts || []).includes(State.hubFilters.concept) ||
          (trip.style || '').includes(State.hubFilters.concept);
        if (!matchConcept) return false;
      }

      return true;
    });

    renderSpotResults(spotHits.filter(hit => filtered.includes(hit.trip)));
    renderEssayResults();

    // 정렬 적용 (기본값 latest: 최신 여행 일정 최상단 배치; 예산 정렬은 원화 환산 기준)
    if (State.hubFilters.sort === 'latest' || !State.hubFilters.sort) {
      filtered.sort(compareTripsLatestFirst);
      const lead = leadTrip(filtered, now);
      if (lead) filtered.unshift(...filtered.splice(filtered.indexOf(lead), 1));
    } else if (State.hubFilters.sort === 'date-asc') {
      filtered.sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999'));
    } else if (State.hubFilters.sort === 'budget-desc') {
      filtered.sort((a, b) => tripBudgetKrw(b) - tripBudgetKrw(a));
    } else if (State.hubFilters.sort === 'budget-asc') {
      filtered.sort((a, b) => tripBudgetKrw(a) - tripBudgetKrw(b));
    }

    // Empty State
    if (filtered.length === 0) {
      if (!trips.length && !$('demo-onboarding-offer')?.hidden) {
        grid.innerHTML = '';
        return;
      }
      grid.innerHTML = `
        <div class="hub-empty-spirit">
          ${T.TravelSpirit.poseHtml('map')}
          <div>
            <h3>${trips.length ? '해당 조건의 여행이 없습니다' : '첫 여행을 기록해 보세요'}</h3>
            <p>${trips.length ? '필터를 초기화하거나 새로운 여행 다이어리를 등록해 보세요.' : '내 여행을 만들거나 설정에서 가상 예제를 선택할 수 있습니다.'}</p>
          </div>
          <div class="hub-empty-actions">
            <button type="button" data-on-click="hub.createTrip" class="companion-button companion-primary">${T.TravelSpirit.iconHtml('plus')} 새 여행 만들기</button>
            ${trips.length ? '<button type="button" data-on-click="hub.resetFilters" class="companion-button">필터 초기화</button>' : ''}
            ${trips.length ? '' : '<button type="button" data-on-click="receivedLink.open" class="companion-button">받은 링크로 열기</button>'}
          </div>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(trip => cardHtml(trip, now, list)).join('');
  }

  T.UiActions.define('hub', {
    statusFilter: element => setStatusFilter(element.dataset.status),
    filterChange: () => onFilterChange(),
    countryChange: () => onCountryChange(),
    resetFilters: () => resetFilters(),
    removeFilter: element => removeFilter(element.dataset.filterKey),
    toggleViewMode: () => toggleViewMode(),
    toggleFilters: () => toggleFilters(),
    openMenu: (element, event) => { event.stopPropagation(); openTripMenu(element.dataset.tripId); },
    closeMenu: () => closeTripMenu(),
    openTrip: element => openTripWorkspace(element.dataset.tripId),
    openSpot: element => openSpot(element.dataset.tripId, Number(element.dataset.day), element.dataset.spotId),
    openMap: (element, event) => { event.stopPropagation(); openTripWorkspace(element.dataset.tripId); navigateToInteractiveMap(); },
    uploadCover: (element, event) => { closeTripMenu(); triggerCoverUpload(element.dataset.tripId, event); },
    removeCover: (element, event) => { closeTripMenu(); return removeCover(element.dataset.tripId, event); },
    openPdf: (element, event) => { closeTripMenu(); return T.ReportUI.openTripReport(element.dataset.tripId, event); },
    reuseTrip: element => { closeTripMenu(); T.TripActions.openReuse(element.dataset.tripId); },
    deleteTrip: (element, event) => { closeTripMenu(); return requestDeleteTrip(element.dataset.tripId, event); },
    createTrip: () => T.CreateTrip.open(),
    home: () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  });

  T.HubView = Object.freeze({
    render,
    renderCards,
    renderEssayResults,
    setStatusFilter,
    onCountryChange,
    onFilterChange,
    resetFilters,
    toggleViewMode,
    toggleFilters,
    openTripMenu,
    updateViewModeButton,
    updateFilterDropdowns,
    renderActiveChips,
    removeFilter,
    datesText,
    resolveCover,
    triggerCoverUpload,
    handleCoverUpload,
    removeCover,
    renderDDayBadge
  });
})(typeof window !== 'undefined' ? window : globalThis);
