// 어느 날 어느 도시에 있는가(v2.9.0). 한 나라의 여러 도시도 날을 나누고, 저장된 여행은 사람이 정할 때만 바꾼다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
for (const file of ['country-catalog', 'place-coords', 'trip-cities', 'travel-level', 'trip-adapter', 'expense-split', 'currency-wallets', 'live-itinerary', 'share-base', 'trip-update', 'trip-transfer']) require(`../js/domain/${file}.js`);
const T = globalThis.SulsulTravel, Cities = T.TripCities;

const hub = (country, code, cities, dayCount, startDayNum = 1) => ({ name: country, country, code, cities, dayCount, startDayNum, endDayNum: startDayNum + dayCount - 1 });
const trip = (names, extra = {}) => ({ id: 't', title: '가상', countries: ['일본'], cities: ['삿포로', '오타루', '하코다테'], hubAllocations: [hub('일본', 'JP', ['삿포로', '오타루', '하코다테'], names.length)],
  days: names.map((city, index) => ({ id: `d${index + 1}`, dayNum: index + 1, date: `2031-04-0${index + 1}`, title: `Day ${index + 1} ${city} 여행 일정`, city, hub: '일본', blockPlace: city, planBlockId: 'pb_t_0', spots: [{ id: `s${index}`, title: '일정' }] })), planBlockMeta: {}, ...extra });
const names = value => value.days.map(day => day.city);
const ranges = legs => legs.map(leg => [leg.name, leg.startDayNum, leg.endDayNum, leg.country]);
const blocks = value => value.days.map(day => day.planBlockId);

test('도시를 고른 순서대로 고르게 나누고, 날이 모자라면 뒤의 도시는 날짜가 없다', () => {
  assert.deepEqual(Cities.share(['가', '나', '다'], 5), ['가', '가', '나', '나', '다']);
  assert.deepEqual(Cities.share(['가', '나', '다'], 2), ['가', '나']);
  assert.deepEqual(Cities.share([], 3), []);
  assert.deepEqual(Cities.share(['가', ' 가 '], 2), ['가', '가']);
});

test('거점을 도시마다 나눈다. 나라가 여럿이면 나라별 날 수 안에서 나누고, 도시를 모르면 나라로 둔다', () => {
  assert.deepEqual(ranges(Cities.legs({ hubs: [hub('일본', 'JP', ['삿포로', '오타루'], 5)] })), [['삿포로', 1, 3, '일본'], ['오타루', 4, 5, '일본']]);
  assert.deepEqual(ranges(Cities.legs({ hubs: [hub('프랑스', 'FR', ['파리', '니스'], 3), hub('이탈리아', 'IT', ['로마'], 2, 4)] })), [['파리', 1, 2, '프랑스'], ['니스', 3, 3, '프랑스'], ['로마', 4, 5, '이탈리아']]);
  assert.deepEqual(ranges(Cities.legs({ hubs: [hub('몽골', 'MN', [], 4)] })), [['몽골', 1, 4, '몽골']]);
});

test('날마다의 도시를 정해 두었으면 AI 요청도 그대로 따르고, 나라별 날 수를 바꾸면 다시 나눈다', () => {
  const hubs = [hub('일본', 'JP', ['삿포로', '오타루'], 4)], days = ['삿포로', '오타루', '오타루', '삿포로'].map(city => ({ city }));
  assert.deepEqual(ranges(Cities.legs({ hubs, days, countries: ['일본'] })).map(row => row.slice(0, 3)), [['삿포로', 1, 1], ['오타루', 2, 3], ['삿포로', 4, 4]], '돌아오는 길도 남는다');
  assert.deepEqual(ranges(Cities.legs({ hubs: [hub('일본', 'JP', ['삿포로', '오타루'], 6)], days })).map(row => row.slice(0, 3)), [['삿포로', 1, 3], ['오타루', 4, 6]], '기간이 바뀌었다');
  const two = [hub('프랑스', 'FR', ['파리'], 1), hub('이탈리아', 'IT', ['로마'], 3, 2)];
  assert.deepEqual(ranges(Cities.legs({ hubs: two, days: ['파리', '파리', '로마', '로마'].map(city => ({ city })) })).map(row => row.slice(0, 3)), [['파리', 1, 1], ['로마', 2, 4]], '초안 편집에서 바꾼 날 수가 먼저다');
  assert.deepEqual(ranges(Cities.legs({ hubs, days: ['일본', '일본', '일본', '일본'].map(city => ({ city })) })).map(row => row.slice(0, 3)), [['삿포로', 1, 2], ['오타루', 3, 4]]);
});

