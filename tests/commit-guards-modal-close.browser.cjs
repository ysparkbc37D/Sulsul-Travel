/* 실록 149호(expectedRevision 버튼 연타 자기 충돌)·실록 150호(닫힘 경로·진행 중 상태 정리) 일괄 점검 회귀 (v2.4.9).
 * 합성 여행만 사용한다. 실제 Chrome 헤드리스 HTTP 서버에서 5개 시나리오를 검증한다. */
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

function makeSeedTrip() {
  return {
    id: 'guard-audit-trip',
    title: '연타·닫힘 경계 합성 여행',
    startDate: '2030-07-01',
    endDate: '2030-07-02',
    durationDays: 2,
    countries: ['일본'],
    cities: ['도쿄'],
    currency: 'JPY',
    activeCurrencies: ['JPY'],
    budget: 100000,
    revision: 1,
    days: [
      {
        id: 'ga-d1',
        dayNum: 1,
        date: '2030-07-01',
        city: '도쿄',
        title: '도쿄 1일차',
        spots: [
          { id: 'ga-s1', time: '09:00', title: '아사쿠사', cat: 'tour', completed: false, fixed: false },
          { id: 'ga-s2', time: '12:00', title: '우에노', cat: 'meal', completed: false, fixed: false }
        ]
      },
      { id: 'ga-d2', dayNum: 2, date: '2030-07-02', city: '도쿄', title: '도쿄 2일차', spots: [] }
    ],
    journals: {},
    activityRecords: {},
    momentEntries: [
      {
        id: 'ga-cap1',
        source: 'capsule',
        date: '2030-07-01',
        dayIndex: 0,
        time: '10:00',
        text: '첫 캡슐 메모',
        mood: 'happy',
        photos: [],
        photoThumbnails: [],
        mediaIds: [],
        visibility: 'private'
      }
    ],
    expenses: [],
    checklist: [
      { id: 'ga-chk1', text: '여권', cat: '서류', urgent: true, checked: false },
      { id: 'ga-chk2', text: '충전기', cat: '전자기기', urgent: false, checked: false }
    ]
  };
}

