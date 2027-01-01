/* 로컬 '내 중력맵' 브라우저 E2E 검증 (v3.1.0):
 * 1) 빈 상태에서 열면 0건 안내 + 예시 중력맵 미리보기(실제 집계 0건 유지, [예시] 표기)
 * 2) 실제 발자국(재방문)·찜·해외 방문·에세이를 남기면 궤도 행성으로 배치되고 가까운 순서에 반영
 * 3) 행성을 누르면 이유 한 줄(점수 숫자 비노출)과 연결된 내 에세이 목록이 보이고 에세이로 이동 가능
 * 4) 범위 필터(전체/국내/해외/찜) 전환, 키보드 Enter 선택, 누적 통계 진입점
 * 5) 320px/390px/1280px × 3테마 가로 넘침 0 및 44px 터치 경계 + JS 오류 0건
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/gravity-map.browser.cjs */
const { chromium } = require('./helpers/playwright.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const root = path.resolve(__dirname, '..');
const mime = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.mjs': 'application/javascript', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'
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

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const errors = [];
  const results = [];
  const check = async (name, fn) => {
    try { results.push({ name, passed: true, details: await fn() }); }
    catch (error) { results.push({ name, passed: false, error: error.stack || error.message }); }
  };

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text())) errors.push(msg.text()); });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());

    await page.goto(origin + '/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.PlaceStore?.isLoaded?.() && SulsulTravel.EssayStore?.isLoaded?.());
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' });

    await check('1. 빈 상태 안내와 예시 중력맵 미리보기(실제 0건 유지)', async () => {
      await page.locator('#btn-hub-open-gravity-map').click();
      await page.waitForFunction(() => !document.getElementById('modal-gravity-map')?.classList.contains('sheet-closed'));
      assert.match(await page.locator('#gravity-map-modal-body').textContent(), /아직 떠오른 행성이 없습니다/);

      await page.locator('#gm-sample-toggle').click();
      assert.equal(await page.locator('#gm-orbit-svg .gm-planet').count(), 5);
      assert.match(await page.locator('#gm-basis-note').textContent(), /예시 미리보기/);
      assert.match(await page.locator('.gm-scopes button[data-scope="all"]').textContent(), /0/);
      assert.match(await page.locator('#gm-selected-card').textContent(), /\[예시\]/);
      await page.evaluate(() => SulsulTravel.GravityMapUI.close());
      return { samplePlanets: 5 };
    });

    await check('2. 실제 기록 반영 · 행성 선택 · 이유 한 줄 · 연결 에세이 이동 · 범위 필터', async () => {
      await page.evaluate(async () => {
        await SulsulTravel.PlaceStore.mutate(state => {
          let next = SulsulTravel.TravelPlaces.createVisit(state, { regionId: 'kr-39-02', date: '2026-10-03', companion: '혼자', revisit: true, recommend: true, oneLine: '제주의 가을 바람', tags: ['섬', '온천'] }).state;
          next = SulsulTravel.TravelPlaces.createVisit(next, { regionId: 'kr-39-02', date: '2026-10-15', companion: '혼자', revisit: true, oneLine: '다시 찾은 애월', tags: ['섬', '온천'] }).state;
          next = SulsulTravel.TravelPlaces.toggleWishlist(next, 'kr-37-17', { reason: '겨울 섬 여행' }).state;
          next = SulsulTravel.TravelPlaces.createVisit(next, { regionId: 'country:JP', date: '2026-04-02', oneLine: '교토 벚꽃' }).state;
          return next;
        });
        await SulsulTravel.EssayStore.mutate(state => SulsulTravel.TravelEssays.createEssay(state, {
          regionId: 'kr-39-02',
          title: '제주 가을 에세이',
          oneLine: '바람 사이에서 쉰 하루',
          body: '섬과 온천이 참 좋았다.',
          date: '2026-10-15'
        }).state);
        SulsulTravel.VisitMapUI.refreshAllViews();
      });

      await page.locator('#btn-hub-open-gravity-map').click();
      await page.waitForFunction(() => !document.getElementById('modal-gravity-map')?.classList.contains('sheet-closed'));
      assert.equal(await page.locator('#gm-orbit-svg .gm-planet').count(), 3);
      assert.match(await page.locator('#gm-selected-card').textContent(), /제주시/);
      assert.match(await page.locator('#gm-selected-card').textContent(), /에세이 1편/);
      assert.doesNotMatch(await page.locator('#gm-selected-card').textContent(), /점수|score/i);

      // 범위 필터: 해외 / 찜 / 전체
      await page.locator('.gm-scopes button[data-scope="overseas"]').click();
      assert.equal(await page.locator('#gm-orbit-svg .gm-planet').count(), 1);
      await page.locator('.gm-scopes button[data-scope="wishlist"]').click();
      assert.equal(await page.locator('#gm-orbit-svg .gm-planet').count(), 1);
      assert.match(await page.locator('#gm-selected-card').textContent(), /울릉군/);
      await page.locator('.gm-scopes button[data-scope="all"]').click();

      // 키보드 Enter로 제주시 행성 선택 -> 연결 에세이 열기
      await page.locator('#gm-orbit-svg .gm-planet[data-region-id="kr-39-02"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => /제주시/.test(document.getElementById('gm-selected-card')?.textContent || ''));
      await page.locator('#gm-selected-card [data-on-click="gravityMap.openEssay"]').click();
      await page.waitForFunction(() => !document.getElementById('modal-essays')?.classList.contains('sheet-closed'));
      assert.match(await page.locator('#es-detail-title').textContent(), /제주 가을 에세이/);
      await page.evaluate(() => SulsulTravel.EssayUI.close());
      return { verified: true };
    });

    await check('3. 누적 통계 진입점과 320/390/1280 × 3테마 가로 넘침 0 및 44px 터치 경계', async () => {
      await page.locator('#header-btn-analytics').click();
      await page.waitForFunction(() => !document.getElementById('modal-analytics')?.classList.contains('sheet-closed'));
      await page.locator('#btn-stat-open-gravity-map').click();
      await page.waitForFunction(() => !document.getElementById('modal-gravity-map')?.classList.contains('sheet-closed'));
      await page.evaluate(() => { closeModal('modal-gravity-map', true); closeModal('modal-analytics', true); });

      const matrix = [];
      for (const theme of ['modern', 'deepblack', 'lightgray']) {
        for (const [w, h] of [[320, 568], [390, 844], [1280, 800]]) {
          await page.setViewportSize({ width: w, height: h });
          await page.evaluate(t => { SulsulTravel.SettingsUI.setTheme(t); switchView('hub'); }, theme);
          const hub = await page.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > innerWidth,
            btnH: Math.round(document.getElementById('btn-hub-open-gravity-map')?.getBoundingClientRect().height || 0)
          }));
          assert.equal(hub.overflow, false, `hub overflow ${theme} ${w}`);
          assert.ok(hub.btnH >= 44, `hub button height < 44: ${hub.btnH}`);

          await page.locator('#btn-hub-open-gravity-map').click();
          const modal = await page.evaluate(() => {
            const box = document.querySelector('#modal-gravity-map .sheet-box');
            const rect = box.getBoundingClientRect();
            const scopes = [...document.querySelectorAll('#modal-gravity-map .gm-scopes button')].map(b => Math.round(b.getBoundingClientRect().height));
            return {
              scrollOverflow: box.scrollWidth > box.clientWidth + 1,
              rightOverflow: rect.right > innerWidth + 1,
              minScopeH: Math.min(...scopes)
            };
          });
          assert.equal(modal.scrollOverflow, false, `gravity modal overflow ${theme} ${w}`);
          assert.equal(modal.rightOverflow, false, `gravity modal right overflow ${theme} ${w}`);
          assert.ok(modal.minScopeH >= 44, `scope button height < 44: ${modal.minScopeH}`);
          await page.evaluate(() => SulsulTravel.GravityMapUI.close());
          matrix.push({ theme, w, hubBtnH: hub.btnH, minScopeH: modal.minScopeH });
        }
      }
      return { matrixCount: matrix.length };
    });

    await check('4. 페이지 JavaScript 오류 0건', async () => {
      assert.deepEqual(errors, []);
      return errors;
    });

    const summary = { passed: results.every(r => r.passed), results };
    console.log(JSON.stringify(summary, null, 2));
    if (!summary.passed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => server.close());