test('도시를 정하지 않은 여행만 알리고, 창에는 정하지 않은 날만 나눠 채워 보인다', () => {
  assert.equal(Cities.needsPlan(trip(['일본', '일본'])), true);
  assert.equal(Cities.needsPlan(trip(['삿포로', '오타루'])), false);
  assert.equal(Cities.needsPlan(trip(['일본', '일본'], { cities: ['일본'], hubAllocations: [] })), false, '고른 도시가 없으면 조르지 않는다');
  assert.equal(Cities.needsPlan(trip([])), false);
  assert.equal(Cities.needsPlan({}), false);
  const lumped = trip(['삿포로', '오타루']); lumped.days.forEach(day => { day.blockPlace = '일본'; });
  assert.equal(Cities.needsPlan(lumped), true, '여러 도시가 나라 이름의 거점 하나에 묶였다');
  assert.deepEqual(Cities.proposal(trip(['일본', '일본', '일본', '일본'])), ['삿포로', '삿포로', '오타루', '하코다테']);
  assert.deepEqual(Cities.proposal(trip(['삿포로', '일본', '일본'])), ['삿포로', '오타루', '하코다테'], '정한 날은 그대로 둔다');
  assert.deepEqual(Cities.proposal(trip(['삿포로', '오타루'])), ['삿포로', '오타루']);
  const both = trip(['일본', '일본', '프랑스', '프랑스'], { countries: ['일본', '프랑스'], cities: ['오사카', '파리', '교토', '니스'], hubAllocations: [] });
  assert.deepEqual(Cities.proposal(both), ['오사카', '교토', '파리', '니스'], '나라가 다른 도시를 섞지 않는다');
  assert.deepEqual(Cities.proposal(trip(['일본', '일본'], { cities: ['일본'], hubAllocations: [] })), ['일본', '일본'], '모르면 채우지 않는다');
});

test('v2.8.9에서 큰 계획을 저장하다 지워진 도시는 거점에 적힌 것에서 되찾는다', () => {
  const wiped = trip(['일본', '일본', '일본'], { cities: ['일본'] });
  assert.deepEqual(Cities.cityList(wiped), ['삿포로', '오타루', '하코다테']);
  assert.equal(Cities.needsPlan(wiped), true);
  assert.deepEqual(Cities.proposal(wiped), ['삿포로', '오타루', '하코다테']);
});

test('초안 편집: 도시를 그대로 두면 정해 둔 날을 따르고, 더하거나 빼면 다시 나눈다', () => {
  const target = trip(['오타루', '삿포로', '하코다테', '하코다테']), names = cities => Cities.draftLegs(target, { countries: ['일본'], cities, hubAllocations: [hub('일본', 'JP', cities, 4)] }).map(item => [item.name, item.dayCount]);
  assert.deepEqual(names(['삿포로', '오타루', '하코다테']), [['오타루', 1], ['삿포로', 1], ['하코다테', 2]]);
  assert.deepEqual(names(['삿포로', '하코다테']), [['삿포로', 2], ['하코다테', 2]]);
  assert.deepEqual(names(['삿포로', '오타루', '하코다테', '니세코']), [['삿포로', 1], ['오타루', 1], ['하코다테', 1], ['니세코', 1]]);
});

test('도시를 옮기는 날을 고르면 같은 도시였던 다음 날들이 따라간다', () => {
  assert.deepEqual(Cities.changeFrom(['가', '가', '가', '나'], 1, '다'), ['가', '다', '다', '나']);
  assert.deepEqual(Cities.changeFrom(['가', '나', '가'], 0, '나'), ['나', '나', '가']);
});

test('저장: 하루·도시 목록·거점이 함께 바뀌고 일정은 그대로다. 사람이 적은 제목은 지킨다', () => {
  const target = trip(['일본', '일본', '일본', '일본'], { planBlockMeta: { pb_t_0: { place: '일본', lodging: '가상 호텔', startDate: '2031-04-01', endDate: '2031-04-04' } } });
  target.days[1].title = '눈 축제'; const spots = JSON.stringify(target.days.map(day => day.spots));
  Cities.assign(target, ['오타루', '오타루', '삿포로', '오타루'], ['삿포로', '오타루', '하코다테', '노보리베츠']);
  assert.deepEqual(names(target), ['오타루', '오타루', '삿포로', '오타루']);
  assert.deepEqual(target.days.map(day => day.title), ['Day 1 오타루 여행 일정', '눈 축제', 'Day 3 삿포로 여행 일정', 'Day 4 오타루 여행 일정']);
  assert.deepEqual(target.cities, ['오타루', '삿포로', '하코다테', '노보리베츠'], '가는 순서대로, 날짜 없는 도시는 뒤에');
  assert.equal(JSON.stringify(target.days.map(day => day.spots)), spots);
  const ids = blocks(target); assert.equal(ids[0], ids[1]); assert.equal(new Set(ids).size, 3, '돌아온 오타루는 다른 거점이다');
  assert.deepEqual(target.planBlockMeta[ids[0]], { place: '오타루', lodging: '가상 호텔' }, '숙소는 첫 거점이 잇고 기간은 하루 날짜를 따른다');
  assert.deepEqual(target.hubAllocations.map(item => [item.name, item.dayCount, item.cities]), [['일본', 4, ['오타루', '삿포로', '하코다테', '노보리베츠']]]);
});

