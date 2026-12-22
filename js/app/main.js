/* 앱 셸 본문 (v2.6.7, 5단계): 전역 상태(State)·부팅·저장 명령·화면 전환·창 제어.
 * v2.6.6까지 index.html 안에 있던 인라인 스크립트를 그대로 옮겼다. 고전 스크립트라 여기서 선언한 이름은 예전과 같은 전역이다.
 * 모든 스크립트는 defer로 순서대로 실행되고, 이 파일이 마지막이다. DOMContentLoaded는 이 파일이 실행된 뒤에 온다.
 * 새 화면 코드는 여기가 아니라 js/presentation/에 둔다. */
// PWA·플랫폼 판별 유틸리티(isIOS·isInstalled·inApp)는 js/presentation/settings-ui.js(SulsulTravel.SettingsUI)로 옮겼다(v2.2.1, 4단계).
function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
// Sulsul-Diary 실록 4.3.9 교훈: 제로위드 공백(\u200B~\u200D, \uFEFF), 특수 공백, 따옴표 자동 정제
function cleanApiKey(k) {
  if (!k) return '';
  return String(k).replace(/[\u200B-\u200D\uFEFF\s"'`]/g, '').trim();
}

// 전역 토스트 알림 엔진 (Sulsul-Travel Global Toast System, v2.6.3: 모달 열림 시 상단 배치·닫기 버튼·고대비)
let toastTimer = null;
function syncToastPosition(toastEl = document.getElementById('sulsul-global-toast')) {
  if (!toastEl) return;
  const modalOpen = Boolean(document.querySelector('.sheet-container:not(.sheet-closed)'));
  toastEl.dataset.modalOpen = modalOpen ? 'true' : 'false';
  if (modalOpen) {
    toastEl.style.setProperty('top', '12px', 'important');
    toastEl.style.setProperty('bottom', 'auto', 'important');
  } else {
    toastEl.style.setProperty('top', 'auto', 'important');
    toastEl.style.setProperty('bottom', 'calc(88px + var(--safe-bottom, 0px))', 'important');
  }
}
function hideToast() {
  const toast = document.getElementById('sulsul-global-toast');
  if (!toast) return;
  toast.classList.remove('opacity-100', 'translate-y-0');
  toast.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none');
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
}
function showToast(msg, duration = 2500) {
  if (!msg) return;
  let toast = document.getElementById('sulsul-global-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'sulsul-global-toast';
    toast.setAttribute('role', 'status');
    toast.className = 'fixed left-1/2 -translate-x-1/2 z-[9999] px-3.5 py-2.5 rounded-2xl text-xs font-bold shadow-2xl border border-amber-400/50 backdrop-blur-md transition-all duration-300 flex items-center gap-2.5 max-w-[92vw] opacity-0 translate-y-4 pointer-events-none';
    toast.style.backgroundColor = '#1e293b';
    toast.style.color = '#f8fafc';
    const textSpan = document.createElement('span');
    textSpan.id = 'sulsul-global-toast-text';
    textSpan.className = 'flex-1 text-left leading-snug';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '알림 닫기');
    closeBtn.textContent = '✕';
    closeBtn.className = 'toast-close rounded-full flex items-center justify-center shrink-0 text-xs cursor-pointer pointer-events-auto';
    closeBtn.style.color = '#f8fafc';
    closeBtn.style.backgroundColor = 'rgba(255,255,255,0.14)';
    closeBtn.addEventListener('click', hideToast);
    toast.append(textSpan, closeBtn);
    document.body.appendChild(toast);
  }
  const textSpan = document.getElementById('sulsul-global-toast-text');
  // 글자로만 넣는다(v2.6.7). 지역·에세이 이름처럼 사용자가 적은 글이 알림에 그대로 들어온다. 부르는 쪽은 이스케이프하지 않는다.
  (textSpan || toast).textContent = msg;
  toast.classList.remove('opacity-0', 'translate-y-4');
  syncToastPosition(toast);
  toast.classList.add('opacity-100', 'translate-y-0');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, Math.min(Number(duration) || 2500, 8000));
}
window.showToast = showToast;

// 앱 버전(APP_VER)은 index.html 머리말에 있다. 서비스 워커가 HTML에서 읽어 셸과 자산의 버전을 맞춘다.

// 3-Way 테마 엔진(setTheme·toggleTheme·updateThemeUi)은 js/presentation/settings-ui.js(SulsulTravel.SettingsUI)로 옮겼다(v2.2.1, 4단계).

// 여행 컨셉·140+국가 데이터베이스·표준 국가 변환·목적지 정규화(약 318줄)는 js/domain/country-catalog.js(SulsulTravel.CountryCatalog)로 옮겼다(v2.5.1, 5단계 2차).
const TRAVEL_CONCEPTS = SulsulTravel.CountryCatalog.TRAVEL_CONCEPTS;
const COUNTRY_DATABASE = SulsulTravel.CountryCatalog.COUNTRY_DATABASE;
function resolveCanonicalCountry(query) { return SulsulTravel.CountryCatalog.resolveCanonicalCountry(query); }
function resolveCountryInfo(query) { return SulsulTravel.CountryCatalog.resolveCountryInfo(query); }
function getCountryFlag(query) { return SulsulTravel.CountryCatalog.getCountryFlag(query); }
function getCountryCurrency(query) { return SulsulTravel.CountryCatalog.getCountryCurrency(query); }
function cleanCityName(rawCity) { return SulsulTravel.CountryCatalog.cleanCityName(rawCity); }
function normalizeTripDestinations(trip) { return SulsulTravel.CountryCatalog.normalizeTripDestinations(trip); }

// 전역 상태 스토어 (Multi-Trip State)
const State = {
  currentView: 'hub', // 'hub' | 'workspace'
  activeTab: 'plan',  // core: plan/today/journal/checklist; secondary: expenses/sync
  planSubTab: 'timeline', // 'timeline' | 'map' | 'booking' | 'cityguide'
  activeExpenseSubTab: 'expenses', // 'expenses' | 'exchanges'
  
  trips: [],          // 모든 여행 컬렉션
  activeTripId: null, // 현재 열람 중인 여행 ID
  
  activeJournalDay: 0,
  isMepEnabled: true,
  allTimelinesExpanded: false,
  geminiKey: cleanApiKey(localStorage.getItem('st_gemini_key') || ''),
  aiFallbackActive: false, // 3-Tier Fallback 감지 플래그

  // v1.8.4 UI/UX 6대 편의 기능 상태
  bookingGuideFilter: 'all', // 'all' | 'urgent' | 'scheduled' | 'completed'
  checklistCategoryFilter: '전체',
  checklistViewMode: 'category', // 'category' | 'dday'
  checklistOnlyUnchecked: false,
  quickCalcCurrency: 'ARS',
  quickCalcAmount: 50000,

  // 실시간 환율 및 커스텀 환율 관리 상태 (v1.4.9)
  liveRates: SulsulTravel.SettingsRepository?.readRates(localStorage, 'st_live_rates') || {},
  customRates: SulsulTravel.SettingsRepository?.readRates(localStorage, 'st_custom_rates') || {},
  ratesLastUpdated: localStorage.getItem('st_rates_last_updated') || null,
  
  // Sulsul-Diary Hub Filters & View Mode (v1.0.7)
  hubViewMode: localStorage.getItem('st_hub_view_mode') || 'grid', // 'grid' | 'list'
  hubFilters: {
    status: 'all',    // 'all' | 'ongoing' | 'planned' | 'completed' | 'bucketlist'
    search: '',
    country: 'all',
    city: 'all',
    concept: 'all',
    sort: 'latest'    // 'latest' | 'date-asc' | 'budget-desc' | 'budget-asc'
  },
  createTripSelectedConcepts: ['배낭', '자연'],
  createTripSelectedRegion: 'all',
  createTripSearchQuery: '',
  createTripSelectedCountries: [], // array of country codes, e.g. ['ES', 'PT']
  createTripSelectedCities: {},    // { 'ES': ['마드리드', '세비야', '바르셀로나'] }
  createTripCustomCities: {},      // { 'ES': ['론다'] }
  
  // GPS Radar State (R-13)
  gps: {
    lat: null,
    lng: null,
    mode: 'idle',
    label: '대기 중',
    nearestSpot: null,
    nearbySpots: []
  },

  // Leaflet Map Instance
  map: null,
  mapMarkers: [],
  mapPolyline: null,
  deferredPrompt: null,
  activeAiJobId: null,
  runningAiJobId: null,
  reviewAiJobId: null,
  aiDraftKind: null,
  storageRecovery: null,
  pendingReplan: null,
  activeTodayDayIndex: 0,
  activePlanBlockId: null,
  planBlockReturnY: 0,
  replanReturnBlockId: null,
  handlingPopState: false
};

// 지출 사진과 기록 사진은 IDB 보관본과 대조된 것만 문서에서 빼고(project), 읽을 때 채운다(hydrate).
// 저장은 TripStore의 줄을 지난다(비동기). 저장 결과는 그 작업 안에서 State.trips에 반영되므로 부르는 쪽은 await만 한다.
// 여행 자료는 IndexedDB(sulsul-travel-trips-v1)에 둔다(v2.0.8). 처음 열 때 기기 문서(st_trips_v2)를 옮긴다.
// IndexedDB를 쓸 수 없으면 아직 옮긴 적이 없을 때만 기기 문서로 계속 쓴다. 옮긴 뒤에는 옛 문서로 돌아가지 않는다.
const tripStorageOptions = {
  beforeWrite:options=>guardSharedTravelWrite(options),
  serialize:trips=>SulsulTravel.recordMediaStore.project(SulsulTravel.expensePhotoRepository.project(trips)),
  restore:trips=>SulsulTravel.recordMediaStore.hydrate(SulsulTravel.expensePhotoRepository.hydrate(trips))
};
const TripRepository = window.SulsulTravel.IdbTripRepository && window.SulsulTravel.TripStore ? new window.SulsulTravel.TripStore(
  new window.SulsulTravel.IdbTripRepository(localStorage,tripStorageOptions),{
    getTrips:()=>State.trips,setTrips:trips=>{State.trips=trips;},
    fallback:new window.SulsulTravel.LegacyTripRepository(localStorage,tripStorageOptions),
    canFallback:()=>localStorage.getItem(window.SulsulTravel.IdbTripRepository.ADOPTED_KEY)!=='indexeddb'
  }) : null;
// 새 사진은 보관이 끝날 때 대조 목록에 들어가 첫 저장부터 문서에서 빠진다(MediaRepository.onStored).
// 옛 문서의 사진은 부팅 때 한 번 대조·보관하고 initApp의 정규화 저장에서 함께 반영한다. 뒤늦은 백그라운드 저장은 하지 않는다.
// 백그라운드 저장은 사진 최적화·백업 복원·Gist 복원이 기준으로 잡은 원문을 바꿔 거짓 충돌을 만들기 때문이다.
async function prepareRecordMediaAtBoot(raw) {
  const store = SulsulTravel.recordMediaStore;
  const primed = await store.prime(raw);
  if (!raw || !primed.inline) return {...primed, patches: []};
  let parsed;
  try { parsed = JSON.parse(raw); } catch (_) { return {...primed, patches: []}; }
  const adopted = await store.adopt(store.hydrate(parsed), {raw});
  return {...primed, patches: adopted.archived, adoptError: adopted.error || ''};
}
const JournalOverflowRepository = window.SulsulTravel.JournalOverflowRepository ? new window.SulsulTravel.JournalOverflowRepository() : null;
let aiOrchestratorPromise = null;

