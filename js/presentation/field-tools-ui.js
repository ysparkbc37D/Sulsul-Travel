/* 현지 통화 빠른 환율 계산기 진입점 (v2.2.6, v3.0.8 공용 QuickCurrencyUI로 위임, SulsulTravel.FieldTools).
 * index.html의 #modal-quick-currency 동작(fieldTools.*)과 공개 API 계약은 그대로 유지하고,
 * 실제 계산·렌더링 로직은 지출 탭 인라인 계산기와 함께 쓰는 quick-currency-ui.js에서 단일 관리한다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const shared = () => T.QuickCurrencyUI;

  function currencies() { return shared().modalCurrencies(); }
  function openQuickCurrencyCalc() { return shared().openModalView(); }
  function renderQuickCalcCurrencyChips() { return shared().renderModalChips(); }
  function setQuickCalcCurrency(code) { return shared().setModalCurrency(code); }
  function toggleQuickCalcMep() { return shared().toggleMep(); }
  function handleQuickCalcInput(val) { return shared().handleModalInput(val); }
  function clearQuickCalcInput() { return shared().clearModalInput(); }
  function addQuickCalcAmount(delta) { return shared().addModalAmount(delta); }
  function updateQuickCalcUI() { return shared().updateModalView(); }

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
