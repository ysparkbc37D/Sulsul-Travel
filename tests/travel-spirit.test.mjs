// 여행정령(v2.9.1): 그림과 아이콘은 표에 있는 이름만 그리고, 쓰는 그림은 모두 배포·오프라인 목록에 있어야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const context = vm.createContext({ escapeHtml: value => String(value ?? '').replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`) });
context.globalThis = context;
for (const file of ['js/domain/travel-places.js', 'js/domain/travel-essays.js', 'js/domain/saved-marks.js', 'js/domain/transit-kind.js', 'js/presentation/travel-spirit.js']) vm.runInContext(read(file), context);
const spirit = context.SulsulTravel.TravelSpirit, saved = context.SulsulTravel.SavedMarks;

test('모르는 이름과 물려받은 속성 이름은 아무것도 그리지 않는다', () => {
  for (const name of ['', 'nope', 'constructor', '__proto__', '"><script>', undefined, null]) {
    assert.equal(spirit.iconHtml(name), '');
    assert.equal(spirit.poseHtml(name), '');
  }
  assert.equal(spirit.tagIconHtml('없는 종류'), spirit.iconHtml('tag'));
  assert.equal(spirit.visibilityIconHtml('toString'), spirit.iconHtml('lock'));
});

test('아이콘은 읽어 주지 않는 선 그림이고 길마다 올바른 글자만 쓴다', () => {
  assert.ok(spirit.icons.length >= 30);
  for (const name of spirit.icons) {
    const html = spirit.iconHtml(name);
    assert.match(html, /^<svg class="spirit-icon" viewBox="0 0 24 24" aria-hidden="true"[^>]*><path d="[MmLlHhVvCcSsQqTtAaZz0-9 .-]+"\/><\/svg>$/, name);
  }
});

test('방문 지도의 종류와 에세이 표시마다 자기 아이콘이 있다', () => {
  const tags = context.SulsulTravel.TravelPlaces.PLACE_TAGS.map(tag => spirit.tagIconHtml(tag.id));
  assert.equal(new Set(tags).size, tags.length);
  assert.ok(!tags.includes(spirit.iconHtml('tag')));
  const marks = Object.keys(context.SulsulTravel.TravelEssays.VISIBILITY_MODES).map(id => spirit.visibilityIconHtml(id));
  assert.equal(new Set(marks).size, 3);
});

