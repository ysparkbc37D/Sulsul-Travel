// 그날의 나라와 그 나라의 말(v2.9.9). v2.9.8까지는 모르는 나라가 모두 스페인어로 열렸다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
for (const file of ['country-catalog', 'place-coords', 'trip-cities', 'phrasebook']) require(`../js/domain/${file}.js`);
const T = globalThis.SulsulTravel, { TripCities, Phrasebook } = T;
const trip = (countries, cities) => ({ countries, days: cities.map(city => ({ city })) });
const at = (countries, cities, index = 0) => { const { country, city, basis } = TripCities.stay(trip(countries, cities), index); return [country?.code, city, basis]; };
const lang = (countries, cities, index = 0) => Phrasebook.choose(trip(countries, cities), index).lang;

test('그날의 나라: 도시로 정하고, 떠나고 돌아오는 우리나라 날은 가까운 여행지로 본다', () => {
  assert.deepEqual(at(['일본'], ['도쿄']), ['JP', '도쿄', 'day']);
  assert.deepEqual(at(['일본'], ['인천', '도쿄']), ['JP', '도쿄', 'next']);
  assert.deepEqual(at(['대한민국', '일본'], ['도쿄', '서울'], 1), ['JP', '도쿄', 'past']);
  assert.deepEqual(at(['스위스', '프랑스', '이탈리아'], ['제네바', '파리', '로마'], 2), ['IT', '로마', 'day']);
  assert.deepEqual(at(['프랑스', '스위스'], ['프랑스', '스위스'], 1), ['CH', '', 'day'], '나라 이름만 적힌 날은 도시를 지어내지 않는다');
  assert.deepEqual(at(['대한민국'], ['제주']), ['KR', '', 'home']);
  assert.deepEqual(at([], []), [undefined, '', 'unknown']);
  assert.deepEqual(at(['스페인'], ['리스본']), ['ES', '', 'trip'], '여행지에 없는 나라의 도시로 짐작하지 않는다');
});

test('두 나라에 이름이 있는 도시는 이 여행의 나라로 본다', () => {
  const shared = T.CountryCatalog.COUNTRY_DATABASE.flatMap(country => country.popularCities.map(city => [city, country])).filter(([city], index, all) => all.findIndex(other => other[0] === city) !== index);
  assert.ok(shared.length > 0);
  for (const [city, country] of shared) assert.equal(TripCities.countryOfDay(trip([country.name], [city]), 0).code, country.code, city);
});

test('abroad는 우리나라를 빼고 한 번씩만 준다', () => {
  assert.deepEqual(TripCities.abroad(trip(['대한민국', '일본'], ['인천', '도쿄', '오사카'])).map(country => country.code), ['JP']);
  assert.deepEqual(TripCities.abroad(trip([], ['방콕', '다낭'])).map(country => country.code), ['TH', 'VN']);
  assert.deepEqual(TripCities.abroad(null), []);
});

test('나라와 도시로 말을 고르고, 스페인어를 기본값으로 쓰지 않는다', () => {
  const expected = [[['이탈리아'], '로마', 'it'], [['독일'], '베를린', 'de'], [['오스트리아'], '빈', 'de'], [['브라질'], '상파울루', 'pt-BR'], [['포르투갈'], '리스본', 'pt'], [['튀르키예'], '이스탄불', 'tr'], [['인도네시아'], '발리', 'id'], [['중국'], '상하이', 'zh'], [['대만'], '타이베이', 'zh-TW'], [['홍콩'], '홍콩', 'zh-TW'], [['페루'], '리마', 'es'], [['캐나다'], '퀘벡', 'fr'], [['캐나다'], '밴쿠버', 'en'], [['스위스'], '취리히', 'de'], [['스위스'], '제네바', 'fr'], [['벨기에'], '브뤼셀', 'fr'], [['벨기에'], '브뤼허', 'en']];
  for (const [countries, city, code] of expected) assert.equal(lang(countries, [city]), code, city);
  for (const country of ['대한민국', '이집트', '네팔', '폴란드', '몽골']) assert.equal(lang([country], ['']), 'en', country);
});

