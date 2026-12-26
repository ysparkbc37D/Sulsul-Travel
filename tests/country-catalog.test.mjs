import test from 'node:test';
import assert from 'node:assert/strict';
import CountryCatalog from '../js/domain/country-catalog.js';
import '../js/domain/place-coords.js'; // 앱처럼 좌표 표의 지명도 함께 찾는다(v3.0.2)

const {
  TRAVEL_CONCEPTS,
  COUNTRY_DATABASE,
  resolveCanonicalCountry,
  resolvePlace,
  resolveCountryInfo,
  getCountryFlag,
  getCountryCurrency,
  normalizeTripDestinations
} = CountryCatalog;

test('CountryCatalog API와 TRAVEL_CONCEPTS는 고정이고 COUNTRY_DATABASE는 140개국 이상이며 확장 가능하다', () => {
  assert.equal(Object.isFrozen(CountryCatalog), true);
  assert.equal(Object.isFrozen(TRAVEL_CONCEPTS), true);
  assert.equal(Object.isFrozen(TRAVEL_CONCEPTS[0]), true);
  assert.ok(COUNTRY_DATABASE.length >= 140);
  assert.equal(Object.isFrozen(COUNTRY_DATABASE), false);
});

test('resolveCanonicalCountry는 국가명·별칭·코드·대표도시·복합지명을 표준 국가와 도시로 분리한다', () => {
  assert.equal(resolveCanonicalCountry('일본')?.canonicalName, '일본');
  assert.equal(resolveCanonicalCountry('일본')?.extractedCity, null);

  const yunnan = resolveCanonicalCountry('운남');
  assert.equal(yunnan?.canonicalName, '중국');
  assert.equal(yunnan?.extractedCity, '운남');

  assert.equal(resolveCanonicalCountry('JPY')?.canonicalName, '일본');
  assert.equal(resolveCanonicalCountry('ES')?.canonicalName, '스페인');

  const osaka = resolveCanonicalCountry('오사카');
  assert.equal(osaka?.canonicalName, '일본');
  assert.equal(osaka?.extractedCity, '오사카');

  const compound = resolveCanonicalCountry('스페인 바르셀로나');
  assert.equal(compound?.canonicalName, '스페인');
  assert.equal(compound?.extractedCity, '바르셀로나');
});

test('사용자 정의 국가명에 정규식 특수문자가 포함되어도 resolveCanonicalCountry가 예외를 던지지 않는다', () => {
  const custom = {
    name: '가상국(테스트+1)',
    code: 'XT',
    flag: '🏳️',
    currency: 'USD',
    currName: '달러',
    symbol: '$',
    region: 'east_asia',
    popularCities: [],
    aliases: []
  };
  COUNTRY_DATABASE.push(custom);
  try {
    const res = resolveCanonicalCountry('가상국(테스트+1) 남부');
    assert.equal(res?.canonicalName, '가상국(테스트+1)');
    assert.equal(res?.extractedCity, '남부');
  } finally {
    const idx = COUNTRY_DATABASE.indexOf(custom);
    if (idx >= 0) COUNTRY_DATABASE.splice(idx, 1);
  }
});

test('resolveCountryInfo·getCountryFlag·getCountryCurrency는 미지 입력에 안전한 기본값을 돌려준다', () => {
  assert.equal(resolveCountryInfo('바르셀로나')?.code, 'ES');
  assert.equal(getCountryFlag('일본'), '🇯🇵');
  assert.equal(getCountryFlag('미지의행성'), '🌎');
  assert.equal(getCountryCurrency('스위스'), 'CHF');
  assert.equal(getCountryCurrency('미지의행성'), 'KRW');
});

test('normalizeTripDestinations는 복합 지명 분리·도시 역추적·제목 감지와 멱등성을 지킨다', () => {
  const trip = {
    title: '여름 스페인 투어',
    countries: ['스페인 바르셀로나', '리장'],
    cities: ['마드리드'],
    days: [{ city: '세비야' }]
  };
  assert.equal(normalizeTripDestinations(trip), true);
  assert.deepEqual(trip.countries, ['스페인', '중국']);
  assert.deepEqual(trip.cities, ['마드리드', '바르셀로나', '리장', '세비야']);
  // 이미 정규화된 여행에 다시 실행하면 false
  assert.equal(normalizeTripDestinations(trip), false);

  const fromTitle = { title: '도쿄 미식 주말', countries: [], cities: [], days: [] };
  assert.equal(normalizeTripDestinations(fromTitle), true);
  assert.deepEqual(fromTitle.countries, ['일본']);
  assert.deepEqual(fromTitle.cities, ['도쿄']);
});

