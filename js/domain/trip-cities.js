/* 어느 날 어느 도시에 있는가 (v2.9.0, SulsulTravel.TripCities). DOM과 저장소에 의존하지 않는다.
 * v2.8.9까지는 나라마다 날짜를 나눠 주고 한 나라 안의 도시는 나누지 않았다. 삿포로·오타루·하코다테를 고르면 닷새가 모두 '일본'이 되어
 * 오늘 탭·시간표·기록·노선도가 '일본'이라고 말했고, 고칠 화면도 없었다(실록 195호).
 *   share(cities, count)        도시를 고른 순서대로 날에 고르게 나눈다. 날이 모자라면 뒤의 도시는 날짜가 없다
 *   legs(source)                거점을 도시마다 나눈 구간. 여행 만들기·초안·AI 요청이 함께 쓴다
 *   draftLegs(trip, settings)   초안 편집이 쓸 구간. 도시를 더하거나 뺐으면 정해 둔 날을 따르지 않고 다시 나눈다
 *   undecided(trip)             나라 이름이나 빈칸이라 도시를 정하지 않은 날의 번호
 *   needsPlan(trip)             도시는 골랐는데 날에 정하지 않았거나, 여러 도시가 나라 이름의 거점 하나에 묶여 있으면 true
 *   proposal(trip)              창을 열 때 보일 날마다의 도시. 정한 날은 그대로 두고 정하지 않은 날만 나눠 채운다
 *   changeFrom(names, i, city)  i일째부터 그 도시로 옮긴다. 그날과 같은 도시였던 다음 날들이 따라간다
 *   assign(target, names, cities) 날마다의 도시를 적고 거점을 다시 묶는다. 일정·기록·지출은 건드리지 않는다
 *   placeDay·renamePlace        하루나 거점 하나의 도시를 바꾼다
 *   countryOfDay(trip, i)       그날의 나라. 여행지 나라에 없는 도시면 짐작하지 않고 null, 우리나라 도시면 늘 대한민국 (v2.9.9)
 *   abroad(trip)                이 여행에서 가는 다른 나라들. 고른 나라와 날마다의 도시에서 모은다
 *   stay(trip, i)               회화·환율처럼 '지금 쓸 나라' {country, city, basis}. 인천에서 떠나는 날이면 다음에 가는 나라다
 *                               basis: day 그날 · next 다음에 가는 날 · past 앞서 간 날 · trip 여행지 나라 · home 국내 여행 · unknown 모름
 *   isHome(trip)                국내 여행인가. 화면이 출국·환전·현지어처럼 해외에서만 쓰는 말을 고를 때 묻는다 (v3.0.0)
 *   capture·restore             되돌리기에 쓸 사본 */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const VAGUE = new Set(['', '여정 전반', '도시', '여행지', '현지']);
  const list = value => Array.isArray(value) ? value : [];
  const text = value => typeof value === 'string' ? value.trim() : '';
  const plain = value => text(value).toLowerCase().replace(/\s+/g, '');
  const same = (a, b) => plain(a) === plain(b);
  const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const unique = names => names.map(text).filter((name, index, all) => name && all.findIndex(other => same(other, name)) === index);
  // 도시 이름이 아니라 나라 이름이거나 자리만 채운 말인가
  const isVague = name => VAGUE.has(text(name)) || T.PlaceCoords.isCountry(name);

  function share(cities, count) {
    const names = unique(list(cities)), used = Math.min(names.length, count);
    if (!used) return [];
    const base = Math.floor(count / used), extra = count % used;
    return names.slice(0, used).flatMap((name, index) => Array(base + (index < extra ? 1 : 0)).fill(name));
  }

  const dayNames = trip => list(trip?.days).map(day => text(day?.city));
  const undecided = trip => dayNames(trip).flatMap((name, index) => isVague(name) ? [index] : []);
  const hubCities = trip => list(trip?.hubAllocations).flatMap(hub => list(hub?.cities));
  // 고른 도시. v2.8.9까지 큰 계획을 저장하면 목록이 나라 이름만 남았다. 그때는 만들 때 거점에 적어 둔 도시를 쓴다.
  function cityList(trip) {
    const names = unique([...list(trip?.cities), ...dayNames(trip)]).filter(name => !isVague(name));
    return names.length ? names : unique(hubCities(trip)).filter(name => !isVague(name));
  }
  const unplaced = (cities, names) => list(cities).filter(city => !names.some(name => same(name, city)));

  // 이 도시가 속한 거점(나라)의 번호. 모르면 -1
  function hubOf(hubs, name, countries) {
    const direct = hubs.findIndex(hub => same(hub.name, name) || same(hub.country, name) || list(hub.cities).some(city => same(city, name)));
    if (direct >= 0) return direct;
    const place = T.PlaceCoords.locate(name, countries), country = place && T.PlaceCoords.describe(name, countries).country;
    return place ? hubs.findIndex(hub => hub.code === place.code || same(hub.country || hub.name, country)) : -1;
  }
  // 날마다 어느 거점인지. 모르는 도시는 앞날의 거점에 붙인다.
  function hubPerDay(hubs, names, countries) {
    let last = 0;
    return names.map(name => { const found = hubOf(hubs, name, countries); if (found >= 0) last = found; return last; });
  }

  function runs(names) {
    const out = [];
    names.forEach((name, index) => {
      const run = out[out.length - 1];
      if (run && same(run.name, name)) run.end = index; else out.push({ name, start: index, end: index });
    });
    return out;
  }
  const leg = (hub, name, start, end) => ({ ...hub, name, country: hub.country || hub.name, cities: [name], dayCount: end - start + 1, startDayNum: start + 1, endDayNum: end + 1 });

  /* 거점(hubs)을 도시마다 나눈다. 하루하루의 도시를 이미 정했고 나라마다 머무는 날 수가 거점과 같으면 정해 둔 것을 따른다.
   * 초안 편집에서 나라별 날 수나 기간을 바꾸면 날 수가 달라지므로 거점을 다시 나눈다. */
  function legs({ hubs = [], days = [], countries = [] } = {}) {
    const places = list(hubs).filter(hub => Number(hub?.dayCount) > 0), names = dayNames({ days });
    const total = places.reduce((sum, hub) => sum + Number(hub.dayCount), 0);
    if (names.length === total && !names.some(isVague)) {
      const owner = hubPerDay(places, names, countries);
      if (places.every((hub, index) => owner.filter(value => value === index).length === Number(hub.dayCount))) return runs(names).map(run => leg(places[owner[run.start]], run.name, run.start, run.end));
    }
    let day = 0;
    return places.flatMap(hub => {
      const count = Number(hub.dayCount), start = day, cities = share(list(hub.cities).filter(city => !isVague(city)), count);
      day += count;
      return cities.length ? runs(cities).map(run => leg(hub, run.name, start + run.start, start + run.end)) : [{ ...hub, startDayNum: start + 1, endDayNum: start + count }];
    });
  }

  function draftLegs(trip, settings) {
    const key = names => unique(names).filter(name => !isVague(name)).map(plain).sort().join('|');
    const kept = key(list(settings?.cities)) === key([...list(trip?.cities), ...hubCities(trip)]);
    return legs({ hubs: settings?.hubAllocations, countries: settings?.countries, days: kept ? trip?.days : [] });
  }

  function placeOfBlock(trip, day) {
    return text(trip.planBlockMeta?.[day?.planBlockId]?.place) || text(day?.blockPlace) || text(day?.city);
  }
  function needsPlan(trip) {
    const names = dayNames(trip);
    if (!names.length || !cityList(trip).length) return false;
    if (names.some(isVague)) return true;
    const blocks = new Map();
    list(trip.days).forEach((day, index) => { if (day.planBlockId && T.PlaceCoords.isCountry(placeOfBlock(trip, day))) blocks.set(day.planBlockId, [...(blocks.get(day.planBlockId) || []), names[index]]); });
    return [...blocks.values()].some(cities => unique(cities).length > 1);
  }

  function proposal(trip) {
    const names = dayNames(trip), open = undecided(trip), waiting = unplaced(cityList(trip), names);
    if (!open.length) return names;
    const hubs = list(trip.hubAllocations).filter(hub => Number(hub?.dayCount) > 0);
    // 정하지 않은 날이 이어진 토막마다, 그 나라의 도시를 나눠 채운다.
    const groups = [];
    for (const index of open) {
      const run = groups[groups.length - 1], country = names[index];
      if (run && run.days[run.days.length - 1] === index - 1 && same(run.country, country)) run.days.push(index); else groups.push({ country, days: [index] });
    }
    for (const group of groups) {
      const owned = waiting.filter(city => T.PlaceCoords.describe(city, trip.countries).country === group.country || hubs.some(hub => same(hub.name, group.country) && list(hub.cities).some(name => same(name, city))));
      const cities = share(owned.length ? owned : groups.length === 1 ? (waiting.length ? waiting : cityList(trip)) : [], group.days.length);
      group.days.forEach((day, order) => { if (cities[order]) names[day] = cities[order]; });
    }
    return names;
  }

  function changeFrom(names, index, city) {
    const next = names.slice(), before = next[index];
    for (let day = index; day < next.length && (day === index || same(next[day], before)); day++) next[day] = city;
    return next;
  }

  // 앱이 붙인 하루 제목은 도시를 따라간다. 사람이 적은 제목은 그대로 둔다.
  function placeDay(day, name, countries) {
    const old = text(day.city), country = T.PlaceCoords.describe(name, countries).country, head = `Day ${day.dayNum} `;
    // v2.8.9까지 AI 초안을 기다리는 날의 제목은 'Day 1 일본 삿포로 계획'이었다.
    for (const tail of [' 여행 일정', ' 계획']) if ([old, `${text(day.hub)} ${text(day.subCity)}`].some(place => day.title === head + place + tail)) { day.title = head + name + tail; break; }
    day.city = name;
    day.subCity = name;
    day.blockPlace = name;
    if (country) day.hub = country;
    return day;
  }

  // 같은 도시가 이어지는 날을 거점 하나로 묶는다. 그 도시의 거점이 있었으면 숙소와 메모를 이어 쓴다.
  function regroup(target, before) {
    const meta = target.planBlockMeta && typeof target.planBlockMeta === 'object' ? target.planBlockMeta : (target.planBlockMeta = {});
    const taken = new Set(), known = new Set([...before.map(item => item.id), ...Object.keys(meta)].filter(Boolean)), groups = [];
    list(target.days).forEach((day, index) => {
      const last = groups[groups.length - 1], old = before[index], prior = before[index - 1];
      // 같은 도시라도 사람이 거점을 나눠 두었으면 그대로 나눠 둔다.
      const split = last && old?.id && prior?.id && old.id !== prior.id && same(old.place, prior.place) && same(old.place, day.city);
      if (last && same(last.name, day.city) && !split) last.days.push(index); else groups.push({ name: day.city, days: [index] });
    });
    const take = (group, id) => { if (id && !taken.has(id)) { group.id = id; taken.add(id); } return !!group.id; };
    for (const group of groups) for (const index of group.days) if (same(before[index]?.place, group.name) && take(group, before[index].id)) break;
    for (const group of groups) if (!group.id) take(group, before.find(item => item.id && !taken.has(item.id) && same(item.place, group.name))?.id);
    for (const group of groups) if (!group.id) take(group, group.days.map(index => before[index]?.id).find(id => id && !taken.has(id) && T.PlaceCoords.isCountry(before.find(item => item.id === id).place)));
    const stem = `pb_${String(target.id || 'trip').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30)}`;
    for (const group of groups) if (!group.id) { let number = group.days[0], id = `${stem}_${number}`; while (known.has(id)) id = `${stem}_${number}_${++number}`; known.add(id); group.id = id; }
    for (const group of groups) {
      const was = before.flatMap((item, index) => item.id === group.id ? [index] : []);
      group.days.forEach(index => { target.days[index].planBlockId = group.id; });
      const own = meta[group.id];
      if (!own) continue;
      if (own.place) own.place = group.name;
      // 거점이 맡은 날이 달라지면 따로 적어 둔 기간은 하루 날짜를 따르게 한다.
      if (was.join() !== group.days.join()) { delete own.startDate; delete own.endDate; }
    }
  }

  function rehub(target, names) {
    if (!list(target.hubAllocations).length) return;
    const owner = hubPerDay(target.hubAllocations, names, target.countries);
    let day = 1;
    target.hubAllocations = target.hubAllocations.map((hub, index) => {
      const dayCount = owner.filter(value => value === index).length, startDayNum = day;
      day += dayCount;
      return { ...hub, dayCount, startDayNum, endDayNum: day - 1, cities: list(target.cities).filter(city => hubOf(target.hubAllocations, city, target.countries) === index) };
    }).filter(hub => hub.dayCount > 0);
  }

  function assign(target, names, cities = cityList(target)) {
    const days = list(target.days), before = days.map(day => ({ id: day.planBlockId, place: placeOfBlock(target, day) }));
    days.forEach((day, index) => { const name = text(names[index]); if (name) placeDay(day, name, target.countries); });
    const used = unique(dayNames(target)).filter(name => !isVague(name));
    target.cities = unique([...used, ...cities.filter(city => !isVague(city))]);
    if (!target.cities.length) target.cities = unique(dayNames(target));
    regroup(target, before);
    rehub(target, dayNames(target));
    return target;
  }

  /* 거점 하나의 이름을 바꾼다. 그 거점의 날과 도시 목록이 따라가고, 다른 도시는 남는다.
   * '삿포로, 오타루'처럼 여럿을 적으면(parts) 도시 목록에는 모두 담고, 어느 날인지는 짐작하지 않는다. */
  function renamePlace(target, dayIndexes, before, after, parts = [after]) {
    if (!text(after) || same(before, after)) return target;
    for (const index of dayIndexes) {
      const day = target.days[index];
      if (parts.length === 1 && (same(day.city, before) || isVague(day.city))) placeDay(day, after, target.countries);
      else if (parts.length > 1 && same(day.city, before) && !isVague(day.city)) placeDay(day, parts[0], target.countries);
      day.blockPlace = after;
    }
    const gone = !dayNames(target).some(name => same(name, before)), at = list(target.cities).findIndex(city => same(city, before));
    const cities = list(target.cities).slice();
    if (at >= 0 && gone) cities.splice(at, 1, ...parts); else cities.push(...parts);
    target.cities = T.PlaceCoords.citiesOnly(unique(cities));
    return target;
  }

  const catalog = name => text(name) ? T.CountryCatalog.resolveCanonicalCountry(text(name))?.country || null : null;
  const ownCountries = trip => list(trip?.countries).map(catalog).filter(Boolean);
  // 떠나고 돌아오는 날의 도시. 여행지 나라에 대한민국을 넣지 않은 여행이 많다.
  const KOREAN_GATE = /^(?:인천|김포|김해|청주)/;
  function countryOfDay(trip, index) {
    const day = list(trip?.days)[index], own = ownCountries(trip), codes = new Set(own.map(country => country.code));
    for (const name of [day?.countryCode, day?.country, day?.city, day?.subCity, day?.hub, day?.loc].map(text)) {
      // 이과수처럼 두 나라에 있는 도시는 이 여행의 나라를 먼저 본다.
      const country = own.find(item => list(item.popularCities).includes(name)) || catalog(name);
      if (country && (!codes.size || codes.has(country.code) || country.code === 'KR')) return country;
      if (KOREAN_GATE.test(name)) return catalog('대한민국');
    }
    return codes.size === 1 && (!day || isVague(day.city) || !catalog(day.city)) ? own[0] : null;
  }
  const foreign = country => !!country && country.code !== 'KR';
  function abroad(trip) {
    const found = [...ownCountries(trip), ...list(trip?.days).map((_, index) => countryOfDay(trip, index))].filter(foreign);
    return found.filter((country, index) => found.findIndex(other => other.code === country.code) === index);
  }
  function stay(trip, index = 0) {
    const days = list(trip?.days), cityOf = at => isVague(days[at]?.city) ? '' : text(days[at]?.city), today = countryOfDay(trip, index);
    if (foreign(today)) return { country: today, city: cityOf(index), basis: 'day' };
    const order = [...days.keys()].filter(at => at !== index).sort((a, b) => (a < index) - (b < index) || Math.abs(a - index) - Math.abs(b - index));
    const near = order.find(at => foreign(countryOfDay(trip, at)));
    if (near !== undefined) return { country: countryOfDay(trip, near), city: cityOf(near), basis: near > index ? 'next' : 'past' };
    const [first] = abroad(trip);
    if (first) return { country: first, city: '', basis: 'trip' };
    const home = today || ownCountries(trip)[0] || null;
    return { country: home, city: '', basis: home ? 'home' : 'unknown' };
  }

  const isHome = trip => stay(trip).basis === 'home';

  const DAY_KEYS = Object.freeze(['city', 'subCity', 'blockPlace', 'hub', 'title', 'planBlockId']), TRIP_KEYS = Object.freeze(['cities', 'hubAllocations', 'planBlockMeta']);
  const pick = (item, keys) => Object.fromEntries(keys.map(key => [key, clone(item?.[key])]));
  const put = (item, saved) => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete item[key]; else item[key] = clone(value); } };
  const capture = trip => ({ trip: pick(trip, TRIP_KEYS), days: list(trip.days).map(day => [day.id, pick(day, DAY_KEYS)]) });
  function restore(target, saved) {
    const days = new Map(saved.days);
    put(target, saved.trip);
    list(target.days).forEach(day => { if (days.has(day.id)) put(day, days.get(day.id)); });
    return target;
  }

  const api = Object.freeze({ share, legs, draftLegs, undecided, unplaced, cityList, needsPlan, proposal, changeFrom, placeDay, assign, renamePlace, isVague, countryOfDay, abroad, stay, isHome, capture, restore });
  T.TripCities = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
