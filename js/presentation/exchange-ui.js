/* 환전 창과 환율 관리 (v2.1.1, 계획 4단계 세 번째 화면 분리의 1차).
 * index.html 인라인 스크립트의 환전 창([11.3] 뒤쪽)과 [5.1] 실시간 환율 갱신·맞춤 환율·아르헨티나 MEP 스위치를 옮겼다.
 * 공용 환율 계산(CURRENCY_INFO·getCurrencyRate·calculateTripWallets)과 셸 함수(getActiveTrip·commitTrip·renderActiveTripWorkspace·
 * openModal·closeModal·showToast·escapeHtml)는 부를 때 찾는다. 환율 상태는 State.liveRates·customRates·ratesLastUpdated·isMepEnabled 그대로다.
 * 동작은 data-on-click·data-on-change·data-on-input="exchange.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const value = id => document.getElementById(id)?.value;
  const number = id => parseFloat(value(id));
  const info = curr => CURRENCY_INFO[curr] || {};

  // ---- 환전 창 ----
  function recommendedRate(fromCurr, toCurr) {
    const fromRate = getCurrencyRate(fromCurr), toRate = getCurrencyRate(toCurr);
    if (toCurr === 'KRW') return fromRate;
    if (fromCurr === 'KRW') return toRate;
    return parseFloat((fromRate / toRate).toFixed(4));
  }

  function open() {
    const trip = getActiveTrip();
    if (!trip) return;
    const walletData = calculateTripWallets(trip);
    const fromSel = document.getElementById('exch-form-from-curr'), toSel = document.getElementById('exch-form-to-curr');
    if (!fromSel || !toSel) return;
    fromSel.innerHTML = walletData.activeCurrencies.map(c => {
      const w = walletData.wallets[c];
      const isDec = c !== 'KRW' && c !== 'JPY' && c !== 'VND';
      const balance = w ? `${w.symbol}${w.balance.toLocaleString(undefined, { minimumFractionDigits: isDec ? 2 : 0, maximumFractionDigits: 2 })}` : '0';
      return `<option value="${escapeHtml(c)}">${escapeHtml(w?.flag || '')} ${escapeHtml(c)} · 잔액 ${escapeHtml(balance)}</option>`;
    }).join('');
    toSel.innerHTML = Object.keys(CURRENCY_INFO).map(c => `<option value="${escapeHtml(c)}">${escapeHtml(info(c).flag)} ${escapeHtml(c)} · ${escapeHtml(info(c).name)}</option>`).join('');
    fromSel.value = 'KRW';
    const foreign = walletData.activeCurrencies.filter(c => c !== 'KRW');
    toSel.value = foreign.length > 0 ? foreign[0] : 'USD';
    for (const id of ['exch-form-from-amount', 'exch-form-to-amount', 'exch-form-memo']) { const input = document.getElementById(id); if (input) input.value = ''; }
    const dateInput = document.getElementById('exch-form-date');
    if (dateInput) dateInput.value = SulsulTravel.TripAdapter.localDateKey(new Date(), getActiveTrip()?.timeZone);
    updateRate();
    openModal('modal-exchange');
  }

  function updateRate() {
    const fromCurr = value('exch-form-from-curr') || 'KRW', toCurr = value('exch-form-to-curr') || 'USD';
    const rateLabel = document.getElementById('exch-form-rate-label'), rateInput = document.getElementById('exch-form-rate');
    if (rateInput) rateInput.value = recommendedRate(fromCurr, toCurr);
    if (rateLabel) {
      if (fromCurr === 'KRW') rateLabel.innerText = `적용 환율 (1 ${toCurr}에 몇 원)`;
      else if (toCurr === 'KRW') rateLabel.innerText = `적용 환율 (1 ${fromCurr}에 몇 원)`;
      else rateLabel.innerText = `적용 환율 (1 ${fromCurr}에 몇 ${toCurr})`;
    }
    fromAmountChanged();
  }

  // 같은 통화를 양쪽에 고르면 반대쪽을 원화(또는 달러)로 바꾼다.
  function currencyChanged(changedId, otherId) {
    const changed = value(changedId), other = document.getElementById(otherId);
    if (other && other.value === changed) other.value = changed === 'KRW' ? 'USD' : 'KRW';
    updateRate();
  }

  // 그 통화로 낼 수 있는 단위로 끊는다. 엔화·원화에는 소수가 없다.
  const inUnits = (amount, curr) => Number(amount.toFixed(T.CurrencyWallets.decimals(curr)));
  function fromAmountChanged() {
    const fromCurr = value('exch-form-from-curr') || 'KRW', toCurr = value('exch-form-to-curr') || 'USD';
    const fromAmt = number('exch-form-from-amount') || 0, rate = number('exch-form-rate') || 1;
    const toInput = document.getElementById('exch-form-to-amount');
    if (fromAmt > 0 && rate > 0) {
      let toAmt = fromCurr === 'KRW' ? fromAmt / rate : fromAmt * rate;
      toAmt = inUnits(toAmt, toCurr);
      if (toInput) toInput.value = toAmt;
    }
    updateSummary();
  }

  function toAmountChanged() {
    const fromCurr = value('exch-form-from-curr') || 'KRW';
    const toAmt = number('exch-form-to-amount') || 0;
    const fromInput = document.getElementById('exch-form-from-amount');
    if (toAmt > 0) {
      const rate = number('exch-form-rate') || 1;
      const fromAmt = inUnits(fromCurr === 'KRW' ? toAmt * rate : toAmt / rate, fromCurr);
      if (fromInput) fromInput.value = fromAmt;
    }
    updateSummary();
  }

  function updateSummary() {
    const fromCurr = value('exch-form-from-curr') || 'KRW', toCurr = value('exch-form-to-curr') || 'USD';
    const fromAmt = number('exch-form-from-amount') || 0, toAmt = number('exch-form-to-amount') || 0, rate = number('exch-form-rate') || 1;
    const summary = document.getElementById('exch-form-summary-text');
    if (!summary) return;
    if (fromAmt <= 0 || toAmt <= 0) {
      summary.textContent = '';
      return;
    }
    const from = info(fromCurr), to = info(toCurr);
    summary.innerHTML = `<span>${T.TravelSpirit.emblemHtml(from.flag, 'globe')} -${escapeHtml(from.symbol || fromCurr)}${escapeHtml(fromAmt.toLocaleString())} ${escapeHtml(fromCurr)}</span>
      ${iconHtml('next')}<strong>${T.TravelSpirit.emblemHtml(to.flag, 'globe')} +${escapeHtml(to.symbol || toCurr)}${escapeHtml(toAmt.toLocaleString())} ${escapeHtml(toCurr)}</strong>`;
  }

  // 저장하는 사이의 두 번째 누름은 버린다. 예전에는 빠르게 두 번 누르면 같은 환전이 두 건 들어갔다(v3.0.2).
  let saving = false;
  async function submit() {
    if (saving) return false;
    saving = true;
    try { return await save(); } finally { saving = false; }
  }
  // 고칠 칸을 붉게 두르고 알린다. 다른 창과 같은 방식이다(v3.0.3). 예전에는 브라우저의 알림 창이 떴다.
  function refuse(id, message) {
    showToast(message, { ms: 5000, mark: 'alert' });
    const field = document.getElementById(id);
    field.setAttribute('aria-invalid', 'true');
    field.addEventListener('input', () => field.removeAttribute('aria-invalid'), { once: true });
    field.focus();
    return false;
  }
  async function save() {
    document.querySelectorAll('#modal-exchange [aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'));
    const fromCurr = value('exch-form-from-curr'), toCurr = value('exch-form-to-curr');
    const fromAmt = number('exch-form-from-amount'), toAmt = number('exch-form-to-amount'), rate = number('exch-form-rate');
    const memo = value('exch-form-memo')?.trim();
    const date = value('exch-form-date') || SulsulTravel.TripAdapter.localDateKey(new Date(), getActiveTrip()?.timeZone);
    if (!fromCurr || !toCurr || fromCurr === toCurr) return refuse('exch-form-to-curr', '서로 다른 통화를 골라 주세요.');
    const outProblem = T.CurrencyWallets.amountProblem(fromAmt, fromCurr, getCurrencyRate), inProblem = T.CurrencyWallets.amountProblem(toAmt, toCurr, getCurrencyRate);
    if (outProblem) return refuse('exch-form-from-amount', outProblem);
    if (inProblem) return refuse('exch-form-to-amount', inProblem);
    const trip = getActiveTrip();
    if (!trip) return false;
    const fromWallet = calculateTripWallets(trip).wallets[fromCurr];
    if (fromWallet && fromWallet.balance < fromAmt) {
      if (!confirm(`출금 통화(${fromCurr})의 현재 보유 잔액(${fromWallet.symbol}${fromWallet.balance.toLocaleString()})보다 환전 출금액이 큽니다.\n계속 환전을 진행하시겠습니까?`)) return false;
    }
    const exchanged = await commitTrip(trip.id, target => {
      if (!Array.isArray(target.exchanges)) target.exchanges = [];
      target.exchanges.unshift({ id: 'exch_' + Date.now(), date, fromCurr, fromAmount: fromAmt, toCurr, toAmount: toAmt, rate, memo: memo || `${fromCurr} ➔ ${toCurr} 환전` });
      if (!Array.isArray(target.activeCurrencies)) target.activeCurrencies = ['KRW'];
      if (!target.activeCurrencies.includes(toCurr)) target.activeCurrencies.push(toCurr);
      if (!target.activeCurrencies.includes(fromCurr)) target.activeCurrencies.push(fromCurr);
    });
    if (!exchanged) return false;
    closeModal('modal-exchange', true);
    renderActiveTripWorkspace();
    showToast(`[환전 완료] ${fromCurr} ${fromAmt.toLocaleString()} ➔ ${toCurr} ${toAmt.toLocaleString()}`, { mark: 'swap' });
    return true;
  }

  function syncRate() {
    updateRate();
    showToast('현재 적용 중인 최신 환율을 환전 입력창에 즉시 반영했습니다.', { mark: 'repeat' });
  }

  // ---- 아르헨티나 페소의 카드 환율(R-6) ----
  // 스위치는 적어 둔 카드 환율을 쓸지만 정한다(v2.9.7). 예전에는 누를 때마다 저장된 페소 지출의 원화를 말없이 다시 계산했다.
  function toggleMep() {
    State.isMepEnabled = document.getElementById('chk-mep-rate').checked;
    renderCardRate();
    renderActiveTripWorkspace();
    return true;
  }

  const pesoSpends = trip => (Array.isArray(trip?.expenses) ? trip.expenses : []).filter(item => item?.curr === 'ARS' && Number(item.amount) > 0);
  // 저장된 페소 지출을 지금 환율로 셈하면 달라지는 정도. 5%가 안 되는 차이는 그날그날의 환율 차이로 본다.
  function pesoGap(trip) {
    const rate = getCurrencyRate('ARS'), spends = pesoSpends(trip).filter(item => item.type !== 'income');
    const before = spends.reduce((sum, item) => sum + (Number(item.krw) || 0), 0), after = spends.reduce((sum, item) => sum + Math.round(Number(item.amount) * rate), 0);
    return { count: spends.length, before, after, differs: Math.abs(after - before) > after * 0.05 };
  }

  function renderCardRate() {
    const card = document.getElementById('rates-mep-card'), detail = document.getElementById('rates-mep-detail'), trip = getActiveTrip();
    if (!card || !detail) return;
    const used = pesoSpends(trip).length || (trip?.activeCurrencies || []).includes('ARS') || trip?.currency === 'ARS' || State.customRates?.ARS_MEP != null;
    card.classList.toggle('hidden', !used);
    if (!used) return;
    const saved = State.customRates?.ARS_MEP, gap = pesoGap(trip);
    document.getElementById('chk-mep-rate').checked = State.isMepEnabled !== false;
    detail.innerHTML = `
      <label for="custom-rate-input-ARS_MEP">카드 환율 <small>1 ARS = ₩</small></label>
      <div class="sheet-row">
        <input type="number" step="any" inputmode="decimal" id="custom-rate-input-ARS_MEP" class="ui-field" value="${saved == null ? '' : Number(saved)}" placeholder="${Number(T.CurrencyWallets.getRate('ARS', { ...State, isMepEnabled: false }))}">
        <button type="button" class="ui-btn" data-on-click="exchange.saveRate" data-curr="ARS_MEP">적용</button>
        ${saved == null ? '' : '<button type="button" class="ui-btn" data-on-click="exchange.resetRate" data-curr="ARS_MEP">해제</button>'}
      </div>
      ${gap.differs ? `<p id="rates-peso-gap" class="ui-note">저장된 페소 지출 ${Number(gap.count)}건은 ₩${escapeHtml(gap.before.toLocaleString())}인데, 지금 환율로는 ₩${escapeHtml(gap.after.toLocaleString())}입니다.</p>
      <button type="button" class="ui-btn" data-on-click="exchange.recountPeso">지금 환율로 다시 계산</button>` : ''}`;
  }

  // 저장된 원화를 바꾸는 일이라 얼마에서 얼마로 바뀌는지 보이고 묻는다.
  async function recountPeso() {
    const trip = getActiveTrip(), gap = pesoGap(trip), rate = getCurrencyRate('ARS');
    if (!trip || !gap.count) return false;
    if (!confirm(`페소 지출 ${gap.count}건의 원화 금액을 지금 환율(1 ARS = ₩${rate.toLocaleString()})로 다시 계산할까요?\n₩${gap.before.toLocaleString()} → ₩${gap.after.toLocaleString()}\n페소 금액은 그대로입니다.`)) return false;
    const saved = await commitTrip(trip.id, target => { for (const item of pesoSpends(target)) item.krw = Math.round(Number(item.amount) * rate); });
    if (!saved) return false;
    renderActiveTripWorkspace();
    renderCardRate();
    showToast(`페소 지출 ${gap.count}건을 다시 계산했습니다.`);
    return true;
  }

  // ---- 환율 갱신·관리 ----
  function updateTimestamp() {
    const write = html => { for (const id of ['exp-rates-timestamp', 'rates-manager-time']) { const el = document.getElementById(id); if (el) el.innerHTML = html; } };
    if (!State.ratesLastUpdated) { write(`${iconHtml('info')} 기본 환율`); return; }
    const dt = new Date(State.ratesLastUpdated);
    const timeText = `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    const custom = State.customRates && Object.keys(State.customRates).length > 0;
    write(`${iconHtml('clock')} ${escapeHtml(timeText)} 갱신${custom ? ' (맞춤)' : ''}`);
  }

  // 환율은 하루에 한 번 바뀌는 값이라 12시간이 지나면 다시 받는다(v2.7.3). 예전에는 처음 한 번만 받고 그 뒤로는
  // '환율 갱신'을 누를 때까지 몇 달이고 옛 값을 썼다. 받지 못하면 10분 뒤에 화면을 열 때 다시 시도한다.
  const RATES_MAX_AGE = 12 * 60 * 60 * 1000, RATES_RETRY_AFTER = 10 * 60 * 1000;
  let ratesAttemptAt = 0;
  function ratesAreStale(now = Date.now()) {
    const age = now - Date.parse(State.ratesLastUpdated || '');
    return !(age >= 0 && age < RATES_MAX_AGE);
  }
  // 돈을 보여 주는 화면(오늘·지출·통계·환율기)을 열 때 부른다. 기다리지 않고, 새 값을 받으면 그 화면만 다시 그린다.
  function ensureFreshRates() {
    const now = Date.now();
    if (root.navigator?.onLine === false || !ratesAreStale(now) || now - ratesAttemptAt < RATES_RETRY_AFTER) return;
    ratesAttemptAt = now;
    void refreshLiveRates(false);
  }
  // 저절로 받은 환율로는 돈이 나오는 곳만 그린다. 여행 화면 전체를 그리면 적고 있던 일기가 사라질 수 있다.
  function redrawMoney() {
    if (State.currentView === 'hub') { T.HubView.render(); return; }
    if (State.activeTab === 'today') renderTodayTab();
    T.ExpensesTab.render();
  }

  async function refreshLiveRates(manual = false) {
    const refreshBtn = document.getElementById('btn-refresh-rates'), refreshIcon = document.getElementById('icon-refresh-rates'), refreshText = document.getElementById('text-refresh-rates');
    if (refreshIcon) refreshIcon.classList.add('is-spinning');
    if (refreshText) refreshText.innerText = '갱신 중...';
    if (refreshBtn) refreshBtn.disabled = true;
    let timeoutId = null;
    try {
      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 7000);
      const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.result !== 'success' || !data.rates || !data.rates.KRW) throw new Error('Invalid exchange rate payload');
      const usdInKrw = Number(data.rates.KRW);
      if (!State.liveRates) State.liveRates = {};
      Object.keys(CURRENCY_INFO).forEach(c => {
        if (c === 'KRW') State.liveRates[c] = 1;
        else if (c === 'USD') State.liveRates[c] = Math.round(usdInKrw * 10) / 10;
        else if (data.rates[c] && Number(data.rates[c]) > 0) {
          const cInKrw = usdInKrw / Number(data.rates[c]);
          State.liveRates[c] = cInKrw >= 100 ? Math.round(cInKrw * 10) / 10 : cInKrw >= 1 ? Math.round(cInKrw * 100) / 100 : Math.round(cInKrw * 10000) / 10000;
        }
      });
      State.ratesLastUpdated = new Date().toISOString();
      localStorage.setItem('st_live_rates', JSON.stringify(State.liveRates));
      localStorage.setItem('st_rates_last_updated', State.ratesLastUpdated);
      if (manual) renderActiveTripWorkspace(); else redrawMoney();
      T.FieldTools?.updateQuickCalcUI();
      const analyticsModal = document.getElementById('modal-analytics');
      if (analyticsModal && !analyticsModal.classList.contains('sheet-closed') && SulsulTravel.LifetimeAnalytics?.render) {
        SulsulTravel.LifetimeAnalytics.render();
      }
      const manager = document.getElementById('modal-rates-manager');
      if (manager && !manager.classList.contains('sheet-closed')) renderRatesManager();
      if (manual) showToast(`실시간 시장 환율 갱신 완료! (1 USD = ₩${(State.liveRates.USD || CURRENCY_INFO.USD.rate).toLocaleString()})`, { mark: 'check' });
    } catch (err) {
      console.warn('[Rates] Live exchange rate refresh failed:', err);
      if (manual) showToast('실시간 환율 서버 연결 실패: 기존 캐시(또는 기본 환율)를 유지합니다.', { mark: 'alert' });
    } finally {
      clearTimeout(timeoutId);
      if (refreshIcon) refreshIcon.classList.remove('is-spinning');
      if (refreshText) refreshText.innerText = '환율 갱신';
      if (refreshBtn) refreshBtn.disabled = false;
      updateTimestamp();
    }
  }

  function rateRowHtml(c) {
    const currency = info(c), codeHtml = escapeHtml(c);
    // 페소 줄은 시장 환율이다. 카드 환율은 위의 칸에서 따로 정한다.
    const appliedRate = T.CurrencyWallets.getRate(c, { ...State, isMepEnabled: false });
    const custom = State.customRates && State.customRates[c] != null;
    const live = !custom && State.liveRates && State.liveRates[c] != null;
    return `
      <div class="rate-row${custom ? ' is-custom' : ''}">
        <span class="rate-flag">${T.TravelSpirit.emblemHtml(currency.flag, 'globe')}</span>
        <div class="ui-row-main">
          <strong>${codeHtml} <span class="rate-from">${custom ? '직접 설정' : live ? '실시간' : '기본값'}</span></strong>
          <small>${escapeHtml(currency.name)}</small>
        </div>
        <div class="rate-in">
          <label><span class="rate-won">₩</span><input type="number" step="any" inputmode="decimal" id="custom-rate-input-${codeHtml}" class="ui-field" value="${Number(appliedRate)}" aria-label="${codeHtml} 환율(원)"></label>
          <button type="button" class="ui-btn" data-on-click="exchange.saveRate" data-curr="${codeHtml}">적용</button>
          ${custom ? `<button type="button" class="ui-icon-btn" data-on-click="exchange.resetRate" data-curr="${codeHtml}" aria-label="${codeHtml} 맞춤 환율 해제">${iconHtml('undo')}</button>` : ''}
        </div>
      </div>`;
  }

  function renderRatesManager() {
    const container = document.getElementById('rates-manager-list');
    if (!container) return;
    const trip = getActiveTrip();
    const active = trip && Array.isArray(trip.activeCurrencies) ? trip.activeCurrencies : ['KRW', 'USD'];
    // 원화는 셈의 기준이라 줄을 두지 않는다.
    const all = Object.keys(CURRENCY_INFO).filter(c => c !== 'KRW').sort((a, b) => a.localeCompare(b));
    const mine = all.filter(c => active.includes(c)), rest = all.filter(c => !active.includes(c));
    container.innerHTML = `${mine.length ? `<h4>이 여행에서 쓰는 통화</h4>${mine.map(rateRowHtml).join('')}` : ''}<h4>${mine.length ? '다른 통화' : '통화'}</h4>${rest.map(rateRowHtml).join('')}`;
    renderCardRate();
  }

  function openRatesManager() {
    updateTimestamp();
    renderRatesManager();
    openModal('modal-rates-manager');
  }

  // 맞춤 환율은 이 기기 설정(st_custom_rates)이다. 여행 자료가 아니므로 여행 저장 명령을 거치지 않는다.
  function saveCustomRate(curr) {
    const card = curr === 'ARS_MEP', name = card ? 'ARS 카드' : curr;
    if (!CURRENCY_INFO[curr] && !card) return false;
    const input = document.getElementById(`custom-rate-input-${curr}`);
    if (!input) return false;
    const rate = parseFloat(input.value);
    if (isNaN(rate) || rate <= 0) { showToast('0보다 큰 올바른 환율 숫자를 입력하세요.', { mark: 'alert' }); return false; }
    if (!State.customRates) State.customRates = {};
    State.customRates[curr] = rate;
    if (card) State.isMepEnabled = true;
    localStorage.setItem('st_custom_rates', JSON.stringify(State.customRates));
    renderRatesManager();
    renderActiveTripWorkspace();
    showToast(`[${name}] 환율이 ₩${rate.toLocaleString()} (사용자 맞춤)으로 설정되었습니다.`, { mark: 'check' });
    return true;
  }

  function resetCustomRate(curr) {
    if (State.customRates && State.customRates[curr] != null) {
      delete State.customRates[curr];
      localStorage.setItem('st_custom_rates', JSON.stringify(State.customRates));
    }
    renderRatesManager();
    renderActiveTripWorkspace();
    const code = curr === 'ARS_MEP' ? 'ARS' : curr;
    showToast(`[${curr === 'ARS_MEP' ? 'ARS 카드' : curr}] 맞춤 설정을 해제하고 ${State.liveRates && State.liveRates[code] ? '실시간' : '기본'} 환율로 복원했습니다.`, { mark: 'undo' });
  }

  function resetAllRates() {
    if (!confirm('모든 통화의 직접 입력 맞춤 환율을 해제하고 기본/실시간 환율로 초기화하시겠습니까?')) return false;
    State.customRates = {};
    localStorage.removeItem('st_custom_rates');
    renderRatesManager();
    renderActiveTripWorkspace();
    showToast('모든 통화의 맞춤 환율이 초기화되었습니다.', { mark: 'undo' });
    return true;
  }

  // 앱이 꺼졌을 때 되살릴 입력(v3.0.2)
  const DRAFT_FIELDS = ['from-curr', 'to-curr', 'from-amount', 'to-amount', 'rate', 'date', 'memo'];
  T.DraftRecovery.define('exchange', { modal: 'modal-exchange', label: '환전',
    read: () => {
      const fields = Object.fromEntries(DRAFT_FIELDS.map(key => [key, value('exch-form-' + key) || '']));
      if (!fields['from-amount'] && !fields['to-amount'] && !fields.memo.trim()) return null;
      return { tripId: getActiveTrip()?.id || '', fields, text: [`${fields['from-amount']} ${fields['from-curr']} → ${fields['to-amount']} ${fields['to-curr']}`, fields.memo].filter(Boolean).join(' · ') };
    },
    restore: data => {
      const trip = State.trips.find(item => item.id === data.tripId);
      if (!trip) return false;
      root.openTripWorkspace(trip.id); root.switchTab('expenses');
      open();
      const fill = keys => { for (const key of keys) document.getElementById('exch-form-' + key).value = data.fields[key]; };
      // 통화를 먼저 고르면 환율 칸의 이름과 권하는 환율이 채워진다. 적어 둔 환율과 금액은 그 위에 되돌려 놓는다.
      fill(['from-curr', 'to-curr']); updateRate(); fill(DRAFT_FIELDS); updateSummary();
      return true;
    } });
  T.ModalRules.define('modal-exchange', { busy: () => saving && '환전 저장을 마친 뒤 닫아 주세요.', dirty: () => T.DraftRecovery.changed('exchange') });

  T.UiActions.define('exchange', {
    fromCurr: () => currencyChanged('exch-form-from-curr', 'exch-form-to-curr'),
    toCurr: () => currencyChanged('exch-form-to-curr', 'exch-form-from-curr'),
    fromAmount: () => fromAmountChanged(),
    rate: () => fromAmountChanged(),
    toAmount: () => toAmountChanged(),
    syncRate: () => syncRate(),
    submit: () => submit(),
    mep: () => toggleMep(),
    recountPeso: () => recountPeso(),
    refreshRates: () => refreshLiveRates(true),
    saveRate: element => saveCustomRate(element.dataset.curr),
    resetRate: element => resetCustomRate(element.dataset.curr),
    resetAll: () => resetAllRates()
  });

  T.ExchangeUI = Object.freeze({ open, updateRate, submit, syncRate, toggleMep, updateTimestamp, refreshLiveRates, ensureFreshRates, renderRatesManager, openRatesManager, saveCustomRate, resetCustomRate, resetAllRates, recommendedRate });
})(typeof window !== 'undefined' ? window : globalThis);
