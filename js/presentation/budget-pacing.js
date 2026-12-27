/* 일일 예산 소진 속도(Burn-Rate)와 가계부 페이싱 HUD (v2.3.1, 계획 4단계 22차).
 * js/presentation/companion-ui.js에서 옮겼다. 예전 이름 → 새 이름:
 *   calculateBudgetPacing(trip, walletData) → calculate(trip, now), updateBudgetPacingHud(trip, walletData) → renderHud(trip),
 *   오늘 화면의 pacingMiniHtml → mini(trip, 그날 쓴 돈)의 글과 막대(v3.0.1). 두 window 전역은 지웠다.
 * 함께 고친 것(v2.3.0에서 같은 조작으로 재현):
 *   - 예산을 정해도 늘 "목표 예산 설정하기"만 보였다. 없는 필드(walletData.totalBudgetKrw·trip.totalBudgetKrw)를 읽었다.
 *     예산은 trip.budget(기준 통화)이고, 원화 환산은 평생 통계와 같은 LifetimeAnalytics.tripBudgetKrw를 쓴다.
 *   - 오늘 쓴 돈에 외화를 원화 숫자로 더했다(없는 필드 e.currency를 봐서 늘 환율 1). 이제 저장된 krw를 쓰고,
 *     없으면 curr의 환율로 바꾼다. 오늘 화면의 "오늘 지출"도 같은 expenseKrw를 쓴다.
 *   - 수입(type 'income')을 지출로 셌다. 오늘 쓴 돈·이미 쓴 돈 모두에서 뺀다.
 *   - 며칠째인지를 기기 시간대로 셌다. 'YYYY-MM-DD'를 UTC 자정으로 읽어 서쪽 시간대에서는 하루 늦게,
 *     한국 시각으로 남미 여행을 보면 현지 날짜보다 하루 빨리 셌다. 이제 여행지 현지 날짜(TripAdapter)로 센다.
 * 계산: 오늘 권장 한도 = (예산 − 오늘 전까지 쓴 돈) ÷ 오늘을 포함한 남은 날. 오늘 전까지 쓴 돈에는 여행 전 예약과
 * 날짜가 뒤인 선결제도 들어간다(이미 나간 돈이다).
 * 금액은 여행 통화로 셈하고 보인다(v3.0.3). v3.0.2까지는 엔화 예산으로 다니면서 '오늘 ₩27,600 · 권장 ₩306,667'을 봤다(실록 208호).
 * 떠나기 전에는 견줄 '오늘'이 없어 하루에 쓸 수 있는 돈을, 다녀온 뒤에는 쓴 돈과 하루 평균을 보인다.
 * 셸·다른 파일의 함수(escapeHtml·getCurrencyRate·SulsulTravel.TripAdapter·SulsulTravel.LifetimeAnalytics)는 부를 때 찾는다.
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const CONTAINER_ID = 'budget-pacing-hud';

  const STATUS = Object.freeze({
    safe: '양호 (안전한 소비 속도)',
    good: '적정 (균형 있는 소비)',
    warning: '주의 (내일 절약 권장)',
    danger: '경고 (오늘 권장 예산 초과)'
  });

  const wallets = () => T.CurrencyWallets;
  // 지출 한 건의 원화 값과 여행 통화 값. 셈은 domain/currency-wallets.js가 하고 여기서는 지금 환율만 건넨다.
  const expenseKrw = expense => wallets().expenseKrw(expense, getCurrencyRate);
  const expenseIn = (expense, base) => wallets().expenseIn(expense, base, getCurrencyRate);

  const isSpend = expense => !!expense && typeof expense === 'object' && expense.type !== 'income';

  function budgetKrw(trip) {
    return Math.max(0, Number(T.LifetimeAnalytics.tripBudgetKrw(trip)) || 0);
  }

  // 여행 하나의 예산과 쓴 돈. 여행 통화로 센 값과 원화 값을 함께 돌려준다. 홈 카드처럼 날짜가 필요 없는 곳은 이것만 쓴다.
  function totals(trip) {
    const base = wallets().baseOf(trip), budget = budgetKrw(trip);
    let spent = 0, spentKrw = 0;
    for (const expense of (Array.isArray(trip?.expenses) ? trip.expenses : []).filter(isSpend)) { spent += expenseIn(expense, base); spentKrw += expenseKrw(expense); }
    // 예전 여행에는 원화 예산(budgetKrw)만 있기도 하다.
    const inBase = base === 'KRW' ? budget : Math.max(0, Number(trip?.budget) || 0) || budget / (Number(getCurrencyRate(base)) || 1);
    return { base, budget: inBase, spent, totalBudgetKrw: budget, totalSpentKrw: spentKrw };
  }

  function statusOf(burnRatio) {
    if (burnRatio > 1.3) return 'danger';
    if (burnRatio > 1.0) return 'warning';
    if (burnRatio > 0.7) return 'good';
    return 'safe';
  }

  function calculate(trip, now = new Date()) {
    const days = Array.isArray(trip?.days) ? trip.days : [];
    const totalDays = Math.max(1, days.length);
    const dayIndex = Math.min(totalDays - 1, Math.max(0, T.TripAdapter.resolveTodayDayIndex(trip, now)));
    const currentDayNum = dayIndex + 1;
    const remainingDays = Math.max(1, totalDays - currentDayNum + 1);
    const dayDate = T.TripAdapter.isoDate(days[dayIndex]?.date) || T.TripAdapter.dateForDay(trip?.startDate, dayIndex);

    const { base, budget, spent, totalBudgetKrw, totalSpentKrw } = totals(trip), rate = Number(getCurrencyRate(base)) || 1;
    let today = 0, todaySpentKrw = 0;
    for (const expense of (Array.isArray(trip?.expenses) ? trip.expenses : []).filter(isSpend)) {
      if (!dayDate || T.TripAdapter.isoDate(expense.date) !== dayDate) continue;
      today += expenseIn(expense, base); todaySpentKrw += expenseKrw(expense);
    }

    const remaining = Math.max(0, budget - (spent - today));
    const daily = Number((remaining / remainingDays).toFixed(wallets().decimals(base)));
    let burnRatio = 0;
    if (daily > 0) burnRatio = today / daily;
    else if (today > 0) burnRatio = 2.0;
    const statusKey = statusOf(burnRatio);

    return {
      totalDays,
      currentDayNum,
      remainingDays,
      dayDate,
      stage: T.TripAdapter.resolveTripStage(trip, now),
      base,
      budget,
      spent,
      today,
      daily,
      totalBudgetKrw,
      totalSpentKrw,
      todaySpentKrw,
      remainingBudgetKrw: Math.round(remaining * rate),
      dailyRecommendedBudget: Math.round(daily * rate),
      burnRatio,
      pct: Math.min(100, Math.round(burnRatio * 100)),
      statusKey,
      statusLabel: STATUS[statusKey]
    };
  }

  const moneyHtml = (value, base) => escapeHtml(wallets().formatAmount(value, base));
  // 외화로 셈하는 여행이면 원화로 얼마쯤인지 옆에 적는다.
  const aboutWonHtml = (krw, base) => base === 'KRW' ? '' : ` <small>≈ ₩${escapeHtml(Math.round(Number(krw) || 0).toLocaleString())}</small>`;

  function emptyHudHtml() {
    return `
      <h4 class="panel-subtitle">일일 예산 소진 속도</h4>
      <p class="panel-note">목표 예산을 정하면 남은 여행 기간과 오늘 쓴 돈으로 <b>하루 권장 지출액</b>을 계산해 보여 드립니다.</p>
      <button type="button" data-on-click="budget.initialFunds" class="companion-button">${iconHtml('plus')} 목표 예산 설정하기</button>
    `;
  }

  // 떠나기 전: 남은 예산을 날수로 나눈 돈. 다녀온 뒤: 쓴 돈과 하루 평균.
  function outsideTripHtml(pacing) {
    const { base, budget, spent, totalDays } = pacing, left = budget - spent, done = pacing.stage === 'completed';
    const perDay = Math.max(0, done ? spent : left) / totalDays, rate = Number(getCurrencyRate(base)) || 1, pct = Math.round(spent / budget * 100);
    const barHtml = done || spent > 0 ? `<div class="pacing-progress-track spirit-bar" data-over="${Number(left < 0)}" role="progressbar" aria-label="예산 가운데 쓴 돈" aria-valuenow="${Number(Math.min(100, pct))}" aria-valuemin="0" aria-valuemax="100"><i class="pacing-progress-bar" style="width: ${Number(Math.min(100, pct))}%"></i></div>` : '';
    const partsHtml = [`예산 ${moneyHtml(budget, base)}`, spent > 0 && `${done ? '쓴 돈' : '미리 쓴 돈'} ${moneyHtml(spent, base)}`, left < 0 ? `넘은 돈 ${moneyHtml(-left, base)}` : done ? `남은 돈 ${moneyHtml(left, base)}` : ''].filter(Boolean).join(' · ');
    return `
    <div class="panel-head"><h4 class="panel-subtitle">${done ? '이 여행에서 쓴 돈' : '하루에 쓸 수 있는 돈'}</h4></div>
    ${barHtml}
    <p class="pacing-line"><span>${done ? '하루 평균' : '하루'} <b data-pacing-daily>${moneyHtml(perDay, base)}</b>${aboutWonHtml(perDay * rate, base)}</span><span>${Number(totalDays)}일${done ? ` · 예산의 <b>${Number(pct)}%</b>` : ''}</span></p>
    <p class="panel-note">${partsHtml}${done ? '' : '<br>여행이 시작되면 그날 쓴 돈과 견줘 보여 드려요.'}</p>
  `;
  }

  function hudHtml(pacing) {
    const barPct = Number(pacing.pct) || 0, { base } = pacing, dailyHtml = moneyHtml(pacing.daily, base);
    return `
    <div class="panel-head">
      <h4 class="panel-subtitle">일일 예산 소진 속도</h4>
      <span class="pacing-badge status-${escapeHtml(pacing.statusKey)}">${escapeHtml(pacing.statusLabel)}</span>
    </div>
    <div class="pacing-progress-track spirit-bar" data-over="${Number(pacing.burnRatio > 1)}" role="progressbar" aria-label="오늘 권장 한도 대비 지출" aria-valuenow="${barPct}" aria-valuemin="0" aria-valuemax="100"><i class="pacing-progress-bar" style="width: ${barPct}%"></i></div>
    <p class="pacing-line"><span>오늘 <b data-pacing-today>${moneyHtml(pacing.today, base)}</b>${pacing.today > 0 ? aboutWonHtml(pacing.todaySpentKrw, base) : ''}</span><span>권장 <b data-pacing-daily>${dailyHtml}</b> (${barPct}%)</span></p>
    <p class="panel-note"><span data-pacing-day>Day ${Number(pacing.currentDayNum)}/${Number(pacing.totalDays)}</span> · 남은 ${Number(pacing.remainingDays)}일 동안 하루 ${dailyHtml}까지${aboutWonHtml(pacing.dailyRecommendedBudget, base)}</p>
  `;
  }

  // 가계부 지갑 보드 아래 HUD. 예산이 없으면 예산 설정 버튼을 보인다.
  function renderHud(trip) {
    const target = root.document.getElementById(CONTAINER_ID);
    if (!target) return;
    const pacing = trip ? calculate(trip) : null;
    target.innerHTML = !(pacing?.totalBudgetKrw > 0) ? emptyHudHtml() : pacing.stage === 'ongoing' ? hudHtml(pacing) : outsideTripHtml(pacing);
  }

  // 오늘 화면 현장 카드의 하루 권장 금액·상태·막대. 예산이 없으면 그리지 않는다.
  // spent: 오늘이 아닌 날을 볼 때 그날 쓴 돈(여행 통화). 비우면 오늘 쓴 돈으로 그린다.
  function mini(trip, spent = null) {
    const pacing = calculate(trip);
    if (!(pacing.totalBudgetKrw > 0)) return null;
    const ratio = spent == null ? pacing.burnRatio : pacing.daily > 0 ? spent / pacing.daily : spent > 0 ? 2 : 0;
    const status = statusOf(ratio), label = STATUS[status], pct = Math.min(100, Math.round(ratio * 100));
    const recommendedHtml = moneyHtml(pacing.daily, pacing.base);
    return {
      textHtml: `<span class="hud-pacing-mini" title="권장 일일 예산: ${recommendedHtml} (${escapeHtml(label)})"><span class="pacing-rec-val">권장 ${recommendedHtml}</span><span class="pacing-badge-mini status-${escapeHtml(status)}">${escapeHtml(label.split(' (')[0])}</span></span>`,
      barHtml: `<span class="spirit-bar" data-over="${Number(ratio > 1)}"><i style="width:${Number(pct)}%"></i></span>`
    };
  }

  T.BudgetPacing = Object.freeze({ calculate, totals, expenseKrw, expenseIn, renderHud, mini });
})(window);
