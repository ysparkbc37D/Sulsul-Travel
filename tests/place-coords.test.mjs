// 도시의 자리(v2.8.9). 앱이 고르라고 보여 주는 도시는 모두 제자리에 있어야 한다. 모르는 도시는 모른다고 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
const log = console.log; console.log = () => {};
for (const file of ['domain/country-catalog', 'domain/place-coords', 'domain/live-itinerary', 'domain/trip-dates', 'domain/trip-adapter', 'domain/trip-transfer', 'destinations/destination-registry', 'destinations/pack-default', 'destinations/pack-south-america', 'destinations/pack-yunnan']) require(`../js/${file}.js`);
console.log = log;
const T = globalThis.SulsulTravel, Places = T.PlaceCoords, Catalog = T.CountryCatalog;
const near = (place, lat, lng, km = 30) => assert.ok(place && Places.distance(place, { lat, lng }) < km, `${place?.name}: ${place?.lat},${place?.lng}`);
const spots = trip => Places.forTrip(trip).map(place => [place.name, place.lat != null]);

test('여행 만들기에서 고를 수 있는 도시는 모두 그 나라 안의 제자리가 있다', () => {
  const missing = [];
  for (const country of Catalog.COUNTRY_DATABASE) for (const city of country.popularCities) {
    const place = Places.locate(city, [country.name]);
    if (place?.code !== country.code || !Places.validPoint(place.lat, place.lng)) missing.push(`${country.name} ${city}`);
  }
  assert.deepEqual(missing, []);
  assert.ok(Catalog.COUNTRY_DATABASE.reduce((sum, country) => sum + country.popularCities.length, 0) >= 750);
});

test('한 나라의 도시는 서로 닿을 만한 거리에 있다. 좌표를 잘못 적으면 여기서 걸린다', () => {
  // 하와이·갈라파고스처럼 본토에서 먼 곳만 넓게 본다.
  const wide = { US: 4000, CL: 3900, AU: 1700, MY: 1600, EC: 1200, AR: 1100, BR: 2300, ZA: 1300, NO: 1200, PT: 1500, ES: 1700, KZ: 1000, PK: 1100, CN: 2400, CA: 2300, IN: 1100 };
  const far = [];
  for (const country of Catalog.COUNTRY_DATABASE) {
    const all = Places.names(country.code).map(name => Places.locate(name, [country.name]));
    for (const place of all) {
      const nearest = Math.min(...all.filter(other => other !== place).map(other => Places.distance(place, other)));
      if (all.length > 1 && nearest > (wide[country.code] || 900)) far.push(`${country.name} ${place.name} ${Math.round(nearest)}km`);
    }
  }
  assert.deepEqual(far, []);
});

test('널리 아는 자리와 맞는다', () => {
  for (const [name, country, lat, lng] of [['삿포로', '일본', 43.06, 141.35], ['콜롬보', '스리랑카', 6.93, 79.86], ['쿠스코', '페루', -13.52, -71.97], ['톨레도', '스페인', 39.86, -4.03], ['세비야', '스페인', 37.39, -5.98], ['제주', '대한민국', 33.5, 126.53], ['레이캬비크', '아이슬란드', 64.15, -21.94], ['시드니', '호주', -33.87, 151.21], ['난디', '피지', -17.8, 177.42], ['뉴욕', '미국', 40.71, -74.01],
    ['강원도', '대한민국', 37.75, 128.3], ['홋카이도', '일본', 43.2, 142.8], ['규슈', '일본', 32.8, 131], ['토스카나', '이탈리아', 43.35, 11.3], ['프로방스', '프랑스', 43.9, 5.3], ['스코틀랜드', '영국', 56.8, -4.2], ['바이에른', '독일', 48.9, 11.5]]) near(Places.locate(name, [country]), lat, lng);
});

