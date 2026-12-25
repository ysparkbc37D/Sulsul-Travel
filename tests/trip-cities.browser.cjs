/* 어느 날 어느 도시에 있는가(v2.9.0). 여행 만들기 창으로 만든 여행과, 나라 이름만 적힌 예전 여행으로 본다. 모두 가상 자료다.
 * 1) 한 나라의 여러 도시도 날을 나눠 갖고 오늘 탭·시간표·노선도가 그 도시를 말한다. 예시 일정과 AI 요청도 같다.
 * 2) 예전 여행은 저절로 바뀌지 않는다. 안내에서 창을 열어 정하면 거점이 나뉘고, 되돌리면 처음과 같다.
 * 3) 큰 계획에서 메모만 고치면 고른 도시가 그대로 남고, 거점 이름을 바꾸면 그 도시만 바뀐다. */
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


const oldTrip = {
  id: 'tc-old', title: '가상 홋카이도', startDate: '2031-04-01', endDate: '2031-04-05', durationDays: 5, countries: ['일본'], cities: ['삿포로', '오타루', '하코다테'], revision: 0, currency: 'JPY',
  activeCurrencies: ['KRW', 'JPY'], budget: 0, planSource: 'manual', journals: {}, momentEntries: [], checklist: [], expenses: [{ id: 'e1', title: '가상 점심', amount: 1000, curr: 'JPY', krw: 9000, cat: 'meal', date: '2031-04-03' }], exchanges: [],
  hubAllocations: [{ name: '일본', country: '일본', code: 'JP', flag: '🇯🇵', cities: ['삿포로', '오타루', '하코다테'], dayCount: 5, startDayNum: 1, endDayNum: 5 }],
  days: [1, 2, 3, 4, 5].map(n => ({ id: 'tc-d' + n, dayNum: n, date: '2031-04-0' + n, title: `Day ${n} 일본 여행 일정`, city: '일본', subCity: '삿포로', hub: '일본', blockPlace: '일본', planBlockId: 'pb_tc_0', spots: n === 3 ? [{ id: 'tc-s3', title: '가상 운하 산책', time: '10:00', cat: 'tour' }] : [] })),
  planBlockMeta: { pb_tc_0: { place: '일본', lodging: '가상 호텔', startDate: '2031-04-01', endDate: '2031-04-05' } }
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
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage(), errors = [], dialogs = [];
  let accept = true;
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => { dialogs.push(dialog.message()); return accept ? dialog.accept() : dialog.dismiss(); });
  const closed = id => page.waitForFunction(id => document.getElementById(id).classList.contains('sheet-closed'), id);
  const trip = () => page.evaluate(() => { const t = getActiveTrip(); return { cities: t.cities, days: t.days.map(d => d.city), titles: t.days.map(d => d.title), hubs: t.hubAllocations?.map(h => [h.name, h.dayCount, h.cities.join('/')]), spots: t.days.flatMap(d => d.spots.map(s => [d.dayNum, s.title])), blocks: SulsulTravel.PlanBlocks.buildBlocks(t).map(b => [b.place, b.days.length, b.lodging]), money: t.expenses.length }; });
  // 창은 연 뒤 0.35초 동안 닫기를 막는다(연타 방지, modal-control.js). 사람처럼 잠깐 뒤에 누른다.
  const pressClose = async () => { await page.waitForTimeout(400); await page.click('#modal-trip-cities .activity-sheet-header [data-on-click="shell.closeModal"]'); };
  const picked = () => page.$$eval('#modal-trip-cities select', all => all.map(e => e.value));
  const create = async (names, plan) => {
    await page.evaluate(() => { document.querySelectorAll('.sheet-container:not(.sheet-closed)').forEach(e => closeModal(e.id, true)); SulsulTravel.CreateTrip.open(); });
    for (const name of names) { await page.fill('#create-trip-search-input', name); await page.click('#create-trip-country-chips [data-on-click="destinations.pickCity"]'); }
    await page.fill('#create-trip-search-input', '');
    await page.fill('#trip-form-start', '2031-06-01'); await page.fill('#trip-form-end', '2031-06-05');
    if (plan) await page.evaluate(id => document.getElementById(id).click(), plan);
    await page.click('#btn-submit-create-trip'); await closed('modal-create-trip');
    await page.evaluate(() => { switchTab('plan'); SulsulTravel.PlanBlocks.openPresentation('overview'); });
  };
  const openOld = async (change = '') => { await page.evaluate(async ([seed, change]) => { document.querySelectorAll('.sheet-container:not(.sheet-closed)').forEach(e => closeModal(e.id, true)); const t = structuredClone(seed); if (change) Object.assign(t, change); await commitTripsCommand(current => [t, ...current.filter(item => item.id !== t.id)], { activeTripId: t.id }); openTripWorkspace(t.id); switchTab('plan'); SulsulTravel.PlanBlocks.openPresentation('overview'); }, [oldTrip, change]); };
  try {
    await page.goto(origin + '/'); await page.waitForFunction(() => window.SulsulShell?.started);

    await check('한 나라의 도시 셋을 고르면 날을 나눠 갖고, 화면마다 그 도시를 말한다', async () => {
      await create(['삿포로', '오타루', '하코다테']);
      const made = await trip();
      assert.deepEqual(made.days, ['삿포로', '삿포로', '오타루', '오타루', '하코다테']);
      assert.deepEqual(made.cities, ['삿포로', '오타루', '하코다테']);
      assert.deepEqual(made.blocks.map(b => b.slice(0, 2)), [['삿포로', 2], ['오타루', 2], ['하코다테', 1]]);
      assert.equal(await page.locator('.trip-cities-hint').count(), 0, '이미 나눴으니 묻지 않는다');
      const texts = await page.evaluate(() => { switchTab('today'); const today = document.getElementById('tab-content-today').innerText; switchTab('plan'); SulsulTravel.PlanBlocks.switchSubTab('timeline'); const line = document.getElementById('subtab-view-timeline').innerText; SulsulTravel.RouteMap.open(); const route = document.getElementById('routemap-view-metro').innerText; closeModal('modal-route-map', true); return { today, line, route }; });
      for (const [where, text] of Object.entries(texts)) for (const city of ['삿포로', '오타루', '하코다테']) assert.ok(text.includes(city), `${where}: ${city}`);
      return made.blocks;
    });

    await check('예시 일정과 AI 요청도 나라가 아니라 도시로 나눈다', async () => {
      await create(['오사카', '교토'], 'trip-form-plan-sample');
      const sample = await trip();
      assert.deepEqual(sample.days, ['오사카', '오사카', '오사카', '교토', '교토'], '도시를 날마다 번갈아 넣지 않는다');
      assert.ok(sample.spots.some(([day, title]) => day === 4 && /오사카 ➔ 교토 이동/.test(title)), '도시를 옮기는 날에 이동이 있다');
      assert.equal(sample.spots.some(([, title]) => /신칸센/.test(title)), false, '타는 열차를 지어내지 않는다');
      const sent = await page.evaluate(async () => {
        const keep = window.startAiDraftJob; let input = null;
        window.startAiDraftJob = async job => { input = job.input; return { state: 'failed' }; };
        try { await SulsulTravel.AiDraft.generateItinerary(); } finally { window.startAiDraftJob = keep; }
        return { prompt: input.prompt, hubs: input.hubs.map(h => [h.name, h.startDayNum, h.endDayNum]) };
      });
      assert.deepEqual(sent.hubs, [['오사카', 1, 3], ['교토', 4, 5]]);
      assert.match(sent.prompt, /거점 명칭\(오사카, 교토\)/);
      // 정해 둔 도시 대신 나라 이름이 돌아와도 도시를 지키고, 다른 도시가 돌아오면 하루와 거점이 함께 바뀐다.
      const merged = await page.evaluate(() => { const t = structuredClone(getActiveTrip()); SulsulTravel.AiEngine.mergeItinerary(t, ['일본', '오사카', '일본', '교토', '나라시'].map((city, i) => ({ dayNum: i + 1, title: `${i + 1}일째`, city, date: t.days[i].date, spots: [] })), { replacePlanStructure: true }); return { days: t.days.map(d => d.city), blocks: SulsulTravel.PlanBlocks.buildBlocks(t).map(b => [b.place, b.days.length]) }; });
      assert.deepEqual(merged, { days: ['오사카', '오사카', '오사카', '교토', '나라시'], blocks: [['오사카', 3], ['교토', 1], ['나라시', 1]] });
      return sent.hubs;
    });

    await check('나라 이름만 적힌 예전 여행은 저절로 바꾸지 않고, 안내에서 창을 열어 정한다', async () => {
      await openOld();
      assert.deepEqual((await trip()).days, ['일본', '일본', '일본', '일본', '일본']);
      await page.click('.trip-cities-hint [data-on-click="tripCities.open"]');
      assert.deepEqual(await picked(), ['삿포로', '삿포로', '오타루', '오타루', '하코다테'], '나눠 놓고 보인다');
      assert.deepEqual((await trip()).days, ['일본', '일본', '일본', '일본', '일본'], '저장 전에는 적지 않는다');
      await page.selectOption('#trip-cities-day-2', '삿포로');
      assert.deepEqual(await picked(), ['삿포로', '삿포로', '삿포로', '삿포로', '하코다테'], '같은 도시였던 다음 날이 따라간다');
      assert.match(await page.textContent('#trip-cities-waiting'), /날짜가 없는 도시.*오타루/s);
      await page.selectOption('#trip-cities-day-3', '오타루');
      await page.fill('#trip-cities-new', '일본'); await page.press('#trip-cities-new', 'Enter');
      assert.match(await page.textContent('#trip-cities-feedback'), /나라 이름/);
      await page.fill('#trip-cities-new', '노보리베츠'); await page.click('#trip-cities-save');
      assert.equal(await page.isVisible('#modal-trip-cities'), true, '적어만 둔 도시를 말없이 버리지 않는다');
      assert.match(await page.textContent('#trip-cities-waiting'), /노보리베츠/);
      await page.click('#trip-cities-waiting [data-city="노보리베츠"]');
      assert.equal((await page.textContent('#trip-cities-waiting')).trim(), '');
      await page.click('#trip-cities-save'); await closed('modal-trip-cities');
      const saved = await trip();
      assert.deepEqual(saved.days, ['삿포로', '삿포로', '삿포로', '오타루', '하코다테']);
      assert.deepEqual(saved.blocks, [['삿포로', 3, '가상 호텔'], ['오타루', 1, ''], ['하코다테', 1, '']]);
      assert.deepEqual([saved.spots, saved.money], [[[3, '가상 운하 산책']], 1], '일정과 지출은 그 날에 그대로다');
      assert.equal(await page.locator('.trip-cities-hint').count(), 0);
      assert.match(await page.textContent('#undo-bar-text'), /삿포로 3일 · 오타루 1일 · 하코다테 1일/);
      await page.click('#undo-bar-action'); await page.waitForFunction(() => getActiveTrip().days[0].city === '일본');
      const undone = await trip(); assert.deepEqual([undone.blocks, undone.titles[0]], [[['일본', 5, '가상 호텔']], 'Day 1 일본 여행 일정']);
      return saved.blocks;
    });

    await check('고치다가 닫으면 묻고, 고치지 않았으면 묻지 않는다', async () => {
      const count = dialogs.length;
      await page.click('.trip-cities-hint [data-on-click="tripCities.open"]');
      await pressClose(); await closed('modal-trip-cities');
      assert.equal(dialogs.length, count);
      assert.equal(await page.locator('#big-plan-container [data-on-click="tripCities.open"]').count(), 1, '같은 단추를 두 번 두지 않는다');
      await page.click('.trip-cities-hint [data-on-click="tripCities.open"]'); await page.selectOption('#trip-cities-day-1', '하코다테');
      accept = false; await pressClose(); await page.waitForTimeout(100);
      assert.equal(await page.isVisible('#modal-trip-cities'), true); assert.equal(dialogs.length, count + 1);
      accept = true; await pressClose(); await closed('modal-trip-cities');
      assert.deepEqual((await trip()).days, ['일본', '일본', '일본', '일본', '일본']);
    });

    await check('큰 계획에서 메모만 고치면 고른 도시가 남고, 거점 이름을 바꾸면 그 도시만 바뀐다', async () => {
      const edit = async (field, value) => { await page.click('.companion-block-actions [data-on-click="planBlocks.editByIndex"]'); await page.fill('#plan-block-edit-' + field, value); await page.click('#btn-save-plan-block, [data-on-click="planBlocks.submitEdit"]:not([data-regenerate="true"])'); await closed('modal-plan-block-edit'); };
      await edit('notes', '가상 메모');
      assert.deepEqual((await trip()).cities, ['삿포로', '오타루', '하코다테'], 'v2.8.9에서는 여기서 도시가 모두 지워졌다');
      await create(['삿포로', '오타루']);
      await edit('place', '비에이');
      const renamed = await trip();
      assert.deepEqual([renamed.cities, renamed.days], [['비에이', '오타루'], ['비에이', '비에이', '비에이', '오타루', '오타루']]);
      return renamed.blocks;
    });

    await check('초안 편집에서 예시 일정을 다시 만들어도 도시로 나누고, 도시를 빼면 남은 도시로 나눈다', async () => {
      await openOld();
      const draft = drop => page.evaluate(async drop => {
        const keep = window.startAiDraftJob; let input = null;
        window.startAiDraftJob = async job => { input = job.input; return { state: 'failed' }; };
        try {
          SulsulTravel.DraftStudio.open();
          if (drop) SulsulTravel.DraftStudio.toggleCity('JP', drop);
          document.querySelector('input[name="draft-studio-engine"][value="smart_local"]').checked = true;
          await SulsulTravel.DraftStudio.executeGeneration();
        } finally { window.startAiDraftJob = keep; closeModal('modal-ai-trip', true); }
        return { days: input.preparedDays.map(d => d.city), hubs: input.hubs.map(h => h.name) };
      }, drop);
      assert.deepEqual(await draft(''), { days: ['삿포로', '삿포로', '오타루', '오타루', '하코다테'], hubs: ['삿포로', '오타루', '하코다테'] });
      const fewer = await draft('오타루');
      assert.deepEqual(fewer, { days: ['삿포로', '삿포로', '삿포로', '하코다테', '하코다테'], hubs: ['삿포로', '하코다테'] });
      return fewer;
    });

    await check('도시를 정하지 않은 여행은 지도에서 도시를 더한다. 태그를 적어도 글자로만 보인다', async () => {
      await openOld({ cities: ['일본'], hubAllocations: [], days: oldTrip.days.map(day => ({ ...day, subCity: '일본' })) });
      assert.equal(await page.locator('.trip-cities-hint').count(), 0, '고른 도시가 없으면 조르지 않는다');
      await page.evaluate(() => SulsulTravel.PlanBlocks.openPresentation('map'));
      await page.click('#btn-map-cities');
      assert.deepEqual(await picked(), ['', '', '', '', '']);
      assert.ok(await page.locator('#trip-cities-known option[value="삿포로"]').count(), '그 나라의 도시를 권한다');
      for (const city of ['비에이', '<img id=tcxss src=x>']) { await page.fill('#trip-cities-new', city); await page.click('[data-on-click="tripCities.add"]'); }
      await page.selectOption('#trip-cities-day-0', '비에이');
      assert.equal(await page.locator('#tcxss').count(), 0);
      await page.click('#trip-cities-save'); await closed('modal-trip-cities');
      const seen = await page.evaluate(() => ({ days: getActiveTrip().days.map(d => d.city), first: getActiveTrip().cities[0], pins: State.mapMarkers.length }));
      assert.deepEqual((await trip()).cities, ['비에이', 'img id=tcxss src=x'], '저장하는 이름에도 꺾쇠가 남지 않는다');
      assert.deepEqual([seen.days, seen.first, seen.pins], [['비에이', '비에이', '비에이', '비에이', '비에이'], '비에이', 1]);
      return seen;
    });

    await check('좁은 화면에서 넘치지 않고 누르는 자리가 44px 이상이며, 동작 이름이 모두 등록되어 있다', async () => {
      await openOld();
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 720 });
        await page.evaluate(() => { switchTab('plan'); SulsulTravel.TripCitiesUI.open(); }); await page.waitForTimeout(120);
        const seen = await page.evaluate(() => { const box = document.querySelector('#modal-trip-cities .activity-sheet'); return { over: Math.max(document.documentElement.scrollWidth - innerWidth, box.scrollWidth - box.clientWidth), small: [...box.querySelectorAll('button,select,input')].filter(e => e.getBoundingClientRect().height < 43.5).map(e => e.textContent || e.id), unknown: [...document.querySelectorAll('#modal-trip-cities [data-on-click],#modal-trip-cities [data-on-change]')].map(e => e.dataset.onClick || e.dataset.onChange).filter(name => !SulsulTravel.UiActions.has(name)) }; });
        assert.deepEqual(seen, { over: 0, small: [], unknown: [] }, String(width));
        await page.evaluate(() => closeModal('modal-trip-cities', true));
      }
    });

    await check('페이지 오류가 없다', async () => { assert.deepEqual(errors, []); });
  } finally { await browser.close(); server.close(); }
  const passed = results.every(result => result.passed);
  console.log(JSON.stringify({ passed, checks: results.length, results }, null, 2));
  process.exitCode = passed ? 0 : 1;
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