// ==========================================
// 앱 초기화 및 시드 로드
// ==========================================
function compareTripsLatestFirst(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;

  // 1. 여행 시작일(startDate) 기준 최신순 (내림차순 DESC)
  if (a.startDate && b.startDate) {
    const cmp = b.startDate.localeCompare(a.startDate);
    if (cmp !== 0) return cmp;
    if (a.endDate && b.endDate) {
      const cmpEnd = b.endDate.localeCompare(a.endDate);
      if (cmpEnd !== 0) return cmpEnd;
    }
  } else if (a.startDate && !b.startDate) {
    return -1; // 확정 날짜가 있는 일정이 날짜 미정(버킷리스트)보다 상단에 우선 배치
  } else if (!a.startDate && b.startDate) {
    return 1;
  }

  // 2. 날짜가 동일하거나 미정인 경우: 최근 수정/생성 타임스탬프 기준 최신순
  const getTs = t => {
    if (t.updatedAt) {
      const ms = new Date(t.updatedAt).getTime();
      if (!isNaN(ms)) return ms;
    }
    if (t.createdAt) {
      const ms = new Date(t.createdAt).getTime();
      if (!isNaN(ms)) return ms;
    }
    const num = parseInt(String(t.id || '').replace(/\D/g, ''), 10);
    return isNaN(num) ? 0 : num;
  };
  return getTs(b) - getTs(a);
}

document.addEventListener('DOMContentLoaded', async () => {
  if(!SulsulShell.compatible()){SulsulShell.recover();return;}
  SulsulShell.initializing=true;
  try {
  // 여행 저장소의 원문(사진을 뺀 사본)을 먼저 읽는다. 처음 열면 이때 기기 문서를 IndexedDB로 옮긴다.
  let storedRaw = null;
  try { storedRaw = await TripRepository.readRaw(); }
  catch(error) { console.warn('[여행 저장소 준비]',error?.message||error); }
  try { await SulsulTravel.expensePhotoRepository.prime(storedRaw); }
  catch(error) { console.warn('[지출 사진 부팅 준비]',error?.message||error); }
  // 기록 사진 보관본을 읽어 둔다. 실패해도 문서 안의 사진으로 그대로 동작하고, 아무 사진도 문서에서 빼지 않는다.
  try { State.recordMediaBoot = await prepareRecordMediaAtBoot(storedRaw); }
  catch(error) { State.recordMediaBoot = {error: error?.message || String(error)}; console.warn('[기록 사진 부팅 준비]',error?.message||error); }
  await initApp();
  SulsulTravel.MobileNavigation.start();
  SulsulShell.started=true;
  SulsulShell.ready();
  reportSideStores();
  // 백업이 오래됐거나 저장 공간이 거의 찼으면 하루 한 번 알린다. 첫 화면 안내와 겹치지 않게 조금 늦춘다.
  setTimeout(() => { if (document.visibilityState === 'visible') void SulsulTravel.StorageHealth?.remind(); }, 4000);
  if(SulsulTravel.recordMediaStore.missingReferences().length)showToast(`기록 사진 ${SulsulTravel.recordMediaStore.missingReferences().length}장의 보관본을 이 기기에서 찾지 못했습니다. 연결 정보는 그대로 두었습니다. 설정 → 동행·백업의 저장 공간에서 확인하고, 백업 파일이 있으면 복원해 주세요.`,8000);
  if(SulsulTravel.expensePhotoRepository.missingReferences().length)showToast('일부 지출 사진 원본을 읽지 못했습니다. 연결 정보는 보존했습니다. 이 기기의 저장소를 확인하고 새로고침해 주세요.',10000);
  SulsulTravel.SettingsUI.setupPwaInstallPrompt();
  checkUrlParamsForSharedRoom();
  if(SulsulTravel.CollaborationUI.checkInviteOnStartup()){openShareModal();document.getElementById('travel-collaboration').closest('details').open=true;}
  registerServiceWorker();
  } catch(error) {
    console.error('[앱 초기화]',error);
    SulsulShell.recover();
  } finally {
    SulsulShell.initializing=false;
  }
});

// 방문 지역·에세이는 곁가지 기록이다. 두 저장소가 응답하지 않아도 여행은 열려야 하므로 잠깐만 기다리고, 늦게 읽히면 그때 화면을 고친다.
const SIDE_STORE_WAIT_MS = 1500;
let sideStoresLoading = null;
async function loadSideStores() {
  sideStoresLoading = Promise.all([SulsulTravel.PlaceStore.load(), SulsulTravel.EssayStore.load()]);
  await Promise.race([sideStoresLoading, new Promise(resolve => setTimeout(resolve, SIDE_STORE_WAIT_MS))]);
}
function reportSideStores() {
  const early = SulsulTravel.PlaceStore.isLoaded() && SulsulTravel.EssayStore.isLoaded();
  sideStoresLoading.then(() => {
    if (!early) SulsulTravel.EssayUI.refreshLinkedViews();
    const health = [['방문 기록', SulsulTravel.PlaceStore.health()], ['에세이', SulsulTravel.EssayStore.health()]];
    const pick = test => health.filter(([, state]) => test(state)).map(([name]) => name).join('·');
    const degraded = pick(state => state.degraded), restored = pick(state => state.recovered === 'backup');
    const emptied = pick(state => state.recovered === 'empty'), merged = health.reduce((sum, [, state]) => sum + state.merged, 0);
    if (degraded) showToast(`기존 ${degraded} 자료를 지금 열지 못했습니다. 새로 남긴 내용은 따로 보관했다가 다음에 앱을 열 때 합칩니다.`, 8000);
    else if (emptied) showToast(`${emptied} 자료가 손상되어 읽지 못했습니다. 원문은 따로 보관했습니다. 백업 파일이 있으면 복원해 주세요.`, 8000);
    else if (restored) showToast(`${restored} 자료가 손상되어 마지막 저장 직전 상태로 되돌렸습니다. 최근 기록을 확인해 주세요.`, 8000);
    else if (merged) showToast(`저장소를 열지 못했던 동안 남긴 기록 ${merged}개를 합쳤습니다.`, 6000);
  }).catch(error => console.warn('[곁가지 저장소]', error?.message || error));
  // 다른 탭에서 남긴 방문 기록·에세이는 이 탭으로 돌아올 때 다시 읽어 보여 준다. 창을 열어 쓰는 중이면 건드리지 않는다.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || document.querySelector('.sheet-container:not(.sheet-closed)')) return;
    const stamp = () => [SulsulTravel.PlaceStore, SulsulTravel.EssayStore].map(store => store.getState().updatedAt).join('|');
    const before = stamp();
    await Promise.all([SulsulTravel.PlaceStore.load(), SulsulTravel.EssayStore.load()]);
    if (stamp() !== before && !document.querySelector('.sheet-container:not(.sheet-closed)')) { SulsulTravel.EssayUI.refreshLinkedViews(); }
  });
}

async function initApp() {
  // 0. 컬러 테마 초기화 (3-Way Theme System)
  const savedTheme = localStorage.getItem('st_theme') || 'modern';
  SulsulTravel.SettingsUI.setTheme(savedTheme);

  // 1. LocalStorage에서 여행 컬렉션 로드 (하위 호환 마이그레이션)
  const loadedTrips = await TripRepository.loadAll();
  await loadSideStores();
  State.trips = loadedTrips.trips;
  // 부팅 때 새로 보관한 옛 기록 사진의 mediaId를 붙인다. 아래 정규화 저장이 그 사진을 문서에서 뺀다.
  if (!loadedTrips.recoveredFromCorruption && State.recordMediaBoot?.patches?.length) State.trips = SulsulTravel.recordMediaStore.applyPatches(State.trips, State.recordMediaBoot.patches).trips;
  State.storageRecovery = loadedTrips.recoveredFromCorruption ? loadedTrips : null;
  if (loadedTrips.recoveredFromCorruption) {
    console.warn('[Storage] Corrupt st_trips_v2 preserved as:', loadedTrips.backupKey);
  }

  // 구버전은 새 저장 문서가 없는 경우에만 이관한다. 명시적 빈 목록은 삭제 상태다.
  if (loadedTrips.fresh && !State.storageRecovery) {
    const legacyTrip = localStorage.getItem('st_current_trip');
    if (legacyTrip) {
      try {
        const parsedLegacy = JSON.parse(legacyTrip);
        parsedLegacy.id = parsedLegacy.id || 'trip_' + Date.now();
        await TripRepository.saveAll([parsedLegacy]);
        try { localStorage.removeItem('st_current_trip'); } catch (_) {}
      } catch(e) {}
    }
  }

  // 이전 공용 시드는 더 이상 예제가 아니다. 기존 기기의 데이터만 개인 계획으로 보존한다.
  State.trips.forEach(trip => {
    if (['trip_sa_showcase_22d', 'trip_sa_showcase_21d'].includes(trip.id) && trip.isSample) {
      trip.isSample = false;
      trip.legacyExampleRetired = true;
    }
  });
  if (State.trips.length && !getDemoChoice()) {
    try { localStorage.setItem('st_demo_choice_v1', 'started'); } catch (_) {}
  }

  // 4. URL 데이터 패킹 공유 임포트 확인 (Zero-Backend)
  await checkUrlShareImportOnStartup();

  // 5. [v1.4.4] 여행 데이터 자동 자가 치유 (Self-Healing Migration): 국가 및 도시 표준 분리·정규화
  if (Array.isArray(State.trips)) {
    let tripsHealed = false;
    State.trips.forEach(t => {
      if (normalizeTripDestinations(t)) {
        tripsHealed = true;
      }
    });
    if (tripsHealed) {
      console.log('[Self-Healing] Normalized trip countries and cities to canonical standards.');
    }
  }

  // 6. [v1.8.8] 최신 여행 일정 상단 우선 배치 정렬 (startDate 최신순 -> 최근 등록/수정순)
  if (Array.isArray(State.trips)) {
    State.trips.sort(compareTripsLatestFirst);
  }

  // 기본 활성 여행 선택 (최신 여행 일정이 기본값)
  if (!State.activeTripId && State.trips.length > 0) {
    State.activeTripId = State.trips[0].id;
  }

  if (!State.storageRecovery && !SulsulTravel.expensePhotoRepository.missingReferences().length) await saveTrips({ bump: false });
  SulsulTravel.HubView.updateFilterDropdowns();
  SulsulTravel.HubView.updateViewModeButton();
  SulsulTravel.CreateTrip.renderConceptChips();
  SulsulTravel.HubView.render();
  renderActiveTripWorkspace();
  SulsulTravel.SettingsUI.updateGeminiKeyUi();
  SulsulTravel.SettingsUI.checkStartupInstallOnboarding();
  SulsulTravel.CreateTrip.populateCurrencyOptions();
  restoreJournalOverflowEntries();
  if (State.storageRecovery?.storageUnavailable) {
    showToast('⚠️ 여행 저장소(IndexedDB)를 열지 못했습니다. 이 상태에서는 저장하지 않습니다. 다른 창을 닫고 앱을 다시 열어 주세요. '+(State.storageRecovery.message||''), 10000);
  } else if (State.storageRecovery) {
    showToast('⚠️ 손상된 여행 데이터를 별도 백업하고 복구 모드로 시작했습니다.', 5000);
  }
  reportTripStorageAtBoot(loadedTrips);
}