test('이름의 일부가 같다고 같은 도시로 보지 않는다', () => {
  near(Places.locate('레', ['인도']), 34.15, 77.58); // 톨레도가 아니다
  near(Places.locate('바스', ['영국']), 51.38, -2.36); // 산세바스티안이 아니다
  near(Places.locate('말레', ['몰디브']), 4.18, 73.51); // 말레이시아가 아니다
  near(Places.locate('리마솔', ['키프로스']), 34.69, 33.04); // 페루 리마가 아니다
  assert.equal(Places.locate('가상온천마을', ['일본']), null);
  assert.equal(Places.locate('구시가지', ['체코']), null);
});

test('붙여 쓴 말과 다른 표기는 알아듣고, 여러 나라에 있는 이름은 여행의 나라로 가른다', () => {
  assert.equal(Places.locate('제주도').name, '제주');
  assert.equal(Places.locate('강릉시').name, '강릉');
  assert.equal(Places.locate('오사카 시내', ['일본']).name, '오사카');
  assert.equal(Places.locate('파라카스·와카치나', ['페루']).name, '파라카스');
  assert.equal(Places.locate('엘 칼라파테', ['아르헨티나']).name, '엘칼라파테');
  assert.equal(Places.locate('그라나다', ['스페인']).code, 'ES');
  assert.equal(Places.locate('그라나다', ['니카라과']).code, 'NI');
  assert.equal(Places.locate('그라나다'), null, '나라를 모르면 짐작하지 않는다');
  assert.equal(Places.locate('리스본', ['스페인']).code, 'PT', '이웃 나라의 도시는 안다');
  assert.equal(Places.locate('산호세', ['미국']), null, '먼 나라의 같은 이름은 그 도시가 아니다');
});

test('나라의 범위는 그 나라의 도시들로 잰다', () => {
  const [[south, west], [north, east]] = Places.bounds(['스리랑카']);
  assert.ok(south > 5 && north < 10 && west > 79 && east < 82);
  assert.equal(Places.bounds(['없는섬나라']), null);
  assert.equal(Places.bounds([]), null);
});

test('여행의 도시: 나라 이름은 도시로 세지 않고, 도시가 없으면 하루에서 찾고, 모르면 비운다', () => {
  assert.deepEqual(spots({ countries: ['일본'], cities: ['삿포로', '오타루', '일본'], days: [{ city: '일본', subCity: '삿포로' }] }), [['삿포로', true], ['오타루', true]]);
  assert.deepEqual(spots({ countries: ['일본'], cities: ['일본'], days: [{ city: '일본', subCity: '하코네' }] }), [['하코네', true]]);
  assert.deepEqual(Places.forTrip({ countries: ['일본'], cities: ['일본'], days: [] }).map(place => [place.name, place.lat, place.wide]), [['일본', null, true]]);
  assert.deepEqual(spots({ countries: ['싱가포르'], cities: ['싱가포르', '센토사'] }), [['싱가포르', true], ['센토사', true]], '나라이면서 도시인 이름은 남긴다');
  assert.deepEqual(spots({ countries: ['일본'], cities: ['오사카', '오사카 시내', '가상온천마을'] }), [['오사카', true], ['가상온천마을', false]]);
  assert.deepEqual(Places.forTrip(null), []);
});

test('정해 둔 위치가 표보다 먼저고, 모르는 도시는 그 도시에 넣은 일정의 좌표를 쓴다. 값이 이상하면 무시한다', () => {
  const trip = { countries: ['일본'], cities: ['오사카', '가상온천마을'], placePins: { 오사카: [34.5, 135.4] }, days: [{ city: '가상온천마을', spots: [{ title: '온천', lat: 36.1, lng: 138.2 }] }] };
  const [osaka, spa] = Places.forTrip(trip);
  assert.deepEqual([osaka.lat, osaka.lng, osaka.pinned], [34.5, 135.4, true]);
  assert.deepEqual([spa.lat, spa.lng, spa.pinned], [36.1, 138.2, false]);
  for (const placePins of [{ 오사카: [999, 0] }, { 오사카: ['<b>', 1] }, { 오사카: null }, 'x', null, []]) assert.equal(Places.forTrip({ ...trip, placePins })[0].lat, 34.69);
});

