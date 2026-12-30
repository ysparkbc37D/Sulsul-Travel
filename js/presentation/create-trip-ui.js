/* 새 여행 만들기 창·시차 안내·거점 일자 배분 (v2.2.4, 계획 4단계 15차).
 * 갈 곳 고르기는 일정 초안 창과 함께 쓰는 presentation/destination-search.js(v2.8.8, v3.0.1),
 * 비행 시간·예시 일정·첫 준비물은 domain/trip-starter.js(SulsulTravel.TripStarter)가 정한다(v3.0.0).
 * 셸 함수(getActiveTrip·cleanCityName·resolveCountryInfo·resolveCanonicalCountry·resolveTripPack·
 * cleanApiKey·splitTravelList·
 * commitTripsCommand·generateAiItinerary·dismissDemoOffer·openModal·closeModal·switchView·showToast·escapeHtml)와
 * 전역 State·COUNTRY_DATABASE·CURRENCY_INFO·TRAVEL_CONCEPTS는 부를 때 찾는다.
 * 모든 동작은 data-on-click/data-on-input/data-on-change="createTrip.*"로 잇고,
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);

  let tzListenersBound = false;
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

  // ── 1. 여행 취향 ──
  function renderConceptChips() {
    const container = $('trip-form-concept-chips');
    if (!container) return;
    container.innerHTML = TRAVEL_CONCEPTS.map(c => `<button type="button" class="spirit-chip" data-on-click="createTrip.toggleConcept" data-concept="${escapeHtml(c.id)}" aria-pressed="${State.createTripSelectedConcepts.includes(c.id) ? 'true' : 'false'}">${iconHtml(c.icon)} ${escapeHtml(c.label)}</button>`).join('');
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

  // ── 2. 갈 곳 고르기 ──
  let picker = null;
  const destinations = () => picker ||= T.DestinationSearch.create({
    ns: 'createTrip',
    ids: { input: 'create-trip-search-input', clear: 'btn-clear-create-search', chips: 'create-trip-country-chips', badge: 'create-trip-country-count-badge', board: 'create-trip-selected-destinations-board', region: 'tab-reg-', city: 'input-custom-city-' },
    selected: () => State.createTripSelectedCountries, cities: () => State.createTripSelectedCities, customCities: () => State.createTripCustomCities,
    added: matchCurrency, changed: () => syncCreateTripHiddenInputs()
  });

  // 나라를 고르면 기준 통화도 그 나라 것으로 맞춘다. 통화를 모르는 나라면 그대로 둔다.
  function matchCurrency(country) {
    const select = $('trip-form-curr');
    if (select && country.currency && [...select.options].some(option => option.value === country.currency)) select.value = country.currency;
  }

  function initCreateTripDestinationPicker() {
    State.createTripSelectedCountries = [];
    State.createTripSelectedCities = {};
    State.createTripCustomCities = {};
    destinations().reset();
  }

  function syncCreateTripHiddenInputs() {
    const countriesInput = $('trip-form-countries');
    const citiesInput = $('trip-form-cities');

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

    suggestTitle(countryNames, allCitiesOrdered);
    updateCreateTripTzBanner();
  }

  // 여행 이름을 권한다. 사용자가 적은 이름은 그대로 두고, 비어 있거나 앱이 권했던 이름일 때만 새로 적는다.
  // v3.0.0까지는 이름에 '여행'이 들어 있으면 앱이 권한 것으로 보아, '친구들과 일본 여행'이라고 적은 뒤 도시를 더 고르면 지워졌다.
  let suggestedTitle = '';
  function suggestTitle(countries, cities) {
    const input = $('trip-form-title');
    if (!input || (input.value.trim() && input.value !== suggestedTitle)) return;
    const place = countries.length > 1 ? countries.join('·') : [countries[0], cities.slice(0, 3).join('·')].filter(Boolean).join(' ');
    suggestedTitle = place ? `${resolveSuggestedYear()} ${place} 여행` : '';
    input.value = suggestedTitle;
  }

  // 날짜를 바꾸면 권한 이름의 연도와 시차 안내도 함께 바뀐다.
  function handleTripDatesChange() {
    syncCreateTripHiddenInputs();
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

  // 고칠 칸을 붉게 두르고 그리로 데려간다. 그 칸을 고치거나 창을 다시 열면 풀린다.
  const clearRefusals = () => document.querySelectorAll('#modal-create-trip [aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
  function refuse(id, message) {
    showToast(message, { ms: 6000, mark: 'alert' });
    $(id).setAttribute('aria-invalid', 'true');
    $(id).focus();
  }
  const MAX_DAYS = 730, LONG_TRIP = 180; // 730일은 여행 사본의 한도와 같다(domain/trip-transfer.js)
  const daysOf = (start, end) => start && end ? T.TripDates.daysBetween(start, end) + 1 : 0;
  /* 만들기 전에 날짜·시각·예산을 본다. 고칠 것이 있으면 [칸, 말]을, 없으면 null을 돌려준다(v3.0.3).
   * v3.0.2까지는 출발일만 적으면 말없이 5일 여행이, 예산에 -5000을 적으면 예산 없는 여행이 됐다. */
  function whatIsWrong({ start, end, arrive, leave, curr, budget, budgetInput }) {
    if (start && !end) return ['trip-form-end', '종료일도 골라 주세요. 하루 여행이면 출발일과 같은 날을 고르고, 날짜를 아직 모르면 출발일을 지워 주세요.'];
    if (!start && end) return ['trip-form-start', '출발일도 골라 주세요. 날짜를 아직 모르면 종료일을 지워 주세요.'];
    if (start && end < start) return ['trip-form-end', '종료일은 출발일보다 빠를 수 없습니다.'];
    if (daysOf(start, end) > MAX_DAYS) return ['trip-form-end', `${daysOf(start, end).toLocaleString()}일 여행이 됩니다. 한 여행은 ${MAX_DAYS}일까지입니다. 연도를 확인해 주세요.`];
    if (start && start === end && arrive && leave && leave <= arrive) return ['trip-form-departure-time', `하루 여행은 떠나는 시각이 도착 시각(${arrive})보다 늦어야 합니다.`];
    if (budgetInput?.validity?.badInput) return ['trip-form-budget', '예산은 숫자로 적어 주세요. 아직 모르면 비워 두세요.'];
    if (budget < 0) return ['trip-form-budget', '예산은 0보다 작을 수 없습니다. 아직 모르면 비워 두세요.'];
    const problem = budget > 0 && T.CurrencyWallets.amountProblem(budget, curr, getCurrencyRate);
    return problem ? ['trip-form-budget', problem] : null;
  }

  function openCreateTripModal() {
    clearRefusals();
    populateCreateTripCurrencyOptions();
    const titleInput = $('trip-form-title');
    if (titleInput) titleInput.value = '';
    suggestedTitle = '';
    const countriesInput = $('trip-form-countries');
    if (countriesInput) countriesInput.value = '';
    const citiesInput = $('trip-form-cities');
    if (citiesInput) citiesInput.value = '';
    const styleInput = $('trip-form-style');
    if (styleInput) styleInput.value = '';
    const budgetInput = $('trip-form-budget');
    if (budgetInput) budgetInput.value = '';
    const startInput = $('trip-form-start');
    if (startInput) startInput.value = '';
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
      $('modal-create-trip').addEventListener('input', event => event.target.removeAttribute('aria-invalid'));
      if (countriesInput) countriesInput.addEventListener('input', updateCreateTripTzBanner);
      tzListenersBound = true;
    }

    updateCreateTripTzBanner();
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

  // 앱이 꺼졌을 때 되살릴 입력(v3.0.2). 창을 열 때 채워 둔 값(방문 지도에서 고른 곳)만 있으면 쓰던 글로 보지 않는다.
  const DRAFT_FIELDS = ['title', 'start', 'end', 'arrival-time', 'departure-time', 'curr', 'budget', 'wishlist', 'style'];
  const planChoice = value => document.querySelector(`input[name="trip-form-plan"]${value ? `[value="${value}"]` : ':checked'}`);
  T.DraftRecovery.define('trip', { modal: 'modal-create-trip', label: '새 여행',
    read: () => {
      const fields = Object.fromEntries(DRAFT_FIELDS.map(key => [key, $('trip-form-' + key).value])), places = destinations().chosen();
      if (!places.length && !['title', 'budget', 'wishlist', 'style'].some(key => fields[key].trim())) return null;
      return { fields, places, concepts: [...State.createTripSelectedConcepts], plan: planChoice()?.value || '', text: [fields.title || places.map(place => place.name).join('·'), fields.wishlist, fields.style].filter(Boolean).join(' · ') };
    },
    restore: data => {
      openCreateTripModal();
      destinations().choose(data.places);
      for (const key of DRAFT_FIELDS) $('trip-form-' + key).value = data.fields[key];
      State.createTripSelectedConcepts = [...data.concepts]; renderConceptChips();
      const plan = data.plan && planChoice(data.plan);
      if (plan && !plan.disabled) plan.checked = true;
      updateCreateTripTzBanner();
      return true;
    } });

  // 방문 지도에서 고른 곳으로 연다. country는 나라 코드, city는 도시 이름(나라 전체면 빈 글)이다.
  function openFor({ country, countryName = '', city = '', note = '' }) {
    openCreateTripModal();
    if (COUNTRY_DATABASE.some(item => item.code === country)) {
      destinations().toggleCountry(country);
      if (city) destinations().toggleCity(country, city);
      $('trip-form-style').value = note;
      return;
    }
    if (countryName) {
      const countriesInput = $('trip-form-countries');
      const citiesInput = $('trip-form-cities');
      if (countriesInput) countriesInput.value = countryName;
      if (citiesInput && city) citiesInput.value = city;
      suggestTitle([countryName], city ? [city] : []);
      $('trip-form-style').value = note;
      updateCreateTripTzBanner();
    }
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
          flag: dbObj ? dbObj.flag : '',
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
        flag: '',
        currency: 'KRW',
        cities: [cityName]
      }));
    } else {
      hubs = [{ name: '여행지', country: '여행지', flag: '', currency: 'KRW', cities: [] }];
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
      const typedBudget = Number(rawBudget || 0), cents = T.CurrencyWallets.decimals(curr) ? 100 : 0;
      const budget = !Number.isFinite(typedBudget) ? 0 : cents ? Math.round(typedBudget * cents) / cents : typedBudget;
      const countriesStr = $('trip-form-countries').value.trim();
      const citiesStr = $('trip-form-cities')?.value.trim() || '';
      const style = $('trip-form-style').value.trim();
      const arrivalTime = $('trip-form-arrival-time') ? $('trip-form-arrival-time').value.trim() : '14:00';
      const departureTime = $('trip-form-departure-time') ? $('trip-form-departure-time').value.trim() : '17:00';
      const wishlist = $('trip-form-wishlist') ? $('trip-form-wishlist').value.trim() : '';
      const planStart = document.querySelector('input[name="trip-form-plan"]:checked')?.value || 'empty';

      clearRefusals();
      if (!title) return refuse('trip-form-title', '여행 이름을 적어 주세요.');
      const wrong = whatIsWrong({ start, end, arrive: arrivalTime, leave: departureTime, curr, budget, budgetInput: $('trip-form-budget') });
      if (wrong) return refuse(...wrong);
      if (daysOf(start, end) > LONG_TRIP && !confirm(`${daysOf(start, end)}일 여행이 됩니다. 연도가 맞나요?\n\n${start} ~ ${end}`)) return refuse('trip-form-end', '종료일을 확인해 주세요.');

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
      // 나라도 도시도 고르지 않았으면 여행 이름에서 읽는다('오사카 교토 여행'). 앱을 다시 켤 때 채우던 것을 만들 때 채운다(v3.0.2). 읽지 못하면 비워 둔다.
      if (!normalizedCountriesSet.size && !normalizedCitiesSet.size) (resolveCanonicalCountry(title)?.all || []).forEach(({ country, cities }) => {
        normalizedCountriesSet.add(country.name);
        cities.forEach(city => normalizedCitiesSet.add(city));
      });
      const countries = Array.from(normalizedCountriesSet);
      const durationDays = daysOf(start, end) || 5; // 날짜를 정하지 않은 여행은 닷새의 빈자리로 시작한다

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

      // 여행 표지에는 국기만 저장한다. 모르는 나라면 비워 두고, 화면이 지구본 아이콘을 그린다(v3.0.1).
      const tripEmoji = pack?.flag || '';

      // 여행지 안내에 맞춤 준비물이 있으면 그것을, 없으면 국내와 해외에 맞는 것을 넣는다.
      const packed = { ...tempTrip, cities: tripCities, days };
      const initialChecklist = (pack?.starterChecklist?.(packed) || T.TripStarter.checklist(packed)).map(item => ({ ...item, checked: false }));

      const baseCurr = curr || (pack ? pack.currency : 'KRW');
      // 외화 예산은 환전해 둔 현금이 아니다. 비워 두면 지갑이 예산을 아직 환전하지 않은 원화로 센다(domain/currency-wallets.js, v3.0.3).
      const initBalances = baseCurr === 'KRW' ? { KRW: budget } : {};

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
        showToast('입력한 도시와 기간을 바탕으로 AI 일정 초안을 만드는 중입니다.', 3500);
        void generateAiItinerary();
      } else {
        showToast(planStart === 'sample'
          ? '예시 일정을 채웠습니다. 실제로 갈 곳과 시간으로 고쳐 주세요.'
          : '빈 일정으로 시작합니다. 한 곳씩 추가하거나 여러 줄을 붙여넣어 채워 보세요.', 5000);
      }
    } catch (err) {
      console.error('Failed to submitCreateTrip:', err);
      showToast('여행을 만들지 못했습니다. ' + err.message, 6000);
    } finally {
      submittingTrip = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  T.ModalRules.define('modal-create-trip', { dirty: () => T.DraftRecovery.changed('trip') });

  T.UiActions.define('createTrip', {
    open: () => openCreateTripModal(),
    dismissDemoAndOpen: () => { dismissDemoOffer(); openCreateTripModal(); },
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
    setRegionFilter: key => destinations().setRegion(key),
    addCustomCountry: name => destinations().addCustomCountry(name),
    toggleCountry: code => destinations().toggleCountry(code),
    toggleCity: (code, city) => destinations().toggleCity(code, city),
    syncHiddenInputs: syncCreateTripHiddenInputs,
    handleDatesChange: handleTripDatesChange,
    populateCurrencyOptions: populateCreateTripCurrencyOptions,
    open: openCreateTripModal,
    openFor,
    handleCountryInput: handleTripFormCountryInput,
    detectDestinationTimezone: (text, date) => T.TripStarter.flight(text, date),
    updateTzBanner: updateCreateTripTzBanner,
    allocateTripHubs,
    generateAutoSpotsForTrip,
    submit: submitCreateTrip
  });
})(typeof window !== 'undefined' ? window : globalThis);
