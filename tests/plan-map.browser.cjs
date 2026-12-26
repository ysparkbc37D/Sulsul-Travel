/* 계획 탭 인터랙티브 지도 회귀 (v2.1.6, 계획 4단계). 합성 여행만 쓰고 외부 호출은 막는다. 조작은 실제 클릭으로 한다.
 * 1) 기본 지도·빠른 도시 칩·도시 카드·구글 지도 쿼리·전체 보기·navigateToInteractiveMap 도시 포커스.
 * 2) 공유 사본 HTML(도시명·커버 이모지·제목)은 칩·도시 카드·팝업에서 글자로만 보이고, 따옴표 포함 도시명(O'City)도 클릭된다.
 * 3) 전체 여행 궤적 토글: 다른 여행의 도시 칩 클릭 시 하단 카드가 갱신되고, 토글 해제·여행 전환 때 extraPolylines와 버튼 상태가 함께 초기화된다.
 * 4) 화면의 모든 data-on-* 이름이 등록되어 있고 페이지 오류가 없으며, 320px에서 가로로 넘치지 않는다. */
const { chromium } = require('./helpers/playwright.cjs');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, content) => {
    if (error) { res.writeHead(404).end(); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(content);
  });
});

const tripJapan = {
  id: 'pm-japan', title: '가상 일본 여정', startDate: '2031-04-01', durationDays: 2,
  countries: ['일본'], cities: ['도쿄', '교토'], revision: 0, currency: 'JPY',
  activeCurrencies: ['KRW', 'JPY'], budget: 0, journals: {}, activityRecords: {},
  momentEntries: [], checklist: [], expenses: [], exchanges: [],
  days: [
    { id: 'pmj-d1', dayNum: 1, date: '2031-04-01', title: '도쿄', city: '도쿄', spots: [{ id: 'pmj-s1', title: '시부야', time: '10:00', cat: 'tour' }] },
    { id: 'pmj-d2', dayNum: 2, date: '2031-04-02', title: '교토', city: '교토', spots: [] }
  ]
};
const tripSpain = {
  id: 'pm-spain', title: '가상 스페인 여정', startDate: '2031-05-01', durationDays: 2,
  countries: ['스페인'], cities: ['마드리드', '톨레도'], revision: 0, currency: 'EUR',
  activeCurrencies: ['KRW', 'EUR'], budget: 0, journals: {}, activityRecords: {},
  momentEntries: [], checklist: [], expenses: [], exchanges: [],
  days: [
    { id: 'pms-d1', dayNum: 1, date: '2031-05-01', title: '마드리드', city: '마드리드', spots: [] },
    { id: 'pms-d2', dayNum: 2, date: '2031-05-02', title: '톨레도', city: '톨레도', spots: [] }
  ]
};
const tripSharedXss = {
  id: 'pm-xss', title: '공유 사본 <b id="xsstitle">제목</b>', startDate: '2031-06-01', durationDays: 2,
  countries: ['일본'], cities: ['<b id="xsscity">가상도시</b>', "O'City"], coverEmoji: '<img id="xssemoji" src="x">',
  revision: 0, currency: 'JPY', activeCurrencies: ['KRW', 'JPY'], budget: 0,
  journals: {}, activityRecords: {}, momentEntries: [], checklist: [], expenses: [], exchanges: [],
  days: [
    { id: 'pmx-d1', dayNum: 1, date: '2031-06-01', title: '첫날', city: '<b id="xsscity">가상도시</b>', spots: [{ id: 'pmx-s1', title: '<b id="xssspot">가상 일정</b>', time: '10:00', cat: 'tour' }] }
  ],
  placePins: { '<b id="xsscity">가상도시</b>': [35.5, 138.5] }
};
// v2.8.8이 만든 페루 여행. 고른 도시 대신 안내 자료의 도시가 적혀 있다.
const tripPeru = {
  id: 'pm-peru', title: '가상 페루 여정', startDate: '2031-07-01', durationDays: 1, countries: ['페루'],
  cities: ['부에노스아이레스', '엘', '토레스', '산티아고', '아레키파', '쿠스코', '마추픽추', '리마', '밴쿠버', '페루'], revision: 0, currency: 'PEN',
  activeCurrencies: ['KRW', 'PEN'], budget: 0, journals: {}, activityRecords: {}, momentEntries: [], checklist: [], expenses: [], exchanges: [],
  days: [{ id: 'pmp-d1', dayNum: 1, date: '2031-07-01', title: '페루', city: '페루', subCity: '리마', spots: [] }]
};

