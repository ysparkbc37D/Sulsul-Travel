/* 새 여행 만들기 모달·전 세계 국가/도시 선택기·거점 일자 배분·제출 분리 검증 (v2.2.4, 계획 4단계 15차).
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/create-trip.browser.cjs */
const { chromium } = require('./helpers/playwright.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const root = path.resolve(__dirname, '..');
const mime = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, content) => {
    if (error) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', (mime[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8');
    res.end(content);
  });
});

async function openPage(browser, origin, { timezoneId = 'Asia/Seoul', viewport = { width: 390, height: 844 } } = {}) {
  const context = await browser.newContext({ viewport, timezoneId, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  const dialogs = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', async d => { dialogs.push(d.message()); await d.accept(); });
  await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await page.addInitScript(() => {
    localStorage.setItem('st_demo_choice_v1', 'dismissed');
  });
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.SulsulTravel?.CreateTrip?.open && document.getElementById('header-btn-create-trip')));
  return { context, page, errors, dialogs };
}

const planStart = page => page.evaluate(() => ({
  value: document.querySelector('input[name="trip-form-plan"]:checked')?.value,
  aiDisabled: document.getElementById('trip-form-plan-ai').disabled
}));

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined
  });
  const results = [];

  try {
    // 1. UI 위임·권역 필터·검색 따옴표 XSS 차단·소도시 Enter 추가·시간 프리셋·컨셉 칩·320px 오버플로
    {
      const { context, page, errors } = await openPage(browser, origin);
      try {
        await page.click('#header-btn-create-trip');
        await page.waitForSelector('#modal-create-trip:not(.sheet-closed)');

        // data-on-* 동작 등록 확인
        const unregistered = await page.evaluate(() => {
          const known = new Set(window.SulsulTravel.UiActions.names());
          const modal = document.getElementById('modal-create-trip');
          const missing = [];
          for (const attr of ['data-on-click', 'data-on-change', 'data-on-input']) {
            for (const el of modal.querySelectorAll(`[${attr}]`)) {
              const name = el.getAttribute(attr);
              if (name && !known.has(name)) missing.push(`${attr}=${name}`);
            }
          }
          return missing;
        });
        assert.deepEqual(unregistered, [], 'all modal actions must be registered');

        // 권역 필터 aria-pressed 및 잘못된 키 폴백
        assert.equal(await page.getAttribute('#tab-reg-all', 'aria-pressed'), 'true');
        await page.click('#tab-reg-europe');
        assert.equal(await page.getAttribute('#tab-reg-europe', 'aria-pressed'), 'true');
        assert.equal(await page.getAttribute('#tab-reg-all', 'aria-pressed'), 'false');
        await page.evaluate(() => window.SulsulTravel.CreateTrip.setRegionFilter('invalid_region_xyz'));
        assert.equal(await page.getAttribute('#tab-reg-all', 'aria-pressed'), 'true');

        // 검색창 따옴표 XSS 페이로드 차단 + 안전한 직접 추가
        const payload = "x');window.__pwn=1;//";
        await page.fill('#create-trip-search-input', payload);
        await page.click('#create-trip-country-chips [data-on-click="destinations.askCountry"]');
        await page.click('#create-trip-country-chips [data-on-click="destinations.addCustomCountry"]');
        const xssState = await page.evaluate(() => ({
          pwn: window.__pwn || 0,
          countriesVal: document.getElementById('trip-form-countries')?.value || '',
          selectedCount: window.SulsulTravel.State.createTripSelectedCountries.length
        }));
        assert.equal(xssState.pwn, 0, 'quoted search payload must never execute JS');
        assert.equal(xssState.selectedCount, 1);
        assert.ok(xssState.countriesVal.includes("x');window.__pwn=1;//"));

        // 커스텀 국가 제외 및 검색어 지우기 후 일본 선택 + 통화 자동 동기화 + 시차 배너
        await page.click('#create-trip-selected-destinations-board [data-on-click="destinations.toggleCountry"]');
        assert.equal(await page.evaluate(() => window.SulsulTravel.State.createTripSelectedCountries.length), 0);
        await page.click('#btn-clear-create-search');
        assert.equal(await page.inputValue('#create-trip-search-input'), '');

        await page.click('#tab-reg-east_asia');
        await page.click('#create-trip-country-chips [data-on-click="destinations.toggleCountry"][data-code="JP"]');
        const jpState = await page.evaluate(() => ({
          curr: document.getElementById('trip-form-curr')?.value,
          aria: document.querySelector('#create-trip-country-chips [data-code="JP"]')?.getAttribute('aria-pressed'),
          tzText: document.getElementById('trip-form-tz-text')?.textContent || ''
        }));
        assert.equal(jpState.curr, 'JPY');
        assert.equal(jpState.aria, 'true');
        assert.match(jpState.tzText, /일본 표준시 · 한국과 같은 시각 · 비행 약 2\.5시간/);
        // 시차 안내는 domain/trip-zone.js가 정한다(v2.8.8). 여러 권역에 걸친 표가 '1~2시간 느림'이라고 하던 곳과 표에 없던 나라
        const zones = await page.evaluate(() => { const at = (text, date = '2030-08-01') => { const info = SulsulTravel.CreateTrip.detectDestinationTimezone(text, date); return [info.known, info.tzDiff, info.tzLabel]; };
          return { bangkok: at('태국 방콕'), singapore: at('싱가포르'), paris: at('프랑스 파리'), winter: at('프랑스 파리', '2030-12-25'), usa: at('미국'), newYork: at('미국 뉴욕'), nairobi: at('케냐 나이로비'), unknown: at('어딘가') }; });
        assert.deepEqual(zones, { bangkok: [true, -2, '한국보다 2시간 느림'], singapore: [true, -1, '한국보다 1시간 느림'], paris: [true, -7, '한국보다 7시간 느림'], winter: [true, -8, '한국보다 8시간 느림'], usa: [true, -13, '한국보다 13시간 느림'], newYork: [true, -13, '한국보다 13시간 느림'], nairobi: [true, -6, '한국보다 6시간 느림'], unknown: [false, 0, '시차는 항공권에서 확인하세요'] });
        const multi = await page.evaluate(() => { const hubs = SulsulTravel.CreateTrip.allocateTripHubs(['일본', '프랑스'], ['오사카', '파리'], 6), days = SulsulTravel.CreateTrip.generateAutoSpotsForTrip('일본', 6, [], '', '14:00', '17:00', '일본, 프랑스, 오사카, 파리', hubs, '2030-08-01');
          return { out: days[0].spots.map(spot => spot.time).slice(0, 4), home: days[5].spots.filter(spot => /인천공항 도착|한국 공항 도착/.test(spot.title)).map(spot => spot.time) }; });
        assert.deepEqual(multi, { out: ['07:30', '08:30', '11:30', '14:00'], home: ['+1일 12:00'] }, '돌아오는 날은 파리의 시차와 비행 시간으로 센다');

        // 도시 칩 토글 및 아포스트로피 포함 소도시 Enter 추가
        await page.click('[data-city-chip="true"][data-code="JP"][data-city="도쿄"]');
        assert.equal(await page.getAttribute('[data-city-chip="true"][data-code="JP"][data-city="도쿄"]', 'aria-pressed'), 'true');
        await page.fill('#input-custom-city-JP', "St. John's");
        await page.press('#input-custom-city-JP', 'Enter');
        const customCitySelector = `[data-city-chip="true"][data-code="JP"][data-city="St. John's"]`;
        await page.waitForSelector(customCitySelector);
        assert.equal(await page.getAttribute(customCitySelector, 'aria-pressed'), 'true');
        await page.click(customCitySelector);
        assert.equal(await page.getAttribute(customCitySelector, 'aria-pressed'), 'false');

        // 빠른 시간 프리셋 & 컨셉 칩 aria-pressed
        await page.click('[data-on-click="createTrip.setTime"][data-target="trip-form-arrival-time"][data-time="10:00"]');
        assert.equal(await page.inputValue('#trip-form-arrival-time'), '10:00');
        await page.click('[data-on-click="createTrip.toggleConcept"][data-concept="맛집"]');
        assert.equal(await page.getAttribute('[data-on-click="createTrip.toggleConcept"][data-concept="맛집"]', 'aria-pressed'), 'true');

        // 도시로 찾으면 나라와 도시가 함께 담긴다. 목록에 없는 도시는 어느 나라인지 묻는다(v2.8.8)
        const chips = () => page.locator('#create-trip-country-chips button').allTextContents();
        const board = () => page.evaluate(() => ({ countries: document.getElementById('trip-form-countries').value, cities: document.getElementById('trip-form-cities').value, curr: document.getElementById('trip-form-curr').value }));
        await page.click('#tab-reg-all');
        await page.click('#create-trip-selected-destinations-board [data-on-click="destinations.toggleCountry"][data-code="JP"]');
        await page.fill('#create-trip-search-input', '타이페이');
        assert.match((await chips())[0], /타이베이 · 대만/); assert.ok(!(await chips()).some(text => text.includes('직접 추가')), '아는 도시에는 직접 추가를 권하지 않는다');
        await page.click('#create-trip-country-chips [data-on-click="destinations.pickCity"]');
        assert.deepEqual(await board(), { countries: '대만', cities: '타이베이', curr: 'TWD' });
        assert.equal(await page.getAttribute('#create-trip-country-chips [data-on-click="destinations.pickCity"]', 'aria-pressed'), 'true');
        await page.click('#create-trip-country-chips [data-on-click="destinations.pickCity"]');
        assert.deepEqual(await board(), { countries: '대만', cities: '', curr: 'TWD' }, '다시 누르면 도시만 뺀다');
        await page.fill('#create-trip-search-input', '가상온천마을');
        await page.click('#create-trip-country-chips [data-on-click="destinations.askCountry"]');
        assert.match(await page.locator('.destination-ask p').innerText(), /가상온천마을 · 어느 나라에 있나요/);
        assert.ok(await page.evaluate(() => { const box = document.getElementById('create-trip-country-chips'); return box.scrollHeight <= box.clientHeight + 1; }), '묻는 칸은 잘리지 않는다');
        await page.selectOption('.destination-ask select', 'JP');
        assert.deepEqual(await board(), { countries: '대만, 일본', cities: '가상온천마을', curr: 'JPY' }, '고른 나라의 도시가 되고 가짜 나라가 생기지 않는다');
        assert.equal(await page.inputValue('#create-trip-search-input'), ''); assert.equal(await page.locator('.destination-ask').count(), 0);
        // 고른 나라를 먼저 권하고, 목록에 없는 나라라고 하면 통화를 건드리지 않는다
        await page.fill('#create-trip-search-input', '없는섬나라'); await page.click('#create-trip-country-chips [data-on-click="destinations.askCountry"]');
        assert.equal(await page.locator('.destination-ask [data-on-click="destinations.placeIn"]').count(), 2);
        await page.click('.destination-ask [data-on-click="destinations.addCustomCountry"]');
        assert.deepEqual(await board(), { countries: '대만, 일본, 없는섬나라', cities: '가상온천마을, 없는섬나라', curr: 'JPY' });
        assert.match(await page.locator('#create-trip-selected-destinations-board').innerText(), /없는섬나라[\s\S]*통화 미정/);
        // 목록에 없는 나라로 아는 이름은 어느 나라에 있는지 묻지 않고 나라로 넣는다. '이란'은 대만의 도시로도 권한다(v3.0.2)
        await page.fill('#create-trip-search-input', '이란');
        assert.deepEqual((await chips()).map(text => text.trim().replace(/\s+/g, ' ')), ['‘이란’ 나라로 넣기', '🇹🇼 이란 · 대만']);
        await page.click('#create-trip-country-chips [data-on-click="destinations.addCustomCountry"]');
        assert.deepEqual(await board(), { countries: '대만, 일본, 없는섬나라, 이란', cities: '가상온천마을, 없는섬나라, 이란', curr: 'JPY' });
        await page.evaluate(() => [...document.querySelectorAll('#create-trip-selected-destinations-board [data-on-click="destinations.toggleCountry"]')].at(-1).click());
        await page.fill('#create-trip-search-input', '구마모토'); await page.fill('#create-trip-search-input', '');

        // 앱이 권한 이름만 새로 고친다. 적은 이름은 '여행'이 들어 있어도 그대로 둔다(v3.0.1)
        const name = () => page.inputValue('#trip-form-title');
        await page.fill('#trip-form-start', '2031-04-01');
        assert.equal(await name(), '2031 대만·일본·없는섬나라 여행', '날짜를 바꾸면 권한 이름의 연도도 바뀐다');
        await page.fill('#trip-form-title', '친구들과 온천 여행');
        await page.click('[data-city-chip="true"][data-code="JP"][data-city="도쿄"]');
        assert.equal(await name(), '친구들과 온천 여행');
        // 도시를 고르느라 판을 다시 그려도 적던 도시 이름과 누르던 단추의 초점이 남는다
        await page.fill('#input-custom-city-TW', '지우');
        await page.click('[data-city-chip="true"][data-code="JP"][data-city="도쿄"]');
        assert.equal(await page.inputValue('#input-custom-city-TW'), '지우');
        assert.deepEqual(await page.evaluate(() => [document.activeElement.dataset.city, document.activeElement.getAttribute('aria-pressed')]), ['도쿄', 'false']);

        // 320px 모바일 가로 오버플로 0 확인
        await page.setViewportSize({ width: 320, height: 700 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        assert.equal(overflow, false, 'create trip modal must not overflow horizontally at 320px');
        assert.deepEqual(errors, [], 'no pageerror in UI interactions');
        results.push({ name: 'create-trip UI, XSS guard, apostrophe city, 320px layout', passed: true });
      } finally {
        await context.close();
      }
    }

    // 2. 날짜 역전 거절 · 0원 예산 보존 · KST(+09:00) AI Day 1 날짜 정확성 · allocateTripHubs 다국가/단기 배분
    {
      const { context, page, errors, dialogs } = await openPage(browser, origin, { timezoneId: 'Asia/Seoul' });
      try {
        // 2-A. 날짜 역전 거절
        await page.click('#header-btn-create-trip');
        await page.waitForSelector('#modal-create-trip:not(.sheet-closed)');
        await page.fill('#trip-form-title', ''); await page.click('#btn-submit-create-trip');
        assert.deepEqual(await page.evaluate(() => [document.getElementById('sulsul-global-toast-text').textContent, document.activeElement.id, State.trips.length]), ['여행 이름을 적어 주세요.', 'trip-form-title', 0]);
        await page.fill('#trip-form-title', '역전 날짜 테스트');
        await page.fill('#trip-form-start', '2026-10-10');
        await page.fill('#trip-form-end', '2026-10-05');
        await page.click('#btn-submit-create-trip');
        const reversed = await page.evaluate(() => ({
          modalOpen: !document.getElementById('modal-create-trip').classList.contains('sheet-closed'),
          tripsCount: window.SulsulTravel.State.trips.length,
          toast: document.getElementById('sulsul-global-toast')?.textContent || ''
        }));
        assert.equal(reversed.modalOpen, true, 'modal must stay open when end < start');
        assert.equal(reversed.tripsCount, 0, 'reversed-date trip must not be saved');
        assert.ok(reversed.toast.includes('종료일'), 'toast should explain reversed date');

        // 2-A2. whatIsWrong 검증 (한쪽 날짜만 입력, 730일 초과, 하루 여행 시각 역전, 잘못된 예산, aria-invalid 해제)
        const refused = async (setup, id, part) => {
          await setup();
          await page.click('#btn-submit-create-trip');
          const res = await page.evaluate(target => ({
            open: !document.getElementById('modal-create-trip').classList.contains('sheet-closed'),
            count: window.SulsulTravel.State.trips.length,
            invalid: document.getElementById(target)?.getAttribute('aria-invalid'),
            focused: document.activeElement?.id,
            toast: document.getElementById('sulsul-global-toast-text')?.textContent || ''
          }), id);
          assert.deepEqual([res.open, res.count, res.invalid, res.focused], [true, 0, 'true', id], part + ' 거절 실패: ' + JSON.stringify(res));
          assert.ok(res.toast.includes(part), `${part} 안내 문구 없음: ${res.toast}`);
        };
        await refused(async () => { await page.fill('#trip-form-start', '2026-10-10'); await page.fill('#trip-form-end', ''); }, 'trip-form-end', '종료일');
        await refused(async () => { await page.fill('#trip-form-start', ''); await page.fill('#trip-form-end', '2026-10-10'); }, 'trip-form-start', '출발일');
        await page.fill('#trip-form-start', '2026-10-08');
        assert.equal(await page.getAttribute('#trip-form-start', 'aria-invalid'), null, '입력하면 aria-invalid가 풀린다');
        await refused(async () => { await page.fill('#trip-form-start', '2026-01-01'); await page.fill('#trip-form-end', '2029-01-01'); }, 'trip-form-end', '730일');
        await refused(async () => { await page.fill('#trip-form-start', '2026-10-10'); await page.fill('#trip-form-end', '2026-10-10'); await page.fill('#trip-form-arrival-time', '15:00'); await page.fill('#trip-form-departure-time', '15:00'); }, 'trip-form-departure-time', '하루 여행');
        await page.fill('#trip-form-arrival-time', '14:00'); await page.fill('#trip-form-departure-time', '17:00');
        await refused(async () => { await page.fill('#trip-form-budget', '-5000'); }, 'trip-form-budget', '0보다 작을 수 없습니다');
        await refused(async () => { await page.selectOption('#trip-form-curr', 'JPY'); await page.fill('#trip-form-budget', '100.5'); }, 'trip-form-budget', '소수점');
        await refused(async () => { await page.selectOption('#trip-form-curr', 'KRW'); await page.fill('#trip-form-budget', '100000000000'); }, 'trip-form-budget', '금액이 너무 큽니다');
        await page.evaluate(() => { closeModal('modal-create-trip', true); SulsulTravel.CreateTrip.open(); });
        await page.waitForSelector('#modal-create-trip:not(.sheet-closed)');

        // 2-B. 명시 0원 예산 보존 + 로컬 초안 날짜 정확성(KST)
        await page.fill('#trip-form-title', '무예산 도쿄 3일');
        await page.click('#tab-reg-east_asia');
        await page.click('#create-trip-country-chips [data-code="JP"]');
        await page.click('[data-city-chip="true"][data-code="JP"][data-city="도쿄"]');
        await page.fill('#trip-form-start', '2026-10-01');
        await page.fill('#trip-form-end', '2026-10-03');
        assert.equal(await page.inputValue('#trip-form-budget'), '', '예산을 미리 채우지 않는다(v2.8.8)');
        assert.equal(await page.locator('[data-on-click="createTrip.toggleConcept"][aria-pressed="true"]').count(), 0, '여행 성격을 미리 고르지 않는다');
        await page.fill('#trip-form-budget', '0');
        // 키가 없으면 빈 일정이 기본이고 AI는 고를 수 없다. 예시 일정은 고를 때만 넣는다(v2.8.6).
        assert.deepEqual(await planStart(page), { value: 'empty', aiDisabled: true });
        await page.check('#trip-form-plan-sample');
        await page.click('#btn-submit-create-trip');
        await page.waitForFunction(() => document.getElementById('modal-create-trip').classList.contains('sheet-closed'));
        assert.deepEqual(dialogs, [], 'unexpected alert during local submitCreateTrip');

        const localTrip = await page.evaluate(() => {
          const t = window.SulsulTravel.State.trips[0];
          return {
            title: t?.title,
            budget: t?.budget,
            initBalances: t?.initialBalances,
            planSource: t?.planSource,
            dayCount: t?.days?.length,
            d1: t?.days?.[0]?.date,
            d3: t?.days?.[2]?.date,
            d1Spots: t?.days?.[0]?.spots?.length
          };
        });
        assert.equal(localTrip.title, '무예산 도쿄 3일');
        assert.equal(localTrip.budget, 0, 'explicit 0 budget must not be replaced by 3000000');
        assert.deepEqual(localTrip.initBalances, {});
        // 예산을 정하지 않은 여행에 850만 원이나 마이너스 자산을 보이지 않는다(v2.8.8)
        const unset = () => page.evaluate(() => ['exp-total-budget', 'exp-total-balance', 'stat-ws-budget'].map(id => document.getElementById(id).textContent));
        await page.evaluate(() => { const t = getActiveTrip(); t.expenses = [{ id: 'e1', title: '점심', amount: 12000, curr: 'KRW', krw: 12000, date: '2026-10-01', cat: 'meal', type: 'expense' }]; SulsulTravel.ExpensesTab.render(); });
        assert.deepEqual(await unset(), ['정하지 않음', '예산을 정하면 보여요', '예산 없음']);
        assert.match(await page.evaluate(() => [...document.querySelectorAll('.wallet-balance')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).join('|')), /쓴 돈 ₩12,000/);
        await page.evaluate(() => { getActiveTrip().budget = 500000; getActiveTrip().initialBalances = {}; getActiveTrip().currency = 'KRW'; SulsulTravel.ExpensesTab.render(); });
        assert.deepEqual(await unset(), ['₩500,000', '₩488,000', '₩500,000']);
        assert.equal(localTrip.planSource, 'local_draft');
        assert.equal(localTrip.dayCount, 3);
        assert.equal(localTrip.d1, '2026-10-01', 'local draft Day 1 date must match startDate in KST');
        assert.equal(localTrip.d3, '2026-10-03');
        assert.ok(localTrip.d1Spots >= 2);

        // 2-C. KST AI 대기 일정 Day 1 날짜 정확성 + 다국가 popularCities 매핑 + 단기 배분
        await page.evaluate(() => {
          localStorage.setItem('st_gemini_key', 'AIzaSyDummyKeyForKstDateVerify123456');
          window.SulsulTravel.State.geminiKey = 'AIzaSyDummyKeyForKstDateVerify123456';
          window.SulsulTravel.switchView('hub');
        });
        await page.click('#header-btn-create-trip');
        await page.waitForSelector('#modal-create-trip:not(.sheet-closed)');
        await page.fill('#trip-form-title', '일본·프랑스 6일');
        await page.click('#tab-reg-east_asia');
        await page.click('#create-trip-country-chips [data-code="JP"]');
        await page.click('#tab-reg-europe');
        await page.click('#create-trip-country-chips [data-code="FR"]');
        await page.click('[data-city-chip="true"][data-code="JP"][data-city="도쿄"]');
        await page.click('[data-city-chip="true"][data-code="FR"][data-city="파리"]');
        await page.fill('#trip-form-start', '2026-10-01');
        await page.fill('#trip-form-end', '2026-10-06');
        await page.fill('#trip-form-budget', '0');
        assert.deepEqual(await planStart(page), { value: 'ai', aiDisabled: false });
        await page.click('#btn-submit-create-trip');
        await page.waitForFunction(() => document.getElementById('modal-create-trip').classList.contains('sheet-closed'));
        assert.deepEqual(dialogs, [], 'unexpected alert during AI submitCreateTrip');

        const aiCheck = await page.evaluate(() => {
          const t = window.SulsulTravel.State.trips[0];
          const shortHubs = window.SulsulTravel.CreateTrip.allocateTripHubs(
            ['일본', '프랑스', '스페인'],
            ['도쿄', '파리', '마드리드'],
            2
          );
          const threeDayHubs = window.SulsulTravel.CreateTrip.allocateTripHubs(
            ['일본', '프랑스', '스페인'],
            ['도쿄', '파리', '마드리드'],
            3
          );
          return {
            planSource: t?.planSource,
            budget: t?.budget,
            d1: t?.days?.[0]?.date,
            d6: t?.days?.[5]?.date,
            hubs: (t?.hubAllocations || []).map(h => ({ name: h.name, cities: h.cities, dayCount: h.dayCount })),
            shortHubTotalDays: shortHubs.reduce((s, h) => s + h.dayCount, 0),
            shortHubCount: shortHubs.length,
            threeDayCities: threeDayHubs.map(h => ({ name: h.name, cities: h.cities }))
          };
        });
        assert.equal(aiCheck.planSource, 'ai_pending');
        assert.equal(aiCheck.budget, 0);
        assert.equal(aiCheck.d1, '2026-10-01', 'AI pending Day 1 must NOT shift to 2026-09-30 in KST');
        assert.equal(aiCheck.d6, '2026-10-06');
        const jpHub = aiCheck.hubs.find(h => h.name === '일본');
        const frHub = aiCheck.hubs.find(h => h.name === '프랑스');
        assert.deepEqual(jpHub?.cities, ['도쿄']);
        assert.deepEqual(frHub?.cities, ['파리']);
        assert.equal(aiCheck.shortHubTotalDays, 2, '2-day 3-country allocation must sum to 2, not 3');
        assert.equal(aiCheck.shortHubCount, 2, '0-day overflow hubs must be omitted');
        assert.deepEqual(aiCheck.threeDayCities.find(h => h.name === '스페인')?.cities, ['마드리드']);

        assert.deepEqual(errors, [], 'no pageerror in validation/KST/hub allocation checks');
        results.push({ name: 'reversed date guard, zero budget, KST dates, multi-country hub allocation', passed: true });
      } finally {
        await context.close();
      }
    }

    // 3. 빈 일정으로 시작 · 방문 지도에서 고른 곳으로 만들기 (v2.8.6)
    {
      const { context, page, errors, dialogs } = await openPage(browser, origin);
      try {
        const formValues = () => page.evaluate(() => ['title', 'countries', 'cities', 'curr', 'style'].map(id => document.getElementById('trip-form-' + id).value));
        const closed = () => page.evaluate(() => document.getElementById('modal-create-trip').classList.contains('sheet-closed'));
        // 3-A. 찜한 이유까지 이어받는다. 채워 둔 값 그대로 닫으면 묻지 않고, 고친 뒤 닫으면 묻는다.
        const openFrom = async regionId => {
          await page.evaluate(id => window.SulsulTravel.VisitMapUI.open({ regionId: id }), regionId);
          await page.click('#vm-detail-create-trip');
          await page.waitForSelector('#modal-create-trip:not(.sheet-closed)');
          await page.waitForTimeout(400);
        };
        await openFrom('country:JP');
        assert.deepEqual((await formValues()).slice(1, 4), ['일본', '', 'JPY']);
        await page.click('#modal-create-trip .sheet-sticky-header button');
        assert.equal(await closed(), true);
        assert.deepEqual(dialogs, [], '채워 둔 값은 쓴 글이 아니다');
        const region = await page.evaluate(() => {
          const { TravelPlaces } = window.SulsulTravel;
          const at = (sido, name) => TravelPlaces.destinationOf({ countryCode: 'KR', level: 'district', sidoShortName: sido, name, shortName: name.replace(/[시군구]$/, '') });
          return [at('강원', '강릉시'), at('서울', '종로구'), TravelPlaces.destinationOf({ countryCode: 'jp', level: 'city', name: '오사카' }), TravelPlaces.destinationOf({ countryCode: 'FR', level: 'country', name: '프랑스' })];
        });
        assert.deepEqual(region, [{ country: 'KR', city: '강릉' }, { country: 'KR', city: '서울 종로구' }, { country: 'JP', city: '오사카' }, { country: 'FR', city: '' }]);
        await openFrom('kr-11-01');
        assert.deepEqual((await formValues()).slice(1, 4), ['대한민국', '서울 강남구', 'KRW']);
        await page.click('#modal-create-trip .sheet-sticky-header button');
        await page.evaluate(() => window.SulsulTravel.CreateTrip.openFor({ country: 'JP', city: '다카마쓰', note: '우동이 먹고 싶어서' }));
        await page.waitForTimeout(400);
        assert.deepEqual((await formValues()).slice(1), ['일본', '다카마쓰', 'JPY', '우동이 먹고 싶어서']);
        await page.fill('#trip-form-title', '우동 여행');
        await page.click('#modal-create-trip .sheet-sticky-header button');
        assert.equal(dialogs.length, 1, '고친 뒤에는 묻는다');

        // 3-B. 빈 일정: 뜻 없는 일정을 채우지 않고, 바로 채울 버튼이 앞에 온다.
        await page.evaluate(() => window.SulsulTravel.CreateTrip.openFor({ country: 'JP', city: '다카마쓰' }));
        await page.fill('#trip-form-title', '우동 여행');
        await page.fill('#trip-form-start', '2030-09-01');
        await page.fill('#trip-form-end', '2030-09-04');
        await page.click('#btn-submit-create-trip');
        await page.waitForFunction(() => document.getElementById('modal-create-trip').classList.contains('sheet-closed'));
        const empty = await page.evaluate(() => {
          const trip = window.SulsulTravel.State.trips[0];
          return { source: trip.planSource, days: trip.days.map(day => [day.date, day.city, day.spots.length]), buttons: [...document.querySelectorAll('.companion-intro-actions button')].filter(el => el.offsetParent).map(el => el.dataset.onClick), primary: document.querySelector('.companion-intro-actions .companion-primary')?.dataset.onClick };
        });
        assert.equal(empty.source, 'manual');
        assert.deepEqual(empty.days, [1, 2, 3, 4].map(day => ['2030-09-0' + day, '다카마쓰', 0]));
        assert.deepEqual(empty.buttons, ['scheduleTuning.openAddSpot', 'itineraryPaste.open', 'draftStudio.open']);
        assert.equal(empty.primary, 'scheduleTuning.openAddSpot');
        assert.equal(dialogs.length, 1);

        // 3-C. 여행지를 고르지 않으면 이름에 적힌 곳으로 만든다. 앱을 다시 켜도 여행지가 바뀌지 않는다(v3.0.2)
        const make = async title => {
          await page.evaluate(() => window.SulsulTravel.CreateTrip.openFor({}));
          await page.fill('#trip-form-title', title); await page.fill('#trip-form-start', '2030-10-01'); await page.fill('#trip-form-end', '2030-10-02');
          await page.click('#btn-submit-create-trip');
          await page.waitForFunction(() => document.getElementById('modal-create-trip').classList.contains('sheet-closed'));
        };
        await make('오사카 교토 가을'); await make('스페인 포르투갈 일주'); await make('우리 나라 한바퀴');
        // 나라가 '이란'인 여행은 v3.0.1까지 다시 켤 때 '대만'이 되고 SOS에 대만 번호가 나왔다.
        await page.evaluate(() => window.SulsulTravel.CreateTrip.openFor({}));
        await page.fill('#create-trip-search-input', '이란'); await page.click('#create-trip-country-chips [data-on-click="destinations.addCustomCountry"]');
        await page.fill('#trip-form-title', '페르시아 여행'); await page.fill('#trip-form-start', '2030-11-01'); await page.fill('#trip-form-end', '2030-11-02');
        await page.click('#btn-submit-create-trip');
        await page.waitForFunction(() => document.getElementById('modal-create-trip').classList.contains('sheet-closed'));
        const places = () => page.evaluate(() => Object.fromEntries(window.SulsulTravel.State.trips.map(trip => [trip.title, trip.countries.join() + ' | ' + trip.days.map(day => day.city).join()])));
        const made = await places();
        assert.equal(made['오사카 교토 가을'], '일본 | 오사카,교토'); assert.match(made['스페인 포르투갈 일주'], /^스페인,포르투갈 \| /);
        assert.match(made['우리 나라 한바퀴'], /^ \| /, '일본 나라로 읽지 않는다'); assert.match(made['페르시아 여행'], /^이란 \| /);
        await page.waitForTimeout(600); await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.SulsulTravel?.State?.trips?.length >= 5);
        assert.deepEqual(await places(), made, '다시 켜도 그대로다');
        const sos = await page.evaluate(() => {
          const trip = window.SulsulTravel.State.trips.find(item => item.title === '페르시아 여행'); openTripWorkspace(trip.id); openSosEmergencyModal();
          return { place: document.querySelector('#sos-emergency-content .sos-place strong').textContent, tels: [...document.querySelectorAll('#modal-sos-emergency a[href^="tel:"]')].map(link => link.getAttribute('href')) };
        });
        assert.deepEqual(sos, { place: '이란', tels: ['tel:+82232100404', 'tel:+82232100404'] }, '번호를 모르는 나라에는 영사콜센터만 보인다');
        assert.deepEqual(errors, [], 'no pageerror in empty start checks');
        results.push({ name: 'empty start, visit map destination, destinations read from the title', passed: true });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(JSON.stringify({ suite: 'create-trip.browser.cjs', passed: results.every(r => r.passed), results }, null, 2));
  if (!results.every(r => r.passed)) process.exit(1);
})();
