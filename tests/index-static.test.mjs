import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

// 앱 본문 스크립트는 v2.6.7에서 js/app/으로 옮겼고 v2.7.1에서 셋으로 나눴다. 있어야 할 것과 없어야 할 것을 HTML과 함께 본다.
const appScript = ['trip-commands', 'modal-control', 'main'].map(name => readFileSync(new URL(`../js/app/${name}.js`, import.meta.url), 'utf8')).join('\n');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8') + '\n' + appScript;
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
const chronicle = readFileSync(new URL('../술술트래블신록.md', import.meta.url), 'utf8');
const companion = readFileSync(new URL('../js/presentation/companion-ui.js', import.meta.url), 'utf8');
const todayView = readFileSync(new URL('../js/presentation/today-view.js', import.meta.url), 'utf8');
const budgetPacing = readFileSync(new URL('../js/presentation/budget-pacing.js', import.meta.url), 'utf8');
const spotCards = readFileSync(new URL('../js/presentation/spot-cards.js', import.meta.url), 'utf8');
const spotRealignmentUi = readFileSync(new URL('../js/presentation/spot-realignment-ui.js', import.meta.url), 'utf8');
const companionCss = readFileSync(new URL('../css/companion.css', import.meta.url), 'utf8');
const appThemeCss = readFileSync(new URL('../css/app-theme.css', import.meta.url), 'utf8');
const homeCss = readFileSync(new URL('../css/home.css', import.meta.url), 'utf8');
const tripDayCss = readFileSync(new URL('../css/trip-day.css', import.meta.url), 'utf8');
const utilitiesCss = readFileSync(new URL('../css/utilities.css', import.meta.url), 'utf8');
const kbTravel = readFileSync(new URL('../kb-travel.js', import.meta.url), 'utf8');
const checklistTab = readFileSync(new URL('../js/presentation/checklist-tab.js', import.meta.url), 'utf8');
const planGuides = readFileSync(new URL('../js/presentation/plan-guides.js', import.meta.url), 'utf8');
const planBlocks = readFileSync(new URL('../js/presentation/plan-blocks.js', import.meta.url), 'utf8');
const planTimeline = readFileSync(new URL('../js/presentation/plan-timeline.js', import.meta.url), 'utf8');
const planMap = readFileSync(new URL('../js/presentation/plan-map.js', import.meta.url), 'utf8');
const routeMap = readFileSync(new URL('../js/presentation/route-map.js', import.meta.url), 'utf8');
const hubView = readFileSync(new URL('../js/presentation/hub-view.js', import.meta.url), 'utf8');
const settingsUi = readFileSync(new URL('../js/presentation/settings-ui.js', import.meta.url), 'utf8');
const scheduleTuningUi = readFileSync(new URL('../js/presentation/schedule-tuning-ui.js', import.meta.url), 'utf8');
const createTripUi = readFileSync(new URL('../js/presentation/create-trip-ui.js', import.meta.url), 'utf8');
const draftStudioUi = readFileSync(new URL('../js/presentation/draft-studio-ui.js', import.meta.url), 'utf8');
const destinationSearch = readFileSync(new URL('../js/presentation/destination-search.js', import.meta.url), 'utf8');
const aiEngine = readFileSync(new URL('../js/application/ai-engine.js', import.meta.url), 'utf8');
const aiDraftUi = readFileSync(new URL('../js/presentation/ai-draft-ui.js', import.meta.url), 'utf8');
const fieldToolsUi = readFileSync(new URL('../js/presentation/field-tools-ui.js', import.meta.url), 'utf8');
const gistSyncUi = readFileSync(new URL('../js/presentation/gist-sync-ui.js', import.meta.url), 'utf8');
const packSa = readFileSync(new URL('../js/destinations/pack-south-america.js', import.meta.url), 'utf8');
const countryCatalog = readFileSync(new URL('../js/domain/country-catalog.js', import.meta.url), 'utf8');
const packageMetadata = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const backupUi = readFileSync(new URL('../js/presentation/travel-backup-ui.js', import.meta.url), 'utf8');
const appVersion = html.match(/const APP_VER\s*=\s*'([^']+)'/)?.[1];