const results = [];
async function check(name, run) {
  try { results.push({ name, passed: true, details: await run() }); }
  catch (error) { results.push({ name, passed: false, error: String(error.stack || error).slice(0, 1200) }); }
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  await context.addInitScript(seed => {
    if (!sessionStorage.getItem('pm-seeded')) {
      sessionStorage.setItem('pm-seeded', '1');
      localStorage.setItem('st_demo_choice_v1', 'started');
      localStorage.setItem('st_trips_v2', JSON.stringify(seed));
    }
  }, [tripJapan, tripSpain, tripSharedXss, tripPeru]);
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());

  const openMap = id => page.evaluate(id => {
    document.querySelectorAll('.sheet-container').forEach(e => { if (!e.classList.contains('sheet-closed')) closeModal(e.id, true); });
    openTripWorkspace(id);
    switchTab('plan');
    SulsulTravel.PlanBlocks.switchSubTab('map');
  }, id);

  try {
    await page.goto(origin + '/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.SulsulShell?.started);
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' });

    await check('거점 칩·도시 카드·구글 지도 쿼리·전체 보기·navigateToInteractiveMap 도시 포커스가 동작한다', async () => {
      await openMap('pm-spain');
      const pills = await page.$$eval('#map-quick-cities button', els => els.map(e => e.textContent.trim()));
      assert.equal(pills.length, 2);
      assert.match(pills[0], /마드리드/);
      assert.match(pills[1], /톨레도/);
      assert.equal(await page.textContent('#map-city-name'), '마드리드');

      await page.click('#map-quick-cities button:nth-child(2)');
      assert.equal(await page.textContent('#map-city-name'), '톨레도');
      const gmapHref = await page.getAttribute('#btn-google-maps-link', 'href');
      assert.match(decodeURIComponent(gmapHref), /톨레도.*스페인/);
      assert.deepEqual(await page.$$eval('#map-quick-cities button', els => els.map(e => e.getAttribute('aria-pressed'))), ['false', 'true']);

      await page.click('[data-on-click="planMap.resetView"]');
      await page.evaluate(() => navigateToInteractiveMap('마드리드'));
      await page.waitForTimeout(200);
      assert.equal(await page.textContent('#map-city-name'), '마드리드');
      return { pills, gmapHref };
    });

    await check('공유 사본 HTML은 칩·도시 카드·팝업에서 글자로만 보이고, 따옴표 포함 도시명도 클릭된다', async () => {
      await openMap('pm-xss');
      const single = await page.evaluate(() => {
        if (State.mapMarkers[0]) State.mapMarkers[0].openPopup();
        const rootEl = document.getElementById('subtab-view-map');
        return {
          xssElements: ['xsscity', 'xsstitle', 'xssemoji', 'xssspot'].filter(id => rootEl && rootEl.querySelector(`#${id}`)),
          pillText: document.getElementById('map-quick-cities')?.textContent || '',
          spotsText: document.getElementById('map-city-spots')?.textContent || '',
          popupText: document.querySelector('.leaflet-popup-content')?.textContent || ''
        };
      });
      assert.deepEqual(single.xssElements, []);
      assert.match(single.pillText, /<b id="xsscity">가상도시<\/b>/);
      assert.match(single.spotsText, /<b id="xssspot">가상 일정<\/b>/);
      assert.match(single.popupText, /<b id="xsscity">가상도시<\/b>/);

      await page.locator('#map-quick-cities button', { hasText: "O'City" }).click();
      assert.equal(await page.textContent('#map-city-name'), "O'City");
      return { pillText: single.pillText.trim() };
    });

    await check('전체 여행 궤적: 다른 여행 도시 칩 클릭, 팝업 escape, 토글 해제·여행 전환 시 레이어와 버튼 상태 정리', async () => {
      await openMap('pm-japan');
      assert.equal(await page.textContent('#map-city-name'), '도쿄');
      await page.click('#btn-toggle-all-trips-map');

      const onState = await page.evaluate(() => {
        const rootEl = document.getElementById('subtab-view-map');
        const xssInPopups = [];
        for (const m of State.mapMarkers) {
          m.openPopup();
          for (const id of ['xsscity', 'xsstitle', 'xssemoji']) if (rootEl && rootEl.querySelector(`#${id}`)) xssInPopups.push(id);
        }
        return {
          active: SulsulTravel.PlanMap.isAllTripsActive(),
          pressed: document.getElementById('btn-toggle-all-trips-map')?.getAttribute('aria-pressed'),
          label: document.getElementById('btn-toggle-all-trips-label')?.textContent.trim(),
          extraCount: (State.extraPolylines || []).length,
          extraOnMap: (State.extraPolylines || []).filter(p => State.map.hasLayer(p)).length,
          xssInPopups
        };
      });
      assert.equal(onState.active, true);
      assert.equal(onState.pressed, 'true');
      assert.equal(onState.label, '현재 여정만 보기');
      assert.ok(onState.extraCount >= 2 && onState.extraOnMap === onState.extraCount, '전체 여행 궤적 폴리라인 표시');
      assert.deepEqual(onState.xssInPopups, [], '전체 여행 팝업에도 HTML 요소가 생기지 않는다');

      // 다른 여행(스페인) 거점 칩 클릭 → 하단 카드가 마드리드로 갱신된다
      await page.locator('#map-quick-cities button', { hasText: '마드리드' }).first().click();
      assert.equal(await page.textContent('#map-city-name'), '마드리드');

      // 토글 해제 → extraPolylines가 지도와 상태에서 완전히 정리된다
      const prevPolylinesCheck = await page.evaluate(() => {
        window.__prevExtraPolylines = [...(State.extraPolylines || [])];
        return window.__prevExtraPolylines.length;
      });
      await page.click('#btn-toggle-all-trips-map');
      const offState = await page.evaluate(() => ({
        active: SulsulTravel.PlanMap.isAllTripsActive(),
        pressed: document.getElementById('btn-toggle-all-trips-map')?.getAttribute('aria-pressed'),
        label: document.getElementById('btn-toggle-all-trips-label')?.textContent.trim(),
        extraCount: (State.extraPolylines || []).length,
        leakedLayers: (window.__prevExtraPolylines || []).filter(p => State.map.hasLayer(p)).length
      }));
      assert.deepEqual(offState, { active: false, pressed: 'false', label: '전체 여행 궤적', extraCount: 0, leakedLayers: 0 });

      // 다시 토글 ON 후 다른 여행으로 전환 → 버튼 상태와 레이어가 자동 초기화된다
      await page.click('#btn-toggle-all-trips-map');
      await page.evaluate(() => { window.__prevExtraPolylines = [...(State.extraPolylines || [])]; });
      await openMap('pm-spain');
      const switchedState = await page.evaluate(() => ({
        active: SulsulTravel.PlanMap.isAllTripsActive(),
        pressed: document.getElementById('btn-toggle-all-trips-map')?.getAttribute('aria-pressed'),
        label: document.getElementById('btn-toggle-all-trips-label')?.textContent.trim(),
        extraCount: (State.extraPolylines || []).length,
        leakedLayers: (window.__prevExtraPolylines || []).filter(p => State.map.hasLayer(p)).length
      }));
      assert.deepEqual(switchedState, { active: false, pressed: 'false', label: '전체 여행 궤적', extraCount: 0, leakedLayers: 0 });
      return { prevPolylinesCheck, offState, switchedState };
    });

    // 지도에 실제로 선 핀과 보이는 범위
    const view = () => page.evaluate(() => {
      const map = State.map, box = map.getBounds(), center = map.getCenter();
      return { center: [center.lat, center.lng], zoom: map.getZoom(), pins: State.mapMarkers.map(m => [m.getLatLng().lat, m.getLatLng().lng]), all: State.mapMarkers.every(m => box.contains(m.getLatLng())),
        chips: [...document.querySelectorAll('#map-quick-cities button')].map(e => e.textContent.replace(/^\S+\s/, '').trim()), card: document.getElementById('map-city-name').textContent,
        flag: document.getElementById('map-city-flag').textContent, link: decodeURIComponent(document.getElementById('btn-google-maps-link').href).split('query=')[1] };
    });
    const close = (point, lat, lng, gap = 0.3) => assert.ok(Math.abs(point[0] - lat) < gap && Math.abs(point[1] - lng) < gap, `${point} ≠ ${lat},${lng}`);

    await check('여행 만들기로 만든 여행의 지도가 고른 도시를 보인다. 도시가 여럿이면 모두 들어온다', async () => {
      const create = async names => {
        await page.evaluate(() => { document.querySelectorAll('.sheet-container').forEach(e => { if (!e.classList.contains('sheet-closed')) closeModal(e.id, true); }); SulsulTravel.CreateTrip.open(); });
        for (const name of names) { await page.fill('#create-trip-search-input', name); await page.click('#create-trip-country-chips [data-on-click="destinations.pickCity"]'); }
        await page.fill('#create-trip-search-input', '');
        await page.click('#btn-submit-create-trip');
        await page.waitForFunction(() => document.getElementById('modal-create-trip').classList.contains('sheet-closed'));
        await page.waitForTimeout(60);
        const id = await page.evaluate(() => { switchView('workspace'); return State.activeTripId; });
        await openMap(id);
        return { ...await view(), cities: await page.evaluate(() => getActiveTrip().cities) };
      };
      const lanka = await create(['콜롬보']);
      assert.deepEqual([lanka.cities, lanka.chips, lanka.card, lanka.flag, lanka.link], [['콜롬보'], ['콜롬보'], '콜롬보', '🇱🇰', '콜롬보, 스리랑카']);
      close(lanka.center, 6.93, 79.86);
      const hokkaido = await create(['삿포로', '오타루', '하코다테']);
      assert.deepEqual([hokkaido.cities, hokkaido.chips], [['삿포로', '오타루', '하코다테'], ['삿포로', '오타루', '하코다테']], '나라 이름은 도시가 아니다');
      close(hokkaido.pins[0], 43.06, 141.35); close(hokkaido.pins[2], 41.77, 140.73);
      assert.equal(hokkaido.all, true, '세 도시가 모두 보인다');
      const peru = await create(['리마', '쿠스코']);
      assert.deepEqual([peru.cities, peru.chips], [['리마', '쿠스코'], ['리마', '쿠스코']], '안내 자료의 도시로 바꾸지 않는다');
      assert.equal(peru.all, true); close(peru.pins[1], -13.53, -71.97);
      return { lanka: lanka.center, hokkaido: hokkaido.zoom, peru: peru.zoom };
    });

    await check('v2.8.8에서 잘못 적힌 도시 목록은 여행의 나라에 있는 도시만 남는다', async () => {
      await openMap('pm-peru');
      const seen = await view();
      assert.deepEqual(seen.chips, ['아레키파', '쿠스코', '마추픽추', '리마']);
      assert.ok(seen.pins.every(([lat, lng]) => lat < 0 && lat > -19 && lng < -68 && lng > -82), '모두 페루 안이다');
      return seen.chips;
    });

    await check('자리를 모르는 도시에는 핀을 세우지 않는다. 지도를 눌러 위치를 정하고, 지우고, 다시 열어도 남는다', async () => {
      await page.evaluate(async () => commitTripsCommand(current => [{ id: 'pm-spa', title: '가상 온천', startDate: '2031-08-01', durationDays: 1, countries: ['일본'], cities: ['가상온천마을'], currency: 'JPY', activeCurrencies: ['KRW', 'JPY'], days: [{ id: 'spa-d1', dayNum: 1, date: '2031-08-01', title: '온천', city: '가상온천마을', spots: [{ id: 'spa-s1', title: '노천탕', time: '10:00', cat: 'tour' }] }], expenses: [], exchanges: [], journals: {}, momentEntries: [], checklist: [] }, ...current], {}));
      await openMap('pm-spa');
      const blank = await view(), text = id => page.evaluate(id => { const el = document.getElementById(id); return el.classList.contains('hidden') ? '' : el.textContent.trim(); }, id);
      assert.deepEqual([blank.pins, blank.chips, blank.link], [[], ['가상온천마을 · 위치 모름'], '가상온천마을, 일본']);
      assert.ok(blank.center[0] > 30 && blank.center[0] < 40 && blank.zoom <= 6, '나라 전체를 보인다');
      assert.match(await text('map-city-note'), /어디에 있는지 모릅니다/);
      assert.equal(await text('map-city-spots-title'), '이 도시에 넣은 일정');
      assert.match(await text('map-city-spots'), /노천탕/);
      const press = async (x, y) => { const box = await page.locator('#leaflet-route-map').boundingBox(); await page.mouse.click(box.x + x, box.y + y); };
      const pins = () => page.evaluate(() => getActiveTrip().placePins || {});
      await page.locator('#leaflet-route-map').scrollIntoViewIfNeeded(); await press(200, 60); await page.waitForTimeout(80);
      assert.deepEqual(await pins(), {}, '단추를 누르기 전에는 지도를 눌러도 정하지 않는다');
      await page.click('#btn-map-pick'); assert.equal(await page.isVisible('#map-pick-bar'), true);
      for (const button of ['#btn-map-pick', '[data-on-click="planMap.cancelPick"]']) assert.ok((await page.locator(button).boundingBox()).height >= 44, `${button} 누르는 자리`);
      await page.click('[data-on-click="planMap.cancelPick"]'); assert.equal(await page.isVisible('#map-pick-bar'), false);
      await press(200, 60); await page.waitForTimeout(80); assert.deepEqual(await pins(), {}, '취소하면 정하지 않는다');
      await page.click('#btn-map-pick'); await page.waitForTimeout(1500);
      const wanted = await page.evaluate(() => { const at = State.map.containerPointToLatLng([200, 90]); return [at.lat, at.lng]; });
      await press(200, 90); await page.waitForFunction(() => getActiveTrip().placePins?.['가상온천마을']);
      const saved = (await pins())['가상온천마을']; close(saved, ...wanted, 0.2);
      await page.waitForFunction(() => State.mapMarkers.length === 1);
      assert.equal(await text('btn-map-unpin'), '정한 위치 지우기');
      assert.match((await view()).link, /^-?\d+\.\d+,\d+\.\d+$/, '정한 자리로 구글 지도를 연다');
      await page.reload(); await page.waitForFunction(() => window.SulsulShell?.started);
      await openMap('pm-spa'); const again = await view(); close(again.pins[0], ...saved, 0.001); close(again.center, ...saved, 0.05);
      await page.click('#btn-map-unpin'); await page.waitForFunction(() => State.mapMarkers.length === 0);
      assert.deepEqual(await pins(), {});
      return { saved };
    });

    await check('지도를 키우는 동안 다른 여행을 열어도 그 여행의 자리로 간다', async () => {
      const place = await page.evaluate(async () => {
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        const go = id => { openTripWorkspace(id); switchTab('plan'); SulsulTravel.PlanBlocks.switchSubTab('map'); };
        const where = () => { const center = State.map.getCenter(); return [center.lat, center.lng, State.map.getZoom()].map(value => Math.round(value * 100) / 100); };
        go('pm-spain'); await wait(500);
        const want = where();
        go('pm-japan'); await wait(500);
        const before = where();
        // 확대가 막 움직이기 시작한 때에 옮긴다. Leaflet은 이때 온 이동 명령을 버린다.
        const moving = new Promise(resolve => State.map.once('zoomanim', resolve));
        document.querySelector('#leaflet-route-map .leaflet-control-zoom-in').click();
        await moving;
        go('pm-spain'); await wait(800);
        return { want, before, got: where() };
      });
      // 화면 한 칸(1px)만큼은 어긋날 수 있다.
      const near = other => other.every((value, index) => Math.abs(value - place.want[index]) < 0.05);
      assert.equal(near(place.before), false);
      assert.ok(near(place.got), JSON.stringify(place));
      return place;
    });

    await check('지도가 숨어 있는 동안 다시 그려도 제자리를 지킨다', async () => {
      await openMap('pm-spain');
      await page.evaluate(() => { switchTab('today'); State.activeTripId = 'pm-peru'; SulsulTravel.PlanMap.render(); });
      const hidden = await page.evaluate(() => { const size = State.map.getSize(), center = State.map.getCenter(); return { size: [size.x, size.y], center: [center.lat, center.lng], zoom: State.map.getZoom() }; });
      assert.deepEqual(hidden.size, [0, 0]); close(hidden.center, -14.23, -74.26);
      assert.ok(hidden.zoom >= 4 && hidden.zoom <= 8, `크기를 모른 채 끝까지 확대하지 않는다: ${hidden.zoom}`);
      await openMap('pm-peru'); assert.equal((await view()).all, true);
      return hidden;
    });

    await check('화면의 모든 data-on-* 이름이 등록되어 있고, 320px에서 가로로 넘치지 않는다', async () => {
      await page.setViewportSize({ width: 320, height: 740 });
      const names = new Map();
      for (const id of ['pm-japan', 'pm-spain', 'pm-xss']) {
        await openMap(id);
        for (const [name, ok] of await page.evaluate(() => [...document.querySelectorAll('[data-on-click],[data-on-change],[data-on-input]')].map(e => {
          const name = e.dataset.onClick || e.dataset.onChange || e.dataset.onInput;
          return [name, SulsulTravel.UiActions.has(name)];
        }))) names.set(name, ok);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${id} 320px single`);
        await page.click('#btn-toggle-all-trips-map');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${id} 320px all-trips`);
      }
      assert.deepEqual([...names].filter(([, ok]) => !ok), []);
      const mapActions = [...names.keys()].filter(name => /^planMap\./.test(name)).sort();
      assert.deepEqual(mapActions, ['planMap.cancelPick', 'planMap.focusCity', 'planMap.pickPlace', 'planMap.resetView', 'planMap.toggleAllTrips', 'planMap.unpin']);
      return mapActions;
    });

    await check('페이지 오류가 없다', async () => { assert.deepEqual(errors, []); return 'ok'; });
  } finally {
    await browser.close();
    server.close();
  }
  const passed = results.every(result => result.passed);
  console.log(JSON.stringify({ passed, checks: results.length, results }, null, 2));
  process.exitCode = passed ? 0 : 1;
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
