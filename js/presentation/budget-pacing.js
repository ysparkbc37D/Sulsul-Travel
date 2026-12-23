/* 일일 예산 소진 속도(Burn-Rate)와 가계부 페이싱 HUD (v2.3.1, 계획 4단계 22차).
 * js/presentation/companion-ui.js에서 옮겼다. 예전 이름 → 새 이름:
 *   calculateBudgetPacing(trip, walletData) → calculate(trip, now), updateBudgetPacingHud(trip, walletData) → renderHud(trip),
 *   오늘 화면의 pacingMiniHtml → miniHtml(trip). 두 window 전역은 지웠다.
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
 * 셸·다른 파일의 함수(escapeHtml·getCurrencyRate·SulsulTravel.TripAdapter·SulsulTravel.LifetimeAnalytics)는 부를 때 찾는다.
 * 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const CONTAINER_ID = 'budget-pacing-hud';

  const STATUS = Object.freeze({
    safe: { label: '양호 (안전한 소비 속도)', color: '#10b981' },
    good: { label: '적정 (균형 있는 소비)', color: '#f59e0b' },
    warning: { label: '주의 (내일 절약 권장)', color: '#f97316' },
    danger: { label: '경고 (오늘 권장 예산 초과)', color: '#f43f5e' }
  });

  // 지출 한 건의 원화 값. 저장된 krw가 있으면 그것을, 없으면 통화(curr)의 지금 환율로 바꾼다.
  function expenseKrw(expense) {
    if (!expense || typeof expense !== 'object') return 0;
    const stored = expense.krw;
    if (stored != null && stored !== '' && Number.isFinite(Number(stored))) return Number(stored);
    const amount = Number(expense.amount) || 0;
    const curr = expense.curr || expense.currency || 'KRW';
    if (curr === 'KRW') return amount;
    const rate = Number(getCurrencyRate(curr));
    return Number.isFinite(rate) && rate > 0 ? Math.round(amount * rate) : 0;
  }

  const isSpend = expense => !!expense && typeof expense === 'object' && expense.type !== 'income';

  function budgetKrw(trip) {
    return Math.max(0, Number(T.LifetimeAnalytics.tripBudgetKrw(trip)) || 0);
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

    const spends = (Array.isArray(trip?.expenses) ? trip.expenses : []).filter(isSpend);
    let totalSpentKrw = 0, todaySpentKrw = 0;
    spends.forEach(expense => {
      const krw = expenseKrw(expense);
      totalSpentKrw += krw;
      if (dayDate && T.TripAdapter.isoDate(expense.date) === dayDate) todaySpentKrw += krw;
    });

    const totalBudgetKrw = budgetKrw(trip);
    const remainingBudgetKrw = Math.max(0, totalBudgetKrw - (totalSpentKrw - todaySpentKrw));
    const dailyRecommendedBudget = Math.round(remainingBudgetKrw / remainingDays);
    let burnRatio = 0;
    if (dailyRecommendedBudget > 0) burnRatio = todaySpentKrw / dailyRecommendedBudget;
    else if (todaySpentKrw > 0) burnRatio = 2.0;
    const statusKey = statusOf(burnRatio);

    return {
      totalDays,
      currentDayNum,
      remainingDays,
      dayDate,
      totalBudgetKrw,
      totalSpentKrw,
      todaySpentKrw,
      remainingBudgetKrw,
      dailyRecommendedBudget,
      burnRatio,
      pct: Math.min(100, Math.round(burnRatio * 100)),
      statusKey,
      statusLabel: STATUS[statusKey].label,
      barColor: STATUS[statusKey].color
    };
  }

  const wonHtml = value => escapeHtml(Math.round(Number(value) || 0).toLocaleString());

  const titleHtml = `<span class="text-xs font-black text-white flex items-center gap-1.5">
        <i class="fa-solid fa-gauge-high text-amber-400" aria-hidden="true"></i>
        <span>일일 예산 소진 속도 (Burn-Rate)</span>
      </span>`;

  function emptyHudHtml() {
    return `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        ${titleHtml}
        <button type="button" data-on-click="budget.initialFunds" class="text-[10px] text-amber-400 hover:text-amber-300 font-bold px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 transition flex items-center gap-1 cursor-pointer">
          <i class="fa-solid fa-plus text-[9px]" aria-hidden="true"></i> 목표 예산 설정하기
        </button>
      </div>
      <p class="text-[11px] text-slate-400 leading-relaxed">
        목표 예산을 설정하시면 남은 여행 기간과 오늘 지출 속도를 실시간으로 분석하여 <b>일일 권장 지출액</b>과 <b>소진 페이싱 게이지</b>를 자동으로 안내해 드립니다.
      </p>
    `;
  }

  function hudHtml(pacing) {
    const barPct = Number(pacing.pct) || 0;
    return `
    <div class="flex items-center justify-between gap-2 flex-wrap">
      ${titleHtml}
      <span class="pacing-badge status-${escapeHtml(pacing.statusKey)}">
        <i class="fa-solid fa-circle text-[7px]" aria-hidden="true"></i> ${escapeHtml(pacing.statusLabel)}
      </span>
    </div>

    <div class="pacing-progress-track" role="progressbar" aria-label="오늘 권장 한도 대비 지출" aria-valuenow="${barPct}" aria-valuemin="0" aria-valuemax="100">
      <div class="pacing-progress-bar" style="width: ${barPct}%; background-color: ${escapeHtml(pacing.barColor)};"></div>
    </div>

    <div class="flex items-center justify-between gap-2 pt-0.5 flex-wrap text-[11px]">
      <div>
        <span class="text-slate-400">오늘 지출: </span>
        <span class="font-bold font-mono text-white" data-pacing-today>₩${wonHtml(pacing.todaySpentKrw)}</span>
        <span class="text-slate-500 mx-1">/</span>
        <span class="text-slate-400">권장 한도: </span>
        <span class="font-bold font-mono text-amber-400" data-pacing-daily>₩${wonHtml(pacing.dailyRecommendedBudget)}</span>
        <span class="text-[10px] text-slate-400 ml-1">(${barPct}%)</span>
      </div>
      <div class="text-slate-400">
        여정 <span class="font-bold text-white" data-pacing-day>Day ${Number(pacing.currentDayNum)}/${Number(pacing.totalDays)}</span> (남은 ${Number(pacing.remainingDays)}일간 일평균 <span class="text-emerald-400 font-bold font-mono">₩${wonHtml(pacing.dailyRecommendedBudget)}</span> 가능)
      </div>
    </div>
  `;
  }

  // 가계부 지갑 보드 아래 HUD. 예산이 없으면 예산 설정 버튼을 보인다.
  function renderHud(trip) {
    const target = root.document.getElementById(CONTAINER_ID);
    if (!target) return;
    const pacing = trip ? calculate(trip) : null;
    target.innerHTML = pacing && pacing.totalBudgetKrw > 0 ? hudHtml(pacing) : emptyHudHtml();
  }

  // 오늘 화면 HUD 지출 카드 안의 작은 배지. 예산이 없으면 그리지 않는다.
  function miniHtml(trip) {
    const pacing = calculate(trip);
    if (!(pacing.totalBudgetKrw > 0)) return '';
    const recommendedHtml = wonHtml(pacing.dailyRecommendedBudget);
    return `<div class="hud-pacing-mini" title="권장 일일 예산: ₩${recommendedHtml} (${escapeHtml(pacing.statusLabel)})"><span class="pacing-badge-mini status-${escapeHtml(pacing.statusKey)}">${escapeHtml(pacing.statusLabel.split(' (')[0])}</span><span class="pacing-rec-val">권장 ₩${recommendedHtml}</span></div>`;
  }

  T.BudgetPacing = Object.freeze({ calculate, expenseKrw, renderHud, miniHtml });
})(window);
