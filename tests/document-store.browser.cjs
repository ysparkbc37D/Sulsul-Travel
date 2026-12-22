/* 워스트케이스 브라우저 검증 (v2.6.7): 방문 기록·에세이 저장소와 부팅.
 * 1) 두 탭 저장 2) 저장소가 막힌 동안의 기록 3) 손상 복구 4) 응답 없는 저장소·글꼴 서버 5) 백업·복원 확인 문구와 막힌 상태의 백업
 * 6) 알림의 사용자 글 7) 부팅 표시와 스크립트 실패 복구 8) 환율 계산기 배치
 * v2.6.6 트리(SULSUL_TEST_ROOT)에서는 10건이 모두 실패한다. 합성 자료와 임시 프로필만 쓴다.
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/document-store.browser.cjs */
const { chromium } = require('./helpers/playwright.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const root = path.resolve(process.env.SULSUL_TEST_ROOT || path.join(__dirname, '..'));
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.mjs': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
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

// 여는 동작을 바꿔 막힘·무응답을 만든다. sessionStorage의 fault 값을 지우면 다음 새로고침부터 정상이다.
const FAULT = () => {
  const open = indexedDB.open.bind(indexedDB);
  indexedDB.open = (name, version) => {
    const fault = sessionStorage.getItem('fault');
    if (fault && /places|essays/.test(name)) { if (fault === 'throw') throw new Error('BLOCKED'); return {}; }
    return version === undefined ? open(name) : open(name, version);
  };
};
// 멈춤은 이 제한으로 판정한다(v2.6.6은 30초를 기다려도 시작하지 않았다). 더 짧은 벽시계 기준은 컴퓨터가 바쁠 때 흔들린다.
const started = page => page.waitForFunction(() => window.SulsulShell?.started, null, { timeout: 12000 });
const addVisit = (page, text) => page.evaluate(oneLine => SulsulTravel.PlaceStore.mutate(draft => SulsulTravel.TravelPlaces.createVisit(draft, { regionId: 'kr-11', date: '2026-12-01', oneLine }).state), text);
const addEssay = (page, text) => page.evaluate(title => SulsulTravel.EssayStore.mutate(draft => SulsulTravel.TravelEssays.createEssay(draft, { title, body: title }).state), text);
const records = page => page.evaluate(() => ({ visits: SulsulTravel.PlaceStore.getState().visits.map(v => v.oneLine).sort(), essays: SulsulTravel.EssayStore.getState().essays.map(e => e.title).sort() }));
const toast = page => page.evaluate(() => document.getElementById('sulsul-global-toast-text')?.textContent || '');
const reload = async page => { await page.reload(); await started(page); };

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const results = [];
  // 한 번에 네 화면까지만 연다.
  let active = 0; const waiting = [];
  const run = async (...args) => {
    if (active >= 4) await new Promise(resolve => waiting.push(resolve)); else active++;
    try { await runOne(...args); } finally { if (waiting.length) waiting.shift()(); else active--; }
  };
  const runOne = async (name, work, { external = 'abort', route } = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
    await context.route('**/*', request => new URL(request.request().url()).hostname === '127.0.0.1' ? request.continue() : external === 'hang' ? undefined : request.abort());
    if (route) await route(context);
    await context.addInitScript(FAULT);
    const errors = [];
    const newPage = async () => { const page = await context.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', error => errors.push(error.message)); return page; };
    try { await work({ context, newPage, errors }); assert.deepEqual(errors, []); results.push({ name, passed: true }); }
    catch (error) { results.push({ name, passed: false, error: error.stack || error.message }); }
    await context.close();
  };

  // 앱 본문을 검사가 풀어 줄 때까지 붙잡는다. 시간으로 정하면 컴퓨터가 바쁠 때 확인 도중에 풀린다.
  let releaseApp; const appHeld = new Promise(resolve => { releaseApp = resolve; });

  await Promise.all([
    run('두 탭이 번갈아 저장해도 둘 다 남고, 돌아온 탭은 새 기록을 다시 읽는다', async ({ newPage }) => {
      const a = await newPage(), b = await newPage();
      for (const page of [a, b]) { await page.goto(base); await started(page); page.on('dialog', d => d.accept()); }
      await addVisit(a, 'A'); await addEssay(a, 'A'); await addVisit(b, 'B'); await addEssay(b, 'B');
      await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await a.waitForFunction(() => SulsulTravel.PlaceStore.getState().visits.length === 2 && SulsulTravel.EssayStore.getState().essays.length === 2);
      await reload(a);
      assert.deepEqual(await records(a), { visits: ['A', 'B'], essays: ['A', 'B'] });
    }),
    run('저장소가 막힌 동안의 기록은 알리고 임시 보관했다가 다음 실행에서 합친다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base); await started(page);
      await addVisit(page, '기존'); await addEssay(page, '기존');
      await page.evaluate(() => sessionStorage.setItem('fault', 'throw')); await reload(page);
      await page.waitForFunction(() => /지금 열지 못했습니다/.test(document.getElementById('sulsul-global-toast-text')?.textContent || ''));
      await addVisit(page, '막힌 동안'); await addEssay(page, '막힌 동안');
      // 일부만 든 백업은 만들지 않는다: 여행만 담고 이유를 알린다.
      await page.evaluate(() => prepareTravelBackup());
      const backup = await page.evaluate(async () => ({ text: document.getElementById('backup-file-feedback').textContent, payload: JSON.parse(await SulsulTravel.TravelBackupUI.state.file.text()) }));
      assert.match(backup.text, /방문 기록·에세이 자료는 지금 열지 못해 담지 않았습니다/);
      assert.equal(backup.payload.places ?? null, null); assert.equal(backup.payload.essays ?? null, null);
      await page.evaluate(() => sessionStorage.removeItem('fault')); await reload(page);
      assert.deepEqual(await records(page), { visits: ['기존', '막힌 동안'], essays: ['기존', '막힌 동안'] });
      await page.waitForFunction(() => /합쳤습니다/.test(document.getElementById('sulsul-global-toast-text')?.textContent || ''));
      // 합친 뒤에 지운 기록이 임시 문서 때문에 되살아나지 않는다.
      await page.evaluate(() => SulsulTravel.PlaceStore.mutate(draft => { draft.visits = draft.visits.filter(v => v.oneLine !== '막힌 동안'); return draft; }));
      await reload(page);
      assert.deepEqual((await records(page)).visits, ['기존']);
    }),
    run('쓰는 도중 저장소가 막혀도 보이던 기록이 사라지지 않는다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base); await started(page);
      await addVisit(page, '기존'); await page.evaluate(() => sessionStorage.setItem('fault', 'throw'));
      await addVisit(page, '뒤');
      assert.deepEqual((await records(page)).visits, ['기존', '뒤']);
      await page.evaluate(() => sessionStorage.removeItem('fault')); await reload(page);
      assert.deepEqual((await records(page)).visits, ['기존', '뒤']);
    }),
    run('손상된 문서는 직전 정상본으로 되돌리고 원문을 남기며 알린다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base); await started(page);
      for (const text of ['하나', '둘', '셋']) await addVisit(page, text);
      await page.evaluate(() => new Promise((resolve, reject) => { const request = indexedDB.open('sulsul-travel-places-v1'); request.onsuccess = () => { const tx = request.result.transaction('places', 'readwrite'); tx.objectStore('places').put({ key: 'doc', json: '{"visits":[' }); tx.oncomplete = () => { request.result.close(); resolve(); }; tx.onerror = reject; }; }));
      await reload(page);
      assert.deepEqual((await records(page)).visits, ['둘', '하나']);
      await page.waitForFunction(() => /직전 상태로 되돌렸습니다/.test(document.getElementById('sulsul-global-toast-text')?.textContent || ''));
      const kept = await page.evaluate(() => new Promise(resolve => { const request = indexedDB.open('sulsul-travel-places-v1'); request.onsuccess = () => { const all = request.result.transaction('places').objectStore('places').getAll(); all.onsuccess = () => { request.result.close(); resolve(all.result.filter(row => row.key.startsWith('corrupt_')).map(row => row.json)); }; }; }));
      assert.deepEqual(kept, ['{"visits":[']);
    }),
    run('두 저장소가 응답하지 않아도 여행은 열린다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base); await page.evaluate(() => sessionStorage.setItem('fault', 'hang'));
      await reload(page);
      assert.equal(await page.locator('#view-hub').isVisible(), true);
      await page.waitForFunction(() => SulsulTravel.PlaceStore.isLoaded());
      await addVisit(page, '임시');
      assert.deepEqual((await records(page)).visits, ['임시']);
    }),
    run('글꼴 서버가 응답하지 않아도 화면이 나오고 앱이 시작한다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base, { waitUntil: 'commit' }); await started(page);
      assert.equal(await page.evaluate(() => document.documentElement.hasAttribute('data-booting')), false);
      assert.equal(await page.locator('#app-boot-status').isVisible(), false);
    }, { external: 'hang' }),
    run('스크립트를 받는 동안은 안내만 보이고, 받지 못하면 복구 창이 나온다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base, { waitUntil: 'commit' });
      await page.locator('#app-boot-status').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#view-hub').isVisible(), false);
      releaseApp();
      await page.locator('#app-shell-recovery').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#app-boot-status').isVisible(), false);
    }, { route: context => context.route('**/js/app/main.js*', async request => { await appHeld; await request.abort(); }) }),
    ...['trip-commands', 'modal-control'].map(name => run(`${name}.js만 받지 못해도 반쪽으로 시작하지 않고 복구 창이 나온다`, async ({ newPage, errors }) => {
      const page = await newPage(); await page.goto(base);
      await page.locator('#app-shell-recovery').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => SulsulShell.started), false);
      // 빠진 이름 때문에 main.js가 멈추는 것은 예상한 오류다. 다른 오류는 실패로 센다.
      assert.deepEqual(errors.splice(0).filter(message => !/^(closeModal|TripRepository) is not defined$/.test(message)), []);
    }, { route: context => context.route(`**/js/app/${name}.js*`, request => request.abort()) })),
    run('복원 확인 창은 방문 기록·에세이도 바뀐다고 알리고 실제로 바꾼다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base); await started(page);
      await addVisit(page, '백업본'); await addEssay(page, '백업본');
      const text = await page.evaluate(async () => (await SulsulTravel.TravelBackupUI.collect()).json);
      await addVisit(page, '나중'); await addEssay(page, '나중');
      let asked = ''; page.on('dialog', dialog => { asked = dialog.message(); dialog.accept(); });
      await page.evaluate(async json => { SulsulTravel.TravelBackupUI.previewText(json); await SulsulTravel.TravelBackupUI.apply(); }, text);
      assert.match(asked, /방문 기록 2건 → 1건, 에세이 2편 → 1편/);
      assert.deepEqual(await records(page), { visits: ['백업본'], essays: ['백업본'] });
      // 여행은 복원했지만 곁가지 저장에 실패한 경우를 사실대로 알린다.
      await page.evaluate(json => { sessionStorage.setItem('fault', 'throw'); SulsulTravel.TravelBackupUI.previewText(json); return SulsulTravel.TravelBackupUI.apply(); }, text);
      assert.match(await page.locator('#backup-restore-feedback').textContent(), /여행은 복원했습니다\. 방문 기록\(.*에세이\(.*기존 자료가 그대로/);
    }),
    run('알림에 들어온 사용자 글은 태그로 해석하지 않는다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base); await started(page);
      await page.evaluate(() => showToast("'<img src=x onerror=window.__hit=1>' 지역을 추가했습니다."));
      assert.match(await toast(page), /<img src=x/);
      assert.equal(await page.locator('#sulsul-global-toast img').count(), 0);
      assert.equal(await page.evaluate(() => window.__hit), undefined);
    }),
    run('환율 계산기의 통화 선택은 입력칸 안에 있고 결과를 가리지 않는다', async ({ newPage }) => {
      const page = await newPage(); await page.goto(base); await started(page); page.on('dialog', d => d.accept());
      await page.evaluate(async () => { await addDemoTrip(); openTripWorkspace(State.trips[0].id); switchTab('expenses'); });
      for (const width of [360, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        const box = await page.evaluate(() => { const rect = element => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }; return { input: rect(document.getElementById('quick-calc-input')), select: rect(document.getElementById('quick-calc-curr')), result: rect(document.getElementById('quick-calc-result')) }; });
        assert.ok(box.select.left > box.input.left && box.select.right <= box.input.right && box.select.bottom <= box.input.bottom, `${width}: ${JSON.stringify(box)}`);
        assert.ok(box.result.top >= box.select.bottom || box.result.left >= box.select.right, `${width}: ${JSON.stringify(box)}`);
      }
    })
  ]);

  await browser.close(); server.close();
  const failed = results.filter(result => !result.passed);
  console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 2));
  process.exit(failed.length ? 1 : 0);
})();