test('앱이 붙인 옛 제목도 도시를 따라가고 끝말은 그대로다', () => {
  const target = trip(['일본', '일본']);
  target.days.forEach(day => { day.subCity = '삿포로'; day.title = `Day ${day.dayNum} 일본 삿포로 계획`; });
  Cities.assign(target, ['삿포로', '오타루']);
  assert.deepEqual(target.days.map(day => day.title), ['Day 1 삿포로 계획', 'Day 2 오타루 계획']);
});

test('저장: 같은 도시의 거점은 숙소와 메모를 지키고, 바뀌지 않은 날의 기간은 건드리지 않는다', () => {
  const target = trip(['삿포로', '삿포로', '오타루', '하코다테']);
  ['a', 'a', 'b', 'c'].forEach((id, index) => { target.days[index].planBlockId = id; });
  target.planBlockMeta = { a: { place: '삿포로', lodging: 'A', startDate: '2031-04-01', endDate: '2031-04-02' }, b: { place: '오타루', lodging: 'B' }, c: { place: '하코다테', lodging: 'C' } };
  Cities.assign(target, ['삿포로', '삿포로', '하코다테', '오타루']);
  assert.deepEqual(blocks(target), ['a', 'a', 'c', 'b'], '도시를 따라 거점이 옮겨 간다');
  assert.deepEqual(target.planBlockMeta.a, { place: '삿포로', lodging: 'A', startDate: '2031-04-01', endDate: '2031-04-02' });
  const same = trip(['삿포로', '삿포로']); same.days[1].planBlockId = 'pb_t_1';
  Cities.assign(same, ['삿포로', '삿포로']);
  assert.deepEqual(blocks(same), ['pb_t_0', 'pb_t_1'], '사람이 나눠 둔 거점은 합치지 않는다');
});

test('저장: 두 나라 사이를 옮기면 나라별 날 수도 따라간다', () => {
  const target = trip(['파리', '파리', '로마'], { countries: ['프랑스', '이탈리아'], cities: ['파리', '로마'], hubAllocations: [hub('프랑스', 'FR', ['파리'], 2), hub('이탈리아', 'IT', ['로마'], 1, 3)] });
  Cities.assign(target, ['파리', '로마', '피렌체'], ['파리', '로마', '피렌체']);
  assert.deepEqual(target.hubAllocations.map(item => [item.name, item.startDayNum, item.endDayNum, item.cities]), [['프랑스', 1, 1, ['파리']], ['이탈리아', 2, 3, ['로마', '피렌체']]]);
  assert.deepEqual(target.days.map(day => day.hub), ['프랑스', '이탈리아', '이탈리아']);
});

test('되돌리면 처음과 똑같다', () => {
  const target = trip(['일본', '일본', '일본']), before = JSON.stringify(target), saved = Cities.capture(target);
  Cities.assign(target, ['삿포로', '오타루', '하코다테']);
  assert.notEqual(JSON.stringify(target), before);
  assert.deepEqual(JSON.parse(JSON.stringify(Cities.restore(target, saved))), JSON.parse(before));
});

test('거점 이름을 바꾸면 그 도시만 바뀐다. 이름이 그대로면 아무것도 바꾸지 않는다', () => {
  const target = trip(['삿포로', '오타루', '하코다테']), before = JSON.stringify(target);
  Cities.renamePlace(target, [0], '삿포로', '삿포로'); assert.equal(JSON.stringify(target), before);
  Cities.renamePlace(target, [0], '삿포로', '비에이');
  assert.deepEqual([names(target), target.cities], [['비에이', '오타루', '하코다테'], ['비에이', '오타루', '하코다테']]);
  const country = trip(['일본', '일본', '일본']);
  Cities.renamePlace(country, [0, 1, 2], '일본', '삿포로, 노보리베츠', ['삿포로', '노보리베츠']);
  assert.deepEqual([names(country), country.cities], [['일본', '일본', '일본'], ['삿포로', '오타루', '하코다테', '노보리베츠']], '여럿을 적으면 어느 날인지 짐작하지 않는다');
});

