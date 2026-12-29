/* 술술트래블 여행 레벨 배지 바 & 도감 모달 UI (v2.5.5).
 * 허브 최상단의 정령 무대(#hub-hero-stage)와 거기 붙은 상태 독(#hub-level-banner, v3.0.1)을 그리고,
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
    const placeState = root.SulsulTravel?.PlaceStore?.getState?.() || null;
    const essayState = root.SulsulTravel?.EssayStore?.getState?.() || null;
    return root.SulsulTravel.TravelLevel.calculate(trips, { placeState, essayState });
  }

  function ensureModal() {
    let modal = $(MODAL_ID);
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="travel-level-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="travel-level-title">나의 여행 레벨</h3><p>여행하고 기록할수록 정령도 함께 자랍니다.</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="여행 레벨 창 닫기">${iconHtml('close')}</button></div>
        <div id="travel-level-body" class="sheet-scroll-body ui-stack"></div>
        <div class="sheet-sticky-actions"><button type="button" class="companion-button" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}">닫기</button></div>
      </section>`;
    document.body.append(modal);
    return modal;
  }

  // 등급·항목·업적의 이모지는 도메인 값으로 남겨 두고, 화면에는 기기마다 모양이 같은 선 아이콘을 그린다(v2.9.1).
  const TIER_ICONS = Object.freeze({ seed: 'sprout', explorer: 'compass', collector: 'plane', navigator: 'globe', chronicler: 'mountain', grand: 'crown', legend: 'spark' });
  const PART_ICONS = Object.freeze({
    trips: 'plane', footprints: 'pin', destinations: 'globe', days: 'calendar', records: 'book', finances: 'card', packing: 'suitcase',
    first_trip: 'ticket', first_footprint: 'pin', completed_trip: 'flag', world_3: 'globe', world_10: 'map', chronicler_10: 'book', photographer_20: 'camera', budget_pro: 'card', long_voyage: 'suitcase'
  });
  const spirit = () => root.SulsulTravel.TravelSpirit;
  const iconHtml = name => spirit().iconHtml(name);
  const tierIconHtml = id => iconHtml(TIER_ICONS[id] || 'compass');
  const partIconHtml = id => iconHtml(PART_ICONS[id] || 'spark');
  // 막 시작한 여행자에게는 새싹을, 그 뒤로는 지도를 든 정령을 보여 준다.
  const levelPoseHtml = id => spirit().poseHtml(id === 'seed' ? 'sprout' : 'map');

  // 홈 맨 위의 정령 무대. 여행이 하나도 없으면 첫 화면이나 빈 화면의 정령이 대신한다.
  function syncStage() {
    const stage = $('hub-hero-stage');
    if (stage) stage.hidden = !(typeof State !== 'undefined' && State.trips?.length);
  }

  // 무대 아래에 붙는 상태 독: 레벨·칭호·XP, 진행 막대, 모은 수(예시 제외). 누르면 레벨 창이 열린다.
  function renderBadge() {
    const slot = $('hub-level-banner');
    if (!slot || !root.SulsulTravel?.TravelLevel) return null;
    const data = compute(), totals = T.VisitMapUI?.hubTotals?.() || { visited: 0, wished: 0, essays: 0 };
    const pct = Math.max(0, Math.min(100, Number(data.progress) || 0));
    const nextHint = data.next === null
      ? '최고 레벨 달성'
      : `다음 Lv.${Number(data.level + 1)}까지 ${Number(data.remaining).toLocaleString()} XP`;
    syncStage();
    slot.innerHTML = `<button type="button" id="btn-hub-travel-level" data-on-click="travelLevel.open" class="hub-dock">
      <span class="hub-dock-level"><strong>Lv.${Number(data.level)}</strong> <span>${escapeHtml(data.title)} · ${Number(data.totalXP).toLocaleString()} XP</span></span>
      <span class="spirit-bar" aria-hidden="true"><i style="width:${Number(pct)}%"></i></span>
      <span class="hub-dock-counts"><span>방문 ${Number(totals.visited)} · 찜 ${Number(totals.wished)} · 에세이 ${Number(totals.essays)}</span><small>${escapeHtml(nextHint)}</small></span>
      <span class="sr-only">여행 레벨 자세히 보기</span>
    </button>`;
    return data;
  }

  function renderModalContent(data) {
    const body = $('travel-level-body');
    if (!body) return;

    const pct = Math.max(0, Math.min(100, Number(data.progress) || 0));
    const span = data.next === null ? 0 : Math.max(1, data.next - data.start);
    const progressText = data.next === null
      ? '최고 레벨(Lv.9999)에 도달했습니다.'
      : `${Number(data.within).toLocaleString()} / ${Number(span).toLocaleString()} XP · 다음 Lv.${Number(data.level + 1)}까지 ${Number(data.remaining).toLocaleString()} XP`;
    const samples = Number(data.stats.sampleExcludedCount) || 0;
    const notice = data.stats.tripCount === 0
      ? (samples > 0 ? '가상 예제는 레벨 계산에서 제외됩니다. 첫 여행을 만들면 바로 자라기 시작합니다.' : '첫 여행을 만들거나 다녀온 곳을 기록하면 XP가 쌓입니다.')
      : (samples > 0 ? `가상 예제 ${samples}개는 레벨 계산에서 제외됩니다.` : '');

    const partsHtml = data.breakdown.map(item => `<div class="ui-row is-static">${partIconHtml(item.id)}<span class="ui-row-main"><strong>${escapeHtml(item.label)}</strong><small>${escapeHtml(item.detail)}</small></span><span class="ui-row-side"><b>+${Number(item.xp).toLocaleString()} XP</b></span></div>`).join('');
    const badgesHtml = data.achievements.map(ach => `<li class="level-badge${ach.unlocked ? ' is-on' : ''}"><span class="level-badge-mark" aria-hidden="true">${partIconHtml(ach.id)}</span><div><strong>${escapeHtml(ach.name)}</strong><small>${escapeHtml(ach.desc)}</small></div><span class="level-badge-state">${ach.unlocked ? '달성' : '미달성'}</span></li>`).join('');
    const tiersHtml = [...root.SulsulTravel.TravelLevel.TIERS].reverse().map(tier => {
      const now = tier.id === data.tierId;
      return `<li class="route-stop${now ? ' is-now' : data.level >= tier.minLevel ? '' : ' is-ahead'}"${now ? ' aria-current="step"' : ''}><span class="route-dot" aria-hidden="true">${tierIconHtml(tier.id)}</span><div class="route-stop-main"><strong>${escapeHtml(tier.title)} ${now ? '<small>지금</small>' : ''}</strong></div><span class="level-from">Lv.${Number(tier.minLevel)}부터</span></li>`;
    }).join('');

    body.innerHTML = `<section class="level-hero">
        ${levelPoseHtml(data.tierId)}
        <div><p class="level-now"><strong>Lv.${Number(data.level)}</strong> ${escapeHtml(data.title)}</p><p>${escapeHtml(data.tierDesc)}</p></div>
        <div class="level-progress"><span class="spirit-bar" aria-hidden="true"><i style="width:${Number(pct)}%"></i></span><p><b>${Number(data.totalXP).toLocaleString()} XP</b> <span>${escapeHtml(progressText)}</span></p></div>
      </section>
      ${notice ? `<p class="ui-tip">${iconHtml('info')}<span>${escapeHtml(notice)}</span></p>` : ''}
      <section class="ui-part"><h4>쌓은 경험치</h4><div class="ui-rows">${partsHtml}</div></section>
      <section class="ui-part"><h4>업적 <small>${Number(data.totalAchievements)}개 가운데 ${Number(data.unlockedCount)}개 달성</small></h4><ul class="level-badges">${badgesHtml}</ul></section>
      <section class="ui-part"><h4>여행가 등급</h4><ol class="route-line">${tiersHtml}</ol></section>`;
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

  T.UiActions.define('travelLevel', { open: () => open() });

  T.TravelLevelUI = Object.freeze({
    renderBadge,
    open,
    close,
    compute
  });
})(typeof window !== 'undefined' ? window : globalThis);
