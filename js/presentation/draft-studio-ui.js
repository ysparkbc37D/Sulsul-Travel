/* 일정 초안 만들기 창 (v2.2.5, 계획 4단계 16차). index.html의 #modal-ai-trip을 다룬다.
 * 여행의 나라·도시·기간·거점별 일수·취향을 고쳐 저장하거나, 그대로 새 초안을 만든다.
 * 갈 곳 고르기는 새 여행 만들기와 함께 쓰는 presentation/destination-search.js가 그린다(v2.8.8, v3.0.1).
 * 셸 함수(getActiveTrip·cleanCityName·requireSharedPlanEdit·commitTripCommand·
 * renderActiveTripWorkspace·startAiDraftJob·generateAiItinerary·cancelActiveAiJob·
 * openModal·closeModal·showToast·escapeHtml)와 전역 State·COUNTRY_DATABASE는 부를 때 찾는다.
 * 모든 동작은 data-on-click/data-on-input/data-on-change="draftStudio.*"로 잇고,
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);

  const STUDIO_CONCEPTS = Object.freeze([
    { id: '배낭', icon: 'backpack', label: '배낭' },
    { id: '맛집', icon: 'food', label: '미식' },
    { id: '문화', icon: 'temple', label: '문화' },
    { id: '럭셔리', icon: 'crown', label: '럭셔리' },
    { id: '자연', icon: 'mountain', label: '자연' },
    { id: '힐링', icon: 'leaf', label: '힐링' },
    { id: '가성비', icon: 'purse', label: '가성비' },
    { id: '가족', icon: 'people', label: '가족' }
  ]);

  const state = {
    tripId: null,
    selectedCountries: [],
    selectedCities: {},
    customCities: {},
    countries: [],
    cities: [],
    startDate: '',
    endDate: '',
    durationDays: 5,
    arrivalTime: '14:00',
    departureTime: '17:00',
    concepts: [],
    prompt: '',
    hubs: []
  };

  let savingSettings = false;

  function utcDateDiffDays(startIso, endIso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startIso || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(endIso || ''))) {
      return null;
    }
    const [sy, sm, sd] = String(startIso).split('-').map(Number);
    const [ey, em, ed] = String(endIso).split('-').map(Number);
    const diff = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;
    return Number.isFinite(diff) ? diff : null;
  }

  function openTripDraftStudio() {
    const trip = getActiveTrip();
    if (!trip) return;

    state.tripId = trip.id;
    state.selectedCountries = [];
    state.selectedCities = {};
    state.customCities = {};

    const rawCountries = Array.isArray(trip.countries) ? trip.countries : (trip.countries ? [trip.countries] : []);
    rawCountries.forEach(item => {
      if (!item || typeof item !== 'string') return;
      const clean = cleanCityName(item);
      const country = (typeof COUNTRY_DATABASE !== 'undefined')
        ? COUNTRY_DATABASE.find(c =>
            c.name === clean || c.name === item || c.code === clean || c.code === item ||
            (c.aliases || []).includes(clean.toLowerCase()) || (c.aliases || []).includes(item.toLowerCase())
          )
        : null;
      if (country) {
        if (!state.selectedCountries.includes(country.code)) {
          state.selectedCountries.push(country.code);
        }
      } else if (clean) {
        state.selectedCountries.push(T.CountryCatalog.customCountry(clean).code);
      }
    });

    state.selectedCountries.forEach(code => {
      state.selectedCities[code] = [];
      state.customCities[code] = [];
    });

    if (Array.isArray(trip.hubAllocations) && trip.hubAllocations.length > 0) {
      trip.hubAllocations.forEach(hub => {
        const cMatch = (typeof COUNTRY_DATABASE !== 'undefined')
          ? COUNTRY_DATABASE.find(c => c.code === hub.code || c.name === hub.name || c.name === hub.country)
          : null;
        const targetCode = cMatch ? cMatch.code : state.selectedCountries[0];
        if (targetCode && Array.isArray(hub.cities)) {
          if (!state.selectedCities[targetCode]) state.selectedCities[targetCode] = [];
          hub.cities.forEach(city => {
            if (!state.selectedCities[targetCode].includes(city)) {
              state.selectedCities[targetCode].push(city);
            }
          });
        }
      });
    }

    const rawTripCities = Array.isArray(trip.cities) ? trip.cities : (trip.cities ? [trip.cities] : []);
    rawTripCities.forEach(cityName => {
      if (!cityName || typeof cityName !== 'string') return;
      const clName = cleanCityName(cityName);
      let matchedCode = null;
      for (const code of state.selectedCountries) {
        const cObj = (typeof COUNTRY_DATABASE !== 'undefined') ? COUNTRY_DATABASE.find(c => c.code === code) : null;
        if (cObj && ((cObj.popularCities || []).some(pc => pc.includes(clName) || clName.includes(pc)) || (state.customCities[code] || []).includes(cityName))) {
          matchedCode = code;
          break;
        }
      }
      if (!matchedCode && state.selectedCountries.length > 0) {
        matchedCode = state.selectedCountries[0];
      }
      if (matchedCode) {
        if (!state.selectedCities[matchedCode]) state.selectedCities[matchedCode] = [];
        if (!state.selectedCities[matchedCode].includes(cityName)) {
          state.selectedCities[matchedCode].push(cityName);
        }
      }
    });

    state.selectedCountries.forEach(code => {
      const cObj = (typeof COUNTRY_DATABASE !== 'undefined') ? COUNTRY_DATABASE.find(c => c.code === code) : null;
      const popular = cObj ? (cObj.popularCities || []) : [];
      (state.selectedCities[code] || []).forEach(ct => {
        if (!popular.includes(ct)) {
          if (!state.customCities[code]) state.customCities[code] = [];
          if (!state.customCities[code].includes(ct)) {
            state.customCities[code].push(ct);
          }
        }
      });
    });

    state.startDate = trip.startDate || '';
    state.endDate = trip.endDate || '';
    state.durationDays = Math.max(1, Number(trip.durationDays || trip.days?.length || 5));
    state.arrivalTime = trip.arrivalTime || '14:00';
    state.departureTime = trip.departureTime || '17:00';
    state.concepts = Array.isArray(trip.concepts) ? trip.concepts.slice() : [];
    state.prompt = trip.wishlist || '';

    if (trip.hubAllocations && Array.isArray(trip.hubAllocations) && trip.hubAllocations.length > 0 && trip.hubAllocations.length === state.selectedCountries.length) {
      state.hubs = trip.hubAllocations.map(h => ({ ...h }));
    } else {
      recalcDraftStudioHubs();
    }

    const subtitleEl = $('draft-studio-subtitle');
    if (subtitleEl) {
      const cNames = state.selectedCountries.map(code => COUNTRY_DATABASE.find(c => c.code === code)?.name || code);
      subtitleEl.textContent = `${trip.title || trip.name || '여행'} · ${cNames.join(', ') || '여행지'}`;
    }

    destinations().reset();

    const startEl = $('draft-studio-start-date');
    const endEl = $('draft-studio-end-date');
    const badgeEl = $('draft-studio-total-days-badge');
    const arrEl = $('draft-studio-arr-time');
    const depEl = $('draft-studio-dep-time');

    if (startEl) startEl.value = state.startDate;
    if (endEl) endEl.value = state.endDate;
    if (badgeEl) badgeEl.textContent = `총 ${state.durationDays}일간`;
    if (arrEl) arrEl.value = state.arrivalTime;
    if (depEl) depEl.value = state.departureTime;

    renderDraftStudioHubSteppers();
    renderDraftStudioConcepts();

    const promptEl = $('ai-trip-prompt');
    if (promptEl) promptEl.value = state.prompt;

    openModal('modal-ai-trip');
  }

  let picker = null;
  const destinations = () => picker ||= T.DestinationSearch.create({
    ns: 'draftStudio',
    ids: { input: 'draft-studio-search-input', clear: 'btn-clear-draft-search', chips: 'draft-studio-country-chips', badge: 'draft-studio-country-count-badge', board: 'draft-studio-selected-destinations-board', region: 'draft-tab-reg-', city: 'input-draft-custom-city-' },
    selected: () => state.selectedCountries, cities: () => state.selectedCities, customCities: () => state.customCities,
    changed: () => recalcDraftStudioHubs()
  });

  function recalcDraftStudioHubs() {
    const selectedCountryObjs = (state.selectedCountries || [])
      .map(code => COUNTRY_DATABASE.find(c => c.code === code))
      .filter(Boolean);
    const countryNames = selectedCountryObjs.map(c => c.name);
    const allCities = [];
    (state.selectedCountries || []).forEach(code => {
      (state.selectedCities[code] || []).forEach(ct => {
        if (!allCities.includes(ct)) allCities.push(ct);
      });
    });

    state.countries = countryNames;
    state.cities = allCities;
    state.hubs = T.CreateTrip.allocateTripHubs(countryNames, allCities, state.durationDays);
    renderDraftStudioHubSteppers();
  }

  // 출발일을 종료일 뒤로 옮기면 종료일도 같은 길이만큼 옮긴다. 예전에는 경고만 떠서 종료일을 따로 고쳐야 했다(v2.8.3).
  function handleDraftStudioDatesChange(element) {
    const start = $('draft-studio-start-date')?.value || '';
    let end = $('draft-studio-end-date')?.value || '';
    if (element?.id === 'draft-studio-start-date' && T.TripDates.iso(start) && end && end < start) {
      end = T.TripDates.addDays(start, Math.max(1, Number(state.durationDays) || 1) - 1);
      $('draft-studio-end-date').value = end;
    }
    if (!start || !end) return;
    if (end < start) {
      if (typeof showToast === 'function') showToast('종료일은 출발일보다 빠를 수 없습니다.');
      return;
    }
    const diff = utcDateDiffDays(start, end);
    if (!diff || diff < 1) return;
    state.durationDays = diff;
    state.startDate = start;
    state.endDate = end;
    const badgeEl = $('draft-studio-total-days-badge');
    if (badgeEl) badgeEl.textContent = `총 ${diff}일간`;
    recalcDraftStudioHubs();
  }

  function renderDraftStudioHubSteppers() {
    const container = $('draft-studio-hub-steppers'), statusEl = $('draft-studio-balance-status');
    if (!container) return;
    const sum = state.hubs.reduce((days, hub) => days + (Number(hub.dayCount) || 0), 0), left = state.durationDays - sum;
    if (statusEl) {
      statusEl.dataset.ok = left ? '0' : '1';
      statusEl.textContent = `나눈 날 ${sum}일 · 여행 ${state.durationDays}일 (${left > 0 ? `${left}일 부족` : left < 0 ? `${-left}일 초과` : '일치'})`;
    }
    const held = container.contains(document.activeElement) ? document.activeElement.dataset : null;
    const stepHtml = (hub, index, delta, icon, label) => `<button type="button" class="ui-icon-btn" data-on-click="draftStudio.adjustHubDays" data-hub-index="${Number(index)}" data-delta="${Number(delta)}" aria-label="${escapeHtml(`${hub.name} 하루 ${label}`)}">${iconHtml(icon)}</button>`;
    container.innerHTML = state.hubs.map((hub, index) => `<div class="ui-row is-static"><span class="route-flag">${T.TravelSpirit.emblemHtml(hub.flag, 'pin')}</span><span class="ui-row-main"><strong>${escapeHtml(hub.name)}</strong><small>${escapeHtml([`Day ${Number(hub.startDayNum)}~${Number(hub.endDayNum)}`, (hub.cities || []).join(', ')].filter(Boolean).join(' · '))}</small></span><span class="day-stepper">${stepHtml(hub, index, -1, 'minus', '줄이기')}<b>${Number(hub.dayCount)}일</b>${stepHtml(hub, index, 1, 'plus', '늘리기')}</span></div>`).join('') || '<p class="ui-none">나라나 도시를 고르면 머무는 날을 나눌 수 있습니다.</p>';
    if (held) container.querySelector(`[data-hub-index="${Number(held.hubIndex)}"][data-delta="${Number(held.delta)}"]`)?.focus({ preventScroll: true });
  }

  function adjustDraftStudioHubDays(hubIndex, delta) {
    const idx = Number(hubIndex);
    const step = Number(delta);
    if (!Number.isInteger(idx) || !Number.isFinite(step)) return;
    const hub = state.hubs[idx];
    if (!hub) return;
    const newDays = Number(hub.dayCount) + step;
    if (newDays < 1) return;
    hub.dayCount = newDays;

    let cur = 1;
    state.hubs.forEach(h => {
      h.startDayNum = cur;
      h.endDayNum = cur + h.dayCount - 1;
      cur += h.dayCount;
    });

    renderDraftStudioHubSteppers();
  }

  function autoBalanceDraftStudioHubs() {
    recalcDraftStudioHubs();
  }

  function renderDraftStudioConcepts() {
    const container = $('draft-studio-concept-chips');
    if (!container) return;
    container.innerHTML = STUDIO_CONCEPTS.map(c => `<button type="button" class="spirit-chip" data-on-click="draftStudio.toggleConcept" data-concept="${escapeHtml(c.id)}" aria-pressed="${state.concepts.includes(c.id) ? 'true' : 'false'}">${iconHtml(c.icon)} ${escapeHtml(c.label)}</button>`).join('');
  }

  function toggleDraftStudioConcept(conceptId) {
    if (!conceptId) return;
    const idx = state.concepts.indexOf(conceptId);
    if (idx >= 0) {
      state.concepts.splice(idx, 1);
    } else {
      state.concepts.push(conceptId);
    }
    renderDraftStudioConcepts();
  }

  function captureDraftStudioSettings(trip) {
    const startDate = $('draft-studio-start-date')?.value || trip.startDate || '';
    const endDate = $('draft-studio-end-date')?.value || trip.endDate || '';
    if (startDate && endDate && endDate < startDate) {
      throw new Error('종료일은 출발일보다 빠를 수 없습니다.');
    }
    const count = state.hubs.reduce((sum, hub) => sum + (Number(hub.dayCount) || 0), 0);
    if (!count || count > 60) throw new Error('거점별 체류일을 1~60일 범위에서 정리해 주세요.');
    const countries = (state.selectedCountries || []).map(code => COUNTRY_DATABASE.find(country => country.code === code)?.name).filter(Boolean);
    const cities = [...new Set((state.selectedCountries || []).flatMap(code => state.selectedCities[code] || []))];
    return {
      countries: countries.length ? countries : (trip.countries || []),
      cities,
      startDate,
      endDate,
      durationDays: count,
      arrivalTime: $('draft-studio-arr-time')?.value || trip.arrivalTime,
      departureTime: $('draft-studio-dep-time')?.value || trip.departureTime,
      concepts: state.concepts.slice(),
      wishlist: $('ai-trip-prompt')?.value.trim() || '',
      hubAllocations: state.hubs.map(hub => ({ ...hub }))
    };
  }

  // 설정을 저장한다. 기간이 바뀌면 하루 날짜도 함께 옮긴다(domain/trip-dates.js). 물어본 창을 닫으면 저장하지 않고 null을 돌려준다.
  async function commitSettings(trip, expectedRevision, settings) {
    const decision = await T.TripDatesUI.decide(trip, settings);
    if (!decision) return null;
    const saved = T.TripDates.capture(trip);
    const done = await commitTripCommand({ tripId: trip.id, expectedRevision, change: target => {
      Object.assign(target, settings);
      // 날짜를 정하면 더는 버킷리스트가 아니다.
      if (settings.startDate) target.isBucketlist = false;
      T.TripDatesUI.apply(target, decision);
    } });
    return done ? { decision, saved } : null;
  }

  async function saveDraftStudioSettingsOnly() {
    const genBtn = $('btn-generate-ai-itinerary');
    if (savingSettings || genBtn?.disabled) return false;
    const trip = getActiveTrip();
    if (!trip || !requireSharedPlanEdit()) return false;
    let settings;
    try {
      settings = captureDraftStudioSettings(trip);
    } catch (error) {
      showToast(error.message);
      return false;
    }
    savingSettings = true;
    const btn = $('btn-save-draft-settings');
    if (btn) btn.disabled = true;
    if (genBtn) genBtn.disabled = true;
    try {
      const result = await commitSettings(trip, trip.revision, settings);
      if (!result) return false;
      renderActiveTripWorkspace();
      closeModal('modal-ai-trip', true);
      if (!T.TripDatesUI.announce(trip.id, result.saved, result.decision)) showToast('여행 설정을 저장했습니다. 기존 일정은 초안 승인 후 변경됩니다.');
      return true;
    } finally {
      savingSettings = false;
      if (btn) btn.disabled = false;
      if (genBtn) genBtn.disabled = false;
    }
  }

  async function executeDraftStudioGeneration() {
    const button = $('btn-generate-ai-itinerary');
    const saveBtn = $('btn-save-draft-settings');
    if (savingSettings || button?.disabled) return false;
    const trip = getActiveTrip();
    if (!trip || !requireSharedPlanEdit()) return false;
    const tripId = trip.id;
    const revision = trip.revision;
    const engine = document.querySelector('input[name="draft-studio-engine"]:checked')?.value || 'smart_local';
    const loader = $('ai-trip-loading');
    let settings;
    try {
      settings = captureDraftStudioSettings(trip);
    } catch (error) {
      showToast(error.message);
      return false;
    }
    const legs = T.TripCities.draftLegs(trip, settings);
    savingSettings = true;
    if (button) button.disabled = true;
    if (saveBtn) saveBtn.disabled = true;
    if (engine !== 'smart_local') {
      try {
        const saved = await commitSettings(trip, revision, settings);
        if (!saved) return false;
        T.TripDatesUI.announce(tripId, saved.saved, saved.decision, { undo: false });
        // generateAiItinerary()는 button.disabled를 자체 중복 실행 가드로 확인하므로 호출 직전에 풀어 준다.
        if (button) button.disabled = false;
        await generateAiItinerary({ hubs: legs });
        return true;
      } finally {
        savingSettings = false;
        if (button) button.disabled = false;
        if (saveBtn) saveBtn.disabled = false;
      }
    }
    if (loader) loader.classList.remove('hidden');
    try {
      await new Promise(resolve => setTimeout(resolve, 100));
      const concepts = settings.concepts.length ? settings.concepts : ['사용자 맞춤 여행'];
      const context = [...settings.countries, ...settings.cities].join(', ');
      const days = T.CreateTrip.generateAutoSpotsForTrip(
        settings.countries[0] || '여행지',
        settings.durationDays,
        concepts,
        settings.wishlist,
        settings.arrivalTime,
        settings.departureTime,
        context,
        legs,
        settings.startDate
      );
      if (getActiveTrip()?.id !== tripId) {
        throw new Error('다른 여행으로 이동했습니다. 원래 여행에서 다시 생성해 주세요.');
      }
      const saved = await commitSettings(trip, revision, settings);
      if (!saved) return false;
      T.TripDatesUI.announce(tripId, saved.saved, saved.decision, { undo: false });
      const current = State.trips.find(item => item.id === tripId);
      const result = await startAiDraftJob({
        id: 'local-itinerary:' + tripId + ':' + Date.now(),
        tripId,
        kind: 'itinerary',
        targetId: 'itinerary',
        baseRevision: current.revision,
        input: {
          preparedDays: days,
          localDraft: true,
          expectedDayCount: settings.durationDays,
          minSpotsPerDay: 3,
          edgeMinSpotsPerDay: 2,
          replacePlanStructure: true,
          hubs: legs,
          defaultCity: settings.cities[0] || settings.countries[0] || '여행지'
        }
      });
      if (result.state === 'awaiting_review') closeModal('modal-ai-trip', true);
      return result.state === 'awaiting_review';
    } catch (error) {
      showToast('초안을 생성하지 못했습니다. 기존 일정은 유지됩니다. ' + error.message, 6000);
      return false;
    } finally {
      savingSettings = false;
      if (button) button.disabled = false;
      if (saveBtn) saveBtn.disabled = false;
      if (loader) loader.classList.add('hidden');
    }
  }

  T.UiActions.define('draftStudio', {
    open: () => openTripDraftStudio(),
    datesChange: element => handleDraftStudioDatesChange(element),
    autoBalance: () => autoBalanceDraftStudioHubs(),
    adjustHubDays: el => adjustDraftStudioHubDays(Number(el.dataset.hubIndex), Number(el.dataset.delta)),
    toggleConcept: el => toggleDraftStudioConcept(el.dataset.concept),
    cancel: () => { cancelActiveAiJob(); closeModal('modal-ai-trip'); },
    saveSettings: () => saveDraftStudioSettingsOnly(),
    execute: () => executeDraftStudioGeneration()
  });

  T.DraftStudio = {
    state,
    open: openTripDraftStudio,
    setRegionFilter: key => destinations().setRegion(key),
    addCustomCountry: name => destinations().addCustomCountry(name),
    toggleCountry: code => destinations().toggleCountry(code),
    toggleCity: (code, city) => destinations().toggleCity(code, city),
    recalcHubs: recalcDraftStudioHubs,
    handleDatesChange: handleDraftStudioDatesChange,
    renderHubSteppers: renderDraftStudioHubSteppers,
    adjustHubDays: adjustDraftStudioHubDays,
    autoBalanceHubs: autoBalanceDraftStudioHubs,
    renderConcepts: renderDraftStudioConcepts,
    toggleConcept: toggleDraftStudioConcept,
    captureSettings: captureDraftStudioSettings,
    saveSettingsOnly: saveDraftStudioSettingsOnly,
    executeGeneration: executeDraftStudioGeneration
  };
})(typeof window !== 'undefined' ? window : globalThis);
