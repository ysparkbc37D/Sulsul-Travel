/* UI/UX 워스트 케이스 회귀 (v2.5.4): 320×568 초소형 모바일 뷰포트 + 공백 없는 초장문/URL +
 * 25일·8통화 대량 데이터 + 0일·0스팟·0국가 완전 빈 여행 + 3종 테마(modern/light/dark)에서
 * 27개 주요 화면·모달의 가로 잘림(offender=0)·문서 넘침(0)·NaN/undefined 누출(0)·페이지 오류(0)를 검증한다. */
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

const LONG_WORD = '초장문공백없는테스트여행제목입니다https://example.com/very/long/path/without/spaces/1234567890';
const extremeTrip = {
  id: 'wc-extreme',
  title: LONG_WORD,
  subtitle: LONG_WORD,
  startDate: '2026-12-06',
  endDate: '2026-12-30',
  durationDays: 25,
  countries: ['일본', '태국', '베트남', '프랑스', '스페인', '미국', '아르헨티나'],
  cities: ['도쿄', '방콕', '다낭', '파리', '바르셀로나', '뉴욕', '부에노스아이레스', LONG_WORD.slice(0, 35)],
  currency: 'VND',
  activeCurrencies: ['KRW', 'VND', 'JPY', 'USD', 'EUR', 'THB', 'ARS', 'GBP'],
  budget: 999999999,
  revision: 1,
  days: Array.from({ length: 25 }, (_, i) => ({
    id: `ed-${i + 1}`,
    dayNum: i + 1,
    date: new Date(Date.UTC(2026, 11, 6 + i)).toISOString().slice(0, 10),
    city: i === 0 ? LONG_WORD.slice(0, 30) : ['도쿄', '방콕', '파리'][i % 3],
    title: `Day ${i + 1} ${LONG_WORD.slice(0, 32)}`,
    spots: i === 0 ? [
      { id: 'es-1', time: '09:00~11:30', title: LONG_WORD, desc: LONG_WORD, tip: LONG_WORD, cost: '999,999,999 VND', cat: 'tour', completed: false, fixed: true },
      { id: 'es-2', time: '12:00', title: '점심 ' + LONG_WORD.slice(0, 40), cat: 'meal', completed: true }
    ] : [{ id: `es-d${i}`, time: '10:00', title: `일정 ${i + 1}`, cat: 'tour' }]
  })),
  journals: { '2026-12-06': { text: LONG_WORD, photos: [] } },
  activityRecords: {},
  momentEntries: [{ id: 'em-1', source: 'capsule', date: '2026-12-06', dayIndex: 0, time: '10:00', text: LONG_WORD, mood: 'happy', photos: [], photoThumbnails: [], mediaIds: [], visibility: 'private' }],
  expenses: [
    { id: 'ex-1', date: '2026-12-06', title: LONG_WORD, curr: 'VND', amount: 999999999, krw: 55000000, cat: 'meal', paymentSource: 'wallet_curr', walletCurr: 'VND' },
    { id: 'ex-2', date: '2026-12-06', title: '초거액 항공권', curr: 'USD', amount: 99999.99, krw: 135000000, cat: 'transport', paymentSource: 'wallet_krw', walletCurr: 'KRW' }
  ],
  exchanges: [
    { id: 'xc-1', date: '2026-12-06', fromCurr: 'KRW', fromAmount: 50000000, toCurr: 'VND', toAmount: 900000000, rate: 0.055, memo: LONG_WORD }
  ],
  checklist: [
    { id: 'ec-1', text: LONG_WORD, cat: '서류', urgent: true, checked: false },
    { id: 'ec-2', text: '짧은 준비물', cat: '전자기기', urgent: false, checked: true }
  ]
};

