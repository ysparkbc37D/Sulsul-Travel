/* 현장 도구 모음(빠른 환율 계산기·현지 회화·기사님 카드의 말) 검증 (v2.2.6, v2.9.9).
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/field-tools.browser.cjs */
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

function makeSeedTrip() {
  return {
    id: 'field-tools-test',
    title: '도쿄 현장 도구 테스트',
    startDate: '2026-12-01',
    endDate: '2026-12-03',
    durationDays: 3,
    countries: ['일본'],
    cities: ['도쿄', '</option></select><img id="gpsoptxss" src=x>'], placePins: { ['</option></select><img id="gpsoptxss" src=x>']: [35.5, 139.5] },
    currency: 'JPY',
    activeCurrencies: ['JPY', 'ARS'],
    budget: 150000,
    revision: 1,
    days: [
      {
        id: 'ft-d1', dayNum: 1, date: '2026-12-01', city: '도쿄',
        spots: [
          { id: 'ft-s1', time: '10:00', title: "시부야', 'sim');window.__pwn=1;//", lat: 35.6595, lng: 139.7004 },
          { id: 'ft-s2', time: '13:00', title: '신주쿠', lat: 35.6938, lng: 139.7034 }
        ]
      }
    ],
    expenses: [],
    journals: {},
    checklist: []
  };
}

