/* 읽기 쉬움(v2.7.6): 실제 테마 세 가지에서 글자 대비를 재고, 좁은 화면에서 숫자와 단추가 칸 안에 있는지 본다.
 * 1) 화면·창마다 보이는 글자의 대비가 4.5:1(큰 글자 3:1) 이상이고 가로로 넘치지 않는다.
 * 2) 오늘 카드는 완료를 제목 줄에 두고, 팁을 펼쳐도 완료 단추가 움직이지 않는다(v3.0.1).
 * 3) 320px에서 빠른 금액 단추·지갑·통계 숫자가 칸을 벗어나거나 잘리지 않는다.
 * 4) 저장 공간 화면은 항목과 값을 두 칸으로 나눈다. */
const { chromium } = require('./helpers/playwright.cjs');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

// 페이지 안에서 돈다. 배경이 그림(그러데이션)인 글자는 계산할 수 없어 건너뛴다.
function audit(selector) {
  const parse = text => { const m = text.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : [0, 0, 0, 0]; };
  const light = color => { const f = color.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const backdrop = element => {
    const stack = [];
    for (let n = element; n; n = n.parentElement) {
      const style = getComputedStyle(n);
      if (style.backgroundImage !== 'none') return null;
      const color = parse(style.backgroundColor);
      if (color[3] > 0) { stack.push(color); if (color[3] >= 1) break; }
    }
    return stack.reverse().reduce((base, color) => over(color, base), document.documentElement.dataset.theme === 'deepblack' ? [8, 11, 18, 1] : [255, 255, 255, 1]);
  };
  const root = document.querySelector(selector), walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), low = new Set();
  let measured = 0;
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim(), element = walker.currentNode.parentElement;
    if (!/[\p{L}\p{N}]/u.test(text)) continue;
    const box = element.getBoundingClientRect(), style = getComputedStyle(element);
    if (!box.width || !box.height || style.visibility === 'hidden' || element.closest('.sheet-closed,[hidden],[disabled],[aria-disabled=true]')) continue;
    const back = backdrop(element);
    if (!back) continue;
    let opacity = 1;
    for (let n = element; n; n = n.parentElement) opacity *= +getComputedStyle(n).opacity;
    const color = parse(style.color); color[3] *= opacity;
    const a = light(over(color, back)), b = light(back), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    const px = parseFloat(style.fontSize), large = px >= 24 || (px >= 18.66 && +style.fontWeight >= 700);
    measured++;
    if (ratio < (large ? 3 : 4.5)) low.add(`${ratio.toFixed(2)} ${text.slice(0, 24)}`);
  }
  return { low: [...low], measured, wide: document.documentElement.scrollWidth > innerWidth + 1 };
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const results = [], errors = [];
  const check = async (name, run) => { try { results.push({ name, passed: true, details: await run() }); } catch (error) { results.push({ name, passed: false, error: String(error?.stack || error).slice(0, 900) }); } };
  const open = async (width, theme) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block', timezoneId: 'Asia/Seoul' });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'travel.test') return route.abort();
      const file = path.resolve(ROOT, '.' + url.pathname.replace(/\/$/, '/index.html'));
      return fs.readFile(file, (error, body) => error ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body }));
    });
    const page = await context.newPage();
    page.on('dialog', dialog => dialog.accept());
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('https://travel.test/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.SulsulShell?.started);
    await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}#sulsul-global-toast{display:none!important}' });
    await page.evaluate(async name => { SulsulTravel.SettingsUI.setTheme(name); await addDemoTrip(); await TripRepository.idle(); }, theme);
    return { context, page };
  };
  const tab = async (page, name) => { await page.evaluate(id => switchTab(id), name); await page.waitForTimeout(150); };

  const auditTheme = async (theme, width) => {
    const { context, page } = await open(width, theme);
    const problems = {}; let measured = 0;
    const look = async (name, selector) => {
      const found = await page.evaluate(audit, selector);
      measured += found.measured;
      if (found.low.length || found.wide) problems[name] = found;
    };
    try {
      await page.evaluate(() => switchView('hub')); await page.waitForTimeout(150); await look('hub', '#view-hub');
      await page.evaluate(() => openTripWorkspace(State.trips[0].id));
      for (const name of ['plan', 'today', 'expenses', 'journal', 'checklist', 'sync']) { await tab(page, name); await look(name, '#view-workspace'); }
      const sheet = async (name, selector, run) => {
        await run(); await page.waitForSelector(`${selector}:not(.sheet-closed)`); await page.waitForTimeout(150);
        await look(name, selector); await page.evaluate(id => closeModal(id, true), selector.slice(1));
      };
      for (const kind of ['data', 'ai', 'theme']) await sheet(`settings-${kind}`, '#modal-settings', () => page.evaluate(k => SulsulTravel.SettingsUI.open(k), kind));
      await tab(page, 'expenses');
      await sheet('expense', '#modal-expense', () => page.locator('.expense-quick .expense-add-action').click());
      await sheet('analytics', '#modal-analytics', () => page.evaluate(() => SulsulTravel.LifetimeAnalytics.open()));
      assert.deepEqual(problems, {});
      assert(measured > 300, `잰 글자가 너무 적다: ${measured}`);
      return { measured };
    } finally { await context.close(); }
  };
  try {
    await Promise.all([['modern', 390], ['lightgray', 390], ['deepblack', 390], ['modern', 320]].map(([theme, width]) =>
      check(`${theme} ${width}px: 글자 대비가 4.5:1 이상이고 가로로 넘치지 않는다`, () => auditTheme(theme, width))));

    await check('오늘 카드는 완료를 제목 줄에 두고, 팁을 펼쳐도 완료 단추가 움직이지 않는다', async () => {
      const { context, page } = await open(390, 'modern');
      try {
        await page.evaluate(() => openTripWorkspace(State.trips[0].id)); await tab(page, 'today');
        const card = page.locator('#today-overview-container .companion-spot:has(> .companion-tip)').first();
        const read = () => card.evaluate(foot => { const s = foot.querySelector('.companion-tip > summary').getBoundingClientRect(), b = foot.querySelector('.companion-spot-actions button').getBoundingClientRect(); return { tipTop: Math.round(s.top), doneTop: Math.round(b.top), tipHeight: Math.round(s.height), doneHeight: Math.round(b.height), doneRight: Math.round(b.right) }; });
        const closed = await read();
        assert(closed.doneTop + closed.doneHeight <= closed.tipTop + 8, JSON.stringify(closed));
        assert(closed.tipHeight >= 44 && closed.doneHeight >= 44, JSON.stringify(closed));
        await card.locator('.companion-tip > summary').click();
        const opened = await read();
        assert(Math.abs((opened.tipTop - opened.doneTop) - (closed.tipTop - closed.doneTop)) <= 1 && opened.doneRight <= 390, JSON.stringify({ closed, opened }));
        const before = await page.evaluate(() => getActiveTrip().days[0].spots.filter(s => SulsulTravel.LiveItinerary.active(s)).length);
        await card.locator('.companion-spot-actions button').first().click(); await page.waitForTimeout(400);
        const height = await page.evaluate(() => document.querySelector('#today-overview-container').getBoundingClientRect().height);
        return { closed, opened, before, height: Math.round(height) };
      } finally { await context.close(); }
    });

    await check('320px: 빠른 금액 단추·지갑·통계 숫자가 칸 안에 있다', async () => {
      const { context, page } = await open(320, 'modern');
      const outside = (parent, child) => page.evaluate(([p, c]) => [...document.querySelectorAll(p)].flatMap(box => { const style = getComputedStyle(box), rect = box.getBoundingClientRect(), right = rect.right - parseFloat(style.paddingRight); return [...box.querySelectorAll(c)].filter(e => e.getBoundingClientRect().right > right + 1).map(e => e.textContent.trim().slice(0, 20)); }), [parent, child]);
      try {
        await page.evaluate(() => openTripWorkspace(State.trips[0].id)); await tab(page, 'expenses');
        assert.deepEqual(await outside('.quick-calc-amounts', 'button'), []);
        const amounts = await page.evaluate(() => { const card = document.getElementById('quick-currency-converter').getBoundingClientRect(); return [...document.querySelectorAll('.quick-calc-amounts button')].map(e => e.getBoundingClientRect()).map(r => r.width >= 44 && r.left > card.left && r.right < card.right); });
        assert.deepEqual(amounts, [true, true, true, true]);
        assert.deepEqual(await outside('.wallet-card', 'button,.wallet-balance,.exp-wallet-krw'), []);
        const lines = await page.evaluate(() => [...document.querySelectorAll('.wallet-balance')].map(e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))));
        assert(lines.length > 0 && lines.every(n => n === 1), JSON.stringify(lines));
        await page.evaluate(() => SulsulTravel.LifetimeAnalytics.open()); await page.waitForTimeout(200);
        const columns = await page.evaluate(() => getComputedStyle(document.querySelector('.lifetime-stat-grid')).gridTemplateColumns.split(' ').length);
        assert.equal(columns, 2);
        return { lines, columns };
      } finally { await context.close(); }
    });

    await check('저장 공간 화면은 항목과 값을 두 칸으로 나눈다', async () => {
      const { context, page } = await open(390, 'modern');
      try {
        await page.evaluate(() => SulsulTravel.SettingsUI.open('data'));
        await page.waitForSelector('#storage-health-list dt', { state: 'attached' });
        await page.click('#storage-health details > summary'); // 자세한 항목은 접혀 있다(v3.0.1)
        const rows = await page.evaluate(() => { const list = document.getElementById('storage-health-list'); return [...list.querySelectorAll('dt')].map(dt => ({ dtRight: dt.getBoundingClientRect().right, ddLeft: dt.nextElementSibling.getBoundingClientRect().left, sameTop: Math.abs(dt.getBoundingClientRect().top - dt.nextElementSibling.getBoundingClientRect().top) <= 1 })); });
        assert(rows.length >= 4 && rows.every(r => r.ddLeft > r.dtRight && r.sameTop), JSON.stringify(rows));
        return { rows: rows.length };
      } finally { await context.close(); }
    });
    await check('화면 오류가 없다', async () => assert.deepEqual(errors, []));
  } finally { await browser.close(); }
  const passed = results.every(result => result.passed);
  console.log(JSON.stringify({ passed, results }, null, 2));
  if (!passed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
