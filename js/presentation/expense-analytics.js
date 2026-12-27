/* 사용내역 통계 창 (v2.1.2, 계획 4단계 세 번째 화면 분리의 2차. 모양은 v3.0.1).
 * index.html 인라인 스크립트의 [11-B] 사용내역 통계(카드·현금, 종류, 지출·수입)와 SVG 고리 차트를 옮겼다.
 * 셸 함수(getActiveTrip·openModal·showToast·escapeHtml)는 부를 때 찾는다. 통계는 읽기만 하고 여행 자료를 바꾸지 않는다.
 * 고리와 막대는 고른 몫 하나만 진하고 나머지는 같은 옅은 색이다. 종류가 열 가지라 색으로 가르면 서로 헷갈리고, 이름은 줄에 적혀 있다.
 * 동작은 data-on-click="analytics.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  // 지출 입력창의 카테고리와 같은 목록이다. 그림은 종류 이름으로 TravelSpirit이 고른다.
  const CATEGORIES = Object.freeze([
    { key: 'meal', label: '식사' },
    { key: 'snack', label: '간식' },
    { key: 'drink', label: '술' },
    { key: 'beverage', label: '음료' },
    { key: 'lodging', label: '숙소' },
    { key: 'transport', label: '교통' },
    { key: 'rental', label: '렌터카' },
    { key: 'tour', label: '관광' },
    { key: 'shopping', label: '쇼핑' },
    { key: 'etc', label: '기타' }
  ].map(Object.freeze));
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const TABS = ['method', 'cat', 'type'];
  const TAB_IDS = { method: 'exp-stat-tab-method', cat: 'exp-stat-tab-cat', type: 'exp-stat-tab-type' };
  // 여행 통화로 센다(v3.0.3). 공유 사본에서 들어온 금액이 글자여도 숫자로 읽는다(BudgetPacing.expenseIn).
  let base = 'KRW';
  const valueOf = expense => T.BudgetPacing.expenseIn(expense, base);
  const text = value => T.CurrencyWallets.formatAmount(value, base);
  const pctOf = (part, whole) => whole > 0 ? Math.round((part / whole) * 100) : 0;
  let activeTab = 'method', rows = [], picked = '';

  function open() {
    if (!getActiveTrip()) {
      showToast('선택된 여행이 없습니다.', { mark: 'alert' });
      return;
    }
    openModal('modal-expense-analytics');
    switchTab('method');
  }

  function switchTab(tab) {
    activeTab = TABS.includes(tab) ? tab : 'method';
    picked = '';
    for (const [key, id] of Object.entries(TAB_IDS)) document.getElementById(id)?.setAttribute('aria-pressed', String(key === activeTab));
    render(activeTab);
  }

  function methodView(expenseItems) {
    let card = 0, cardCount = 0, cash = 0, cashCount = 0;
    for (const expense of expenseItems) {
      if (expense.payMethod === 'cash') { cash += valueOf(expense); cashCount++; }
      else { card += valueOf(expense); cardCount++; }
    }
    const total = card + cash, cardPct = pctOf(card, total);
    return [
      { key: 'card', icon: 'card', name: '카드', label: '카드 지출', count: cardCount, pct: cardPct, amount: card },
      { key: 'cash', icon: 'cash', name: '현금', label: '현금 지출', count: cashCount, pct: total > 0 ? 100 - cardPct : 0, amount: cash }
    ];
  }

  function categoryView(expenseItems, totalExpense) {
    const map = new Map(CATEGORIES.map(cat => [cat.key, { ...cat, amount: 0, count: 0 }]));
    for (const expense of expenseItems) {
      let key = expense.cat || 'etc';
      if (key === 'food') key = 'meal';
      if (key === 'flight') key = 'transport';
      if (!map.has(key)) key = 'etc';
      const entry = map.get(key);
      entry.amount += valueOf(expense);
      entry.count++;
    }
    return [...map.values()].filter(cat => cat.amount > 0).sort((a, b) => b.amount - a.amount)
      .map(cat => ({ key: cat.key, cat: cat.key, name: cat.label, label: cat.label, count: cat.count, pct: pctOf(cat.amount, totalExpense), amount: cat.amount }));
  }

  function flowView(expenseItems, incomeItems, totalExpense, totalIncome) {
    const total = totalExpense + totalIncome, expPct = pctOf(totalExpense, total);
    return [
      { key: 'expense', icon: 'spend', name: '지출', label: '총 지출', count: expenseItems.length, pct: expPct, amount: totalExpense },
      { key: 'income', icon: 'income', name: '수입', label: '총 수입', count: incomeItems.length, pct: total > 0 ? 100 - expPct : 0, amount: totalIncome },
      { icon: 'scale', label: '순 지출 (지출 - 수입)', amount: totalExpense - totalIncome, summary: true }
    ];
  }

  const isSlice = row => !row.summary && row.amount > 0;
  function rowHtml(row) {
    const markHtml = row.cat ? T.TravelSpirit.catIconHtml(row.cat) : iconHtml(row.icon), sumHtml = `<strong>${escapeHtml(text(row.amount))}</strong>`;
    if (row.summary) return `<div class="exp-stat-row share-row is-sum">${markHtml}<span class="share-row-name">${escapeHtml(row.label)}</span>${sumHtml}</div>`;
    const widthPct = row.amount > 0 ? Math.min(100, Math.max(3, Number(row.pct) || 0)) : 0;
    const bodyHtml = `${markHtml}<span class="share-row-name">${escapeHtml(row.label)} <small>(${Number(row.count)}건)</small></span>
        <span class="share-row-pct">${Number(row.pct)}%</span>
        ${sumHtml}<span class="share-bar"><i class="exp-stat-bar" style="width:${Number(widthPct)}%"></i></span>`;
    return isSlice(row)
      ? `<button type="button" class="exp-stat-row share-row" data-on-click="analytics.slice" data-key="${escapeHtml(row.key)}" aria-pressed="false">${bodyHtml}</button>`
      : `<div class="exp-stat-row share-row">${bodyHtml}</div>`;
  }

  function render(tab = activeTab) {
    const trip = getActiveTrip();
    if (!trip) return;
    base = T.CurrencyWallets.baseOf(trip);
    const expenses = Array.isArray(trip.expenses) ? trip.expenses : [];
    const expenseItems = expenses.filter(e => e?.type !== 'income');
    const incomeItems = expenses.filter(e => e?.type === 'income');
    const totalExpense = expenseItems.reduce((sum, e) => sum + valueOf(e), 0);
    const totalIncome = incomeItems.reduce((sum, e) => sum + valueOf(e), 0);
    const totalEl = document.getElementById('exp-stat-total-krw');
    const subEl = document.getElementById('exp-stat-count-sub');
    const listEl = document.getElementById('exp-stat-breakdown-list');
    const krw = expenseItems.reduce((sum, e) => sum + T.BudgetPacing.expenseKrw(e), 0);
    if (totalEl) totalEl.textContent = `${Number(totalExpense.toFixed(T.CurrencyWallets.decimals(base))).toLocaleString()} ${base}`;
    if (subEl) subEl.textContent = `${base === 'KRW' ? '' : `≈ ₩${Math.round(krw).toLocaleString()} · `}총 ${expenses.length}건의 내역 (지출 ${expenseItems.length}건 · 수입 ${incomeItems.length}건)`;
    rows = tab === 'cat' ? categoryView(expenseItems, totalExpense)
      : tab === 'type' ? flowView(expenseItems, incomeItems, totalExpense, totalIncome)
      : methodView(expenseItems);
    drawRing();
    if (listEl) listEl.innerHTML = expenses.length ? rows.map(rowHtml).join('') : '<p class="ui-none">아직 적은 지출이나 수입이 없습니다.</p>';
    mark();
  }

  // 고리: 몫마다 한 조각이고 조각 사이는 2.5만큼 띈다. 색은 css/windows.css의 --chart-main·--chart-rest.
  function drawRing() {
    const container = document.getElementById('exp-donut-chart-box');
    if (!container) return;
    const slices = rows.filter(isSlice), total = slices.reduce((sum, row) => sum + row.amount, 0);
    const around = 2 * Math.PI * 78, gap = slices.length > 1 ? 2.5 : 0;
    let offset = 0;
    const slicesHtml = slices.map(row => {
      const length = (row.amount / total) * around, seen = Math.max(1, length - gap);
      const sliceHtml = `<circle cx="100" cy="100" r="78" class="donut-slice" stroke-dasharray="${Number(seen)} ${Number(around - seen)}" stroke-dashoffset="${Number(-offset)}" transform="rotate(-90 100 100)" data-on-click="analytics.slice" data-key="${escapeHtml(row.key)}"><title>${escapeHtml(`${row.name}: ${text(row.amount)} (${row.pct}%)`)}</title></circle>`;
      offset += length;
      return sliceHtml;
    }).join('');
    const label = slices.length ? slices.map(row => `${row.name} ${row.pct}%`).join(', ') : '기록 없음';
    container.innerHTML = `<svg viewBox="0 0 200 200" role="img" aria-label="${escapeHtml(label)}">
        ${slices.length ? slicesHtml : '<circle cx="100" cy="100" r="78"></circle>'}
        <text x="100" y="${slices.length ? 80 : 104}" class="share-ring-name">기록 없음</text><text x="100" y="110" class="share-ring-pct"></text><text x="100" y="131" class="share-ring-sum"></text>
      </svg>`;
  }

  // 고른 몫(처음에는 가장 큰 몫)을 진하게 하고 고리 가운데에 적는다. 다시 그리지 않아 초점이 그대로다.
  function mark() {
    const slices = rows.filter(isSlice), row = slices.find(item => item.key === picked) || slices.reduce((best, item) => !best || item.amount > best.amount ? item : best, null);
    document.querySelectorAll('#exp-donut-chart-box .donut-slice').forEach(slice => slice.classList.toggle('is-on', slice.dataset.key === row?.key));
    document.querySelectorAll('#exp-stat-breakdown-list [data-key]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.key === row?.key)));
    if (!row) return;
    const write = (name, text) => { const node = document.querySelector(`#exp-donut-chart-box .share-ring-${name}`); if (node) node.textContent = text; };
    write('name', row.name); write('pct', `${row.pct}%`); write('sum', text(row.amount));
  }

  const api = Object.freeze({ CATEGORIES, open, switchTab, render, activeTab: () => activeTab });
  T.ExpenseAnalytics = api;

  T.UiActions.define('analytics', {
    tab: element => api.switchTab(element.dataset.tab),
    slice: element => { picked = element.dataset.key; mark(); }
  });
})(typeof window !== 'undefined' ? window : globalThis);