test('도시로 찾으면 나라와 함께 돌려주고 다른 표기도 대표 이름으로 찾는다(v2.8.8)', () => {
  const names = query => CountryCatalog.searchCities(query).map(hit => `${hit.city}·${hit.country.name}${hit.exact ? '!' : ''}`);
  assert.deepEqual(names('오사카'), ['오사카·일본!']);
  assert.deepEqual(names('타이페이'), ['타이베이·대만!']);
  assert.deepEqual(names('쓰시마'), ['대마도·일본!']);
  assert.deepEqual(names('LA').slice(0, 1), ['로스앤젤레스·미국!']);
  assert.equal(names('구마')[0], '구마모토·일본', '앞이 같으면 찾되 딱 맞는 것은 아니다');
  for (const city of ['구마모토', '오타루', '시즈오카', '통영', '거제', '울릉도', '남해', '포항', '백두산']) assert.ok(names(city)[0]?.endsWith('!'), city);
  assert.deepEqual(CountryCatalog.searchCities(' '), []);
  assert.equal(resolveCanonicalCountry('냐짱').extractedCity, '나트랑');
  assert.equal(resolveCanonicalCountry('싱가폴').country.code, 'SG');
  assert.equal(resolveCanonicalCountry('인천 → 방콕').country.code, 'TH', '떠나는 공항을 여행지로 읽지 않는다');
});

test('목록에 없는 나라는 통화를 짐작하지 않는다(v2.8.8)', () => {
  const country = CountryCatalog.customCountry('어느섬');
  try {
    assert.equal(country.currency, '');
    assert.equal(getCountryCurrency('어느섬'), 'KRW');
  } finally { COUNTRY_DATABASE.splice(COUNTRY_DATABASE.indexOf(country), 1); }
});

test('목록에 없는 나라를 이름 속의 짧은 도시 이름으로 다른 나라라고 읽지 않는다 (v3.0.1)', () => {
  // 아프가니스탄 속 '니스'가 프랑스로, 베네수엘라 속 '엘라'가 스리랑카로 읽혀 SOS에 다른 나라의 긴급번호가 나왔다.
  for (const name of ['아프가니스탄', '베네수엘라', '레소토', '에리트레아', '모잠비크', '투르크메니스탄', '트리니다드토바고', '팔레스타인', '서사하라', '콩고 공화국', '바스크', '우리나라']) assert.equal(resolveCanonicalCountry(name), null, name);
  // 낱말의 앞이나 따로 적은 짧은 이름, 세 글자 이상의 이름은 지금처럼 찾는다.
  for (const [text, code, city] of [['파리 근교', 'FR', '파리'], ['니스·칸', 'FR', '니스'], ['전주한옥마을', 'KR', '전주'], ['강릉시', 'KR', '강릉'], ['교토역', 'JP', '교토'], ['오사카성', 'JP', '오사카'], ['인천 → 방콕', 'TH', '방콕'], ['레', 'IN', '레']]) {
    const found = resolveCanonicalCountry(text);
    assert.deepEqual([found?.country.code, found?.extractedCity], [code, city], text);
  }
});

// ── 글에서 나라와 도시 찾기 (v3.0.2) ──
const read = text => resolveCanonicalCountry(text)?.country.code || '-';
const fromTitle = title => { const trip = { title, countries: [], cities: [], days: [] }; normalizeTripDestinations(trip); return [trip.countries.join(), trip.cities.join()]; };

test('보통말을 지명으로 읽지 않는다. 이 답으로 SOS의 긴급번호가 정해진다 (v3.0.2)', () => {
  for (const text of ['우리 나라 한바퀴', '우리 나라 여행', '따뜻한 나라로', '나라별 음식 여행', '리마인드 웨딩', '사파리투어', '페스티벌 여행', '발리우드 댄스', '파리바게뜨 본점', '로마네콩티 투어', '오만 가지 맛', '어디 가나 좋은 여행',
    '일본어 연수', '인도어 클라이밍', '중국집 투어', '대만족 여행', '세부 일정 짜기', '세부 확인', '지난 여행', '하이파이브', '다리 건너기', '우리집 마당 캠핑', '캔디 공장 견학', '재미 삼아 떠난 여행', '쁘띠프랑스 가평', '엄마랑 여행']) assert.equal(read(text), '-', text);
});

test('이름이 겹쳐도 옳은 나라로 읽는다 (v3.0.2)', () => {
  for (const [text, code] of [['마운트쿡', 'NZ'], ['다카마츠', 'JP'], ['다카야마', 'JP'], ['가나자와 여행', 'JP'], ['파리디즈니랜드', 'FR'], ['도쿄디즈니랜드', 'JP'], ['뉴욕 센트럴파크', 'US'], ['남해 독일마을', 'KR'], ['동양의 나폴리 통영', 'KR'],
    ['부산 출발 오사카', 'JP'], ['서울 → 도쿄', 'JP'], ['인천공항 → 간사이공항', 'JP'], ['내몽골 초원', 'CN'], ['터키 여행', 'TR'], ['한국 일주', 'KR'], ['보라카이 아일랜드 호핑', 'PH']]) assert.equal(read(text), code, text);
  // 고장 이름과 좌표 표에만 있는 이름도 안다.
  for (const [text, code] of [['홋카이도 여행', 'JP'], ['가을 규슈 렌트카', 'JP'], ['스코틀랜드 하이랜드', 'GB'], ['융프라우', 'CH'], ['산티아고 순례길 800km', 'ES'], ['강원도 한달살기', 'KR'], ['부모님과 안동 여행', 'KR'], ['엄마와 세부', 'PH'], ['세부 막탄 리조트', 'PH']]) assert.equal(read(text), code, text);
});

