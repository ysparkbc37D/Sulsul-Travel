/* 현지 통화 빠른 환율 계산기 (v2.2.6, 계획 4단계 17차, SulsulTravel.FieldTools). index.html의 #modal-quick-currency를 제어한다.
 * 회화는 v2.9.9에 phrasebook-ui.js로 옮겼고, v1.3.0부터 화면에 나오지 않던 GPS 레이더는 같은 판에서 걷어 냈다.
 * v2.9.8까지는 어느 여행에서나 아르헨티나·칠레·페루 통화가 앞에 있고, 더하기 단추가 통화와 상관없이 1천~10만이었다
 * (달러를 고르면 '+10만'이 1억 원이 넘었다). 이제 오늘의 나라와 이 여행의 통화를 먼저 보이고 금액도 통화에 맞춘다.
 * 셸 함수(getActiveTrip·openModal)와 전역 State·CURRENCY_INFO는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const COMMON = Object.freeze(['USD', 'EUR', 'JPY', 'CNY']);
  let opened = ''; // 마지막으로 연 여행과 그날의 통화. 나라가 바뀌면 그 나라의 통화로 다시 연다.

  const trip = () => typeof getActiveTrip === 'function' ? getActiveTrip() : null;
  const todayCurrency = current => current ? T.TripCities.stay(current, T.TripAdapter.resolveTodayDayIndex(current)).country?.currency : '';
  // 오늘의 나라 → 여행의 기본 통화 → 지갑에 넣은 통화 → 함께 가는 나라 → 자주 쓰는 통화
  function currencies() {
    const current = trip();
    const codes = [todayCurrency(current), current?.currency, ...(current?.activeCurrencies || []), ...T.TripCities.abroad(current).map(country => country.currency), ...COMMON];
    return [...new Set(codes)].filter(code => code && code !== 'KRW' && CURRENCY_INFO[code]);
  }
  const amounts = code => T.CurrencyWallets.quickAmounts(code);
  const currentCode = () => State.quickCalcCurrency;

  function showAmount(value) {
    State.quickCalcAmount = value;
    const input = $('quick-calc-input-amount');
    if (input) input.value = value.toLocaleString('en-US', { maximumFractionDigits: 2 });
    updateQuickCalcUI();
  }

  function openQuickCurrencyCalc() {
    const codes = currencies(), key = `${trip()?.id || ''}:${codes[0]}`;
    if (key !== opened || !codes.includes(currentCode())) {
      opened = key;
      State.quickCalcCurrency = codes[0];
      State.quickCalcAmount = amounts(codes[0])[1];
    }
    const chk = $('quick-calc-chk-mep');
    if (chk) chk.checked = State.isMepEnabled !== false;
    renderQuickCalcCurrencyChips();
    showAmount(Math.max(0, Number(State.quickCalcAmount) || 0));
    openModal('modal-quick-currency');
    T.ExchangeUI.ensureFreshRates();
  }

  function renderQuickCalcCurrencyChips() {
    const chips = $('quick-calc-currency-chips'), steps = $('quick-calc-steps');
    if (chips) chips.innerHTML = currencies().map(code => `<button type="button" data-on-click="fieldTools.setCurrency" data-code="${escapeHtml(code)}" aria-pressed="${code === currentCode() ? 'true' : 'false'}" title="${escapeHtml(CURRENCY_INFO[code].name)}" class="sulsul-chip ${code === currentCode() ? 'is-active' : ''}">${T.TravelSpirit.emblemHtml(CURRENCY_INFO[code].flag, 'globe')} ${escapeHtml(code)}</button>`).join('');
    if (steps) steps.innerHTML = amounts(currentCode()).map(value => `<button type="button" data-on-click="fieldTools.addCurrencyAmount" data-delta="${Number(value)}">+${escapeHtml(T.CurrencyWallets.shortAmount(value))}</button>`).join('');
  }

  function setQuickCalcCurrency(code) {
    if (!currencies().includes(code)) return;
    State.quickCalcCurrency = code;
    renderQuickCalcCurrencyChips();
    showAmount(amounts(code)[1]);
  }

  function toggleQuickCalcMep() {
    const chk = $('quick-calc-chk-mep');
    if (chk) {
      State.isMepEnabled = chk.checked;
      const globalChk = $('chk-mep-rate');
      if (globalChk) globalChk.checked = chk.checked;
    }
    updateQuickCalcUI();
    T.ExpensesTab?.updateQuickCalc?.();
  }

  // 적는 동안에는 칸을 고쳐 쓰지 않는다. '12.'처럼 소수점까지만 적은 때도 그대로 둔다.
  function handleQuickCalcInput(val) {
    const parsed = parseFloat(String(val ?? '').replace(/,/g, ''));
    State.quickCalcAmount = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    updateQuickCalcUI();
  }
  const clearQuickCalcInput = () => showAmount(0);
  function addQuickCalcAmount(delta) {
    const step = Number(delta);
    if (Number.isFinite(step)) showAmount(Math.max(0, (Number(State.quickCalcAmount) || 0) + step));
  }

  function updateQuickCalcUI() {
    const code = currentCode(), amount = Math.max(0, Number(State.quickCalcAmount) || 0);
    const set = (id, value) => { const el = $(id); if (el) el.textContent = value; };
    set('quick-calc-currency-badge', code);
    $('quick-calc-mep-bar')?.classList.toggle('hidden', code !== 'ARS');
    const cardRate = Number(State.customRates?.ARS_MEP);
    set('quick-calc-mep-note', cardRate > 0 ? `적어 둔 환율 1 ARS = ₩${cardRate.toLocaleString()}` : '적어 둔 환율이 없어 시장 환율로 계산합니다. 환율 관리에서 적을 수 있습니다.');
    set('quick-calc-input-label', `${CURRENCY_INFO[code]?.name || code} 금액 입력`);
    const converted = T.CurrencyWallets.convert(amount, code, { ...State, isMepEnabled: State.isMepEnabled !== false });
    set('quick-calc-rate-info', converted.rateLabel);
    set('quick-calc-result-krw', `약 ${converted.krw.toLocaleString()} 원`);
    set('quick-calc-result-usd', `약 $${converted.usd.toFixed(2)}`);
  }

  T.UiActions.define('fieldTools', {
    openCurrency: () => openQuickCurrencyCalc(),
    setCurrency: el => setQuickCalcCurrency(el.dataset.code),
    toggleMep: () => toggleQuickCalcMep(),
    currencyInput: el => handleQuickCalcInput(el.value),
    clearCurrency: () => clearQuickCalcInput(),
    addCurrencyAmount: el => addQuickCalcAmount(el.dataset.delta)
  });

  T.FieldTools = Object.freeze({
    currencies, openQuickCurrencyCalc, renderQuickCalcCurrencyChips, setQuickCalcCurrency, toggleQuickCalcMep,
    handleQuickCalcInput, clearQuickCalcInput, addQuickCalcAmount, updateQuickCalcUI
  });
})(typeof window !== 'undefined' ? window : globalThis);