// 저장소 이전·옛 문서 변경·읽지 못한 여행을 알린다. 자료는 지우지 않고 따로 보관했다는 것을 함께 알린다.
function reportTripStorageAtBoot(loaded) {
  if (loaded?.legacy?.changed) {
    showToast('이전 버전 앱이 기기 문서에 남긴 여행 변경을 찾아 따로 보관했습니다. 지금 여행 목록은 새 저장소의 자료입니다. 설정 → 동행·백업 → 저장 공간에서 내려받을 수 있습니다.', 10000);
  }
  if (loaded?.skipped?.length) {
    showToast(`여행 ${loaded.skipped.length}개를 읽지 못해 원문을 따로 보관했습니다. 백업 파일이 있으면 복원해 주세요.`, 10000);
  }
  if (TripRepository?.fallbackReason) console.warn('[여행 저장소] 기기 문서로 계속 씁니다:', TripRepository.fallbackReason);
}

// 예제는 명시 선택으로만 추가한다. 삭제·거절 상태와 개인 여행을 분리한다.
function isDemoTrip(trip) {
  return trip?.id === KB_TRAVEL.demoTripId && trip.isSample === true && trip.demoTemplateId === KB_TRAVEL.demoTripId;
}

function isRetiredBuiltInTrip(trip) {
  return ['trip_sa_showcase_22d', 'trip_sa_showcase_21d'].includes(trip?.id) && (trip.isSample === true || trip.legacyExampleRetired === true);
}

function openLegacyDemoManager() {
  SulsulTravel.SettingsUI.open('data');
  document.getElementById('legacy-demo-settings')?.scrollIntoView({ block: 'start' });
}

// 공유·룸 주소를 지울 때는 뒤로가기 가드 아래 기본 기록까지 같은 주소로 맞춘다.
function replaceAppUrl(url) {
  const navigation = window.SulsulTravel?.MobileNavigation;
  if (navigation?.replaceUrl) return navigation.replaceUrl(url);
  history.replaceState(history.state, '', url);
  return true;
}

function openBaseTravelApp() {
  replaceAppUrl(location.pathname);
  switchView('hub');
  renderDemoOnboarding();
  return true;
}

function renderRetiredBuiltInTrips() {
  const retired = State.trips.filter(isRetiredBuiltInTrip);
  const hubNotice = document.getElementById('legacy-demo-hub-notice');
  if (hubNotice) hubNotice.hidden = !retired.length;
  const workspaceNotice = document.getElementById('legacy-demo-workspace-notice');
  if (workspaceNotice) workspaceNotice.hidden = !isRetiredBuiltInTrip(getActiveTrip());
  const section = document.getElementById('legacy-demo-settings');
  if (section) section.hidden = !retired.length;
  const list = document.getElementById('legacy-demo-list');
  if (list) {
    list.replaceChildren();
    retired.forEach(trip => {
      const row = document.createElement('div'); row.className = 'legacy-demo-row';
      const title = document.createElement('strong'); title.textContent = trip.title; row.append(title);
      const actions = document.createElement('div'); actions.className = 'demo-actions';
      const review = document.createElement('button'); review.type = 'button'; review.className = 'companion-button'; review.textContent = '일정·기록 확인';
      review.onclick = () => { closeModal('modal-settings', true); openTripWorkspace(trip.id); };
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'companion-button'; remove.textContent = '이전 초안 삭제'; remove.dataset.retiredDelete = trip.id;
      remove.onclick = () => deleteRetiredBuiltInTrip(trip.id);
      actions.append(review, remove); row.append(actions); list.append(row);
    });
  }
  const snapshotNotice = document.getElementById('snapshot-entry-notice');
  if (snapshotNotice) snapshotNotice.hidden = !location.hash.startsWith('#share=');
}

async function deleteRetiredBuiltInTrip(tripId) {
  const trip = State.trips.find(item => item.id === tripId && isRetiredBuiltInTrip(item));
  if (!trip) return false;
  if (State.trips.filter(item => item.id === tripId).length !== 1) {
    showToast('같은 식별자의 여행이 여러 개라 삭제를 중단했습니다. 전체 백업 후 여행 자료를 확인해 주세요.', 6000);
    return false;
  }
  if (!confirm(`이전 기본 초안 “${trip.title}”을 이 기기에서 삭제할까요?\n\n이 여행에서 편집한 글·사진·지출도 삭제됩니다. 필요한 기록은 먼저 전체 백업하거나 별도 사본을 만드세요. 다른 여행은 유지됩니다.`)) return false;
  try { await persistDemoChoice(current => current.filter(item => item.id !== tripId), 'choose'); }
  catch (_) { showToast('이전 초안 삭제를 저장하지 못했습니다. 일정·기록은 그대로 유지됩니다.'); return false; }
  if (State.activeTripId === tripId) State.activeTripId = State.trips[0]?.id || null;
  JournalOverflowRepository.deleteTrip(tripId).catch(() => showToast('초안은 삭제했지만 보조 기록 정리를 마치지 못했습니다.'));
  SulsulTravel.mediaRepository.prune(State.trips, {tripId}).catch(() => showToast('초안은 삭제했지만 보조 사진 정리를 마치지 못했습니다.'));
  SulsulTravel.HubView.updateFilterDropdowns(); switchView('hub'); closeModal('modal-settings', true); SulsulTravel.HubView.render();
  showToast('이전 기본 초안을 제거했습니다. 새 가상 예제는 직접 선택해야 추가됩니다.');
  return true;
}

function getDemoChoice() {
  return localStorage.getItem('st_demo_choice_v1') || (localStorage.getItem('st_sa_sample_deleted') === 'true' ? 'dismissed' : '');
}

// nextTrips는 새 목록 또는 저장 직전 목록을 받아 새 목록을 만드는 함수다. 저장에 실패하면 선택 기록도 되돌린다.
async function persistDemoChoice(nextTrips, choice) {
  const previousChoice = localStorage.getItem('st_demo_choice_v1');
  try {
    localStorage.setItem('st_demo_choice_v1', choice);
    return await TripRepository.saveAll(nextTrips);
  } catch (error) {
    try {
      if (previousChoice === null) localStorage.removeItem('st_demo_choice_v1');
      else localStorage.setItem('st_demo_choice_v1', previousChoice);
    } catch (_) {}
    throw error;
  }
}