test('all classic inline scripts parse', () => {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype=["']module["'])[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0);
  scripts.forEach((match, index) => {
    assert.doesNotThrow(() => new Function(match[1]), `inline script ${index + 1} must parse`);
  });
});

test('AI review wiring and offline cache entries are present', () => {
  for (const id of ['modal-ai-draft-review', 'ai-draft-review-original',
    'ai-draft-review-proposal', 'btn-apply-ai-draft']) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
  assert.match(html, /js\/infrastructure\/storage\/legacy-trip-repository\.js/);
  assert.match(html, /js\/infrastructure\/storage\/journal-overflow-repository\.js/);
  assert.match(sw, /js\/infrastructure\/storage\/legacy-trip-repository\.js/);
  assert.match(sw, /js\/infrastructure\/storage\/journal-overflow-repository\.js/);
  assert.match(sw, /js\/application\/orchestration\.mjs/);
  assert.match(sw, /js\/domain\/replan\.mjs/);
});

test('travel-stage navigation and reviewed RePlan are wired', () => {
  for (const id of ['nav-tab-plan', 'nav-tab-today', 'nav-tab-journal', 'nav-tab-checklist',
    'big-plan-container', 'plan-block-detail-page', 'plan-block-detail-container',
    'modal-plan-block-edit', 'today-overview-container', 'modal-replan-review']) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
  assert.match(scheduleTuningUi, /function applyPendingReplan\(/);
  assert.match(scheduleTuningUi, /protectedSpotsMatch/);
  assert.match(planBlocks, /function inferPlace\(day\)/);
  assert.match(planBlocks, /async function submitEdit\(\{ regenerate = false \} = \{\}\)/);
  assert.match(planBlocks, /function openActiveReplan\(\)/);
  assert.match(scheduleTuningUi, /range:\$\{Number\(startNum\)\}:\$\{Number\(endNum\)\}/);
  assert.match(html, /window\.addEventListener\('popstate'/);
  assert.match(planBlocks, /day\.loc, day\.cityName, day\.city, day\.route, day\.title/);
  assert.match(sw, /const CACHE_PREFIX = 'st-shell-'/);
});

test('new trip creation passes major cities into the AI itinerary flow', () => {
  assert.match(html, /id=["']trip-form-cities["']/);
  assert.match(createTripUi, /let shouldGenerateAi =/);
  assert.match(createTripUi, /void generateAiItinerary\(\)/);
  assert.match(aiDraftUi, /우선 방문할 주요 도시\/거점/);
  assert.match(createTripUi, /requestedCities\.join\(', '\)/);
  assert.match(createTripUi, /const calculatedHubs = allocateTripHubs\(countries, requestedCities, durationDays\)/);
  assert.match(createTripUi, /planSource: shouldGenerateAi \? 'ai_pending'/);
});

test('AI itinerary approval updates day identity, rebuilds initial plan blocks, and rejects sparse schedules', () => {
  assert.match(aiEngine, /target\.title = plainValue\(proposed\.title/);
  assert.match(aiEngine, /const city = plainValue\(proposed\.city, 100\)/);
  assert.match(aiEngine, /T\.TripCities\.placeDay\(target, city, trip\.countries\)/);
  assert.match(aiEngine, /replacePlanStructure: Boolean\(job\.input\.replacePlanStructure\)/);
  assert.match(aiEngine, /trip\.days\.forEach\(day => delete day\.planBlockId\)/);
  const validator = readFileSync(new URL('../js/domain/ai-draft-validation.js', import.meta.url), 'utf8');
  assert.equal((html.match(/function validateAiDraftPayload\(/g) || []).length, 1);
  assert.match(aiEngine, /T\.AiDraftValidation\.validate/);
  assert.match(validator, /Number\(day\.dayNum\) !== index \+ 1/);
  assert.match(validator, /day\.spots\.length < minimum/);
  // 일정 초안 지시문과 형식 오류 재시도는 v2.3.6부터 js/presentation/ai-draft-ui.js에 있다.
  assert.match(aiDraftUi, /minSpotsPerDay: isLongTrip \? 3 : 4/);
  assert.match(aiDraftUi, /const spotDensityRule = isLongTrip/);
  assert.match(aiDraftUi, /:00 또는 :30으로 시작/);
  assert.match(aiDraftUi, /result\.errorCode === 'INVALID_OUTPUT'/);
  assert.doesNotMatch(html, /onclick="(approve|reject)ActiveAiDraft\(\)"/);
});

test('big plan edits can trigger scoped AI regeneration without a free-travel fallback', () => {
  assert.match(html, /id=["']btn-save-plan-block-ai["']/);
  assert.match(html, /data-on-click="planBlocks\.submitEdit" data-regenerate="true"/);
  assert.match(scheduleTuningUi, /function startPlanBlockAiRegeneration\(blockId, reason\)/);
  assert.match(scheduleTuningUi, /function buildAiReplanPrompt\(/);
  assert.match(scheduleTuningUi, /사용자가 편집하고 저장한 큰 계획/);
  assert.match(planBlocks, /data-on-click="planBlocks\.regenerateByIndex"/);
  assert.doesNotMatch(html + createTripUi, /countriesStr \? splitTravelList\(countriesStr\) : \['자유여행'\]/);
  assert.doesNotMatch(html + createTripUi, /State\.createTripSelectedConcepts\.slice\(\)\s*:\s*\['자유여행'\]/);
});

test('legacy destructive AI paths and mock OCR are absent', () => {
  assert.doesNotMatch(html + aiEngine, /trip\.days\s*=\s*parsedDays/);
  assert.doesNotMatch(html + aiEngine, /mockReceiptOcr/);
  assert.match(aiEngine, /TripRepository\.applyDraft/);
});

test('journal approval has an IndexedDB overflow path for full localStorage', () => {
  assert.match(html, /async function restoreJournalOverflowEntries\(\)/);
  assert.match(aiEngine, /saveJournalOverflowEntry\(fallbackTrip, job\.input\.dayIndex/);
  assert.match(aiEngine, /job\.kind !== 'journal' \|\| !isStorageWriteFailure\(error\)/);
});

test('Gemini uses current models and header based API key transport', () => {
  assert.match(aiEngine, /const AI_MODELS = Object\.freeze\(\['gemini-3\.1-flash-lite', 'gemini-3\.5-flash-lite', 'gemini-3\.5-flash'\]\)/);
  assert.match(aiEngine, /for \(const model of AI_MODELS\)/);
  assert.match(aiEngine, /models\/\$\{model\}:generateContent/);
  assert.match(aiEngine, /quotaFailureCount \+= 1/);
  assert.match(aiEngine, /'x-goog-api-key': key/);
  assert.doesNotMatch(html + aiEngine, /models\/gemini-2\.0-flash:generateContent\?key=/);
  assert.match(html, new RegExp(`js/application/ai-engine\\.js\\?v=${appVersion}`));
  assert.match(sw, new RegExp(`js/application/ai-engine\\.js\\?v=${appVersion}`));
  assert.doesNotMatch(html + aiEngine, /function createEmptyTripDraft\(|function normalizeDraftDaysOrder\(/);
});

test('mobile travel notebook presentation is bundled and protected from CDN regressions', () => {
  assert.ok(appVersion);
  assert.match(html, new RegExp(`css/utilities\\.css\\?v=${appVersion}`));
  assert.match(html, new RegExp(`css/companion\\.css\\?v=${appVersion}`));
  assert.match(html, new RegExp(`js/presentation/companion-ui\\.js\\?v=${appVersion}`));
  assert.match(html, /id=["']companion-main-nav["']/);
  assert.match(html, /id=["']companion-plan-nav["']/);
  assert.doesNotMatch(html, /cdn\.tailwindcss\.com/);
  assert.doesNotMatch(html, /cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome/);
  // v2.3.3: 큰 계획 화면과 거점 상세는 plan-blocks.js로 옮겼다. companion-ui.js에는 그리기·인라인 처리기가 없다.
  assert.match(planBlocks, /function render\(\)/);
  assert.match(planBlocks, /function detailHtml\(block, selected\)/);
  assert.match(planBlocks, /jump: element => jumpToBlock\(/);
  assert.doesNotMatch(companion, /function renderCompanionPlan\(|function renderCompanionDetail\(|function scrollToPlanBlock\(|onclick=|innerHTML/);
  // v2.3.0: 오늘 화면은 js/presentation/today-view.js(SulsulTravel.TodayView)로 옮겼다.
  assert.match(todayView, /function render\(/);
  assert.match(html, new RegExp(`js/presentation/today-view\\.js\\?v=${appVersion}`));
  assert.match(sw, new RegExp(`js/presentation/today-view\\.js\\?v=${appVersion}`));
  assert.doesNotMatch(companion, /function renderCompanionToday\(|window\.State\?\./);
  // v2.3.1: 예산 소진 속도는 js/presentation/budget-pacing.js(SulsulTravel.BudgetPacing)로 옮겼다. 없는 칸(totalBudgetKrw·e.currency)을 다시 읽지 않는다.
  assert.match(budgetPacing, /function calculate\(trip, now = new Date\(\)\)/);
  assert.match(budgetPacing, /T\.LifetimeAnalytics\.tripBudgetKrw\(trip\)/);
  assert.match(budgetPacing, /resolveTodayDayIndex\(trip, now\)/);
  assert.doesNotMatch(budgetPacing.replace(/\/\*[\s\S]*?\*\//g, ''), /totalBudgetKrw\s*\|\||walletData|new Date\(trip\.startDate\)/);
  assert.match(html, new RegExp(`js/presentation/budget-pacing\\.js\\?v=${appVersion}`));
  assert.match(sw, new RegExp(`js/presentation/budget-pacing\\.js\\?v=${appVersion}`));
  assert.doesNotMatch(companion + todayView, /calculateBudgetPacing|updateBudgetPacingHud|pacingMiniHtml/);
  // v2.3.2: 일정 카드·하루 일정 줄은 js/presentation/spot-cards.js(SulsulTravel.SpotCards)로 옮겼고 인라인 처리기가 없다.
  // 정렬은 commitLiveSchedule로 저장한다. 그래서 화면을 다시 그리고 변경 이력에 남는다(v3.0.2).
  assert.match(spotCards, /function spotHtml\(/);
  assert.match(spotCards, /function timelineHtml\(/);
  assert.doesNotMatch(spotCards, /onclick=/);
  assert.match(html, new RegExp(`js/presentation/spot-cards\\.js\\?v=${appVersion}`));
  assert.match(sw, new RegExp(`js/presentation/spot-cards\\.js\\?v=${appVersion}`));
  assert.ok(html.indexOf('js/presentation/ui-actions.js') < html.indexOf('js/presentation/spot-cards.js'), 'spot-cards.js는 ui-actions.js 뒤에 불러온다');
  assert.doesNotMatch(companion + todayView, /function companionSpot\(|function companionTimeline\(|companionDayPicker\(|openCompanionDirections\(/);
  assert.doesNotMatch(spotRealignmentUi, /renderPlanDetail\(/);
  assert.match(spotRealignmentUi, /root\.commitLiveSchedule\(\{/);
  // 5탭은 여행 바 아래에 있고 내리면 헤더 밑에 붙는다(v3.0.1). 화면 아래의 독은 홈에만 있다.
  assert.match(tripDayCss, /#companion-main-nav \{[^}]*position: sticky/);
  assert.doesNotMatch(companionCss, /#companion-main-nav[^}]*position:fixed/);
  assert.match(companionCss, /min-height:44px/);
  assert.match(utilitiesCss, /\.flex/);
  for (const asset of [
    `css/utilities.css?v=${appVersion}`,
    `css/app-theme.css?v=${appVersion}`,
    `css/companion.css?v=${appVersion}`,
    `js/presentation/companion-ui.js?v=${appVersion}`,
    'vendor/leaflet/leaflet.js',
    'vendor/leaflet/images/marker-icon-2x.png',
    'vendor/lz-string/lz-string.min.js'
  ]) assert.match(sw, new RegExp(asset.replace(/[.?]/g, '\\$&')));
});

test('hub filter has 3-column single row and rare card actions live in the trip menu (R-16, v2.6.8)', () => {
  // 3-column single row filter setup: country, city, concept
  assert.match(html, /<div class="hub-advanced-filters">\s*<select id="hub-filter-country"/);
  assert.match(homeCss, /\.hub-advanced-filters \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(html, /id=["']hub-filter-country["']/);
  assert.match(html, /id=["']hub-filter-city["']/);
  assert.match(html, /id=["']hub-filter-concept["']/);
  assert.doesNotMatch(html, /id=["']hub-filter-city["'][^>]*class=["'][^"']*\bhidden\b/);

  // Cards must NOT have duplicateTrip buttons in markup
  assert.doesNotMatch(html + hubView, /onclick=["']duplicateTrip\(/);

  // 사진·PDF·삭제는 카드가 아니라 더보기 창에 한 번씩만 있다
  for (const action of ['uploadCover', 'removeCover', 'openPdf', 'deleteTrip']) {
    assert.equal(hubView.split(`data-on-click="hub.${action}"`).length, 2, action);
  }
  assert.match(hubView, /data-on-click="hub\.openMenu"/);
});

test('card touch swipe handlers and hidden drawers are purged for mobile stability (v1.7.0)', () => {
  assert.doesNotMatch(html, /handleTripSwipeStart/);
  assert.doesNotMatch(html, /handleTripSwipeMove/);
  assert.doesNotMatch(html, /handleTripSwipeEnd/);
  assert.doesNotMatch(html, /trip-swipe-container/);
  assert.doesNotMatch(html, /trip-swipe-front/);
});

test('pwa manifest and safe-zone icon assets are wired with cache-busting', () => {
  assert.match(html, new RegExp(`<link rel="manifest" href="manifest\\.webmanifest\\?v=${appVersion}">`));
  assert.match(html, new RegExp(`icons/icon-192-v115\\.png\\?v=${appVersion}`));
  assert.match(html, new RegExp(`favicon\\.png\\?v=${appVersion}`));
});

test('색은 css/app-theme.css의 테마 변수로만 정하고, 고른 테마 단추는 aria-pressed로 구별한다 (v1.7.1, v3.0.1)', () => {
  // WCAG AAA contrast overrides for non-dark / modern / light themes (moved to css/app-theme.css in v2.5.7)
  assert.doesNotMatch(html, /<style\b/i);
  assert.match(html, new RegExp(`css/app-theme\\.css\\?v=${appVersion.replace(/\./g, '\\.')}`));
  // 3-Way design tokens consolidated in css/app-theme.css (v2.5.8 single source of truth)
  assert.match(appThemeCss, /--bg:\s*#F5EFEB/);
  assert.doesNotMatch(companionCss, /--bg:\s*#F5EFEB/);
  // 옛 색 이름표(text-amber-400 등)를 밝은 테마에서 덮어쓰던 규칙은 그 이름표를 쓰는 곳이 없어 지웠다. 다시 생기면 안 된다.
  assert.doesNotMatch(appThemeCss, /\.(?:text|bg|border|from|to|via)-(?:amber|yellow|slate|rose|emerald|sky|indigo|violet)-\d/);
  const screens = html + readdirSync(new URL('../js/presentation/', import.meta.url)).map(name => readFileSync(new URL(`../js/presentation/${name}`, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(screens, /class="[^"]*\b(?:text|bg|border)-(?:amber|yellow|slate|rose|emerald|sky|indigo|violet)-\d/);

  // 고른 단추만 칠한다. 화면 테마로 칠하면 '기기 설정'을 고를 때 두 개가 선택된 것처럼 보인다(v2.8.1).
  assert.doesNotMatch(appThemeCss, /#btn-theme-/);
  assert.match(settingsUi, /setAttribute\('aria-pressed'/);
});

test('sulsul-diary card status gradients and bottom progress bar are wired (v1.7.2)', () => {
  assert.match(appThemeCss, /\.trip-st-card/);
  assert.match(appThemeCss, /\.trip-st-ongoing/);
  assert.match(appThemeCss, /\.trip-st-completed/);
  assert.match(appThemeCss, /\.trip-st-bucket/);
  assert.match(appThemeCss, /\.trip-bottom-bar/);
  assert.match(hubView, /class="trip-bottom-bar"/);
  // 상태 네 가지의 색은 변수로 정한다(v3.0.1). '준비 중'은 카드의 기본 모양이라 따로 규칙이 없다.
  for (const status of ['planned', 'ongoing', 'completed', 'bucket']) for (const part of ['bg', 'ink', 'line']) assert.equal(appThemeCss.split(`--st-${status}-${part}:`).length - 1, 2, `--st-${status}-${part}는 밝은 테마와 어두운 테마에 하나씩 있어야 한다`);
});

test('editorial footer, donation modal, guides, and copyright are complete (v1.7.2)', () => {
  assert.match(html, /id=["']hub-sulsul-footer["']/);
  assert.match(html, /Copyright © 2026 CoBa's Sulsul Travel\. All rights reserved\./);
  assert.match(html, /id=["']modal-donation["']/);
  assert.match(html, /id=["']modal-user-guide["']/);
  assert.match(html, /id=["']modal-device-sync["']/);
  assert.match(html, /id=["']modal-privacy["']/);
  assert.match(settingsUi, /function openDonationModal\(/);
  assert.match(settingsUi, /function copyDonationLink\(/);
  assert.match(settingsUi, /function openDonationLink\(/);
  assert.match(settingsUi, /https:\/\/blog\.naver\.com\/PostList\.naver\?blogId=ysparkbc37&from=postList&categoryNo=15/);
});

test('global country database expanded to 140+ countries and custom destination fallback supported (v1.7.3)', () => {
  // Region filter tabs 8 categories
  assert.match(html, /id=["']tab-reg-south_central_asia["']/);
  assert.match(html, /id=["']tab-reg-oceania["']/);
  assert.match(html, /id=["']tab-reg-mideast_africa["']/);

  // Representative newly added countries (moved to js/domain/country-catalog.js in v2.5.1)
  assert.match(countryCatalog, /name:\s*['"]인도['"]/);
  assert.match(countryCatalog, /name:\s*['"]네팔['"]/);
  assert.match(countryCatalog, /name:\s*['"]몰디브['"]/);
  assert.match(countryCatalog, /name:\s*['"]우즈베키스탄['"]/);
  assert.match(countryCatalog, /name:\s*['"]슬로베니아['"]/);
  assert.match(countryCatalog, /name:\s*['"]몰타['"]/);
  assert.match(countryCatalog, /name:\s*['"]에콰도르['"]/);
  assert.match(countryCatalog, /name:\s*['"]팔라우['"]/);
  assert.match(countryCatalog, /name:\s*['"]프렌치 폴리네시아['"]/);
  assert.match(countryCatalog, /name:\s*['"]사우디아라비아['"]/);
  assert.match(countryCatalog, /name:\s*['"]모리셔스['"]/);
  assert.match(countryCatalog, /name:\s*['"]나미비아['"]/);

  // Fallback custom addition function
  // 두 창이 같은 찾기를 쓴다(v2.8.8)
  assert.match(createTripUi, /DestinationSearch\.create\(/);
  assert.match(createTripUi, /addCustomCountry: name => destinations\(\)\.addCustomCountry\(name\)/);
});

test('footer nav gap spacing, multi-country hub allocation & trip draft studio supported (v1.7.4)', () => {
  // 1. 푸터 안내 단추는 서로 붙지 않고 44px로 누른다 (v3.0.1에 css/home.css로 옮겼다)
  assert.match(homeCss, /#hub-sulsul-footer nav \{[^}]*gap: 0 8px;/);
  assert.match(homeCss, /#hub-sulsul-footer nav button \{ min-height: 44px;/);

  // 2. Macro hub allocation engine
  assert.match(createTripUi, /function allocateTripHubs\(/);

  // 3. Trip draft studio
  assert.match(draftStudioUi, /function openTripDraftStudio\(/);
  assert.match(draftStudioUi, /function renderDraftStudioHubSteppers\(/);
  assert.match(draftStudioUi, /function saveDraftStudioSettingsOnly\(/);
  assert.match(draftStudioUi, /function executeDraftStudioGeneration\(/);
});

// v3.0.1: 고르는 알약은 .spirit-chip 하나뿐이다. 고른 상태는 클래스가 아니라 aria-pressed가 정한다.
test('every selection chip shares one style and shows its state through aria-pressed', () => {
  const css = ['app-theme', 'companion', 'companion-refresh', 'home', 'trip-day', 'trip-tabs', 'windows', 'sheets'].map(name => readFileSync(new URL(`../css/${name}.css`, import.meta.url), 'utf8')).join('\n');
  assert.match(readFileSync(new URL('../css/travel-spirit.css', import.meta.url), 'utf8'), /\.spirit-chip\[aria-pressed="true"\] \{/);
  assert.doesNotMatch(css, /\.sulsul-chip[\w-]*(?:\.[\w-]+)*\s*[,{]/);
  assert.doesNotMatch(html + createTripUi + draftStudioUi + destinationSearch, /sulsul-chip/);
  for (const prefix of ['tab-reg-', 'draft-tab-reg-']) {
    const tabs = [...html.matchAll(new RegExp(`id="${prefix}[a-z_]+" class="spirit-chip"[^>]*aria-pressed="(true|false)"`, 'g'))].map(match => match[1]);
    assert.deepEqual(tabs, ['true', ...Array(7).fill('false')], prefix);
  }
});

test('draft studio destination editor & receipt camera capture supported (v1.7.6)', () => {
  // 1. Receipt camera capture inputs with capture="environment"
  assert.match(html, /id=["']exp-tab-receipt-camera["'][^>]*capture=["']environment["']/);
  assert.match(html, /id=["']exp-receipt-camera["'][^>]*capture=["']environment["']/);
  assert.match(html, /id=["']exp-tab-receipt-file["']/);
  assert.match(html, /id=["']exp-receipt-file["']/);

  // 2. Receipt translation and international currency (v2.3.5부터 js/presentation/receipt-scan.js)
  const receiptScan = readFileSync(new URL('../js/presentation/receipt-scan.js', import.meta.url), 'utf8');
  assert.match(receiptScan, /itemSummary/);
  assert.match(receiptScan, /한국어로 번역/);
  assert.doesNotMatch(html, /callGeminiVisionApiWithFallback/);

  // 3. Draft Studio destination editor Card 1 components
  assert.match(html, /id=["']draft-tab-reg-all["']/);
  assert.match(html, /id=["']draft-studio-search-input["']/);
  assert.match(html, /id=["']draft-studio-country-chips["']/);
  assert.match(html, /id=["']draft-studio-selected-destinations-board["']/);

  // 4. 새 여행 만들기와 일정 초안 창이 같은 고르기를 쓴다(v2.8.8, v3.0.1)
  assert.match(draftStudioUi, /DestinationSearch\.create\(/);
  assert.match(draftStudioUi, /function recalcDraftStudioHubs\(/);
  for (const name of ['setRegion', 'typed', 'render', 'renderBoard', 'toggleCountry', 'toggleCity', 'addOwnCity']) assert.match(destinationSearch, new RegExp(`function ${name}\\(`), name);
});

test("준비물의 '필수' 표시는 한 가지 모양이고 색은 테마 변수로 정한다 (v1.7.7, v3.0.1)", () => {
  const tripTabsCss = readFileSync(new URL('../css/trip-tabs.css', import.meta.url), 'utf8');
  for (const source of [checklistTab, planGuides]) assert.match(source, /checklist-urgent/);
  const rule = /\.checklist-urgent\s*\{([^}]*)\}/.exec(tripTabsCss)?.[1] || '';
  assert.match(rule, /var\(--/);
  assert.doesNotMatch(rule, /#[0-9a-f]{3,8}|rgba?\(/i);
  assert.match(html, /checklist-progress-badge/);
  // 색마다 따로 있던 배지 다섯 가지는 쓰는 곳이 없어 지웠다.
  assert.doesNotMatch(companionCss + appThemeCss + checklistTab + planGuides, /sulsul-badge-/);
});

test('우리가 고치는 js·css는 모두 주소에 버전이 붙는다. 없으면 업데이트한 첫 화면이 예전 캐시의 파일을 꺼내다 무결성 검사에 막힌다 (v2.8.9)', () => {
  const worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), version = /const APP_VER = '([^']+)'/.exec(html)[1];
  const bare = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+\.(?:js|css)[^"]*)"/g), ...worker.matchAll(/'\.\/((?:js|css)\/[^']+\.(?:js|css)[^']*)'/g)].map(match => match[1]).filter(url => !url.endsWith(`?v=${version}`));
  assert.deepEqual(bare, []);
});

test('도시의 자리는 PlaceCoords 한곳에서만 정하고 지도 화면은 좌표표를 들고 있지 않다 (v2.8.9)', () => {
  const placeCoords = readFileSync(new URL('../js/domain/place-coords.js', import.meta.url), 'utf8');
  const packDefault = readFileSync(new URL('../js/destinations/pack-default.js', import.meta.url), 'utf8');
  assert.match(placeCoords, /톨레도=톨레토 39\.86 -4\.03/);
  assert.match(planMap, /root\.SulsulGeo\.destinationsOf\(trip, resolveTripPack\(trip\)\)/);
  assert.match(routeMap, /T\.PlaceCoords\.forTrip\(trip\)/);
  // 화면과 기본 안내에 '이름: [위도, 경도]'나 lat 숫자를 다시 적지 않는다
  for (const [name, source] of Object.entries({ planMap, routeMap, packDefault })) assert.doesNotMatch(source, /'[가-힣A-Z]+':\s*\[-?\d+\.\d+|lat:\s*-?\d/, name);
  assert.ok(html.indexOf('js/domain/place-coords.js') > html.indexOf('js/domain/country-catalog.js'));
});

test('iOS Safari PWA installation guide and standalone crash guards are wired (v1.8.2)', () => {
  // 1. Meta tags for Apple WebClip & PWA
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="술술트래블">/);
  assert.match(html, /<link rel="apple-touch-icon" sizes="180x180"/);

  // 2. 공유 단추가 있는 자리를 알려 준다(아이폰은 아래 가운데, 아이패드·새 사파리는 오른쪽 위)
  assert.match(html, /화면 오른쪽 위나 아래 가운데/);

  // 3. 실행 중인 앱은 워커 교체만으로 편집 내용을 새로고침하지 않는다.
  assert.match(html, /shell\.recovering && !shell\.started/);
  assert.match(html, /else if\(shell\.started && wasControlled\)shell\.notify\(\)/);

  // 4. Boot watchdog guard against hanging/crashed screens
  assert.match(html, /sulsul-boot-watchdog/);
});

test('public travel examples omit personal plan markers and preserve destination knowledge', () => {
  const pack = new Function('window', packSa + '; return window.destinationPackSouthAmerica;')({});
  assert.equal(pack.id, 'pack_south_america');
  assert.equal(pack.name, '남미 여행지 안내');
  assert.equal(pack.duration, undefined);
  assert.equal(pack.defaultRoomCode, undefined);
  assert.deepEqual(pack.geo.flightRoutes, []);
  assert.ok(pack.spots.length >= 40, 'public points of interest remain available');
  assert.ok(pack.cities.items.length >= 10, 'public city guides remain available');
  assert.ok(pack.spots.every(spot => Number.isFinite(spot.lat) && Number.isFinite(spot.lng)));
  assert.match(packSa, /El Chaltén/);
  assert.match(packSa, /Laguna Capri/);
  assert.match(packSa, /Arequipa/);
  assert.match(packSa, /nameEn:\s*'Torres del Paine \/ Puerto Natales'/);
  assert.match(packSa, /DestinationRegistry\.register/);
  assert.equal(pack.bookings.items.length, 14);
  assert.ok(pack.bookings.items.every(item => item.cost === '예약처에서 확인' && item.status === 'pending'));
  assert.doesNotMatch(packSa + kbTravel, /v14|실제 항공권|마스터\s*(?:투어|플랜)|Grand Nature.*Budget/i);
  assert.doesNotMatch(JSON.stringify(pack.bookings), /\b(?:KE|OZ|LA|AA|DL|UA|AF|KL|LH|IB|AR|H2|JA)\s?\d{2,4}\b|20\d{2}[-./]\d{1,2}[-./]\d{1,2}|\b\d{1,2}:\d{2}\b/);
});

test('v1.8.4 6 key UI/UX convenience features remain available', () => {
  // 1. D-Day time-attack booking dashboard
  assert.match(html, /booking-timeline-dashboard/);
  assert.match(html, /booking-progress-badge/);
  // v2.1.4: 예약 가이드는 js/presentation/plan-guides.js로 옮겼다.
  assert.match(planGuides, /function toggleBooking[(]/);
  assert.match(planGuides, /function setBookingFilter[(]/);
  assert.match(html, /data-on-click="guides.bookingFilter"/);
  // v1.9.0 공개 경계: 개인 일정의 고정 날짜가 화면 코드에 다시 들어오지 않는다(v2.1.4에서 도시 가이드 배너 제거).
  assert.doesNotMatch(planGuides + html, /10\/1[0-9]~10\/2[0-9]|10\/28~29|귀국 전날\(10\/29\)/);

  // 2. High-altitude profile & care card (v2.1.5부터 js/presentation/plan-timeline.js)
  assert.match(planTimeline, /function dayConditions\(/);
  assert.match(planTimeline, /안데스 고산병\(Soroche\) 안심 케어 수칙/);

  // 3. Weather & 3-tier layered outfit guide badge — 아는 장소일 때만 보이고 기본 날씨를 지어내지 않는다.
  assert.match(planTimeline, /추천 복장/);
  // v2.9.6: 안내 자료는 js/domain/day-conditions.js로 옮겼다.
  const dayConditions = readFileSync(new URL('../js/domain/day-conditions.js', import.meta.url), 'utf8');
  assert.match(dayConditions, /3단 레이어드/);
  assert.doesNotMatch(dayConditions + planTimeline + companion + todayView, /쾌청 18~24°C|쾌청 온화|해발 0~50m/);

  // 4. Quick currency calculator remains available from the workspace action
  assert.match(html, /data-on-click="fieldTools\.openCurrency"[\s\S]{0,500}data-spirit-icon="calc"/);
  // v3.0.1: 아이콘은 정령 선 아이콘 하나로 그린다. 글꼴 아이콘은 싣지도 내려받지도 않는다.
  assert.doesNotMatch(html + sw, /fontawesome|class="fa-/);
  assert.doesNotMatch(html, /btn-floating-quick-calc/);
  assert.match(html, /modal-quick-currency/);
  assert.match(fieldToolsUi, /function openQuickCurrencyCalc\(/);
  assert.match(html, /quick-calc-chk-mep/);

  // 5. Transit segment card & Google Maps directions
  assert.match(planTimeline, /activity-timeline-spot/);
  assert.match(planTimeline, /google\.com\/maps\/dir/);

  // 6. Checklist D-Day & smart packing matrix (v2.0.9부터 js/presentation/checklist-tab.js)
  assert.match(html, /checklist-category-chips/);
  assert.match(html, /data-on-click="checklist\.viewMode" data-mode="dday"/);
  assert.match(html, /data-on-click="checklist\.onlyUnchecked"/);
  assert.match(checklistTab, /function ddayBucket\(item\)/);
  assert.match(checklistTab, /UiActions\.define\('checklist'/);
});

test('release version is synchronized', () => {
  const app = html.match(/const APP_VER\s*=\s*'([^']+)'/)?.[1];
  const badge = html.match(/id="app-ver-badge"[^>]*>v([^<]+)/)?.[1];
  const worker = sw.match(/const V\s*=\s*'st-shell-v([^']+)'/)?.[1];
  const release = changelog.match(/## \[v([^\]]+)\]/)?.[1];
  const chronicleRelease = chronicle.match(/^### \[실록 \d+호\].*\(v([^\)]+)\)$/m)?.[1];
  assert.ok(app);
  assert.equal(badge, app);
  assert.equal(worker, app);
  assert.equal(release, app);
  assert.equal(chronicleRelease, app);
  assert.equal(packageMetadata.version, app);
});

// v2.2.9: schedule-tuning-ui.js가 replan.mjs?v=2.2.8을 박아 두어, 버전을 올리자 서비스 워커 캐시(?v=2.2.9)와 어긋나 오프라인 RePlan이 다시 깨졌다.
// js/ 아래 파일은 버전 문자열을 박지 않고 SulsulTravel.version 등에서 만든다(셸 index.html·sw.js의 ?v=는 릴리스 절차가 함께 올린다).
test('scripts under js/ do not hard-code a release version query', () => {
  const files = readdirSync(new URL('../js/', import.meta.url), { recursive: true }).filter(name => /\.(?:m?js)$/.test(name) && !/^content[\\/]/.test(name)); // content/는 읽을 글이라 옛 버전 주소가 글로 나온다
  const pinned = files.filter(name => /\?v=\d+\.\d+\.\d+/.test(readFileSync(new URL(`../js/${String(name).replace(/\\/g, '/')}`, import.meta.url), 'utf8')));
  assert.deepEqual(pinned, []);
});

test('privacy notice matches the current local storage and optional network flows', () => {
  assert.match(html, /localStorage: st_trips_v2/);
  assert.match(html, /IndexedDB: sulsul-travel-overflow-v1/);
  assert.match(html, /st_gemini_key/);
  assert.match(html, /st_github_pat/);
  assert.match(html, /st_github_last_sync/);
  assert.match(html, /st_live_rates \/ st_custom_rates \/ st_rates_last_updated/);
  assert.match(html, /영수증 사진이 브라우저에서 Google API로 전송/);
  assert.match(html, /AI 비서는 적은 질문과 이어진 대화, 여행 이름·날짜·방문국·도시, 일정의 시각과 제목을 보냅니다\. 메모·주소·지출·일기·동행 이름은 보내지 않습니다/);
  assert.match(html, /OpenStreetMap 타일/);
  assert.match(html, /open\.er-api\.com/);
  assert.match(html, /실시간 공동편집은 아닙니다/);
  assert.doesNotMatch(html, /sulsul_travel_trips|sulsul_travel_theme|sulsul_gemini_api_key/);
  assert.doesNotMatch(html + settingsUi, /100% 오프라인 동작|100% 무료|무제한 사용|기기 보안 저장소 보관 중|Gemini 3\.1 Flash-Lite 연동됨/);
  assert.match(settingsUi, /'API 키 등록됨'/);
  // 키가 어디로 가는지 숨기지 않는다. '외부 서버로 전송되지 않는다'고 적혀 있었지만 AI 요청마다 Google로 간다(v3.0.1).
  assert.doesNotMatch(html + settingsUi, /외부 서버로 전송되지 않/);
  assert.match(settingsUi, /브라우저 저장소에는 암호화되지 않습니다/);
  assert.match(html, /기기 간 백업·이동 안내/);
  assert.match(html, /여행 사본입니다\. 각자 수정한 내용은 자동으로 합쳐지지 않습니다/);
});

test('Gemini connection test uses the same fallback chain as AI generation', () => {
  const start = settingsUi.indexOf('async function testGeminiApiKey()');
  const end = settingsUi.indexOf('// ── 4. PWA', start + 20);
  const body = settingsUi.slice(start, end);
  assert.match(body, /callGeminiApiWithFallback\('Reply with only OK\.'/);
  assert.doesNotMatch(body, /AI_MODELS\[0\]/);
});

test('full backup restores clear old overflow journals only after the trip document is written', () => {
  const jsonRestore = backupUi.slice(backupUi.indexOf('async function applyTravelBackupRestore()'));
  const gistStart = gistSyncUi.indexOf('async function syncFromGist()');
  const gistRestore = gistSyncUi.slice(gistStart);
  assert.match(jsonRestore, /TripRepository\.saveAll\(replacement,\{approvedRecoveryRaw:recoveryRaw,expectedRaw:pending.baseRaw\}\)[\s\S]*?await JournalOverflowRepository\.clearAll\(\)/);
  assert.match(gistRestore, /previewTravelBackupText\(content,\{filename:'GitHub Gist 백업',source:'gist',baseRaw,baseState\}\)/);
  assert.doesNotMatch(gistRestore, /TripRepository\.saveAll|clearAll/);
});

test('전역 함수 중복 선언이 실제 검증과 화면 동작을 덮어쓰지 않는다', () => {
  const names=[...html.matchAll(/^ {4}(?:async )?function (\w+)\(/gm)].map(match=>match[1]);
  assert.equal(new Set(names).size,names.length,'동일 이름의 최상위 함수가 있습니다.');
});

test('latest travel itinerary is placed at the top and compareTripsLatestFirst works (v1.8.8)', () => {
  assert.match(html, /function compareTripsLatestFirst\(a, b\)/);
  assert.match(html, /State\.trips\.sort\(compareTripsLatestFirst\)/);
  assert.match(hubView, /filtered\.sort\(compareTripsLatestFirst\)/);
  assert.match(html, /compareTripsLatestFirst: compareTripsLatestFirst/);
  assert.match(hubView, /const lead = leadTrip\(filtered, now\);\s*if \(lead\) filtered\.unshift\(\.\.\.filtered\.splice\(filtered\.indexOf\(lead\), 1\)\);/);
});


test('첫 화면은 스크립트와 외부 글꼴을 기다리지 않는다 (v2.6.7)', () => {
  const page = html.slice(0, html.length - appScript.length);
  const external = [...page.matchAll(/<script[^>]*\bsrc="[^"]+"[^>]*>/g)].map(match => match[0]);
  assert.ok(external.length > 80);
  assert.deepEqual(external.filter(tag => !/ defer /.test(tag)), [], '막는 스크립트가 없어야 한다');
  assert.match(external.at(-1), /js\/app\/main\.js/, '앱 본문은 맨 끝에 실행한다');
  assert.doesNotMatch(page, /<link[^>]*rel="stylesheet"[^>]*href="https:|<link[^>]*href="https:[^>]*rel="stylesheet"/, '외부 CSS를 링크로 두면 응답이 없을 때 시작이 멈춘다');
  assert.match(page, /const APP_VER = '/, '서비스 워커가 HTML에서 버전을 읽는다');
  assert.match(page, /<html lang="ko" data-booting="load">/);
  const inlineBytes = [...page.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].reduce((sum, match) => sum + match[1].length, 0);
  assert.ok(inlineBytes < 20000, `머리말 스크립트가 ${inlineBytes}자다. 앱 코드는 js/에 둔다`);
});

test('색은 테마 변수(app-theme.css)와 지도 변수(visit-map.css)에만 적는다 (v3.0.1)', () => {
  // utilities.css는 예전에 만들어 둔 유틸리티 모음, leaflet은 외부 라이브러리다.
  const folder = new URL('../css/', import.meta.url), found = [];
  for (const file of readdirSync(folder).filter(name => name.endsWith('.css') && !['app-theme.css', 'visit-map.css', 'utilities.css'].includes(name))) {
    // 가림막(mask)의 검은색은 색이 아니라 '보인다'는 뜻이다.
    const css = readFileSync(new URL(file, folder), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?:-webkit-)?mask-image:[^;}]*/g, '');
    for (const [, property, value] of css.matchAll(/([\w-]+)\s*:\s*([^;{}]*(?:#[0-9a-f]{3,8}\b|rgba?\(|hsla?\()[^;{}]*)/gi)) found.push(`${file} ${property}: ${value.slice(0, 80)}`);
  }
  assert.deepEqual(found, []);
  // 세 테마가 같은 이름을 쓴다. 밝은 회색은 모던에서 바뀌는 것만 다시 정한다.
  const block = selector => { const start = appThemeCss.indexOf(selector); return new Set([...appThemeCss.slice(start, appThemeCss.indexOf('\n}', start)).matchAll(/^\s*(--[\w-]+):/gm)].map(match => match[1])); };
  const base = block(':root, :root[data-theme="light"]'), dark = block(':root[data-theme="dark"],');
  assert.ok(base.size > 60 && dark.size > 40, `${base.size} ${dark.size}`);
  assert.deepEqual([...dark].filter(name => !base.has(name)), [], '어두운 테마에만 있는 이름은 밝은 테마에서 비어 버린다');
});

test('알림은 글자로만 넣고 부르는 쪽은 이스케이프하지 않는다 (v2.6.7)', () => {
  assert.match(appScript, /textSpan\.textContent = msg;/);
  // 표시 자리에는 아이콘 표에 있는 그림만 들어간다(v2.9.2). 부르는 쪽은 아이콘 이름만 넘긴다(v3.0.1).
  assert.match(appScript, /markSpan\.innerHTML = SulsulTravel\.TravelSpirit\?\.iconHtml\(mark\) \|\| '';/);
  for (const file of readdirSync(new URL('../js/presentation/', import.meta.url)).filter(name => name.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(`../js/presentation/${file}`, import.meta.url), 'utf8'), /showToast\([^;\n]*escapeHtml\(/, file);
  }
});

test('지도 경계선은 시작할 때 받지 않고 template에 주소·해시만 둔다 (v2.7.0)', () => {
  const page = html.slice(0, html.length - appScript.length);
  const template = page.match(/<template id="lazy-korea-map-paths"><script defer src="(js\/domain\/korea-map-paths\.js\?v=[\d.]+)" integrity="sha384-[^"]+"><\/script><\/template>/);
  assert.ok(template, '주소와 무결성 해시가 template 안에 있어야 한다');
  assert.equal(page.split('korea-map-paths.js?').length, 2, 'template 밖에서 불러오면 시작할 때 받는다');
  assert.ok(sw.includes(`'./${template[1]}'`), '오프라인에서도 열리도록 서비스 워커가 같은 주소를 미리 받는다');
  const names = readFileSync(new URL('../js/domain/korea-map-data.js', import.meta.url));
  assert.ok(names.length < 80000, `이름 자료가 ${names.length}바이트다. 경계선은 korea-map-paths.js에 둔다`);
});

test('해외 행정구역 경계선은 시작할 때 받지 않고 template에 주소·해시만 둔다 (v3.0.5)', () => {
  const page = html.slice(0, html.length - appScript.length);
  const template = page.match(/<template id="lazy-world-subregions"><script defer src="(js\/domain\/world-subregions-paths\.js\?v=[\d.]+)" integrity="sha384-[^"]+"><\/script><\/template>/);
  assert.ok(template, '주소와 무결성 해시가 template 안에 있어야 한다');
  assert.equal(page.split('world-subregions-paths.js?').length, 2, 'template 밖에서 불러오면 시작할 때 받는다');
  assert.ok(sw.includes(`'./${template[1]}'`), '오프라인에서도 열리도록 서비스 워커가 같은 주소를 미리 받는다');
  const data = readFileSync(new URL('../js/domain/world-subregions-data.js', import.meta.url));
  assert.ok(data.length < 60000, `이름 자료가 ${data.length}바이트다`);
});

test('변경 이력은 HTML에 넣지 않고 창을 열 때 받는다 (v2.7.5)', () => {
  const page = html.slice(0, html.length - appScript.length);
  const template = page.match(/<template id="lazy-version-history"><script defer src="(js\/content\/version-history\.js\?v=[\d.]+)" integrity="sha384-[^"]+"><\/script><\/template>/);
  assert.ok(template, '주소와 무결성 해시가 template 안에 있어야 한다');
  assert.equal(page.split('version-history.js?').length, 2, 'template 밖에서 불러오면 시작할 때 받는다');
  assert.ok(sw.includes(`'./${template[1]}'`), '오프라인에서도 열리도록 서비스 워커가 같은 주소를 미리 받는다');
  const modal = page.slice(page.indexOf('id="modal-version-history"'), page.indexOf('(MODAL-DONATION)'));
  assert.doesNotMatch(modal, /v\d+\.\d+\.\d+ ·|st-shell-v/, '이력은 js/content/version-history.js에 더한다');
  const context = vm.createContext({}); context.window = context;
  vm.runInContext(readFileSync(new URL('../js/content/version-history.js', import.meta.url), 'utf8'), context);
  const entries = context.SulsulTravel.VersionHistory, number = version => version.split('.').reduce((sum, part) => sum * 100 + Number(part), 0);
  assert.equal(entries[0].version, html.match(/const APP_VER = '([^']+)'/)[1], '맨 위 기록은 지금 버전이다');
  assert.ok(entries.length >= 164);
  entries.forEach((entry, index) => {
    assert.match(entry.version, /^\d\.\d\.\d$/); assert.match(entry.date, /^20\d\d-\d\d-\d\d$/, entry.version);
    assert.ok(entry.title && entry.body.length && entry.body.every(text => typeof text === 'string' && text.trim()), entry.version);
    if (index) assert.ok(number(entry.version) < number(entries[index - 1].version), `${entry.version}은 순서가 틀렸거나 겹친다`);
  });
});

test('앱 스크립트는 화면과 스타일 뒤에서 받는다 (v2.7.5)', () => {
  const page = html.slice(0, html.length - appScript.length), head = page.slice(0, page.indexOf('</head>')).replace(/<template[\s\S]*?<\/template>/g, ''), body = page.slice(page.indexOf('</head>'));
  assert.doesNotMatch(head, /<script[^>]*\bsrc=/, 'head에 두면 느린 망의 첫 화면이 스크립트를 기다린다');
  assert.doesNotMatch(body, /<link[^>]*rel="stylesheet"/, '스타일시트는 head에 둔다');
  const first = body.search(/<script[^>]*\bsrc=/), tail = body.slice(first);
  assert.ok(first > body.lastIndexOf('class="sheet-container'), '마지막 창 뒤에 둔다');
  assert.equal(tail.replace(/<script defer fetchpriority="high" src="[^"]+" integrity="[^"]+"><\/script>|<\/body>|<\/html>|\s/g, ''), '', '모두 defer여야 적힌 순서대로 실행된다');
});

test('저장 명령과 창 제어는 main.js 바로 앞에서 실행한다 (v2.7.1)', () => {
  const page = html.slice(0, html.length - appScript.length);
  const order = [...page.matchAll(/<script[^>]*\bsrc="(js\/[^"?]+)/g)].map(match => match[1]).filter(src => !/korea-map-paths|world-subregions-paths|domain\/world-map\.js|content\/version-history/.test(src));
  // popstate·keydown 처리기는 순간 기록·뒤로가기 가드보다 뒤에 등록되어야 한다.
  assert.deepEqual(order.slice(-3), ['js/app/trip-commands.js', 'js/app/modal-control.js', 'js/app/main.js']);
  const names = ['trip-commands', 'modal-control', 'main'].flatMap(name => [...readFileSync(new URL(`../js/app/${name}.js`, import.meta.url), 'utf8').matchAll(/^(?:async )?(?:function|const|let) (\w+)/gm)].map(match => match[1]));
  assert.equal(new Set(names).size, names.length, '같은 전역을 두 파일에서 선언하면 앱이 시작되지 않는다');
});

test('뒤로가기는 창 이름을 모르고 ✕·Esc와 같은 절차로 닫는다 (v2.8.1)', () => {
  const source = readFileSync(new URL('../js/presentation/mobile-navigation.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('function goBack('), source.indexOf('function refreshGuardFromInteraction('));
  assert.match(body, /closeViewer/);
  assert.doesNotMatch(body, /['"`]modal-/, '창마다 다른 절차는 그 창을 가진 화면 파일에서 ModalRules로 등록한다');
});

test('창 제어는 창 이름을 모르고, 등록부는 틀린 규칙을 거절한다 (v2.7.2)', () => {
  const control = readFileSync(new URL('../js/app/modal-control.js', import.meta.url), 'utf8');
  const body = control.slice(control.indexOf('function isModalFormDirty('), control.indexOf('function safeCloseModal('));
  assert.ok(body.length > 1000);
  assert.doesNotMatch(body, /['"`]modal-/, '창마다 다른 규칙은 그 창을 가진 화면 파일에서 ModalRules로 등록한다');
  const context = vm.createContext({});
  vm.runInContext(readFileSync(new URL('../js/presentation/modal-rules.js', import.meta.url), 'utf8'), context);
  const { ModalRules } = context.SulsulTravel;
  ModalRules.define('modal-a', { busy: () => '저장 중' });
  assert.equal(ModalRules.get('modal-a').busy(), '저장 중');
  assert.equal(ModalRules.get('modal-none').busy, undefined);
  assert.throws(() => ModalRules.define('modal-a', {}), /MODAL_RULE_DUPLICATE/);
  assert.throws(() => ModalRules.define('modal-b', { bussy: () => true }), /MODAL_RULE_NAME/);
  assert.throws(() => ModalRules.define('modal-b', { busy: true }), /MODAL_RULE_NAME/);
  assert.throws(() => ModalRules.define('spot', {}), /MODAL_RULE_ID/);
});

// Playwright의 waitForFunction은 Promise를 기다리지 않고 참으로 본다. 네 검사가 저장소를 확인하는 척하며 그냥 지나가고 있었다.
test('저장소·캐시를 묻는 조건은 until로 기다린다 (v3.0.2)', () => {
  const folder = new URL('../tests/', import.meta.url);
  const wrong = readdirSync(folder).filter(name => name.endsWith('.browser.cjs'))
    .filter(name => /waitForFunction\(\s*async\b/.test(readFileSync(new URL(name, folder), 'utf8')));
  assert.deepEqual(wrong, [], '비동기 조건은 tests/helpers/until.cjs의 until을 쓴다');
});

test('공개 개인정보 문서는 앱 안의 안내와 같은 저장 키와 외부 통신을 적는다(v2.9.9)', () => {
  const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'), page = read('privacy.html');
  const notice = html.slice(html.indexOf('id="modal-privacy"'), html.indexOf('4. 데이터의 파기')), items = text => [...text.matchAll(/<li>(.*?)<\/li>/g)].map(match => match[1]);
  const inApp = [...notice.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map(match => [match[1], match[2]]);
  assert.ok(inApp.length >= 15);
  assert.deepEqual([...page.matchAll(/<tr><td><code>(.*?)<\/code><\/td><td>(.*?)<\/td><\/tr>/g)].map(match => [match[1], match[2]]), inApp);
  assert.deepEqual(items(page), items(notice));
  assert.equal(items(page).length, 8);
  for (const file of ['privacy.html', 'guide.html', 'sync.html']) {
    const text = read(file);
    assert.doesNotMatch(text, /sulsul_travel_t|sulsul_gemini|데이터 전체 초기화|오늘 동선|100% 오프라인|v1\.7\.2/, file);
    assert.match(text, /localStorage\.getItem\('st_theme'\)/, file);
  }
  assert.doesNotMatch(html, /\[오늘 동선\]|gps-radar|서바이벌 스페인어/);
});
