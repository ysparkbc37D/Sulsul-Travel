// 여행정령(v2.9.1): 그림과 아이콘은 표에 있는 이름만 그리고, 쓰는 그림은 모두 배포·오프라인 목록에 있어야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const context = vm.createContext({});
context.globalThis = context;
for (const file of ['js/domain/travel-places.js', 'js/domain/travel-essays.js', 'js/presentation/travel-spirit.js']) vm.runInContext(read(file), context);
const spirit = context.SulsulTravel.TravelSpirit;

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
