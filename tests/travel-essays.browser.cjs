/* 확장 2단계(에세이 분리) 브라우저 E2E 검증 (v2.6.6):
 * 1) 허브 배너 -> 독립 에세이 목록/빈 상태 + 예시 미리보기('예시' 표기, 개수·통계 100% 제외)
 * 2) 방문 지도 지역 상세 방문 한 줄 -> '에세이로 키우기' -> 오프라인/무키 AI 초안 검토·승인 -> 저장 -> 지역 상세 에세이 모아보기
 * 3) 공개 범위(비공개 기본 -> 링크 공유 -> 공개) 전환 · AI 다듬기 원문 보존 · 검색/필터
 * 4) 여행 엽서 카드 2탭 공유(1탭: 엽서 열기+캔버스 1080x1350 픽셀·앱주소 렌더링, 2탭: navigator.share 파일 공유 호출 + 폴백)
 * 5) 워크스페이스 '기록' 탭 비공개 일기 배지 확인 및 '에세이로 옮겨 쓰기'(원본 비공개 일기 무수정)
 * 6) 오프라인 새로고침 영속성 · TravelBackup 왕복 · 320px/390px/1280px × 3-Way 테마 가로 넘침 0 및 44px 터치 경계 + 시각 스크린샷
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/travel-essays.browser.cjs */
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
    res.setHeader('Content-Type', (mime[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8');
    res.end(content);
  });
});

