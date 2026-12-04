/* 워크스페이스 머리글과 여행 도구 메뉴 (v2.4.7, 계획 4단계 38차: SulsulTravel.WorkspaceHeader).
 * 머리글의 내 여행(허브) 버튼·주요 탭·'준비'·'동행·백업'은 셸 동작(shell.switchView·shell.switchTab)을 쓰고,
 * 여행 제목 전체 보기는 workspace.readTitle이다. 제목(h2 role="button")의 Enter·Space는 ui-actions.js가 버튼처럼 click으로 바꾼다.
 * 여행 도구 메뉴(details.travel-tools)는 여기 한곳에서 닫는다: 도구를 고르면, 메뉴 바깥을 누르면, 열린 창이 없을 때 Esc를 누르면 닫는다.
 * v2.4.6까지는 도구마다 스스로 메뉴를 닫아야 했는데 통계·환율·회화·공유가 빠져, 그 창을 닫은 뒤에도 메뉴가 열린 채
 * 머리글과 화면 위쪽(390px 화면에서 약 290×278px)을 가렸다. 가려진 여행 날짜를 누르면 메뉴의 긴급 SOS가 눌렸고, 바깥 누름·Esc로도 닫히지 않았다.
 * 셸의 getActiveTrip·openReadableText는 부를 때 찾는다. 불러올 때는 동작만 등록하고, 문서 이벤트는 문서가 있을 때만 단다
 * (경계 검사 UI02가 동작 등록을 문서 없는 Node vm에서 읽는다). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const MENU = 'details.travel-tools';

  function toolsMenu() {
    return root.document ? root.document.querySelector(MENU) : null;
  }

  // 열려 있으면 닫는다. focus를 주면 메뉴 머리(summary)로 초점을 돌린다(Esc로 닫을 때).
  function closeToolsMenu({ focus = false } = {}) {
    const menu = toolsMenu();
    if (!menu || !menu.open) return false;
    menu.open = false;
    if (focus) menu.querySelector('summary')?.focus({ preventScroll: true });
    return true;
  }

  function readTitle() {
    const trip = getActiveTrip();
    if (!trip) return false;
    openReadableText('여행 제목', trip.title || '');
    return true;
  }

  // 메뉴 안의 도구를 고르거나 메뉴 바깥을 누르면 닫는다. 도구의 동작은 ui-actions.js의 문서 처리기가 먼저 실행한다.
  // 메뉴 머리(summary)를 누르는 것은 브라우저가 여닫으므로 건드리지 않는다.
  function onDocumentClick(event) {
    const menu = toolsMenu();
    if (!menu || !menu.open) return;
    const target = event.target && event.target.nodeType === 1 ? event.target : event.target?.parentElement;
    if (!target) return;
    if (!menu.contains(target)) { menu.open = false; return; }
    if (target.closest('summary')) return;
    if (target.closest('button, a')) menu.open = false;
  }

  // 열린 창이 있으면 Esc는 셸이 창부터 닫는다. 창이 없을 때만 메뉴를 닫는다.
  function onDocumentKeydown(event) {
    if (event.key !== 'Escape') return;
    const menu = toolsMenu();
    if (!menu || !menu.open) return;
    if (root.document.querySelector('.sheet-container:not(.sheet-closed)')) return;
    closeToolsMenu({ focus: true });
  }

  if (root.document && typeof root.document.addEventListener === 'function') {
    root.document.addEventListener('click', onDocumentClick);
    root.document.addEventListener('keydown', onDocumentKeydown);
  }

  T.UiActions.define('workspace', {
    readTitle: () => readTitle()
  });

  T.WorkspaceHeader = Object.freeze({ readTitle, closeToolsMenu });
})(typeof window !== 'undefined' ? window : globalThis);