const emptyTrip = {
  id: 'wc-empty',
  title: '완전 빈 여행',
  startDate: '',
  endDate: '',
  durationDays: 0,
  countries: [],
  cities: [],
  currency: 'KRW',
  activeCurrencies: ['KRW'],
  budget: 0,
  revision: 1,
  days: [],
  journals: {},
  activityRecords: {},
  momentEntries: [],
  expenses: [],
  exchanges: [],
  checklist: []
};

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });

  try {
    const context = await browser.newContext({ viewport: { width: 320, height: 568 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await page.addInitScript(trips => {
      localStorage.setItem('st_demo_choice_v1', 'dismissed');
      localStorage.setItem('st_trips_v2', JSON.stringify(trips));
    }, [extremeTrip, emptyTrip]);

    await page.goto(origin + '/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.SulsulShell?.started);
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' });

    const audit = await page.evaluate(() => {
      const issues = [];
      const inspectScreen = (label) => {
        const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
        const badText = [];
        const visibleText = document.body.innerText || '';
        for (const token of ['NaN', 'undefined', 'Invalid Date']) {
          if (visibleText.includes(token)) badText.push(token);
        }
        const offenders = [];
        for (const el of document.querySelectorAll('*')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          if (rect.right > window.innerWidth + 2) {
            let p = el.parentElement, inScroll = false;
            while (p) {
              const pcs = getComputedStyle(p);
              if (pcs.overflowX === 'auto' || pcs.overflowX === 'scroll' || pcs.overflowX === 'hidden' || pcs.overflow === 'hidden') { inScroll = true; break; }
              p = p.parentElement;
            }
            if (!inScroll && el.tagName !== 'HTML' && el.tagName !== 'BODY') {
              offenders.push({ tag: el.tagName, id: el.id || '', cls: String(el.className || '').slice(0, 60), right: Math.round(rect.right) });
            }
          }
        }
        const openModal = [...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].pop();
        let modalInfo = null;
        if (openModal) {
          const box = openModal.querySelector('.sheet-box');
          if (box) {
            const br = box.getBoundingClientRect();
            modalInfo = { id: openModal.id, clippedBottom: br.bottom > window.innerHeight + 2, clippedRight: br.right > window.innerWidth + 2 };
          }
        }
        if (docOverflow > 1 || badText.length || offenders.length || modalInfo?.clippedRight || modalInfo?.clippedBottom) {
          issues.push({ label, docOverflow, badText, offenderCount: offenders.length, topOffenders: offenders.slice(0, 3), modalInfo });
        }
      };

      let totalChecked = 0;
      inspectScreen('hub-extreme'); totalChecked++;

      openTripWorkspace('wc-extreme');
      for (const tab of ['today', 'plan', 'expenses', 'journal', 'checklist', 'sync']) {
        switchTab(tab);
        inspectScreen(`extreme-tab-${tab}`); totalChecked++;
      }
      switchTab('plan');
      for (const sub of ['big', 'timeline', 'booking', 'city']) {
        SulsulTravel.PlanBlocks.switchSubTab(sub);
        inspectScreen(`extreme-plan-${sub}`); totalChecked++;
      }
      const modalOpeners = [
        ['modal-create-trip', () => SulsulTravel.CreateTrip.open()],
        ['modal-expense', () => SulsulTravel.ExpenseEditor.openAdd()],
        ['modal-spot', () => SulsulTravel.ScheduleTuning.openAddSpotModal()],
        ['modal-quick-currency', () => SulsulTravel.FieldTools.openQuickCurrencyCalc()],
        ['modal-phrasebook', () => SulsulTravel.PhrasebookUI.open()],
        ['modal-taxi-card', () => SulsulTravel.CompanionModals.openTaxi(0, 0)],
        ['modal-sos-emergency', () => SulsulTravel.CompanionModals.openSos()],
        ['modal-settings', () => SulsulTravel.SettingsUI.open('data')],
        ['modal-quick-capsule', () => SulsulTravel.QuickCapsule.open()],
        ['modal-ai-trip', () => SulsulTravel.DraftStudio.open()]
      ];
      for (const [id, openFn] of modalOpeners) {
        openFn();
        inspectScreen(`modal-320x568-${id}`); totalChecked++;
        closeModal(id, true);
      }

      // 3종 테마 전환에서도 오늘·기록·동행 탭이 잘리지 않는지 확인
      for (const theme of ['modern', 'light', 'dark']) {
        SulsulTravel.SettingsUI.setTheme(theme);
        for (const tab of ['today', 'journal', 'sync']) {
          switchTab(tab);
          inspectScreen(`theme-${theme}-${tab}`); totalChecked++;
        }
      }

      openTripWorkspace('wc-empty');
      for (const tab of ['today', 'plan', 'expenses', 'journal', 'checklist', 'sync']) {
        switchTab(tab);
        inspectScreen(`empty-tab-${tab}`); totalChecked++;
      }

      // v2.6.2: 모던·라이트그레이 테마의 기록·오늘 탭 버튼 고대비 및 동행 탭 터치 타깃 검증
      openTripWorkspace('wc-extreme');
      for (const theme of ['modern', 'lightgray']) {
        SulsulTravel.SettingsUI.setTheme(theme);
        switchTab('journal');
        const expStyle = getComputedStyle(document.getElementById('journal-open-expenses-btn'));
        const saveBtn = document.querySelector('#tab-content-journal [data-on-click="journal.saveText"]');
        // 주 버튼으로 바꿨다(v2.7.6). 색 하나를 못 박지 않고 글자와 바탕의 대비를 잰다.
        const luminance = color => { const [r, g, b] = color.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
        const saveStyle = saveBtn ? getComputedStyle(saveBtn) : null;
        const ratio = style => { const levels = style ? [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a) : [0, 0]; return (levels[0] + .05) / (levels[1] + .05); };
        const saveContrast = ratio(saveStyle), expContrast = ratio(expStyle);
        if (expContrast < 4.5) issues.push({ label: `${theme}:journal-open-expenses-btn`, expContrast, color: expStyle.color });
        if (saveContrast < 4.5) issues.push({ label: `${theme}:journal-save-btn`, saveContrast });
        switchTab('today');
        const capPill = document.querySelector('.bento-action-pill.pill-capsule');
        const sosPill = document.querySelector('.bento-action-pill.pill-sos');
        if (capPill && getComputedStyle(capPill).color !== 'rgb(146, 64, 14)') issues.push({ label: `${theme}:pill-capsule`, color: getComputedStyle(capPill).color });
        if (sosPill && getComputedStyle(sosPill).color !== 'rgb(190, 18, 60)') issues.push({ label: `${theme}:pill-sos`, color: getComputedStyle(sosPill).color });
        switchTab('sync');
        const syncMinH = Math.min(...[...document.querySelectorAll('#tab-content-sync button')].filter(b => b.getBoundingClientRect().height > 0).map(b => Math.round(b.getBoundingClientRect().height)));
        if (syncMinH < 36) issues.push({ label: `${theme}:sync-btn-min-h`, syncMinH });
        totalChecked += 3;
      }

      // v2.6.3: QA P1-1..3 & P2-4/P2-6 회귀 검증
      switchTab('plan');
      SulsulTravel.PlanBlocks.switchSubTab('booking');
      const bProgress = document.getElementById('booking-progress-badge')?.textContent || '';
      const bDday = document.getElementById('booking-dday-badge')?.textContent || '';
      if (bProgress.includes('0/0')) issues.push({ label: 'v263:booking-progress-mismatch', bProgress });
      if (bDday.includes('계산 중')) issues.push({ label: 'v263:booking-dday-stuck', bDday });
      SulsulTravel.PlanBlocks.switchSubTab('map');
      if (!document.getElementById('plan-timeline-actions')?.classList.contains('hidden')) {
        issues.push({ label: 'v263:map-shows-timeline-actions' });
      }
      openModal('modal-ai-chat');
      const aiWelcome = document.getElementById('ai-chat-welcome-msg')?.textContent || '';
      if (aiWelcome.includes('페루의 세비체')) issues.push({ label: 'v263:ai-chat-hardcoded-peru', aiWelcome });
      showToast('테스트 알림', 5000);
      const toastEl = document.getElementById('sulsul-global-toast');
      const toastRect = toastEl ? toastEl.getBoundingClientRect() : null;
      if (!toastEl || Math.round(toastRect?.top) > 16 || !toastRect || toastRect.height >= 120 || !toastEl.querySelector('button[aria-label="알림 닫기"]')) {
        issues.push({ label: 'v263:toast-modal-position-or-close', height: toastRect?.height });
      }
      hideToast();
      closeModal('modal-ai-chat', true);
      totalChecked += 4;

      return { totalChecked, issues };
    });

    // v2.6.5: 워크스페이스 상단 헤더(.companion-trip-bar) 모바일·데스크톱 좌표 정렬 검증
    await page.evaluate(() => {
      SulsulTravel.SettingsUI.setTheme('modern');
      const trip = State.trips.find(t => t.id === 'wc-gaoxiong') || {
        id: 'wc-gaoxiong',
        title: '2026 대만 가오슝 여행',
        startDate: '2026-12-26',
        endDate: '2026-12-31',
        durationDays: 6,
        countries: ['대만'],
        cities: ['가오슝'],
        currency: 'TWD',
        revision: 0,
        days: [{ id: 'gd-1', dayNum: 1, date: '2026-12-26', city: '가오슝', title: '도착', spots: [{ id: 'gs-1', time: '14:00', title: '가오슝 국제공항 도착 · 시내 호텔 이동 및 체크인', cat: 'tour' }] }],
        journals: {},
        activityRecords: {},
        momentEntries: [],
        expenses: [],
        checklist: []
      };
      if (!State.trips.some(t => t.id === 'wc-gaoxiong')) State.trips.unshift(trip);
      openTripWorkspace('wc-gaoxiong');
      switchTab('plan');
    });

    for (const vw of [320, 360, 390, 430, 1280]) {
      await page.setViewportSize({ width: vw, height: 844 });
      await page.waitForTimeout(80);
      const bar = await page.evaluate(() => {
        const title = document.getElementById('ws-trip-sub-title')?.getBoundingClientRect();
        const dday = document.getElementById('ws-trip-sub-dday')?.getBoundingClientRect();
        const dates = document.getElementById('ws-trip-sub-dates')?.getBoundingClientRect();
        const sos = document.getElementById('ws-btn-sos')?.getBoundingClientRect();
        const tools = document.querySelector('details.travel-tools > summary')?.getBoundingClientRect();
        return { title, dday, dates, sos, tools, overflow: document.documentElement.scrollWidth > innerWidth };
      });
      assert.equal(bar.overflow, false, `${vw}px 가로 넘침`);
      assert.ok(bar.sos && bar.tools && bar.title && bar.dday && bar.dates);
      const where = `sos=${JSON.stringify(bar.sos)} tools=${JSON.stringify(bar.tools)} title=${JSON.stringify(bar.title)}`;
      assert.ok(bar.sos.height >= 44 && bar.tools.height >= 44, `${vw}px SOS/여행 도구 터치 높이 44px 미만`);
      if (vw < 640) {
        // 폰에서는 제목 줄 오른쪽에 SOS, 날짜 줄 오른쪽에 여행 도구를 둔다(v3.0.1).
        assert.ok(bar.sos.bottom <= bar.tools.top + 1 && Math.abs(bar.sos.right - bar.tools.right) <= 1.5, `${vw}px SOS와 여행 도구가 두 줄로 오른쪽 끝에 맞지 않음: ${where}`);
        assert.ok(bar.sos.top < bar.title.bottom && bar.sos.bottom > bar.title.top && bar.title.right <= bar.sos.left + 1, `${vw}px SOS가 제목 줄에 없거나 제목과 겹침: ${where}`);
        assert.ok(bar.dates.right <= bar.tools.left + 1, `${vw}px 날짜와 여행 도구 겹침: ${where}`);
        assert.ok(bar.title.width >= (vw >= 360 ? 130 : 110), `${vw}px 여행 제목 폭 부족: ${bar.title.width}`);
      } else {
        assert.ok(Math.abs(bar.sos.top - bar.tools.top) <= 1.5 && Math.abs(bar.sos.bottom - bar.tools.bottom) <= 1.5, `${vw}px SOS와 여행 도구 세로 정렬 어긋남: ${where}`);
        assert.ok(bar.sos.right <= bar.tools.left + 1, `${vw}px SOS가 여행 도구 오른쪽에 있거나 겹침: ${where}`);
      }
      if (vw === 390) {
        fs.mkdirSync(path.join(root, '.local-review'), { recursive: true });
        await page.screenshot({ path: path.join(root, '.local-review', 'workspace-header-v265-390.png') });
      }
      audit.totalChecked++;
    }

    assert.deepEqual(pageErrors, []);
    assert.deepEqual(audit.issues, [], '320x568 worst-case audit must have zero overflow/clipping/badText issues');
    console.log(JSON.stringify({ passed: true, totalChecked: audit.totalChecked, issues: audit.issues, pageErrors }, null, 2));
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