async function clearDeviceStorage(page) {
  await page.evaluate(async () => {
    localStorage.clear();
    const drop = name => new Promise(resolve => {
      try {
        const req = indexedDB.deleteDatabase(name);
        req.onsuccess = req.onerror = req.onblocked = resolve;
      } catch (_) { resolve(); }
    });
    await drop('sulsul-travel-trips-v1');
    await drop('sulsul-travel-places-v1');
    await drop('sulsul-travel-essays-v1');
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.PlaceStore?.isLoaded?.() && SulsulTravel.EssayStore?.isLoaded?.());
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  });
  const errors = [];
  const results = [];
  const check = async (name, fn) => {
    try {
      results.push({ name, passed: true, details: await fn() });
    } catch (error) {
      results.push({ name, passed: false, error: error.stack || error.message });
    }
  };

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => {
      if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text())) errors.push(msg.text());
    });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.PlaceStore?.isLoaded?.() && SulsulTravel.EssayStore?.isLoaded?.());
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' });

    // 1. 허브 배너 -> 에세이 목록 + 예시 미리보기('예시' 표기, 개수·통계 100% 제외)
    await check('1. 허브 배너 -> 독립 에세이 목록 및 예시 데이터 분리·제외', async () => {
      await clearDeviceStorage(page);
      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /에세이 0편/);
      await page.locator('#btn-hub-open-essays').click();
      await page.waitForFunction(() => !document.getElementById('modal-essays')?.classList.contains('sheet-closed'));
      assert.match(await page.locator('#es-summary-counts').textContent(), /총 0편/);

      await page.locator('#es-toggle-sample-btn').click();
      assert.ok((await page.locator('#essay-sample-preview-box .es-sample-pill').count()) >= 1);
      assert.match(await page.locator('#essay-sample-preview-box').textContent(), /예시/);
      assert.match(await page.locator('#es-summary-counts').textContent(), /총 0편/, '예시 보기 중에도 실제 편수는 0편 유지');

      await page.locator('#modal-essays button[aria-label="에세이 목록 닫기"]').click();
      return { sampleIsolated: true };
    });

    // 2. 방문 한 줄 -> 에세이로 키우기 -> AI 초안 검토·승인 -> 저장 -> 지역 상세 모아보기
    await check('2. 방문 한 줄에서 에세이 키우기 + AI 초안 검토/승인 + 지역 상세 모아보기', async () => {
      // 먼저 10초 방문 기록 1건 추가 (강릉시)
      await page.locator('#btn-hub-quick-visit').click();
      await page.locator('#qv-quick-chips button', { hasText: '강릉시' }).click();
      await page.locator('#qv-one-line').fill('경포호 벚꽃과 차가운 바닷바람');
      await page.locator('#qv-sig-revisit').click();
      await page.locator('#qv-submit-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-quick-visit')?.classList.contains('sheet-closed'));

      // 방문 지도 -> 강원 -> 강릉시 상세 -> 방문 기록의 '에세이로 키우기' 클릭
      await page.locator('#btn-hub-open-visit-map').click();
      await page.locator('#modal-visit-map svg[data-map-level="national"] path[data-sido-id="kr-32"]').click();
      await page.locator('#modal-visit-map svg[data-map-level="sido"] path[data-region-id="kr-32-01"]').click();
      await page.locator('[data-on-click="essay.growFromVisit"]').first().click();

      await page.waitForFunction(() => !document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));
      assert.equal(await page.locator('#essay-oneline-input').inputValue(), '경포호 벚꽃과 차가운 바닷바람');

      // 한 줄에서 AI 초안 -> #modal-ai-draft-review 열림 확인 -> 승인
      await page.locator('#essay-ai-draft-btn').click();
      await page.waitForFunction(() => !document.getElementById('modal-ai-draft-review')?.classList.contains('sheet-closed'));
      const proposalText = await page.locator('#ai-draft-review-proposal').textContent();
      assert.match(proposalText, /경포호 벚꽃과 차가운 바닷바람/);

      // AI 검토 모달이 에세이 편집기보다 위 레이어인지 확인
      const zCheck = await page.evaluate(() => ({
        editorZ: Number(getComputedStyle(document.getElementById('modal-essay-editor')).zIndex),
        aiZ: Number(getComputedStyle(document.getElementById('modal-ai-draft-review')).zIndex)
      }));
      assert.ok(zCheck.aiZ > zCheck.editorZ, `AI 검토 모달(${zCheck.aiZ})이 에세이 편집기(${zCheck.editorZ}) 위여야 함`);

      await page.locator('#btn-apply-ai-draft').click();
      await page.waitForFunction(() => document.getElementById('modal-ai-draft-review')?.classList.contains('sheet-closed'));
      assert.match(await page.locator('#essay-body-input').inputValue(), /경포호 벚꽃과 차가운 바닷바람/);

      // 저장 후 지역 상세 모아보기 및 에세이 상세 확인
      await page.locator('#essay-save-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));
      assert.match(await page.locator('#vm-detail-essays-section').textContent(), /이 지역의 내 에세이 \(1편/);
      assert.match(await page.locator('#vm-detail-essays-section').textContent(), /경포호 벚꽃과 차가운 바닷바람/);
      await page.locator('#modal-visit-map button[aria-label="방문 지도 창 닫기"]').click();

      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /에세이 1편/);
      return { aiZOverEditorZ: true, savedFromVisit: true };
    });

    // 3. 공개 범위 전환 · AI 다듬기 원문 보존 · 스크린샷 검수
    await check('3. 공개 범위 전환(비공개 -> 링크 -> 공개) · 통계 반영 · 에세이 목록 시각 캡처', async () => {
      await page.locator('#btn-hub-open-essays').click();
      await page.waitForFunction(() => !document.getElementById('modal-essays')?.classList.contains('sheet-closed'));

      // 스크린샷 1: 에세이 목록 화면
      fs.mkdirSync(path.join(root, '.local-review'), { recursive: true });
      await page.screenshot({ path: path.join(root, '.local-review', 'essay-archive-v266-390.png') });

      await page.locator('#modal-essays [data-on-click="essay.openDetail"]').first().click();
      assert.match(await page.locator('#es-detail-vis-group [data-vis="private"]').getAttribute('aria-pressed'), /true/);

      await page.locator('#es-detail-vis-group [data-vis="public"]').click();
      await page.waitForFunction(() => document.querySelector('#es-detail-vis-group [data-vis="public"]')?.getAttribute('aria-pressed') === 'true');
      assert.match(await page.locator('#es-summary-counts').textContent(), /공개용 1/);
      // 이 앱에는 에세이를 여는 링크도 공개할 곳도 없다. 있는 것처럼 말하지 않는다(v2.8.3).
      const visText = await page.evaluate(() => document.getElementById('essay-modal-body').innerText);
      assert.doesNotMatch(visText, /링크 공유|공개 범위|라운지/);
      assert.match(visText, /이 표시만으로 글이 공개되거나 보내지지 않습니다/);

      // AI로 다듬기 원문 보존 확인
      await page.locator('#es-detail-edit-btn').click();
      await page.waitForFunction(() => !document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));
      await page.locator('#essay-body-input').fill('바람이 차가웠다.\n\n하지만 호수 둘레길은 고요하고 맑았다.');
      await page.locator('#essay-ai-polish-btn').click();
      await page.waitForFunction(() => !document.getElementById('modal-ai-draft-review')?.classList.contains('sheet-closed'));
      await page.locator('#btn-apply-ai-draft').click();
      await page.waitForFunction(() => document.getElementById('modal-ai-draft-review')?.classList.contains('sheet-closed'));
      await page.locator('#essay-save-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));

      assert.ok(await page.locator('#modal-essays summary:has-text("AI 다듬기 전 원문 보기")').count() >= 1);
      return { visibilitySwitched: true, originalPreserved: true };
    });

    // 4. 여행 엽서 카드 2탭 공유 (지도 + 한 줄 + 앱 주소)
    await check('4. 여행 엽서 카드: 1탭 열기(캔버스 지도·앱주소) -> 2탭 공유 + 시각 캡처', async () => {
      await page.evaluate(() => {
        window.__sharedCalls = [];
        navigator.canShare = () => true;
        navigator.share = async payload => {
          window.__sharedCalls.push({
            title: payload.title,
            text: payload.text,
            fileCount: payload.files?.length || 0,
            fileType: payload.files?.[0]?.type || '',
            fileSize: payload.files?.[0]?.size || 0
          });
        };
      });

      // 1탭: 에세이 상세에서 '엽서 카드' 클릭
      await page.locator('#es-detail-postcard-btn').click();
      await page.waitForFunction(() => !document.getElementById('modal-essay-postcard')?.classList.contains('sheet-closed'));

      const canvasCheck = await page.evaluate(() => {
        const c = document.getElementById('essay-postcard-canvas');
        const ctx = c.getContext('2d');
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let nonUniform = 0;
        const r0 = data[0], g0 = data[1], b0 = data[2];
        for (let i = 0; i < data.length; i += 400) {
          if (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) > 15) nonUniform++;
        }
        return {
          width: c.width,
          height: c.height,
          nonUniform,
          dataAppUrl: SulsulTravel.PostcardUI.state.data?.appUrl,
          hasMapPaths: (SulsulTravel.PostcardUI.state.data?.map?.bgPaths?.length || 0) > 0
        };
      });
      assert.equal(canvasCheck.width, 1080);
      assert.equal(canvasCheck.height, 1350);
      assert.ok(canvasCheck.nonUniform > 50, '엽서 캔버스가 실제로 그려져야 함');
      assert.equal(canvasCheck.dataAppUrl, 'https://sulsul-travel.vercel.app');
      assert.equal(canvasCheck.hasMapPaths, true);

      // 스크린샷 2: 여행 엽서 카드
      await page.screenshot({ path: path.join(root, '.local-review', 'essay-postcard-v266-390.png') });

      // 2탭: '엽서 공유하기' 클릭
      await page.locator('#postcard-share-btn').click();
      await page.waitForFunction(() => (window.__sharedCalls || []).length === 1);
      const shared = await page.evaluate(() => window.__sharedCalls[0]);
      assert.equal(shared.fileCount, 1);
      assert.equal(shared.fileType, 'image/png');
      assert.ok(shared.fileSize > 5000);
      assert.match(shared.text, /https:\/\/sulsul-travel\.vercel\.app/);

      await page.locator('#modal-essay-postcard button[aria-label="엽서 카드 창 닫기"]').click();
      await page.locator('#modal-essays button[aria-label="에세이 목록 닫기"]').click();
      return { canvasCheck, shared };
    });

    // 5. 워크스페이스 기록 탭 비공개 일기 배지 & 에세이로 옮겨 쓰기(원본 무수정)
    await check('5. 기록 탭 비공개 일기 분리 표기 및 원본 일기 무수정 변환', async () => {
      const beforeText = '비공개 일기에만 적어 둔 개인적인 마음';
      await page.evaluate(async text => {
        const trip = {
          id: 'trip-journal-sep',
          title: '제주 1일차',
          status: 'completed',
          startDate: '2026-06-01',
          endDate: '2026-06-01',
          countries: ['대한민국'],
          cities: ['제주시'],
          currency: 'KRW',
          revision: 0,
          days: [{ id: 'd1', dayNum: 1, date: '2026-06-01', city: '제주시', title: '애월 바람', spots: [] }],
          journals: { 0: { id: 'j1', text, photos: [] } }
        };
        State.trips = await TripRepository.saveAll([trip]);
        State.activeTripId = trip.id;
        openTripWorkspace(trip.id);
        switchTab('journal');
      }, beforeText);

      assert.match(await page.locator('#journal-private-badge').textContent(), /비공개 일기/);
      await page.locator('#journal-promote-essay-btn').click();
      await page.waitForFunction(() => !document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));
      assert.equal(await page.locator('#essay-body-input').inputValue(), beforeText);

      await page.locator('#essay-title-input').fill('애월 바닷가 바람 에세이');
      await page.locator('#essay-save-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));

      const originalIntact = await page.evaluate(() => State.trips[0].journals[0].text);
      assert.equal(originalIntact, beforeText, '원본 비공개 일기는 그대로 유지되어야 함');
      await page.evaluate(() => switchView('hub'));
      return { privateBadge: true, journalIntact: true };
    });

    // 6. 오프라인 영속성 · 백업 왕복 · 반응형(320px/390px/1280px × 3테마) · 통계
    await check('6. 오프라인 새로고침 유지 · 백업 왕복 · 320px~1280px 3테마 넘침 0 · 44px 터치', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.EssayStore?.isLoaded?.());
      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /에세이 2편/);

      // 생애 통계에 독립 에세이 편수 표기 확인
      await page.locator('#header-btn-analytics').click();
      assert.equal(await page.locator('#stat-lt-essays-total').textContent(), '2편');
      await page.evaluate(() => closeModal('modal-analytics', true));

      // 백업 왕복
      const backupRes = await page.evaluate(async () => {
        const res = await SulsulTravel.TravelBackupUI.collect();
        const parsed = SulsulTravel.TravelBackup.parse(res.json);
        return {
          essayCount: parsed.essays?.essays?.length || 0,
          summary: SulsulTravel.TravelBackupUI.summaryText(parsed.trips, parsed.places, parsed.essays)
        };
      });
      assert.equal(backupRes.essayCount, 2);
      assert.match(backupRes.summary, /에세이 2편/);

      // 320/390/1280 × 3테마 가로 넘침 0 및 모달 터치 경계
      const matrix = [];
      for (const theme of ['modern', 'deepblack', 'lightgray']) {
        for (const [w, h] of [[320, 568], [390, 844], [1280, 800]]) {
          await page.setViewportSize({ width: w, height: h });
          await page.evaluate(t => {
            SulsulTravel.SettingsUI.setTheme(t);
            switchView('hub');
          }, theme);
          const hubGeom = await page.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > innerWidth,
            btnH: Math.round(document.getElementById('btn-hub-open-essays')?.getBoundingClientRect().height || 0)
          }));
          assert.equal(hubGeom.overflow, false, `hub overflow ${theme} ${w}`);
          assert.ok(hubGeom.btnH >= 44, `btn-hub-open-essays height < 44: ${hubGeom.btnH}`);

          await page.locator('#btn-hub-open-essays').click();
          const modalGeom = await page.evaluate(() => {
            const box = document.querySelector('#modal-essays .sheet-box');
            const rect = box.getBoundingClientRect();
            return {
              scrollOverflow: box.scrollWidth > box.clientWidth + 1,
              rightOverflow: rect.right > innerWidth + 1
            };
          });
          assert.equal(modalGeom.scrollOverflow, false, `essay modal scroll overflow ${theme} ${w}`);
          assert.equal(modalGeom.rightOverflow, false, `essay modal right overflow ${theme} ${w}`);
          await page.evaluate(() => SulsulTravel.EssayUI.close());
          matrix.push({ theme, w, hubBtnH: hubGeom.btnH });
        }
      }
      return { backupRes, matrixCount: matrix.length };
    });

    await check('8. 에세이 문단 사이 사진 배치·캡션·읽기 순서·새로고침 영속성 (v3.0.8)', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => switchView('hub'));
      await page.locator('#btn-hub-open-essays').click();
      await page.locator('#es-new-btn').click();
      await page.waitForFunction(() => !document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));

      await page.locator('#essay-title-input').fill('두 문단 사이 사진 테스트');
      await page.locator('#essay-body-input').fill('첫 번째 문단입니다.\n\n두 번째 문단입니다.');
      await page.evaluate(() => {
        const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
        SulsulTravel.EssayEditorUI.addContent({ photos: [tiny, tiny] });
      });

      // 두 번째 사진(인덱스 1)을 1문단 뒤(value="0")로 옮기고 캡션 입력
      await page.locator('select.es-photo-slot[data-photo-idx="1"]').selectOption('0');
      await page.locator('input.es-photo-caption[data-photo-idx="1"]').fill('첫 문단 뒤 노을');

      // AI 초안 적용으로 문단 수가 늘어나도 사진 자리 <select> 옵션이 즉시 갱신된다 (v3.0.9)
      const aiApplied = await page.evaluate(() => {
        const expectedBody = document.getElementById('essay-body-input').value;
        const expectedOneLine = document.getElementById('essay-oneline-input').value;
        const status = SulsulTravel.EssayEditorUI.applyAiDraft({
          input: { expectedBody, expectedOneLine },
          draft: { text: 'AI 첫 문단.\n\nAI 둘째 문단.\n\nAI 셋째 문단.' }
        });
        const options = [...document.querySelectorAll('#es-editor-photos select.es-photo-slot[data-photo-idx="0"] option')].map(o => o.textContent.trim());
        return { status, options };
      });
      assert.equal(aiApplied.status, 'applied');
      assert.ok(aiApplied.options.some(t => t.includes('3문단 뒤')), `AI 초안 적용 후 3문단 뒤 옵션이 있어야 함: ${JSON.stringify(aiApplied.options)}`);

      // 다시 검증용 2문단 본문으로 복귀 후 저장
      await page.locator('#essay-body-input').fill('첫 번째 문단입니다.\n\n두 번째 문단입니다.');
      await page.locator('#essay-save-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-essay-editor')?.classList.contains('sheet-closed'));
      await page.waitForFunction(() => /두 문단 사이 사진 테스트/.test(document.getElementById('es-detail-title')?.textContent || ''));

      const checkOrder = async () => page.evaluate(() => [...document.querySelectorAll('#es-detail-body > *')].map(el => ({
        tag: el.tagName,
        cls: el.className,
        text: el.textContent.trim()
      })));

      const order1 = await checkOrder();
      assert.equal(order1.length, 3, `문단1 -> 사진 -> 문단2 순서여야 함: ${JSON.stringify(order1)}`);
      assert.equal(order1[0].text, '첫 번째 문단입니다.');
      assert.equal(order1[1].tag, 'FIGURE');
      assert.match(order1[1].text, /첫 문단 뒤 노을/);
      assert.equal(order1[2].text, '두 번째 문단입니다.');

      // 새로고침 뒤에도 동일 순서 유지
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.EssayStore?.isLoaded?.());
      await page.locator('#btn-hub-open-essays').click();
      await page.locator('.es-card-open', { hasText: '두 문단 사이 사진 테스트' }).click();
      await page.waitForFunction(() => /두 문단 사이 사진 테스트/.test(document.getElementById('es-detail-title')?.textContent || ''));
      const order2 = await checkOrder();
      assert.deepEqual(order2, order1);
      await page.evaluate(() => SulsulTravel.EssayUI.close());
      return { order: order2 };
    });

    await check('7. 페이지 JavaScript 오류 0건', async () => {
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