async function openFreshPage(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await page.addInitScript(trip => {
    localStorage.setItem('st_demo_choice_v1', 'dismissed');
    localStorage.setItem('st_trips_v2', JSON.stringify([trip]));
    window.confirm = () => true;
  }, makeSeedTrip());
  await page.goto(origin + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.SulsulShell?.started && window.SulsulTravel?.State?.trips?.length === 1);
  await page.evaluate(() => {
    openTripWorkspace('guard-audit-trip');
    const origCommit = TripRepository.commit.bind(TripRepository);
    window.__commitLog = [];
    TripRepository.commit = async function (opts) {
      await new Promise(r => setTimeout(r, 40));
      try {
        const res = await origCommit(opts);
        window.__commitLog.push({ ok: true, expectedRevision: opts.expectedRevision });
        return res;
      } catch (err) {
        window.__commitLog.push({ ok: false, code: err.code, expectedRevision: opts.expectedRevision });
        throw err;
      }
    };
  });
  return { context, page, errors };
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const results = [];

  try {
    // 1. 준비물 서로 다른 항목 연속 체크 + 같은 항목 중복 연타: 자기 충돌 0건, 두 항목 모두 반영
    {
      const { context, page, errors } = await openFreshPage(browser, origin);
      try {
        const out = await page.evaluate(async () => {
          window.__commitLog.length = 0;
          const [c1, c2] = await Promise.all([
            SulsulTravel.ChecklistTab.toggleItem(0),
            SulsulTravel.ChecklistTab.toggleItem(1)
          ]);
          const afterTwo = getActiveTrip().checklist.map(x => x.checked);
          const logTwo = window.__commitLog.slice();

          window.__commitLog.length = 0;
          const [d1, d2] = await Promise.all([
            SulsulTravel.ChecklistTab.toggleItem(0),
            SulsulTravel.ChecklistTab.toggleItem(0)
          ]);
          const afterDup = getActiveTrip().checklist.map(x => x.checked);
          const logDup = window.__commitLog.slice();
          return { c1, c2, afterTwo, logTwo, d1, d2, afterDup, logDup };
        });
        assert.equal(out.c1, true);
        assert.equal(out.c2, true);
        assert.deepEqual(out.afterTwo, [true, true]);
        assert.equal(out.logTwo.filter(x => !x.ok).length, 0);
        assert.equal(out.d1, true);
        assert.equal(out.d2, false);
        assert.deepEqual(out.afterDup, [false, true]);
        assert.equal(out.logDup.length, 1);
        assert.deepEqual(errors, []);
        results.push({ name: 'checklist_rapid_toggles_no_self_conflict', passed: true });
      } finally {
        await context.close();
      }
    }

    // 2. 일정 저장(submitLiveSpot)·완료(toggleSpotCompleted)·고정(toggleSpotFixed) 연타 + 저장 중 Esc 차단
    {
      const { context, page, errors } = await openFreshPage(browser, origin);
      try {
        const out = await page.evaluate(async () => {
          window.__commitLog.length = 0;
          SulsulTravel.ScheduleTuning.openEditSpotModal(0, 0);
          await new Promise(r => setTimeout(r, 360));
          const p1 = submitLiveSpot();
          const p2 = submitLiveSpot();
          const disabledDuringSave = document.getElementById('spot-form-submit-btn')?.disabled === true;
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          const stayedOpenDuringSave = !document.getElementById('modal-spot').classList.contains('sheet-closed');
          const [s1, s2] = await Promise.all([p1, p2]);
          const submitLog = window.__commitLog.slice();

          window.__commitLog.length = 0;
          const [t1, t2] = await Promise.all([
            SulsulTravel.ScheduleTuning.toggleSpotCompleted(0, 0),
            SulsulTravel.ScheduleTuning.toggleSpotCompleted(0, 0)
          ]);
          const compLog = window.__commitLog.slice();

          window.__commitLog.length = 0;
          const [f1, f2] = await Promise.all([
            SulsulTravel.ScheduleTuning.toggleSpotFixed(0, 0),
            SulsulTravel.ScheduleTuning.toggleSpotFixed(0, 0)
          ]);
          const fixLog = window.__commitLog.slice();
          return { s1, s2, disabledDuringSave, stayedOpenDuringSave, submitLog, t1, t2, compLog, f1, f2, fixLog };
        });
        assert.equal(out.s1, true);
        assert.equal(out.s2, false);
        assert.equal(out.disabledDuringSave, true);
        assert.equal(out.stayedOpenDuringSave, true);
        assert.equal(out.submitLog.length, 1);
        assert.equal(out.submitLog[0].ok, true);
        assert.equal(out.t1, true);
        assert.equal(out.t2, false);
        assert.equal(out.compLog.length, 1);
        assert.equal(out.f1, true);
        assert.equal(out.f2, false);
        assert.equal(out.fixLog.length, 1);
        assert.deepEqual(errors, []);
        results.push({ name: 'spot_submit_and_toggle_no_self_conflict', passed: true });
      } finally {
        await context.close();
      }
    }

    // 3. 퀵 캡슐 삭제 연타 잠금(editor.busy) + 저장·삭제 중 Esc 차단
    {
      const { context, page, errors } = await openFreshPage(browser, origin);
      try {
        const out = await page.evaluate(async () => {
          window.__commitLog.length = 0;
          SulsulTravel.QuickCapsule.open();
          await new Promise(r => setTimeout(r, 360));
          const p1 = SulsulTravel.QuickCapsule.remove('ga-cap1');
          const p2 = SulsulTravel.QuickCapsule.remove('ga-cap1');
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          const stayedOpenWhileBusy = !document.getElementById('modal-quick-capsule').classList.contains('sheet-closed');
          const [q1, q2] = await Promise.all([p1, p2]);
          const feedback = document.getElementById('capsule-feedback')?.textContent || '';
          const log = window.__commitLog.slice();
          closeModal('modal-quick-capsule', true);
          return { q1, q2, stayedOpenWhileBusy, feedback, log, remaining: getActiveTrip().momentEntries.length };
        });
        assert.equal(out.q1, true);
        assert.equal(out.q2, false);
        assert.equal(out.stayedOpenWhileBusy, true);
        assert.equal(out.log.length, 1);
        assert.equal(out.log[0].ok, true);
        assert.equal(out.remaining, 0);
        assert.ok(!out.feedback.includes('삭제하지 못했습니다'));
        assert.deepEqual(errors, []);
        results.push({ name: 'capsule_remove_busy_lock_and_close_guard', passed: true });
      } finally {
        await context.close();
      }
    }

    // 4. 초안 스튜디오 AI 모드 연타 + 설정 저장·생성 동시 클릭 상호 잠금
    {
      const { context, page, errors } = await openFreshPage(browser, origin);
      try {
        const out = await page.evaluate(async () => {
          window.__commitLog.length = 0;
          const origGenAi = window.generateAiItinerary;
          let genAiCalls = 0;
          window.generateAiItinerary = async () => { genAiCalls++; await new Promise(r => setTimeout(r, 20)); };

          SulsulTravel.DraftStudio.open();
          const geminiRadio = document.querySelector('input[name="draft-studio-engine"][value="gemini"]');
          if (geminiRadio) geminiRadio.checked = true;

          const [d1, d2] = await Promise.all([
            SulsulTravel.DraftStudio.executeGeneration(),
            SulsulTravel.DraftStudio.executeGeneration()
          ]);
          const logAi = window.__commitLog.slice();

          window.__commitLog.length = 0;
          const [m1, m2] = await Promise.all([
            SulsulTravel.DraftStudio.saveSettingsOnly(),
            SulsulTravel.DraftStudio.executeGeneration()
          ]);
          const logMutual = window.__commitLog.slice();
          window.generateAiItinerary = origGenAi;
          return { d1, d2, genAiCalls, logAi, m1, m2, logMutual };
        });
        assert.equal(out.d1, true);
        assert.equal(out.d2, false);
        assert.equal(out.genAiCalls, 1);
        assert.equal(out.logAi.length, 1);
        assert.equal(out.logAi[0].ok, true);
        assert.equal(out.m1, true);
        assert.equal(out.m2, false);
        assert.equal(out.logMutual.length, 1);
        assert.equal(out.logMutual[0].ok, true);
        assert.deepEqual(errors, []);
        results.push({ name: 'draft_studio_ai_and_save_mutual_lock', passed: true });
      } finally {
        await context.close();
      }
    }

    // 5. modal-travel-backup · modal-replan-review · modal-confirm-delete Esc 닫힘 방어 및 자원 정리
    {
      const { context, page, errors } = await openFreshPage(browser, origin);
      try {
        const out = await page.evaluate(async () => {
          // 5a. Travel backup Esc while busy vs idle
          await SulsulTravel.TravelBackupUI.prepare();
          await new Promise(r => setTimeout(r, 360));
          SulsulTravel.TravelBackupUI.state.busy = true;
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          const backupStayedOpenBusy = !document.getElementById('modal-travel-backup').classList.contains('sheet-closed');
          SulsulTravel.TravelBackupUI.state.busy = false;
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          const backupClosedIdle = document.getElementById('modal-travel-backup').classList.contains('sheet-closed');
          const backupUrlReleased = SulsulTravel.TravelBackupUI.state.url === null;

          // 5b. Replan review Esc clears pendingReplan & replanReturnBlockId, and blocks while applying
          State.replanReturnBlockId = 'block-temp';
          await SulsulTravel.ScheduleTuning.showHeuristicReplanReview(getActiveTrip(), 'all', 30, '지연 테스트');
          await new Promise(r => setTimeout(r, 360));
          const hadPending = Boolean(State.pendingReplan);
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          const replanClosed = document.getElementById('modal-replan-review').classList.contains('sheet-closed');
          const pendingCleared = State.pendingReplan === null && State.replanReturnBlockId === null;

          // 5c. Confirm delete modal Esc blocked while busy
          showConfirmDelete('테스트 삭제', '항목', '설명', async () => {
            await new Promise(r => setTimeout(r, 80));
            return true;
          });
          await new Promise(r => setTimeout(r, 360));
          const delBtn = document.getElementById('confirm-delete-btn');
          const delRun = delBtn.onclick();
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          const deleteStayedOpenBusy = !document.getElementById('modal-confirm-delete').classList.contains('sheet-closed');
          await delRun;
          const deleteClosedAfterDone = document.getElementById('modal-confirm-delete').classList.contains('sheet-closed');

          return {
            backupStayedOpenBusy,
            backupClosedIdle,
            backupUrlReleased,
            hadPending,
            replanClosed,
            pendingCleared,
            deleteStayedOpenBusy,
            deleteClosedAfterDone
          };
        });
        assert.equal(out.backupStayedOpenBusy, true);
        assert.equal(out.backupClosedIdle, true);
        assert.equal(out.backupUrlReleased, true);
        assert.equal(out.hadPending, true);
        assert.equal(out.replanClosed, true);
        assert.equal(out.pendingCleared, true);
        assert.equal(out.deleteStayedOpenBusy, true);
        assert.equal(out.deleteClosedAfterDone, true);
        assert.deepEqual(errors, []);
        results.push({ name: 'modal_escape_cleanup_and_busy_guards', passed: true });
      } finally {
        await context.close();
      }
    }

    console.log(JSON.stringify({ passed: results.length, results }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
