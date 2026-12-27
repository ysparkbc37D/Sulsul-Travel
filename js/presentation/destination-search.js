/* 여행지 고르기(v2.8.8, SulsulTravel.DestinationSearch). 새 여행 만들기와 일정 초안 창이 함께 쓴다.
 * 두 창이 같은 코드를 따로 갖고 있던 때는 도시로 찾아도 나라 칩만 나와 도시를 다시 골라야 했고,
 * 목록에 없는 도시를 넣으면 그 이름의 가짜 나라가 생겨 통화가 달러로 바뀌었다.
 * v3.0.1부터 찾는 칸·권역·찾은 곳·고른 나라의 도시판을 모두 여기서 그린다.
 *   - 도시로 찾으면 '오사카 · 일본'이 먼저 나오고, 누르면 나라와 도시가 함께 담긴다.
 *   - 목록에 없는 이름은 어느 나라인지 묻고 그 나라의 도시로 넣는다. 나라도 없으면 통화를 정하지 않는다.
 *   - 도시는 누른 차례가 곧 일정의 차례다.
 * create(host)가 창마다 하나씩 만든다. host:
 *   ns 창 이름('createTrip', index.html의 data-picker와 같다),
 *   ids { input, clear, chips, badge, board } 요소 ID와 { region, city } 요소 ID의 앞글자,
 *   selected() 고른 나라 코드 배열, cities()·customCities() 나라 코드별 도시 배열,
 *   added(country) 나라를 새로 골랐을 때(없어도 된다), changed() 고른 것이 바뀌었을 때 */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const flagHtml = country => T.TravelSpirit.emblemHtml(country.flag, 'globe');
  const REGIONS = Object.freeze(['all', 'east_asia', 'southeast_asia', 'south_central_asia', 'europe', 'americas', 'oceania', 'mideast_africa']);

  const pickers = new Map(); // 창 이름 → 고르기

  function create(host) {
    const { ids } = host, nsHtml = escapeHtml(host.ns);
    const database = () => T.CountryCatalog.COUNTRY_DATABASE, find = code => database().find(country => country.code === code);
    const isPicked = code => host.selected().includes(code), pressed = on => (on ? 'true' : 'false');
    const typedText = () => ($(ids.input)?.value || '').trim();
    let region = 'all', asking = ''; // asking: 어느 나라인지 묻고 있는 이름

    // 다시 그려도 누르던 단추에 초점이 남는다.
    function redraw(box, boxHtml) {
      const held = box.contains(document.activeElement) ? document.activeElement.dataset : null;
      box.innerHTML = boxHtml;
      if (held?.onClick) [...box.querySelectorAll('button')].find(el => ['onClick', 'code', 'city'].every(key => el.dataset[key] === held[key]))?.focus({ preventScroll: true });
    }

    // ── 찾은 곳 ──
    const countryChipHtml = country => `<button type="button" class="spirit-chip" data-picker="${nsHtml}" data-on-click="destinations.toggleCountry" data-code="${escapeHtml(country.code)}" aria-pressed="${escapeHtml(pressed(isPicked(country.code)))}">${flagHtml(country)} ${escapeHtml(country.name)}</button>`;
    const cityChipHtml = ({ city, country }) => `<button type="button" class="spirit-chip" data-picker="${nsHtml}" data-on-click="destinations.pickCity" data-code="${escapeHtml(country.code)}" data-city="${escapeHtml(city)}" aria-pressed="${escapeHtml(pressed((host.cities()[country.code] || []).includes(city)))}">${flagHtml(country)} ${escapeHtml(city)} · ${escapeHtml(country.name)}</button>`;

    // '구마모토'가 어느 나라인지 묻는다. 이미 고른 나라를 먼저 권한다.
    function askHtml(name) {
      const listed = country => !country.code.startsWith('CUST_');
      const pickedHtml = host.selected().map(find).filter(country => country && listed(country)).map(country => `<button type="button" class="spirit-chip" data-picker="${nsHtml}" data-on-click="destinations.placeIn" data-code="${escapeHtml(country.code)}">${flagHtml(country)} ${escapeHtml(country.name)}</button>`).join('');
      const optionsHtml = database().filter(listed).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(country => `<option value="${escapeHtml(country.code)}">${escapeHtml(country.flag)} ${escapeHtml(country.name)}</option>`).join('');
      return `<div class="destination-ask ui-card" role="group" aria-label="나라 고르기"><p><b>${escapeHtml(name)}</b> · 어느 나라에 있나요?</p>${pickedHtml ? `<div class="place-cities">${pickedHtml}</div>` : ''}
        <select class="ui-field" aria-label="나라 고르기" data-picker="${nsHtml}" data-on-change="destinations.placeIn"><option value="">나라 목록에서 고르기</option>${optionsHtml}</select>
        <div class="ui-line"><button type="button" class="ui-btn" data-picker="${nsHtml}" data-on-click="destinations.addCustomCountry" data-query="${escapeHtml(name)}">목록에 없는 나라예요</button><button type="button" class="ui-btn" data-picker="${nsHtml}" data-on-click="destinations.cancelAsk">취소</button></div></div>`;
    }

    function render() {
      const box = $(ids.chips), badge = $(ids.badge), typed = typedText(), words = typed.toLowerCase();
      if (!box) return;
      const has = value => String(value || '').toLowerCase().includes(words), inRegion = country => region === 'all' || country.region === region;
      const countries = database().filter(country => inRegion(country) && (!words || [country.name, country.code, country.currency, ...(country.aliases || [])].some(has)));
      const cities = words ? T.CountryCatalog.searchCities(typed).filter(hit => inRegion(hit.country)) : [];
      // 제목 옆에 있어 '나라 0곳'이 고른 수로 읽혔다(v3.0.3).
      if (badge) badge.textContent = words ? `검색 결과 ${cities.length + countries.length}곳` : `${countries.length}개국 중에서`;
      if (asking) { redraw(box, askHtml(asking)); return; }
      // 딱 맞는 도시나 나라가 있으면 '직접 추가'를 권하지 않는다. 러시아·이란처럼 목록에 없는 나라면 어느 나라인지 묻지 않고 나라로 넣는다(v3.0.2).
      const unlisted = T.CountryCatalog.isUnlisted(typed);
      const known = words && (cities.some(hit => hit.exact) || countries.some(country => [country.name, ...(country.aliases || [])].some(value => value.toLowerCase() === words)));
      const nationHtml = unlisted ? `<button type="button" class="ui-btn" data-picker="${nsHtml}" data-on-click="destinations.addCustomCountry" data-query="${escapeHtml(typed)}">${T.TravelSpirit.iconHtml('plus')} ‘${escapeHtml(typed)}’ 나라로 넣기</button>` : '';
      const addHtml = words && !known && !unlisted ? `<button type="button" class="ui-btn" data-picker="${nsHtml}" data-on-click="destinations.askCountry" data-query="${escapeHtml(typed)}">${T.TravelSpirit.iconHtml('plus')} ‘${escapeHtml(typed)}’ 직접 추가</button>` : '';
      const noteHtml = unlisted ? '<p class="ui-note">통화와 긴급번호를 아직 싣지 않은 나라예요.</p>' : words && !cities.length && !countries.length ? '<p class="ui-note">목록에 없는 곳이에요. 직접 추가할 수 있어요.</p>' : '';
      redraw(box, `${nationHtml}${cities.map(cityChipHtml).join('')}${countries.map(countryChipHtml).join('')}${noteHtml}${addHtml}`);
    }

    // ── 고른 나라의 도시판 ──
    function placeHtml(country) {
      const picked = host.cities()[country.code] || [], codeHtml = escapeHtml(country.code), nameHtml = escapeHtml(country.name);
      const cities = [...new Set([...(country.popularCities || []), ...(host.customCities()[country.code] || []), ...picked])];
      const chipsHtml = cities.map(city => {
        const order = picked.indexOf(city) + 1;
        return `<button type="button" class="spirit-chip" data-city-chip="true" data-picker="${nsHtml}" data-on-click="destinations.toggleCity" data-code="${codeHtml}" data-city="${escapeHtml(city)}" aria-pressed="${escapeHtml(pressed(order > 0))}">${order ? `<b>${Number(order)}</b> ` : ''}${escapeHtml(city)}</button>`;
      }).join('');
      return `<div class="ui-card"><div class="ui-line"><h4>${flagHtml(country)} ${nameHtml}</h4><span class="ui-mark">${escapeHtml(country.currency ? `${country.currency} ${country.currName || ''}`.trim() : '통화 미정')}</span><button type="button" class="ui-link" data-picker="${nsHtml}" data-on-click="destinations.toggleCountry" data-code="${codeHtml}" aria-label="${nameHtml} 빼기">빼기</button></div>
        ${chipsHtml ? `<div class="place-cities" role="group" aria-label="${nameHtml}의 도시">${chipsHtml}</div><p class="ui-note">누른 차례가 일정의 차례가 됩니다.</p>` : ''}
        <div class="ui-line"><input type="text" class="ui-field" id="${escapeHtml(ids.city + country.code)}" data-own-city="${codeHtml}" aria-label="${nameHtml}의 다른 도시" placeholder="목록에 없는 도시"><button type="button" class="ui-btn" data-picker="${nsHtml}" data-on-click="destinations.addOwnCity" data-code="${codeHtml}">넣기</button></div></div>`;
    }

    function renderBoard() {
      const box = $(ids.board);
      if (!box) return;
      // 적던 도시 이름은 판을 다시 그려도 남긴다.
      const fields = () => [...box.querySelectorAll('[data-own-city]')], kept = new Map(fields().map(input => [input.dataset.ownCity, input.value]));
      const placesHtml = host.selected().map(find).filter(Boolean).map(placeHtml).join('');
      redraw(box, placesHtml || '<p class="ui-none">나라를 고르면 갈 도시를 고를 수 있습니다. 도시 이름으로 찾아도 됩니다.</p>');
      fields().forEach(input => { input.value = kept.get(input.dataset.ownCity) || ''; });
    }
    function refresh() { render(); renderBoard(); host.changed(); }

    // ── 고르기 ──
    function addCountry(country) {
      host.selected().push(country.code);
      host.cities()[country.code] = [];
      host.added?.(country);
    }
    function toggleCountry(code) {
      const country = find(code), list = host.selected(), at = list.indexOf(code);
      if (!country) return;
      if (at < 0) addCountry(country);
      else { list.splice(at, 1); delete host.cities()[code]; delete host.customCities()[code]; }
      refresh();
    }
    function addCity(country, city, custom) {
      if (!isPicked(country.code)) addCountry(country);
      if (custom) { const own = host.customCities()[country.code] ||= []; if (!own.includes(city)) own.push(city); }
      const list = host.cities()[country.code] ||= [];
      if (!list.includes(city)) list.push(city);
    }
    // 도시를 누르면 담고, 다시 누르면 뺀다. 나라는 남겨 둔다.
    function toggleCity(code, city) {
      const country = find(code);
      if (!country || !city) return;
      const list = host.cities()[code] || [];
      if (list.includes(city)) list.splice(list.indexOf(city), 1);
      else addCity(country, city, !(country.popularCities || []).includes(city));
      refresh();
    }
    function addOwnCity(code) {
      const input = $(ids.city + code), country = find(code), name = (input?.value || '').trim();
      if (!country || !name) { input?.focus(); return; }
      input.value = '';
      addCity(country, name, !(country.popularCities || []).includes(name));
      refresh();
      $(ids.city + code)?.focus({ preventScroll: true });
    }

    // ── 목록에 없는 곳 ──
    function ask(name) {
      asking = String(name || '').trim(); render();
      $(ids.chips)?.querySelector('button, select')?.focus({ preventScroll: true });
    }
    function cancelAsk() { asking = ''; render(); $(ids.input)?.focus(); }
    function placeIn(code) {
      const country = find(code), name = asking;
      if (!country || !name) return;
      addCity(country, name, true); setText(''); refresh();
      showToast(`‘${name}’을(를) ${country.name}의 도시로 넣었습니다.`);
    }
    // 나라 목록에도 없는 곳. 통화를 짐작하지 않는다.
    function addCustomCountry(rawName) {
      const name = String(rawName || '').trim();
      asking = '';
      if (!name) { render(); return; }
      const known = database().find(country => [country.name, ...(country.aliases || [])].some(value => value.toLowerCase() === name.toLowerCase()));
      const country = known || T.CountryCatalog.customCountry(name);
      if (!isPicked(country.code)) addCountry(country);
      if (!known) addCity(country, name, false);
      refresh();
      showToast(known ? `‘${known.name}’ 여행지가 선택되었습니다.` : `‘${name}’ 여행지를 추가했습니다. 통화는 아래에서 골라 주세요.`);
    }

    // ── 고른 것을 통째로 읽고 되살리기(쓰던 글, v3.0.2) ──
    const chosen = () => host.selected().map(code => ({ code, name: find(code)?.name || '', cities: [...(host.cities()[code] || [])] }));
    // 목록에 없던 나라는 앱을 다시 켜면 사라지므로 이름으로 다시 만든다. 알림을 띄우거나 통화를 바꾸지 않는다.
    function choose(places) {
      for (const { code, name, cities } of places) {
        const country = find(code) || T.CountryCatalog.customCountry(name), listed = country.popularCities || [];
        host.selected().push(country.code);
        host.cities()[country.code] = [...cities];
        host.customCities()[country.code] = cities.filter(city => !listed.includes(city));
      }
      refresh();
    }

    // ── 찾는 칸과 권역 ──
    // 글을 고치면 묻던 것을 거둔다.
    function typed() { asking = ''; $(ids.clear)?.classList.toggle('hidden', !typedText()); render(); }
    function setText(value) { const input = $(ids.input); if (input) input.value = value; typed(); }
    function clear() { setText(''); $(ids.input)?.focus(); }
    function setRegion(key) {
      region = REGIONS.includes(key) ? key : 'all';
      REGIONS.forEach(id => $(ids.region + id)?.setAttribute('aria-pressed', pressed(id === region)));
      render();
    }
    // 창을 열 때: 찾던 글과 권역을 비우고, 창이 채워 둔 나라와 도시로 다시 그린다.
    function reset() { setText(''); setRegion('all'); renderBoard(); }

    $(ids.board)?.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || !event.target.dataset?.ownCity) return;
      event.preventDefault();
      addOwnCity(event.target.dataset.ownCity);
    });

    const picker = Object.freeze({ reset, render, renderBoard, setRegion, typed, clear, toggleCountry, toggleCity, addOwnCity, ask, cancelAsk, placeIn, addCustomCountry, chosen, choose });
    pickers.set(host.ns, picker);
    return picker;
  }

  // 두 창의 단추가 같은 동작 이름을 쓰고, 어느 창인지는 data-picker로 가린다.
  const of = el => pickers.get(el.dataset.picker);
  T.UiActions.define('destinations', {
    region: el => of(el)?.setRegion(el.dataset.region),
    search: el => of(el)?.typed(),
    clearSearch: el => of(el)?.clear(),
    toggleCountry: el => of(el)?.toggleCountry(el.dataset.code),
    toggleCity: el => of(el)?.toggleCity(el.dataset.code, el.dataset.city),
    addOwnCity: el => of(el)?.addOwnCity(el.dataset.code),
    pickCity: el => of(el)?.toggleCity(el.dataset.code, el.dataset.city),
    askCountry: el => of(el)?.ask(el.dataset.query),
    cancelAsk: el => of(el)?.cancelAsk(),
    placeIn: el => of(el)?.placeIn(el.dataset.code || el.value),
    addCustomCountry: el => of(el)?.addCustomCountry(el.dataset.query)
  });

  T.DestinationSearch = Object.freeze({ create });
})(window);
