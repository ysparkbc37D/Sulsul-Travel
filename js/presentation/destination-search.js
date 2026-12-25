/* 여행지 찾기(v2.8.8, SulsulTravel.DestinationSearch). 여행 만들기 창과 AI 일정 창이 함께 쓴다.
 * 두 창이 같은 코드를 따로 갖고 있던 때는 도시로 찾아도 나라 칩만 나와 도시를 다시 골라야 했고,
 * 목록에 없는 도시를 넣으면 그 이름의 가짜 나라가 생겨 통화가 달러로 바뀌었다.
 *   - 도시로 찾으면 '오사카 · 일본'이 먼저 나오고, 누르면 나라와 도시가 함께 담긴다.
 *   - 목록에 없는 이름은 어느 나라인지 묻고 그 나라의 도시로 넣는다. 나라도 없으면 통화를 정하지 않는다.
 * create(host)가 창마다 하나씩 만든다. host:
 *   ns 창 이름('createTrip'), chipsId·badgeId·inputId 요소 ID, region() 고른 권역, query() 적은 글,
 *   selected() 고른 나라 코드 배열, cities()·customCities() 나라 코드별 도시 배열, toggleCountry(code), search(글), changed() */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const inRegion = (country, region) => region === 'all' || country.region === region || (region === 'other' && ['oceania', 'mideast_africa'].includes(country.region));

  const pickers = new Map(); // 창 이름 → 찾기

  function create(host) {
    const catalog = () => T.CountryCatalog, find = code => catalog().COUNTRY_DATABASE.find(country => country.code === code);
    let asking = ''; // 어느 나라인지 묻고 있는 이름

    function countryChipHtml(country) {
      const selected = host.selected().includes(country.code);
      return `<button type="button" data-picker="${escapeHtml(host.ns)}" data-on-click="destinations.toggleCountry" data-code="${escapeHtml(country.code)}" aria-pressed="${selected ? 'true' : 'false'}" class="${selected ? 'sulsul-chip is-active' : 'sulsul-chip'}"><span class="text-sm">${T.TravelSpirit.emblemHtml(country.flag, 'globe')}</span><span>${escapeHtml(country.name)}</span><span class="text-[10px]">${escapeHtml(country.currency)}</span>${selected ? '<span class="text-[10px] ml-0.5">✓</span>' : ''}</button>`;
    }
    function cityChipHtml({ city, country }) {
      const selected = (host.cities()[country.code] || []).includes(city);
      return `<button type="button" data-picker="${escapeHtml(host.ns)}" data-on-click="destinations.pickCity" data-code="${escapeHtml(country.code)}" data-city="${escapeHtml(city)}" aria-pressed="${selected ? 'true' : 'false'}" class="${selected ? 'sulsul-chip is-active' : 'sulsul-chip'}"><span class="text-sm">${T.TravelSpirit.emblemHtml(country.flag, 'globe')}</span><span>${escapeHtml(city)} · ${escapeHtml(country.name)}</span>${selected ? '<span class="text-[10px] ml-0.5">✓</span>' : ''}</button>`;
    }
    // '구마모토'가 어느 나라인지 묻는다. 이미 고른 나라를 먼저 권한다.
    function askHtml(name) {
      const nsHtml = escapeHtml(host.ns), picked = host.selected().map(find).filter(country => country && !country.code.startsWith('CUST_'));
      const pickedHtml = picked.map(country => `<button type="button" class="sulsul-chip" data-picker="${nsHtml}" data-on-click="destinations.placeIn" data-code="${escapeHtml(country.code)}">${T.TravelSpirit.emblemHtml(country.flag, 'globe')} ${escapeHtml(country.name)}</button>`).join('');
      const optionsHtml = catalog().COUNTRY_DATABASE.filter(country => !country.code.startsWith('CUST_')).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(country => `<option value="${escapeHtml(country.code)}">${escapeHtml(country.flag)} ${escapeHtml(country.name)}</option>`).join('');
      return `<div class="destination-ask" role="group" aria-label="나라 고르기"><p><b>${escapeHtml(name)}</b> · 어느 나라에 있나요?</p>${pickedHtml ? `<div class="flex flex-wrap gap-1.5">${pickedHtml}</div>` : ''}
        <select aria-label="나라 고르기" data-picker="${nsHtml}" data-on-change="destinations.placeIn"><option value="">나라 목록에서 고르기</option>${optionsHtml}</select>
        <div class="flex flex-wrap gap-1.5"><button type="button" class="sulsul-chip" data-picker="${nsHtml}" data-on-click="destinations.addCustomCountry" data-query="${escapeHtml(name)}">목록에 없는 나라예요</button><button type="button" class="sulsul-chip" data-picker="${nsHtml}" data-on-click="destinations.cancelAsk">취소</button></div></div>`;
    }

    function render() {
      const box = $(host.chipsId), badge = $(host.badgeId), typed = String(host.query() || '').trim();
      if (!box) return;
      const words = typed.toLowerCase(), region = host.region() || 'all';
      const has = value => String(value || '').toLowerCase().includes(words);
      const countries = catalog().COUNTRY_DATABASE.filter(country => inRegion(country, region) && (!words || [country.name, country.code, country.currency, ...(country.aliases || [])].some(has)));
      const cities = words ? catalog().searchCities(typed).filter(hit => inRegion(hit.country, region)) : [];
      if (badge) badge.textContent = words ? `도시 ${cities.length}곳 · 나라 ${countries.length}곳` : `${countries.length}개국`;
      if (asking) { box.innerHTML = askHtml(asking); return; }
      // 딱 맞는 도시나 나라가 있으면 '직접 추가'를 권하지 않는다.
      const known = words && (cities.some(hit => hit.exact) || countries.some(country => [country.name, ...(country.aliases || [])].some(value => value.toLowerCase() === words)));
      const addHtml = words && !known ? `<button type="button" data-picker="${escapeHtml(host.ns)}" data-on-click="destinations.askCountry" data-query="${escapeHtml(typed)}" class="sulsul-chip border-dashed font-bold shrink-0">+ ‘${escapeHtml(typed)}’ 직접 추가</button>` : '';
      box.innerHTML = `${cities.map(cityChipHtml).join('')}${countries.map(countryChipHtml).join('')}${words && !cities.length && !countries.length ? '<p class="text-[11px] text-stone-500 dark:text-stone-400 w-full">목록에 없는 곳이에요. 직접 추가할 수 있어요.</p>' : ''}${addHtml}`;
    }

    function addCity(code, city, custom) {
      if (!host.selected().includes(code)) host.toggleCountry(code);
      if (custom) { const own = host.customCities()[code] ||= []; if (!own.includes(city)) own.push(city); }
      const list = host.cities()[code] ||= [];
      if (!list.includes(city)) list.push(city);
    }
    // 찾은 도시를 누르면 담고, 다시 누르면 뺀다. 나라는 남겨 둔다.
    function pickCity(code, city) {
      const country = find(code);
      if (!country || !city) return;
      const list = host.cities()[code] || [];
      if (list.includes(city)) list.splice(list.indexOf(city), 1);
      else addCity(code, city, !(country.popularCities || []).includes(city));
      host.changed(); render();
    }
    function ask(name) {
      asking = String(name || '').trim(); render();
      $(host.chipsId)?.querySelector('button, select')?.focus({ preventScroll: true });
    }
    function cancelAsk() { asking = ''; render(); $(host.inputId)?.focus(); }
    function placeIn(code) {
      const country = find(code), name = asking;
      if (!country || !name) return;
      asking = ''; addCity(code, name, true); host.search(''); host.changed();
      showToast(`‘${name}’을(를) ${country.name}의 도시로 넣었습니다.`);
    }
    // 나라 목록에도 없는 곳. 통화를 짐작하지 않는다.
    function addCustomCountry(rawName) {
      const name = String(rawName || '').trim();
      asking = '';
      if (!name) { render(); return; }
      const known = catalog().COUNTRY_DATABASE.find(country => [country.name, ...(country.aliases || [])].some(value => value.toLowerCase() === name.toLowerCase()));
      const country = known || catalog().customCountry(name);
      if (!host.selected().includes(country.code)) host.toggleCountry(country.code);
      if (!known) addCity(country.code, name, false);
      host.changed(); render();
      showToast(known ? `‘${known.name}’ 여행지가 선택되었습니다.` : `‘${name}’ 여행지를 추가했습니다. 통화는 아래에서 골라 주세요.`);
    }
    // 글을 고치면 묻던 것을 거둔다.
    function typed() { asking = ''; render(); }

    const picker = Object.freeze({ render, typed, pickCity, ask, cancelAsk, placeIn, addCustomCountry, toggleCountry: code => host.toggleCountry(code) });
    pickers.set(host.ns, picker);
    return picker;
  }

  // 두 창의 칩이 같은 동작 이름을 쓰고, 어느 창인지는 data-picker로 가린다.
  const of = el => pickers.get(el.dataset.picker);
  T.UiActions.define('destinations', {
    toggleCountry: el => of(el)?.toggleCountry(el.dataset.code),
    pickCity: el => of(el)?.pickCity(el.dataset.code, el.dataset.city),
    askCountry: el => of(el)?.ask(el.dataset.query),
    cancelAsk: el => of(el)?.cancelAsk(),
    placeIn: el => of(el)?.placeIn(el.dataset.code || el.value),
    addCustomCountry: el => of(el)?.addCustomCountry(el.dataset.query)
  });

  T.DestinationSearch = Object.freeze({ create });
})(window);
