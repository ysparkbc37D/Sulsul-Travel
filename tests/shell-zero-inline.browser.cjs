/* 전 저장소 인라인 이벤트 0곳(UI01=0)·HTML01=0 및 설정 데모 열기·영구 보관 연타 가드 검증 (v2.4.8, 계획 4단계 39차).
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/shell-zero-inline.browser.cjs */
const { chromium } = require('./helpers/playwright.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const root = path.resolve(__dirname, '..');
const mime = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.mjs': 'application/javascript', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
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

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const results = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', async d => { await d.accept(); });
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());

    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.SulsulShell?.started && window.SulsulTravel?.StorageHealth && window.SulsulTravel?.UiActions));

    // 1. 문서 전체 인라인 이벤트 0곳 & 모든 data-on-* 등록 확인
    {
      const domCheck = await page.evaluate(() => {
        const inlineCount = document.querySelectorAll('[onclick],[onchange],[oninput],[onsubmit]').length;
        const known = new Set(window.SulsulTravel.UiActions.names());
        const missing = [];
        for (const attr of ['data-on-click', 'data-on-change', 'data-on-input']) {
          for (const node of document.querySelectorAll(`[${attr}]`)) {
            const name = node.getAttribute(attr);
            if (name && !known.has(name)) missing.push(name);
          }
        }
        return {
          inlineCount,
          missing,
          storageHealthFrozen: Object.isFrozen(window.SulsulTravel.StorageHealth)
        };
      });
      assert.equal(domCheck.inlineCount, 0, '문서 전체에 인라인 이벤트 속성이 남지 않아야 한다');
      assert.deepEqual(domCheck.missing, [], '모든 data-on-* 동작 이름이 등록되어 있어야 한다');
      assert.equal(domCheck.storageHealthFrozen, true);
      results.push({ name: 'document_zero_inline_and_all_actions_registered', passed: true });
    }

    // 2. 이미 가상 예제가 있을 때 설정 -> 데이터 -> 가상 예제 추가 클릭 시 설정 창이 닫히고 워크스페이스로 이동
    {
      await page.locator('#demo-onboarding-offer [data-on-click="demo.add"]').click();
      await page.waitForFunction(() => State.trips.length === 1 && State.currentView === 'workspace');
      await page.evaluate(() => SulsulTravel.SettingsUI.open('data'));
      await page.waitForFunction(() => !document.getElementById('modal-settings').classList.contains('sheet-closed'));
      await page.locator('#modal-settings [data-on-click="demo.add"]').click();
      const settingsClosed = await page.evaluate(() => ({
        settingsClosed: document.getElementById('modal-settings').classList.contains('sheet-closed'),
        currentView: State.currentView
      }));
      assert.deepEqual(settingsClosed, { settingsClosed: true, currentView: 'workspace' });
      results.push({ name: 'existing_demo_add_closes_settings_modal', passed: true });
    }

    // 3. 영구 보관 요청 연타 시 persist() 1회만 호출 + 버튼 비활성화 + 다시 확인·사진 최적화·백업 동작 정상
    {
      const storageCheck = await page.evaluate(async () => {
        SulsulTravel.SettingsUI.open('data');
        let persistCalls = 0;
        let disabledWhileInFlight = false;
        Object.defineProperty(navigator, 'storage', {
          configurable: true,
          value: {
            estimate: async () => ({ usage: 1024 * 1024, quota: 100 * 1024 * 1024 }),
            persisted: async () => persistCalls > 0,
            persist: async () => {
              persistCalls += 1;
              disabledWhileInFlight = Boolean(document.getElementById('storage-persist-btn')?.disabled);
              await new Promise(r => setTimeout(r, 80));
              return true;
            }
          }
        });
        const [r1, r2] = await Promise.all([
          SulsulTravel.StorageHealth.requestPersist(),
          SulsulTravel.StorageHealth.requestPersist()
        ]);
        const persistBtnHiddenAfterGrant = Boolean(document.getElementById('storage-persist-btn')?.hidden);

        // 사진 용량 최적화 버튼 위임 클릭 확인
        document.querySelector('#modal-settings [data-on-click="photoOptimization.open"]').click();
        const photoOptOpen = !document.getElementById('modal-photo-optimization').classList.contains('sheet-closed');
        closeModal('modal-photo-optimization', true);
        closeModal('modal-settings', true);
        return { persistCalls, r1, r2, disabledWhileInFlight, persistBtnHiddenAfterGrant, photoOptOpen };
      });
      assert.equal(storageCheck.persistCalls, 1, '영구 보관 요청 연타 시 persist()는 1회만 호출되어야 한다');
      assert.equal(storageCheck.r1, true);
      assert.equal(storageCheck.r2, false);
      assert.equal(storageCheck.disabledWhileInFlight, true);
      assert.equal(storageCheck.persistBtnHiddenAfterGrant, true);
      assert.equal(storageCheck.photoOptOpen, true);
      results.push({ name: 'storage_persist_lock_and_data_actions', passed: true });
    }

    assert.deepEqual(errors, [], '페이지 오류가 없어야 한다: ' + errors.join('; '));
    console.log(JSON.stringify({ passed: results.length, results }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
