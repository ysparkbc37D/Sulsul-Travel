/* 초기 자산·예산 창과 통화 선택 창 (v2.1.2, 계획 4단계 세 번째 화면 분리의 2차).
 * index.html 인라인 스크립트의 [11.2] 초기 자산 및 총 예산 관리 창과 [11.3] 전세계 통화 선택 창을 옮겼다.
 * 공용 환율 계산(CURRENCY_INFO·getCurrencyRate·getCurrencySymbol·calculateTripWallets)과 셸 함수(getActiveTrip·commitTrip·
 * renderActiveTripWorkspace·openModal·closeModal·showToast·showConfirmDelete·escapeHtml), 지출 입력창(SulsulTravel.ExpenseEditor)은 부를 때 찾는다.
 * 초기 자산 창은 저장 전까지 여행 자료를 바꾸지 않는다. 입력과 통화 목록은 이 파일의 초안(draft)에만 두고, 저장할 때 commitTrip으로 한 번에 쓴다.
 * 예산과 가진 돈은 다르다(v3.0.3). 가진 돈을 적지 않은 외화 여행(CurrencyWallets.budgetInWon)은 창을 열면 예산 칸부터 보이고, 가진 돈을 비워 둔 채 예산만 고칠 수 있다.
 * v3.0.2까지 만든 여행은 예산이 외화 현금으로 적혀 있다. 지갑 아래에 알리고, 원화로 옮길지 사용자가 고른다(renderFundsNote).
 * 동작은 data-on-click·data-on-change·data-on-input="budget.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const NO_DECIMALS = ['KRW', 'JPY', 'VND', 'CLP'];
  const REGIONS = ['ALL', 'ASIA', 'EUROPE', 'AMERICAS', 'OCEANIA', 'MEA'];
  const info = curr => CURRENCY_INFO[curr] || { name: curr, flag: '', symbol: curr, rate: 1 };
  const isOpen = id => { const modal = document.getElementById(id); return !!modal && !modal.classList.contains('sheet-closed'); };
  const hasDecimals = curr => !NO_DECIMALS.includes(curr);
  const money = (value, decimals) => value.toLocaleString(undefined, { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 });

  // ---- 초기 자산·예산 창 ----
  // 창을 연 여행과 기준 통화, 통화 목록, 통화별 입력값. 저장하기 전에는 여행 자료에 쓰지 않는다.
  let draft = null;

  function storedBalance(trip, curr, base) {
    if (trip.initialBalances && trip.initialBalances[curr] != null) return Number(trip.initialBalances[curr]) || 0;
    return curr === base && !T.CurrencyWallets.budgetInWon(trip) ? (Number(trip.budget) || 0) : 0;
  }
  const budgetInput = () => document.getElementById('init-funds-custom-budget');
  const typedBudget = () => String(budgetInput()?.value || '').replace(/,/g, '').trim();
  const budgetText = (value, curr) => Number(value.toFixed(hasDecimals(curr) ? 2 : 0)).toLocaleString();

  // 다시 그리기 전에 입력칸의 값을 초안으로 옮긴다. 기준 통화를 바꾸거나 통화를 더하고 빼도 입력한 금액이 남는다.
  function captureInputs() {
    if (!draft) return;
    for (const curr of draft.currencies) {
      const input = document.getElementById(`init-fund-input-${curr}`);
      if (input) draft.balances[curr] = parseFloat(input.value) || 0;
    }
  }

  function openInitialFunds() {
    const trip = getActiveTrip();
    if (!trip) return;
    const base = (trip.currency && CURRENCY_INFO[trip.currency]) ? trip.currency : 'KRW';
    let currencies = (Array.isArray(trip.activeCurrencies) && trip.activeCurrencies.length > 0)
      ? trip.activeCurrencies.filter(c => CURRENCY_INFO[c])
      : calculateTripWallets(trip).activeCurrencies.slice();
    currencies = [...new Set(currencies)];
    if (!currencies.includes(base)) currencies.unshift(base);
    const balances = {};
    for (const curr of currencies) balances[curr] = storedBalance(trip, curr, base);
    const planned = T.CurrencyWallets.budgetInWon(trip);
    draft = { tripId: trip.id, base, currencies, balances, syncBudget: !planned, planned };

    const chkSync = document.getElementById('chk-sync-initial-budget');
    if (chkSync) chkSync.checked = draft.syncBudget;
    document.getElementById('init-funds-custom-budget-row')?.classList.toggle('hidden', draft.syncBudget);
    document.getElementById('init-funds-note').hidden = !planned;
    if (budgetInput()) budgetInput().value = planned ? budgetText(Number(trip.budget), base) : '';
    renderInitialFunds();
    openModal('modal-initial-funds');
  }

  function setBase(curr) {
    if (!draft || !curr || !CURRENCY_INFO[curr]) return;
    captureInputs();
    // 직접 적은 예산도 새 기준 통화로 바꾼다. ¥100,000이 ₩100,000이 되지 않게 한다(v3.0.3).
    const typed = Number(typedBudget()), rate = getCurrencyRate(curr);
    if (!draft.syncBudget && typed > 0 && rate > 0) budgetInput().value = budgetText(typed * getCurrencyRate(draft.base) / rate, curr);
    draft.base = curr;
    renderInitialFunds();
    showToast(`기준 통화가 [${curr}] (${info(curr).name})로 지정되었습니다.`, { mark: 'crown' });
  }

  function removeCurrency(curr) {
    if (!draft) return;
    if (curr === draft.base) {
      showToast('기준 통화는 삭제할 수 없습니다. 다른 통화를 기준 통화로 먼저 지정해 주세요.', { mark: 'alert' });
      return;
    }
    if (draft.currencies.length <= 1) {
      showToast('최소 1개 이상의 통화가 필요합니다.', { mark: 'alert' });
      return;
    }
    const trip = getActiveTrip();
    const used = !!trip && ((trip.expenses || []).some(e => e.curr === curr || e.walletCurr === curr) ||
      (trip.exchanges || []).some(x => x.fromCurr === curr || x.toCurr === curr));
    const desc = used
      ? `[${curr}] 통화로 기록된 지출 또는 환전 거래 내역이 존재합니다.\n목록에서 삭제해도 기존 지출 기록은 보존되지만, 지갑 잔액 관리가 해제됩니다.\n정말 삭제하시겠습니까?`
      : '해당 통화를 예산 및 초기 자산 목록에서 삭제하시겠습니까?\n(실수로 누르셨다면 취소를 선택하세요)';
    const session = draft;
    showConfirmDelete('통화 삭제 확인', `${info(curr).flag} ${curr} (${info(curr).name})`, desc, () => {
      if (draft !== session) return;
      captureInputs();
      draft.currencies = draft.currencies.filter(c => c !== curr);
      delete draft.balances[curr];
      renderInitialFunds();
      showToast(`[${curr}] 통화가 목록에서 삭제되었습니다. 저장을 눌러야 반영됩니다.`, { mark: 'trash' });
    });
  }

  function toggleSyncBudget() {
    if (!draft) return;
    draft.syncBudget = document.getElementById('chk-sync-initial-budget')?.checked ?? true;
    const customRow = document.getElementById('init-funds-custom-budget-row');
    if (customRow) {
      customRow.classList.toggle('hidden', draft.syncBudget);
      const customBudget = document.getElementById('init-funds-custom-budget');
      if (!draft.syncBudget && customBudget && !customBudget.value) customBudget.value = (Number(getActiveTrip()?.budget) || 0).toLocaleString();
    }
    updatePreview();
  }

  function cardHtml(curr, base, baseSymbol) {
    const meta = info(curr), isBase = curr === base, value = draft.balances[curr] || 0;
    const codeHtml = escapeHtml(curr);
    const rate = isBase ? '지갑과 예산의 기준' : curr === 'KRW' ? '환전하지 않은 원화' : `1 ${curr} ≈ ₩${getCurrencyRate(curr).toLocaleString()}`;
    return `
      <div class="ui-card fund-card${isBase ? ' is-base' : ''}">
        <div class="fund-head">
          <span class="rate-flag" aria-hidden="true">${T.TravelSpirit.emblemHtml(meta.flag, 'globe')}</span>
          <div class="ui-row-main"><strong>${codeHtml} <span class="rate-from">${escapeHtml(meta.name)}</span></strong><small>${escapeHtml(rate)}</small></div>
          ${isBase ? '' : `<button type="button" class="ui-icon-btn" data-on-click="budget.removeCurrency" data-curr="${codeHtml}" aria-label="${codeHtml} 통화 삭제">${iconHtml('trash')}</button>`}
        </div>
        <div class="fund-in">
          <input type="number" step="any" min="0" inputmode="decimal" id="init-fund-input-${codeHtml}" class="ui-field" value="${Number(value) || ''}" placeholder="0" data-on-input="budget.preview" aria-label="${codeHtml} 초기 자산">
          <span aria-hidden="true">${codeHtml}</span>
        </div>
        <div class="fund-foot">
          <label class="init-fund-base"><input type="radio" name="modal-base-currency-radio" value="${codeHtml}" ${isBase ? 'checked' : ''} data-on-change="budget.base" data-curr="${codeHtml}" aria-label="${codeHtml} 기준 통화로 지정"><span>${isBase ? '기준 통화' : '기준통화 설정'}</span></label>
          <strong id="init-fund-subtotal-${codeHtml}" class="fund-sub">${escapeHtml(baseSymbol)}0</strong>
        </div>
      </div>`;
  }

  function renderInitialFunds() {
    if (!draft) return;
    const container = document.getElementById('initial-funds-list');
    if (!container) return;
    const base = draft.base, baseSymbol = getCurrencySymbol(base);
    const label = document.getElementById('init-funds-base-curr-label');
    if (label) label.textContent = `준비한 돈을 모두 ${base}로`;
    const symbol = document.getElementById('init-funds-custom-budget-symbol');
    if (symbol) symbol.textContent = `총 예산 (${baseSymbol})`;
    container.innerHTML = draft.currencies.map(curr => cardHtml(curr, base, baseSymbol)).join('');
    updatePreview();
  }

  // 입력칸 값으로 통화별 환산 소계와 총액을 다시 쓴다. 금액은 숫자로만 만들어 글자로 넣는다.
  function totals() {
    const base = draft.base, baseRate = getCurrencyRate(base);
    let totalKrw = 0;
    const rows = draft.currencies.map(curr => {
      const input = document.getElementById(`init-fund-input-${curr}`);
      const value = Math.max(0, input ? parseFloat(input.value) || 0 : (draft.balances[curr] || 0));
      const krw = value * getCurrencyRate(curr);
      totalKrw += krw;
      return { curr, value, krw, inBase: baseRate > 0 ? krw / baseRate : 0 };
    });
    const totalBase = base === 'KRW' ? totalKrw : (baseRate > 0 ? totalKrw / baseRate : 0);
    return { rows, totalKrw, totalBase };
  }

  function updatePreview() {
    if (!draft) return;
    const base = draft.base, baseSymbol = getCurrencySymbol(base), decimals = hasDecimals(base);
    const { rows, totalKrw, totalBase } = totals();
    for (const row of rows) {
      const subtotal = document.getElementById(`init-fund-subtotal-${row.curr}`);
      if (!subtotal) continue;
      if (base === 'KRW') subtotal.textContent = `₩${Math.round(row.krw).toLocaleString()}`;
      else subtotal.innerHTML = `${escapeHtml(baseSymbol)}${escapeHtml(money(row.inBase, decimals))} <small>≈ ₩${escapeHtml(Math.round(row.krw).toLocaleString())}</small>`;
    }
    const total = document.getElementById('init-funds-total-krw-preview');
    if (total) {
      if (base === 'KRW') total.textContent = `₩${Math.round(totalKrw).toLocaleString()}`;
      else total.innerHTML = `${escapeHtml(baseSymbol)}${escapeHtml(money(totalBase, decimals))} <small>≈ ₩${escapeHtml(Math.round(totalKrw).toLocaleString())}</small>`;
    }
    if (draft.syncBudget) {
      const customBudget = document.getElementById('init-funds-custom-budget');
      if (customBudget) customBudget.value = decimals ? totalBase.toFixed(2) : Math.round(totalBase).toLocaleString();
    }
  }

  async function saveInitialFunds() {
    if (!draft) return false;
    const trip = getActiveTrip();
    if (!trip || trip.id !== draft.tripId) {
      showToast('창을 연 뒤 여행이 바뀌었습니다. 초기 자산 창을 다시 열어 주세요.', { mark: 'alert' });
      return false;
    }
    captureInputs();
    const base = draft.base, decimals = hasDecimals(base), baseSymbol = getCurrencySymbol(base);
    const { rows, totalBase } = totals();
    const balances = {};
    for (const row of rows) balances[row.curr] = row.value;
    const round = value => decimals ? parseFloat(value.toFixed(2)) : Math.round(value);
    // 가진 돈은 비워 두고 예산만 고쳤다.
    const onlyBudget = draft.planned && !rows.some(row => row.value > 0);
    const text = draft.syncBudget ? '' : typedBudget(), custom = Number(text || 0);
    const problem = rows.map(row => row.value > 0 && T.CurrencyWallets.amountProblem(Math.ceil(row.value), row.curr, getCurrencyRate)).find(Boolean)
      || (custom === 0 ? '' : T.CurrencyWallets.amountProblem(custom, base, getCurrencyRate));
    if (problem) { showToast(problem, { mark: 'alert' }); return false; }
    let budget = null;
    if (draft.syncBudget) budget = round(totalBase);
    else if (custom > 0) budget = round(custom);
    else if (onlyBudget) budget = 0;
    else if (totalBase > 0) budget = round(totalBase);
    const currencies = draft.currencies.slice();
    // 입력값을 먼저 읽고, 저장은 commitTrip에 한 번만 맡긴다. 실패하면 창과 입력이 그대로 남는다.
    const saved = await commitTrip(trip.id, target => {
      target.currency = base;
      target.activeCurrencies = currencies;
      const next = {};
      for (const curr of currencies) next[curr] = balances[curr];
      target.initialBalances = onlyBudget ? {} : next;
      // 가진 돈을 직접 적었으면 예산을 현금으로 센 것인지 다시 묻지 않는다.
      if (onlyBudget || base === 'KRW') delete target.fundsConfirmed; else target.fundsConfirmed = true;
      if (budget != null) target.budget = budget;
    });
    if (!saved) return false;
    draft = null;
    renderActiveTripWorkspace();
    closeModal('modal-initial-funds', true);
    showToast(`기준 통화 [${base}] 및 초기 자산·총 예산(${baseSymbol}${(Number(getActiveTrip()?.budget) || 0).toLocaleString()})이 성공적으로 저장되었습니다!`, { mark: 'purse' });
    return true;
  }

  // ---- 예산이 외화 현금으로 적힌 여행(v3.0.2까지 만든 것) ----
  // 정말 환전해 둔 돈일 수도 있어 저절로 고치지 않는다. 무엇이 달라지는지 보이고 고르게 한다.
  function renderFundsNote(trip) {
    const box = document.getElementById('exp-funds-note');
    if (!box) return;
    const found = T.TripAdapter.resolveTripStage(trip) === 'completed' ? null : T.CurrencyWallets.budgetAsCash(trip);
    box.hidden = !found;
    box.innerHTML = !found ? '' : `
      <p class="panel-note"><strong>예산(${escapeHtml(T.CurrencyWallets.formatAmount(found.budget, found.base))})을 이미 환전해 ${escapeHtml(found.base)} 지갑에 넣어 둔 돈으로 세고 있어요.</strong> 아직 환전하지 않았으면 원화로 옮기세요.${found.cardSpends ? ` 카드로 쓴 ${Number(found.cardSpends)}건도 원화에서 뺍니다.` : ''} 예산과 적어 둔 지출은 그대로입니다.</p>
      <div class="panel-actions"><button type="button" class="companion-button" data-on-click="budget.fundsToWon">${iconHtml('swap')} 원화로 옮기기</button><button type="button" class="companion-button" data-on-click="budget.keepFunds">환전한 돈이 맞아요</button></div>`;
  }
  async function moveFundsToWon() {
    const trip = getActiveTrip();
    if (!trip || !T.CurrencyWallets.budgetAsCash(trip)) return false;
    let before = null;
    const refresh = () => T.ExpensesTab.render();
    if (!await commitTrip(trip.id, target => { before = T.CurrencyWallets.moveBudgetToWon(target); })) return false;
    refresh();
    T.UndoDelete.offer({ message: '예산을 원화 지갑으로 옮겼습니다.', restore: async () => {
      const back = await commitTrip(trip.id, target => { T.CurrencyWallets.moveBudgetBack(target, before); });
      if (back) refresh();
      return back;
    } });
    return true;
  }
  async function keepFunds() {
    const trip = getActiveTrip();
    if (!trip || !await commitTrip(trip.id, target => { target.fundsConfirmed = true; })) return false;
    T.ExpensesTab.render();
    showToast('환전한 돈으로 계속 셉니다. ‘초기 현금·예산 설정’에서 바꿀 수 있습니다.', { mark: 'check' });
    return true;
  }

  // ---- 통화 선택 창 ----
  let region = 'ALL';

  function syncRegionButtons() {
    document.querySelectorAll('#add-curr-region-filters [data-region]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.region === region)));
  }

  function syncClearButton() {
    const query = (document.getElementById('add-curr-search-input')?.value || '').trim();
    document.getElementById('btn-clear-add-curr-search')?.classList.toggle('hidden', !query);
  }

  function openAddCurrency() {
    const trip = getActiveTrip();
    if (!trip) return;
    region = 'ALL';
    const search = document.getElementById('add-curr-search-input');
    if (search) search.value = '';
    syncClearButton();
    syncRegionButtons();
    renderCurrencyGrid();
    openModal('modal-add-currency');
    if (search) setTimeout(() => search.focus(), 150);
  }

  function setRegion(next) {
    region = REGIONS.includes(next) ? next : 'ALL';
    syncRegionButtons();
    renderCurrencyGrid();
  }

  function search() {
    syncClearButton();
    renderCurrencyGrid();
  }

  function clearSearch() {
    const input = document.getElementById('add-curr-search-input');
    if (input) input.value = '';
    syncClearButton();
    renderCurrencyGrid();
    input?.focus();
  }

  function renderCurrencyGrid() {
    const trip = getActiveTrip();
    const container = document.getElementById('add-currency-grid');
    if (!trip || !container) return;
    const query = (document.getElementById('add-curr-search-input')?.value || '').trim().toLowerCase();
    const active = new Set(calculateTripWallets(trip).activeCurrencies);
    const codes = Object.keys(CURRENCY_INFO).filter(code => {
      const meta = CURRENCY_INFO[code];
      if (code === 'KRW' || !meta) return false;
      if (region !== 'ALL' && meta.region !== region) return false;
      if (!query) return true;
      return [code, meta.name, meta.country || ''].some(text => text.toLowerCase().includes(query));
    });
    if (!codes.length) {
      container.innerHTML = '<p class="ui-none">일치하는 통화가 없습니다. 나라 이름이나 통화 코드로 찾아 보세요.</p>';
      return;
    }
    container.innerHTML = codes.map(code => {
      const meta = CURRENCY_INFO[code], used = active.has(code), codeHtml = escapeHtml(code);
      return `
        <button type="button" class="ui-row add-curr-item" data-on-click="budget.pickCurrency" data-curr="${codeHtml}" aria-label="${codeHtml} ${escapeHtml(meta.name)} ${used ? '사용 중' : '추가'}">
          <span class="rate-flag" aria-hidden="true">${T.TravelSpirit.emblemHtml(meta.flag, 'globe')}</span>
          <span class="ui-row-main"><strong>${codeHtml} <span class="rate-from">${escapeHtml(meta.name)}</span></strong><small>${escapeHtml(meta.country || '')}</small></span>
          <span class="ui-row-side">${used ? `<b>사용 중</b>` : `₩${escapeHtml(getCurrencyRate(code).toLocaleString())} ${iconHtml('plus')}`}</span>
        </button>`;
    }).join('');
  }

  async function addCurrency(code) {
    const trip = getActiveTrip();
    if (!trip || !CURRENCY_INFO[code]) return false;
    if ((Array.isArray(trip.activeCurrencies) ? trip.activeCurrencies : ['KRW']).includes(code)) {
      showToast(`이미 활성화되어 있는 통화입니다: ${code}`, { mark: 'info' });
      return false;
    }
    const added = await commitTrip(trip.id, target => {
      if (!Array.isArray(target.activeCurrencies)) target.activeCurrencies = ['KRW'];
      if (!target.activeCurrencies.includes(code)) target.activeCurrencies.push(code);
      if (!target.initialBalances) target.initialBalances = {};
      if (target.initialBalances[code] == null) target.initialBalances[code] = 0;
    });
    if (!added) return false;
    renderActiveTripWorkspace();
    closeModal('modal-add-currency', true);
    showToast(`${info(code).flag} [${code}] ${info(code).name} 지갑이 추가되었습니다!`, { mark: 'check' });
    // 초기 자산 창이 열려 있으면 입력값을 지킨 채 새 통화 칸을 더한다.
    if (draft && draft.tripId === trip.id && isOpen('modal-initial-funds')) {
      captureInputs();
      if (!draft.currencies.includes(code)) draft.currencies.push(code);
      if (draft.balances[code] == null) draft.balances[code] = 0;
      renderInitialFunds();
    }
    // 지출 입력창이 열려 있으면 새 통화를 바로 고른다.
    if (isOpen('modal-expense')) T.ExpenseEditor?.selectCurrency(code);
    return true;
  }

  const api = Object.freeze({
    openInitialFunds, setBase, removeCurrency, toggleSyncBudget, renderInitialFunds, updatePreview, saveInitialFunds,
    openAddCurrency, setRegion, search, clearSearch, renderCurrencyGrid, addCurrency, renderFundsNote
  });
  T.BudgetUI = api;

  const curr = element => element.dataset.curr;
  T.UiActions.define('budget', {
    initialFunds: () => api.openInitialFunds(),
    base: element => api.setBase(curr(element)),
    removeCurrency: element => api.removeCurrency(curr(element)),
    syncBudget: () => api.toggleSyncBudget(),
    preview: () => api.updatePreview(),
    save: () => api.saveInitialFunds(),
    fundsToWon: () => moveFundsToWon(),
    keepFunds: () => keepFunds(),
    addCurrency: () => api.openAddCurrency(),
    region: element => api.setRegion(element.dataset.region),
    search: () => api.search(),
    clearSearch: () => api.clearSearch(),
    pickCurrency: element => api.addCurrency(curr(element))
  });
})(typeof window !== 'undefined' ? window : globalThis);