test('여러 나라에 있는 이름은 그 여행의 나라로만 정한다 (v3.0.2)', () => {
  const own = name => [resolveCountryInfo(name)];
  for (const name of ['사하라', '디즈니랜드', '차이나타운', '빅토리아', '산티아고', '그라나다', '이과수', '나이아가라', '청도']) assert.equal(read(name), '-', name);
  for (const [name, country] of [['산티아고', '칠레'], ['산티아고', '스페인'], ['그라나다', '니카라과'], ['이과수', '브라질'], ['청도', '중국'], ['청도', '대한민국'], ['이란', '대만']]) assert.equal(resolvePlace(name, own(country))?.canonicalName, country, `${country} ${name}`);
  assert.equal(resolvePlace('사하라', own('모로코')), null, '모르면 부르는 쪽이 여행의 나라로 둔다');
  const both = [...own('브라질'), ...own('아르헨티나')], first = countries => { const found = resolvePlace('이과수', countries); return [found.canonicalName, found.shared]; };
  assert.deepEqual([first(both), first([...both].reverse()), first(own('브라질'))], [['브라질', true], ['아르헨티나', true], ['브라질', false]], '여행에 적힌 순서로 고르고, 걸쳐 있다고 알린다');
  assert.equal(resolvePlace('리스본', own('스페인')).canonicalName, '포르투갈');
  assert.equal(read('리비아 트리폴리'), '-', '목록에 없는 나라가 함께 적혀 있으면 도시만 보고 정하지 않는다');
});

test('이란은 나라로 읽고, 대만 여행 안에서만 도시로 읽는다 (v3.0.2)', () => {
  for (const text of ['이란', '이란 여행', '이란 테헤란']) assert.equal(read(text), '-', text);
  assert.ok(CountryCatalog.isUnlisted('이란') && CountryCatalog.isUnlisted('콩고 공화국') && !CountryCatalog.isUnlisted('대만'));
  assert.deepEqual([read('대만 이란'), read('타이베이 이란 여행')], ['TW', 'TW']);
  // 앱을 켤 때마다 여행을 훑는다. v3.0.1까지는 저장된 나라가 '이란'에서 '대만'으로 바뀌었다.
  const kept = (countries, cities) => { const trip = { title: '가상', countries, cities, days: [] }; normalizeTripDestinations(trip); return [trip.countries, trip.cities]; };
  assert.deepEqual(kept(['이란'], ['테헤란']), [['이란'], ['테헤란']]);
  assert.deepEqual(kept(['튀르키예', '이란'], ['이스탄불', '이란']), [['튀르키예', '이란'], ['이스탄불', '이란']]);
  assert.deepEqual(kept(['대만', '이란'], ['타이베이']), [['대만'], ['타이베이', '이란']]);
});

test('여행 이름에 적힌 나라를 모두 담고, 도시는 아는 이름만 담는다 (v3.0.2)', () => {
  // v3.0.1까지는 나라 이름을 뺀 나머지 글이 도시가 되어 '일본 여행'에 '여행'이라는 도시가 생겼다.
  assert.deepEqual(fromTitle('일본 여행 3박4일'), ['일본', '']);
  assert.deepEqual(fromTitle('스페인 포르투갈 일주'), ['스페인,포르투갈', '']);
  assert.deepEqual(fromTitle('비엔나 프라하 부다페스트'), ['오스트리아,체코,헝가리', '비엔나,프라하,부다페스트']);
  assert.deepEqual(fromTitle('오사카 교토 나라 3박4일'), ['일본', '오사카,교토,나라']);
  assert.deepEqual(fromTitle('서울 → 도쿄'), ['일본', '도쿄']);
  assert.deepEqual(fromTitle('우리 나라 한바퀴'), ['', '']);
});

test('좌표 표에만 있는 이름도 여행지 찾기에 나라와 함께 나온다 (v3.0.2)', () => {
  const names = query => CountryCatalog.searchCities(query).map(hit => `${hit.city}·${hit.country.name}${hit.exact ? '!' : ''}`);
  assert.deepEqual(names('융프라우'), ['융프라우·스위스!']); assert.deepEqual(names('다카마츠'), ['다카마쓰·일본!']); assert.deepEqual(names('북해도'), ['홋카이도·일본!']);
  assert.deepEqual(names('나이아가라').sort(), ['나이아가라·미국!', '나이아가라·캐나다!']);
  assert.equal(names('하')[0], '하코네·일본', '여행 만들기에서 고르는 도시를 먼저 보인다');
});
