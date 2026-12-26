/* 새 여행 만들기 모달·전 세계 국가/도시 스마트 선택기·시차 안내·거점 일자 배분 (v2.2.4, 계획 4단계 15차).
 * index.html의 #modal-create-trip 제어와
 * renderConceptChips·toggleConceptChip·initCreateTripDestinationPicker·setCreateTripRegionFilter·
 * handleCreateTripSearch·clearCreateTripSearch·renderCreateTripCountryChips·addCustomCreateTripCountry·
 * toggleCreateTripCountry·renderCreateTripSelectedBoard·toggleCreateTripCity·addCustomCreateTripCity·
 * syncCreateTripHiddenInputs·handleTripDatesChange·populateCreateTripCurrencyOptions·openCreateTripModal·
 * handleTripFormCountryInput·selectQuickFormCountry·updateCreateTripTzBanner·
 * allocateTripHubs·submitCreateTrip을 옮겼다. 비행 시간·예시 일정·첫 준비물은 domain/trip-starter.js(SulsulTravel.TripStarter)가 정한다(v3.0.0).
 * 셸 함수(getActiveTrip·cleanCityName·resolveCountryInfo·resolveCanonicalCountry·resolveTripPack·
 * cleanApiKey·splitTravelList·
 * commitTripsCommand·generateAiItinerary·dismissDemoOffer·openModal·closeModal·switchView·showToast·escapeHtml)와
 * 전역 State·COUNTRY_DATABASE·CURRENCY_INFO·TRAVEL_CONCEPTS는 부를 때 찾는다.
 * 모든 동작은 data-on-click/data-on-input/data-on-change="createTrip.*"로 잇고,
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  const REGION_KEYS = Object.freeze([
    'all', 'east_asia', 'southeast_asia', 'south_central_asia',
    'europe', 'americas', 'oceania', 'mideast_africa'
  ]);

  let tzListenersBound = false;
  let customCityKeyBound = false;
  let submittingTrip = false;

  // UTC 자정 기준으로 날짜를 더해 한국(UTC+9) 등 양(+)의 시간대에서 하루가 앞당겨지지 않게 한다.
  function formatCalendarDateOffset(startIso, offsetDays) {
    if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(String(startIso))) {
      return `Day ${Number(offsetDays) + 1}`;
    }
    const [y, m, d] = String(startIso).split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + Number(offsetDays || 0)));
    return dt.toISOString().slice(0, 10);
  }

  function resolveSuggestedYear() {
    const startVal = $('trip-form-start')?.value || '';
    const match = /^(\d{4})-/.exec(startVal);
    return match ? match[1] : String(new Date().getFullYear());
  }

  // ── 1. 여행 컨셉 칩 ──
  function renderConceptChips() {
    const container = $('trip-form-concept-chips');
    if (!container) return;
    container.innerHTML = TRAVEL_CONCEPTS.map(c => {
      const isSelected = State.createTripSelectedConcepts.includes(c.id);
      return `<button type="button" data-on-click="createTrip.toggleConcept" data-concept="${escapeHtml(c.id)}" aria-pressed="${isSelected ? 'true' : 'false'}" class="${isSelected ? 'sulsul-chip is-active' : 'sulsul-chip'}">${T.TravelSpirit.labelHtml(c.label)}</button>`;
    }).join('');
  }

  function toggleConceptChip(conceptId) {
    if (!conceptId) return;
    const idx = State.createTripSelectedConcepts.indexOf(conceptId);
    if (idx >= 0) {
      State.createTripSelectedConcepts.splice(idx, 1);
    } else {
      State.createTripSelectedConcepts.push(conceptId);
    }
    renderConceptChips();
  }

  // ── 2. 전 세계 국가·도시 스마트 선택기 ──
  function ensureCustomCityKeyListener() {
    if (customCityKeyBound) return;
    const board = $('create-trip-selected-destinations-board');
    if (!board) return;
    board.addEventListener('keydown', evt => {
      if (evt.key !== 'Enter') return;
      const target = evt.target;
      if (target && target.dataset && target.dataset.customCityCountry) {
        evt.preventDefault();
        addCustomCreateTripCity(target.dataset.customCityCountry);
      }
    });
    customCityKeyBound = true;
  }

  function initCreateTripDestinationPicker() {
    State.createTripSelectedRegion = 'all';
    State.createTripSearchQuery = '';
    State.createTripSelectedCountries = [];
    State.createTripSelectedCities = {};
    State.createTripCustomCities = {};

    const searchInput = $('create-trip-search-input');
    if (searchInput) searchInput.value = '';
    const clearBtn = $('btn-clear-create-search');
    if (clearBtn) clearBtn.classList.add('hidden');

    ensureCustomCityKeyListener();
    setCreateTripRegionFilter('all');
    renderCreateTripCountryChips();
    renderCreateTripSelectedBoard();
  }

  function setCreateTripRegionFilter(regionKey = 'all') {
    const safeRegion = REGION_KEYS.includes(regionKey) ? regionKey : 'all';
    State.createTripSelectedRegion = safeRegion;
    REGION_KEYS.forEach(r => {
      const tab = $(`tab-reg-${r}`);
      if (tab) {
        const active = r === safeRegion;
        tab.className = active ? 'sulsul-chip is-active shrink-0' : 'sulsul-chip shrink-0';
        tab.setAttribute('aria-pressed', String(active));
      }
    });
    renderCreateTripCountryChips();
  }

  function handleCreateTripSearch(val) {
    State.createTripSearchQuery = (val || '').trim().toLowerCase();
    const clearBtn = $('btn-clear-create-search');
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', !State.createTripSearchQuery);
    }
    destinations().typed();
  }

  function clearCreateTripSearch() {
    const searchInput = $('create-trip-search-input');
    if (searchInput) searchInput.value = '';
    handleCreateTripSearch('');
  }

  // 찾기와 결과 칩은 AI 일정 창과 함께 쓴다(presentation/destination-search.js, v2.8.8).
  let picker = null;
  const destinations = () => picker ||= T.DestinationSearch.create({
    ns: 'createTrip', chipsId: 'create-trip-country-chips', badgeId: 'create-trip-country-count-badge', inputId: 'create-trip-search-input',
    region: () => State.createTripSelectedRegion, query: () => State.createTripSearchQuery ? $('create-trip-search-input')?.value || State.createTripSearchQuery : '',
    selected: () => State.createTripSelectedCountries, cities: () => State.createTripSelectedCities, customCities: () => State.createTripCustomCities,
    toggleCountry: code => toggleCreateTripCountry(code), search: value => { const input = $('create-trip-search-input'); if (input) input.value = value; handleCreateTripSearch(value); },
    changed: () => { renderCreateTripSelectedBoard(); syncCreateTripHiddenInputs(); }
  });
  const renderCreateTripCountryChips = () => destinations().render();

  function toggleCreateTripCountry(countryCode) {
    const country = COUNTRY_DATABASE.find(c => c.code === countryCode);
    if (!country) return;

    const idx = State.createTripSelectedCountries.indexOf(countryCode);
    if (idx >= 0) {
      State.createTripSelectedCountries.splice(idx, 1);
      delete State.createTripSelectedCities[countryCode];
      delete State.createTripCustomCities[countryCode];
    } else {
      State.createTripSelectedCountries.push(countryCode);
      State.createTripSelectedCities[countryCode] = [];

      const currSelect = $('trip-form-curr');
      if (currSelect && country.currency) {
        for (let i = 0; i < currSelect.options.length; i++) {
          if (currSelect.options[i].value === country.currency) {
            currSelect.value = country.currency;
            break;
          }
        }
      }
    }

    renderCreateTripCountryChips();
    renderCreateTripSelectedBoard();
    syncCreateTripHiddenInputs();
  }

  function renderCreateTripSelectedBoard() {
    const container = $('create-trip-selected-destinations-board');
    if (!container) return;

    if (!State.createTripSelectedCountries || State.createTripSelectedCountries.length === 0) {
      container.innerHTML = [
        '<div class="p-3 rounded-xl bg-white dark:bg-stone-900 border border-dashed border-amber-400/60 dark:border-amber-700/50 text-center space-y-1">',
        '  <div class="text-amber-600 dark:text-amber-400 font-bold text-xs flex items-center justify-center gap-1.5">',
        '    <i class="fa-solid fa-map-location-dot"></i>',
        '    <span>방문할 국가를 위에서 선택해 주세요</span>',
        '  </div>',
        '  <p class="text-[10px] text-stone-500 dark:text-stone-400">',
        '    국가를 선택하면 예상 방문 도시를 복수로 선택하고 AI 일정 동선 순서를 지정할 수 있습니다.',
        '  </p>',
        '</div>'
      ].join('');
      return;
    }

    container.innerHTML = State.createTripSelectedCountries.map(code => {
      const country = COUNTRY_DATABASE.find(c => c.code === code);
      if (!country) return '';

      const selectedCities = State.createTripSelectedCities[code] || [];
      const customCities = State.createTripCustomCities[code] || [];
      const allAvailableCities = [...(country.popularCities || []), ...customCities];
      const uniqueCities = allAvailableCities.filter((city, index, self) => self.indexOf(city) === index);

      const cityButtons = uniqueCities.map(city => {
        const cityIdx = selectedCities.indexOf(city);
        const isCitySelected = cityIdx >= 0;
        const badgeHtml = isCitySelected
          ? `<span class="sulsul-chip-badge">${Number(cityIdx + 1)}</span>`
          : '<span class="text-stone-400 text-[10px]">+</span>';
        return [
          `<button type="button" data-city-chip="true" data-on-click="createTrip.toggleCity" data-code="${escapeHtml(country.code)}" data-city="${escapeHtml(city)}" aria-pressed="${isCitySelected ? 'true' : 'false'}" class="${isCitySelected ? 'sulsul-chip is-active' : 'sulsul-chip'}">`,
          badgeHtml,
          `  <span>${escapeHtml(city)}</span>`,
          '</button>'
        ].join('');
      }).join('');

      return [
        '<div class="p-3 rounded-xl bg-white dark:bg-stone-900 border border-[#e8e2d5] dark:border-stone-800 space-y-2.5 shadow-sm w-full max-w-full overflow-hidden">',
        '  <div class="flex items-center justify-between gap-2 border-b border-[#e8e2d5]/60 dark:border-stone-800 pb-2 flex-wrap sm:flex-nowrap">',
        '    <div class="flex items-center gap-1.5 min-w-0 flex-wrap">',
        `      <span class="text-base sm:text-lg shrink-0">${T.TravelSpirit.emblemHtml(country.flag, 'globe')}</span>`,
        `      <span class="font-black text-xs text-[#1c1917] dark:text-stone-100 truncate">${escapeHtml(country.name)}</span>`,
        `      <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-700 shrink-0">${country.currency ? `${escapeHtml(country.currency)} (${escapeHtml(country.currName)})` : '통화 미정'}</span>`,
        `      <span class="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold shrink-0">${Number(selectedCities.length)}개 도시 선택됨</span>`,
        '    </div>',
        `    <button type="button" data-on-click="createTrip.toggleCountry" data-code="${escapeHtml(country.code)}" class="text-stone-400 hover:text-rose-500 text-xs px-1.5 py-0.5 rounded transition cursor-pointer shrink-0 ml-auto" title="이 국가 제외">✕ 제외</button>`,
        '  </div>',
        '  <div class="space-y-1.5 w-full">',
        '    <div class="text-[11px] text-[#44403c] dark:text-stone-300 font-bold flex items-center justify-between"><span>예상 방문 도시 (터치하여 선택/해제, 순서대로 동선 반영):</span></div>',
        '    <div class="flex flex-wrap gap-1.5 pt-0.5 w-full">' + cityButtons + '</div>',
        '  </div>',
        '  <div class="flex items-center gap-1.5 pt-1 w-full min-w-0">',
        '    <div class="relative flex-1 min-w-0">',
        `      <input type="text" id="input-custom-city-${escapeHtml(country.code)}" data-custom-city-country="${escapeHtml(country.code)}" placeholder="목록 외 소도시/근교 (예: 론다)" class="w-full min-w-0 px-2.5 py-1.5 bg-[#faf8f5] dark:bg-stone-800 border border-[#e8e2d5] dark:border-stone-700 rounded-lg text-xs text-[#1c1917] dark:text-[#ededed] placeholder-stone-400 focus:outline-none focus:border-[#a2601b]">`,
        '    </div>',
        `    <button type="button" data-on-click="createTrip.addCustomCity" data-code="${escapeHtml(country.code)}" class="px-2.5 sm:px-3 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold border border-stone-200 dark:border-stone-700 transition cursor-pointer shrink-0 whitespace-nowrap">+ 도시 추가</button>`,
        '  </div>',
        '</div>'
      ].join('');
    }).join('');
  }

  function toggleCreateTripCity(countryCode, cityName) {
    if (!countryCode || !cityName) return;
    if (!State.createTripSelectedCities[countryCode]) {
      State.createTripSelectedCities[countryCode] = [];
    }
    const list = State.createTripSelectedCities[countryCode];
    const idx = list.indexOf(cityName);
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.push(cityName);
    }
    renderCreateTripSelectedBoard();
    syncCreateTripHiddenInputs();
  }

  function addCustomCreateTripCity(countryCode) {
    const input = $(`input-custom-city-${countryCode}`);
    if (!input) return;
    const val = input.value.trim();
    if (!val) return;

    if (!State.createTripCustomCities[countryCode]) {
      State.createTripCustomCities[countryCode] = [];
    }
    if (!State.createTripCustomCities[countryCode].includes(val)) {
      State.createTripCustomCities[countryCode].push(val);
    }
    if (!State.createTripSelectedCities[countryCode]) {
      State.createTripSelectedCities[countryCode] = [];
    }
    if (!State.createTripSelectedCities[countryCode].includes(val)) {
      State.createTripSelectedCities[countryCode].push(val);
    }

    input.value = '';
    renderCreateTripSelectedBoard();
    syncCreateTripHiddenInputs();
  }

  function syncCreateTripHiddenInputs() {
    const countriesInput = $('trip-form-countries');
    const citiesInput = $('trip-form-cities');
    const titleInput = $('trip-form-title');

    const selectedCountryObjs = State.createTripSelectedCountries
      .map(code => COUNTRY_DATABASE.find(c => c.code === code))
      .filter(Boolean);

    const countryNames = selectedCountryObjs.map(c => c.name);
    if (countriesInput) {
      countriesInput.value = countryNames.join(', ');
    }

    const allCitiesOrdered = [];
    selectedCountryObjs.forEach(c => {
      const cCities = State.createTripSelectedCities[c.code] || [];
      cCities.forEach(city => {
        if (!allCitiesOrdered.includes(city)) allCitiesOrdered.push(city);
      });
    });

    if (citiesInput) {
      citiesInput.value = allCitiesOrdered.join(', ');
    }

    const year = resolveSuggestedYear();
    if (titleInput && (!titleInput.value || titleInput.value.includes('여행') || titleInput.value.includes('기행') || /^\d{4}\s/.test(titleInput.value))) {
      if (countryNames.length > 0) {
        const mainCitiesStr = allCitiesOrdered.slice(0, 3).join('·');
        const destSummary = countryNames.length > 1
          ? `${countryNames.join(' & ')} 일주`
          : `${countryNames[0]} ${mainCitiesStr || '여정'}`;
        titleInput.value = `${year} ${destSummary} 여행`;
      }
    }

    updateCreateTripTzBanner();
  }

  function handleTripDatesChange() {
    updateCreateTripTzBanner();
  }

  function populateCreateTripCurrencyOptions() {
    const sel = $('trip-form-curr');
    if (!sel) return;
    const currentVal = sel.value || 'KRW';
    const popular = ['KRW', 'USD', 'EUR', 'JPY', 'CNY', 'GBP', 'CHF', 'TWD', 'HKD', 'THB', 'VND', 'SGD', 'AUD', 'CAD'];
    const allCurrs = Object.keys(CURRENCY_INFO);
    const others = allCurrs.filter(c => !popular.includes(c)).sort();
    const sorted = [...popular, ...others];
    sel.innerHTML = sorted.map(c => {
      const info = CURRENCY_INFO[c] || { name: c, flag: '' };
      return `<option value="${escapeHtml(c)}">${escapeHtml(info.flag)} ${escapeHtml(c)} (${escapeHtml(info.name)})</option>`;
    }).join('');
    sel.value = sorted.includes(currentVal) ? currentVal : 'KRW';
  }

  function openCreateTripModal() {
    populateCreateTripCurrencyOptions();
    const today = T.TripAdapter.localDateKey();
    const titleInput = $('trip-form-title');
    if (titleInput) titleInput.value = '';
    const countriesInput = $('trip-form-countries');
    if (countriesInput) countriesInput.value = '';
    const citiesInput = $('trip-form-cities');
    if (citiesInput) citiesInput.value = '';
    const styleInput = $('trip-form-style');
    if (styleInput) styleInput.value = '';
    const budgetInput = $('trip-form-budget');
    if (budgetInput) budgetInput.value = '';
    const startInput = $('trip-form-start');
    if (startInput) startInput.value = today;
    const endInput = $('trip-form-end');
    if (endInput) endInput.value = '';
    const arrInput = $('trip-form-arrival-time');
    if (arrInput) arrInput.value = '14:00';
    const depInput = $('trip-form-departure-time');
    if (depInput) depInput.value = '17:00';
    const wishlistInput = $('trip-form-wishlist');
    if (wishlistInput) wishlistInput.value = '';
    preparePlanStart();

    State.createTripSelectedConcepts = [];
    renderConceptChips();
    initCreateTripDestinationPicker();

    if (!tzListenersBound) {
      if (titleInput) titleInput.addEventListener('input', updateCreateTripTzBanner);
      if (countriesInput) countriesInput.addEventListener('input', updateCreateTripTzBanner);
      tzListenersBound = true;
    }

    updateCreateTripTzBanner();
    openedWith = createFormSnapshot();
    openModal('modal-create-trip');
  }

  const hasGeminiKey = () => Boolean(cleanApiKey(State.geminiKey || localStorage.getItem('st_gemini_key')));
  // 일정을 어떻게 시작할지 고른다(v2.8.6). AI 키가 없으면 빈 일정이 기본이고, 예시 문구는 고를 때만 넣는다.
  function preparePlanStart() {
    const ready = hasGeminiKey();
    $('trip-form-plan-ai').disabled = !ready;
    $(ready ? 'trip-form-plan-ai' : 'trip-form-plan-empty').checked = true;
    $('trip-form-plan-ai-help').textContent = ready ? '입력한 도시와 기간으로 초안을 만듭니다. 확인한 뒤에 넣습니다.' : '설정에서 Gemini API 키를 넣으면 고를 수 있습니다.';
  }
  // 창을 열 때 채워 둔 값은 사용자가 쓴 글이 아니다. 그대로 닫으면 묻지 않는다.
  let openedWith = '';
  const createFormSnapshot = () => ['trip-form-title', 'trip-form-countries', 'trip-form-cities', 'trip-form-style'].map(id => $(id)?.value.trim() || '').join('\u0001');

  // 방문 지도에서 고른 곳으로 연다. country는 나라 코드, city는 도시 이름(나라 전체면 빈 글)이다.
  function openFor({ country, city = '', note = '' }) {
    openCreateTripModal();
    if (!COUNTRY_DATABASE.some(item => item.code === country)) return;
    toggleCreateTripCountry(country);
    if (city) {
      const known = COUNTRY_DATABASE.find(item => item.code === country).popularCities || [];
      if (!known.includes(city)) State.createTripCustomCities[country] = [city];
      toggleCreateTripCity(country, city);
    }
    $('trip-form-style').value = note;
    openedWith = createFormSnapshot();
  }

  function handleTripFormCountryInput() {
    const input = $('trip-form-countries');
    const currSelect = $('trip-form-curr');
    if (!input || !currSelect) return;
    const val = input.value.trim();
    if (!val) return;

    const firstCountry = val.split(/[,/·\s]+/)[0];
    const info = resolveCountryInfo(firstCountry);
    if (info && info.currency) {
      for (let i = 0; i < currSelect.options.length; i++) {
        if (currSelect.options[i].value === info.currency) {
          currSelect.value = info.currency;
          break;
        }
      }
    }
  }

  function selectQuickFormCountry(countryName, suggestedCities, currencyCode) {
    const country = COUNTRY_DATABASE.find(c => c.name === countryName || (c.aliases || []).includes(countryName));
    if (country) {
      State.createTripSelectedCountries = [country.code];
      if (suggestedCities) {
        State.createTripSelectedCities[country.code] = suggestedCities.split(',').map(s => s.trim()).filter(Boolean);
      }
      renderCreateTripCountryChips();
      renderCreateTripSelectedBoard();
      syncCreateTripHiddenInputs();
    } else {
      const cInput = $('trip-form-countries');
      const ctInput = $('trip-form-cities');
      const currSelect = $('trip-form-curr');
      const titleInput = $('trip-form-title');

      if (cInput) cInput.value = countryName;
      if (ctInput && suggestedCities) ctInput.value = suggestedCities;
      if (currSelect && currencyCode) currSelect.value = currencyCode;
      if (titleInput && (!titleInput.value || titleInput.value.includes('여행'))) {
        titleInput.value = `${resolveSuggestedYear()} ${countryName} ${(suggestedCities || '').split(',')[0]} 힐링 여행`;
      }
      updateCreateTripTzBanner();
    }
  }

  // ── 3. 비행 시간과 시차 ──
  // 고른 나라와 도시만 본다. 제목까지 함께 보면 '부산 친구들과 오사카' 여행이 국내 여행이 됐다(v3.0.0). 제목은 여행지를 안 골랐을 때만 본다.
  function updateCreateTripTzBanner() {
    const textEl = $('trip-form-tz-text');
    const calcEl = $('trip-form-tz-calc');
    if (!textEl || !calcEl) return;
    const countries = splitTravelList($('trip-form-countries')?.value || ''), cities = splitTravelList($('trip-form-cities')?.value || ''), title = ($('trip-form-title')?.value || '').trim();
    const places = [...countries, ...cities], home = T.TripStarter.isHome({ countries, title: places.length ? '' : title, days: cities.map(city => ({ city })) });
    const show = (text, calc = '') => { textEl.textContent = text; calcEl.textContent = calc; };
    if (!places.length && !title) return show('여행지를 고르면 시차와 비행 시간을 알려 드려요');
    if (home) return show('국내 여행 · 시차 없음');
    const info = T.TripStarter.flight(places.length ? abroadOnly(places).join(' ') : title, $('trip-form-start')?.value || '');
    return info.known ? show(`${info.zoneLabel} · ${info.flightLabel}`, info.calcDesc) : show('시차를 모르는 여행지예요. 항공권의 시각을 확인해 주세요');
  }
  const abroadOnly = names => names.filter(name => resolveCountryInfo(name)?.code !== 'KR');

  // ── 4. 거시적 거점 & 일자 배분 엔진 (Macro Hub Allocation Engine) ──
  function allocateTripHubs(countries = [], cities = [], durationDays = 5, manualDaysMap = null) {
    const rawCountries = (Array.isArray(countries) ? countries : [countries]).filter(Boolean);
    const rawCities = (Array.isArray(cities) ? cities : [cities]).filter(Boolean);

    let hubs = [];
    if (rawCountries.length > 0) {
      hubs = rawCountries.map(cName => {
        const cClean = cleanCityName(cName);
        const dbObj = (typeof COUNTRY_DATABASE !== 'undefined')
          ? COUNTRY_DATABASE.find(c => c.name === cClean || c.code === cClean || (c.aliases || []).includes(cClean))
          : null;

        // COUNTRY_DATABASE는 popularCities를 사용하므로 popularCities와 cities 모두 대조한다.
        const dbCityList = dbObj ? [...(dbObj.popularCities || []), ...(dbObj.cities || [])] : [];
        const myCities = rawCities.filter(cityName => {
          if (!dbObj) return false;
          const cleanCt = cleanCityName(cityName);
          return dbCityList.includes(cleanCt) || T.PlaceCoords.locate(cleanCt, [dbObj.name])?.code === dbObj.code ||
            Boolean(State.createTripSelectedCities && State.createTripSelectedCities[dbObj.code] && State.createTripSelectedCities[dbObj.code].includes(cityName));
        });

        return {
          name: cClean,
          country: cClean,
          code: dbObj ? dbObj.code : '',
          flag: dbObj ? dbObj.flag : '✈️',
          currency: dbObj?.currency || 'KRW',
          cities: myCities
        };
      });

      rawCities.forEach(ct => {
        const matched = hubs.some(h => h.cities.includes(ct));
        if (!matched && hubs.length > 0) {
          hubs[0].cities.push(ct);
        }
      });
    } else if (rawCities.length > 0) {
      hubs = rawCities.map(cityName => ({
        name: cleanCityName(cityName),
        country: cleanCityName(cityName),
        flag: '📍',
        currency: 'KRW',
        cities: [cityName]
      }));
    } else {
      hubs = [{ name: '여행지', country: '여행지', flag: '✈️', currency: 'KRW', cities: [] }];
    }

    const totalDays = Math.max(1, Number(durationDays) || 5);
    const numHubs = hubs.length;

    let allocatedDays = [];
    if (manualDaysMap && Array.isArray(manualDaysMap) && manualDaysMap.length === numHubs) {
      const sum = manualDaysMap.reduce((a, b) => a + (Number(b) || 0), 0);
      if (sum === totalDays) {
        allocatedDays = manualDaysMap.map(d => Math.max(0, Number(d) || 0));
      }
    }

    if (!allocatedDays.length) {
      if (totalDays <= numHubs) {
        allocatedDays = hubs.map((_, idx) => (idx < totalDays ? 1 : 0));
      } else {
        const base = Math.floor(totalDays / numHubs);
        let rem = totalDays % numHubs;
        allocatedDays = hubs.map(() => {
          let d = base;
          if (rem > 0) {
            d += 1;
            rem -= 1;
          }
          return Math.max(1, d);
        });
      }
    }

    let curDay = 1;
    return hubs.map((hub, idx) => {
      const days = allocatedDays[idx] ?? 0;
      if (days <= 0) {
        return { ...hub, dayCount: 0, startDayNum: curDay, endDayNum: curDay - 1 };
      }
      const startDay = curDay;
      const endDay = curDay + days - 1;
      curDay += days;
      return {
        ...hub,
        dayCount: days,
        startDayNum: startDay,
        endDayNum: endDay
      };
    }).filter(h => h.dayCount > 0);
  }

  // ── 5. 예시 일정 ──
  // 무엇을 언제 넣을지는 domain/trip-starter.js가 정한다(v3.0.0). 여기서는 거점만 도시마다 나눠 건넨다.
  function generateAutoSpotsForTrip(destination, durationDays, concepts, wishlist, arrivalTime = '14:00', departureTime = '17:00', fullDestContext = '', customHubs = null, startDate = '') {
    const named = splitTravelList(fullDestContext || destination);
    const hubs = Array.isArray(customHubs) && customHubs.length ? customHubs
      : allocateTripHubs(named.length > 1 ? named : [destination || '여행지'], [], durationDays);
    return T.TripStarter.days({ hubs: T.TripCities.legs({ hubs }), durationDays, concepts: concepts || [], wishlist, arrivalTime, departureTime, context: fullDestContext, startDate });
  }

  // ── 6. 새 여행 등록 제출 ──
  async function submitCreateTrip() {
    if (submittingTrip) return;
    submittingTrip = true;
    const submitBtn = $('btn-submit-create-trip');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const title = $('trip-form-title').value.trim();
      const start = $('trip-form-start').value;
      const end = $('trip-form-end').value;
      const curr = $('trip-form-curr').value;
      const rawBudget = ($('trip-form-budget')?.value || '').trim();
      const parsedBudget = Number(rawBudget);
      const budget = rawBudget !== '' && Number.isFinite(parsedBudget) && parsedBudget >= 0 ? Math.round(parsedBudget) : 0;
      const countriesStr = $('trip-form-countries').value.trim();
      const citiesStr = $('trip-form-cities')?.value.trim() || '';
      const style = $('trip-form-style').value.trim();
      const arrivalTime = $('trip-form-arrival-time') ? $('trip-form-arrival-time').value.trim() : '14:00';
      const departureTime = $('trip-form-departure-time') ? $('trip-form-departure-time').value.trim() : '17:00';
      const wishlist = $('trip-form-wishlist') ? $('trip-form-wishlist').value.trim() : '';
      const planStart = document.querySelector('input[name="trip-form-plan"]:checked')?.value || 'empty';

      if (!title) {
        alert('여행 제목을 입력해 주세요.');
        $('trip-form-title')?.focus();
        return;
      }

      if (start && end && end < start) {
        showToast('⚠️ 종료일은 출발일보다 빠를 수 없습니다.');
        $('trip-form-end')?.focus();
        return;
      }

      const rawCountries = countriesStr ? splitTravelList(countriesStr) : [];
      const explicitCities = splitTravelList(citiesStr);
      const normalizedCountriesSet = new Set();
      const normalizedCitiesSet = new Set(explicitCities.map(c => cleanCityName(c)).filter(Boolean));
      rawCountries.forEach(rc => {
        const resolved = resolveCanonicalCountry(rc);
        if (resolved && resolved.canonicalName) {
          normalizedCountriesSet.add(resolved.canonicalName);
          if (resolved.extractedCity) {
            const cl = cleanCityName(resolved.extractedCity);
            if (cl) normalizedCitiesSet.add(cl);
          }
        } else if (rc.trim()) {
          normalizedCountriesSet.add(rc.trim());
        }
      });
      const countries = Array.from(normalizedCountriesSet);
      let durationDays = 5;
      if (start && end) {
        const [sy, sm, sd] = start.split('-').map(Number);
        const [ey, em, ed] = end.split('-').map(Number);
        const diff = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;
        if (Number.isFinite(diff) && diff >= 1) durationDays = diff;
      }

      const concepts = (State.createTripSelectedConcepts && State.createTripSelectedConcepts.length > 0)
        ? State.createTripSelectedConcepts.slice()
        : [];

      let days = [];
      let shouldGenerateAi = false;
      const tempTrip = { title, countries, cities: Array.from(normalizedCitiesSet) };
      const pack = resolveTripPack(tempTrip);

      const inferredCities = countries.flatMap(item => {
        const match = item.match(/\(([^)]+)\)/);
        return match ? match[1].split(/[,/]/).map(s => s.trim()).filter(Boolean) : [];
      });
      const requestedCities = [...Array.from(normalizedCitiesSet), ...inferredCities].filter((city, index, list) => city && list.indexOf(city) === index);
      let primaryDest = requestedCities[0] || countries[0] || '여행지';
      primaryDest = primaryDest.replace(/[()[\]]/g, ' ').trim();
      primaryDest = cleanCityName(primaryDest);

      const calculatedHubs = allocateTripHubs(countries, requestedCities, durationDays);
      // 나라마다 나눈 날을 다시 도시마다 나눈다. 나누기는 domain/trip-cities.js가 한다.
      const legs = T.TripCities.legs({ hubs: calculatedHubs, countries }), legOf = dayNum => legs.find(leg => dayNum >= leg.startDayNum && dayNum <= leg.endDayNum) || legs[0];

      if (planStart === 'ai' && hasGeminiKey()) {
        shouldGenerateAi = true;
        for (let i = 1; i <= durationDays; i++) {
          const { name: place, country } = legOf(i);
          days.push({
            dayNum: i,
            title: `Day ${i} ${place} 계획`,
            date: formatCalendarDateOffset(start, i - 1),
            city: place,
            subCity: place,
            hub: country || place,
            blockPlace: place,
            spots: []
          });
        }
      } else if (planStart === 'sample') {
        if (pack && pack.hasGoldenCourse && typeof pack.getGoldenItinerary === 'function') {
          days = pack.getGoldenItinerary(durationDays);
        } else {
          const fullDestContext = (countriesStr ? countriesStr + ' ' : '') + (citiesStr ? citiesStr + ' ' : '') + (title || primaryDest || '여행지');
          days = generateAutoSpotsForTrip(primaryDest || '여행지', durationDays, concepts, wishlist, arrivalTime, departureTime, fullDestContext, legs, start);
        }
        if (start) {
          days.forEach((d, idx) => { d.date = formatCalendarDateOffset(start, idx); });
        }
      } else {
        for (let i = 1; i <= durationDays; i++) {
          const { name: place, country } = legOf(i);
          days.push({
            dayNum: i,
            title: `Day ${i} ${place} 여행 일정`,
            date: formatCalendarDateOffset(start, i - 1),
            city: place,
            subCity: place,
            hub: country || place,
            blockPlace: place,
            spots: []
          });
        }
      }

      // 고른 도시를 그대로 담는다. v2.8.8까지는 여행지 안내의 도시로 바꿔 담아, 페루 리마·쿠스코 여행에 부에노스아이레스와 밴쿠버가 들어갔다.
      const usesGuideCourse = planStart === 'sample' && pack?.hasGoldenCourse;
      const wantedCities = usesGuideCourse ? [...pack.geo.destinations.map(dest => dest.nameKo), ...requestedCities] : requestedCities;
      const tripCities = wantedCities.length ? T.PlaceCoords.citiesOnly([...new Set(wantedCities)]) : (countries.length ? [primaryDest] : []);

      let tripEmoji = (pack && pack.flag) ? pack.flag : null;
      if (!tripEmoji) {
        const combinedStr = (title + ' ' + countriesStr + ' ' + (primaryDest || '')).toLowerCase();
        if (combinedStr.includes('몽골') || combinedStr.includes('mongol')) tripEmoji = '🇲🇳';
        else if (combinedStr.includes('일본') || combinedStr.includes('도쿄') || combinedStr.includes('오사카') || combinedStr.includes('후쿠오카')) tripEmoji = '🇯🇵';
        else if (combinedStr.includes('중국') || combinedStr.includes('운남') || combinedStr.includes('상하이') || combinedStr.includes('베이징')) tripEmoji = '🇨🇳';
        else if (combinedStr.includes('미국') || combinedStr.includes('하와이') || combinedStr.includes('뉴욕') || combinedStr.includes('la')) tripEmoji = '🇺🇸';
        else if (combinedStr.includes('프랑스') || combinedStr.includes('파리')) tripEmoji = '🇫🇷';
        else if (combinedStr.includes('이탈리아') || combinedStr.includes('로마')) tripEmoji = '🇮🇹';
        else if (combinedStr.includes('스페인') || combinedStr.includes('바르셀로나')) tripEmoji = '🇪🇸';
        else if (combinedStr.includes('스위스') || combinedStr.includes('인터라켄')) tripEmoji = '🇨🇭';
        else if (combinedStr.includes('영국') || combinedStr.includes('런던')) tripEmoji = '🇬🇧';
        else if (combinedStr.includes('독일') || combinedStr.includes('베를린')) tripEmoji = '🇩🇪';
        else if (combinedStr.includes('베트남') || combinedStr.includes('다낭') || combinedStr.includes('하노이')) tripEmoji = '🇻🇳';
        else if (combinedStr.includes('태국') || combinedStr.includes('방콕') || combinedStr.includes('치앙마이')) tripEmoji = '🇹🇭';
        else if (combinedStr.includes('대만') || combinedStr.includes('타이베이')) tripEmoji = '🇹🇼';
        else if (combinedStr.includes('호주') || combinedStr.includes('시드니')) tripEmoji = '🇦🇺';
        else if (combinedStr.includes('캐나다')) tripEmoji = '🇨🇦';
        else if (combinedStr.includes('남미') || combinedStr.includes('페루') || combinedStr.includes('볼리비아') || combinedStr.includes('아르헨티나') || combinedStr.includes('브라질')) tripEmoji = '🌎';
        else if (combinedStr.includes('유럽')) tripEmoji = '🇪🇺';
        else tripEmoji = '✈️';
      }

      // 여행지 안내에 맞춤 준비물이 있으면 그것을, 없으면 국내와 해외에 맞는 것을 넣는다.
      const packed = { ...tempTrip, cities: tripCities, days };
      const initialChecklist = (pack?.starterChecklist?.(packed) || T.TripStarter.checklist(packed)).map(item => ({ ...item, checked: false }));

      const baseCurr = curr || (pack ? pack.currency : 'KRW');
      const initBalances = { [baseCurr]: budget || 0 };
      if (baseCurr !== 'KRW') initBalances['KRW'] = 0;

      const newTrip = {
        id: 'trip_' + Date.now(),
        title: title,
        subtitle: style || concepts.join(' · ') || requestedCities.join(' · ') || countries.join(' · ') || (pack ? pack.name : '사용자 계획'),
        startDate: start,
        endDate: end,
        durationDays: durationDays,
        arrivalTime: arrivalTime || '14:00',
        departureTime: departureTime || '17:00',
        currency: baseCurr,
        budget: budget,
        countries: countries,
        cities: tripCities,
        coverEmoji: tripEmoji,
        concepts: concepts,
        wishlist: wishlist,
        hubAllocations: calculatedHubs,
        planSource: shouldGenerateAi ? 'ai_pending' : planStart === 'sample' ? 'local_draft' : 'manual',
        isBucketlist: (!start && !end),
        days: days,
        expenses: [],
        exchanges: [],
        activeCurrencies: [baseCurr, 'KRW'].filter((v, i, a) => v && a.indexOf(v) === i),
        initialBalances: initBalances,
        journals: {},
        checklist: initialChecklist
      };

      if (!await commitTripsCommand(current => [newTrip, ...current], { bumpTripId: newTrip.id, activeTripId: newTrip.id })) return;
      T.HubView.updateFilterDropdowns();
      closeModal('modal-create-trip', true);

      switchView('workspace');
      if (shouldGenerateAi) {
        T.DraftStudio.open();
        const aiPromptInput = $('ai-trip-prompt');
        if (aiPromptInput) aiPromptInput.value = [style, wishlist, requestedCities.length ? `주요 도시: ${requestedCities.join(', ')}` : ''].filter(Boolean).join(' · ');
        showToast('🤖 입력한 도시와 기간을 바탕으로 AI 일정 초안을 만드는 중입니다.', 3500);
        void generateAiItinerary();
      } else {
        showToast(planStart === 'sample'
          ? '예시 일정을 채웠습니다. 실제로 갈 곳과 시간으로 고쳐 주세요.'
          : '빈 일정으로 시작합니다. 한 곳씩 추가하거나 여러 줄을 붙여넣어 채워 보세요.', 5000);
      }
    } catch (err) {
      console.error('Failed to submitCreateTrip:', err);
      alert('여행 생성 중 오류가 발생했습니다: ' + err.message);
    } finally {
      submittingTrip = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  T.ModalRules.define('modal-create-trip', { dirty: () => T.ModalRules.filled('trip-form-title', 'trip-form-countries', 'trip-form-style') && createFormSnapshot() !== openedWith });

  T.UiActions.define('createTrip', {
    open: () => openCreateTripModal(),
    dismissDemoAndOpen: () => { dismissDemoOffer(); openCreateTripModal(); },
    region: el => setCreateTripRegionFilter(el.dataset.region || 'all'),
    search: el => handleCreateTripSearch(el.value),
    clearSearch: () => clearCreateTripSearch(),
    toggleCountry: el => toggleCreateTripCountry(el.dataset.code),
    toggleCity: el => toggleCreateTripCity(el.dataset.code, el.dataset.city),
    addCustomCity: el => addCustomCreateTripCity(el.dataset.code),
    countryInput: () => handleTripFormCountryInput(),
    datesChange: () => handleTripDatesChange(),
    setTime: el => {
      const target = $(el.dataset.target);
      if (target && el.dataset.time) target.value = el.dataset.time;
    },
    toggleConcept: el => toggleConceptChip(el.dataset.concept),
    submit: () => submitCreateTrip()
  });

  T.CreateTrip = Object.freeze({
    renderConceptChips,
    toggleConceptChip,
    initDestinationPicker: initCreateTripDestinationPicker,
    setRegionFilter: setCreateTripRegionFilter,
    handleSearch: handleCreateTripSearch,
    clearSearch: clearCreateTripSearch,
    renderCountryChips: renderCreateTripCountryChips,
    addCustomCountry: name => destinations().addCustomCountry(name),
    toggleCountry: toggleCreateTripCountry,
    renderSelectedBoard: renderCreateTripSelectedBoard,
    toggleCity: toggleCreateTripCity,
    addCustomCity: addCustomCreateTripCity,
    syncHiddenInputs: syncCreateTripHiddenInputs,
    handleDatesChange: handleTripDatesChange,
    populateCurrencyOptions: populateCreateTripCurrencyOptions,
    open: openCreateTripModal,
    openFor,
    handleCountryInput: handleTripFormCountryInput,
    selectQuickCountry: selectQuickFormCountry,
    detectDestinationTimezone: (text, date) => T.TripStarter.flight(text, date),
    updateTzBanner: updateCreateTripTzBanner,
    allocateTripHubs,
    generateAutoSpotsForTrip,
    submit: submitCreateTrip
  });
})(typeof window !== 'undefined' ? window : globalThis);
