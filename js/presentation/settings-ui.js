/* 설정·테마·PWA 설치 안내·시작 가이드 배너·안내 모달 (v2.2.1, 계획 4단계 13차).
 * index.html의 3-Way 테마 엔진(setTheme·updateThemeUi),
 * 설정 모달·Gemini 키 관리(openSettingsModal·switchSettingsTab·updateAiStatusIndicator·
 * updateAiChatStatusBadge·updateGeminiKeyUi·handleGeminiKeyMainAction·cancelGeminiKeyEdit·
 * deleteGeminiKey·toggleGeminiKeyVisibility·saveGeminiKeyFromModal·saveGeminiKey·testGeminiApiKey),
 * PWA 설치·시작 가이드 배너(isIOS·isInstalled·inApp·setupPwaInstallPrompt·updatePwaUiState·
 * triggerNativeInstall·handleInstallButtonClick·handleInstallBannerClick·dismissSmartWelcomeBanner·
 * restoreSmartWelcomeBanner·copyCurrentUrl·renderSmartWelcomeBanner·checkStartupInstallOnboarding·
 * openInstallGuideModal·switchInstallTab),
 * 푸터 안내·후원 모달(openDonationModal·copyDonationLink·openDonationLink·
 * openUserGuideModal·openDeviceSyncModal·openPrivacyModal)을 옮겼다.
 * 셸 함수(cleanApiKey·callGeminiApiWithFallback·openModal·closeModal·showToast·escapeHtml·
 * updateGithubSyncUi)와 전역 State는 부를 때 찾는다.
 * 모든 동작은 data-on-click="settings.*"로 잇고, 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);

  const SULSUL_DONATION_URL = 'https://blog.naver.com/PostList.naver?blogId=ysparkbc37&from=postList&categoryNo=15';
  const SETTINGS_TABS = Object.freeze(['theme', 'ai', 'data']);
  const INSTALL_PLATFORMS = Object.freeze(['ios', 'android', 'pc']);
  const testButtonHtml = () => `${iconHtml('signal')} 연결 테스트`;
  const THEME_NAMES = Object.freeze({ modern: '모던', lightgray: '라이트그레이', deepblack: '딥 블랙' });

  let isGeminiKeyEditMode = false;
  let geminiTestResetTimer = null;
  let pwaListenersAttached = false;

  // ── 1. 플랫폼 판별 유틸리티 ──
  function isIOS() {
    return /iP(hone|ad|od)/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isInstalled() {
    return (typeof matchMedia === 'function' && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches))
      || navigator.standalone === true;
  }

  function inApp() {
    const u = navigator.userAgent || '';
    if (/KAKAOTALK/i.test(u)) return '카카오톡';
    if (/NAVER\(inapp|NAVER /i.test(u)) return '네이버 앱';
    if (/Instagram/i.test(u)) return '인스타그램';
    if (/FBAN|FBAV|FB_IAB/i.test(u)) return '페이스북';
    if (/Line\//i.test(u)) return '라인';
    if (/DaumApps/i.test(u)) return '다음 앱';
    return '';
  }

  // ── 2. 3-Way 테마 엔진 (모던 / 라이트그레이 / 딥 블랙) ──
  function normalizeTheme(theme) {
    if (theme === 'light') return 'modern';
    if (theme === 'dark') return 'deepblack';
    if (theme === 'modern' || theme === 'lightgray' || theme === 'deepblack') return theme;
    return 'modern';
  }

  /* 고른 테마(st_theme)가 없거나 'auto'면 기기의 밝은·어두운 화면을 따른다(v2.8.1).
   * v2.8.0까지는 고르지 않아도 처음 켤 때 'modern'을 저장했다. 그래서 이미 쓰던 사람의 'modern'은 직접 고른 것인지 알 수 없어 그대로 둔다. */
  let themeChoice = 'auto';
  const darkScreen = () => root.matchMedia?.('(prefers-color-scheme: dark)');
  const resolveTheme = choice => choice === 'auto' ? (darkScreen()?.matches ? 'deepblack' : 'modern') : normalizeTheme(choice);

  function applyTheme(choice) {
    themeChoice = choice === 'auto' ? 'auto' : normalizeTheme(choice);
    const theme = resolveTheme(themeChoice);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'deepblack');
    updateThemeUi(theme);
  }

  function setTheme(choice) {
    applyTheme(choice);
    try { localStorage.setItem('st_theme', themeChoice); } catch (_) {}
  }

  // 앱을 시작할 때 한 번 부른다. 고르지 않은 상태를 저장하지 않는다.
  function applySavedTheme() {
    let saved = null;
    try { saved = localStorage.getItem('st_theme'); } catch (_) {}
    applyTheme(saved || 'auto');
    darkScreen()?.addEventListener?.('change', () => { if (themeChoice === 'auto') applyTheme('auto'); });
  }

  function updateThemeUi(theme) {
    const normalized = normalizeTheme(theme);
    const badge = $('settings-current-theme-badge');
    if (badge) badge.textContent = themeChoice === 'auto' ? `지금은 ${THEME_NAMES[normalized]}` : '';
    // 고른 단추에만 표시한다. '기기 설정'이면 지금 보이는 테마의 단추는 누르지 않은 상태로 둔다(v2.8.1).
    for (const choice of ['auto', 'modern', 'lightgray', 'deepblack']) $(`btn-theme-${choice}`)?.setAttribute('aria-pressed', String(themeChoice === choice));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', normalized === 'deepblack' ? '#080B12' : normalized === 'lightgray' ? '#F3F4F6' : '#F5EFEB');
  }

  // ── 3. 설정 모달 및 AI·Gemini API 키 관리 ──
  function switchSettingsTab(tabKey) {
    const safeTab = SETTINGS_TABS.includes(tabKey) ? tabKey : 'theme';
    SETTINGS_TABS.forEach(key => {
      $(`tab-settings-${key}`)?.setAttribute('aria-pressed', String(key === safeTab));
      $(`panel-settings-${key}`)?.classList.toggle('hidden', key !== safeTab);
    });
    $('btn-save-gemini-key')?.classList.toggle('hidden', safeTab !== 'ai');
    const contentEl = $('modal-settings-content');
    if (contentEl) contentEl.scrollTop = 0;
    if (safeTab === 'data') void T.StorageHealth?.refresh();
  }

  function updateTelemetryUi() {
    const tel = T.UsageTelemetry;
    const chk = $('settings-telemetry-chk');
    const summary = $('settings-telemetry-summary');
    if (!tel) return;
    const st = tel.readState();
    if (chk) chk.checked = st.enabled === true;
    if (summary) {
      const total = tel.EVENT_KEYS.reduce((s, k) => s + (st.counts[k] || 0), 0);
      summary.textContent = st.enabled ? `현재 이 기기 누적 사건: ${total}건` : '꺼져 있음 · 기록·전송 0건';
    }
  }

  function toggleTelemetry(enabled) {
    const tel = T.UsageTelemetry;
    if (!tel) return;
    tel.setEnabled(undefined, Boolean(enabled));
    updateTelemetryUi();
    showToast(enabled ? '익명 사용 통계를 켰습니다. 사건 개수만 기록합니다.' : '익명 사용 통계를 껐습니다.', 2500);
  }

  function resetTelemetry() {
    const tel = T.UsageTelemetry;
    if (!tel) return;
    tel.resetCounts();
    updateTelemetryUi();
    showToast('익명 사용 통계 기록을 초기화했습니다.', 2500);
  }

  function openSettingsModal(defaultTab) {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'modern';
    updateThemeUi(currentTheme);
    updateGeminiKeyUi();
    updateTelemetryUi();
    if (T.GistSync && typeof T.GistSync.updateUi === 'function') {
      T.GistSync.updateUi();
    }
    updatePwaUiState();
    switchSettingsTab(defaultTab || 'theme');
    openModal('modal-settings');
  }

  function openSettingsFromModal(fromModalId, tab) {
    if (fromModalId) closeModal(fromModalId, true);
    openSettingsModal(tab || 'theme');
  }

  function updateAiChatStatusBadge() {
    const pill = $('ai-chat-status-pill');
    if (!pill) return;
    const rawKey = State.geminiKey || localStorage.getItem('st_gemini_key');
    const key = cleanApiKey(rawKey);
    const [icon, label, title] = key && key.length > 5 && State.aiFallbackActive ? ['sliders', '대체 모델 사용', '마지막 응답은 대체 Gemini 모델에서 생성되었습니다.']
      : key && key.length > 5 ? ['key', 'API 키 등록됨', 'API 키가 등록되어 있습니다. 첫 요청 전까지 서버 연결은 확인되지 않았습니다.']
      : ['key', 'API 키 필요', 'AI 기능을 쓰려면 Gemini API 키를 등록하세요.'];
    pill.title = title;
    pill.innerHTML = `${iconHtml(icon)} <span>${escapeHtml(label)}</span>`;
  }

  function updateAiStatusIndicator() {
    const el = $('ai-status-indicator');
    if (!el) return;

    const key = cleanApiKey(State.geminiKey || localStorage.getItem('st_gemini_key') || '');
    const [icon, label, title] = !key ? ['alert', '키 필요', 'Gemini API 키를 아직 등록하지 않았습니다.']
      : State.aiFallbackActive ? ['sliders', '대체 모델 사용', '마지막 응답은 대체 Gemini 모델에서 만들었습니다.']
      : ['check', '키 등록됨', 'API 키가 등록되어 있습니다. 실제 연결은 AI 요청 또는 연결 테스트에서 확인됩니다.'];
    el.title = title;
    el.innerHTML = `${iconHtml(icon)} <span id="ai-status-text">${escapeHtml(label)}</span>`;
  }

  // 등록한 키는 가려서 잠그고, '키 바꾸기'를 누르면 새 키를 적는다. 저장하기 전에는 지금 키를 그대로 쓴다.
  function updateGeminiKeyUi() {
    updateAiStatusIndicator();
    updateAiChatStatusBadge();
    const currentKey = State.geminiKey || '', registered = currentKey.length > 5, locked = registered && !isGeminiKeyEditMode;
    const tabKey = $('cfg-gemini-key'), input = $('modal-cfg-gemini-key');
    if (tabKey && tabKey.value !== currentKey) tabKey.value = currentKey;
    if (!input) return;
    input.disabled = locked;
    input.readOnly = locked;
    if (locked) {
      input.type = 'password';
      input.value = '••••••••••••••••••••••••';
      T.TravelSpirit.setIcon($('icon-gemini-key-eye'), 'eye');
    } else if (!isGeminiKeyEditMode) {
      input.value = currentKey;
    }
    $('btn-toggle-gemini-key').classList.toggle('hidden', locked);
    $('icon-gemini-key-locked').classList.toggle('hidden', !locked);
    $('gemini-key-preview-text').textContent = locked ? '이 브라우저에 저장했습니다.'
      : registered ? '새 키를 붙여넣고 저장을 누르세요. 저장하기 전에는 지금 키를 그대로 씁니다.'
      : '아직 등록한 키가 없습니다. 키가 없어도 AI가 아닌 기능은 모두 쓸 수 있습니다.';
    $('btn-save-gemini-key').textContent = locked ? '키 바꾸기' : '저장';
    $('btn-cancel-gemini-key').classList.toggle('hidden', !registered || locked);
    $('btn-delete-gemini-key').classList.toggle('hidden', !registered);
  }

  // 새로 붙여넣은 키를 저장하지 않고 닫으려는지 본다.
  function hasUnsavedKey() {
    const input = $('modal-cfg-gemini-key');
    return Boolean(input && !input.disabled && input.value.trim() && cleanApiKey(input.value) !== (State.geminiKey || ''));
  }

  function handleGeminiKeyMainAction() {
    const currentKey = State.geminiKey || '';
    const hasRegisteredKey = Boolean(currentKey && currentKey.length > 5);
    if (hasRegisteredKey && !isGeminiKeyEditMode) {
      isGeminiKeyEditMode = true;
      updateGeminiKeyUi();
      const input = $('modal-cfg-gemini-key');
      if (input) {
        input.value = '';
        input.focus();
      }
    } else {
      saveGeminiKeyFromModal();
    }
  }

  function cancelGeminiKeyEdit() {
    isGeminiKeyEditMode = false;
    updateGeminiKeyUi();
  }

  function deleteGeminiKey() {
    if (!confirm('등록된 Gemini API 키를 정말로 삭제하시겠습니까?\n삭제 시 AI 일정 생성 및 윤문 기능이 오프라인 모드로 전환됩니다.')) {
      return;
    }
    State.geminiKey = '';
    State.aiFallbackActive = false;
    try { localStorage.removeItem('st_gemini_key'); } catch (_) {}
    const tabKey = $('cfg-gemini-key');
    if (tabKey) tabKey.value = '';
    const input = $('modal-cfg-gemini-key');
    if (input) input.value = '';
    isGeminiKeyEditMode = false;
    updateGeminiKeyUi();
    showToast('Gemini API 키가 이 브라우저에서 삭제되었습니다.', { mark: 'trash' });
  }

  function toggleGeminiKeyVisibility() {
    const input = $('modal-cfg-gemini-key');
    const icon = $('icon-gemini-key-eye');
    if (!input || input.disabled) return;
    if (input.type === 'password') {
      input.type = 'text';
      T.TravelSpirit.setIcon(icon, 'hide');
    } else {
      input.type = 'password';
      T.TravelSpirit.setIcon(icon, 'eye');
    }
  }

  function saveGeminiKeyFromModal() {
    const input = $('modal-cfg-gemini-key');
    if (!input) return;
    const cleanKey = cleanApiKey(input.value);
    if (!cleanKey) {
      showToast('유효한 API 키를 입력해 주세요 (AI Studio에서 발급받은 키).', { mark: 'alert' });
      input.focus();
      return;
    }
    State.geminiKey = cleanKey;
    State.aiFallbackActive = false;
    try { localStorage.setItem('st_gemini_key', cleanKey); } catch (_) {}
    const tabKey = $('cfg-gemini-key');
    if (tabKey) tabKey.value = cleanKey;

    isGeminiKeyEditMode = false;
    updateGeminiKeyUi();
    showToast('Gemini API 키를 이 브라우저에 저장했습니다. 브라우저 저장소에는 암호화되지 않습니다.', { mark: 'key' });
  }

  function saveGeminiKey() {
    const input = $('cfg-gemini-key');
    const raw = input ? input.value : '';
    const k = cleanApiKey(raw);
    State.geminiKey = k;
    State.aiFallbackActive = false;
    try {
      if (k) localStorage.setItem('st_gemini_key', k);
      else localStorage.removeItem('st_gemini_key');
    } catch (_) {}
    if (input) input.value = k;
    const modalKey = $('modal-cfg-gemini-key');
    if (modalKey) modalKey.value = k;
    isGeminiKeyEditMode = false;
    updateGeminiKeyUi();
    closeModal('modal-settings', true);
    showToast('Gemini API 키를 이 브라우저에 저장했습니다. 브라우저 저장소에는 암호화되지 않습니다.', { mark: 'key' });
  }

  async function testGeminiApiKey() {
    const storedKey = cleanApiKey(State.geminiKey || '');
    const input = $('modal-cfg-gemini-key');
    const testBtn = $('btn-test-gemini-key');

    // 입력창이 잠겨 있지 않고 사용자가 새 키를 입력한 경우(최초 입력 포함) 그 값을 후보로 검증한다.
    const typedKey = (input && !input.disabled && input.value.trim()) ? cleanApiKey(input.value) : '';
    const candidateKey = typedKey || storedKey;

    if (!candidateKey) {
      showToast('먼저 Gemini API 키를 입력해 주세요.', { mark: 'alert' });
      if (input) {
        if (storedKey) {
          isGeminiKeyEditMode = true;
          updateGeminiKeyUi();
        }
        input.focus();
      }
      return;
    }

    const testingUnsavedKey = Boolean(typedKey && typedKey !== storedKey);
    const prevKey = State.geminiKey;
    const prevFallback = State.aiFallbackActive;

    if (geminiTestResetTimer) {
      clearTimeout(geminiTestResetTimer);
      geminiTestResetTimer = null;
    }
    if (testBtn) {
      testBtn.disabled = true;
      testBtn.innerHTML = `<span class="is-spinning">${iconHtml('spinner')}</span> 연결 확인 중…`;
    }

    try {
      if (testingUnsavedKey) {
        State.geminiKey = candidateKey;
        State.aiFallbackActive = false;
      }
      // 연결 테스트도 실제 생성과 같은 무료 모델 폴백 순서를 사용한다.
      const responseText = await callGeminiApiWithFallback('Reply with only OK.', { timeoutMs: 8000 });
      if (!responseText) throw new Error('EMPTY_RESPONSE');

      if (testingUnsavedKey) {
        try { localStorage.setItem('st_gemini_key', candidateKey); } catch (_) {}
        const tabKey = $('cfg-gemini-key');
        if (tabKey) tabKey.value = candidateKey;
        isGeminiKeyEditMode = false;
        updateGeminiKeyUi();
      }

      if (testBtn) {
        testBtn.innerHTML = `${iconHtml('check')} 정상 작동!`;
      }
      showToast('등록된 API 키로 Gemini 모델에 연결했습니다.', { mark: 'check' });
    } catch (err) {
      // 실패한 후보 키는 저장하지 않고 기존 정상 키 상태를 그대로 복원한다.
      if (testingUnsavedKey) {
        State.geminiKey = prevKey;
        State.aiFallbackActive = prevFallback;
        updateAiStatusIndicator();
        updateAiChatStatusBadge();
      }
      if (testBtn) {
        testBtn.innerHTML = `${iconHtml('cross')} 연결 실패`;
      }
      const message = err.code === 'INVALID_API_KEY'
        ? 'API 키가 유효하지 않습니다.'
        : err.code === 'QUOTA_EXCEEDED'
          ? 'API 한도를 확인하세요.'
          : '인터넷, API 키 권한과 사용 가능한 모델을 확인하세요.';
      showToast(`Gemini 연결 실패: ${message}`, { mark: 'cross' });
    } finally {
      geminiTestResetTimer = setTimeout(() => {
        geminiTestResetTimer = null;
        if (testBtn) {
          testBtn.disabled = false;
          testBtn.innerHTML = testButtonHtml();
        }
      }, 3000);
    }
  }

  // ── 4. PWA 설치·시작 가이드 배너·설치 안내 모달 ──
  function setupPwaInstallPrompt() {
    if (pwaListenersAttached) return;
    pwaListenersAttached = true;

    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      State.deferredPrompt = e;
      updatePwaUiState();
    });

    window.addEventListener('appinstalled', () => {
      State.deferredPrompt = null;
      showToast('술술트래블이 홈 화면에 성공적으로 설치되었습니다!', { mark: 'check' });
      updatePwaUiState();
      closeModal('modal-install-guide', true);
    });
  }

  function updatePwaUiState() {
    const installed = isInstalled();
    const status = $('settings-pwa-status'), install = $('btn-settings-install');
    if (status) status.textContent = installed ? '앱으로 쓰는 중' : '브라우저로 쓰는 중';
    if (install) {
      install.disabled = installed;
      install.textContent = installed ? '설치했습니다' : '앱 설치';
    }
    renderSmartWelcomeBanner();
  }

  function triggerNativeInstall() {
    if (isInstalled()) {
      showToast('이미 홈 화면에 앱(PWA)으로 설치되어 실행 중입니다', { mark: 'check' });
      return;
    }
    if (State.deferredPrompt) {
      const promptEvent = State.deferredPrompt;
      State.deferredPrompt = null;
      promptEvent.prompt();
      promptEvent.userChoice.then(choiceResult => {
        if (choiceResult && choiceResult.outcome === 'accepted') {
          showToast('술술트래블이 홈 화면에 설치되었습니다! 홈 화면에서 열어보세요.', { mark: 'check' });
          updatePwaUiState();
          closeModal('modal-install-guide', true);
        } else {
          showToast('설치를 취소했습니다. 상단 버튼에서 언제든 다시 설치할 수 있습니다.');
        }
      }).catch(() => {});
      return;
    }

    const app = inApp();
    if (app) {
      showToast(`${app} 내부에서는 직접 설치가 불가능합니다. Chrome이나 Safari로 열어주세요.`, { mark: 'alert' });
      openInstallGuideModal();
    } else if (isIOS()) {
      showToast('사파리 공유(우측 상단 또는 하단) 버튼을 눌러 [홈 화면에 추가]를 선택해주세요.', { mark: 'send', ms: 3500 });
      openInstallGuideModal('ios');
    } else {
      showToast('브라우저 우측 상단 메뉴(⋮)에서 [앱 설치] 또는 [홈 화면에 추가]를 눌러주세요.', { mark: 'bulb' });
      openInstallGuideModal('android');
    }
  }

  function handleInstallButtonClick() {
    if (isInstalled()) {
      showToast('이미 홈 화면에 앱(PWA)으로 설치되어 실행 중입니다', { mark: 'check' });
      return;
    }
    if (State.deferredPrompt) {
      triggerNativeInstall();
    } else {
      openInstallGuideModal();
    }
  }

  function handleInstallBannerClick() {
    if (State.deferredPrompt) {
      triggerNativeInstall();
    } else {
      openInstallGuideModal();
    }
  }

  function dismissSmartWelcomeBanner() {
    try {
      localStorage.setItem('st_hide_swb', '1');
      sessionStorage.setItem('st_hide_swb', '1');
    } catch (_) {}
    const banner = $('smart-welcome-banner');
    if (banner) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
    }
    showToast('시작 가이드 배너가 닫혔습니다. (설정에서 다시 표시 가능)', { mark: 'bulb' });
  }

  function restoreSmartWelcomeBanner() {
    try {
      localStorage.removeItem('st_hide_swb');
      sessionStorage.removeItem('st_hide_swb');
    } catch (_) {}
    renderSmartWelcomeBanner();
    showToast('시작 가이드 배너가 다시 활성화되었습니다.', { mark: 'bulb' });
  }

  function copyCurrentUrl() {
    const url = window.location.href.split('#')[0];
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        showToast('앱 접속 주소가 복사되었습니다!', { mark: 'list' });
      }).catch(() => {
        showToast('주소 복사에 실패했습니다. 주소창에서 직접 복사해 주세요.');
      });
    } else {
      showToast('주소: ' + url);
    }
  }

  function renderSmartWelcomeBanner() {
    const banner = $('smart-welcome-banner');
    if (!banner) return;
    const installed = isInstalled();
    let isHidden = false;
    try {
      isHidden = localStorage.getItem('st_hide_swb') === '1' || sessionStorage.getItem('st_hide_swb') === '1';
    } catch (_) {}
    if (installed || isHidden) {
      banner.classList.add('hidden');
      banner.innerHTML = '';
      return;
    }
    banner.classList.remove('hidden');
    banner.innerHTML = `<div class="install-banner">${iconHtml('device')}<p><strong>앱으로 설치하기</strong>인터넷이 없어도 저장된 여행을 바로 엽니다.</p>
      <button type="button" class="companion-button" data-on-click="settings.installBanner">앱 설치</button>
      <button type="button" class="ui-icon-btn" data-on-click="settings.dismissWelcome" aria-label="설치 안내 닫기">${iconHtml('close')}</button></div>`;
  }

  function checkStartupInstallOnboarding() {
    updatePwaUiState();
  }

  function buildChromeIntentUrl(currentUrl) {
    const scheme = /^http:\/\//i.test(currentUrl) ? 'http' : 'https';
    return 'intent://' + currentUrl.replace(/^https?:\/\//i, '') + `#Intent;scheme=${scheme};package=com.android.chrome;end`;
  }

  // 이 기기에서 할 일 한 가지를 본문에 적고, 그 일을 하는 단추를 아래 줄에 둔다.
  function installState() {
    const closeHtml = label => `<button type="button" class="companion-button" data-on-click="shell.closeModal" data-modal="modal-install-guide">${escapeHtml(label)}</button>`;
    const copyHtml = `<button type="button" class="companion-button" data-on-click="settings.copyCurrentUrl">${iconHtml('copy')} 주소 복사</button>`;
    const tipHtml = (icon, title, text) => `<div class="ui-tip">${iconHtml(icon)}<div><strong>${escapeHtml(title)}</strong>${escapeHtml(text)}</div></div>`;
    const app = inApp();
    if (isInstalled()) return { bodyHtml: tipHtml('check', '이미 앱으로 열려 있습니다', '저장된 일정과 기록은 인터넷이 없어도 이어서 봅니다. 기기를 바꾸기 전에는 설정에서 JSON 백업을 해 두세요.'), actionsHtml: closeHtml('확인') };
    if (app && isIOS()) return { bodyHtml: tipHtml('alert', `${app} 안에서는 설치할 수 없습니다`, '화면 아래나 위의 ⋯ 또는 나침반을 눌러 ‘Safari로 열기’를 고르세요.'), actionsHtml: closeHtml('닫기') + copyHtml };
    if (app) {
      const intent = buildChromeIntentUrl(window.location.href.split('#')[0]);
      return { bodyHtml: tipHtml('alert', `${app} 안에서는 설치할 수 없습니다`, '설치와 자료 보관을 위해 Chrome 같은 기본 브라우저에서 열어 주세요.'), actionsHtml: `${copyHtml}<a class="companion-button companion-primary" href="${escapeHtml(intent)}">${iconHtml('external')} Chrome으로 열기</a>` };
    }
    if (isIOS()) return { bodyHtml: '<p class="ui-text">아이폰과 아이패드에서는 Safari의 공유 버튼에서 <b>[홈 화면에 추가]</b>를 고르면 설치됩니다.</p>', actionsHtml: closeHtml('확인') };
    return { bodyHtml: '<p class="ui-text">아래 단추를 누르면 브라우저의 설치 창이 뜹니다. 뜨지 않으면 기기에 맞는 방법으로 설치하세요.</p>', actionsHtml: `${closeHtml('닫기')}<button type="button" id="btn-modal-direct-install" class="companion-button companion-primary" data-on-click="settings.triggerInstall">${iconHtml('download')} 앱 설치하기</button>` };
  }

  function openInstallGuideModal(preferredPlatform) {
    const { bodyHtml, actionsHtml } = installState(), actions = $('install-guide-actions');
    $('install-guide-dynamic-box').innerHTML = bodyHtml;
    actions.innerHTML = actionsHtml;
    actions.classList.toggle('sheet-pair', actions.children.length > 1);
    // 자동 플랫폼 탭 전환
    switchInstallTab(preferredPlatform || (isIOS() ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : 'pc'));
    openModal('modal-install-guide');
  }

  function switchInstallTab(platform) {
    const safePlatform = INSTALL_PLATFORMS.includes(platform) ? platform : 'android';
    INSTALL_PLATFORMS.forEach(p => {
      const active = p === safePlatform;
      const btn = $(`tab-inst-${p}`);
      const view = $(`inst-guide-${p}`);
      if (btn) btn.setAttribute('aria-pressed', String(active));
      if (view) {
        view.classList.toggle('hidden', !active);
      }
    });
  }

  // ── 5. 후원·안내 모달 (변경 이력은 version-history-ui.js) ──
  function openDonationModal() {
    openModal('modal-donation');
  }

  async function copyDonationLink() {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(SULSUL_DONATION_URL);
      } else {
        const ta = document.createElement('textarea');
        ta.value = SULSUL_DONATION_URL;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast('후원 링크를 복사했습니다');
    } catch (_) {
      showToast('복사에 실패했습니다 — 링크를 직접 방문해 주세요');
    }
  }

  function openDonationLink() {
    window.open(SULSUL_DONATION_URL, '_blank', 'noopener,noreferrer');
  }

  function openUserGuideModal() {
    openModal('modal-user-guide');
  }

  function openDeviceSyncModal() {
    openModal('modal-device-sync');
  }

  function openPrivacyModal() {
    openModal('modal-privacy');
  }

  T.ModalRules.define('modal-settings', { dirty: () => hasUnsavedKey(), onOpening: () => renderDemoOnboarding() });

  T.UiActions.define('settings', {
    open: el => openSettingsModal(el.dataset.tab || 'theme'),
    openFromModal: el => openSettingsFromModal(el.dataset.closeModal || '', el.dataset.tab || 'theme'),
    switchTab: el => switchSettingsTab(el.dataset.tab),
    setTheme: el => setTheme(el.dataset.theme),
    toggleGeminiVisibility: () => toggleGeminiKeyVisibility(),
    geminiMainAction: () => handleGeminiKeyMainAction(),
    cancelGeminiEdit: () => cancelGeminiKeyEdit(),
    deleteGeminiKey: () => deleteGeminiKey(),
    testGeminiKey: () => testGeminiApiKey(),
    saveLegacyGeminiKey: () => saveGeminiKey(),
    installButton: () => handleInstallButtonClick(),
    installBanner: () => handleInstallBannerClick(),
    triggerInstall: () => triggerNativeInstall(),
    switchInstallTab: el => switchInstallTab(el.dataset.platform),
    dismissWelcome: () => dismissSmartWelcomeBanner(),
    restoreWelcome: () => restoreSmartWelcomeBanner(),
    copyCurrentUrl: () => copyCurrentUrl(),
    openDonation: () => openDonationModal(),
    copyDonationLink: () => copyDonationLink(),
    openDonationLink: () => openDonationLink(),
    openUserGuide: () => openUserGuideModal(),
    openDeviceSync: () => openDeviceSyncModal(),
    openPrivacy: () => openPrivacyModal(),
    toggleTelemetry: el => toggleTelemetry(Boolean(el?.checked)),
    resetTelemetry: () => resetTelemetry()
  });

  T.SettingsUI = Object.freeze({
    DONATION_URL: SULSUL_DONATION_URL,
    isIOS,
    isInstalled,
    inApp,
    setTheme,
    applySavedTheme,
    updateThemeUi,
    open: openSettingsModal,
    openFromModal: openSettingsFromModal,
    switchTab: switchSettingsTab,
    updateAiChatStatusBadge,
    updateAiStatusIndicator,
    updateGeminiKeyUi,
    handleGeminiKeyMainAction,
    cancelGeminiKeyEdit,
    deleteGeminiKey,
    toggleGeminiKeyVisibility,
    saveGeminiKeyFromModal,
    saveGeminiKey,
    testGeminiApiKey,
    setupPwaInstallPrompt,
    updatePwaUiState,
    triggerNativeInstall,
    handleInstallButtonClick,
    handleInstallBannerClick,
    dismissSmartWelcomeBanner,
    restoreSmartWelcomeBanner,
    copyCurrentUrl,
    renderSmartWelcomeBanner,
    checkStartupInstallOnboarding,
    openInstallGuideModal,
    switchInstallTab,
    openDonationModal,
    copyDonationLink,
    openDonationLink,
    openUserGuideModal,
    openDeviceSyncModal,
    openPrivacyModal,
    updateTelemetryUi,
    toggleTelemetry,
    resetTelemetry
  });
})(typeof window !== 'undefined' ? window : globalThis);
