/* 확장 1단계 브라우저 E2E 검증 (v2.6.4):
 * 1) 빈 상태에서 첫 지역 기록까지 30초 · 5탭 이내 실측 기록
 * 2) 국내 17개 시·도 / 250개 시·군·구 SVG 지도 채우기 및 찜 색 구분
 * 3) 예시 데이터('예시' 표기, 지도 색·개수·통계 제외) 검증
 * 4) 기존 완료 여행 읽기 전용 도출(원본 무수정) · 중복 통합 · 통계 확장 확인
 * 5) 오프라인(외부 요청 차단) 재접속 영속성 및 TravelBackup 왕복 확인
 * 6) 320px/390px/1280px × 3-Way 테마 가로 넘침 0 및 44px 터치 경계 확인
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/visit-map.browser.cjs */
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
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.PlaceStore?.isLoaded?.());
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
    await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.PlaceStore?.isLoaded?.());
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' });

    // 1. 빈 상태에서 첫 지역 기록까지 30초 · 5탭 이내 실측 + 오프라인 재접속 유지 + 백업 왕복
    await check('1. 빈 상태 첫 지역 10초 기록 실측(<=5탭, <30초) + 오프라인 유지 + 백업 왕복', async () => {
      await clearDeviceStorage(page);
      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /방문 0곳/);

      let taps = 0;
      const t0 = Date.now();
      await page.locator('#btn-hub-quick-visit').click(); taps++; // 1탭: 10초 기록 열기
      await page.locator('#qv-quick-chips button', { hasText: '강릉시' }).click(); taps++; // 2탭: 지역 선택
      await page.locator('#qv-one-line').fill('경포 해변 아침 파도'); taps++; // 3탭: 한 줄 입력
      await page.locator('#qv-sig-revisit').click(); taps++; // 4탭: 또 가고 싶다 토글
      await page.locator('#qv-submit-btn').click(); taps++; // 5탭: 저장
      await page.waitForFunction(() => document.getElementById('modal-quick-visit')?.classList.contains('sheet-closed'));
      const elapsedMs = Date.now() - t0;

      assert.ok(taps <= 5, `탭 수 초과: ${taps}`);
      assert.ok(elapsedMs < 30000, `소요 시간 초과: ${elapsedMs}ms`);
      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /방문 1곳/);

      // 오프라인 새로고침 후 IndexedDB 데이터 유지
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.SulsulShell?.started && SulsulTravel.PlaceStore?.isLoaded?.());
      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /방문 1곳/);

      // 백업 생성 및 파싱 검증
      const backupCheck = await page.evaluate(async () => {
        const res = await SulsulTravel.TravelBackupUI.collect();
        const parsed = SulsulTravel.TravelBackup.parse(res.json);
        return { visitCount: parsed.places?.visits?.length || 0, regionId: parsed.places?.visits?.[0]?.regionId };
      });
      assert.deepEqual(backupCheck, { visitCount: 1, regionId: 'kr-32-01' });

      return { taps, elapsedMs, persistedAfterReload: true, backupRoundtrip: backupCheck };
    });

    // 2. 국내 시군구 SVG 지도 채우기 & 찜 색 구분
    await check('2. 국내 17개 시·도 -> 250개 시·군·구 SVG 지도 채우기 및 찜 색 구분', async () => {
      await page.locator('#btn-hub-open-visit-map').click();
      await page.waitForFunction(() => !document.getElementById('modal-visit-map')?.classList.contains('sheet-closed'));
      const nationalCount = await page.locator('#modal-visit-map svg[data-map-level="national"] path.vm-region-path').count();
      assert.equal(nationalCount, 17);
      assert.equal(await page.locator('#modal-visit-map svg[data-map-level="national"] path[data-sido-id="kr-32"]').getAttribute('data-state'), 'visited');

      await page.locator('#modal-visit-map svg[data-map-level="national"] path[data-sido-id="kr-32"]').click();
      const sigunguCount = await page.locator('#modal-visit-map svg[data-map-level="sido"] path.vm-region-path').count();
      assert.equal(sigunguCount, 18);
      assert.equal(await page.locator('#modal-visit-map svg[data-map-level="sido"] path[data-region-id="kr-32-01"]').getAttribute('data-state'), 'visited');

      // 속초시(kr-32-05)를 눌러 찜하기
      await page.locator('#modal-visit-map svg[data-map-level="sido"] path[data-region-id="kr-32-05"]').click();
      assert.match(await page.locator('#vm-detail-region-name').textContent(), /속초시/);
      await page.locator('#vm-detail-wishlist-btn').click();
      await page.waitForFunction(() => document.getElementById('vm-detail-wishlist-btn')?.getAttribute('aria-pressed') === 'true');
      await page.locator('#vm-detail-back').click();

      const visitedState = await page.locator('#modal-visit-map svg[data-map-level="sido"] path[data-region-id="kr-32-01"]').getAttribute('data-state');
      const wishState = await page.locator('#modal-visit-map svg[data-map-level="sido"] path[data-region-id="kr-32-05"]').getAttribute('data-state');
      const styles = await page.evaluate(() => ({
        visitedFill: getComputedStyle(document.querySelector('path[data-region-id="kr-32-01"]')).fill,
        wishFill: getComputedStyle(document.querySelector('path[data-region-id="kr-32-05"]')).fill
      }));
      assert.equal(visitedState, 'visited');
      assert.equal(wishState, 'wishlist');
      assert.notEqual(styles.visitedFill, styles.wishFill, '방문 지역과 찜 지역 색상이 명확히 달라야 함');
      await page.locator('#modal-visit-map button[aria-label="방문 지도 창 닫기"]').click();
      return { nationalCount, sigunguCount, styles };
    });

    // 3. 예시 데이터는 '예시'로 표기하고 지도 색·개수·통계에서 제외
    await check('3. 예시 데이터 미리보기: 예시 표기 및 지도 채우기·통계 제외 확인', async () => {
      await clearDeviceStorage(page);
      await page.locator('#btn-hub-open-visit-map').click();
      await page.locator('#vm-toggle-sample').click();
      assert.ok((await page.locator('#vm-sample-preview-box .vm-sample-pill').count()) >= 1);
      assert.match(await page.locator('#vm-sample-preview-box').textContent(), /예시/);
      assert.equal(await page.locator('#modal-visit-map path.vm-region-path[data-state="visited"]').count(), 0);
      assert.equal((await page.locator('#vm-summary-counts').textContent()).replace(/\s+/g, ' ').trim(), '국내 0/250 · 해외 0곳 · 찜 0곳');
      await page.locator('#modal-visit-map button[aria-label="방문 지도 창 닫기"]').click();

      await page.locator('#header-btn-analytics').click();
      assert.equal(await page.locator('#stat-lt-places-total').textContent(), '0곳');
      await page.evaluate(() => closeModal('modal-analytics', true));
      return { sampleBadged: true, excludedFromMapAndStats: true };
    });

    // 4. 기존 완료 여행 읽기 전용 도출 · 중복 통합 · 누적 통계 확장
    await check('4. 완료 여행 도출(원본 무수정) · 수동 중복 통합 · 통계 확장 확인', async () => {
      await clearDeviceStorage(page);
      const beforeJson = await page.evaluate(async () => {
        const trips = [
          {
            id: 'cmp-kr',
            title: '경주 강릉 완료 여행',
            status: 'completed',
            startDate: '2023-10-10',
            endDate: '2023-10-12',
            countries: ['대한민국'],
            cities: ['강릉', '경주'],
            days: [{ id: 'd1', date: '2023-10-10', city: '강릉', spots: [] }]
          },
          {
            id: 'cmp-jp',
            title: '도쿄 가을 완료 여행',
            status: 'completed',
            startDate: '2024-11-01',
            endDate: '2024-11-04',
            countries: ['일본'],
            cities: ['도쿄'],
            days: [{ id: 'd2', date: '2024-11-01', city: '도쿄', spots: [] }]
          },
          {
            id: 'demo-ex',
            title: '가상 예제 타이베이',
            status: 'completed',
            isSample: true,
            startDate: '2020-01-01',
            endDate: '2020-01-02',
            countries: ['대만'],
            cities: ['타이베이'],
            days: []
          }
        ];
        State.trips = await TripRepository.saveAll(trips);
        State.activeTripId = State.trips[0].id;
        SulsulTravel.HubView.render();
        return JSON.stringify(State.trips);
      });

      // 도출 결과 확인: 강릉시, 경주시, 일본 도쿄 = 3곳 (예시 제외)
      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /방문 3곳/);

      // 동일 기간 강릉시 수동 방문 기록 추가 -> 중복 통합되어 여전히 방문 3곳 유지
      await page.evaluate(async () => {
        await SulsulTravel.PlaceStore.mutate(draft => SulsulTravel.TravelPlaces.createVisit(draft, {
          regionId: 'kr-32-01',
          date: '2023-10-11',
          oneLine: '강릉 수동 추가',
          revisit: true,
          tags: ['바다', '카페']
        }).state);
        SulsulTravel.VisitMapUI.refreshAllViews();
      });
      assert.match(await page.locator('#hub-visit-map-banner').textContent(), /방문 3곳/);
      assert.equal(await page.evaluate(() => JSON.stringify(State.trips)), beforeJson, '원본 여행 무수정 보장');

      // 누적 통계 모달 확인
      await page.locator('#header-btn-analytics').click();
      assert.equal(await page.locator('#stat-lt-places-total').textContent(), '3곳');
      assert.equal(await page.locator('#stat-lt-places-sigungu').textContent(), '2/250');
      assert.equal(await page.locator('#stat-lt-places-overseas').textContent(), '1곳');
      assert.match(await page.locator('#stat-lt-places-section').textContent(), /겹쳐서 합침 1건/);
      assert.match(await page.locator('#stat-lt-place-tags').textContent(), /바다/);
      assert.match(await page.locator('#stat-lt-place-attractions').textContent(), /강릉시/);
      await page.evaluate(() => closeModal('modal-analytics', true));
      return { totalRegions: 3, sigungu: '2/250', overseas: 1, originalTripsUntouched: true };
    });

    // 5. 반응형 320px/390px/1280px × 3-Way 테마 가로 넘침 0 및 44px 터치 경계
    await check('5. 반응형 320px~1280px × 3-Way 테마 가로 넘침 0 및 44px 터치 경계', async () => {
      const matrix = [];
      for (const theme of ['modern', 'deepblack', 'lightgray']) {
        for (const [w, h] of [[320, 568], [390, 844], [1280, 800]]) {
          await page.setViewportSize({ width: w, height: h });
          await page.evaluate(t => { SulsulTravel.SettingsUI.setTheme(t); switchView('hub'); }, theme);
          const geom = await page.evaluate(() => {
            const b1 = document.getElementById('btn-hub-open-visit-map')?.getBoundingClientRect();
            const b2 = document.getElementById('btn-hub-quick-visit')?.getBoundingClientRect();
            return {
              overflow: document.documentElement.scrollWidth > innerWidth,
              b1h: b1 ? Math.round(b1.height) : 0,
              b2h: b2 ? Math.round(b2.height) : 0
            };
          });
          assert.equal(geom.overflow, false, `${theme} ${w}x${h} 가로 넘침 발생`);
          assert.ok(geom.b1h >= 44 && geom.b2h >= 44, `${theme} ${w}x${h} 버튼 높이 44px 미만: ${JSON.stringify(geom)}`);
          matrix.push({ theme, w, ...geom });
        }
      }
      return matrix;
    });

    await check('6. 3D 지구본 드래그 회전 · 미주 칩 · 44px 줌/초기화 · 나라 클릭 상세 (v3.0.4)', async () => {
      await clearDeviceStorage(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('#btn-hub-open-visit-map').click();
      await page.locator('#vm-tab-overseas').click();
      await page.waitForFunction(() => Boolean(SulsulTravel.WorldMap && document.querySelector('.vm-svg-map[data-map-level="world"] [data-code="US"]')));

      // 조작 버튼 3개 44px 이상 확인
      const toolSizes = await page.evaluate(() => [...document.querySelectorAll('.vm-globe-tools button')].map(b => {
        const r = b.getBoundingClientRect();
        return { label: b.getAttribute('aria-label'), w: Math.round(r.width), h: Math.round(r.height) };
      }));
      assert.equal(toolSizes.length, 3);
      for (const b of toolSizes) assert.ok(b.w >= 44 && b.h >= 44, `지구본 버튼 44px 미만: ${JSON.stringify(b)}`);

      // 미주 칩 클릭 -> 회전 후 미국 표시 및 클릭 시 상세 열기
      await page.locator('#visit-map-modal-body [data-on-click="visitMap.setOverseasMacro"][data-macro="americas"]').click();
      await page.waitForFunction(() => {
        const svg = document.querySelector('.vm-svg-map[data-map-level="world"]');
        const lng = Number(svg?.dataset.globeLng);
        return Number.isFinite(lng) && lng < -50 && lng > -130;
      });
      const usHiddenAfterMacro = await page.locator('.vm-svg-map[data-map-level="world"] path[data-code="US"]').evaluate(el => el.classList.contains('vm-back'));
      assert.equal(usHiddenAfterMacro, false, '미주 시점에서 미국이 보여야 함');

      // 확대 · 축소 · 초기화 버튼 검증
      const zoomBefore = Number(await page.locator('.vm-svg-map[data-map-level="world"]').getAttribute('data-globe-zoom'));
      await page.locator('.vm-globe-tools button[data-dir="in"]').click();
      await page.waitForFunction(z => Number(document.querySelector('.vm-svg-map[data-map-level="world"]')?.dataset.globeZoom) > z + 0.1, zoomBefore);
      await page.locator('.vm-globe-tools button[data-on-click="visitMap.resetGlobe"]').click();
      await page.waitForFunction(() => {
        const svg = document.querySelector('.vm-svg-map[data-map-level="world"]');
        return Math.abs(Number(svg?.dataset.globeZoom) - 1.15) < 0.05;
      });

      // 드래그 회전으로 경도 변화 확인 후 미국 클릭 -> 상세 열림
      const lngBeforeDrag = Number(await page.locator('.vm-svg-map[data-map-level="world"]').getAttribute('data-globe-lng'));
      const stageBox = await page.locator('.vm-map-stage').boundingBox();
      await page.mouse.move(stageBox.x + stageBox.width / 2, stageBox.y + stageBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(stageBox.x + stageBox.width / 2 + 50, stageBox.y + stageBox.height / 2 + 10, { steps: 6 });
      await page.mouse.up();
      await page.waitForFunction(prev => Math.abs(Number(document.querySelector('.vm-svg-map[data-map-level="world"]')?.dataset.globeLng) - prev) > 10, lngBeforeDrag);

      // 다시 미주 중앙으로 맞춰 미국 클릭 -> 미국 51개 주 Admin-1 세부 지도 열기 -> 캘리포니아주 클릭
      await page.locator('.vm-globe-tools button[data-on-click="visitMap.resetGlobe"]').click();
      await page.waitForFunction(() => Math.abs(Number(document.querySelector('.vm-svg-map[data-map-level="world"]')?.dataset.globeLng) + 92) < 5);
      await page.locator('.vm-svg-map[data-map-level="world"] path[data-code="US"]').evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await page.waitForFunction(() => Boolean(SulsulTravel.WorldSubregionsPaths && document.querySelector('.vm-svg-map[data-map-level="country"][data-country-code="US"]')));
      const usStateCount = await page.locator('.vm-svg-map[data-map-level="country"] path.vm-region-path').count();
      assert.equal(usStateCount, 51, `미국 주 개수 오류: ${usStateCount}`);
      await page.locator('.vm-svg-map[data-map-level="country"] path[data-region-id="sub:US:ca"]').evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await page.waitForFunction(() => Boolean(document.getElementById('vm-detail-region-name')));
      assert.match(await page.locator('#vm-detail-region-name').textContent(), /캘리포니아/);
      await page.locator('#vm-detail-back').click();
      await page.locator('#vm-back-world').click();
      await page.locator('#modal-visit-map button[aria-label="방문 지도 창 닫기"]').click();
      return { toolSizes, americasVisible: true, dragRotated: true, usStateCount, detailOpened: true };
    });

    await check('7. 발자국 남기기 인라인 검증 · 뉴욕 자동 일치 -> 미국 세부 지도 진입 · 해외->국내 자동 전환 (v3.0.5)', async () => {
      await clearDeviceStorage(page);
      await page.locator('#btn-hub-open-visit-map').click();
      await page.locator('#vm-tab-overseas').click();
      await page.waitForFunction(() => Boolean(SulsulTravel.WorldMap && document.querySelector('.vm-svg-map[data-map-level="world"]')));

      // 해외 탭에서 연 발자국 창: 해외 빠른 칩 노출 + 빈 지역 제출 시 #qv-feedback + aria-invalid
      await page.locator('#vm-quick-btn').click();
      assert.match(await page.locator('#qv-quick-chips').textContent(), /뉴욕/);
      await page.locator('#qv-one-line').fill('야경이 멋졌다');
      await page.locator('#qv-submit-btn').click();
      assert.match(await page.locator('#qv-feedback').textContent(), /먼저 골라 주세요/);
      assert.equal(await page.locator('#qv-region-search').getAttribute('aria-invalid'), 'true');

      // 검색어 '뉴욕'만 치고 바로 저장 -> 미국 세부 지도(data-map-level="country")로 이동 + 뉴욕주 채워짐 + 확인 배너
      await page.locator('#qv-region-search').fill('뉴욕');
      await page.locator('#qv-submit-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-quick-visit')?.classList.contains('sheet-closed'));
      assert.match(await page.locator('.vm-just-saved').textContent(), /뉴욕/);
      assert.match(await page.locator('.vm-just-saved').textContent(), /야경이 멋졌다/);
      await page.waitForFunction(() => document.querySelector('.vm-svg-map[data-map-level="country"][data-country-code="US"] path[data-region-id="sub:US:ny"]')?.getAttribute('data-state') === 'visited');

      // 해외 세부 지도(미국) 상태에서 '지역 바꾸기'로 국내 지역(강릉시) 저장 -> domestic 탭 자동 전환 + 강원도 초점
      await page.locator('#vm-quick-btn').click();
      await page.locator('#qv-change-region-btn').click();
      await page.locator('#qv-region-search').fill('강릉시');
      await page.locator('#qv-one-line').fill('다시 온 강릉');
      await page.locator('#qv-submit-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-quick-visit')?.classList.contains('sheet-closed'));
      assert.equal(await page.locator('#vm-tab-domestic').getAttribute('aria-pressed'), 'true');
      assert.match(await page.locator('.vm-just-saved').textContent(), /강릉시/);
      await page.locator('#modal-visit-map button[aria-label="방문 지도 창 닫기"]').click();

      // 홈에서 발자국 남기기 -> 매칭 안내(#qv-match-hint) + 저장 후 .hub-footprint-recent 카드 + 레벨 XP 상승
      const xpBefore = await page.evaluate(() => SulsulTravel.TravelLevelUI.compute().totalXP);
      await page.locator('#btn-hub-quick-visit').click();
      await page.locator('#qv-quick-chips button', { hasText: '강릉시' }).click();
      assert.match(await page.locator('#qv-match-hint').textContent(), /내 방문 지도/);
      await page.locator('#qv-one-line').fill('홈에서 남긴 발자국');
      await page.locator('#qv-submit-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-quick-visit')?.classList.contains('sheet-closed'));
      assert.match(await page.locator('.hub-footprint-recent').textContent(), /홈에서 남긴 발자국/);
      const xpAfter = await page.evaluate(() => SulsulTravel.TravelLevelUI.compute().totalXP);
      assert.ok(xpAfter > xpBefore, `발자국 저장 후 XP가 증가해야 함 (${xpBefore} -> ${xpAfter})`);
      return { inlineFeedback: true, usNyColored: true, savedBanner: true, switchedToDomestic: true, hubRecent: true, xpBefore, xpAfter };
    });

    await check('9. 인천 본토 우선 프레이밍·자유 팬·비중첩 바·상세지도 오프라인 폴백·GPS/구글지도/연월/에세이 직행 (v3.0.6)', async () => {
      await clearDeviceStorage(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('#btn-hub-open-visit-map').click();
      await page.locator('#vm-tab-domestic').click();
      await page.waitForFunction(() => Boolean(document.querySelector('.vm-svg-map[data-map-level="national"] path[data-sido-id="kr-23"]')));

      // 인천광역시 진입: 본토 우선 프레이밍(flatZoom > 1.5) + 조작 단추가 지도 카드 바깥(.vm-stage-bar)에 있어 겹침 0
      await page.locator('.vm-svg-map[data-map-level="national"] path[data-sido-id="kr-23"]').evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await page.waitForFunction(() => Boolean(document.querySelector('.vm-svg-map[data-map-level="sido"][data-sido-id="kr-23"]')));
      const initialZoom = Number(await page.locator('.vm-svg-map[data-map-level="sido"]').getAttribute('data-flat-zoom'));
      assert.ok(initialZoom > 1.5, `인천 본토 우선 프레이밍 미적용: ${initialZoom}`);
      const noOverlap = await page.evaluate(() => {
        const stage = document.querySelector('.vm-map-stage').getBoundingClientRect();
        const bar = document.querySelector('.vm-stage-bar').getBoundingClientRect();
        const tools = document.querySelector('.vm-map-tools').getBoundingClientRect();
        return { barBelowStage: bar.top >= stage.bottom - 1, toolsOutsideStage: tools.top >= stage.bottom - 1 };
      });
      assert.deepEqual(noOverlap, { barBelowStage: true, toolsOutsideStage: true });

      // 옹진·백령 퀵 점프 칩 -> viewBox 이동 + 1배율 전체 보기에서도 자유 팬 동작
      const vbMain = await page.locator('.vm-svg-map[data-map-level="sido"]').getAttribute('viewBox');
      await page.locator('.vm-jump-btn[data-preset-id="ongjin"]').click();
      const vbOngjin = await page.locator('.vm-svg-map[data-map-level="sido"]').getAttribute('viewBox');
      assert.notEqual(vbOngjin, vbMain, '옹진·백령 퀵 점프가 viewBox를 옮겨야 함');

      await page.locator('.vm-jump-btn[data-preset-id="all"]').click();
      const vbAllBefore = await page.locator('.vm-svg-map[data-map-level="sido"]').getAttribute('viewBox');
      const box = await page.locator('.vm-map-stage').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 - 80, box.y + box.height / 2 - 30, { steps: 6 });
      await page.mouse.up();
      const vbAllAfter = await page.locator('.vm-svg-map[data-map-level="sido"]').getAttribute('viewBox');
      assert.notEqual(vbAllAfter, vbAllBefore, '1배율에서도 세부 지도를 자유롭게 끌 수 있어야 함');

      // [색칠 | 상세] 토글 -> Leaflet 마운트 + 오프라인 타일 차단 안내 배너 + 색칠 복귀
      await page.locator('#vm-mode-leaflet').click();
      await page.waitForFunction(() => Boolean(document.querySelector('.vm-leaflet-host .leaflet-container')));
      await page.locator('.vm-leaflet-offline button').waitFor();
      await page.locator('.vm-leaflet-offline button').click();
      await page.waitForFunction(() => Boolean(document.querySelector('.vm-svg-map[data-map-level="sido"]')));

      // 발자국 남기기: mock geolocation -> 강릉시 자동 선택 + 연·월만 모드 + 저장 후 에세이 쓰기
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'geolocation', {
          configurable: true,
          value: { getCurrentPosition: ok => ok({ coords: { latitude: 37.8056, longitude: 128.9078 } }) }
        });
      });
      await page.locator('#vm-quick-btn').click();
      await page.locator('#qv-change-region-btn').click();
      await page.locator('#qv-gps-btn').click();
      await page.waitForFunction(() => /강릉시/.test(document.getElementById('qv-selected-region-pill')?.textContent || ''));
      assert.match(await page.locator('.qv-coords-line').textContent(), /GPS 위치/);
      await page.locator('.qv-date-seg button[data-mode="month"]').click();
      await page.locator('#qv-date-month').fill('2023-10');
      await page.locator('#qv-spot-name').fill('경포 해변');
      await page.locator('#qv-one-line').fill('가을 바다 산책');
      await page.locator('#qv-save-essay-btn').click();
      await page.waitForFunction(() => { const m = document.getElementById('modal-essay-editor'); return Boolean(m) && !m.classList.contains('sheet-closed'); });
      assert.match(await page.locator('#essay-title-input').inputValue(), /경포 해변/);
      await page.evaluate(() => closeModal('modal-essay-editor', true));

      // 구글 지도 URL 붙여넣기 파싱 확인
      await page.locator('#vm-quick-btn').click();
      await page.locator('#qv-change-region-btn').click();
      await page.locator('#qv-region-search').fill('https://www.google.com/maps/place/Tokyo+Tower/@35.65858,139.74543,17z');
      await page.locator('#qv-apply-parsed-btn').click();
      await page.waitForFunction(() => /도쿄/.test(document.getElementById('qv-selected-region-pill')?.textContent || ''));
      assert.equal(await page.locator('#qv-spot-name').inputValue(), 'Tokyo Tower');
      await page.evaluate(() => closeModal('modal-quick-visit', true));

      // 강릉시 지역 상세에서 구글 지도 외부 링크 및 '2023년 10월' 표시 확인
      await page.evaluate(() => SulsulTravel.VisitMapUI.open({ regionId: 'kr-32-01' }));
      await page.waitForFunction(() => Boolean(document.getElementById('vm-detail-gmaps-link')));
      const gHref = await page.locator('#vm-detail-gmaps-link').getAttribute('href');
      assert.match(gHref, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=37\.8056%2C128\.9078$/);
      assert.match(await page.locator('#visit-map-modal-body').textContent(), /2023년 10월/);
      await page.evaluate(() => closeModal('modal-visit-map', true));

      return { initialZoom, noOverlap, freePanAt1x: true, leafletFallback: true, gpsToEssay: true, googleMapsParsed: true, gHref };
    });

    await check('10. 지구본 193개 해외국 전체 클릭·기록 가능(미등록 .vm-land 0건) + 리비아 기록·커스텀 도시 추가 + 확대 라벨 겹침 0건 (v3.0.7)', async () => {
      await clearDeviceStorage(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('#btn-hub-open-visit-map').click();
      await page.locator('#vm-tab-overseas').click();
      await page.waitForFunction(() => Boolean(SulsulTravel.WorldMap && document.querySelector('.vm-svg-map[data-map-level="world"] path[data-code="US"]')));

      // 해외 지구본에 비활성 .vm-land(KR 제외) 0건, 클릭 가능 해외국 193개
      const globeCounts = await page.evaluate(() => ({
        deadLand: document.querySelectorAll('.vm-svg-map[data-map-level="world"] path.vm-land:not([data-code="KR"])').length,
        activeCountries: document.querySelectorAll('.vm-svg-map[data-map-level="world"] path.vm-region-path').length
      }));
      assert.deepEqual(globeCounts, { deadLand: 0, activeCountries: 193 });

      // 중동·아프리카 회전 -> 리비아(LY) 클릭 -> 커스텀 도시 '트리폴리' 추가 -> 발자국 저장
      await page.locator('#visit-map-modal-body [data-on-click="visitMap.setOverseasMacro"][data-macro="mideast_africa"]').click();
      await page.waitForFunction(() => {
        const lng = Number(document.querySelector('.vm-svg-map[data-map-level="world"]')?.dataset.globeLng);
        return Number.isFinite(lng) && lng > 10 && lng < 40;
      });
      await page.locator('.vm-svg-map[data-map-level="world"] path[data-code="LY"]').evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await page.waitForFunction(() => Boolean(document.querySelector('.vm-svg-map[data-map-level="country"][data-country-code="LY"]')));
      assert.match(await page.locator('.vm-place-bar').textContent(), /리비아/);

      await page.locator('#visit-map-modal-body details.ui-more > summary').click();
      await page.locator('#vm-custom-region-name').fill('트리폴리');
      await page.locator('#vm-custom-region-add').click();
      await page.waitForFunction(() => /트리폴리/.test(document.getElementById('vm-detail-region-name')?.textContent || ''));

      await page.locator('#vm-quick-btn').click();
      await page.locator('#qv-one-line').fill('지중해 고대 유적 산책');
      await page.locator('#qv-submit-btn').click();
      await page.waitForFunction(() => document.getElementById('modal-quick-visit')?.classList.contains('sheet-closed'));
      await page.waitForFunction(() => document.querySelector('.vm-svg-map[data-map-level="world"] path[data-code="LY"]')?.getAttribute('data-state') === 'visited');

      // 확대 시 국가명 라벨과 도시명 라벨 실제 bounding rect 겹침 0건 확인
      await page.locator('#visit-map-modal-body [data-on-click="visitMap.setOverseasMacro"][data-macro="mideast_africa"]').click();
      await page.waitForFunction(() => Math.abs(Number(document.querySelector('.vm-svg-map[data-map-level="world"]')?.dataset.globeLng) - 24) < 3);
      await page.locator('.vm-globe-tools button[data-dir="in"]').click();
      await page.waitForFunction(() => Number(document.querySelector('.vm-svg-map[data-map-level="world"]')?.dataset.globeZoom) > 1.7);
      await page.locator('.vm-globe-tools button[data-dir="in"]').click();
      await page.waitForFunction(() => Number(document.querySelector('.vm-svg-map[data-map-level="world"]')?.dataset.globeZoom) > 2.2);

      const labelAudit = await page.evaluate(() => {
        const items = [...document.querySelectorAll('.vm-globe-label, .vm-globe-city text')].map(el => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent, kind: el.classList.contains('vm-globe-label') ? 'country' : 'city', l: r.left, r: r.right, t: r.top, b: r.bottom };
        }).filter(it => it.r > it.l && it.b > it.t);
        const overlaps = [];
        for (let i = 0; i < items.length; i++) {
          for (let j = i + 1; j < items.length; j++) {
            const a = items[i], b = items[j];
            const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
            const oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
            if (ox > 1 && oy > 1) overlaps.push(`${a.text}(${a.kind}) ↔ ${b.text}(${b.kind})`);
          }
        }
        return {
          total: items.length,
          countries: items.filter(it => it.kind === 'country').length,
          cities: items.filter(it => it.kind === 'city').length,
          overlaps
        };
      });
      assert.ok(labelAudit.countries > 0, `확대 지구본 국가 라벨 누락: ${JSON.stringify(labelAudit)}`);
      assert.deepEqual(labelAudit.overlaps, [], `지구본 라벨 겹침 발견: ${labelAudit.overlaps.join(', ')}`);

      // 리비아(CountryCatalog 미등록 58개국) 지역 상세에서 '여행 만들기' 클릭 시 새 여행 창에 미리 채워짐 확인
      await page.locator('.vm-svg-map[data-map-level="world"] path[data-code="LY"]').evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await page.waitForFunction(() => Boolean(document.querySelector('.vm-svg-map[data-map-level="country"][data-country-code="LY"]')));
      await page.locator('.vm-place-bar button[data-region-id="country:LY"]').click();
      await page.waitForFunction(() => /리비아/.test(document.getElementById('vm-detail-region-name')?.textContent || ''));
      await page.locator('#vm-detail-create-trip').click();
      await page.waitForFunction(() => { const m = document.getElementById('modal-create-trip'); return Boolean(m) && !m.classList.contains('sheet-closed'); });
      assert.equal(await page.locator('#trip-form-countries').inputValue(), '리비아');
      assert.match(await page.locator('#trip-form-title').inputValue(), /리비아/);
      await page.evaluate(() => closeModal('modal-create-trip', true));

      return { globeCounts, labelAudit, createTripPrefilled: true };
    });

    await check('11. 확장 3단계: 취향 프로필 한 줄 · 오늘의 끌림 날짜 고정 · 통계 이유 한 줄 (v3.0.8)', async () => {
      await clearDeviceStorage(page);
      await page.evaluate(async () => {
        await SulsulTravel.PlaceStore.mutate(draft => {
          let s = SulsulTravel.TravelPlaces.createVisit(draft, {
            regionId: 'kr-39-02', date: '2026-10-05', companion: '혼자', revisit: true, recommend: true, oneLine: '가을 제주', tags: ['섬', '온천']
          }).state;
          s = SulsulTravel.TravelPlaces.createVisit(s, {
            regionId: 'kr-39-02', date: '2026-10-18', companion: '혼자', revisit: true, oneLine: '다시 찾은 제주', tags: ['섬', '온천']
          }).state;
          return SulsulTravel.TravelPlaces.toggleWishlist(s, 'kr-37-17', { reason: '겨울 섬 보러' }).state;
        });
        await SulsulTravel.EssayStore.mutate(draft => SulsulTravel.TravelEssays.createEssay(draft, {
          regionId: 'kr-39-02', title: '제주의 가을', body: '섬과 온천에서 보낸 이틀.', date: '2026-10-19', tags: ['섬', '온천']
        }).state);
        SulsulTravel.VisitMapUI.refreshAllViews();
      });

      const tasteHub = await page.locator('#hub-taste-profile').textContent();
      assert.match(tasteHub, /섬과 온천에 끌리고, 가을에 혼자 떠나는 사람/);
      const todayFirst = await page.locator('#hub-today-attraction').textContent();
      const todayRegionFirst = await page.locator('#hub-today-attraction').getAttribute('data-region-id');
      assert.equal(todayRegionFirst, 'kr-37-17');
      assert.match(todayFirst, /울릉군/);
      assert.match(todayFirst, /겨울 섬 보러/);

      // 다시 그려도 같은 날 오늘의 끌림이 동일 유지
      await page.evaluate(() => SulsulTravel.VisitMapUI.refreshAllViews());
      assert.equal(await page.locator('#hub-today-attraction').getAttribute('data-region-id'), todayRegionFirst);

      // 누적 통계에서 취향 한 줄 · 오늘의 끌림 · 마음이 끌린 곳 이유 한 줄 확인
      await page.locator('#header-btn-analytics').click();
      assert.match(await page.locator('#stat-lt-taste-profile').textContent(), /섬과 온천에 끌리고, 가을에 혼자 떠나는 사람/);
      assert.match(await page.locator('#stat-lt-today-attraction').textContent(), /울릉군/);
      const attractionsText = await page.locator('#stat-lt-place-attractions').textContent();
      assert.match(attractionsText, /2번 다녀오고 에세이 1편을 남긴, 또 가고 싶은 곳/);
      assert.doesNotMatch(attractionsText, /점/);
      await page.evaluate(() => closeModal('modal-analytics', true));

      // 허브 '오늘의 끌림' 클릭 -> 지역 상세 이동 + 이유 한 줄 표시
      await page.locator('#hub-today-attraction').click();
      await page.waitForFunction(() => /울릉군/.test(document.getElementById('vm-detail-region-name')?.textContent || ''));
      assert.match(await page.locator('#vm-detail-attraction-reason').textContent(), /겨울 섬 보러/);
      await page.evaluate(() => closeModal('modal-visit-map', true));

      return { tasteHub, todayRegionFirst };
    });

    await check('8. 페이지 JavaScript 오류 0건', async () => {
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
