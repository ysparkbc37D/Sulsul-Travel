/* 여행 레벨 시스템 브라우저 회귀 (v2.5.5).
 * 1) 가상 예제만 있을 때는 Lv.1 · 0 XP로 유지되고 제외 안내가 보인다.
 * 2) 실제 여행 데이터가 있으면 허브 상단 #hub-level-banner에 레벨·칭호·XP가 반영되고 클릭 시 #modal-travel-level이 열린다.
 * 3) 320×568 초소형 모바일·3종 테마에서 배지와 모달이 가로/세로로 잘리지 않고 Esc로 정상 닫힌다. */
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
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', (mime[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8');
    res.end(content);
  });
});

const realTrip = {
  id: 'lv-real-1',
  title: '유럽·아시아 완주 여행',
  startDate: '2025-05-01',
  endDate: '2025-05-08',
  durationDays: 8,
  countries: ['일본', '태국', '프랑스'],
  cities: ['도쿄', '방콕', '파리'],
  currency: 'KRW',
  activeCurrencies: ['KRW'],
  budget: 2000000,
  revision: 1,
  days: Array.from({ length: 8 }, (_, i) => ({
    id: `lvd-${i + 1}`,
    dayNum: i + 1,
    date: `2025-05-0${i + 1}`,
    city: i < 3 ? '도쿄' : (i < 6 ? '방콕' : '파리'),
    spots: [{ id: `lvs-${i}`, time: '10:00', title: `명소 ${i + 1}`, completed: true }]
  })),
  journals: { '2025-05-01': { text: '첫날 회고입니다.', photos: [] } },
  activityRecords: {},
  momentEntries: [],
  expenses: Array.from({ length: 5 }, (_, i) => ({ id: `lve-${i}`, date: '2025-05-01', title: `식사 ${i}`, curr: 'KRW', amount: 10000, krw: 10000 })),
  exchanges: [],
  checklist: [{ id: 'lvc-1', text: '여권', checked: true }]
};

const sampleTrip = {
  id: 'lv-sample-1',
  isSample: true,
  title: '가상 예제 여행',
  startDate: '2030-04-01',
  endDate: '2030-04-05',
  durationDays: 5,
  countries: ['대만'],
  cities: ['타이베이'],
  days: [{ id: 'sd1', dayNum: 1, date: '2030-04-01', city: '타이베이', spots: [{ id: 'ss1', title: '스팟', completed: true }] }],
  journals: {},
  activityRecords: {},
  momentEntries: [],
  expenses: [],
  checklist: []
};

async function openWithTrips(browser, origin, trips) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await page.addInitScript(seed => {
    localStorage.setItem('st_demo_choice_v1', 'dismissed');
    localStorage.setItem('st_trips_v2', JSON.stringify(seed));
  }, trips);
  await page.goto(origin + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.SulsulShell?.started && Boolean(document.getElementById('btn-hub-travel-level')));
  return { context, page, errors };
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const results = [];

  try {
    // 1. 가상 예제만 있을 때: Lv.1 · 0 XP + 제외 안내
    {
      const { context, page, errors } = await openWithTrips(browser, origin, [sampleTrip]);
      try {
        const badgeText = await page.textContent('#btn-hub-travel-level');
        assert.match(badgeText, /Lv\.1/);
        assert.match(badgeText, /0 XP/);
        await page.click('#btn-hub-travel-level');
        await page.waitForSelector('#modal-travel-level:not(.sheet-closed)');
        const bodyText = await page.textContent('#travel-level-body');
        assert.match(bodyText, /가상 예제는 레벨 계산에서 제외/);
        assert.deepEqual(errors, []);
        results.push({ name: 'sample_only_excluded_from_level', passed: true });
      } finally {
        await context.close();
      }
    }

    // 2. 실제 여행 + 가상 예제 혼합: 실제 여행만 반영, 모달 320x568 무넘침, Esc 닫힘
    {
      const { context, page, errors } = await openWithTrips(browser, origin, [realTrip, sampleTrip]);
      try {
        const computed = await page.evaluate(() => window.SulsulTravel.TravelLevelUI.compute());
        assert.ok(computed.level >= 9, `expected Lv.9+, got Lv.${computed.level}`);
        assert.equal(computed.stats.tripCount, 1);
        assert.equal(computed.stats.sampleExcludedCount, 1);

        const badgeText = await page.textContent('#btn-hub-travel-level');
        assert.ok(badgeText.includes(`Lv.${computed.level}`));
        assert.ok(badgeText.includes(computed.title));

        await page.click('#btn-hub-travel-level');
        await page.waitForSelector('#modal-travel-level:not(.sheet-closed)');

        for (const theme of ['modern', 'light', 'dark']) {
          const geom = await page.evaluate(t => {
            window.SulsulTravel.SettingsUI.setTheme(t);
            const box = document.querySelector('#modal-travel-level .sheet-box').getBoundingClientRect();
            return {
              docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
              clippedRight: box.right > window.innerWidth + 2,
              clippedBottom: box.bottom > window.innerHeight + 2
            };
          }, theme);
          assert.deepEqual(geom, { docOverflow: false, clippedRight: false, clippedBottom: false }, `theme=${theme}`);
        }

        await page.waitForTimeout(380);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.getElementById('modal-travel-level').classList.contains('sheet-closed'));
        assert.deepEqual(errors, []);
        results.push({ name: 'real_trip_level_modal_320x568_and_escape', passed: true });
      } finally {
        await context.close();
      }
    }

    console.log(JSON.stringify({ passed: true, results }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
