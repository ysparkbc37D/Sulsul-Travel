/* 예약 바우처 오프라인 파싱 및 일정 등록 모달(SulsulTravel.VoucherImportUI, v2.5.9) 브라우저 E2E 검증.
 * - 계획 탭 '바우처 등록' 버튼 클릭 -> 항공권+숙소 복수 바우처 텍스트 오프라인 분석 -> 일차 매핑/선택 확인 -> 고정 일정 저장 -> 새로고침 유지
 * - 320x568 초소형 뷰포트 가로 잘림 0, Escape 닫힘, 런타임 오류 0 검증 */
const { chromium } = require('./helpers/playwright.cjs');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const types = {
  '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml'
};

const fixture = () => ({
  id: 'voucher-trip',
  title: '도쿄 바우처 테스트 여행',
  startDate: '2030-05-01',
  endDate: '2030-05-03',
  countries: ['일본'],
  cities: ['도쿄'],
  currency: 'JPY',
  revision: 0,
  days: [
    { id: 'v-d1', date: '2030-05-01', dayNum: 1, city: '도쿄', title: '1일차', spots: [] },
    { id: 'v-d2', date: '2030-05-02', dayNum: 2, city: '도쿄', title: '2일차', spots: [] },
    { id: 'v-d3', date: '2030-05-03', dayNum: 3, city: '도쿄', title: '3일차', spots: [] }
  ],
  expenses: [],
  journals: {},
  checklist: []
});

(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  });
  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 568 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    await context.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.hostname !== 'travel.test') return route.abort();
      const file = path.resolve(root, '.' + u.pathname.replace(/\/$/, '/index.html'));
      if (!file.startsWith(root + path.sep)) return route.fulfill({ status: 403, body: '' });
      fs.readFile(file, (e, b) => e ? route.fulfill({ status: 404, body: '' }) : route.fulfill({
        status: 200,
        contentType: types[path.extname(file)] || 'application/octet-stream',
        body: b
      }));
    });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

    await page.goto('https://travel.test/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.SulsulShell?.started);
    await page.evaluate(async t => {
      State.trips = await TripRepository.saveAll([t]);
      State.activeTripId = t.id;
      switchView('workspace');
      switchTab('plan');
      SulsulTravel.PlanBlocks.setPresentation('timeline');
    }, fixture());
    await page.waitForTimeout(300);

    // 1) 계획 탭에서 바우처 등록 모달 열기 & 고정 모듈 확인
    const frozen = await page.evaluate(() => ({
      parser: Object.isFrozen(SulsulTravel.VoucherParser),
      ui: Object.isFrozen(SulsulTravel.VoucherImportUI)
    }));
    assert.deepEqual(frozen, { parser: true, ui: true });

    await page.locator('#btn-open-voucher-import').click();
    await page.waitForFunction(() => !document.getElementById('modal-voucher-import')?.classList.contains('sheet-closed'));

    // 2) 복수 바우처 텍스트 오프라인 자동 분석
    const sampleText = [
      'KE703 ICN -> NRT 2030-05-01 09:00 ~ 11:20 예약번호: ABC123',
      '',
      '호텔명: 신주쿠 그랜드 호텔',
      '체크인: 2030-05-02 15:00 체크아웃: 2030-05-03',
      '예약번호: HTL889'
    ].join('\n');
    await page.locator('#voucher-input-text').fill(sampleText);
    await page.locator('#btn-voucher-parse').click();
    await page.waitForFunction(() => document.querySelectorAll('#voucher-preview-list > div').length === 2);

    // 320x568 가로 잘림 0 확인
    const clipped = await page.evaluate(() => {
      const m = document.querySelector('#modal-voucher-import section');
      return m ? m.getBoundingClientRect().right > window.innerWidth + 1 : true;
    });
    assert.equal(clipped, false);

    // 3) 선택한 예약 일정에 추가 (commitTripCommand 경유)
    await page.locator('#btn-voucher-apply').click();
    await page.waitForFunction(() => document.getElementById('modal-voucher-import')?.classList.contains('sheet-closed'));

    const saved = await page.evaluate(async () => {
      const rawTrips = JSON.parse(await TripRepository.readRaw());
      const t = rawTrips.find(x => x.id === 'voucher-trip');
      return {
        d1Spots: t.days[0].spots.map(s => ({ title: s.title, time: s.time, fixed: s.fixed, kind: s.kind })),
        d2Spots: t.days[1].spots.map(s => ({ title: s.title, time: s.time, fixed: s.fixed, kind: s.kind }))
      };
    });
    assert.equal(saved.d1Spots.length, 1);
    assert.equal(saved.d1Spots[0].fixed, true);
    assert.equal(saved.d1Spots[0].kind, 'transit');
    assert.match(saved.d1Spots[0].title, /KE703/);

    assert.equal(saved.d2Spots.length, 1);
    assert.equal(saved.d2Spots[0].fixed, true);
    assert.equal(saved.d2Spots[0].kind, 'lodging');
    assert.match(saved.d2Spots[0].title, /신주쿠 그랜드 호텔/);

    // 4) Escape 닫힘 확인 (openModal 300ms 오작동 방지 가드 경과 후)
    await page.locator('#btn-open-voucher-import').click();
    await page.waitForFunction(() => !document.getElementById('modal-voucher-import')?.classList.contains('sheet-closed'));
    await page.waitForTimeout(350);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.getElementById('modal-voucher-import')?.classList.contains('sheet-closed'));

    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, saved }));
  } catch (error) {
    console.error(error);
    console.log(JSON.stringify({ passed: false, error: String(error.message || error).slice(0, 600) }));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
