/* 공용 빠른 환율 계산기 UI (v3.0.8, SulsulTravel.QuickCurrencyUI).
 * 지출 탭 인라인 계산기(#quick-currency-converter)와 여행 도구 모달(#modal-quick-currency)이
 * 중복으로 들고 있던 환율 계산·통화 선택·MEP 동기화·빠른 금액 칩 로직을 한곳으로 모았다.
 * 기존 DOM ID와 각 호출부(fieldTools.*, expenses.*) 공개 API 계약은 100% 그대로 유지한다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const COMMON = Object.freeze(['USD', 'EUR', 'JPY', 'CNY']);
  let opened = '';

  const trip = () => typeof getActiveTrip === 'function' ? getActiveTrip() : null;
  const info = curr => CURRENCY_INFO[curr] || {};
  const amounts = code => T.CurrencyWallets.quickAmounts(code);
  const currentCode = () => State.quickCalcCurrency;
  const todayCurrency = current => current
    ? T.TripCities.stay(current, T.TripAdapter.resolveTodayDayIndex(current)).country?.currency
    : '';

  function formatRateBadge(curr, converted) {
    return `1 ${curr} = ₩${converted.formattedRate}${converted.isMep ? ' (MEP)' : ''}${converted.source === 'default' ? ' · 기본 환율' : ''}`;
  }

  // 오늘의 나라 → 여행의 기본 통화 → 지갑에 넣은 통화 → 함께 가는 나라 → 자주 쓰는 통화
  function modalCurrencies() {
    const current = trip();
    const codes = [
      todayCurrency(current),
      current?.currency,
      ...(current?.activeCurrencies || []),
      ...T.TripCities.abroad(current).map(country => country.currency),
      ...COMMON
    ];
    return [...new Set(codes)].filter(code => code && code !== 'KRW' && CURRENCY_INFO[code]);
  }

  // ── 지출 탭 인라인 계산기 (#quick-currency-converter) ──
  function updateInline() {
    const input = $('quick-calc-input');
    const currSelect = $('quick-calc-curr');
    const resultEl = $('quick-calc-result');
    const badgeEl = $('quick-calc-rate-badge');
    if (!currSelect) return;
    const curr = currSelect.value || 'USD';
    const converted = T.CurrencyWallets.convert(parseFloat(input?.value) || 0, curr, State);
    const amountGroup = $('quick-calc-amounts');
    if (amountGroup && amountGroup.dataset.curr !== curr) {
      amountGroup.dataset.curr = curr;
      amountGroup.innerHTML = amounts(curr).map(value => `<button type="button" data-on-click="expenses.quickCalcAmount" data-amount="${Number(value)}" class="spirit-chip">${escapeHtml(T.CurrencyWallets.shortAmount(value))}</button>`).join('');
    }
    if (badgeEl) badgeEl.innerText = formatRateBadge(curr, converted);
    if (resultEl) resultEl.innerText = `≈ ₩${converted.krw.toLocaleString()}`;
  }

  function setInlineAmount(amount) {
    const input = $('quick-calc-input');
    if (!input) return;
    input.value = amount;
    updateInline();
  }

  function initInline(targets) {
    const currSelect = $('quick-calc-curr');
    if (!currSelect) return;
    const current = currSelect.value;
    currSelect.innerHTML = targets.map(c => `<option value="${escapeHtml(c)}" ${c === current ? 'selected' : ''}>${escapeHtml(info(c).flag || '')} ${escapeHtml(c)}</option>`).join('');
    if (!targets.includes(currSelect.value)) currSelect.value = targets[0];
    updateInline();
  }

  function applyInlineToExpense() {
    const amount = Number($('quick-calc-input')?.value) || 0;
    const curr = $('quick-calc-curr')?.value || 'KRW';
    if (amount <= 0) { showToast('계산기에 금액을 먼저 입력해 주세요.'); return; }
    const editor = T.ExpenseEditor;
    editor.openAdd();
    const amountInput = $('exp-form-amount');
    if (amountInput) amountInput.value = amount;
    editor.selectCurrency(curr);
  }

  // ── 여행 도구 모달 계산기 (#modal-quick-currency) ──
  function showModalAmount(value) {
    State.quickCalcAmount = value;
    const input = $('quick-calc-input-amount');
    if (input) input.value = value.toLocaleString('en-US', { maximumFractionDigits: 2 });
    updateModalView();
  }

  function renderModalChips() {
    const chips = $('quick-calc-currency-chips');
    const steps = $('quick-calc-steps');
    const list = modalCurrencies();
    const active = currentCode();
    if (chips) {
      chips.innerHTML = list.map(code => `<button type="button" data-on-click="fieldTools.setCurrency" data-code="${escapeHtml(code)}" aria-pressed="${code === active ? 'true' : 'false'}" title="${escapeHtml(info(code).name || code)}" class="spirit-chip">${T.TravelSpirit.emblemHtml(info(code).flag, 'globe')} ${escapeHtml(code)}</button>`).join('');
    }
    if (steps) {
      steps.innerHTML = amounts(active).map(value => `<button type="button" class="ui-btn" data-on-click="fieldTools.addCurrencyAmount" data-delta="${Number(value)}">+${escapeHtml(T.CurrencyWallets.shortAmount(value))}</button>`).join('');
    }
  }

  function openModalView() {
    const codes = modalCurrencies();
    const key = `${trip()?.id || ''}:${codes[0]}`;
    if (key !== opened || !codes.includes(currentCode())) {
      opened = key;
      State.quickCalcCurrency = codes[0];
      State.quickCalcAmount = amounts(codes[0])[1];
    }
    const chk = $('quick-calc-chk-mep');
    if (chk) chk.checked = State.isMepEnabled !== false;
    renderModalChips();
    showModalAmount(Math.max(0, Number(State.quickCalcAmount) || 0));
    openModal('modal-quick-currency');
    T.ExchangeUI.ensureFreshRates();
  }

  function setModalCurrency(code) {
    if (!modalCurrencies().includes(code)) return;
    State.quickCalcCurrency = code;
    renderModalChips();
    showModalAmount(amounts(code)[1]);
  }

  function toggleMep() {
    const chk = $('quick-calc-chk-mep');
    if (chk) {
      State.isMepEnabled = chk.checked;
      const globalChk = $('chk-mep-rate');
      if (globalChk) globalChk.checked = chk.checked;
    }
    updateModalView();
    updateInline();
  }

  // 적는 동안에는 칸을 고쳐 쓰지 않는다. '12.'처럼 소수점까지만 적은 때도 그대로 둔다.
  function handleModalInput(val) {
    const parsed = parseFloat(String(val ?? '').replace(/,/g, ''));
    State.quickCalcAmount = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    updateModalView();
  }

  const clearModalInput = () => showModalAmount(0);

  function addModalAmount(delta) {
    const step = Number(delta);
    if (Number.isFinite(step)) showModalAmount(Math.max(0, (Number(State.quickCalcAmount) || 0) + step));
  }

  function updateModalView() {
    const code = currentCode();
    const amount = Math.max(0, Number(State.quickCalcAmount) || 0);
    const set = (id, value) => { const el = $(id); if (el) el.textContent = value; };
    set('quick-calc-currency-badge', code);
    $('quick-calc-mep-bar')?.classList.toggle('hidden', code !== 'ARS');
    const cardRate = Number(State.customRates?.ARS_MEP);
    set('quick-calc-mep-note', cardRate > 0 ? `적어 둔 환율 1 ARS = ₩${cardRate.toLocaleString()}` : '적어 둔 환율이 없어 시장 환율로 계산합니다. 환율 관리에서 적을 수 있습니다.');
    set('quick-calc-input-label', `${info(code).name || code} 금액 입력`);
    const converted = T.CurrencyWallets.convert(amount, code, { ...State, isMepEnabled: State.isMepEnabled !== false });
    set('quick-calc-rate-info', converted.rateLabel);
    set('quick-calc-result-krw', `약 ${converted.krw.toLocaleString()} 원`);
    set('quick-calc-result-usd', `약 $${converted.usd.toFixed(2)}`);
  }

  T.QuickCurrencyUI = Object.freeze({
    modalCurrencies,
    formatRateBadge,
    initInline,
    updateInline,
    setInlineAmount,
    applyInlineToExpense,
    openModalView,
    renderModalChips,
    setModalCurrency,
    toggleMep,
    handleModalInput,
    clearModalInput,
    addModalAmount,
    updateModalView
  });
})(typeof window !== 'undefined' ? window : globalThis);
