/* AI 다중 모델·초안 엔진(js/application/ai-engine.js) 분리 및 빈 응답 폴백 검증 (v2.3.7, 계획 4단계 28차).
 * Run: PLAYWRIGHT_MODULE=<optional> CHROME_PATH=<optional> node tests/ai-engine.browser.cjs */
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

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
  const results = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    let apiMode = 'empty_parts';
    let apiCalls = 0;
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.hostname === '127.0.0.1') return r.continue();
      if (u.hostname === 'generativelanguage.googleapis.com') {
        apiCalls += 1;
        if (apiMode === 'empty_parts') {
          return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [] } }] }) });
        }
        if (apiMode === 'fallback_second') {
          if (apiCalls === 1) {
            return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [] } }] }) });
          }
          return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK_SECOND_MODEL' }] } }] }) });
        }
      }
      return r.abort();
    });
    await page.addInitScript(() => {
      localStorage.setItem('st_demo_choice_v1', 'dismissed');
      localStorage.setItem('st_gemini_key', 'AIzaSyTestKey1234567890');
    });

    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.SulsulShell?.started && window.SulsulTravel?.AiEngine));

    // 1. AiEngine API 고정 및 데드 코드 제거 확인 + parseJsonBlock 검증
    {
      const apiCheck = await page.evaluate(() => {
        const eng = window.SulsulTravel.AiEngine;
        const parsed = eng.parseJsonBlock('```json\n[{"dayNum":1,},]\n```', '[', ']');
        let oversizedErr = null;
        try { eng.parseJsonBlock('[' + 'a'.repeat(500001) + ']', '[', ']'); } catch (e) { oversizedErr = e.code; }
        return {
          frozen: Object.isFrozen(eng),
          models: [...eng.MODELS],
          hasCreateEmpty: typeof window.createEmptyTripDraft !== 'undefined',
          hasNormOrder: typeof window.normalizeDraftDaysOrder !== 'undefined',
          parsed,
          oversizedErr
        };
      });
      assert.equal(apiCheck.frozen, true);
      assert.deepEqual(apiCheck.models, ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash']);
      assert.equal(apiCheck.hasCreateEmpty, false);
      assert.equal(apiCheck.hasNormOrder, false);
      assert.deepEqual(apiCheck.parsed, [{ dayNum: 1 }]);
      assert.equal(apiCheck.oversizedErr, 'INVALID_OUTPUT');
      results.push({ name: 'ai_engine_api_and_json_parser', passed: true });
    }

    // 2. HTTP 200 빈 parts([]) 응답: TypeError 없이 한국어 안내로 폴백
    {
      apiMode = 'empty_parts';
      apiCalls = 0;
      const emptyCheck = await page.evaluate(async () => {
        try {
          await callGeminiApiWithFallback('test');
          return { ok: true };
        } catch (e) {
          return { ok: false, code: e.code, userMessage: e.userMessage, status: e.details?.status, detailMsg: e.details?.message };
        }
      });
      assert.equal(apiCalls, 3, '3개 후보 모델을 모두 시도해야 한다');
      assert.equal(emptyCheck.ok, false);
      assert.equal(emptyCheck.code, 'ALL_AI_MODELS_FAILED');
      assert.equal(emptyCheck.status, 200);
      assert.equal(emptyCheck.detailMsg, '빈 AI 응답');
      assert.doesNotMatch(emptyCheck.userMessage, /Cannot read properties|TypeError/i);
      results.push({ name: 'empty_parts_graceful_fallback', passed: true });
    }

    // 3. 첫 모델 빈 응답 후 두 번째 모델 정상 응답 시 성공 및 fallback 표시
    {
      apiMode = 'fallback_second';
      apiCalls = 0;
      const secondCheck = await page.evaluate(async () => {
        State.aiFallbackActive = false;
        const text = await callGeminiApiWithFallback('test');
        return { text, fallbackActive: State.aiFallbackActive };
      });
      assert.equal(apiCalls, 2);
      assert.equal(secondCheck.text, 'OK_SECOND_MODEL');
      assert.equal(secondCheck.fallbackActive, true);
      results.push({ name: 'second_model_recovery_after_empty_parts', passed: true });
    }

    // 4. getAiOrchestrator 정상 로드 확인
    {
      const orchCheck = await page.evaluate(async () => {
        const flow = await getAiOrchestrator();
        return { hasReject: typeof flow?.reject === 'function', hasApprove: typeof flow?.approve === 'function' };
      });
      assert.deepEqual(orchCheck, { hasReject: true, hasApprove: true });
      results.push({ name: 'orchestrator_dynamic_import_ok', passed: true });
    }

    assert.deepEqual(errors, [], '페이지 오류가 없어야 한다: ' + errors.join('; '));
    console.log(JSON.stringify({ passed: results.length, results }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
})();