test('여행 레벨은 나라 이름을 도시로 세지 않는다', () => {
  const cities = value => T.TravelLevel.calculate([{ startDate: '2031-04-01', endDate: '2031-04-02', durationDays: 2, expenses: [], ...value }]).stats.cityCount;
  assert.equal(cities(trip(['일본', '일본'])), 3);
  assert.equal(cities(trip(['일본', '일본'], { cities: ['일본'] })), 0);
  assert.equal(cities(trip(['싱가포르'], { countries: ['싱가포르'], cities: ['싱가포르'] })), 1, '나라이면서 도시인 곳은 센다');
});

// 보낸 여행의 거점에는 화면이 적은 이름과 숙소가 있다. 받은 쪽에도 거점마다 제 이름이 가야 한다.
const shared = (extra = {}) => T.TripAdapter.normalizeTrip(trip(['일본', '일본', '일본'], { startDate: '2031-04-01', endDate: '2031-04-03', durationDays: 3, currency: 'JPY', revision: 0, checklist: [], expenses: [], journals: {}, momentEntries: [],
  planBlockMeta: { pb_t_0: { place: '일본', lodging: '가상 호텔', startDate: '2031-04-01', endDate: '2031-04-03' } }, ...extra }));
const send = value => T.TripTransfer.parse(JSON.stringify(T.TripTransfer.create(value, {}, 'v2.9.0')));
const receive = payload => T.TripAdapter.normalizeTrip(T.TripUpdate.accept({ ...structuredClone(payload.trip), id: 'got', importedShareId: payload.shareId, revision: 0 }, payload, { now: Date.parse('2031-01-01') }));
const placeOf = value => value.days.map(day => value.planBlockMeta[day.planBlockId]?.place || day.blockPlace);

test('도시별 날짜를 정하고 사본을 다시 보내면 받은 쪽의 하루와 거점도 함께 나뉜다', () => {
  const mine = shared(), theirs = receive(send(mine)), split = T.TripAdapter.normalizeTrip(Cities.assign(structuredClone(mine), ['삿포로', '오타루', '하코다테']));
  split.days.slice(1).forEach(day => { split.planBlockMeta[day.planBlockId] = { place: day.city, lodging: `${day.city} 가상 숙소` }; });
  const payload = send(split), result = T.TripUpdate.compare(theirs, payload), merged = T.TripUpdate.apply(theirs, payload, result.changes.map(change => change.id));
  assert.deepEqual([names(merged), merged.cities], [['삿포로', '오타루', '하코다테'], ['삿포로', '오타루', '하코다테']]);
  assert.equal(new Set(blocks(merged)).size, 3);
  assert.deepEqual(placeOf(merged), ['삿포로', '오타루', '하코다테']);
  assert.deepEqual(merged.days.map(day => merged.planBlockMeta[day.planBlockId]?.lodging), ['가상 호텔', '오타루 가상 숙소', '하코다테 가상 숙소']);
  assert.equal(merged.planBlockMeta[merged.days[0].planBlockId].endDate, undefined, '사흘짜리 기간이 하루짜리 거점에 남지 않는다');
  assert.equal(Cities.needsPlan(merged), false);
  assert.deepEqual(T.TripUpdate.compare(merged, send(split)).changes, [], '다시 받아도 알릴 것이 없다');
});

test('고친 계획에서 하루만 다른 도시로 옮겨도 그날만 거점이 갈라지고, 내가 나눠 둔 거점은 그대로다', () => {
  const mine = shared({ countries: ['일본'] }); Cities.assign(mine, ['삿포로', '오타루', '오타루']);
  const theirs = receive(send(mine)); const own = theirs.days[0].planBlockId;
  const next = T.TripAdapter.normalizeTrip(Cities.assign(structuredClone(mine), ['삿포로', '오타루', '하코다테'])), payload = send(next);
  const merged = T.TripUpdate.apply(theirs, payload, T.TripUpdate.compare(theirs, payload).changes.map(change => change.id));
  assert.deepEqual(names(merged), ['삿포로', '오타루', '하코다테']);
  assert.equal(merged.days[0].planBlockId, own); assert.equal(new Set(blocks(merged)).size, 3);
  const back = send(mine), again = T.TripUpdate.apply(merged, back, T.TripUpdate.compare(merged, back).changes.map(change => change.id));
  assert.deepEqual([names(again), new Set(blocks(again)).size], [['삿포로', '오타루', '오타루'], 2], '되돌려 보내면 다시 합쳐진다');
});
