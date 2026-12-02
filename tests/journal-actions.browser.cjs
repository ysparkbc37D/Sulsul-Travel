/* 순간 기록·일정 기록 위임 동작 및 연타 중복 저장/닫기 차단 검증 (v2.3.4, 계획 4단계 25차).
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/journal-actions.browser.cjs */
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
    id: 'ja-trip-tokyo',
    title: '도쿄 기록 테스트',
    startDate: '2026-12-01',
    endDate: '2026-12-02',
    durationDays: 2,
    countries: ['일본'],
    cities: ['도쿄'],
    currency: 'JPY',
    budget: 100000,
    revision: 1,
    days: [{
      id: 'ja-d1',
      dayNum: 1,
      date: '2026-12-01',
      city: '도쿄',
      spots: [{ id: 'ja-s1', time: '09:00', title: '시부야 스카이' }]
    }],
    expenses: [],
    journals: {},
    checklist: []
  };
}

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
    await page.addInitScript(trip => {
      localStorage.setItem('st_demo_choice_v1', 'dismissed');
      localStorage.setItem('st_trips_v2', JSON.stringify([trip]));
    }, makeSeedTrip());

    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.SulsulShell?.started && window.SulsulTravel?.ActivityJournal && window.SulsulTravel?.MomentJournal));

    // 1. 순간 기록: 인라인 처리기 0, UiActions 등록, 연타 저장 1회 제한, 저장 중 닫기 차단
    {
      const momentCheck = await page.evaluate(async () => {
        openTripWorkspace('ja-trip-tokyo');
        openMomentJournal(0);
        const modal = document.getElementById('modal-moment-record');
        const inlineCount = modal.querySelectorAll('[onclick],[onchange],[oninput]').length;
        const known = new Set(window.SulsulTravel.UiActions.names());
        const missing = [];
        for (const attr of ['data-on-click', 'data-on-change', 'data-on-input']) {
          for (const node of modal.querySelectorAll(`[${attr}]`)) {
            const name = node.getAttribute(attr);
            if (name && !known.has(name)) missing.push(name);
          }
        }
        document.getElementById('moment-record-text').value = '연타 방지 순간 기록';
        let commits = 0;
        let blockedCloseWhileSaving = false;
        let saveDisabledWhileSaving = false;
        const origCommit = commitTripRecord;
        commitTripRecord = async (...args) => {
          commits++;
          saveDisabledWhileSaving = document.getElementById('moment-record-save').disabled;
          blockedCloseWhileSaving = closeMomentJournal() === false;
          await new Promise(r => setTimeout(r, 80));
          return origCommit(...args);
        };
        const [r1, r2] = await Promise.all([saveMomentRecord(), saveMomentRecord()]);
        commitTripRecord = origCommit;
        closeMomentJournal(true);
        return { inlineCount, missing, commits, r1, r2, saveDisabledWhileSaving, blockedCloseWhileSaving };
      });
      assert.equal(momentCheck.inlineCount, 0, '순간 기록 모달에 인라인 처리기가 남지 않아야 한다');
      assert.deepEqual(momentCheck.missing, [], '순간 기록 data-on-* 동작이 모두 등록되어야 한다');
      assert.equal(momentCheck.commits, 1, '순간 기록 저장 연타 시 commitTripRecord가 1회만 호출되어야 한다');
      assert.equal(momentCheck.r1, true);
      assert.equal(momentCheck.r2, false);
      assert.equal(momentCheck.saveDisabledWhileSaving, true);
      assert.equal(momentCheck.blockedCloseWhileSaving, true);
      results.push({ name: 'moment_journal_delegation_and_save_lock', passed: true });
    }

    // 2. 일정 기록: 인라인 처리기 0, UiActions 등록, 연타 저장 1회 제한, 저장 중 닫기 차단, 뷰어 닫기 위임
    {
      const activityCheck = await page.evaluate(async () => {
        openActivityJournal(0, 0);
        const modal = document.getElementById('modal-activity-record');
        const inlineCount = modal.querySelectorAll('[onclick],[onchange],[oninput]').length;
        const known = new Set(window.SulsulTravel.UiActions.names());
        const missing = [];
        for (const attr of ['data-on-click', 'data-on-change', 'data-on-input']) {
          for (const node of modal.querySelectorAll(`[${attr}]`)) {
            const name = node.getAttribute(attr);
            if (name && !known.has(name)) missing.push(name);
          }
        }
        document.getElementById('activity-record-text').value = '연타 방지 일정 기록';
        let commits = 0;
        let saveDisabledWhileSaving = false;
        let modalStayedOpenWhileSaving = false;
        const origCommit = commitTripRecord;
        commitTripRecord = async (...args) => {
          commits++;
          saveDisabledWhileSaving = document.getElementById('activity-record-save').disabled;
          closeModal('modal-activity-record');
          modalStayedOpenWhileSaving = !modal.classList.contains('sheet-closed');
          await new Promise(r => setTimeout(r, 80));
          return origCommit(...args);
        };
        const [r1, r2] = await Promise.all([saveActivityRecord(), saveActivityRecord()]);
        commitTripRecord = origCommit;

        const viewer = document.getElementById('activity-record-viewer');
        const reqBefore = State.activityPhotoRequest || 0;
        viewer.hidden = false;
        viewer.querySelector('[data-on-click="activityJournal.closeViewer"]').click();
        const viewerClosed = viewer.hidden === true && (State.activityPhotoRequest || 0) > reqBefore;
        closeModal('modal-activity-record', true);
        return { inlineCount, missing, commits, r1, r2, saveDisabledWhileSaving, modalStayedOpenWhileSaving, viewerClosed };
      });
      assert.equal(activityCheck.inlineCount, 0, '일정 기록 모달에 인라인 처리기가 남지 않아야 한다');
      assert.deepEqual(activityCheck.missing, [], '일정 기록 data-on-* 동작이 모두 등록되어야 한다');
      assert.equal(activityCheck.commits, 1, '일정 기록 저장 연타 시 commitTripRecord가 1회만 호출되어야 한다');
      assert.equal(activityCheck.r1, true);
      assert.equal(activityCheck.r2, false);
      assert.equal(activityCheck.saveDisabledWhileSaving, true);
      assert.equal(activityCheck.modalStayedOpenWhileSaving, true);
      assert.equal(activityCheck.viewerClosed, true);
      results.push({ name: 'activity_journal_delegation_and_save_lock', passed: true });
    }

    assert.deepEqual(errors, [], '페이지 오류가 없어야 한다: ' + errors.join('; '));
    console.log(JSON.stringify({ passed: results.length, results }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
