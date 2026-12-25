/* 술술트래블 여행 레벨 배지 바 & 도감 모달 UI (v2.5.5).
 * 허브 최상단(#hub-level-banner)에 술술패밀리·술술다이어리 감성의 컴팩트 레벨 바를 그리고,
 * 클릭 시 #modal-travel-level(티어 히어로 · XP 6대 내역 · 업적 배지 8종 · 7단계 로드맵)을 연다.
 * - 불러올 때는 UiActions 등록만 하고 문서를 건드리지 않는다(UI02 준수).
 * - 모든 여행·레벨 텍스트는 escapeHtml 또는 숫자로만 삽입한다(HTML01=0). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-travel-level';

  function compute() {
    const trips = typeof State !== 'undefined' && Array.isArray(State.trips)
      ? State.trips
      : (Array.isArray(root.SulsulTravel?.State?.trips) ? root.SulsulTravel.State.trips : []);
    return root.SulsulTravel.TravelLevel.calculate(trips);
  }

  function ensureModal() {
    let modal = $(MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = [
      `<div class="sheet-scrim" data-on-click="travelLevel.close"></div>`,
      `<section class="sheet-box sheet-lg max-w-sm sm:max-w-lg mx-auto p-4 sm:p-5 space-y-4 bg-white dark:bg-[#16181d] text-[#1c1917] dark:text-[#ededed] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[86vh] flex flex-col" role="dialog" aria-modal="true" aria-labelledby="travel-level-title">`,
      '  <div class="sheet-handle sm:hidden shrink-0"></div>',
      '  <header class="flex items-center justify-between gap-2 border-b border-[#e8e2d5] dark:border-stone-800 pb-3 shrink-0">',
      '    <div class="flex items-center gap-2 min-w-0">',
      '      <span id="travel-level-header-icon" class="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center text-base shrink-0" aria-hidden="true"></span>',
      '      <div class="min-w-0">',
      '        <h3 id="travel-level-title" class="text-sm sm:text-base font-extrabold text-[#1E2B24] dark:text-white truncate">나의 여행 레벨</h3>',
      '        <p class="text-[11px] text-[#78716c] dark:text-stone-400 truncate">여정·탐험·기록·정산으로 자라는 술술 여행가 등급</p>',
      '      </div>',
      '    </div>',
      '    <button type="button" data-on-click="travelLevel.close" class="w-8 h-8 rounded-lg bg-[#faf8f5] dark:bg-stone-800 hover:bg-[#f0ece1] dark:hover:bg-stone-700 text-stone-500 dark:text-stone-300 flex items-center justify-center text-sm transition cursor-pointer shrink-0" aria-label="여행 레벨 창 닫기">✕</button>',
      '  </header>',
      '  <div id="travel-level-body" class="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1 custom-scrollbar"></div>',
      '</section>'
    ].join('');
    document.body.append(modal);
    return modal;
  }

  // 등급·항목·업적의 이모지는 도메인 값으로 남겨 두고, 화면에는 기기마다 모양이 같은 선 아이콘을 그린다(v2.9.1).
  const TIER_ICONS = Object.freeze({ seed: 'sprout', explorer: 'compass', collector: 'plane', navigator: 'globe', chronicler: 'mountain', grand: 'crown', legend: 'spark' });
  const PART_ICONS = Object.freeze({
    trips: 'plane', destinations: 'globe', days: 'calendar', records: 'book', finances: 'card', packing: 'suitcase',
    first_trip: 'ticket', completed_trip: 'flag', world_3: 'globe', world_10: 'map', chronicler_10: 'book', photographer_20: 'camera', budget_pro: 'card', long_voyage: 'suitcase'
  });
  const spirit = () => root.SulsulTravel.TravelSpirit;
  const tierIconHtml = id => spirit().iconHtml(TIER_ICONS[id] || 'compass');
  const partIconHtml = id => spirit().iconHtml(PART_ICONS[id] || 'spark');
  // 막 시작한 여행자에게는 새싹을, 그 뒤로는 지도를 든 정령을 보여 준다.
  const levelPoseHtml = id => spirit().poseHtml(id === 'seed' ? 'sprout' : 'map');

  function renderBadge() {
    const slot = $('hub-level-banner');
    if (!slot || !root.SulsulTravel?.TravelLevel) return null;
    const data = compute();
    const pct = Math.max(0, Math.min(100, Number(data.progress) || 0));
    const nextHint = data.next === null
      ? '최고 레벨 달성'
      : `다음 Lv.${Number(data.level + 1)}까지 ${Number(data.remaining).toLocaleString()} XP`;

    slot.innerHTML = [
      `<button type="button" id="btn-hub-travel-level" data-on-click="travelLevel.open" class="w-full text-left px-3 py-2.5 rounded-2xl bg-white dark:bg-[#16181d] border border-[#e8e2d5] dark:border-stone-800 hover:border-amber-500/60 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition cursor-pointer flex items-center justify-between gap-2.5 min-w-0" aria-label="여행 레벨 상세 보기">`,
      '  <div class="flex items-center gap-2.5 min-w-0 flex-1">',
      `    ${levelPoseHtml(data.tierId)}`,
      `    <span class="travel-level-chip px-2 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-black font-mono shrink-0 flex items-center gap-1">${tierIconHtml(data.tierId)}<span>Lv.${Number(data.level)}</span></span>`,
      '    <div class="min-w-0 flex-1">',
      '      <div class="flex items-center justify-between gap-2 min-w-0">',
      `        <span class="text-xs font-extrabold text-[#1E2B24] dark:text-white truncate">${escapeHtml(data.title)}</span>`,
      `        <span class="text-[11px] font-mono font-bold text-[#78716c] dark:text-stone-400 shrink-0">${Number(data.totalXP).toLocaleString()} XP</span>`,
      '      </div>',
      '      <div class="mt-1 h-1.5 w-full rounded-full bg-[#f0ece1] dark:bg-stone-800 overflow-hidden">',
      `        <div class="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400" style="width:${Number(pct)}%"></div>`,
      '      </div>',
      '    </div>',
      '  </div>',
      `  <span class="text-[11px] font-bold text-amber-700 dark:text-amber-300 shrink-0 hidden sm:inline">${escapeHtml(nextHint)}</span>`,
      '  <i class="fa-solid fa-chevron-right text-[11px] text-stone-400 shrink-0" aria-hidden="true"></i>',
      '</button>'
    ].join('');
    return data;
  }

  function renderModalContent(data) {
    const body = $('travel-level-body');
    const iconEl = $('travel-level-header-icon');
    if (iconEl) iconEl.innerHTML = tierIconHtml(data.tierId);
    if (!body) return;

    const pct = Math.max(0, Math.min(100, Number(data.progress) || 0));
    const span = data.next === null ? 0 : Math.max(1, data.next - data.start);
    const progressText = data.next === null
      ? '최고 레벨(Lv.9999)에 도달했습니다!'
      : `${Number(data.within).toLocaleString()} / ${Number(span).toLocaleString()} XP · 다음 Lv.${Number(data.level + 1)}까지 ${Number(data.remaining).toLocaleString()} XP`;

    const sampleNotice = data.stats.tripCount === 0
      ? `<p class="text-[11px] px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-200 leading-relaxed">${escapeHtml(data.stats.sampleExcludedCount > 0 ? '가상 예제는 레벨 계산에서 제외됩니다. 나만의 첫 여행을 추가하면 바로 성장이 시작됩니다!' : '첫 여행을 만들고 일정·기록·지출을 남기면 여행 레벨과 업적이 쌓입니다.')}</p>`
      : (data.stats.sampleExcludedCount > 0
        ? `<p class="text-[11px] text-stone-500 dark:text-stone-400">※ 가상 예제 ${Number(data.stats.sampleExcludedCount)}개는 레벨 계산에서 제외됩니다.</p>`
        : '');

    const breakdownHtml = data.breakdown.map(item => [
      '<div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#faf8f5] dark:bg-[#1e2028] border border-[#e8e2d5] dark:border-stone-800 min-w-0">',
      '  <div class="flex items-center gap-2 min-w-0">',
      `    <span class="text-base shrink-0" aria-hidden="true">${partIconHtml(item.id)}</span>`,
      '    <div class="min-w-0">',
      `      <div class="text-xs font-extrabold text-[#1E2B24] dark:text-white truncate">${escapeHtml(item.label)}</div>`,
      `      <div class="text-[11px] text-stone-500 dark:text-stone-400 truncate">${escapeHtml(item.detail)}</div>`,
      '    </div>',
      '  </div>',
      `  <span class="text-xs font-mono font-black text-amber-700 dark:text-amber-300 shrink-0">+${Number(item.xp).toLocaleString()} XP</span>`,
      '</div>'
    ].join('')).join('');

    const achievementsHtml = data.achievements.map(ach => [
      `<div class="p-2.5 rounded-xl border ${ach.unlocked ? 'bg-amber-500/10 border-amber-500/35' : 'bg-[#faf8f5] dark:bg-[#1e2028] border-[#e8e2d5] dark:border-stone-800 opacity-65'} flex items-start gap-2 min-w-0">`,
      `  <span class="text-lg shrink-0" aria-hidden="true">${partIconHtml(ach.id)}</span>`,
      '  <div class="min-w-0 flex-1">',
      '    <div class="flex items-center justify-between gap-1">',
      `      <span class="text-xs font-extrabold text-[#1E2B24] dark:text-white truncate">${escapeHtml(ach.name)}</span>`,
      `      <span class="text-[10px] font-bold shrink-0 ${ach.unlocked ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-400'}">${ach.unlocked ? '달성' : '미달성'}</span>`,
      '    </div>',
      `    <p class="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-snug">${escapeHtml(ach.desc)}</p>`,
      '  </div>',
      '</div>'
    ].join('')).join('');

    const tiersAsc = [...root.SulsulTravel.TravelLevel.TIERS].reverse();
    const tiersHtml = tiersAsc.map(tier => {
      const active = tier.id === data.tierId;
      const reached = data.level >= tier.minLevel;
      return [
        `<div class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border ${active ? 'bg-amber-500/15 border-amber-500/45' : (reached ? 'bg-[#faf8f5] dark:bg-[#1e2028] border-[#e8e2d5] dark:border-stone-800' : 'bg-transparent border-dashed border-[#e8e2d5] dark:border-stone-800')}">`,
        '  <div class="flex items-center gap-2 min-w-0">',
        `    <span class="text-sm shrink-0" aria-hidden="true">${tierIconHtml(tier.id)}</span>`,
        `    <span class="text-xs font-extrabold text-[#1E2B24] dark:text-white truncate">${escapeHtml(tier.title)}</span>`,
        '  </div>',
        `  <span class="text-[11px] font-mono font-bold shrink-0 ${active ? 'text-amber-700 dark:text-amber-300' : 'text-stone-500 dark:text-stone-400'}">Lv.${Number(tier.minLevel)}+${active ? ' · 현재' : ''}</span>`,
        '</div>'
      ].join('');
    }).join('');

    body.innerHTML = [
      '<section class="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/30 space-y-2.5">',
      '  <div class="flex items-center justify-between gap-2">',
      '    <div class="flex items-center gap-2.5 min-w-0">',
      `      ${levelPoseHtml(data.tierId)}`,
      '      <div class="min-w-0">',
      `        <div class="text-lg font-black font-mono text-amber-700 dark:text-amber-300 leading-tight">Lv.${Number(data.level)} <span class="text-sm font-extrabold text-[#1E2B24] dark:text-white">${escapeHtml(data.title)}</span></div>`,
      `        <p class="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5">${escapeHtml(data.tierDesc)}</p>`,
      '      </div>',
      '    </div>',
      `    <span class="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-amber-500/30 text-xs font-mono font-black text-amber-700 dark:text-amber-300 shrink-0">${Number(data.totalXP).toLocaleString()} XP</span>`,
      '  </div>',
      '  <div class="h-2 w-full rounded-full bg-[#f0ece1] dark:bg-stone-800 overflow-hidden">',
      `    <div class="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400" style="width:${Number(pct)}%"></div>`,
      '  </div>',
      `  <div class="flex items-center justify-between gap-2 text-[11px] font-bold text-stone-600 dark:text-stone-300 flex-wrap"><span>${escapeHtml(progressText)}</span><span class="font-mono">${Number(pct)}%</span></div>`,
      '</section>',
      sampleNotice,
      '<section class="space-y-2">',
      '  <h4 class="text-xs font-black text-stone-600 dark:text-stone-300 uppercase tracking-wider">경험치(XP) 획득 내역</h4>',
      `  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${breakdownHtml}</div>`,
      '</section>',
      '<section class="space-y-2">',
      `  <div class="flex items-center justify-between"><h4 class="text-xs font-black text-stone-600 dark:text-stone-300 uppercase tracking-wider">여행 업적 배지</h4><span class="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-300">${Number(data.unlockedCount)} / ${Number(data.totalAchievements)}</span></div>`,
      `  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${achievementsHtml}</div>`,
      '</section>',
      '<section class="space-y-2">',
      '  <h4 class="text-xs font-black text-stone-600 dark:text-stone-300 uppercase tracking-wider">여행가 등급 로드맵</h4>',
      `  <div class="space-y-1.5">${tiersHtml}</div>`,
      '</section>'
    ].join('');
  }

  function open() {
    ensureModal();
    const data = compute();
    renderModalContent(data);
    openModal(MODAL_ID);
    return data;
  }

  function close() {
    closeModal(MODAL_ID, true);
  }

  T.UiActions.define('travelLevel', {
    open: () => open(),
    close: () => close()
  });

  T.TravelLevelUI = Object.freeze({
    renderBadge,
    open,
    close,
    compute
  });
})(typeof window !== 'undefined' ? window : globalThis);