test('포즈와 첫 화면이 쓰는 그림은 파일로 있고 서비스워커 목록에도 있다', () => {
  const worker = read('sw.js');
  const used = new Set(spirit.poses.map(name => spirit.poseHtml(name).match(/src="([^"]+)"/)[1]));
  for (const file of ['index.html', 'css/travel-spirit.css']) for (const [found] of read(file).matchAll(/icons\/spirit\/[a-z]+\.webp/g)) used.add(found);
  assert.equal(used.size, 6);
  let bytes = 0;
  for (const file of used) {
    assert.ok(worker.includes(`'./${file}'`), file);
    bytes += fs.statSync(path.join(root, file)).size;
  }
  assert.ok(bytes < 200_000, `그림 여섯 장 ${bytes}바이트`);
  assert.ok(!worker.includes('sulsul_bear_mascot.png'), '쓰지 않는 602KB 그림은 받지 않는다');
});

test('첫 화면의 강조 단추는 하나이고, 스타일이 없는 이름을 쓰지 않는다', () => {
  const html = read('index.html');
  const hero = html.slice(html.indexOf('id="demo-onboarding-offer"'), html.indexOf('</section>', html.indexOf('id="demo-onboarding-offer"')));
  assert.equal((hero.match(/companion-primary/g) || []).length, 1);
  assert.match(hero, /createTrip\.dismissDemoAndOpen" class="[^"]*companion-primary/);
  assert.ok(!html.includes('companion-button-primary'));
  assert.doesNotMatch(hero, /\p{Extended_Pictographic}/u);
});

// ---- v2.9.2: 남은 화면의 이모지도 선 아이콘으로 / v3.0.1: 화면 코드에는 이모지를 적지 않고, 저장된 표시만 표(saved-marks.js)에서 이름을 찾는다 ----
const COLOR_EMOJI = /(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
const FLAG = /[\u{1F1E6}-\u{1F1FF}]/u;
const emojiIn = text => (text.match(COLOR_EMOJI) || []).filter(mark => !FLAG.test(mark));
const comment = /^\s*(?:\/\/|\*|\/\*|<!--)/;

test('저장된 표시는 모두 아이콘이 있고, 모르는 이모지와 국기는 그대로 둔다', () => {
  assert.ok(saved.marks.length >= 100);
  for (const mark of saved.marks) assert.match(spirit.markIconHtml(mark), /^<svg /, mark);
  assert.equal(spirit.markIconHtml('⚠️'), spirit.iconHtml('alert'));
  assert.equal(spirit.markIconHtml('⚠'), spirit.iconHtml('alert'));
  for (const kept of ['🇯🇵', '🇪🇺', '🦖', '😊']) {
    assert.equal(spirit.markIconHtml(kept), '', kept);
    assert.equal(spirit.emblemHtml(kept), kept);
    assert.equal(spirit.labelHtml(`${kept} 여행`), `${kept} 여행`);
  }
  assert.equal(spirit.emblemHtml('', 'globe'), spirit.iconHtml('globe'));
  assert.equal(spirit.emblemHtml(undefined), spirit.iconHtml('pin'));
  assert.equal(spirit.emblemHtml('✈️', 'globe'), spirit.iconHtml('plane'));
});

test('이름표는 맨 앞의 표시만 바꾸고 글은 이스케이프한다', () => {
  assert.equal(spirit.labelHtml('📄 서류'), `${spirit.iconHtml('doc')} 서류`);
  assert.equal(spirit.labelHtml('👨‍👩‍👧 가족여행'), `${spirit.iconHtml('people')} 가족여행`);
  assert.equal(spirit.labelHtml('서류 📄'), '서류 📄');
  assert.equal(spirit.labelHtml(null), '');
  assert.ok(!spirit.labelHtml('⚠️ <img src=x onerror=alert(1)>').includes('<img'));
  assert.ok(!spirit.emblemHtml('<img src=x>').includes('<img'));
  assert.equal(JSON.stringify(saved.split('✅ 저장했습니다.')), JSON.stringify({ name: 'check', text: '저장했습니다.' }));
  assert.equal(JSON.stringify(saved.split('123 원')), JSON.stringify({ name: '', text: '123 원' }));
});

test('일정 아이콘은 저장된 표시를 먼저 보고, 모르면 종류로 고른다', () => {
  const same = (spot, name) => assert.equal(spirit.spotIconHtml(spot), spirit.iconHtml(name), JSON.stringify(spot));
  same({ typeIcon: '🚄', cat: 'tour' }, 'train');
  same({ typeIcon: '🍲' }, 'food');
  same({ typeIcon: '💳', cat: 'lodging' }, 'bed');
  // '이동/교통'은 비행기만이 아니다(v3.0.0). 적힌 글 → 저장된 탈것 → 공항 → 차 순서로 고른다.
  same({ typeIcon: '🚕', cat: 'flight' }, 'car');
  same({ typeIcon: '🚕', cat: 'flight', title: '강릉행 KTX' }, 'train');
  same({ typeIcon: '🚕', cat: 'flight', title: '인천 → 파리' }, 'plane');
  same({ typeIcon: '🚕', cat: 'flight', title: '공항 도착' }, 'plane');
  same({ typeIcon: '🚌', cat: 'flight', title: '남쪽으로 이동' }, 'bus');
  same({ typeIcon: '🦖', cat: 'shopping' }, 'bag');
  same({}, 'pin');
  same(undefined, 'pin');
});

test('새 일정에 저장하는 표시는 종류마다 정해져 있고, 모르는 종류도 아이콘으로 보인다', () => {
  // 예전 버전과 공유 사본도 읽는 값이라 바꾸지 않는다.
  const kept = { meal: '🍽️', lodging: '🏨', flight: '🚕', transport: '🚕', rental: '🚗', tour: '🎟️', shopping: '🛍️', etc: '📦' };
  for (const [cat, mark] of Object.entries(kept)) assert.equal(saved.forCategory(cat), mark, cat);
  for (const cat of [...Object.keys(kept), '없는 종류', 'constructor', undefined]) assert.match(spirit.markIconHtml(saved.forCategory(cat)), /^<svg /, String(cat));
});

test('지출 종류 열 가지는 서로 다른 아이콘이다', () => {
  const icons = ['meal', 'snack', 'drink', 'beverage', 'lodging', 'transport', 'rental', 'tour', 'shopping', 'etc'].map(key => spirit.catIconHtml(key));
  assert.equal(new Set(icons).size, 10);
  assert.ok(!icons.includes(spirit.catIconHtml('없는 종류')));
  assert.equal(spirit.catIconHtml('constructor'), spirit.iconHtml('card'));
});

test('마크업과 화면 코드에는 이모지가 없고(국기만 예외), 적은 아이콘 이름은 모두 있다', () => {
  const page = read('index.html').split('\n').filter(line => !comment.test(line)).join('\n').replace(/<!--[\s\S]*?-->/g, '');
  assert.deepEqual(emojiIn(page), []);
  const names = new Set([...page.matchAll(/data-spirit-icon="([^"]*)"/g)].map(match => match[1]));
  assert.ok(names.size >= 20);
  for (const name of names) assert.ok(spirit.icons.includes(name), `index.html의 ${name}`);
  for (const folder of ['js/presentation', 'js/app']) for (const file of fs.readdirSync(path.join(root, folder)).filter(name => name.endsWith('.js'))) {
    const code = read(`${folder}/${file}`);
    for (const [, name] of code.matchAll(/\biconHtml\('([^']*)'\)/g)) assert.ok(spirit.icons.includes(name), `${file}의 ${name}`);
    for (const line of code.split('\n').filter(line => !comment.test(line))) assert.deepEqual(emojiIn(line), [], `${file}: 이모지 대신 아이콘 이름을 쓴다 — ${line.trim().slice(0, 80)}`);
  }
});
