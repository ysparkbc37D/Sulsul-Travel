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

    await check('4. 라운지 탭: 미연결 예시 미리보기 + 모의 Supabase 연동(공개 엽서·반응·겹침·비공개 미노출) (v3.1.1)', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => switchView('hub'));
      await page.locator('#btn-hub-open-gravity-map').click();
      await page.locator('#gm-mode-lounge').click();
      assert.match(await page.locator('#gravity-map-modal-body').textContent(), /라운지 서버가 연결되지 않았습니다/);

      // 예시 라운지 미리보기
      await page.locator('#gm-lounge-sample-toggle').click();
      assert.equal(await page.locator('#gm-orbit-svg .gm-planet').count(), 5);
      assert.match(await page.locator('#gm-selected-card').textContent(), /\[예시\]/);
      assert.match(await page.locator('#gm-selected-card').textContent(), /끌리는 곳 3곳 겹쳐요/);
      assert.match(await page.locator('#gm-basis-note').textContent(), /예시 라운지 미리보기/);

      // 모의 Supabase 라운지 서비스 주입(실제 네트워크 0)
      await page.evaluate(async () => {
        await SulsulTravel.EssayStore.mutate(state => {
          let next = SulsulTravel.TravelEssays.createEssay(state, { regionId: 'kr-32-01', title: '숨겨야할 비공개 글', body: '절대 노출 금지', visibility: 'private' }).state;
          next = SulsulTravel.TravelEssays.createEssay(next, { regionId: 'kr-32-01', title: '라운지 공개 테스트 글', oneLine: '파도 한 줄', body: '공개용 본문입니다.', visibility: 'public' }).state;
          return next;
        });
        const reactionState = { active: false, count: 4 };
        const fakeSvc = {
          configured: () => true,
          getPrefs: () => ({ displayName: '가상여행자', isPublic: true, shareVisited: true, shareWishlist: true }),
          savePrefs: () => ({}),
          fetchGravityMap: async () => ({
            total_public_profiles: 9,
            planets: [
              { region_id: 'kr-32-01', region_name: '강릉시', path_label: '대한민국 · 강원 · 강릉시', flag: '🇰🇷', is_domestic: true, traveler_count: 5, visit_sum: 7, revisit_count: 3, recommend_count: 2, wishlist_count: 1, essay_count: 1, top_tags: ['바다'], mass: 42 }
            ]
          }),
          fetchRegionDetail: async () => ({
            essays: [{ id: 'pub-e1', author_name: '새벽산책', title: '안목 해변', one_line: '이른 아침 커피', excerpt: '고요했다.', essay_date: '2026-10-12', reaction_count: reactionState.count, my_reactions: reactionState.active ? ['heart'] : [] }],
            travelers: [{ user_id: 'u2', display_name: '새벽산책', taste_line: '바다에 끌리는 사람', visited: true, revisit: true, wishlisted: false, overlap_count: 2 }]
          }),
          fetchMyEntitlement: async () => SulsulTravel.TravelEntitlements.resolveEntitlement({ tier: 'travel_plus', source: 'standalone', verified: true }),
          toggleReaction: async () => { reactionState.active = !reactionState.active; reactionState.count = reactionState.active ? 5 : 4; return { active: reactionState.active, reaction_count: reactionState.count }; },
          publishPublicEssay: async () => ({ id: 'pub-new', status: 'published' }),
          unpublishEssay: async () => ({ status: 'unpublished' }),
          saveProfile: async () => ({}),
          syncPublicSignals: async () => ({ synced: 1 })
        };
        SulsulTravel.GravityMapUI.setLoungeService(fakeSvc);
        SulsulTravel.GravityMapUI.ui.loungeSamplePreview = false;
        SulsulTravel.GravityMapUI.ui.selectedRegionId = '';
        SulsulTravel.GravityMapUI.open({ mode: 'lounge' });
      });

      await page.waitForFunction(() => /안목 해변/.test(document.getElementById('gm-selected-card')?.textContent || ''));
      assert.match(await page.locator('#gm-selected-card').textContent(), /끌리는 곳 2곳 겹쳐요/);
      assert.match(await page.locator('#gm-selected-card').textContent(), /반응 4/);

      // 반응 토글 -> 반응 5 및 aria-pressed="true"
      await page.locator('#gm-selected-card button[data-kind="heart"]').click();
      await page.waitForFunction(() => /반응 5/.test(document.getElementById('gm-selected-card')?.textContent || ''));
      assert.equal(await page.locator('#gm-selected-card button[data-kind="heart"]').getAttribute('aria-pressed'), 'true');

      // 공개 설정 패널: 비공개 에세이 미노출 · 공개용 에세이 노출 및 게시 · 플랜 배지 확인
      await page.locator('#gm-lounge-settings summary').click();
      const settingsText = await page.locator('#gm-lounge-settings').textContent();
      assert.doesNotMatch(settingsText, /숨겨야할 비공개 글/);
      assert.match(settingsText, /라운지 공개 테스트 글/);
      assert.match(settingsText, /트래블 플러스/);

      await page.locator('#gm-lounge-settings button[data-on-click="gravityMap.togglePublishEssay"]').click();
      await page.waitForFunction(() => /내리기/.test(document.getElementById('gm-lounge-settings')?.textContent || ''));

      await page.evaluate(() => { SulsulTravel.GravityMapUI.setLoungeService(null); SulsulTravel.GravityMapUI.close(); });
      return { loungeE2e: true };
    });

    await check('5. 5단계 놀이터: 댓글·모닥불·신고·차단/해제·관측소 필터·익명 사용 통계 스위치 (v3.1.2)', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => {
        localStorage.removeItem('st_lounge_blocks_v1');
        localStorage.removeItem('st_usage_telemetry_v1');
        const comments = [{ id: 'c1', essay_id: 'pub-e1', user_id: 'u2', author_name: '새벽산책', body: '좋은 아침이에요' }];
        const campfire = [{ id: 'm1', region_id: 'kr-32-01', user_id: 'u3', author_name: '동해나그네', body: '바람이 시원해요' }];
        const fakeSvc = {
          configured: () => true,
          getPrefs: () => ({ displayName: '가상여행자', isPublic: true, shareVisited: true, shareWishlist: true }),
          savePrefs: () => ({}),
          getBlockedIds: () => JSON.parse(localStorage.getItem('st_lounge_blocks_v1') || '[]'),
          blockUser: async id => {
            const next = [...new Set([...JSON.parse(localStorage.getItem('st_lounge_blocks_v1') || '[]'), id])];
            localStorage.setItem('st_lounge_blocks_v1', JSON.stringify(next));
            return { blocked_id: id, status: 'blocked' };
          },
          unblockUser: async id => {
            const next = JSON.parse(localStorage.getItem('st_lounge_blocks_v1') || '[]').filter(x => x !== id);
            localStorage.setItem('st_lounge_blocks_v1', JSON.stringify(next));
            return { blocked_id: id, status: 'unblocked' };
          },
          fetchGravityMap: async () => ({
            total_public_profiles: 9,
            planets: [{ region_id: 'kr-32-01', region_name: '강릉시', path_label: '대한민국 · 강원 · 강릉시', flag: '🇰🇷', is_domestic: true, traveler_count: 5, visit_sum: 7, revisit_count: 3, recommend_count: 2, wishlist_count: 1, essay_count: 1, top_tags: ['바다'], mass: 42 }]
          }),
          fetchRegionDetail: async () => ({
            essays: [{ id: 'pub-e1', user_id: 'u2', author_name: '새벽산책', title: '안목 해변', one_line: '이른 아침 커피', excerpt: '고요했다.', essay_date: '2026-10-12', reaction_count: 4, my_reactions: [] }],
            travelers: [{ user_id: 'u2', display_name: '새벽산책', taste_line: '바다에 끌리는 사람', visited: true, revisit: true, wishlisted: false, overlap_count: 2 }]
          }),
          fetchMyEntitlement: async () => SulsulTravel.TravelEntitlements.resolveEntitlement(null),
          listComments: async () => comments,
          addComment: async (_e, body) => { const row = { id: 'c' + (comments.length + 1), user_id: 'me', author_name: '가상여행자', body }; comments.push(row); return row; },
          listCampfire: async () => campfire,
          postCampfire: async (_r, body) => { const row = { id: 'm' + (campfire.length + 1), user_id: 'me', author_name: '가상여행자', body }; campfire.unshift(row); return row; },
          listObservatory: async () => [
            { id: 'o1', region_id: 'kr-32-01', kind: 'festival', title: '강릉 겨울 바다 축제', summary: '주말 행사 안내', source_label: '예시' },
            { id: 'o2', region_id: 'kr-32-01', kind: 'weather', title: '강릉 새벽 강풍 주의', summary: '방풍 외투 권장', source_label: '예시' }
          ],
          reportContent: async () => ({ id: 'r1', status: 'open' }),
          sendUsageEvent: async () => ({ ok: true })
        };
        SulsulTravel.GravityMapUI.setLoungeService(fakeSvc);
        SulsulTravel.GravityMapUI.ui.selectedRegionId = 'kr-32-01';
        SulsulTravel.GravityMapUI.open({ mode: 'lounge' });
      });

      await page.waitForFunction(() => /강릉 겨울 바다 축제/.test(document.getElementById('gm-observatory-section')?.textContent || ''));

      // 댓글 열기 및 등록
      await page.locator('#gm-selected-card button[data-on-click="gravityMap.toggleComments"]').click();
      await page.waitForFunction(() => /좋은 아침이에요/.test(document.getElementById('gm-selected-card')?.textContent || ''));
      await page.locator('#gm-comment-input').fill('저도 가보고 싶어요');
      await page.locator('#gm-comment-submit-btn').click();
      await page.waitForFunction(() => /저도 가보고 싶어요/.test(document.getElementById('gm-selected-card')?.textContent || ''));

      // 모닥불 남기기
      await page.locator('#gm-campfire-input').fill('내일 새벽 산책 갑니다');
      await page.locator('#gm-campfire-submit-btn').click();
      await page.waitForFunction(() => /내일 새벽 산책 갑니다/.test(document.getElementById('gm-campfire-section')?.textContent || ''));

      // 관측소 필터 전환
      await page.locator('#gm-observatory-section button[data-kind="weather"]').click();
      const obsText = await page.locator('#gm-observatory-section').textContent();
      assert.match(obsText, /강릉 새벽 강풍 주의/);
      assert.doesNotMatch(obsText, /강릉 겨울 바다 축제/);

      // 신고 접수
      await page.locator('#gm-selected-card button[data-on-click="gravityMap.openReport"]').first().click();
      await page.locator('#gm-report-detail').fill('테스트 신고');
      await page.locator('#gm-report-submit-btn').click();
      await page.waitForFunction(() => !document.getElementById('gm-report-box'));

      // 사용자 차단 -> 즉시 숨김 -> 차단 해제 -> 복원
      await page.locator('#gm-campfire-section button[data-user-id="u3"]').click();
      assert.doesNotMatch(await page.locator('#gm-campfire-section').textContent(), /동해나그네/);
      await page.locator('#gm-lounge-settings summary').click();
      await page.locator('#gm-blocked-list button[data-on-click="gravityMap.unblockUser"]').click();
      assert.match(await page.locator('#gm-campfire-section').textContent(), /동해나그네/);
      await page.evaluate(() => { SulsulTravel.GravityMapUI.setLoungeService(null); SulsulTravel.GravityMapUI.close(); });

      // 설정 창 익명 사용 통계 스위치 ON -> 중력맵 열기 기록 -> 초기화
      await page.evaluate(() => SulsulTravel.SettingsUI.open('data'));
      assert.equal(await page.locator('#settings-telemetry-chk').isChecked(), false);
      await page.locator('#settings-telemetry-chk').check();
      assert.equal(await page.locator('#settings-telemetry-chk').isChecked(), true);
      await page.evaluate(() => { closeModal('modal-settings', true); SulsulTravel.GravityMapUI.open({ mode: 'local' }); SulsulTravel.GravityMapUI.close(); SulsulTravel.SettingsUI.open('data'); });
      assert.match(await page.locator('#settings-telemetry-summary').textContent(), /1건/);
      await page.locator('#btn-reset-telemetry').click();
      assert.match(await page.locator('#settings-telemetry-summary').textContent(), /0건/);
      await page.evaluate(() => closeModal('modal-settings', true));
      return { playgroundOk: true };
    });

    await check('6. 페이지 JavaScript 오류 0건', async () => {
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
