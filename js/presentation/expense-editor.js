/* 지출·수입 입력창 (v2.1.3, 계획 4단계 세 번째 화면 분리의 3차).
 * index.html 인라인 스크립트의 [11] 지출 입력 폼(간편·상세, 카드·현금, 지출·수입, 카테고리, 통화 칩, 출금 지갑 카드)을
 * 기존 편집·사진·저장 코드와 합쳐 SulsulTravel.ExpenseEditor 하나로 묶었다. 폼 상태는 SulsulTravel.ExpenseEditor.state다.
 * 지출 편집은 기존 거래를 교체하며 저장 전 목록과 지갑을 변경하지 않는다.
 * 공용 환율 계산(CURRENCY_INFO·getCurrencyRate·calculateTripWallets)과 셸 함수(getActiveTrip·openModal·closeModal·showToast·escapeHtml·
 * resolveCountryInfo·TripRepository)는 부를 때 찾는다. 카테고리 목록은 expense-analytics.js의 하나를 같이 쓴다.
 * 낸 사람과 함께한 사람을 고르는 칸(#exp-split)은 expense-split-ui.js가 그리고, 저장할 때 changeDraft가 받아 적는다(v2.8.7).
 * SulsulTravel.ExpenseEditor는 얼리지 않는다. 검사가 compressPhoto를 바꿔 늦게 끝나는 사진 준비를 재현하므로 안에서도 api.compressPhoto를 부른다.
 * 동작은 data-on-click·data-on-change·data-on-input="expense.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const NO_DECIMALS = ['KRW', 'JPY', 'VND', 'CLP'];
  const $ = id => document.getElementById(id);
  const categories = () => T.ExpenseAnalytics?.CATEGORIES || [];
  const info = curr => CURRENCY_INFO[curr] || { name: curr, symbol: curr, flag: '' };
  const amountText = (curr, value) => value.toLocaleString(undefined, { minimumFractionDigits: NO_DECIMALS.includes(curr) ? 0 : 2, maximumFractionDigits: 2 });

  // sourcePicked: 지갑을 사용자가 직접 골랐다. 고르지 않았으면 결제 방법과 통화에 맞춰 늘 다시 정한다(v3.0.3).
  const state = { mode: 'simple', payMethod: 'card', type: 'expense', selectedCat: 'meal', photos: [], primaryPhotoIndex: 0, sourcePicked: false };
  let api = null;
  const splitForm = () => T.ExpenseSplitUI.editor;

  // ---- 폼 스냅샷·안내·초기화 ----
  function snapshot() {
    return JSON.stringify({ fields: ['title', 'amount', 'curr', 'date', 'time', 'memo', 'payment-source'].map(k => $('exp-form-' + k)?.value || ''), payMethod: state.payMethod, type: state.type, cat: state.selectedCat, photos: state.photos, primary: state.primaryPhotoIndex, split: splitForm().snapshot() });
  }
  const press = (id, on) => $(id)?.setAttribute('aria-pressed', String(on));
  function feedback(message) { $('expense-editor-feedback').textContent = message; }
  function reset() {
    state.sessionId = crypto.randomUUID(); state.tripId = State.activeTripId;
    state.edit = null; state.photosLoading = false; state.saving = false; state.savePending = null; state.baseline = null;
    $('exp-form-submit-btn').disabled = false;
    $('modal-expense').removeAttribute('aria-busy');
    const draft = $('exp-draft-download-btn'); if (draft) draft.hidden = true;
    $('expense-photo-viewer').hidden = true;
    $('receipt-scan-loading')?.classList.add('hidden');
    const quality = $('exp-photo-quality'); if (quality) quality.value = 'photo';
    feedback('');
  }

  // ---- 편집 대상과 미리보기 ----
  function editIndex(trip) {
    const edit = state.edit; if (!edit) return -1;
    const expenses = trip?.expenses || [];
    if (edit.id) { const indexes = expenses.map((e, i) => e.id === edit.id ? i : -1).filter(i => i >= 0); return indexes.length === 1 ? indexes[0] : -1; }
    const indexes = expenses.map((e, i) => JSON.stringify(e) === edit.snapshot ? i : -1).filter(i => i >= 0);
    return indexes.length === 1 ? indexes[0] : -1;
  }
  function previewTrip() {
    const trip = State.trips.find(t => t.id === state.tripId) || getActiveTrip();
    if (!trip) return trip;
    // 지갑 계산은 일부 구 내역을 보충한다. 계산용 객체만 분리하고 큰 사진 문자열은 복제하지 않는다.
    const copy = { ...trip, expenses: (trip.expenses || []).map(expense => ({ ...expense })) }, index = editIndex(trip);
    if (index >= 0) copy.expenses.splice(index, 1);
    return copy;
  }
  function previewKrw(curr, amount) {
    const trip = State.trips.find(t => t.id === state.tripId), index = editIndex(trip), original = index >= 0 ? trip.expenses[index] : null;
    return original && original.curr === curr && Number(original.amount) === amount && Number.isFinite(original.krw) ? original.krw : Math.round(amount * getCurrencyRate(curr));
  }

  // ---- 폼 조작 ----
  function setMode(mode) {
    state.mode = mode === 'detailed' ? 'detailed' : 'simple';
    const detailed = state.mode === 'detailed';
    press('exp-modal-tab-simple', !detailed); press('exp-modal-tab-detailed', detailed);
    $('exp-detailed-fields')?.classList.toggle('hidden', !detailed);
  }

  function setPayMethod(method) {
    state.payMethod = method === 'cash' ? 'cash' : 'card';
    const cash = state.payMethod === 'cash';
    press('exp-form-method-card', !cash); press('exp-form-method-cash', cash);
    state.sourcePicked = false;
    updatePaymentSources();
  }

  function setType(type) {
    state.type = type === 'income' ? 'income' : 'expense';
    const income = state.type === 'income';
    press('exp-form-type-expense', !income); press('exp-form-type-income', income);
    const sign = $('exp-form-sign-badge');
    if (sign) { sign.textContent = income ? '+' : '-'; sign.classList.toggle('is-income', income); }
    const heading = $('exp-modal-heading'); if (heading) heading.textContent = income ? '수입 기록 추가' : '지출 기록 추가';
    const walletLabel = $('exp-form-wallet-label'); if (walletLabel) walletLabel.textContent = income ? '돈이 들어오는 지갑' : '돈이 나가는 지갑';
    const submit = $('exp-form-submit-btn');
    if (submit) submit.textContent = income ? '수입 저장' : '지출 저장';
    showDefaultTitle();
    updatePaymentSources();
    updateKrwPreview();
    splitForm().setType(state.type);
  }

  // 쓴 곳을 비우면 종류의 이름으로 적는다(v3.0.3). 금액만 적고도 저장할 수 있다.
  const defaultTitle = () => state.type === 'income' ? '수입' : categories().find(cat => cat.key === state.selectedCat)?.label || '지출';
  function showDefaultTitle() {
    const input = $('exp-form-title');
    if (input) input.placeholder = `${state.type === 'income' ? '들어온 돈의 이름' : '가게나 산 것'} (비우면 ‘${defaultTitle()}’)`;
  }

  function renderCategories() {
    const container = $('exp-cat-grid'); if (!container) return;
    container.innerHTML = categories().map(cat => {
      const active = state.selectedCat === cat.key;
      return `<button type="button" data-on-click="expense.category" data-cat="${escapeHtml(cat.key)}" aria-pressed="${active ? 'true' : 'false'}" class="exp-cat-item ${active ? 'active' : ''}" title="${escapeHtml(cat.label)}">
          <span class="exp-cat-circle" aria-hidden="true">${T.TravelSpirit.catIconHtml(cat.key)}</span>
          <span class="exp-cat-label">${escapeHtml(cat.label)}</span>
        </button>`;
    }).join('');
    showDefaultTitle();
  }
  function selectCategory(key) {
    state.selectedCat = key;
    const select = $('exp-form-cat'); if (select) select.value = key;
    renderCategories();
  }

  function onAmountOrCurrChange() { updateKrwPreview(); updatePaymentSources(); }
  function updateKrwPreview() {
    splitForm().showEach();
    const preview = $('exp-form-krw-preview'); if (!preview) return;
    const amount = parseFloat($('exp-form-amount')?.value) || 0, curr = $('exp-form-curr')?.value || 'KRW';
    if (amount <= 0) { preview.textContent = '≈ ₩0'; return; }
    preview.textContent = `≈ ${state.type === 'income' ? '+' : ''}₩${previewKrw(curr, amount).toLocaleString()}`;
  }

  // ---- 통화 칩 ----
  function renderCurrencyChips(targetCurr) {
    const trip = getActiveTrip(); if (!trip) return;
    const walletData = calculateTripWallets(trip);
    const currs = walletData.activeCurrencies?.length ? walletData.activeCurrencies.slice() : ['KRW'];
    if (trip.currency && !currs.includes(trip.currency)) currs.unshift(trip.currency);
    let active = targetCurr || $('exp-form-curr')?.value || currs[0];
    if (!currs.includes(active)) currs.push(active);
    const select = $('exp-form-curr');
    if (select) {
      // 숨은 select는 저장·초안·검사가 읽는 값이다.
      select.innerHTML = currs.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)} (${escapeHtml(info(c).symbol || c)})</option>`).join('');
      select.value = active;
    }
    const badge = $('exp-form-curr-badge');
    if (badge) badge.textContent = `${info(active).flag || ''} ${active} (${info(active).symbol || active})`;
    const container = $('exp-form-curr-chips');
    if (container) {
      container.innerHTML = currs.map(c => {
        const selected = c === active;
        return `<button type="button" class="spirit-chip" data-on-click="expense.currency" data-curr="${escapeHtml(c)}" aria-pressed="${selected ? 'true' : 'false'}"><span aria-hidden="true">${T.TravelSpirit.emblemHtml(info(c).flag, 'globe')}</span> ${escapeHtml(c)}</button>`;
      }).join('') + `<button type="button" class="spirit-chip" data-on-click="budget.addCurrency">${iconHtml('plus')} 다른 통화</button>`;
    }
  }
  function selectCurrency(curr) {
    if (!curr) return;
    renderCurrencyChips(curr);
    onAmountOrCurrChange();
  }

  // ---- 출금·입금 지갑 ----
  function walletBalance(walletData, curr) {
    const wallet = walletData.wallets[curr];
    if (curr === 'KRW') return `₩${(wallet ? wallet.balance : 0).toLocaleString()}`;
    return wallet ? `${wallet.symbol}${amountText(curr, wallet.balance)}` : '0';
  }
  function sourceOptions(curr, income, walletData) {
    // 환전을 적지 않은 통화는 잔액을 모른다. 예산에서 시작한 원화 지갑은 예산에서 남은 돈이다(domain/currency-wallets.js).
    const left = code => walletData.wallets[code]?.unfunded ? '환전 기록 없음' : `${walletData.wallets[code]?.fromBudget ? '예산에서 남은 돈' : '잔액'} ${walletBalance(walletData, code)}`;
    const none = { value: 'none', mark: 'notebook', title: income ? '지갑에 넣지 않기' : '지갑에서 빼지 않기', sub: income ? '수입 통계에만 셉니다' : '지출 통계에만 셉니다' };
    const won = { value: 'wallet_krw', mark: income ? 'wallet' : 'card', title: income ? '원화 지갑' : '원화 지갑 · 한국 카드', sub: left('KRW') };
    if (curr === 'KRW') return [won, none];
    const options = [{ value: 'wallet_curr', flag: info(curr).flag, title: `${curr} 지갑`, sub: `${income ? '' : '현금·충전 카드 · '}${left(curr)}` }, won];
    for (const other of walletData.activeCurrencies) {
      if (other === 'KRW' || other === curr) continue;
      options.push({ value: `wallet_${other}`, flag: info(other).flag, title: `${other} 지갑`, sub: left(other) });
    }
    options.push(none);
    return options;
  }

  // 고르지 않았을 때의 지갑: 카드는 원화 지갑, 현금과 외화 수입은 그 통화의 지갑이다.
  const defaultSource = (curr, income) => curr !== 'KRW' && (income || state.payMethod === 'cash') ? 'wallet_curr' : 'wallet_krw';
  /* 지갑 선택지를 다시 만든다. 직접 고른 지갑이 새 선택지에 있으면 남기고, 아니면 기본값을 고른다.
   * v3.0.2까지는 앞서 골라져 있던 것을 늘 남겨서, 창을 처음 열면 '카드'인데 외화 지갑이, 카드로 바꿔도 앞의 지갑이 골라져 있었다(실록 208호). */
  function updatePaymentSources() {
    const currSelect = $('exp-form-curr'), source = $('exp-form-payment-source');
    if (!currSelect || !source) return;
    const curr = currSelect.value, income = state.type === 'income';
    const options = sourceOptions(curr, income, calculateTripWallets(previewTrip()));
    const previous = source.value;
    source.innerHTML = options.map(opt => `<option value="${escapeHtml(opt.value)}">${escapeHtml(opt.title)}</option>`).join('');
    state.sourcePicked = state.sourcePicked && options.some(o => o.value === previous);
    source.value = state.sourcePicked ? previous : defaultSource(curr, income);
    renderPaymentCards(options, source.value);
    onPaymentSourceChange();
  }
  function renderPaymentCards(options, selected) {
    const container = $('exp-form-wallet-cards'); if (!container) return;
    container.innerHTML = options.map(opt => {
      const active = opt.value === selected;
      return `<button type="button" class="ui-row exp-wallet${active ? ' active' : ''}" data-on-click="expense.paymentSource" data-source="${escapeHtml(opt.value)}" aria-pressed="${active ? 'true' : 'false'}">
          <span class="rate-flag" aria-hidden="true">${opt.mark ? iconHtml(opt.mark) : T.TravelSpirit.emblemHtml(opt.flag, 'cash')}</span>
          <span class="ui-row-main"><strong>${escapeHtml(opt.title)}</strong><small>${escapeHtml(opt.sub)}</small></span>
          <span class="exp-wallet-dot" aria-hidden="true"></span>
        </button>`;
    }).join('');
  }
  function selectPaymentSource(value) {
    const source = $('exp-form-payment-source'); if (source) source.value = value;
    state.sourcePicked = true;
    updatePaymentSources();
  }

  // 고른 지갑에 반영될 금액과 남는 잔액을 알려 준다. 글자는 모두 escape한다(편집하는 내역의 결제수단은 공유 사본에서 왔을 수 있다).
  function onPaymentSourceChange() {
    const source = $('exp-form-payment-source'), hint = $('exp-form-wallet-hint');
    if (!source || !hint) return;
    const curr = $('exp-form-curr')?.value || 'KRW', income = state.type === 'income';
    const walletData = calculateTripWallets(previewTrip()), value = source.value;
    const amount = parseFloat($('exp-form-amount')?.value) || 0;
    const line = (mark, text) => { hint.dataset.mark = mark; hint.innerHTML = `${iconHtml(mark)} ${escapeHtml(text)}`; };
    const fromBudget = (left, krw, why = '') => left - krw < 0
      ? line('alert', `${why}예산에서 ₩${krw.toLocaleString()}을 빼면 ₩${(krw - left).toLocaleString()}이 모자랍니다.`)
      : line('done', `${why}예산에서 ₩${krw.toLocaleString()}을 뺍니다. (남는 예산: ₩${(left - krw).toLocaleString()})`);
    if (value === 'none') { line('info', `${income ? '수입' : '지출'} 통계에만 적고 지갑 잔액은 그대로 둡니다.`); return; }
    if (value === 'wallet_krw') {
      const balance = walletData.wallets.KRW ? walletData.wallets.KRW.balance : 0, krw = previewKrw(curr, amount);
      if (income) line('done', `KRW 원화 지갑에 ₩${krw.toLocaleString()} 입금 예정 (충전 후 잔액: ₩${(balance + krw).toLocaleString()})`);
      else if (walletData.wallets.KRW?.fromBudget) fromBudget(balance, krw);
      else if (balance - krw < 0) line('alert', `KRW 지갑 잔액 부족 (₩${balance.toLocaleString()} < ₩${krw.toLocaleString()})`);
      else line('done', `KRW 지갑에서 ₩${krw.toLocaleString()} 차감 예정 (남은 잔액: ₩${(balance - krw).toLocaleString()})`);
      return;
    }
    const target = value === 'wallet_curr' ? curr : value.replace('wallet_', '');
    const wallet = walletData.wallets[target], balance = wallet ? wallet.balance : 0, sym = wallet?.symbol || target;
    if (wallet?.unfunded && !income) { fromBudget(walletData.wallets.KRW.balance, previewKrw(curr, amount), `${target}로 환전한 기록이 없어 `); return; }
    // 다른 통화의 지갑에서 내면 그 통화로 바꾼 금액이 빠진다.
    const taken = target === curr ? amount : previewKrw(curr, amount) / (getCurrencyRate(target) || 1);
    const fmt = n => amountText(target, n);
    if (income) line('done', `${target} 지갑에 ${sym}${fmt(taken)} 입금 예정 (충전 후 잔액: ${sym}${fmt(balance + taken)})`);
    else if (balance - taken < 0) line('alert', `${target} 지갑 잔액 부족 (${sym}${fmt(balance)} < ${sym}${fmt(taken)})`);
    else line('done', `${target} 지갑에서 ${sym}${fmt(taken)} 차감 예정 (남은 잔액: ${sym}${fmt(balance - taken)})`);
  }

  // ---- 창 열기 ----
  function initialCurrency(trip) {
    if (!trip) return 'KRW';
    if (trip.currency && CURRENCY_INFO[trip.currency]) return trip.currency;
    if (Array.isArray(trip.activeCurrencies) && trip.activeCurrencies.length) return trip.activeCurrencies[0];
    const country = trip.countries?.length ? resolveCountryInfo(trip.countries[0]) : null;
    return country?.currency || 'KRW';
  }

  function openAdd() {
    reset();
    for (const field of ['title', 'amount', 'memo']) { const input = $('exp-form-' + field); if (input) input.value = ''; }
    const trip = getActiveTrip(), now = new Date();
    const date = $('exp-form-date'); if (date) date.value = SulsulTravel.TripAdapter.localDateKey(now, trip?.timeZone);
    const time = $('exp-form-time'); if (time) time.value = SulsulTravel.TripAdapter.localTimeKey(now, trip?.timeZone);
    Object.assign(state, { mode: 'simple', payMethod: 'card', type: 'expense', selectedCat: 'meal', photos: [], primaryPhotoIndex: 0, sourcePicked: false });
    const cat = $('exp-form-cat'); if (cat) cat.value = 'meal';
    splitForm().reset(trip);
    setMode('simple');
    setPayMethod('card');
    setType('expense');
    renderCategories();
    renderPhotos();
    // 여행 기준 통화(없으면 보유 통화·목적지 통화)를 먼저 고른다.
    renderCurrencyChips(initialCurrency(trip));
    updateKrwPreview();
    updatePaymentSources();
    openModal('modal-expense');
    state.baseline = snapshot();
  }

  // 결제수단이 없는 예전 내역은 지갑 계산(calculateTripWallets)과 같은 규칙으로 읽는다.
  function sourceOf(expense) {
    if (expense.paymentSource) return expense.paymentSource;
    const curr = expense.curr || 'KRW', wallet = expense.walletCurr;
    if (wallet === 'KRW' || (!wallet && curr === 'KRW')) return 'wallet_krw';
    if (wallet && wallet !== curr) return `wallet_${wallet}`;
    return 'wallet_curr';
  }

  // 값을 폼에 채운다. 예전 자료의 결제수단이 지금 선택지에 없으면 카드·현금에 맞는 기본 지갑을 두고 false를 돌려준다(빈 값으로 저장하지 않는다).
  function fillForm(values, wantedSource) {
    for (const field of ['title', 'amount', 'date', 'time', 'memo']) $('exp-form-' + field).value = values[field] ?? '';
    renderCurrencyChips(values.curr || 'KRW');
    setPayMethod(values.payMethod || 'card');
    setType(values.type || 'expense');
    state.selectedCat = values.cat || 'meal'; renderCategories();
    const select = $('exp-form-payment-source'), found = [...select.options].some(option => option.value === wantedSource);
    if (found) { select.value = wantedSource; state.sourcePicked = true; }
    updatePaymentSources();
    return found;
  }
  function markEditing() {
    $('exp-modal-heading').textContent = '지출·수입 기록 편집';
    $('exp-form-submit-btn').textContent = '수정 저장';
  }

  function openEdit(index, event) {
    event?.stopPropagation();
    const trip = getActiveTrip(), expense = trip?.expenses?.[index]; if (!expense) return;
    const original = JSON.parse(JSON.stringify(expense));
    openAdd();
    state.edit = { id: original.id, snapshot: JSON.stringify(original) };
    state.photos = [...(original.photos || [])]; state.primaryPhotoIndex = original.primaryPhotoIndex || 0;
    splitForm().reset(trip, original);
    const missing = !fillForm(original, sourceOf(original));
    setMode('detailed'); renderPhotos(); updateKrwPreview();
    markEditing();
    state.baseline = snapshot();
    feedback(missing
      ? '이전 결제수단을 지금 지갑 목록에서 찾지 못해 기본 지갑을 골랐습니다. 확인한 뒤 수정 저장을 눌러 주세요.'
      : '수정 저장을 눌러야 지출 내역과 지갑 잔액에 반영됩니다.');
  }

  // ---- 사진 ----
  async function uploadPhotos(event) {
    const files = Array.from(event.target.files || []); event.target.value = '';
    if (!files.length || state.photosLoading || state.saving) return;
    if (state.photos.length + files.length > 8) { feedback('사진은 한 내역에 최대 8장까지 첨부할 수 있습니다.'); return; }
    const session = state.sessionId, preset = $('exp-photo-quality')?.value || 'photo';
    state.photosLoading = true; $('exp-form-submit-btn').disabled = true; feedback('사진을 준비하고 있습니다…');
    try {
      let added = 0; const failures = [];
      for (let index = 0; index < files.length; index++) {
        if (session !== state.sessionId) return;
        feedback(`사진 ${index + 1}/${files.length} 준비 중…`);
        // 여러 고화질 사진을 한 번에 디코딩하지 않고, 화면 표시 기회를 준 뒤 순차 처리한다.
        await new Promise(resolve => setTimeout(resolve, 0));
        try {
          const photo = await api.compressPhoto(files[index], { preset });
          if (session !== state.sessionId) return;
          state.photos.push(photo); added++; renderPhotos();
        } catch (error) { failures.push(error.message || '사진을 처리하지 못했습니다.'); }
      }
      if (session !== state.sessionId) return;
      feedback(failures.length ? `${added}장 준비 · ${failures.length}장 실패. ${failures[0]} 준비된 사진은 남아 있으니 확인 후 저장하세요.` : '사진을 첨부했습니다. 저장을 눌러 보관하세요.');
    } catch (error) { if (session === state.sessionId) feedback(error.message || '사진을 준비하지 못했습니다. 다시 선택해 주세요.'); }
    finally { if (session === state.sessionId) { state.photosLoading = false; $('exp-form-submit-btn').disabled = false; } }
  }
  async function compressPhoto(file, { preset = 'photo' } = {}) {
    const compression = SulsulTravel.PhotoCompression;
    const result = await compression.compress(file, { preset, timeoutMs: 30000 });
    return compression.toDataUrl(result.source);
  }
  function renderPhotos() {
    const list = $('exp-photos-list'); if (!list) return;
    list.innerHTML = state.photos.map((src, index) => {
      const primary = index === state.primaryPhotoIndex;
      return `<div class="expense-photo-tile"><button type="button" data-on-click="expense.viewPhoto" data-index="${index}" aria-label="사진 ${index + 1} 확대"><img src="${escapeHtml(SulsulTravel.TripTransfer.safePhoto(src))}" alt="첨부 사진 ${index + 1}"></button><button type="button" class="expense-primary" data-on-click="expense.primaryPhoto" data-index="${index}" aria-pressed="${primary ? 'true' : 'false'}">${primary ? '대표사진' : '대표로 선택'}</button><button type="button" class="expense-remove-photo" data-on-click="expense.removePhoto" data-index="${index}" aria-label="사진 ${index + 1} 삭제">${iconHtml('trash')}</button></div>`;
    }).join('') + '<button type="button" class="expense-photo-add" data-on-click="expense.pickPhotos">' + iconHtml('camera') + ' 사진 추가</button>';
  }
  function setPrimaryPhoto(index) {
    if (index >= 0 && index < state.photos.length) {
      state.primaryPhotoIndex = index;
      renderPhotos();
      showToast('대표 사진으로 지정되었습니다.', { mark: 'star' });
    }
  }
  function viewPhoto(index) {
    const src = state.photos[index]; if (!src) return;
    const box = document.querySelector('#modal-expense .sheet-box');
    state.photoReturnScroll = box.scrollTop; box.scrollTop = 0;
    $('expense-full-photo').src = SulsulTravel.TripTransfer.safePhoto(src);
    $('expense-photo-viewer').hidden = false;
  }
  function closePhotoViewer() {
    $('expense-photo-viewer').hidden = true;
    document.querySelector('#modal-expense .sheet-box').scrollTop = state.photoReturnScroll || 0;
  }
  function removePhoto(index, event) {
    event?.stopPropagation(); if (!confirm('이 사진을 첨부 목록에서 제외할까요? 저장하면 반영됩니다.')) return;
    state.photos.splice(index, 1); const old = state.primaryPhotoIndex;
    state.primaryPhotoIndex = index === old ? 0 : Math.max(0, old - (index < old ? 1 : 0));
    $('expense-photo-viewer').hidden = true; renderPhotos();
  }

  // ---- 저장 ----
  function changeDraft() {
    const trip = State.trips.find(t => t.id === state.tripId);
    if (!trip || trip.id !== State.activeTripId) { feedback('여행이 변경되었습니다. 원래 여행에서 다시 열어 주세요.'); return false; }
    const value = k => $('exp-form-' + k).value;
    const title = value('title').trim() || defaultTitle(), amount = Number(value('amount')), curr = value('curr');
    if (!curr) { feedback('통화를 골라 주세요.'); return false; }
    const index = editIndex(trip), original = index >= 0 ? trip.expenses[index] : null;
    // 예전에 적은 금액은 그대로 둔 채 이름이나 메모만 고칠 수 있다.
    const problem = original && original.curr === curr && Number(original.amount) === amount && amount > 0 ? '' : T.CurrencyWallets.amountProblem(value('amount') === '' ? 0 : amount, curr, getCurrencyRate);
    if (problem) { feedback(problem); $('exp-form-amount').focus(); return false; }
    if (state.edit && (!original || JSON.stringify(original) !== state.edit.snapshot)) { feedback('내역이 다른 화면에서 변경되었거나 삭제되었습니다. 현재 입력을 확인하고 다시 열어 주세요.'); return false; }
    const krw = previewKrw(curr, amount);
    if (!Number.isFinite(krw)) { feedback('환율을 확인해 주세요.'); return false; }
    const paymentSource = value('payment-source'), walletCurr = paymentSource === 'none' ? null : paymentSource === 'wallet_krw' ? 'KRW' : paymentSource === 'wallet_curr' ? curr : paymentSource.replace('wallet_', '');
    const entry = { ...original, id: original?.id || 'exp_' + crypto.randomUUID(), title, amount, curr, krw, cat: state.selectedCat, date: value('date'), time: value('time'), memo: value('memo').trim(), payMethod: state.payMethod, type: state.type, photos: [...state.photos], primaryPhotoIndex: state.primaryPhotoIndex || 0, paymentSource, walletCurr, updatedAt: new Date().toISOString() };
    if (original?.expensePhotoArchive && JSON.stringify(original.photos) !== JSON.stringify(entry.photos)) delete entry.expensePhotoArchive;
    const copy = { ...trip, expenses: [...(trip.expenses || [])] }, next = State.trips.map(item => item.id === trip.id ? copy : item);
    if (original) copy.expenses[index] = entry; else copy.expenses.unshift(entry);
    const splitProblem = splitForm().write(entry, copy);
    if (splitProblem) { feedback(splitProblem); return false; }
    copy.activeCurrencies = [...new Set([...(copy.activeCurrencies || ['KRW']), curr, ...(walletCurr ? [walletCurr] : [])])];
    return { trip, entry, original, next };
  }

  async function saveExpenseRecord({ fromQueue = false, prepared = null } = {}) {
    if (!state.sessionId) return false;
    if (state.saving && !fromQueue) return false;
    if (state.photosLoading) { feedback('사진 준비가 끝난 뒤 저장해 주세요.'); return false; }
    const draft = prepared || changeDraft(); if (!draft) return false;
    const { trip, original, next } = draft;
    if (trip.id !== State.activeTripId || trip.id !== state.tripId) { feedback('여행이 변경되었습니다. 원래 여행에서 다시 열어 주세요.'); return false; }
    try { await TripRepository.saveAll(next, { bumpTripId: trip.id }); } catch (error) {
      const reason = ['STORAGE_CONFLICT', 'REVISION_CONFLICT', 'READ_ONLY_TRIP'].includes(error?.code) ? error.message : error?.name === 'QuotaExceededError' ? '기기의 앱 저장 공간이 부족합니다.' : '기기 저장소에 쓰지 못했습니다. 브라우저의 저장소 권한과 여유 공간을 확인해 주세요.';
      feedback(`${reason} 입력과 사진은 이 창에 남아 있습니다. 초안 파일을 보관한 뒤 다시 시도할 수 있습니다.`);
      const draftButton = $('exp-draft-download-btn'); if (draftButton) draftButton.hidden = false;
      return false;
    }
    state.saving = false;
    closeModal('modal-expense', true);
    // 저장 결과와 화면 갱신 결과를 분리한다. 숨은 전체 일정·평생 통계는 이 저장에서 다시 만들지 않는다.
    let refreshed = true;
    try { SulsulTravel.ExpensesTab.render(); } catch (error) { refreshed = false; console.warn('[지출 저장 후 화면 갱신]', error); }
    showToast(refreshed ? (original ? '지출·수입 내역을 수정했습니다.' : '지출·수입 내역을 저장했습니다.') : '내역은 저장했습니다. 지출 화면을 다시 열어 확인해 주세요.');
    return true;
  }

  async function requestSave() {
    if (state.savePending) return false;
    if (state.photosLoading) { feedback('사진 준비가 끝난 뒤 저장해 주세요.'); return false; }
    const session = state.sessionId; if (!session) return false;
    const button = $('exp-form-submit-btn'), modal = $('modal-expense');
    state.saving = true; state.savePending = session; button.disabled = true; button.textContent = '저장 중…'; modal.setAttribute('aria-busy', 'true'); feedback('사진과 내역을 기기에 저장하고 있습니다…');
    try {
      await new Promise(resolve => { let done = false; const finish = () => { if (!done) { done = true; resolve(); } }; requestAnimationFrame(() => setTimeout(finish, 0)); setTimeout(finish, 100); });
      if (state.sessionId !== session) return false;
      const draft = changeDraft(); if (!draft) return false;
      const trips = State.trips, revision = draft.trip.revision, before = snapshot();
      let next = draft.next;
      const photoRepository = SulsulTravel.expensePhotoRepository;
      if (photoRepository) {
        try { next = await photoRepository.prepare(next, { tripId: draft.trip.id }); }
        catch (error) { console.warn('[지출 사진 보관본 준비]', error?.message || error); }
      }
      if (state.sessionId !== session) return false;
      if (State.activeTripId !== draft.trip.id || State.trips !== trips || getActiveTrip()?.revision !== revision) { feedback('저장 중 여행이 변경되었습니다. 입력과 사진은 유지되니 최신 여행을 확인한 뒤 다시 저장해 주세요.'); return false; }
      if (snapshot() !== before) { feedback('저장 중 입력 내용이 변경되었습니다. 현재 입력과 사진을 확인한 뒤 다시 저장해 주세요.'); return false; }
      return await saveExpenseRecord({ fromQueue: true, prepared: { ...draft, next } });
    } catch (error) {
      console.warn('[지출 저장 준비]', error?.message || error);
      if (state.sessionId === session) { feedback('저장 준비를 마치지 못했습니다. 입력과 사진은 유지됩니다. 초안 파일을 보관하거나 다시 저장해 주세요.'); const draftButton = $('exp-draft-download-btn'); if (draftButton) draftButton.hidden = false; }
      return false;
    } finally {
      if (state.sessionId === session) { state.saving = false; state.savePending = null; button.disabled = false; button.textContent = state.edit ? '수정 저장' : state.type === 'income' ? '수입 저장' : '지출 저장'; modal.removeAttribute('aria-busy'); }
    }
  }

  function downloadDraft() {
    if (!state.sessionId) return false;
    if (state.photosLoading) { feedback('사진 준비가 끝난 뒤 초안 파일을 보관해 주세요.'); return false; }
    try {
      const value = key => $('exp-form-' + key)?.value || '';
      const trip = State.trips.find(item => item.id === state.tripId);
      const payload = { format: 'sulsul-expense-draft', schemaVersion: 1, exportedAt: new Date().toISOString(), trip: { id: state.tripId, title: trip?.title || '' }, expense: { id: state.edit?.id || null, title: value('title'), amount: value('amount'), curr: value('curr'), date: value('date'), time: value('time'), memo: value('memo'), paymentSource: value('payment-source'), payMethod: state.payMethod, type: state.type, cat: state.selectedCat, photos: [...state.photos], primaryPhotoIndex: state.primaryPhotoIndex || 0 } };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = `sulsul-expense-draft-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      feedback('사진과 입력 내용을 담은 초안 파일을 준비했습니다. 다운로드 폴더에서 확인해 주세요. 기존 지출에는 아직 반영되지 않았습니다.'); return true;
    } catch (_) { feedback('초안 파일을 준비하지 못했습니다. 입력과 사진은 이 창에 유지됩니다.'); return false; }
  }

  api = {
    state, snapshot, feedback, previewTrip, previewKrw,
    openAdd, openEdit, setMode, setPayMethod, setType, renderCategories, selectCategory,
    onAmountOrCurrChange, updateKrwPreview, renderCurrencyChips, selectCurrency,
    updatePaymentSources, selectPaymentSource, onPaymentSourceChange,
    uploadPhotos, compressPhoto, renderPhotos, setPrimaryPhoto, viewPhoto, closePhotoViewer, removePhoto,
    save: saveExpenseRecord, requestSave, downloadDraft
  };
  T.ExpenseEditor = api;

  const index = element => Number(element.dataset.index);
  // 앱이 꺼졌을 때 되살릴 입력(v2.8.2). 사진 문자열이 큰 snapshot() 대신 입력칸만 읽는다.
  const DRAFT_FIELDS = ['title', 'amount', 'date', 'time', 'memo'];
  T.DraftRecovery.define('expense', { modal: 'modal-expense', label: '지출·수입',
    read: () => {
      if (!state.sessionId) return null;
      const fields = Object.fromEntries(DRAFT_FIELDS.map(key => [key, $('exp-form-' + key)?.value || '']));
      if (!fields.title.trim() && !fields.amount && !fields.memo.trim()) return null;
      return { tripId: state.tripId, editId: state.edit?.id || '', fields, curr: $('exp-form-curr').value, source: $('exp-form-payment-source').value, mode: state.mode, payMethod: state.payMethod, type: state.type, cat: state.selectedCat, split: splitForm().draft(),
        photoCount: state.photos.length, text: [fields.title, fields.amount && `${fields.amount} ${$('exp-form-curr').value}`, fields.memo].filter(Boolean).join(' · ') };
    },
    restore: data => {
      const trip = State.trips.find(item => item.id === data.tripId); if (!trip) return false;
      root.openTripWorkspace(trip.id); root.switchTab('expenses');
      const index = data.editId ? (trip.expenses || []).findIndex(expense => expense.id === data.editId) : -1;
      if (index >= 0) openEdit(index); else openAdd();
      fillForm({ ...data.fields, curr: data.curr, payMethod: data.payMethod, type: data.type, cat: data.cat }, data.source);
      splitForm().restore(data.split);
      setMode(data.mode); updateKrwPreview();
      if (index >= 0) markEditing();
      return true;
    } });
  T.ModalRules.define('modal-expense', {
    busy: () => state.saving && '지출 저장을 마친 뒤 닫아 주세요.',
    dirty: () => state.saving || state.photosLoading || (state.baseline != null && api.snapshot() !== state.baseline),
    closeViewer: T.ModalRules.viewer('expense-photo-viewer', () => api.closePhotoViewer()),
    onClosed: () => { state.sessionId = null; }
  });

  T.UiActions.define('expense', {
    mode: element => api.setMode(element.dataset.mode),
    payMethod: element => api.setPayMethod(element.dataset.method),
    type: element => api.setType(element.dataset.type),
    category: element => api.selectCategory(element.dataset.cat),
    currency: element => api.selectCurrency(element.dataset.curr),
    amountOrCurr: () => api.onAmountOrCurrChange(),
    paymentSource: element => api.selectPaymentSource(element.dataset.source),
    paymentSourceChange: () => { state.sourcePicked = true; api.onPaymentSourceChange(); },
    photoFiles: (element, event) => api.uploadPhotos(event),
    pickPhotos: () => $('exp-photo-file-input')?.click(),
    viewPhoto: element => api.viewPhoto(index(element)),
    primaryPhoto: element => api.setPrimaryPhoto(index(element)),
    removePhoto: (element, event) => api.removePhoto(index(element), event),
    closePhoto: () => api.closePhotoViewer(),
    downloadDraft: () => api.downloadDraft(),
    save: () => api.requestSave()
  });
})(typeof window !== 'undefined' ? window : globalThis);
