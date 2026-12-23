/* 나쁜 연결 대비 (v2.7.7): 연결은 됐는데 응답이 없거나 도중에 끊기는 망에서 앱이 열리고, 멈춘 요청이 스스로 끝나는지 본다.
 * 합성 여행과 합성 응답만 쓴다. Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/weak-network.browser.cjs */
const { chromium } = require('./helpers/playwright.cjs');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
let mode = 'normal'; // normal | silent(응답 없음) | stall(머리말과 앞부분만) | broken(503)
const server = http.createServer((req, res) => {
  if (mode === 'silent') return;
  if (mode === 'broken') { res.writeHead(503, { 'Content-Type': 'text/html' }).end('SYNTHETIC_SERVER_ERROR'); return; }
  const pathname = new URL(req.url, 'http://localhost').pathname, file = path.resolve(root, '.' + pathname.replace(/\/$/, '/index.html'));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    if (mode === 'stall') { res.write(data.subarray(0, 2000)); return; }
    res.end(data);
  });
});
const trip = { id: 'weak-network', title: '느린 와이파이 여행', startDate: '2026-10-01', endDate: '2026-10-01', countries: ['가상국'], cities: ['가상도시'], currency: 'KRW', budget: 0, days: [{ title: '첫날', spots: [] }] };

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const results = [];
  const check = async (name, run) => { try { await run(); results.push({ name, passed: true }); } catch (error) { results.push({ name, passed: false, error: error.message }); } };
  const local = route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort();
  const started = page => page.waitForFunction(() => window.SulsulShell?.started === true, null, { timeout: 9000 });
  try {
    // 1. 설치한 앱을 나쁜 연결에서 다시 연다
    for (const [state, label] of [['silent', '응답 없음'], ['stall', '본문이 도중에 끊김'], ['broken', '서버 오류 503']]) {
      await check(`${label}: 저장된 앱이 열리고 여행이 보인다`, async () => {
        mode = 'normal';
        const context = await browser.newContext({ serviceWorkers: 'allow', viewport: { width: 390, height: 844 } });
        try {
          await context.route('**/*', local);
          const page = await context.newPage();
          await page.goto(origin); await started(page);
          await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
          await page.evaluate(value => TripRepository.saveAll([value]), trip);
          await page.close();
          mode = state;
          const again = await context.newPage(), at = Date.now();
          again.setDefaultTimeout(9000);
          await again.goto(origin, { waitUntil: 'commit', timeout: 9000 }); await started(again);
          assert.ok(Date.now() - at < 8000, `${Date.now() - at}ms`);
          assert.equal(await again.evaluate(() => State.trips[0]?.title), trip.title);
          assert.equal(await again.locator('#app-shell-recovery, #sulsul-boot-watchdog').count(), 0);
        } finally { server.closeAllConnections(); await context.close(); }
      });
    }

    // 2. 멈춘 요청. 긴 제한 시간(7초 이상)은 검사에서만 0.3초로 줄인다.
    mode = 'normal';
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    await context.route('**/*', local);
    const page = await context.newPage(), alerts = [];
    page.on('dialog', dialog => { alerts.push(dialog.message()); void dialog.accept(); });
    await page.goto(origin); await started(page);
    await page.evaluate(value => {
      State.trips = [value]; State.geminiKey = 'synthetic-key';
      document.getElementById('cfg-github-pat').value = 'synthetic-token'; document.getElementById('cfg-github-gist').value = 'synthetic123';
      const later = window.setTimeout;
      window.setTimeout = (run, ms, ...rest) => later(run, ms >= 7000 ? 300 : ms, ...rest);
      // silent=응답 없음, stall=머리말만 오고 본문이 끊김
      window.useNetwork = kind => {
        window.requests = 0;
        window.fetch = (_url, { signal } = {}) => {
          window.requests += 1;
          const aborted = fail => signal?.addEventListener('abort', () => fail(signal.reason), { once: true });
          if (kind === 'silent') return new Promise((_, reject) => aborted(reject));
          return Promise.resolve(new Response(new ReadableStream({ start(stream) { stream.enqueue(new TextEncoder().encode('{"id":')); aborted(error => stream.error(error)); } }), { status: 200 }));
        };
      };
      window.within = work => Promise.race([Promise.resolve(work).then(value => ({ done: true, value }), error => ({ done: true, error: error.code || error.message })), new Promise(resolve => later(() => resolve({ done: false }), 4000))]);
    }, trip);
    for (const kind of ['silent', 'stall']) {
      const label = kind === 'silent' ? '응답 없음' : '본문이 끊김';
      await check(`Gist 백업(${label}): 멈추고 버튼이 돌아오며 연결 안내가 나온다`, async () => {
        alerts.length = 0;
        const result = await page.evaluate(async value => { useNetwork(value); const out = await within(SulsulTravel.GistSync.push()); return { ...out, disabled: document.getElementById('btn-gist-push').disabled, requests: window.requests }; }, kind);
        assert.deepEqual(result, { done: true, value: false, disabled: false, requests: 1 });
        assert.match(alerts.join(), /응답이 없어 백업을 멈췄습니다/); assert.doesNotMatch(alerts.join(), /PAT/);
      });
      await check(`Gist 복원(${label}): 멈추고 버튼이 돌아오며 여행은 그대로다`, async () => {
        alerts.length = 0;
        const result = await page.evaluate(async value => { useNetwork(value); const out = await within(SulsulTravel.GistSync.pull()); return { ...out, disabled: document.getElementById('btn-gist-pull').disabled, trips: State.trips.length }; }, kind);
        assert.deepEqual(result, { done: true, value: false, disabled: false, trips: 1 });
        assert.match(alerts.join(), /응답이 없어 멈췄습니다/);
      });
      await check(`AI(${label}): 제한 시간 안에 실패를 알린다`, async () => {
        const result = await page.evaluate(async value => { useNetwork(value); return within(SulsulTravel.AiEngine.callGemini('합성 질문', { timeoutMs: 200 })); }, kind);
        assert.deepEqual(result, { done: true, error: 'ALL_AI_MODELS_FAILED' });
      });
      await check(`환율(${label}): 갱신 버튼이 돌아온다`, async () => {
        const result = await page.evaluate(async value => { useNetwork(value); const out = await within(SulsulTravel.ExchangeUI.refreshLiveRates(true)); return { done: out.done, error: out.error, disabled: Boolean(document.getElementById('btn-refresh-rates')?.disabled) }; }, kind);
        assert.deepEqual(result, { done: true, error: undefined, disabled: false });
      });
    }
    await check('GitHub가 거절하면 예전처럼 토큰 권한을 안내한다', async () => {
      alerts.length = 0;
      await page.evaluate(() => { window.fetch = async () => new Response('{"message":"Bad credentials"}', { status: 401 }); return SulsulTravel.GistSync.push(); });
      assert.match(alerts.join(), /Bad credentials[\s\S]*PAT/);
    });
    await context.close();
  } finally { await browser.close(); }
  const failed = results.filter(result => !result.passed);
  console.log(JSON.stringify({ suite: 'weak-network.browser.cjs', passed: !failed.length, results }, null, 2));
  if (failed.length) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { server.closeAllConnections(); server.close(); });