function renderDemoOnboarding() {
  const offer = document.getElementById('demo-onboarding-offer');
  const fromSharedLink = /(?:^#|[&#])(share|invite|room)=/.test(location.hash) || new URLSearchParams(location.search).has('room');
  if (offer) offer.hidden = !!(State.trips.length || !['', 'choose'].includes(getDemoChoice()) || State.storageRecovery || fromSharedLink);
  const demo = State.trips.find(isDemoTrip);
  const status = document.getElementById('demo-settings-status');
  if (status) status.textContent = demo ? '가상 예제 초안이 이 기기에 있습니다. 삭제해도 내 여행과 예제 사본은 유지됩니다.' : '예제는 자동 등록되지 않습니다. 필요할 때 가상 예제 초안을 추가하세요.';
  const workspaceNotice = document.getElementById('demo-workspace-notice');
  if (workspaceNotice) workspaceNotice.hidden = !isDemoTrip(getActiveTrip());
  renderRetiredBuiltInTrips();
}

function dismissDemoOffer() {
  try { localStorage.setItem('st_demo_choice_v1', 'dismissed'); }
  catch (_) { showToast('선택을 저장하지 못했습니다. 다시 시도해 주세요.'); return false; }
  renderDemoOnboarding();
  return true;
}

async function addDemoTrip() {
  const existing = State.trips.find(isDemoTrip);
  if (existing) { closeModal('modal-settings', true); openTripWorkspace(existing.id); return true; }
  // 같은 ID의 개인 데이터가 있으면 덮어쓰지 않는다.
  if (State.trips.some(trip => trip.id === KB_TRAVEL.demoTripId)) {
    showToast('같은 식별자의 여행이 있어 예제를 추가하지 않았습니다. 내 여행을 먼저 확인해 주세요.'); return false;
  }
  const demo = JSON.parse(JSON.stringify(KB_TRAVEL.templates.demo_travel_5d));
  demo.createdAt = new Date().toISOString();
  // 저장 줄에서 기다리는 사이 같은 예제가 먼저 추가됐으면(연타) 다시 넣지 않는다.
  try { await persistDemoChoice(current => current.some(trip => trip.id === demo.id) ? current : [demo, ...current], 'added'); }
  catch (_) { showToast('예제를 저장하지 못했습니다. 기존 여행은 유지됩니다.'); return false; }
  State.activeTripId = demo.id;
  SulsulTravel.HubView.updateFilterDropdowns(); SulsulTravel.HubView.render(); closeModal('modal-settings', true); openTripWorkspace(demo.id);
  showToast('가상 예제 초안을 추가했습니다. 일정·기록·출력을 살펴보세요.');
  return true;
}

async function deleteDemoTrips() {
  const demos = State.trips.filter(isDemoTrip);
  if (demos.length && !confirm('가상 예제 초안을 삭제할까요? 예제에서 편집한 글·사진도 삭제됩니다. 내 여행과 별도로 복사한 여행은 유지됩니다.')) return false;
  try { await persistDemoChoice(current => current.filter(trip => !isDemoTrip(trip)), 'dismissed'); }
  catch (_) { showToast('예제 삭제를 저장하지 못했습니다. 기존 여행은 유지됩니다.'); return false; }
  if (!State.trips.some(trip => trip.id === State.activeTripId)) State.activeTripId = State.trips[0]?.id || null;
  demos.forEach(trip => {
    JournalOverflowRepository.deleteTrip(trip.id).catch(() => showToast('예제는 삭제했지만 보조 기록 정리를 마치지 못했습니다.'));
    SulsulTravel.mediaRepository.prune(State.trips, {tripId:trip.id}).catch(() => showToast('예제는 삭제했지만 보조 사진 정리를 마치지 못했습니다.'));
  });
  SulsulTravel.HubView.updateFilterDropdowns(); SulsulTravel.HubView.render(); switchView('hub'); closeModal('modal-settings', true);
  showToast('예제 초안을 제거했습니다. 다시 시작해도 자동 추가되지 않습니다.');
  return true;
}
// 메모리의 State를 직접 고친 경로(부팅 정규화·렌더 중 구조 보정)의 저장. 실패하면 마지막 저장본으로 되돌린다.
async function saveTrips({ bump = true } = {}) {
  // 사진 원본을 확인하지 못한 부팅·렌더의 자동 정리는 원문을 다시 쓰지 않는다.
  if (!bump && SulsulTravel.expensePhotoRepository.missingReferences().length) return false;
  try {
    await TripRepository.saveAll(current => current, {
      bumpTripId: bump ? State.activeTripId : null,
      restoreOnFailure: true
    });
    return true;
  } catch (err) {
    if(err?.code==='STORAGE_CONFLICT') {
      showToast(err.message,7000);return false;
    }
    if(err?.code==='READ_ONLY_TRIP') {
      await TripRepository.reload();
      showToast(err.message,6000);return false;
    }
    console.error('[Storage] QuotaExceededError or write failed:', err);
    showToast('⚠️ 로컬 저장 공간이 부족합니다. 오래된 사진이나 데이터를 정리해주세요.');
    return false;
  }
}

function isStorageWriteFailure(error) {
  return error?.code !== 'STORAGE_CONFLICT' && (error?.name === 'QuotaExceededError' || /quota|storage|write/i.test(String(error?.message || error || '')));
}

// 저장에 성공하면 true. State.trips는 저장소가 그 저장 작업 안에서 바꾼다.
async function commitTripCommand({tripId, expectedRevision, change}) {
  try {
    await TripRepository.commit({tripId,expectedRevision,change});
    return true;
  } catch(error) {
    showToast(commitFailureMessage(error),7000);
    return false;
  }
}

function commitFailureMessage(error) {
  return error?.code==='STORAGE_CONFLICT'||error?.code==='REVISION_CONFLICT'||error?.code==='READ_ONLY_TRIP'
    ?error.message:'저장하지 못했습니다. 기존 내용과 편집 초안을 유지합니다. 저장 공간을 확인하고 다시 시도해 주세요.';
}

// 바로 적용하는 조작(토글·확인 후 삭제 등)은 저장이 실행되는 순간의 revision으로 여행 하나를 고친다.
// change는 저장소가 만든 복사본을 받는다. 저장에 성공해야 State가 바뀐다.
async function commitTrip(tripId, change) {
  const trip=State.trips.find(item=>item.id===tripId);
  if(!trip){showToast('여행을 찾지 못했습니다. 목록을 새로 열어 주세요.',5000);return false;}
  return commitTripCommand({tripId,expectedRevision:undefined,change});
}

// 기록 하나(하루 회고·일정 기록·순간 기록)를 쓰는 명령. 충돌은 여행 revision이 아니라 편집을 시작할 때의
// 그 기록과 지금 기록이 같은지로 판단한다(호출한 화면이 확인). 그래서 다른 일정·기록의 변경은 저장을 막지 않는다.
// write는 저장소가 만든 복사본을 받는다. 실패하면 예외를 그대로 던지고 State는 바꾸지 않는다. 안내는 호출한 화면이 한다.
async function commitTripRecord(tripId, write) {
  const trip=State.trips.find(item=>item.id===tripId);
  if(!trip)throw new Error('여행을 찾지 못했습니다. 글 파일로 먼저 보관해 주세요.');
  await TripRepository.commit({tripId,expectedRevision:undefined,change:write});
  return State.trips.find(item=>item.id===tripId);
}

// 여행을 더하거나 빼는 명령. 새 목록을 저장한 뒤에만 State와 활성 여행을 바꾼다.
// nextTrips는 저장 직전 목록을 받아 새 목록을 만드는 함수가 안전하다(배열이면 그 사이 다른 저장이 끝났을 때 거절된다).
async function commitTripsCommand(nextTrips, {bumpTripId=null, activeTripId}={}) {
  try {
    await TripRepository.saveAll(nextTrips,{bumpTripId});
    if(activeTripId!==undefined)State.activeTripId=activeTripId;
    return true;
  } catch(error) {
    showToast(commitFailureMessage(error),7000);
    return false;
  }
}

async function restoreJournalOverflowEntries() {
  try {
    const entries = await JournalOverflowRepository.loadAll();
    const next = SulsulTravel.TravelBackup.mergeOverflow(State.trips, entries);
    if (JSON.stringify(next) !== JSON.stringify(State.trips)) {
      State.trips = next;
      SulsulTravel.HubView.render();
      renderActiveTripWorkspace();
      showToast('📝 저장 공간이 부족해도 보관된 여행기 내용을 복구했습니다.', 4500);
    }
  } catch (error) {
    console.warn('[Storage] journal overflow restore skipped:', error?.message || error);
  }
}

async function saveJournalOverflowEntry(trip, dayIndex, journal, revision) {
  const pinned = SulsulTravel.TripAdapter.pinJournalIdentity(trip, journal, Number(dayIndex));
  return JournalOverflowRepository.save({
    tripId: trip.id,
    dayIndex: Number(dayIndex),
    dayId: pinned.dayId,
    date: pinned.date,
    journal: pinned,
    revision
  });
}

function getActiveTrip() {
  return State.trips.find(t => t.id === State.activeTripId) || State.trips[0];
}

// ==========================================
// 목적지 지식 팩 (DKP) 레지스트리 브릿지 (v1.1.8)
// ==========================================
function resolveTripPack(trip) {
  if (window.DestinationRegistry) {
    return window.DestinationRegistry.resolve(trip);
  }
  return null;
}

function isSouthAmericaTrip(trip) {
  const pack = resolveTripPack(trip);
  return pack ? pack.id === 'pack_south_america' : false;
}

function isYunnanTrip(trip) {
  const pack = resolveTripPack(trip);
  return pack ? pack.id === 'pack_china_yunnan_13d' : false;
}

async function applyYunnanGoldenCourse() {
  const trip = getActiveTrip();
  if (!trip) return;
  const pack = resolveTripPack(trip);
  if (!pack || !pack.hasGoldenCourse) return;

  if (!confirm('중국 운남 13일 황금 일정 코스(쿤밍·석림·따리·리장·옥룡설산·호도협·샹그릴라)를 현재 여행에 즉시 적용하시겠습니까?')) {
    return;
  }
  const itinerary = (typeof pack.getGoldenItinerary === 'function') 
    ? pack.getGoldenItinerary(13) 
    : (pack.goldenItinerary || []);
  const applied = await commitTrip(trip.id, target => {
    target.days = JSON.parse(JSON.stringify(itinerary));
    target.durationDays = target.days.length;
    target.countries = ['중국'];
    target.cities = ['쿤밍', '따리', '리장', '옥룡설산', '호도협', '샹그릴라'];
  });
  if (!applied) return;
  renderActiveTripWorkspace();
  showToast('✨ 중국 운남 13일 황금 코스가 성공적으로 적용되었습니다!');
}

// ==========================================
// 뷰 전환 (Hub <-> Workspace)
// ==========================================
function switchView(viewName) {
  if(State.currentView==='workspace' && viewName==='hub') rememberTravelWorkspace();
  State.currentView = viewName;
  const vHub = document.getElementById('view-hub');
  const vWs = document.getElementById('view-workspace');
  const btnBackHub = document.getElementById('header-btn-back-hub');
  const btnCreateTrip = document.getElementById('header-btn-create-trip');
  const btnShare = document.getElementById('header-btn-share');

  if (viewName === 'hub') {
    if (vHub) vHub.classList.remove('hidden');
    if (vWs) vWs.classList.add('hidden');
    if (btnBackHub) btnBackHub.classList.add('hidden');
    if (btnCreateTrip) btnCreateTrip.classList.remove('hidden');
    if (btnShare) btnShare.classList.add('hidden');
    const headerTripName = document.getElementById('header-trip-name');
    if (headerTripName) headerTripName.innerText = 'A Deep Life Essay';
    SulsulTravel.HubView.render();
  } else {
    if (vHub) vHub.classList.add('hidden');
    if (vWs) vWs.classList.remove('hidden');
    if (btnBackHub) btnBackHub.classList.remove('hidden');
    if (btnCreateTrip) btnCreateTrip.classList.add('hidden');
    if (btnShare) btnShare.classList.add('hidden');
    const headerTripName = document.getElementById('header-trip-name');
    if (headerTripName) {
      const trip = getActiveTrip();
      const today = SulsulTravel.TripAdapter.localDateKey(new Date(),trip?.timeZone);
      const start = trip?.startDate || '';
      const end = trip?.endDate || '';
      headerTripName.innerText = start && today < start
        ? '함께 만드는 큰 계획 ✈️'
        : end && today > end
          ? '여행 기록을 이어 쓰는 중 📖'
          : '오늘의 여행을 함께 조정 중 🧭';
    }
    renderActiveTripWorkspace();
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function rememberTravelWorkspace() {
  if(State.currentView!=='workspace'||!State.activeTripId)return;
  State.travelWorkspaceViews=State.travelWorkspaceViews || {};
  State.travelWorkspaceViews[State.activeTripId]={tab:State.activeTab,journalDay:State.activeJournalDay,planMode:document.getElementById('tab-content-plan').dataset.presentation || 'overview',todaySelection:State.companionTodaySelection};
  State.travelTabPositions=State.travelTabPositions || {};
  State.travelTabPositions[State.activeTripId]=State.travelTabPositions[State.activeTripId] || {};
  State.travelTabPositions[State.activeTripId][State.activeTab]=scrollY;
}

function openTripWorkspace(tripId) {
  rememberTravelWorkspace();
  State.activeTripId = tripId;
  const previousView=State.travelWorkspaceViews?.[tripId];
  if (previousView) {
    State.activeTab=previousView.tab;
    State.activeJournalDay=previousView.journalDay;
    State.companionTodaySelection=previousView.todaySelection;
    SulsulTravel.PlanBlocks.setPresentation(previousView.planMode);
  } else {
    const stage = SulsulTravel.TripAdapter.resolveTripStage(getActiveTrip());
    State.activeTab = stage === 'ongoing' ? 'today' : stage === 'completed' ? 'journal' : 'plan';
    State.activeJournalDay = 0;
    SulsulTravel.PlanBlocks.setPresentation('overview');
  }
  switchView('workspace');
  switchTab(State.activeTab);
}

// ==========================================
// 전용 통계 모달 창 및 상단 액션 — js/presentation/lifetime-analytics.js(SulsulTravel.LifetimeAnalytics)로 옮겼다(v2.1.9, 4단계).
// ==========================================

// [4.5] 동적 관광 일러스트 노선도·위성 궤적 뷰어·공용 좌표 해석은 js/presentation/route-map.js(SulsulTravel.RouteMap)로 옮겼다(v2.1.7, 4단계).

function navigateToInteractiveMap(focusCityId) {
  const trip = getActiveTrip();
  if (!trip) return;
  // 1. 메인 탭을 일정/지도로 전환
  switchTab('plan');
  // 2. 서브탭을 인터랙티브 지도로 전환
  SulsulTravel.PlanBlocks.switchSubTab('map');
  // 3. 지도 뷰 컨테이너로 부드럽게 스크롤 및 리사이즈 갱신
  setTimeout(() => {
    const mapSection = document.getElementById('subtab-view-map');
    if (mapSection) {
      mapSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (State.map) {
      State.map.invalidateSize();
    }
    if (focusCityId) {
      SulsulTravel.PlanMap.focusCity(focusCityId);
    }
  }, 100);
}

// 노선도 모달 열기·통계 국가 포커스·복귀 버튼은 js/presentation/route-map.js(SulsulTravel.RouteMap)로 옮겼다(v2.1.7, 4단계).

// 워크스페이스 전체 여행 궤적 지도는 js/presentation/plan-map.js(SulsulTravel.PlanMap)로 옮겼다(v2.1.6, 4단계).

// 설정 모달·버전 이력 모달·Gemini 키 UI(openVersionHistoryModal·switchSettingsTab·openSettingsModal·updateAiChatStatusBadge·updateAiStatusIndicator·updateGeminiKeyUi·handleGeminiKeyMainAction·cancelGeminiKeyEdit·deleteGeminiKey·toggleGeminiKeyVisibility·saveGeminiKeyFromModal·testGeminiApiKey)는 js/presentation/settings-ui.js(SulsulTravel.SettingsUI)로 옮겼다(v2.2.1, 4단계).

// ==========================================
// 허브 렌더링 (평생 통계 & 트립 카드)
// ==========================================
// 허브 화면(renderHub·필터·검색·정렬·보기 전환·대표 사진·여행 카드 렌더링)은 js/presentation/hub-view.js(SulsulTravel.HubView)로 옮겼다(v2.2.0, 4단계).
// 평생 여행 통계 대시보드와 6대 지표 드릴다운은 js/presentation/lifetime-analytics.js(SulsulTravel.LifetimeAnalytics)로 옮겼다(v2.1.9, 4단계).

// 컨셉 칩 렌더링·토글(renderConceptChips·toggleConceptChip)은 js/presentation/create-trip-ui.js(SulsulTravel.CreateTrip)로 옮겼다(v2.2.4, 4단계).

// 대표 커버 사진·D-Day 배지·허브 카드 렌더링은 js/presentation/hub-view.js(SulsulTravel.HubView)로 옮겼다(v2.2.0, 4단계).

// 큰 계획 카드·계획 블록 상세·편집 모달·일정 서브탭 전환은 js/presentation/plan-blocks.js(SulsulTravel.PlanBlocks)로 옮겼다(v2.1.8, 4단계).

function resolveTodayDayIndex(trip) {
  return SulsulTravel.TripAdapter.resolveTodayDayIndex(trip);
}

// 오늘 화면(하루의 여행)·현장 HUD와 일정 완료(예전 completeTodaySpot)는 js/presentation/today-view.js(SulsulTravel.TodayView)로 옮겼다(v2.3.0, 4단계).
function renderTodayTab() {
  SulsulTravel.TodayView.render();
}

// 워크스페이스 렌더링
// ==========================================
function renderActiveTripWorkspace() {
  const trip = getActiveTrip();
  renderDemoOnboarding();
  if (!trip) return;

  // 헤더 & 서브헤더 & 배너 바인딩
  const subTitle = document.getElementById('ws-trip-sub-title');
  const subDates = document.getElementById('ws-trip-sub-dates');
  const subDDay = document.getElementById('ws-trip-sub-dday');
  const wsDDay = document.getElementById('ws-trip-dday');

  if (subTitle) subTitle.innerText = trip.title;
  document.getElementById('ws-trip-title').innerText = trip.title;
  document.getElementById('ws-trip-emoji').innerText = trip.coverEmoji || '🌎';

  const dateStr = `${trip.startDate || ''} ~ ${trip.endDate || ''} (${trip.durationDays || 22}일간)`;
  document.getElementById('ws-trip-dates').innerText = dateStr;
  if (subDates) subDates.innerText = dateStr;

  // 여행 현지 날짜와 완료 상태를 허브와 동일한 기준으로 계산한다.
  const ddayStage=SulsulTravel.TripAdapter.resolveTripStage(trip);
  const diffDays=Math.round((Date.parse(trip.startDate)-Date.parse(SulsulTravel.TripAdapter.localDateKey(new Date(),trip.timeZone)))/86400000);
  const ddayText=ddayStage==='planned'?`D-${diffDays}`:ddayStage==='ongoing'?'여행 중 ✈️':ddayStage==='completed'?'완료':'버킷리스트';
  if (wsDDay) wsDDay.innerText = ddayText;
  if (subDDay) subDDay.innerText = ddayText;
  [wsDDay, subDDay].filter(Boolean).forEach(el => {
    el.className = 'travel-status';
    el.dataset.status = ddayText.startsWith('여행 중') ? 'ongoing' : ddayText === '완료' ? 'completed' : ddayText === '버킷리스트' ? 'bucket' : 'planned';
  });

  // 실제 연결한 공동 계획만 마지막 확인 버전과 권한을 표시한다.
  const shareBadge = document.getElementById('ws-share-badge');
  const syncRoomCode = document.getElementById('sync-active-room-code');
  const sharedLink=SulsulTravel.CollaborationUI.roomForTrip(trip);
  if (shareBadge) {shareBadge.classList.toggle('hidden',!sharedLink);if(sharedLink)shareBadge.innerText=`동행 · ${sharedLink.role==='viewer'?'보기 전용':sharedLink.role==='owner'?'관리자':'편집'} · 확인 v${sharedLink.revision}`;}
  if (syncRoomCode) syncRoomCode.innerText = sharedLink ? `확인한 공동 계획 v${sharedLink.revision}` : '이 브라우저';

  // 통계 계산
  let totalSpentKrw = 0;
  (trip.expenses || []).forEach(e => {
    if (e.type !== 'income') totalSpentKrw += (e.krw || 0);
  });
  const baseCurr = (trip.currency && CURRENCY_INFO[trip.currency]) ? trip.currency : 'KRW';
  const baseRate = getCurrencyRate(baseCurr);
  const baseSymbol = getCurrencySymbol(baseCurr);
  const isBaseDec = (baseCurr !== 'KRW' && baseCurr !== 'JPY' && baseCurr !== 'VND' && baseCurr !== 'CLP');

  const budget = Number(trip.budget) || (baseCurr === 'KRW' ? 8500000 : 5000);
  let totalSpentBase = baseCurr === 'KRW' ? totalSpentKrw : (baseRate > 0 ? (totalSpentKrw / baseRate) : 0);
  if (isBaseDec) {
    totalSpentBase = Math.round(totalSpentBase * 100) / 100;
  } else {
    totalSpentBase = Math.round(totalSpentBase);
  }

  const pct = Math.min(100, Math.round((totalSpentBase / (budget || 1)) * 100)) || 0;

  const formatBase = (num) => {
    return num.toLocaleString(undefined, {
      minimumFractionDigits: isBaseDec ? 2 : 0,
      maximumFractionDigits: isBaseDec ? 2 : 0
    });
  };

  document.getElementById('stat-ws-spent').innerText = `${baseSymbol}${formatBase(totalSpentBase)}`;
  document.getElementById('stat-ws-budget').innerText = `${baseSymbol}${formatBase(budget)}`;
  document.getElementById('stat-ws-places').innerText = `${(trip.countries||[]).length}개국 ${(trip.cities||[]).length}도시`;
  
  const recordSummary = SulsulTravel.TravelRecords.summary(trip);
  document.getElementById('stat-ws-diaries').innerText = `${recordSummary.count}편 / ${recordSummary.photoCount}장`;

  document.getElementById('stat-ws-progress-bar').style.width = `${pct}%`;
  document.getElementById('stat-ws-progress-text').innerText = `${pct}%`;

  // 가계부 지표 바인딩
  const elBudgetLabel = document.getElementById('exp-total-budget-label');
  const elBudget = document.getElementById('exp-total-budget');
  const elSpentLabel = document.getElementById('exp-total-spent-label');
  const elSpent = document.getElementById('exp-total-spent');
  const elBalLabel = document.getElementById('exp-total-balance-label');
  const elBal = document.getElementById('exp-total-balance');
  const walletData = calculateTripWallets(trip);

  if (elBudgetLabel) elBudgetLabel.innerText = `총 예산 (기준 ${baseCurr})`;
  if (elBudget) elBudget.innerText = `${baseSymbol}${formatBase(budget)}`;

  if (elSpentLabel) elSpentLabel.innerText = baseCurr === 'KRW' ? '현재 총 지출액 (원화)' : `현재 총 지출액 (${baseCurr} 환산)`;
  if (elSpent) {
    if (baseCurr === 'KRW') {
      elSpent.innerText = `₩${totalSpentKrw.toLocaleString()}`;
    } else {
      elSpent.innerHTML = `${escapeHtml(baseSymbol)}${escapeHtml(formatBase(totalSpentBase))} <span class="text-xs text-stone-400 font-normal font-sans">(≈ ₩${totalSpentKrw.toLocaleString()})</span>`;
    }
  }

  if (elBalLabel) elBalLabel.innerText = baseCurr === 'KRW' ? '남은 총 자산 (원화)' : `남은 총 자산 (${baseCurr} 환산)`;
  if (elBal) {
    if (baseCurr === 'KRW') {
      elBal.innerText = `₩${walletData.totalAssetKrw.toLocaleString()}`;
    } else {
      elBal.innerHTML = `${escapeHtml(baseSymbol)}${escapeHtml(formatBase(walletData.totalAssetBase))} <span class="text-xs text-stone-400 font-normal font-sans">(≈ ₩${walletData.totalAssetKrw.toLocaleString()})</span>`;
    }
  }
  if (State.activeTab === 'expenses') SulsulTravel.ExpensesTab.render();
  SulsulTravel.ExchangeUI.updateTimestamp();

  // 서브탭 레이블 및 아이콘 동적 적응 (v1.1.8 DKP Registry)
  const pack = resolveTripPack(trip);
  const bookingLabel = document.getElementById('label-subtab-booking');
  const bookingIcon = document.getElementById('icon-subtab-booking');
  const cityguideLabel = document.getElementById('label-subtab-cityguide');
  const cityguideIcon = document.getElementById('icon-subtab-cityguide');

  if (pack) {
    if (bookingLabel) bookingLabel.innerText = pack.bookings.subtabTitle;
    if (bookingIcon) bookingIcon.className = `fa-solid ${pack.bookings.subtabIcon} text-[11px]`;
    if (cityguideLabel) cityguideLabel.innerText = pack.cities.subtabTitle;
    if (cityguideIcon) cityguideIcon.className = `fa-solid ${pack.cities.subtabIcon} text-[11px]`;
  }

  // 서브탭 지도 아이콘 동적 갱신 (v1.2.2). 머리글 지도 버튼은 v2.4.7에서 지웠다(늘 숨겨 둔 중복 버튼).
  const iconSubtabMap = document.getElementById('icon-subtab-map');

  if (isYunnanTrip(trip)) {
    if (iconSubtabMap) iconSubtabMap.className = 'fa-solid fa-earth-asia text-[11px]';
  } else if (isSouthAmericaTrip(trip)) {
    if (iconSubtabMap) iconSubtabMap.className = 'fa-solid fa-earth-americas text-[11px]';
  } else {
    if (iconSubtabMap) iconSubtabMap.className = 'fa-solid fa-map-location-dot text-[11px]';
  }

  // 탭별 렌더러 호출
  SulsulTravel.PlanBlocks.render();
  renderTodayTab();
  SulsulTravel.PlanTimeline.render();
  SulsulTravel.ExpensesTab.render();
  SulsulTravel.JournalTab.render();
  SulsulTravel.ChecklistTab.render();
  SulsulTravel.FieldTools.renderGpsRadar();

  // 활성 서브탭 내용 재동기화
  if (State.planSubTab === 'booking') {
    SulsulTravel.PlanGuides.renderBookings();
  } else if (State.planSubTab === 'cityguide') {
    SulsulTravel.PlanGuides.renderCityGuides();
  } else if (State.planSubTab === 'map') {
    SulsulTravel.PlanMap.render();
  }
  const detailPage = document.getElementById('plan-block-detail-page');
  if (State.activePlanBlockId && detailPage && !detailPage.classList.contains('hidden')) SulsulTravel.PlanBlocks.renderDetail();
}

// ==========================================
// 탭 전환 핸들러
// ==========================================
function switchTab(tabId) {
  const trip = getActiveTrip();
  State.travelTabPositions = State.travelTabPositions || {};
  const positions = State.travelTabPositions[trip?.id || 'none'] ||= {};
  if (State.currentView === 'workspace' && State.activeTab !== tabId) positions[State.activeTab] = window.scrollY;
  State.activeTab = tabId;
  if (tabId === 'plan') SulsulTravel.PlanBlocks.setPresentation(document.getElementById('tab-content-plan')?.dataset.presentation || 'overview');
  const tabs = ['plan', 'today', 'expenses', 'journal', 'checklist', 'sync'];
  tabs.forEach(t => {
    const btn = document.getElementById(`nav-tab-${t}`);
    const view = document.getElementById(`tab-content-${t}`);
    if (btn) btn.setAttribute('aria-current', t === tabId ? 'page' : 'false');
    if (t === tabId) {
      if (btn && btn.closest('nav')) btn.className = "flex-1 min-w-[50px] sm:min-w-[70px] py-2 px-1.5 sm:px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition nav-tab-active shadow-sm whitespace-nowrap shrink-0 cursor-pointer";
      view.classList.remove('hidden');
    } else {
      if (btn && btn.closest('nav')) btn.className = "flex-1 min-w-[45px] sm:min-w-[65px] py-2 px-1.5 sm:px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition nav-tab-inactive whitespace-nowrap shrink-0 cursor-pointer";
      view.classList.add('hidden');
    }
  });
  if (tabId === 'today') {
    renderTodayTab();
    if (!State.ratesLastUpdated) SulsulTravel.ExchangeUI.refreshLiveRates(false);
  }
  if (tabId === 'plan') { SulsulTravel.PlanBlocks.render(); if(document.getElementById('tab-content-plan').dataset.presentation==='timeline')SulsulTravel.PlanTimeline.render(); }
  if (tabId === 'expenses') {
    SulsulTravel.ExpensesTab.render();
    SulsulTravel.ExchangeUI.updateTimestamp();
    if (!State.ratesLastUpdated) {
      SulsulTravel.ExchangeUI.refreshLiveRates(false);
    }
  }
  if (tabId === 'checklist') SulsulTravel.ChecklistTab.render();
  if (tabId === 'journal') SulsulTravel.JournalTab.render();
  document.querySelector('.travel-tools')?.removeAttribute('open');
  requestAnimationFrame(() => window.scrollTo({ top: positions[tabId] || 0, behavior: 'instant' }));
}

// 일정 서브탭 전환(switchSubTab)은 js/presentation/plan-blocks.js(SulsulTravel.PlanBlocks)로 옮겼다(v2.1.8, 4단계).

// [1.1] 일차별 고도·날씨·복장 안내와 [1] 일정 타임라인은 js/presentation/plan-timeline.js(SulsulTravel.PlanTimeline)로 옮겼다(v2.1.5, 4단계).
// [2] Leaflet 인터랙티브 지도 엔진과 워크스페이스 전체 여행 궤적 보기는 js/presentation/plan-map.js(SulsulTravel.PlanMap)로 옮겼다(v2.1.6, 4단계).

// [3] 사전 예약 대시보드·여행 필수 준비 점검과 [4] 거점 도시 가이드·스팟 모아보기는 js/presentation/plan-guides.js(SulsulTravel.PlanGuides)로 옮겼다(v2.1.4, 4단계).

// ==========================================
// [5] 다통화 지갑 & 환율 계산 엔진(약 300줄)은 js/domain/currency-wallets.js(SulsulTravel.CurrencyWallets)로 옮겼다(v2.5.0, 5단계 1차).
// ==========================================
const CURRENCY_INFO = SulsulTravel.CurrencyWallets.CURRENCY_INFO;
window.CURRENCY_INFO = CURRENCY_INFO;

function getCurrencyRate(curr) {
  return SulsulTravel.CurrencyWallets.getRate(curr, State);
}
window.getCurrencyRate = getCurrencyRate;

function getCurrencySymbol(curr) {
  return SulsulTravel.CurrencyWallets.getSymbol(curr);
}
window.getCurrencySymbol = getCurrencySymbol;

function calculateTripWallets(trip) {
  return SulsulTravel.CurrencyWallets.calculate(trip, {
    rateState: State,
    resolveCountryCurrency: country => resolveCountryInfo(country)?.currency || null,
    isSouthAmerica: isSouthAmericaTrip,
    isYunnan: isYunnanTrip
  });
}
window.calculateTripWallets = calculateTripWallets;

// 가계부 탭 본문(지갑 보드·빠른 계산기·지출/환전 목록·환전 삭제)은 js/presentation/expenses-tab.js(SulsulTravel.ExpensesTab)로 옮겼다(v2.1.1, 4단계).

// [11.2] 초기 자산·예산 창과 [11.3] 전세계 통화 선택 창은 js/presentation/budget-ui.js(SulsulTravel.BudgetUI)로 옮겼다(v2.1.2, 4단계).

// 환전 창과 [5.1] 환율 갱신·맞춤 환율·MEP 스위치는 js/presentation/exchange-ui.js(SulsulTravel.ExchangeUI)로 옮겼다(v2.1.1, 4단계).

// [6] 기록 탭(날짜 고르기·하루 회고 글과 사진)은 js/presentation/journal-tab.js(SulsulTravel.JournalTab)로 옮겼다(v2.1.0, 4단계).

// [7] 준비물 화면은 js/presentation/checklist-tab.js(SulsulTravel.ChecklistTab)로 옮겼다(v2.0.9, 4단계).

// [8] 삭제 확인 창과 여행 삭제·복제, 일정·지출 삭제 요청(약 130줄)은 js/presentation/trip-actions.js(SulsulTravel.TripActions)로 옮겼다(v2.3.8, 4단계).
// 다른 화면과 검사가 부르는 이름은 아래 입구로 남긴다.
function showConfirmDelete(title, targetName, desc, onConfirm) { return SulsulTravel.TripActions.confirmDelete(title, targetName, desc, onConfirm); }
function requestDeleteTrip(tripId, event) { return SulsulTravel.TripActions.deleteTrip(tripId, event); }
function duplicateTrip(tripId, event) { return SulsulTravel.TripActions.duplicateTrip(tripId, event); }
window.duplicateTrip = duplicateTrip;
function requestDeleteSpot(dayIdx, spotIdx, event) { return SulsulTravel.TripActions.deleteSpot(dayIdx, spotIdx, event); }
function requestDeleteExpense(expIdx, event) { return SulsulTravel.TripActions.deleteExpense(expIdx, event); }

// [9] PWA 네이티브 설치·시작 가이드 배너·설치 안내 모달은 js/presentation/settings-ui.js(SulsulTravel.SettingsUI)로 옮겼다(v2.2.1, 4단계).

// [10]·[10.5] 여행 사본 공유 창(열기·링크 복사·파일 보내기와 가져오기·'이 기기에 저장'·?room= 안내)은
// js/presentation/trip-transfer-ui.js(SulsulTravel.TripShare)로 합쳤다(v2.3.9, 4단계). 아래는 부팅과 검사가 부르는 입구다.
function openShareModal() { return SulsulTravel.TripShare.open(); }
function copyTripShareLink() { return SulsulTravel.TripShare.copyLink(); }
function exportTripAsShareUrl(tripId, options = {}) { return SulsulTravel.TripShare.buildUrl(tripId, options); }
function exportActiveTripShareLink() { return SulsulTravel.TripShare.copyLink(); }
function checkUrlShareImportOnStartup() { return SulsulTravel.TripShare.importHash(); }
function checkUrlParamsForSharedRoom() { return SulsulTravel.TripShare.checkRoomParam(); }

// ==========================================
// [11] 신규 여행 생성 및 스팟/지출 폼 핸들러
// ==========================================
// ==========================================
// [11] 신규 여행 생성 모달·전 세계 국가·도시 스마트 선택기·시차/비행 매트릭스는 js/presentation/create-trip-ui.js(SulsulTravel.CreateTrip)로 옮겼다(v2.2.4, 4단계).

// 시간 연산 유틸리티 (익일 +1일 지원)
function timeToMinutes(timeStr, defaultMinutes = 840) {
  const parser = typeof SulsulTravel !== 'undefined' && SulsulTravel.LiveItinerary?.minutes;
  if(parser) return parser(timeStr) ?? defaultMinutes;
  const match = /^(?:\+(\d+)일\s*)?(\d{2}):(\d{2})/.exec(String(timeStr || '').trim());
  return match && Number(match[2]) < 24 && Number(match[3]) < 60 ? Number(match[1] || 0)*1440 + Number(match[2])*60 + Number(match[3]) : defaultMinutes;
}

function minutesToTime(mins) {
  const isNextDay = mins >= 1440;
  let m = Math.round(mins) % 1440;
  if (m < 0) m += 1440;
  const hours = Math.floor(m / 60);
  const minutes = m % 60;
  const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  return isNextDay ? `+1일 ${formatted}` : formatted;
}

// 거시적 거점·일자 배분(allocateTripHubs)과 오프라인 30분 자동 일정 생성(generateAutoSpotsForTrip)은 js/presentation/create-trip-ui.js(SulsulTravel.CreateTrip)로 옮겼다(v2.2.4, 4단계).

function splitTravelList(value) {
  const result = [];
  let current = '';
  let depth = 0;
  for (const char of String(value || '')) {
    if (char === '(' || char === '[') depth += 1;
    if (char === ')' || char === ']') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      if (current.trim()) result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

// 새 여행 저장·초안 생성 흐름(submitCreateTrip)은 js/presentation/create-trip-ui.js(SulsulTravel.CreateTrip)로 옮겼다(v2.2.4, 4단계).

// 스팟 추가·수정 모달과 [11.1] 실시간 일정 튜닝·RePlan 검토(약 425줄)는 js/presentation/schedule-tuning-ui.js(SulsulTravel.ScheduleTuning)로 옮겼다(v2.2.2, 4단계).

// [11] 지출·수입 입력창은 js/presentation/expense-editor.js(SulsulTravel.ExpenseEditor)로 합쳤다(v2.1.3, 4단계). 폼 상태는 SulsulTravel.ExpenseEditor.state다.

// [11-B] 사용내역 통계(도넛 차트 포함)는 js/presentation/expense-analytics.js(SulsulTravel.ExpenseAnalytics)로 옮겼다(v2.1.2, 4단계).

// ==========================================
// [12] AI 다중 모델·초안 생성·검증·적용 엔진(약 450줄)은 js/application/ai-engine.js(SulsulTravel.AiEngine)로 옮겼다(v2.3.7, 4단계).
// ==========================================
// 검사가 callGeminiApiWithFallback·aiOrchestratorPromise·applyAiDraftPayload를 바꿔 끼우므로 셸 입구를 남긴다.
function callGeminiApiWithFallback(prompt, options = {}) { return SulsulTravel.AiEngine.callGemini(prompt, options); }
window.callGeminiApiWithFallback = callGeminiApiWithFallback;
function getAiOrchestrator() { return aiOrchestratorPromise || SulsulTravel.AiEngine.getOrchestrator(); }
function parseJsonBlock(text, opening, closing) { return SulsulTravel.AiEngine.parseJsonBlock(text, opening, closing); }
function normalizeAiDraftDays(days, job) { return SulsulTravel.AiEngine.normalizeDays(days, job); }
function createSmartLocalItinerary(trip, input = {}) { return SulsulTravel.AiEngine.createLocalItinerary(trip, input); }
function generateAiDraftPayload(job, opts) { return SulsulTravel.AiEngine.generatePayload(job, opts); }
function validateAiDraftPayload(payload, job) { return SulsulTravel.AiEngine.validatePayload(payload, job); }
function plainAiValue(value, maxLength = 1000) { return SulsulTravel.AiEngine.plainValue(value, maxLength); }
function mergeItineraryProposal(trip, proposedDays, opts) { return SulsulTravel.AiEngine.mergeItinerary(trip, proposedDays, opts); }
function applyAiDraftPayload(job) { return SulsulTravel.AiEngine.applyDraft(job); }

// [12-2] AI 초안 검토 창·작업 시작·승인·버리기·취소와 일정 초안·여행기 다듬기 시작(약 265줄)은
// js/presentation/ai-draft-ui.js(SulsulTravel.AiDraft)로 옮겼다(v2.3.6, 4단계). 아래는 다른 화면과 검사가 부르는 입구다.
// 검사가 startAiDraftJob을 바꿔 끼우므로 화면 파일들은 이 전역 이름으로 부른다.
function startAiDraftJob(request) { return SulsulTravel.AiDraft.start(request); }
function approveActiveAiDraft() { return SulsulTravel.AiDraft.approve(); }
function rejectActiveAiDraft() { return SulsulTravel.AiDraft.reject(); }
function cancelActiveAiJob() { return SulsulTravel.AiDraft.cancel(); }
function generateAiItinerary() { return SulsulTravel.AiDraft.generateItinerary(); }
function generateAiJournalEssay() { return SulsulTravel.AiDraft.generateJournal(); }

// 여행 설정·일정 초안 편집 스튜디오(#modal-ai-trip, 약 675줄)는 js/presentation/draft-studio-ui.js(SulsulTravel.DraftStudio)로 옮겼다(v2.2.5, 4단계).
// AI 여행 비서 챗봇(#modal-ai-chat, 약 130줄)은 js/presentation/ai-chat-ui.js(SulsulTravel.AiChat)로 옮겼다(v2.2.7, 4단계).

// ==========================================
// [13] JSON 백업 및 복원
// ==========================================
function exportAllDataAsJson() { return prepareTravelBackup(); }

function importDataFromJson(event) { return readTravelBackupFile(event); }

// GitHub Gist is a personal snapshot backup, not collaborative storage.

// GitHub Gist 개인 스냅샷 백업(약 160줄)은 js/presentation/gist-sync-ui.js(SulsulTravel.GistSync)로 옮겼다(v2.2.7, 4단계).

// saveGeminiKey는 js/presentation/settings-ui.js(SulsulTravel.SettingsUI)로 옮겼다(v2.2.1, 4단계).

// ==========================================
// [14] 모달 제어 (Sulsul Invariant R-9, R-15)
// ==========================================
let lastModalActionTime = 0;

function isModalFormDirty(modalId) {
  if (modalId === 'modal-activity-record') return activityEditorDirty();
  if (modalId === 'modal-schedule-change') return Boolean(document.getElementById('schedule-change-reason')?.value.trim());
  if (modalId === 'modal-create-trip') {
    const title = document.getElementById('trip-form-title');
    const countries = document.getElementById('trip-form-countries');
    const style = document.getElementById('trip-form-style');
    return (title && title.value.trim().length > 0) ||
           (countries && countries.value.trim().length > 0) ||
           (style && style.value.trim().length > 0);
  }
  if (modalId === 'modal-spot') {
    const title = document.getElementById('spot-form-title');
    const memo = document.getElementById('spot-form-memo');
    const cost = document.getElementById('spot-form-cost');
    return (title && title.value.trim().length > 0) ||
           (memo && memo.value.trim().length > 0) ||
           (cost && cost.value.trim().length > 0);
  }
  if (modalId === 'modal-expense') {
    const form = SulsulTravel.ExpenseEditor.state;
    return form.saving || form.photosLoading || (form.baseline != null && SulsulTravel.ExpenseEditor.snapshot() !== form.baseline);
  }
  if (modalId === 'modal-exchange') {
    const fromAmt = document.getElementById('exch-form-from-amount');
    const toAmt = document.getElementById('exch-form-to-amount');
    return Boolean((fromAmt && fromAmt.value.trim().length > 0) || (toAmt && toAmt.value.trim().length > 0));
  }
  if (modalId === 'modal-plan-block-edit') {
    const modal = document.getElementById(modalId);
    return Boolean(modal?.dataset.snapshot && modal.dataset.snapshot !== SulsulTravel.PlanBlocks.editFormSnapshot());
  }
  if (modalId === 'modal-quick-visit') {
    return Boolean(SulsulTravel.VisitMapUI?.isQuickDirty?.());
  }
  if (modalId === 'modal-essay-editor') {
    return Boolean(SulsulTravel.EssayUI?.isDirty?.());
  }
  return false;
}

function openModal(modalId) {
  if (modalId === 'modal-settings') renderDemoOnboarding();
  lastModalActionTime = Date.now();
  const m = document.getElementById(modalId);
  if (m) {
    m.classList.remove('sheet-closed');
    document.body.style.overflow = 'hidden';
    syncToastPosition();
  }
  if (modalId === 'modal-ai-chat') {
    SulsulTravel.SettingsUI.updateAiChatStatusBadge();
    SulsulTravel.AiChat.bindInput();
    SulsulTravel.AiChat.syncWelcome?.();
  }
  if (modalId === 'modal-route-map') {
    SulsulTravel.RouteMap.onModalOpened();
  }
  if (m) SulsulTravel.MobileNavigation?.opened(modalId);
}

function closeModal(modalId, force = false, {fromNavigation = false} = {}) {
  if (modalId === 'modal-photo-optimization' && !force) return closePhotoOptimization();
  if (modalId === 'modal-voucher-import' && !force && SulsulTravel.VoucherImportUI?.isApplying?.()) return false;
  if (modalId === 'modal-travel-backup' && !force) return closeTravelBackupModal();
  if (modalId === 'modal-replan-review' && !force && SulsulTravel.ScheduleTuning?.isApplying?.()) { showToast('일정 조정 적용을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-confirm-delete' && !force && document.getElementById('confirm-delete-btn')?.dataset.busy === 'true') { showToast('삭제 처리를 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-quick-capsule' && !force && State.capsuleEditor?.busy) { showToast('캡슐 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-quick-visit' && !force && SulsulTravel.VisitMapUI?.isQuickSaving?.()) { showToast('방문 기록 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-essay-editor' && !force && SulsulTravel.EssayUI?.isSaving?.()) { showToast('에세이 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-spot' && !force && document.getElementById('spot-form-submit-btn')?.disabled) { showToast('일정 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-expense' && !force && SulsulTravel.ExpenseEditor.state.saving) { showToast('지출 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-activity-record' && !force && State.activityRecordEditor?.saving) { showToast('일정 기록 저장을 마친 뒤 닫아 주세요.'); return; }
  if (modalId === 'modal-moment-record') return closeMomentJournal(force);
  const now = Date.now();
  // Scrim 터치 연타 및 미세 클릭 오차 방지 (350ms 쓰로틀 가드, force인 경우 즉시 통과)
  if (!force && !fromNavigation && (now - lastModalActionTime < 350)) {
    return;
  }

  // Sulsul-Diary 실록 4.4.1 교훈: 작성 중 폼 Dirty State 이탈 방어
  if (!force && isModalFormDirty(modalId)) {
    const leave = confirm('작성 중인 내용이 있습니다. 저장하지 않고 창을 닫으시겠습니까?');
    if (!leave) return;
  }

  lastModalActionTime = now;
  const m = document.getElementById(modalId);
  if (m) {
    if(modalId==='modal-collaboration-review')cancelRemoteTravelReview();
    if(modalId==='modal-collaboration-review' && !SulsulTravel.MobileNavigation?.active && !State.handlingCollaborationPop && history.state?.stCollaborationReview)history.back();
    m.classList.add('sheet-closed');
    SulsulTravel.MobileNavigation?.closed(modalId);
    if (modalId === 'modal-expense') SulsulTravel.ExpenseEditor.state.sessionId = null;
    if (modalId === 'modal-quick-capsule') SulsulTravel.QuickCapsule.stopVoice({ discard: true });
    // ✕·바깥·Esc로 닫혀도 검토 중이던 AI 초안은 버린다(남으면 다음 AI 요청이 모두 막힌다, v2.3.6).
    if (modalId === 'modal-ai-draft-review') SulsulTravel.AiDraft.dropClosedReview();
    if (modalId === 'modal-replan-review') SulsulTravel.ScheduleTuning?.dropClosedReview?.();
    if (modalId === 'modal-activity-record') {
      closeActivityPhotoViewer();
      State.activityRecordEditor = null;
      if (!SulsulTravel.MobileNavigation?.active && !State.handlingActivityPop && history.state?.stActivitySheet) history.back();
    }
    const anyOpen = document.querySelector('.sheet-container:not(.sheet-closed)');
    if (!anyOpen) document.body.style.overflow = document.getElementById('plan-block-detail-page')?.classList.contains('hidden') ? '' : 'hidden';
    syncToastPosition();

    // 이전 호출 모달(예: modal-analytics) 복원 처리
    if (modalId === 'modal-route-map') {
      SulsulTravel.RouteMap.onModalClosed();
    }
  }
}

function safeCloseModal(modalId, force = false) {
  closeModal(modalId, force);
}

// 푸터 안내·후원 모달(SULSUL_DONATION_URL·openDonationModal·copyDonationLink·openDonationLink·openUserGuideModal·openDeviceSyncModal·openPrivacyModal)은 js/presentation/settings-ui.js(SulsulTravel.SettingsUI)로 옮겼다(v2.2.1, 4단계).

window.addEventListener('popstate', async event => {
  if (SulsulTravel.MobileNavigation?.active) return;
  const sharedReview=document.getElementById('modal-collaboration-review');
  if(sharedReview && !sharedReview.classList.contains('sheet-closed') && !event.state?.stCollaborationReview){State.handlingCollaborationPop=true;closeModal('modal-collaboration-review',true);State.handlingCollaborationPop=false;return;}
  const activitySheet = document.getElementById('modal-activity-record');
  if (activitySheet && !activitySheet.classList.contains('sheet-closed')) {
    if (!document.getElementById('activity-record-viewer').hidden) {
      closeActivityPhotoViewer();
      history.pushState({...history.state,stActivitySheet:true},''); return;
    }
    if (!document.getElementById('modal-ai-draft-review').classList.contains('sheet-closed')) {
      await rejectActiveAiDraft(); history.pushState({...history.state,stActivitySheet:true},''); return;
    }
    State.handlingActivityPop = true;
    closeModal('modal-activity-record');
    State.handlingActivityPop = false;
    if (!activitySheet.classList.contains('sheet-closed')) history.pushState({...history.state,stActivitySheet:true},'');
    return;
  }
  const detailPage = document.getElementById('plan-block-detail-page');
  const detailOpen = detailPage && !detailPage.classList.contains('hidden');
  const openSheet = [...document.querySelectorAll('.sheet-container:not(.sheet-closed)')].pop();
  if (detailOpen && openSheet) {
    State.handlingPopState = true;
    if (openSheet.id === 'modal-replan-review') SulsulTravel.ScheduleTuning.rejectPendingReplan();
    else if (openSheet.id === 'modal-ai-draft-review') await rejectActiveAiDraft();
    else closeModal(openSheet.id);
    State.handlingPopState = false;
    const trip = getActiveTrip();
    if (trip && State.activePlanBlockId) {
      history.pushState({ ...(event.state || {}), stRoute: 'plan-block', tripId: trip.id, blockId: State.activePlanBlockId }, '');
    }
    return;
  }
  if (event.state?.stRoute === 'plan-block' && event.state.blockId) {
    SulsulTravel.PlanBlocks.showDetail(event.state.blockId, { pushHistory: false });
    return;
  }
  if (detailOpen) SulsulTravel.PlanBlocks.hideDetail();
});

// ==========================================
// [15] 실시간·오프라인 GPS 스팟 레이더(약 265줄)는 js/presentation/field-tools-ui.js(SulsulTravel.FieldTools)로 옮겼다(v2.2.6, 4단계).

// ==========================================
// [16] 영수증 사진·Vision OCR(약 135줄)은 js/presentation/receipt-scan.js(SulsulTravel.ReceiptScan)로 옮겼다(v2.3.5, 4단계).
// 사진 판독도 글 초안과 같은 callGeminiApiWithFallback(options.image)을 쓴다.

// ==========================================
// [17] 인생 여행 완주 보고서·포토북 출력(#modal-pdf-report, 약 195줄)은 js/presentation/report-ui.js(SulsulTravel.ReportUI)로 옮겼다(v2.2.7, 4단계).

window.addEventListener('keydown', (e) => {
  // 1) 모달 닫기 (Escape): 최상단 모달부터 데이터 보호 검사 후 안전하게 닫기
  if (e.key === 'Escape') {
    if (!document.getElementById('expense-photo-viewer').hidden && !document.getElementById('modal-expense').classList.contains('sheet-closed')) {
      SulsulTravel.ExpenseEditor.closePhotoViewer(); return;
    }
    if (!document.getElementById('activity-record-viewer').hidden && !document.getElementById('modal-activity-record').classList.contains('sheet-closed')) {
      closeActivityPhotoViewer(); return;
    }
    const openContainers = Array.from(document.querySelectorAll('.sheet-container:not(.sheet-closed)'));
    if (openContainers.length > 0) {
      const topModal = openContainers[openContainers.length - 1];
      if (topModal && topModal.id) {
        safeCloseModal(topModal.id);
      }
    }
    return;
  }

  // 2) 텍스트 입력창 포커스 중일 때는 탐색 키 무시
  const activeEl = document.activeElement;
  if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT' || activeEl.isContentEditable)) {
    return;
  }

  // 3) 모달 열려 있을 때는 방향키 무시
  const anyModalOpen = document.querySelector('.sheet-container:not(.sheet-closed)');
  if (anyModalOpen) return;

  // 4) 워크스페이스 상태에서 ArrowLeft / ArrowRight 키로 일차(Day) 탐색 지원 (Sulsul-Diary 실록 4.4.4)
  if (State.currentView === 'workspace') {
    const trip = getActiveTrip();
    if (!trip || !trip.days || trip.days.length <= 1) return;

    if (e.key === 'ArrowLeft') {
      if (State.activeJournalDay > 0) {
        SulsulTravel.JournalTab.selectDay(State.activeJournalDay - 1);
        showToast(`◀ Day ${State.activeJournalDay + 1} (${trip.days[State.activeJournalDay].title || ''})`);
      }
    } else if (e.key === 'ArrowRight') {
      if (State.activeJournalDay < trip.days.length - 1) {
        SulsulTravel.JournalTab.selectDay(State.activeJournalDay + 1);
        showToast(`Day ${State.activeJournalDay + 1} (${trip.days[State.activeJournalDay].title || ''}) ▶`);
      }
    }
  }
});

function getCategoryIcon(cat) {
  if (cat === 'meal' || cat === 'food') return '🍽️';
  if (cat === 'snack') return '🍰';
  if (cat === 'drink') return '🍸';
  if (cat === 'beverage') return '☕';
  if (cat === 'lodging') return '🏨';
  if (cat === 'transport' || cat === 'flight') return '🚕';
  if (cat === 'rental') return '🚗';
  if (cat === 'tour') return '🎟️';
  if (cat === 'shopping') return '🛍️';
  if (cat === 'etc') return '📦';
  return '💳';
}

function registerServiceWorker() {
  return SulsulShell.register();
}

// ==========================================
// [16] 현지 통화 빠른 환율 계산기·서바이벌 스페인어(약 175줄)는 js/presentation/field-tools-ui.js(SulsulTravel.FieldTools)로 옮겼다(v2.2.6, 4단계).

// 글로벌 네임스페이스 노출
window.SulsulTravel = {
  ...window.SulsulTravel,
  version: APP_VER,
  State: State,
  initApp: initApp,
  compareTripsLatestFirst: compareTripsLatestFirst,
  switchView: switchView,
  openTripWorkspace: openTripWorkspace,
  switchTab: switchTab,
  openQuickCurrencyCalc: SulsulTravel.FieldTools.openQuickCurrencyCalc,
  openSurvivalSpanishModal: SulsulTravel.FieldTools.openSurvivalSpanishModal,
  setQuickCalcCurrency: SulsulTravel.FieldTools.setQuickCalcCurrency,
  toggleQuickCalcMep: SulsulTravel.FieldTools.toggleQuickCalcMep,
  handleQuickCalcInput: SulsulTravel.FieldTools.handleQuickCalcInput,
  clearQuickCalcInput: SulsulTravel.FieldTools.clearQuickCalcInput,
  addQuickCalcAmount: SulsulTravel.FieldTools.addQuickCalcAmount,
  showConfirmDelete: showConfirmDelete,
  requestCurrentGpsLocation: SulsulTravel.FieldTools.requestCurrentGpsLocation,
  simulateGpsLocation: SulsulTravel.FieldTools.simulateGpsLocation,
  triggerReceiptScan: SulsulTravel.ReceiptScan.trigger,
  handleReceiptScan: SulsulTravel.ReceiptScan.handleFile,
  approveActiveAiDraft: approveActiveAiDraft,
  rejectActiveAiDraft: rejectActiveAiDraft,
  cancelActiveAiJob: cancelActiveAiJob,
  openPdfReportModal: SulsulTravel.ReportUI.openModal,
  openTripPdfReport: SulsulTravel.ReportUI.openTripReport,
  renderPdfReport: SulsulTravel.ReportUI.render,
  triggerPrintReport: SulsulTravel.ReportUI.print,
  downloadReportAsHtml: SulsulTravel.ReportUI.downloadHtml,
  sendAiChatMessage: SulsulTravel.AiChat.send,
  isInstalled: SulsulTravel.SettingsUI.isInstalled,
  triggerNativeInstall: SulsulTravel.SettingsUI.triggerNativeInstall,
  openInstallGuideModal: SulsulTravel.SettingsUI.openInstallGuideModal,
  cleanApiKey: cleanApiKey,
  closeModal: closeModal,
  safeCloseModal: safeCloseModal,
  isModalFormDirty: isModalFormDirty,
  deleteDemoTrips: deleteDemoTrips,
  addDemoTrip: addDemoTrip,
  dismissDemoOffer: dismissDemoOffer,
  applyYunnanGoldenCourse: applyYunnanGoldenCourse,
  exportTripAsShareUrl: exportTripAsShareUrl,
  exportActiveTripShareLink: exportActiveTripShareLink,
  navigateToInteractiveMap: navigateToInteractiveMap,
  openVersionHistoryModal: SulsulTravel.SettingsUI.openVersionHistoryModal,
  openSettingsModal: SulsulTravel.SettingsUI.open,
  switchSettingsTab: SulsulTravel.SettingsUI.switchTab,
  setTheme: SulsulTravel.SettingsUI.setTheme,
  toggleTheme: SulsulTravel.SettingsUI.toggleTheme,
  getGithubSyncConfig: SulsulTravel.GistSync.getConfig,
  saveGithubSyncConfig: SulsulTravel.GistSync.saveConfig,
  syncToGist: SulsulTravel.GistSync.push,
  syncFromGist: SulsulTravel.GistSync.pull,
  showToast: showToast,
  saveGeminiKeyFromModal: SulsulTravel.SettingsUI.saveGeminiKeyFromModal,
  updateGeminiKeyUi: SulsulTravel.SettingsUI.updateGeminiKeyUi,
  toggleGeminiKeyVisibility: SulsulTravel.SettingsUI.toggleGeminiKeyVisibility,
  testGeminiApiKey: SulsulTravel.SettingsUI.testGeminiApiKey,
  DestinationRegistry: window.DestinationRegistry,
  resolveTripPack: resolveTripPack,
  updateAiChatStatusBadge: SulsulTravel.SettingsUI.updateAiChatStatusBadge,
  openScheduleTuningModal: SulsulTravel.ScheduleTuning.openScheduleTuningModal,
  executeScheduleTuning: SulsulTravel.ScheduleTuning.executeScheduleTuning,
  rebalanceTripSchedule: SulsulTravel.ScheduleTuning.rebalanceTripSchedule,
  toggleSpotCompleted: SulsulTravel.ScheduleTuning.toggleSpotCompleted,
  toggleSpotFixed: SulsulTravel.ScheduleTuning.toggleSpotFixed,
  openEditSpotModal: SulsulTravel.ScheduleTuning.openEditSpotModal,
  sortDaySpotsByTime: SulsulTravel.ScheduleTuning.sortDaySpotsByTime,
  submitSpot: SulsulTravel.ScheduleTuning.submitSpot,
  openCreateTripModal: SulsulTravel.CreateTrip.open,
  openTripDraftStudio: SulsulTravel.DraftStudio.open,
  allocateTripHubs: SulsulTravel.CreateTrip.allocateTripHubs,
  generateAutoSpotsForTrip: SulsulTravel.CreateTrip.generateAutoSpotsForTrip,
  detectDestinationTimezone: SulsulTravel.CreateTrip.detectDestinationTimezone,
  updateCreateTripTzBanner: SulsulTravel.CreateTrip.updateTzBanner,
  updateAiStatusIndicator: SulsulTravel.SettingsUI.updateAiStatusIndicator,
  selectQuickFormCountry: SulsulTravel.CreateTrip.selectQuickCountry,
  resolveCountryInfo: resolveCountryInfo,
  getCountryFlag: getCountryFlag,
  getCountryCurrency: getCountryCurrency,
  getCurrencyRate: getCurrencyRate,
  getCurrencySymbol: getCurrencySymbol
};
