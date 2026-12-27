/* 가계부 탭 본문 (v2.1.1, 계획 4단계 세 번째 화면 분리의 1차).
 * index.html 인라인 스크립트 [5]의 화면 부분(지갑 보드, 빠른 환율 계산기, 지출·환전 목록과 보기 전환, 환전 기록 삭제)을 옮겼다.
 * 공용 환율 계산(CURRENCY_INFO·getCurrencyRate·calculateTripWallets)은 오늘 화면·지출 편집기도 쓰므로 셸에 남는다.
 * 셸·다른 화면의 함수(getActiveTrip·commitTripCommand·renderActiveTripWorkspace·showConfirmDelete·showToast·escapeHtml,
 * requestDeleteExpense, 지출 입력창 SulsulTravel.ExpenseEditor, 영수증 판독 SulsulTravel.ReceiptScan)는 부를 때 찾는다.
 * 환전 창과 환율 관리는 exchange-ui.js(SulsulTravel.ExchangeUI), 초기 자산·통화 선택 창은 budget-ui.js(SulsulTravel.BudgetUI),
 * 사용내역 통계는 expense-analytics.js(SulsulTravel.ExpenseAnalytics)다.
 * 여행 자료 값(통화 코드·날짜·메모·이름)은 모두 escapeHtml로 넣는다. 옮기기 전에는 일부가 그대로 들어갔다(공유 사본 자료도 여기에 그려진다).
 * SulsulTravel.ExpensesTab은 얼리지 않는다. 검사가 render를 바꿔 '저장 뒤 화면 오류'를 재현하므로 안에서 다시 그릴 때도 api.render()를 부른다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const api = {};
  const NO_DECIMALS = ['KRW', 'JPY', 'VND', 'CLP'];
  const money = (value, curr) => (Number(value) || 0).toLocaleString(undefined, { minimumFractionDigits: NO_DECIMALS.includes(curr) ? 0 : 2, maximumFractionDigits: 2 });
  const info = curr => CURRENCY_INFO[curr] || {};

  // 예산도 넣은 돈도 없는 여행(v2.8.8). 남은 돈을 셀 수 없으므로 쓴 돈을 보인다. v2.8.7까지는 정하지 않은 예산을 850만 원으로 보였다.
  const isUnfunded = (trip, walletData) => !(Number(trip.budget) > 0) && Object.values(walletData.wallets).every(w => !w.initial && !w.income && !w.exchangedIn && !w.exchangedOut);

  /* 지갑 한 줄: 통화 · 잔액, 그 아래 환율 · 원화 값. 외화는 오른쪽 끝에서 바로 환전한다(v3.0.1).
   * 넣은 돈을 모르는 지갑은 남은 돈 대신 쓴 돈을 보인다: 예산이 없는 여행(unfunded)과 환전을 적지 않은 외화(w.unfunded, v3.0.3). */
  function walletCardHtml(walletData, curr, unfunded) {
    const w = walletData.wallets[curr];
    if (!w) return '';
    const foreign = curr !== 'KRW', unknown = unfunded || (w.unfunded && w.spent > 0), negative = !unknown && w.balance < 0, codeHtml = escapeHtml(curr);
    const rate = getCurrencyRate(curr), shown = unknown ? w.spent : w.balance;
    const krwHtml = escapeHtml(T.CurrencyWallets.formatAmount(unknown ? w.spent * rate : w.krwValue, 'KRW'));
    const askHtml = foreign && !w.exchangedIn && !w.initial && (negative || (w.unfunded && w.spent > 0)) ? ' · 환전을 적으면 남은 현금이 보여요' : '';
    const rateHtml = foreign ? `1 ${codeHtml} = ₩${rate.toLocaleString()}${askHtml}` : '';
    const wonNoteHtml = !w.fromBudget ? '원화 자금' : negative ? '예산을 넘은 돈' : '예산에서 남은 돈';
    const incomeHtml = w.income > 0 ? `<b>수입 +${escapeHtml(w.symbol)}${(w.income || 0).toLocaleString()}</b>` : '';
    const exchangeHtml = foreign ? `<button type="button" class="panel-link" data-on-click="expenses.exchangeFor" data-curr="${codeHtml}" title="${codeHtml} 환전하기">${iconHtml('swap')} 환전</button>` : '';
    return `
      <div class="wallet-card" data-low="${Number(negative)}">
        <p class="wallet-name"><strong>${T.TravelSpirit.emblemHtml(w.flag, 'globe')} ${escapeHtml(w.curr)}</strong> <span>${escapeHtml(String(w.name || '').split(' ')[0])}</span></p>
        <p class="wallet-balance">${unknown ? '<small>쓴 돈</small> ' : ''}${shown < 0 ? '-' : ''}${escapeHtml(w.symbol)}${escapeHtml(money(Math.abs(shown), curr))}</p>
        <p class="wallet-rate">${rateHtml} ${incomeHtml}</p>
        <p class="exp-wallet-krw">${foreign ? `≈ ${krwHtml}` : wonNoteHtml}</p>
        ${exchangeHtml}
      </div>`;
  }

  function renderWalletsBoard(trip, walletData) {
    const countBadge = document.getElementById('exp-wallets-count-badge');
    const container = document.getElementById('exp-wallets-container');
    if (countBadge) countBadge.innerText = `${walletData.activeCurrencies.length}개 통화`;
    if (!container) return;
    container.innerHTML = walletData.activeCurrencies.map(curr => walletCardHtml(walletData, curr, isUnfunded(trip, walletData))).join('');
    T.BudgetUI.renderFundsNote(trip);
    const codes = foreignCodes(trip, walletData);
    showForeignTools(codes.length > 0, (trip.exchanges || []).length);
    if (codes.length) initQuickCalc(codes);
    T.BudgetPacing.renderHud(trip);
  }

  // 환율을 볼 통화. 지갑에 넣은 외화가 먼저고, 없으면 오늘 있는 나라의 통화다. 원화만 쓰는 국내 여행이면 빈 배열이다(v3.0.0).
  // v2.9.9까지는 외화가 없으면 '1 KRW = ₩1'을 보였다.
  function foreignCodes(trip, walletData) {
    const held = (walletData?.activeCurrencies || []).filter(code => code !== 'KRW');
    if (held.length) return held;
    const local = T.TripCities.stay(trip, T.TripAdapter.resolveTodayDayIndex(trip)).country?.currency;
    return local && local !== 'KRW' && CURRENCY_INFO[local] ? [local] : [];
  }
  function showForeignTools(show, exchangeCount) {
    const hide = (id, hidden) => document.getElementById(id)?.classList.toggle('hidden', hidden);
    hide('quick-currency-converter', !show);
    hide('exp-btn-exchange', !show);
    // 환전 기록을 보고 있을 때는 그 탭을 없애지 않는다. 마지막 기록을 지우면 돌아갈 자리가 사라진다.
    hide('exp-view-tab-exchanges', !show && !exchangeCount && State.activeExpenseSubTab !== 'exchanges');
  }

  // ---- 빠른 환율 계산기(지갑 보드 아래) ----
  function updateQuickCalc() {
    const input = document.getElementById('quick-calc-input');
    const currSelect = document.getElementById('quick-calc-curr');
    const resultEl = document.getElementById('quick-calc-result');
    const badgeEl = document.getElementById('quick-calc-rate-badge');
    if (!currSelect) return;
    const curr = currSelect.value || 'USD';
    const converted = T.CurrencyWallets.convert(parseFloat(input?.value) || 0, curr, State), amounts = document.getElementById('quick-calc-amounts');
    // 누를 금액은 통화에 맞춘다. 엔에 10, 동에 1,000은 쓸 일이 없는 금액이었다(v2.9.9).
    if (amounts && amounts.dataset.curr !== curr) {
      amounts.dataset.curr = curr;
      amounts.innerHTML = T.CurrencyWallets.quickAmounts(curr).map(value => `<button type="button" data-on-click="expenses.quickCalcAmount" data-amount="${Number(value)}" class="spirit-chip">${escapeHtml(T.CurrencyWallets.shortAmount(value))}</button>`).join('');
    }
    if (badgeEl) badgeEl.innerText = `1 ${curr} = ₩${converted.formattedRate}${converted.isMep ? ' (MEP)' : ''}${converted.source === 'default' ? ' · 기본 환율' : ''}`;
    if (resultEl) resultEl.innerText = `≈ ₩${converted.krw.toLocaleString()}`;
  }

  function setQuickCalcAmount(amount) {
    const input = document.getElementById('quick-calc-input');
    if (!input) return;
    input.value = amount;
    updateQuickCalc();
  }

  function initQuickCalc(targets) {
    const currSelect = document.getElementById('quick-calc-curr');
    if (!currSelect) return;
    const current = currSelect.value;
    currSelect.innerHTML = targets.map(c => `<option value="${escapeHtml(c)}" ${c === current ? 'selected' : ''}>${escapeHtml(info(c).flag || '')} ${escapeHtml(c)}</option>`).join('');
    if (!targets.includes(currSelect.value)) currSelect.value = targets[0];
    updateQuickCalc();
  }

  function openExchangeFor(curr) {
    SulsulTravel.ExchangeUI.open();
    const toSelect = document.getElementById('exch-form-to-curr');
    const fromSelect = document.getElementById('exch-form-from-curr');
    if (curr && curr !== 'KRW') {
      if (toSelect) toSelect.value = curr;
      if (fromSelect) fromSelect.value = 'KRW';
    } else if (curr === 'KRW') {
      const foreign = (getActiveTrip()?.activeCurrencies || []).find(c => c !== 'KRW');
      if (foreign && toSelect) toSelect.value = foreign;
    }
    SulsulTravel.ExchangeUI.updateRate();
  }

  function applyQuickCalcToExpense() {
    const amount = Number(document.getElementById('quick-calc-input')?.value) || 0;
    const curr = document.getElementById('quick-calc-curr')?.value || 'KRW';
    if (amount <= 0) { showToast('계산기에 금액을 먼저 입력해 주세요.'); return; }
    const editor = SulsulTravel.ExpenseEditor;
    editor.openAdd();
    const amountInput = document.getElementById('exp-form-amount');
    if (amountInput) amountInput.value = amount;
    // 통화를 고르면 원화 미리보기와 지갑 선택지가 함께 바뀐다.
    editor.selectCurrency(curr);
  }

  // ---- 지출·환전 목록 ----
  function switchView(subTab) {
    State.activeExpenseSubTab = subTab === 'exchanges' ? 'exchanges' : 'expenses';
    const exchanges = State.activeExpenseSubTab === 'exchanges';
    const expBtn = document.getElementById('exp-view-tab-expenses'), exchBtn = document.getElementById('exp-view-tab-exchanges');
    expBtn?.setAttribute('aria-pressed', String(!exchanges));
    exchBtn?.setAttribute('aria-pressed', String(exchanges));
    document.getElementById('expenses-list-container')?.classList.toggle('hidden', exchanges);
    document.getElementById('exchanges-list-container')?.classList.toggle('hidden', !exchanges);
    api.render();
  }

  // 맨 위 요약(v2.6.8): 여행 중이면 여행지 날짜로 오늘 쓴 금액, 아니면 지금까지 쓴 금액. 계산은 예산 HUD와 같은 BudgetPacing을 쓴다.
  function renderQuickSummary(trip) {
    const value = document.getElementById('exp-quick-value');
    if (!value) return;
    const pacing = T.BudgetPacing.calculate(trip), ongoing = pacing.stage === 'ongoing';
    const text = amount => T.CurrencyWallets.formatAmount(amount, pacing.base), krw = ongoing ? pacing.todaySpentKrw : pacing.totalSpentKrw;
    const parts = [];
    if (pacing.base !== 'KRW' && krw > 0) parts.push(`≈ ₩${Math.round(krw).toLocaleString()}`);
    if (pacing.budget > 0) parts.push(ongoing ? `권장 ${text(pacing.daily)}` : `예산의 ${Math.round(pacing.spent / pacing.budget * 100)}%`);
    parts.push(`내역 ${(trip.expenses || []).length}건 보기`);
    value.textContent = text(ongoing ? pacing.today : pacing.spent);
    document.getElementById('exp-quick-label').textContent = ongoing ? '오늘 쓴 금액' : '지금까지 쓴 금액';
    document.getElementById('exp-quick-sub').textContent = parts.join(' · ');
  }

  function jumpToList() {
    switchView('expenses');
    document.getElementById('exp-list-head')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // 총 예산·총 지출액·남은 자산 카드와 여행 요약 숫자. 지출을 저장·수정하면 탭과 함께 다시 그린다.
  // v2.7.2까지는 main.js가 여행 화면 전체를 그릴 때만 채워서, 지출을 저장해도 새로고침할 때까지 옛 금액이 남았다.
  function renderTotals(trip, walletData) {
    // 기준 통화로 쓴 지출은 적은 금액 그대로 더한다(v2.9.3, BudgetPacing.totals). 지갑 잔액과 더하면 예산이 된다.
    const { base: baseCurr, spent, totalSpentKrw } = T.BudgetPacing.totals(trip);
    const baseSymbol = getCurrencySymbol(baseCurr);
    const isBaseDec = (baseCurr !== 'KRW' && baseCurr !== 'JPY' && baseCurr !== 'VND' && baseCurr !== 'CLP');

    const budget = Math.max(0, Number(trip.budget) || 0);
    const totalSpentBase = isBaseDec ? Math.round(spent * 100) / 100 : Math.round(spent);

    const pct = budget ? Math.min(100, Math.round((totalSpentBase / budget) * 100)) || 0 : 0;

    const formatBase = (num) => {
      return num.toLocaleString(undefined, {
        minimumFractionDigits: isBaseDec ? 2 : 0,
        maximumFractionDigits: isBaseDec ? 2 : 0
      });
    };

    document.getElementById('stat-ws-spent').innerText = `${baseSymbol}${formatBase(totalSpentBase)}`;
    const budgetText = budget ? `${baseSymbol}${formatBase(budget)}` : '정하지 않음';
    document.getElementById('stat-ws-budget').innerText = budget ? budgetText : '예산 없음';
    document.getElementById('stat-ws-progress-bar').style.width = `${pct}%`;
    document.getElementById('stat-ws-progress-text').innerText = budget ? `${pct}%` : '';

    // 가계부 지표 바인딩
    const elBudgetLabel = document.getElementById('exp-total-budget-label');
    const elBudget = document.getElementById('exp-total-budget');
    const elSpentLabel = document.getElementById('exp-total-spent-label');
    const elSpent = document.getElementById('exp-total-spent');
    const elBalLabel = document.getElementById('exp-total-balance-label');
    const elBal = document.getElementById('exp-total-balance');

    if (elBudgetLabel) elBudgetLabel.innerText = `총 예산 (기준 ${baseCurr})`;
    if (elBudget) elBudget.innerText = budgetText;

    if (elSpentLabel) elSpentLabel.innerText = baseCurr === 'KRW' ? '현재 총 지출액 (원화)' : `현재 총 지출액 (${baseCurr} 환산)`;
    if (elSpent) {
      if (baseCurr === 'KRW') {
        elSpent.innerText = `₩${totalSpentKrw.toLocaleString()}`;
      } else {
        elSpent.innerHTML = `${escapeHtml(baseSymbol)}${escapeHtml(formatBase(totalSpentBase))} <small>(≈ ₩${totalSpentKrw.toLocaleString()})</small>`;
      }
    }

    if (elBalLabel) elBalLabel.innerText = `${walletData.wallets.KRW?.fromBudget ? '남은 예산' : '남은 총 자산'} (${baseCurr === 'KRW' ? '원화' : `${baseCurr} 환산`})`;
    if (elBal) {
      if (isUnfunded(trip, walletData)) {
        elBal.innerText = '예산을 정하면 보여요';
      } else if (baseCurr === 'KRW') {
        elBal.innerText = `₩${walletData.totalAssetKrw.toLocaleString()}`;
      } else {
        elBal.innerHTML = `${escapeHtml(baseSymbol)}${escapeHtml(formatBase(walletData.totalAssetBase))} <small>(≈ ₩${walletData.totalAssetKrw.toLocaleString()})</small>`;
      }
    }
  }

  function render() {
    const trip = getActiveTrip();
    if (!trip) return;
    renderQuickSummary(trip);
    const walletData = calculateTripWallets(trip);
    renderTotals(trip, walletData);
    renderWalletsBoard(trip, walletData);
    const expenses = trip.expenses || [];
    const expCount = expenses.filter(e => e.type !== 'income').length;
    const incCount = expenses.filter(e => e.type === 'income').length;
    const exchCount = (trip.exchanges || []).length;
    const expBadge = document.getElementById('exp-count-badge'), exchBadge = document.getElementById('exch-count-badge'), hint = document.getElementById('exp-tab-summary-hint');
    if (expBadge) expBadge.innerText = expenses.length;
    if (exchBadge) exchBadge.innerText = exchCount;
    if (hint) {
      const parts = [`지출 ${expCount}건`];
      if (incCount > 0) parts.push(`수입 ${incCount}건`);
      if (exchCount > 0) parts.push(`환전 ${exchCount}건`);
      hint.innerText = `총 ${parts.join(' · ')} (자산 실시간 정산 중)`;
    }
    if ((State.activeExpenseSubTab || 'expenses') === 'exchanges') renderExchangesList(trip);
    else renderExpensesList(trip);
    const searchBox = document.getElementById('exp-search');
    if (searchBox && State.activeExpenseSubTab === 'exchanges') searchBox.hidden = true;
  }

  const badgeHtml = (contentHtml, tone = '') => `<span class="pay-badge" data-tone="${escapeHtml(tone)}">${contentHtml}</span>`;
  const noteBadgeHtml = () => badgeHtml(`${iconHtml('pencil')} 단순 기록`);
  // 나눈 지출은 누가 냈는지 보인다. 이름은 목록을 그릴 때 한 번만 모은다(v2.8.7).
  let splitNames = new Map();
  function readSplitNames(trip) {
    splitNames = new Map(T.ExpenseSplit.people(trip).map(person => [person.id, person.id === trip.splitSelfId ? T.ExpenseSplit.SELF_NAME : person.name]));
  }
  const splitBadgeHtml = exp => T.ExpenseSplit.isShared(exp) ? `<span class="split-badge">${escapeHtml(splitNames.get(exp.paidBy) || '')} 냄 · ${Number(T.ExpenseSplit.membersOf(exp).length)}명</span>` : '';
  function paymentBadgeHtml(exp) {
    if (T.ExpenseSplit.paidByOther(getActiveTrip(), exp)) return '';
    const walletCurr = exp.walletCurr || exp.curr || 'KRW';
    const fromWon = exp.paymentSource === 'wallet_krw' || (exp.curr !== 'KRW' && exp.walletCurr === 'KRW');
    if (exp.type === 'income') {
      if (exp.paymentSource === 'none') return noteBadgeHtml();
      if (fromWon) return badgeHtml('🇰🇷 KRW 입금', 'in');
      return badgeHtml(`${T.TravelSpirit.emblemHtml(info(walletCurr).flag, 'cash')} ${escapeHtml(walletCurr)} 지갑 입금`, 'in');
    }
    // 현금인지 먼저 본다. v3.0.2까지는 원화 현금으로 낸 돈에도 '한국 카드'가 붙었다.
    if (exp.payMethod === 'cash') return badgeHtml(`${T.TravelSpirit.emblemHtml(info(walletCurr).flag, 'cash')} 현금`);
    if (fromWon) return badgeHtml(`${iconHtml('card')} 한국 카드`);
    if (exp.paymentSource === 'none') return noteBadgeHtml();
    return badgeHtml(`${T.TravelSpirit.emblemHtml(info(walletCurr).flag, 'card')} 카드`);
  }

  function expensePhotoHtml(exp) {
    const catIconHtml = T.TravelSpirit.catIconHtml(exp.cat);
    if (!Array.isArray(exp.photos) || !exp.photos.length) return `<span class="expense-entry-thumb expense-entry-default">${catIconHtml}</span>`;
    const pIdx = exp.primaryPhotoIndex >= 0 && exp.primaryPhotoIndex < exp.photos.length ? exp.primaryPhotoIndex : 0;
    return `
      <div class="expense-entry-thumb">
        <img src="${escapeHtml(SulsulTravel.TripTransfer.safePhoto(exp.photos[pIdx]))}" alt="대표사진">
        <span class="expense-entry-kind">${catIconHtml}</span>
        ${exp.photos.length > 1 ? `<span class="expense-entry-count">${Number(exp.photos.length)}장</span>` : ''}
      </div>`;
  }

  // 지출은 최근에 적은 것부터 LIST_PAGE건씩 그린다(v2.6.9). 3,000건을 한 번에 그리면 화면 요소가 5만 개가 넘어
  // 느린 휴대폰에서 탭을 여는 데 3초가 넘었다. 아래로 내리면 이어 그리고, 버튼으로도 이어 볼 수 있다.
  // 편집·삭제 뒤에 다시 그려도 보던 자리가 남도록 펼친 건수는 같은 여행에서 유지한다. data-index는 전체 목록의 순번이다.
  const LIST_PAGE = 60;
  let listShown = LIST_PAGE, listTripId = '', listBase = 'KRW', moreObserver = null;
  // 찾기(v2.7.9). 맞는 지출의 전체 순번만 골라 같은 방식으로 나눠 그린다.
  const SEARCH_FROM = 10;
  let query = '', matched = null, seenTotal = 0;

  // 지출 한 줄: 누르면 고친다. 연필 단추는 줄 전체가 하는 일과 같아 뺐다(v3.0.1).
  function expenseRowHtml(exp, expIdx) {
    const titleHtml = escapeHtml(exp.title);
    const isIncome = exp.type === 'income', foreign = exp.curr && exp.curr !== 'KRW';
    const whenHtml = escapeHtml([exp.date && T.SpotCards.date(exp.date), exp.time].filter(Boolean).join(' '));
    const typeBadgeHtml = isIncome ? badgeHtml('수입', 'in') : '';
    const memoHtml = exp.memo ? `<span class="expense-entry-memo">${iconHtml('bubble')} ${escapeHtml(exp.memo)}</span>` : '';
    // 원화로 셈하는 여행은 원화를, 외화로 셈하는 여행은 낸 금액을 크게 적는다(v3.0.3).
    const paidHtml = escapeHtml(T.CurrencyWallets.formatAmount(exp.amount, exp.curr || 'KRW')), wonHtml = `₩${(Number(exp.krw) || 0).toLocaleString()}`;
    const inWon = listBase === 'KRW' || !foreign;
    const originHtml = !foreign ? '' : `<small>${inWon ? `${escapeHtml(exp.curr)} ${(Number(exp.amount) || 0).toLocaleString()}` : `≈ ${wonHtml}`}</small>`;
    return `
      <article class="expense-entry">
        <button type="button" class="expense-entry-open" data-on-click="expenses.edit" data-index="${expIdx}" aria-label="${titleHtml} 편집 및 사진 보기">
          ${expensePhotoHtml(exp)}
          <span class="expense-entry-main">
            <span class="expense-entry-copy"><strong>${titleHtml}</strong><span class="expense-entry-badges"><small>${whenHtml}</small>${typeBadgeHtml}${splitBadgeHtml(exp)}${paymentBadgeHtml(exp)}</span>${memoHtml}</span>
            <span class="expense-entry-amount"><strong>${isIncome ? '+' : ''}${inWon ? wonHtml : paidHtml}</strong>${originHtml}</span>
          </span>
        </button>
        <button type="button" class="expense-entry-remove" data-on-click="expenses.remove" data-index="${expIdx}" aria-label="${titleHtml} 삭제">${iconHtml('trash')}</button>
      </article>`;
  }

  const expenseRowsHtml = (expenses, from, to) => matched
    ? matched.slice(from, to).map(index => expenseRowHtml(expenses[index], index)).join('')
    : expenses.slice(from, to).map((exp, offset) => expenseRowHtml(exp, from + offset)).join('');
  const listTotal = expenses => matched ? matched.length : expenses.length;

  function moreButtonHtml(total) {
    const left = total - listShown;
    return left > 0 ? `<button type="button" id="exp-list-more" class="companion-button expense-more" data-on-click="expenses.more">지출 ${Math.min(left, LIST_PAGE)}건 더 보기 · 남은 ${left.toLocaleString()}건</button>` : '';
  }

  // 버튼이 화면에 가까워지면 저절로 이어 그린다. 숨은 탭·환전 보기에서는 교차하지 않아 그리지 않는다.
  function watchMoreButton() {
    moreObserver?.disconnect();
    const button = document.getElementById('exp-list-more');
    if (!button || typeof IntersectionObserver !== 'function') return;
    moreObserver ??= new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) showMore(); }, { rootMargin: '600px 0px' });
    moreObserver.observe(button);
  }

  function showMore() {
    const button = document.getElementById('exp-list-more'), trip = getActiveTrip();
    if (!button || !trip) return;
    // 목록을 그린 뒤 다른 여행으로 바뀌었으면 새 여행의 목록을 처음부터 그린다.
    if (trip.id !== listTripId) { renderExpensesList(trip); return; }
    const expenses = trip.expenses || [], from = listShown, focused = document.activeElement === button;
    listShown += LIST_PAGE;
    button.insertAdjacentHTML('beforebegin', expenseRowsHtml(expenses, from, listShown));
    button.outerHTML = moreButtonHtml(listTotal(expenses));
    // 버튼을 눌러 펼쳤으면 새로 나온 첫 지출로 초점을 옮겨 키보드로 이어 읽게 한다.
    if (focused) document.querySelector(`#expenses-list-container .expense-entry-open[data-index="${matched ? matched[from] : from}"]`)?.focus({ preventScroll: true });
    watchMoreButton();
  }

  function search(value) {
    query = String(value || '').trim();
    listShown = LIST_PAGE;
    const trip = getActiveTrip();
    if (trip) renderExpensesList(trip);
  }
  function clearSearch() {
    const input = document.getElementById('exp-search-input');
    if (input) input.value = '';
    search('');
    input?.focus({ preventScroll: true });
  }
  // 찾는 중에 다른 여행을 열었거나, 방금 적은 지출이 검색에 가려지면 검색을 푼다. 저장한 지출이 안 보이면 저장되지 않은 줄 안다.
  function updateMatches(trip, expenses) {
    const input = document.getElementById('exp-search-input'), before = matched?.length ?? 0;
    const reset = () => { query = ''; matched = null; if (input) input.value = ''; };
    if (listTripId !== trip.id) { reset(); listShown = LIST_PAGE; seenTotal = expenses.length; }
    matched = query ? T.RecordSearch.expenseIndexes(expenses, query) : null;
    if (matched && expenses.length > seenTotal && matched.length <= before) reset();
    listTripId = trip.id; seenTotal = expenses.length;
    const box = document.getElementById('exp-search'), summary = document.getElementById('exp-search-summary');
    if (box) box.hidden = State.activeExpenseSubTab === 'exchanges' || (!query && expenses.length <= SEARCH_FROM);
    if (!summary) return;
    if (!matched) { summary.textContent = ''; return; }
    const sum = income => matched.reduce((total, index) => total + ((expenses[index].type === 'income') === income ? T.BudgetPacing.expenseIn(expenses[index], listBase) : 0), 0);
    const spent = sum(false), income = sum(true), text = value => T.CurrencyWallets.formatAmount(value, listBase);
    summary.textContent = matched.length ? [`${matched.length.toLocaleString()}건`, spent ? `지출 ${text(spent)}` : '', income ? `수입 ${text(income)}` : ''].filter(Boolean).join(' · ') : '찾은 지출이 없습니다';
  }

  function renderExpensesList(trip) {
    const container = document.getElementById('expenses-list-container');
    if (!container) return;
    const expenses = trip.expenses || [];
    listBase = T.CurrencyWallets.baseOf(trip);
    updateMatches(trip, expenses);
    readSplitNames(trip);
    if (!expenses.length) {
      container.innerHTML = `
        <div class="trip-panel panel-empty">
          <span class="panel-empty-icon">${iconHtml('receipt')}</span>
          <h4>등록된 지출 내역이 없습니다</h4>
          <p>영수증을 촬영하거나 첫 지출을 적으면 하루 권장 금액과 지갑 잔액이 함께 맞춰집니다.</p>
          <div class="panel-actions">
            <button type="button" data-on-click="expenses.add" class="companion-button">${iconHtml('plus')} 첫 지출 등록하기</button>
            <button type="button" data-on-click="expenses.receiptScan" class="companion-button">${iconHtml('camera')} 영수증 자동 스캔</button>
          </div>
        </div>`;
      return;
    }
    if (matched && !matched.length) {
      container.innerHTML = `<div class="expense-search-empty"><p>‘${escapeHtml(query)}’에 맞는 지출이 없습니다. 띄어 쓴 낱말은 모두 들어 있어야 찾습니다.</p><button type="button" class="companion-button" data-on-click="expenses.clearSearch">검색 지우기</button></div>`;
      watchMoreButton();
      return;
    }
    container.innerHTML = expenseRowsHtml(expenses, 0, listShown) + moreButtonHtml(listTotal(expenses));
    watchMoreButton();
  }

  function exchangeRateText(x) {
    if (!x.rate) return '';
    const rate = Number(x.rate).toLocaleString();
    if (x.fromCurr === 'KRW') return `적용환율 ₩${rate}/${x.toCurr}`;
    if (x.toCurr === 'KRW') return `적용환율 ₩${rate}/${x.fromCurr}`;
    return `환율 1 ${x.fromCurr} = ${rate} ${x.toCurr}`;
  }

  function renderExchangesList(trip) {
    const container = document.getElementById('exchanges-list-container');
    if (!container) return;
    const exchanges = trip.exchanges || [];
    if (!exchanges.length) {
      container.innerHTML = `
        <div class="trip-panel panel-empty">
          <span class="panel-empty-icon">${iconHtml('swap')}</span>
          <h4>등록된 환전 내역이 없습니다</h4>
          <p>원화를 외화로 바꾸거나 외화끼리 바꾼 기록을 남기면 지갑 잔액이 맞춰집니다.</p>
          <div class="panel-actions"><button type="button" data-on-click="expenses.exchange" class="companion-button">${iconHtml('plus')} 첫 환전 등록하기</button></div>
        </div>`;
      return;
    }
    container.innerHTML = exchanges.map((x, xIdx) => {
      const from = info(x.fromCurr), to = info(x.toCurr);
      const outHtml = `-${escapeHtml(from.symbol || x.fromCurr)}${(Number(x.fromAmount) || 0).toLocaleString()} ${escapeHtml(x.fromCurr)}`;
      const inHtml = `+${escapeHtml(to.symbol || x.toCurr)}${(Number(x.toAmount) || 0).toLocaleString()} ${escapeHtml(x.toCurr)}`;
      return `
        <article class="exchange-entry">
          <span class="exchange-entry-icon">${iconHtml('swap')}</span>
          <div class="expense-entry-copy">
            <strong>${T.TravelSpirit.emblemHtml(from.flag, 'globe')} ${outHtml} → ${T.TravelSpirit.emblemHtml(to.flag, 'globe')} <b>${inHtml}</b></strong>
            <small>${escapeHtml([x.date, x.memo || '환전', exchangeRateText(x)].filter(Boolean).join(' · '))}</small>
          </div>
          <button type="button" class="expense-entry-remove" data-on-click="expenses.removeExchange" data-index="${xIdx}" title="환전 기록 취소/삭제" aria-label="환전 기록 취소/삭제">${iconHtml('trash')}</button>
        </article>`;
    }).join('');
  }

  function removeExchange(exchIdx, event) {
    if (event) event.stopPropagation();
    const trip = getActiveTrip();
    if (!trip || !trip.exchanges || !trip.exchanges[exchIdx]) return;
    const exch = trip.exchanges[exchIdx];
    const expectedRevision = trip.revision;
    showConfirmDelete(
      '환전 내역을 취소하시겠습니까?',
      `${exch.fromCurr} ${Number(exch.fromAmount).toLocaleString()} ➔ ${exch.toCurr} ${Number(exch.toAmount).toLocaleString()}`,
      '환전이 취소되어 출금 통화 잔액이 복구되고 입금 통화 잔액이 차감됩니다. 지운 직후 10초 동안 되돌릴 수 있습니다.',
      async () => {
        // 확인 창을 연 뒤 여행이 바뀌었으면 다른 환전을 지우지 않도록 거절한다. 실패하면 창을 남긴다.
        let item = null, at = -1;
        const removed = await commitTripCommand({ tripId: trip.id, expectedRevision, change: target => {
          const index = (target.exchanges || []).findIndex((item, position) => exch.id ? item.id === exch.id : position === exchIdx);
          if (index >= 0) { at = index; item = target.exchanges.splice(index, 1)[0]; }
        } });
        if (!removed) return false;
        renderActiveTripWorkspace();
        if (item) SulsulTravel.TripActions.offerListItem({ tripId: trip.id, field: 'exchanges', item, index: at, message: '환전을 취소했습니다. 지갑 잔액도 되돌아갔습니다.', refresh: renderActiveTripWorkspace });
      }
    );
  }

  // 영수증 파일 고르기 버튼이 여는 숨은 입력(이 두 개만 연다)
  const RECEIPT_INPUTS = ['exp-tab-receipt-camera', 'exp-tab-receipt-file'];
  const index = element => Number(element.dataset.index);
  T.UiActions.define('expenses', {
    view: element => switchView(element.dataset.view),
    add: () => SulsulTravel.ExpenseEditor.openAdd(),
    jumpToList: () => jumpToList(),
    more: () => showMore(),
    search: element => search(element.value),
    clearSearch: () => clearSearch(),
    edit: (element, event) => SulsulTravel.ExpenseEditor.openEdit(index(element), event),
    remove: (element, event) => requestDeleteExpense(index(element), event),
    removeExchange: (element, event) => removeExchange(index(element), event),
    exchange: () => SulsulTravel.ExchangeUI.open(),
    exchangeFor: element => openExchangeFor(element.dataset.curr),
    quickCalcExchange: () => openExchangeFor(document.getElementById('quick-calc-curr')?.value),
    quickCalcInput: () => updateQuickCalc(),
    quickCalcAmount: element => setQuickCalcAmount(Number(element.dataset.amount)),
    quickCalcApply: () => applyQuickCalcToExpense(),
    refreshRates: () => SulsulTravel.ExchangeUI.refreshLiveRates(true),
    ratesManager: () => SulsulTravel.ExchangeUI.openRatesManager(),
    initialFunds: () => SulsulTravel.BudgetUI.openInitialFunds(),
    addCurrency: () => SulsulTravel.BudgetUI.openAddCurrency(),
    analytics: () => SulsulTravel.ExpenseAnalytics.open(),
    receiptScan: () => T.ReceiptScan.trigger(),
    receiptPick: element => { if (RECEIPT_INPUTS.includes(element.dataset.target)) document.getElementById(element.dataset.target)?.click(); },
    receiptFile: (element, event) => T.ReceiptScan.handleFile(event)
  });

  Object.assign(api, { render, switchView, updateQuickCalc, setQuickCalcAmount, applyQuickCalcToExpense, openExchangeFor, removeExchange });
  T.ExpensesTab = api;
})(typeof window !== 'undefined' ? window : globalThis);
