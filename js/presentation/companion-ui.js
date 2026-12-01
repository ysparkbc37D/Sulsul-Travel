/* 동행 화면 공용 동작: 모바일 키보드가 열릴 때 시트 높이 맞추기, 헤더 높이 동기화, 일정 카드 더보기의 바깥 클릭 닫기.
 * 화면별 그리기는 모두 다른 파일로 옮겼다(아래 주석 참고). */
// 일정 카드·하루 일정 줄·날짜 고르기 줄·날짜 표기(companionDate)는 js/presentation/spot-cards.js(SulsulTravel.SpotCards)로 옮겼다(v2.3.2, 4단계).

// 큰 계획 화면(renderCompanionPlan)·거점 상세(renderCompanionDetail)·날짜 고르기(selectCompanionDetailDay)·거점 바로가기(scrollToPlanBlock)는
// js/presentation/plan-blocks.js(SulsulTravel.PlanBlocks의 render·renderDetail·selectDetailDay·jumpToBlock)로 옮겼다(v2.3.3, 4단계).

// 오늘 화면(하루의 여행)·현장 HUD·카운트다운·현지 시각은 js/presentation/today-view.js(SulsulTravel.TodayView)로 옮겼다(v2.3.0, 4단계).

// Keep sheets inside the visible area when a mobile keyboard reduces the viewport.
function updateCompanionViewport() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const editing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  const keyboardOpen = editing && viewport.scale === 1 && innerHeight - viewport.height > 120;
  document.body.classList.toggle('companion-keyboard-open', keyboardOpen);
  document.documentElement.style.setProperty('--visual-height', `${viewport.height}px`);
  document.documentElement.style.setProperty('--visual-top', `${viewport.offsetTop}px`);
}
document.addEventListener('DOMContentLoaded', () => {
  // 로고·버전·글꼴 크기가 바뀌어도 데스크톱 고정 메뉴가 헤더 뒤로 들어가지 않는다.
  const header = document.querySelector('.companion-app-header');
  if (header) {
    const syncHeaderHeight = () => document.documentElement.style.setProperty('--app-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
    syncHeaderHeight();
    if (typeof ResizeObserver === 'function') new ResizeObserver(syncHeaderHeight).observe(header);
    else window.addEventListener('resize', syncHeaderHeight);
  }
  window.visualViewport?.addEventListener('resize', updateCompanionViewport);
  window.visualViewport?.addEventListener('scroll', updateCompanionViewport);
  document.addEventListener('focusin', updateCompanionViewport);
  document.addEventListener('focusout', () => requestAnimationFrame(updateCompanionViewport));
  updateCompanionViewport();

  // 일정 카드의 더보기 팝오버 바깥 클릭 시 자동 닫힘
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.companion-spot-more')) {
      document.querySelectorAll('.companion-spot-more[open]').forEach(d => d.removeAttribute('open'));
    }
  });
});


// 현지어 기사님 카드(#modal-taxi-card)는 js/presentation/companion-modals-ui.js(SulsulTravel.CompanionModals)로 옮겼다(v2.2.8, 4단계).

// 긴급 SOS & 병원·약국 소통 카드(#modal-sos-emergency)는 js/presentation/companion-modals-ui.js(SulsulTravel.CompanionModals)로 옮겼다(v2.2.8, 4단계).

// 일일 예산 소진 속도(Burn-Rate)와 가계부 페이싱 HUD는 js/presentation/budget-pacing.js(SulsulTravel.BudgetPacing)로 옮겼다(v2.3.1, 4단계).

// 현장 퀵 캡슐(#modal-quick-capsule, 약 375줄)은 js/presentation/quick-capsule-ui.js(SulsulTravel.QuickCapsule)로 옮겼다(v2.2.9, 4단계).

// 여행 에디토리얼 매거진(#modal-story-magazine)은 js/presentation/companion-modals-ui.js(SulsulTravel.CompanionModals)로 옮겼다(v2.2.8, 4단계).