test('우리에게 없는 말은 없다고 적고, 그 말을 쓴다고 하지 않는다', () => {
  const egypt = Phrasebook.choose(trip(['이집트'], ['카이로']), 0);
  assert.match(egypt.note, /이집트 카이로에서 쓰는 말은 아직 준비하지 못해 영어를/);
  assert.match(Phrasebook.choose(trip(['대한민국'], ['제주']), 0).note, /국내 여행/);
  assert.match(Phrasebook.choose(trip(['일본'], ['인천', '도쿄']), 0).note, /다음에 가는 일본 도쿄/);
  assert.match(Phrasebook.choose(trip(['홍콩'], ['홍콩']), 0).note, /^홍콩 기준 .*광둥어/);
  assert.deepEqual(Phrasebook.choose(trip(['스위스', '이탈리아'], ['제네바', '로마']), 0).langs, ['fr', 'de', 'it', 'en']);
  for (const country of T.CountryCatalog.COUNTRY_DATABASE) {
    const found = Phrasebook.forCountry(country.code);
    assert.ok(Phrasebook.has(found.lang), country.name);
    if (found.missing) assert.equal(found.lang, 'en', country.name);
  }
});

test('모든 말이 같은 상황을 빠짐없이 갖고, 글자가 그 말의 글자다', () => {
  const ids = Object.keys(Phrasebook.MEANINGS), SCRIPT = { ja: /[぀-ヿ]/, zh: /[一-鿿]/, 'zh-TW': /[一-鿿]/, th: /[฀-๿]/ };
  for (const code of Object.keys(Phrasebook.LANGS)) {
    const cards = Phrasebook.cards(code);
    assert.deepEqual(cards.map(card => card.id), ids, code);
    for (const card of cards) {
      assert.ok(card.phrase && card.read && card.meaning, `${code} ${card.id}`);
      assert.doesNotMatch(card.phrase, /[가-힣]/, `${code} ${card.id}`);
      assert.match(card.read, /^[가-힣 .,!?/-]+$/, `${code} ${card.id} 읽는 법은 한글로`);
      if (SCRIPT[code]) assert.match(card.phrase, SCRIPT[code], `${code} ${card.id}`);
    }
    assert.equal(new Set(cards.map(card => card.phrase)).size, ids.length, `${code} 같은 문장이 두 번`);
    assert.ok(Phrasebook.taxi(code).phrase && Phrasebook.taxi(code).name === Phrasebook.LANGS[code].label, code);
  }
  const phrases = code => Phrasebook.cards(code).map(card => card.phrase);
  assert.ok(phrases('zh').join('').includes('谢') && !phrases('zh-TW').join('').includes('谢'), '번체 칸에 간체를 쓰지 않는다');
  assert.notEqual(phrases('pt')[8], phrases('pt-BR')[8], '화장실은 포르투갈과 브라질이 다르다');
  assert.equal(Phrasebook.taxi('ko').name, '한국어');
  assert.equal(Phrasebook.taxi('xx').name, '영어', '모르는 말을 현지어라고 하지 않는다');
});

test('소리로 읽을 때는 고르라고 둘을 적은 곳을 걷는다', () => {
  assert.deepEqual(Phrasebook.speech('th', 'ขอบคุณครับ/ค่ะ'), { text: 'ขอบคุณ', voice: 'th-TH' });
  assert.deepEqual(Phrasebook.speech('pt', 'Obrigado! / Obrigada!'), { text: 'Obrigado!, Obrigada!', voice: 'pt-PT' });
  for (const code of Object.keys(Phrasebook.LANGS)) for (const card of Phrasebook.cards(code)) assert.doesNotMatch(Phrasebook.speech(code, card.phrase).text, /\//, `${code} ${card.id}`);
});
