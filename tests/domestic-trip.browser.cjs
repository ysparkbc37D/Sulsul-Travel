/* 국내 여행의 화면(v3.0.0). 실제 [새 여행] 창으로 강릉 여행을 만들어, 해외에서만 쓰는 말과 도구가 나오지 않는지 본다.
 * 1) 여행 만들기 창의 안내와 예시 일정·준비물 2) 오늘 탭의 시계 3) 지출의 환율 계산기와 환전 4) SOS와 기사님 카드 5) 노선도
 * 6) 운남 추천 코스: 확인 문구, 날짜와 날 수, 남기는 일정, 되돌리기 7) 해외 여행에는 모두 그대로 있다 */
const { chromium } = require('./helpers/playwright.cjs');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname), file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, content) => {
    if (error) { res.writeHead(404).end(); return; }
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(content);
  });
});
const results = [];
async function check(name, run) {
  try { await run(); results.push({ name, passed: true }); }
  catch (error) { results.push({ name, passed: false, error: String(error.stack || error).slice(0, 1200) }); }
}
const ABROAD = /여권|환전|비행|입국|출국|해외|현지|로밍|면세|어댑터|귀국|시차/;

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  await context.addInitScript(() => localStorage.setItem('st_demo_choice_v1', 'dismissed'));
  await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  const page = await context.newPage(), errors = [], dialogs = [];
  page.setDefaultTimeout(8000);
  let answer = true;
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => { dialogs.push(dialog.message()); return answer ? dialog.accept() : dialog.dismiss(); });
  await page.goto(origin);
  await page.waitForFunction(() => window.SulsulShell?.started);

  const kst = add => new Date(Date.now() + (add * 24 + 9) * 36e5).toISOString().slice(0, 10);
  const make = async (country, city, { days = 3, title = '' } = {}) => {
    await page.evaluate(() => { document.querySelectorAll('.sheet-container:not(.sheet-closed)').forEach(modal => closeModal(modal.id, true)); SulsulTravel.CreateTrip.open(); });
    return page.evaluate(async ([country, city, start, end, title]) => {
      const $ = id => document.getElementById(id), T = SulsulTravel, code = COUNTRY_DATABASE.find(item => item.name === country).code;
      T.CreateTrip.toggleCountry(code); T.CreateTrip.toggleCity(code, city);
      $('trip-form-start').value = start; $('trip-form-end').value = end; T.CreateTrip.handleDatesChange();
      if (title) $('trip-form-title').value = title;
      document.querySelector('input[name="trip-form-plan"][value="sample"]').checked = true;
      const banner = `${$('trip-form-tz-text').textContent} ${$('trip-form-tz-calc').textContent}`;
      await T.CreateTrip.submit();
      const trip = getActiveTrip();
      return { banner, countries: trip.countries, active: trip.activeCurrencies, checklist: trip.checklist.map(item => item.text), days: trip.days.map(day => ({ title: day.title, date: day.date, city: day.city, spots: day.spots.map(spot => `${spot.time} ${spot.title}`) })) };
    }, [country, city, kst(0), kst(days - 1), title]);
  };
  const tab = name => page.evaluate(value => switchTab(value), name);
  const shown = selector => page.evaluate(value => { const element = document.querySelector(value); return !!element && element.getClientRects().length > 0; }, selector);
  const text = selector => page.evaluate(value => document.querySelector(value).innerText.replace(/\s+/g, ' ').trim(), selector);
  const close = () => page.evaluate(() => document.querySelectorAll('.sheet-container:not(.sheet-closed)').forEach(modal => closeModal(modal.id, true)));

  try {
    await check('강릉 여행의 예시 일정과 준비물에는 해외 여행의 말이 없다', async () => {
      const trip = await make('대한민국', '강릉', { title: '강릉 겨울 바다' });
      assert.deepEqual([trip.countries, trip.active], [['대한민국'], ['KRW']]);
      assert.match(trip.banner, /국내 여행/); assert.doesNotMatch(trip.banner, /비행|시차 [+-]/);
      assert.doesNotMatch(trip.days.flatMap(day => [day.title, ...day.spots]).join(' '), ABROAD);
      assert.match(trip.days[0].spots[0], /집 출발$/); assert.match(trip.days[2].spots.at(-1), /집 도착/);
      assert.doesNotMatch(trip.checklist.join(' '), /여권|환전|해외|현지|로밍|어댑터|E-티켓/); assert.match(trip.checklist.join(' '), /신분증/);
    });
    await check('여행을 만드는 창의 시간 이름은 국내에도 맞는다', async () => {
      await page.evaluate(() => SulsulTravel.CreateTrip.open());
      const labels = await text('#modal-create-trip');
      assert.match(labels, /첫날 도착 시간/); assert.match(labels, /마지막 날 출발/); assert.doesNotMatch(labels, /귀국 비행/);
      await close();
    });
    await check('오늘 탭의 시계에는 시차 대신 오늘 날짜가 있다', async () => {
      await tab('today');
      const clock = await page.evaluate(() => { const card = document.querySelector('[data-today-clock]').parentElement; return card.innerText.replace(/\s+/g, ' '); });
      assert.match(clock, /지금 시각/); assert.match(clock, /\d+월 \d+일 .요일/); assert.doesNotMatch(clock, /현지|시차/);
    });
    await check('원화만 쓰면 환율 계산기와 환전을 보이지 않고, 외화를 넣으면 다시 보인다', async () => {
      await tab('expenses');
      const tools = async () => [await shown('#quick-currency-converter'), await shown('#exp-btn-exchange'), await shown('#exp-view-tab-exchanges')];
      assert.deepEqual(await tools(), [false, false, false]);
      assert.equal(await shown('#exp-view-tab-expenses'), true);
      await page.evaluate(() => commitTrip(getActiveTrip().id, trip => { trip.activeCurrencies = ['KRW', 'JPY']; }).then(() => SulsulTravel.ExpensesTab.render()));
      assert.deepEqual(await tools(), [true, true, true]);
      assert.equal(await page.evaluate(() => document.getElementById('quick-calc-curr').value), 'JPY');
      await page.evaluate(() => commitTrip(getActiveTrip().id, trip => { trip.activeCurrencies = ['KRW']; trip.exchanges = [{ id: 'ex1', date: '2030-01-01', fromCurr: 'KRW', toCurr: 'JPY', fromAmount: 1000, toAmount: 100, rate: 10 }]; }).then(() => SulsulTravel.ExpensesTab.render()));
      assert.equal(await shown('#exp-view-tab-exchanges'), true, '적어 둔 환전 기록은 볼 수 있어야 한다');
      // 통화 표에 없는 옛 통화로 바꾼 기록이면 지갑은 원화뿐이다. 그래도 기록은 숨기지 않는다.
      await page.evaluate(() => commitTrip(getActiveTrip().id, trip => { trip.exchanges[0].toCurr = 'ZZZ'; }).then(() => SulsulTravel.ExpensesTab.render()));
      assert.deepEqual(await tools(), [false, false, true]);
      await page.evaluate(() => { SulsulTravel.ExpensesTab.switchView('exchanges'); return commitTrip(getActiveTrip().id, trip => { trip.exchanges = []; }).then(() => SulsulTravel.ExpensesTab.render()); });
      assert.equal(await shown('#exp-view-tab-exchanges'), true, '보고 있던 탭은 남는다');
      await page.click('#exp-view-tab-expenses');
      assert.equal(await shown('#exp-view-tab-exchanges'), false);
    });
    await check('SOS에는 119와 112만 있고 영사콜센터와 외국어 문장이 없다', async () => {
      await page.evaluate(() => openSosEmergencyModal());
      const tels = await page.evaluate(() => [...document.querySelectorAll('#sos-emergency-content a[href^="tel:"]')].map(link => link.getAttribute('href')));
      assert.deepEqual([...tels].sort(), ['tel:112', 'tel:119']);
      const body = await text('#sos-emergency-content');
      assert.doesNotMatch(body, /영사|외교부|현지/); assert.equal(await shown('.sos-phrase-list'), false);
      assert.equal(await text('#sos-title'), '긴급 SOS');
      await close();
    });
    await check('기사님 카드는 한국어 한 가지로 나온다', async () => {
      await page.evaluate(() => openTaxiCardModal(0, 1));
      const body = await text('#taxi-card-content');
      assert.doesNotMatch(body, /현지|Show this screen/); assert.equal(await page.locator('#taxi-card-content [data-on-click="companionModals.taxiLang"]').count(), 0);
      await close();
    });
    await check('노선도는 귀국이나 비행을 말하지 않는다', async () => {
      await page.evaluate(() => SulsulTravel.RouteMap.open());
      assert.doesNotMatch(await text('#modal-route-map'), /귀국|비행|하늘길|우등버스|대장정|대종단|궤적|집 출발|강릉 집/);
      const queries = await page.evaluate(() => [...document.querySelectorAll('#modal-route-map a[href*="google.com/maps"]')].map(link => new URL(link.href).searchParams.get('query')));
      assert.ok(queries.length >= 2 && queries.every(query => query === '강릉 카페 & 시장'), queries.join(' | '));
      await close();
    });

    await check('노선도의 나라 사이 이동은 일정에 적힌 탈것만 말한다', async () => {
      const connector = async spots => page.evaluate(async list => {
        const id = getActiveTrip().id;
        await commitTrip(id, trip => {
          trip.countries = ['일본', '대만']; trip.cities = ['오사카', '타이베이'];
          trip.days.forEach((day, index) => { day.city = index ? '타이베이' : '오사카'; day.title = `${index + 1}일째`; day.spots = index === 1 ? list.map((title, order) => ({ id: `r${order}`, time: `${10 + order}:00`, title, cat: 'flight' })) : []; });
        });
        SulsulTravel.RouteMap.open();
        const found = document.getElementById('routemap-view-metro').innerText.match(/일본 ➔ 대만[^\n]*/)?.[0] || '';
        closeModal('modal-route-map', true);
        return found;
      }, spots);
      await make('일본', '오사카');
      assert.equal(await connector([]), '일본 ➔ 대만');
      assert.equal(await connector(['타이베이로 이동']), '일본 ➔ 대만');
      assert.equal(await connector(['간사이공항 → 타오위안공항']), '일본 ➔ 대만 · 비행기');
      assert.equal(await connector(['타이베이행 페리 탑승']), '일본 ➔ 대만 · 배');
    });

    await check('해외 여행에는 시차·환율·영사콜센터가 그대로 있다', async () => {
      const trip = await make('일본', '오사카');
      assert.match(trip.checklist.join(' '), /여권/); assert.match(trip.days[0].spots.join(' '), /출국 수속/);
      await tab('today');
      assert.match(await page.evaluate(() => document.querySelector('[data-today-clock]').parentElement.innerText), /현지 시각[\s\S]*한국과 시차 없음/);
      await tab('expenses');
      assert.deepEqual([await shown('#quick-currency-converter'), await shown('#exp-btn-exchange'), await shown('#exp-view-tab-exchanges')], [true, true, true]);
      await page.evaluate(() => commitTrip(getActiveTrip().id, target => { target.currency = 'KRW'; target.activeCurrencies = ['KRW']; }).then(() => SulsulTravel.ExpensesTab.render()));
      assert.deepEqual([await shown('#quick-currency-converter'), await page.evaluate(() => document.getElementById('quick-calc-curr').value)], [true, 'JPY'], '지갑에 외화가 없어도 그 나라의 환율을 본다');
      await page.evaluate(() => openSosEmergencyModal());
      assert.match(await text('#sos-emergency-content'), /영사콜센터/); assert.match(await text('#sos-title'), /약국·병원 카드/); assert.equal(await shown('.sos-phrase-list'), true);
      await close();
    });

    await check('운남 추천 코스는 묻고 나서 날짜에 맞춰 넣고, 되돌릴 수 있다', async () => {
      await make('중국', '쿤밍', { days: 4, title: '운남 여행' });
      const read = () => page.evaluate(() => { const trip = getActiveTrip(); return { cities: trip.cities, startDate: trip.startDate, endDate: trip.endDate, duration: trip.durationDays, days: trip.days.map(day => ({ id: day.id, date: day.date, city: day.city, title: day.title, spots: day.spots.map(spot => [spot.id, spot.time, spot.title, !!spot.removed]) })) }; });
      await page.evaluate(() => commitTrip(getActiveTrip().id, trip => {
        // 새로 만든 운남 여행에는 코스가 이미 들어 있다. 단추는 예전에 만든 예시 일정에 나온다.
        trip.days.forEach((day, index) => { day.city = '쿤밍'; day.spots = ['쿤밍 모닝 산책 & 아침 식사', '쿤밍 대표 명소', '쿤밍에서 점심'].map((title, order) => ({ id: `old_${index}_${order}`, time: `${9 + order * 2}:00`.padStart(5, '0'), title, cat: 'tour' })); });
        const second = trip.days[1];
        second.spots[0].fixed = true; second.spots[0].title = '예약한 식당';
        second.spots[1].title = '사진을 남긴 곳'; second.spots[2].removed = true; second.spots[2].title = '보관한 곳';
        trip.momentEntries = [{ id: 'm1', text: '좋았다', dayId: second.id, activityLink: { spotId: second.spots[1].id } }];
      }));
      const before = await read();
      await tab('plan'); await page.evaluate(() => document.querySelector('[data-plan-presentation="timeline"]')?.click());
      const button = page.locator('[data-on-click="timeline.yunnanCourse"]');
      answer = false; dialogs.length = 0; await button.click();
      assert.match(dialogs[0], /4일을/); assert.match(dialogs[0], /일정 \d+곳이 추천 코스로 바뀝니다/); assert.match(dialogs[0], /되돌릴 수 있습니다/);
      assert.deepEqual(await read(), before, '아니오를 누르면 그대로다');
      answer = true; await button.click();
      await page.waitForFunction(() => /석림/.test(JSON.stringify(getActiveTrip().days[1].spots.map(spot => spot.title))));
      const after = await read();
      assert.deepEqual([after.startDate, after.endDate, after.duration, after.days.map(day => day.date), after.days.map(day => day.id)], [before.startDate, before.endDate, before.duration, before.days.map(day => day.date), before.days.map(day => day.id)]);
      const second = after.days[1].spots.map(spot => spot[2]);
      for (const title of ['예약한 식당', '사진을 남긴 곳', '보관한 곳']) assert.ok(second.includes(title), title);
      assert.equal(after.days.flatMap(day => day.spots).length, new Set(after.days.flatMap(day => day.spots.map(spot => spot[0]))).size);
      assert.ok(after.cities.length > 1, after.cities.join());
      await page.click('#undo-bar button');
      await page.waitForFunction(() => !/석림/.test(JSON.stringify(getActiveTrip().days[1].spots.map(spot => spot.title))));
      assert.deepEqual(await read(), before);
    });
    await check('페이지 오류가 없다', async () => assert.deepEqual(errors, []));
  } finally {
    console.log(JSON.stringify(results, null, 2));
    await browser.close(); server.close();
    if (results.some(result => !result.passed)) process.exitCode = 1;
  }
})();