test('저장된 여행의 도시 목록에서 나라 이름과 안내 자료의 도시를 걷어낸다', () => {
  const guide = ['부에노스아이레스', '엘', '토레스', '산티아고', '아레키파', '쿠스코', '마추픽추', '리마', '밴쿠버'];
  const tidy = trip => { Catalog.normalizeTripDestinations(trip); return trip.cities; };
  assert.deepEqual(tidy({ title: '페루', countries: ['페루'], cities: [...guide, '페루'], days: [{ city: '페루', subCity: '리마' }] }), ['아레키파', '쿠스코', '마추픽추', '리마']);
  assert.deepEqual(tidy({ title: '남미', countries: ['아르헨티나', '칠레', '페루', '캐나다'], cities: [...guide], days: [] }), ['부에노스아이레스', '엘칼라파테', '엘찰텐', '토레스델파이네', '산티아고', '아레키파', '쿠스코', '마추픽추', '리마', '밴쿠버']);
  assert.deepEqual(tidy({ title: '남미', countries: ['페루'], cities: ['리마', '쿠스코', '밴쿠버'], days: [] }), ['리마', '쿠스코', '밴쿠버'], '사람이 고른 목록은 그대로 둔다');
  assert.deepEqual(tidy({ title: '일본', countries: ['일본'], cities: ['일본'], days: [] }), ['일본'], '나라뿐이면 남긴다');
  const saved = T.TripAdapter.normalizeTrip({ id: 't', title: '홋카이도', startDate: '2031-04-01', countries: ['일본'], cities: ['삿포로', '오타루'], days: [{ dayNum: 1, date: '2031-04-01', city: '일본', subCity: '삿포로', spots: [] }] });
  assert.deepEqual(saved.cities, ['삿포로', '오타루'], '저장할 때 하루의 나라 이름이 도시로 붙지 않는다');
});

test('여행지 안내는 나라로 고르고, 도시 안내는 같은 도시에만 붙인다', () => {
  const pack = trip => globalThis.DestinationRegistry.resolve(trip).id;
  assert.equal(pack({ title: '페루', countries: ['페루'], cities: ['리마'] }), 'pack_south_america');
  assert.match(pack({ title: '지중해', countries: ['키프로스'], cities: ['리마솔'] }), /^dynamic_/);
  assert.match(pack({ title: '순례길', countries: ['스페인'], cities: ['산티아고'] }), /^dynamic_/);
  const known = Object.entries(globalThis.SulsulGeo.CITY_GUIDES).filter(([name, guide]) => Places.locate(name, [guide.country])?.name !== name);
  assert.deepEqual(known, [], '안내의 이름은 표의 대표 이름이다');
  const [toledo, segovia] = globalThis.SulsulGeo.destinationsOf({ countries: ['스페인'], cities: ['톨레토', '모르는마을'] });
  assert.ok(toledo.highlights.length > 0);
  assert.equal(toledo.googleMapsQuery, '톨레토, 스페인');
  assert.deepEqual([segovia.highlights, segovia.lat, segovia.googleMapsQuery], [[], null, '모르는마을, 스페인']);
  const lanka = globalThis.DestinationRegistry.resolve({ id: 'x', title: '차밭', countries: ['스리랑카'], cities: ['캔디'], days: [{ city: '캔디', spots: [{ title: '불치사' }] }] });
  assert.deepEqual([lanka.flag, lanka.currency, lanka.geo.destinations[0].lat], ['🇱🇰', 'LKR', 7.29]);
});

test('정해 둔 위치는 일정과 함께 공유된다', () => {
  const trip = { id: 't', title: '온천', countries: ['일본'], cities: ['가상온천마을'], placePins: { 가상온천마을: [36.1, 138.2] }, days: [] };
  assert.deepEqual(T.TripTransfer.create(trip).trip.placePins, trip.placePins);
  assert.deepEqual(T.TripTransfer.planCopy(trip, { id: 'u', title: '다시', startDate: '' }).placePins, trip.placePins, '지난 여행을 본뜬 여행에도 남는다');
});