async function openPage(browser, origin, trips = [makeSeedTrip()]) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  const dialogs = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', async d => { dialogs.push(d.message()); await d.accept(); });
  await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await page.addInitScript(list => {
    localStorage.setItem('st_demo_choice_v1', 'dismissed');
    localStorage.setItem('st_trips_v2', JSON.stringify(list));
  }, trips);
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(count => Boolean(window.SulsulTravel?.FieldTools?.openQuickCurrencyCalc && window.SulsulTravel.State.trips.length === count), trips.length);
  return { context, page, errors, dialogs };
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const results = [];

  try {
    // 1. 빠른 환율 계산기(활성 여행 통화 JPY 노출 · MEP 체크박스 동기화 · 음수 차단 · 소수 · 320px)
    {
      const { context, page, errors, dialogs } = await openPage(browser, origin);
      try {
        await page.evaluate(() => {
          window.SulsulTravel.openTripWorkspace('field-tools-test');
          window.SulsulTravel.State.isMepEnabled = false;
        });

        // 워크스페이스에서 빠른 환율 계산기 열기
        await page.evaluate(() => window.SulsulTravel.FieldTools.openQuickCurrencyCalc());
        await page.waitForSelector('#modal-quick-currency:not(.sheet-closed)');

        // data-on-* 모두 등록 확인
        const unregistered = await page.evaluate(() => {
          const known = new Set(window.SulsulTravel.UiActions.names());
          const missing = [];
          for (const id of ['modal-quick-currency', 'modal-phrasebook']) {
            const rootEl = document.getElementById(id);
            if (!rootEl) continue;
            for (const attr of ['data-on-click', 'data-on-change', 'data-on-input']) {
              for (const el of rootEl.querySelectorAll(`[${attr}]`)) {
                const name = el.getAttribute(attr);
                if (name && !known.has(name)) missing.push(`${id}:${attr}=${name}`);
              }
            }
          }
          return missing;
        });
        assert.deepEqual(unregistered, [], 'all fieldTools actions must be registered');

        // 도쿄 여행의 JPY 칩 자동 포함 및 선택 상태 확인
        const jpyChip = '#quick-calc-currency-chips [data-code="JPY"]';
        await page.waitForSelector(jpyChip);
        assert.equal(await page.getAttribute(jpyChip, 'aria-pressed'), 'true');

        // ARS 전환 시 MEP 체크박스가 State.isMepEnabled=false와 일치하는지 확인
        await page.click('#quick-calc-currency-chips [data-code="ARS"]');
        const arsState = await page.evaluate(() => ({
          aria: document.querySelector('#quick-calc-currency-chips [data-code="ARS"]')?.getAttribute('aria-pressed'),
          chkChecked: document.getElementById('quick-calc-chk-mep')?.checked,
          rateText: document.getElementById('quick-calc-rate-info')?.textContent || ''
        }));
        assert.equal(arsState.aria, 'true');
        assert.equal(arsState.chkChecked, false, 'MEP checkbox must match State.isMepEnabled=false');
        assert.ok(arsState.rateText.includes('시장 환율'));

        // 맞춤 MEP 환율(0.80) 적용 시 모달 계산기와 가계부 지갑판 계산기가 동일한 원화 금액(8,000원)을 계산한다(v2.5.2)
        const parity = await page.evaluate(() => {
          window.SulsulTravel.State.customRates = { ARS_MEP: 0.80 };
          const chk = document.getElementById('quick-calc-chk-mep');
          chk.checked = true;
          window.SulsulTravel.FieldTools.toggleQuickCalcMep();
          window.SulsulTravel.FieldTools.handleQuickCalcInput('10000');
          const modalKrw = document.getElementById('quick-calc-result-krw')?.textContent || '';
          const modalRate = document.getElementById('quick-calc-rate-info')?.textContent || '';
          const currSel = document.getElementById('quick-calc-curr');
          if (currSel) {
            currSel.innerHTML = '<option value="ARS" selected>ARS</option>';
            currSel.value = 'ARS';
          }
          const expInput = document.getElementById('quick-calc-input');
          if (expInput) expInput.value = '10000';
          window.SulsulTravel.ExpensesTab.updateQuickCalc();
          const tabKrw = document.getElementById('quick-calc-result')?.innerText || '';
          const tabBadge = document.getElementById('quick-calc-rate-badge')?.innerText || '';
          window.SulsulTravel.State.customRates = {};
          return { modalKrw, modalRate, tabKrw, tabBadge };
        });
        assert.equal(parity.modalKrw, '약 8,000 원');
        assert.equal(parity.tabKrw, '≈ ₩8,000');
        assert.ok(parity.modalRate.includes('카드 환율 MEP'));
        assert.ok(parity.tabBadge.includes('(MEP)'));

        // 음수 입력 차단 (0원으로 클램프) + 빠른 금액 더하기 + C 초기화
        await page.fill('#quick-calc-input-amount', '-50000');
        assert.equal(await page.textContent('#quick-calc-result-krw'), '약 0 원');
        await page.click('[data-on-click="fieldTools.addCurrencyAmount"][data-delta="10000"]');
        assert.equal(await page.inputValue('#quick-calc-input-amount'), '10,000');
        // 유로·달러는 소수로도 적는다. 적는 동안 칸을 고쳐 쓰지 않는다(v2.9.9).
        await page.fill('#quick-calc-input-amount', '12.5');
        assert.equal(await page.inputValue('#quick-calc-input-amount'), '12.5');
        assert.equal(await page.getAttribute('#quick-calc-input-amount', 'inputmode'), 'decimal');
        await page.click('[data-on-click="fieldTools.clearCurrency"]');
        assert.equal(await page.inputValue('#quick-calc-input-amount'), '0');

        // 320px 가로 오버플로 0
        await page.setViewportSize({ width: 320, height: 700 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false);
        await page.waitForTimeout(400);
        await page.click('#modal-quick-currency [data-on-click="shell.closeModal"] >> nth=1');
        await page.waitForFunction(() => document.getElementById('modal-quick-currency').classList.contains('sheet-closed'));

        assert.deepEqual(errors, []);
        assert.deepEqual(dialogs, []);
        results.push({ name: 'quick currency (JPY chip, MEP sync, non-negative, decimals)', passed: true });
      } finally {
        await context.close();
      }
    }

    // 2. 여행마다 그날의 나라로 여는 회화·환율·기사님 카드(v2.9.9). 예전에는 모르는 나라가 모두 스페인어와 아르헨티나 페소였다.
    {
      const kst = add => new Date(Date.now() + (add * 24 + 9) * 3600000).toISOString().slice(0, 10);
      const make = (id, countries, cities, currency = 'KRW') => ({
        id, title: id, startDate: kst(0), endDate: kst(cities.length - 1), durationDays: cities.length, countries, cities, currency, budget: 0, revision: 1,
        days: cities.map((city, index) => ({ id: `${id}-${index}`, dayNum: index + 1, date: kst(index), city, spots: [{ id: `${id}-s${index}`, time: '10:00', title: '첫 일정', cat: 'tour' }] })), expenses: [], journals: {}, checklist: []
      });
      // [id, 나라, 도시, 회화의 말, 계산기 통화, 기사님 카드의 첫 단추(우리나라면 고를 말이 없다)]
      const cases = [
        ['jeju', ['대한민국'], ['제주'], 'en', 'USD', ''],
        ['egypt', ['이집트'], ['카이로'], 'en', 'EGP', '영어'],
        ['rome', ['이탈리아'], ['로마'], 'it', 'EUR', '이탈리아어'],
        ['saopaulo', ['브라질'], ['상파울루'], 'pt-BR', 'BRL', '포르투갈어(브라질)'],
        ['leaving', ['일본'], ['인천', '도쿄'], 'ja', 'JPY', ''],
        ['lima', ['페루'], ['리마'], 'es', 'PEN', '스페인어'],
        ['sofia', ['불가리아'], ['소피아'], 'en', 'EUR', '영어']
      ];
      const { context, page, errors, dialogs } = await openPage(browser, origin, cases.map(([id, countries, cities]) => make(id, countries, cities)));
      try {
        const seen = await page.evaluate(ids => ids.map(id => {
          const $ = selector => document.querySelector(selector), T = window.SulsulTravel;
          T.openTripWorkspace(id);
          T.PhrasebookUI.open();
          const talk = $('#phrasebook-langs [aria-pressed="true"]').dataset.lang, cards = document.querySelectorAll('.phrase-card').length;
          closeModal('modal-phrasebook', true);
          T.FieldTools.openQuickCurrencyCalc();
          const codes = [...document.querySelectorAll('#quick-calc-currency-chips button')].map(button => button.dataset.code), money = $('#quick-calc-currency-chips [aria-pressed="true"]').dataset.code;
          const krw = Number($('#quick-calc-result-krw').textContent.replace(/[^\d]/g, '')), steps = [...document.querySelectorAll('#quick-calc-steps button')].map(button => Number(button.dataset.delta) * T.CurrencyWallets.getRate(money, State));
          closeModal('modal-quick-currency', true);
          T.CompanionModals.openTaxi(0, 0);
          const taxi = $('[data-on-click="companionModals.taxiLang"]')?.innerText.trim() || '', taxiLangs = document.querySelectorAll('[data-on-click="companionModals.taxiLang"]').length;
          closeModal('modal-taxi-card', true);
          return { id, talk, cards, codes, money, krw, steps, taxi, taxiLangs };
        }), cases.map(item => item[0]));
        assert.deepEqual(seen.map(item => [item.id, item.talk, item.money, item.taxi]), cases.map(([id, , , talk, money, taxi]) => [id, talk, money, taxi]));
        for (const item of seen) {
          assert.equal(item.cards, 13, item.id);
          assert.ok(item.krw >= 5000 && item.krw <= 25000, `${item.id} 처음 금액은 1만 원 안팎: ${item.krw}`);
          assert.ok(item.steps.every(krw => krw >= 300 && krw <= 300000), `${item.id} 더하기 단추는 원화 1천~10만 원 안팎: ${item.steps}`);
          if (item.id !== 'lima') assert.ok(!item.codes.some(code => ['ARS', 'CLP', 'PEN', 'CAD'].includes(code)), `${item.id}: ${item.codes}`);
          assert.equal(item.taxiLangs, !item.taxi ? 0 : item.taxi === '영어' ? 2 : 3, `${item.id} 같은 말의 단추를 둘 두지 않는다`);
        }

        // 창 안에서: 크게 보기 · 다른 말 고르기 · 고른 말은 다시 열어도 남고, 다른 여행이면 그 나라 말로
        await page.evaluate(() => { SulsulTravel.openTripWorkspace('rome'); SulsulTravel.PhrasebookUI.open(); });
        await page.waitForTimeout(400);
        const text = page.locator('.phrase-card-text').nth(9), size = () => page.locator('.phrase-card').nth(9).locator('strong').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
        const before = await size();
        // 목록 맨 아래에 걸친 카드를 누른다. 커진 만큼 끌어올리지 않으면 글자가 잘린다.
        await page.evaluate(() => { const box = document.getElementById('phrasebook-cards'), card = document.querySelectorAll('.phrase-card')[9]; box.scrollTop += card.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom; });
        await text.evaluate(el => el.click());
        assert.ok(await size() >= before * 1.5, '누르면 보여 줄 만큼 커진다');
        assert.equal(await text.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => { const card = document.querySelector('.phrase-card.is-big').getBoundingClientRect(), box = document.getElementById('phrasebook-cards').getBoundingClientRect(); return card.top >= box.top - 1 && card.bottom <= box.bottom + 1; }), true, '커진 카드가 다 보인다');
        await text.click();
        assert.equal(await size(), before);
        await page.selectOption('#phrasebook-langs select', 'tr');
        assert.equal(await page.locator('#phrasebook-langs [aria-pressed="true"]').getAttribute('data-lang'), 'tr');
        assert.equal(await page.locator('.phrase-card strong').first().textContent(), 'Merhaba.');
        const again = await page.evaluate(() => { const T = SulsulTravel, now = () => document.querySelector('#phrasebook-langs [aria-pressed="true"]').dataset.lang; closeModal('modal-phrasebook', true); T.PhrasebookUI.open(); const same = now(); closeModal('modal-phrasebook', true); T.openTripWorkspace('lima'); T.PhrasebookUI.open(); return [same, now()]; });
        assert.deepEqual(again, ['tr', 'es']);

        // 듣기: 그 말의 음성으로 읽고, 광둥어 음성으로 보통화를 읽지 않으며, 없으면 없다고 한다
        const voice = await page.evaluate(() => {
          const pick = SulsulTravel.PhrasebookUI.voiceFor, make = (lang, localService = true) => ({ lang, localService });
          return [pick([make('zh-HK'), make('zh-TW'), make('zh-CN')], 'zh-CN')?.lang, pick([make('zh-HK')], 'zh-CN'), pick([make('es-ES', false), make('es-MX', true)], 'es-ES')?.lang, pick([make('en-US')], 'es-ES'), pick([make('pt_BR')], 'pt-PT')?.lang];
        });
        assert.deepEqual(voice, ['zh-CN', null, 'es-ES', null, 'pt_BR']);
        const spoken = await page.evaluate(() => {
          const said = [], keep = speechSynthesis.getVoices, toast = () => document.getElementById('sulsul-global-toast')?.textContent || '';
          speechSynthesis.speak = line => said.push([line.lang, line.text]);
          speechSynthesis.getVoices = () => [];
          document.querySelector('[data-on-click="phrasebook.speak"]').click();
          const first = said.length;
          speechSynthesis.getVoices = () => [{ lang: 'ko-KR', localService: true }];
          document.querySelector('[data-on-click="phrasebook.speak"]').click();
          speechSynthesis.getVoices = keep;
          return { first, said, toast: toast() };
        });
        assert.equal(spoken.first, 1, '목록을 아직 모르면 말만 정해 맡긴다');
        assert.deepEqual(spoken.said, [['es-ES', '¡Hola!']]);
        assert.match(spoken.toast, /스페인어 음성이 없어요/);

        // 약국·병원 말은 SOS로 간다
        await page.waitForTimeout(400);
        await page.click('[data-on-click="phrasebook.openSos"]');
        await page.waitForSelector('#modal-sos-emergency:not(.sheet-closed)');
        assert.equal(await page.evaluate(() => document.getElementById('modal-phrasebook').classList.contains('sheet-closed')), true);
        await page.evaluate(() => closeModal('modal-sos-emergency', true));

        // 가계부의 빠른 입력도 통화를 따라 바뀐다
        const ledger = await page.evaluate(() => {
          const amounts = () => [...document.querySelectorAll('#quick-calc-amounts button')].map(button => button.innerText), select = document.getElementById('quick-calc-curr');
          switchTab('expenses');
          select.innerHTML = '<option value="VND">VND</option><option value="USD">USD</option>';
          const read = code => { select.value = code; SulsulTravel.ExpensesTab.updateQuickCalc(); return amounts().join(' '); };
          return [read('VND'), read('USD')];
        });
        assert.deepEqual(ledger, ['2만 20만 100만 200만', '1 10 50 100']);

        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 700 });
          const wide = await page.evaluate(() => {
            const T = SulsulTravel, out = [];
            for (const [id, open] of [['modal-phrasebook', () => T.PhrasebookUI.open()], ['modal-quick-currency', () => T.FieldTools.openQuickCurrencyCalc()]]) {
              open();
              if (document.documentElement.scrollWidth > innerWidth + 1) out.push(id);
              for (const el of document.querySelectorAll(`#${id} button, #${id} select`)) { const box = el.getBoundingClientRect(); if (box.width && (box.width < 44 || box.height < 44)) out.push(`${id} ${el.dataset.onClick || el.dataset.onChange} ${Math.round(box.width)}x${Math.round(box.height)}`); }
              closeModal(id, true);
            }
            return out;
          });
          assert.deepEqual(wide, [], `${width}px`);
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(dialogs, []);
        results.push({ name: 'phrasebook, calculator and taxi card follow the country of the day', passed: true });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(JSON.stringify({ suite: 'field-tools.browser.cjs', passed: results.every(r => r.passed), results }, null, 2));
  if (!results.every(r => r.passed)) process.exit(1);
})();
