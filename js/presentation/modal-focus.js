/* 창의 키보드 초점과 화면 읽기 이름 (v2.8.0, SulsulTravel.ModalFocus).
 * v2.7.9까지는 창을 열어도 초점이 뒤 화면에 남아, 키보드로는 창에 들어갈 수 없었고 화면 읽기 프로그램은 창이 열린 줄 몰랐다.
 *   opened(id)  창에 '대화상자' 역할과 이름을 붙이고 초점을 창으로 옮긴다. 입력칸이 아니라 창 자체로 옮겨 휴대폰 키보드가 뜨지 않게 한다.
 *   closed(id)  창을 연 버튼으로 초점을 돌려준다. 목록을 다시 그려 그 버튼이 새로 만들어졌으면 같은 동작의 버튼을 찾는다.
 * Tab은 맨 위 창 안에서만 돈다. 되돌리기 막대(undo-delete.js)가 떠 있으면 창 다음 차례로 넣는다.
 * 큰 계획 상세(plan-block-detail-page)는 화면 전체를 덮으므로 창과 같이 다룬다.
 * openModal·closeModal(js/app/modal-control.js)이 부르므로 화면 파일은 따로 할 일이 없다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const PAGE_ID = 'plan-block-detail-page';
  const TABBABLE = 'a[href],button,input,select,textarea,summary,audio[controls],video[controls],[contenteditable="true"],[tabindex]';
  const openers = new Map();
  let titleSequence = 0, undoReturn = null;
  const $ = id => root.document.getElementById(id);
  const boxOf = modal => modal.querySelector('.sheet-box') || modal;
  const visible = element => !!element?.isConnected && element.getClientRects().length > 0 && root.getComputedStyle(element).visibility !== 'hidden';
  const tabbable = container => [...container.querySelectorAll(TABBABLE)].filter(element => element.tabIndex >= 0 && !element.disabled && !element.closest('[inert]') && visible(element));
  const bar = () => { const element = $('undo-bar'); return element && !element.hidden ? element : null; };

  // 맨 위 창. 여러 창이 겹치면 나중에 연 것이다(문서 순서가 아니다).
  function top() {
    const id = T.MobileNavigation?.topModal();
    if (id) return $(id);
    const page = $(PAGE_ID);
    return page && !page.classList.contains('hidden') ? page : null;
  }

  function describe(modal) {
    const box = boxOf(modal);
    const dialog = modal.matches('[role="dialog"],[role="alertdialog"]') ? modal : modal.querySelector('[role="dialog"],[role="alertdialog"]') || box;
    if (!dialog.hasAttribute('role')) dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    if (dialog.getAttribute('aria-label') || $(dialog.getAttribute('aria-labelledby') || '')) return;
    const heading = [...modal.querySelectorAll('h1,h2,h3,h4')].find(element => element.textContent.trim());
    if (!heading) return;
    if (!heading.id) heading.id = `dialog-title-${++titleSequence}`;
    dialog.setAttribute('aria-labelledby', heading.id);
  }

  // 다시 그린 뒤에도 같은 버튼을 찾기 위한 표시: 아이디, 없으면 동작 이름과 data-* 값
  function describeOpener(element) {
    if (!element || element === root.document.body || element === root.document.documentElement) return null;
    const data = Object.entries(element.dataset || {}).map(([key, value]) => `${key}=${value}`).sort().join('|');
    return { element, id: element.id, action: element.dataset?.onClick || '', data };
  }
  function findOpener(opener) {
    if (!opener) return null;
    if (visible(opener.element)) return opener.element;
    if (opener.id && visible($(opener.id))) return $(opener.id);
    if (!opener.action) return null;
    return [...root.document.querySelectorAll('[data-on-click]')].find(element => element.dataset.onClick === opener.action &&
      Object.entries(element.dataset).map(([key, value]) => `${key}=${value}`).sort().join('|') === opener.data && visible(element)) || null;
  }

  function opened(id) {
    const modal = $(id);
    if (!modal) return;
    describe(modal);
    const active = root.document.activeElement;
    if (modal.contains(active)) return;
    openers.set(id, describeOpener(active));
    const box = boxOf(modal);
    if (!box.hasAttribute('tabindex')) box.tabIndex = -1;
    box.focus({ preventScroll: true });
  }

  function closed(id) {
    const modal = $(id), opener = openers.get(id), active = root.document.activeElement;
    openers.delete(id);
    // 닫힌 창 안의 버튼으로 연 다른 창이 남아 있으면, 그 창은 이 창을 연 버튼으로 돌려준다.
    for (const [other, value] of openers) if (value && modal?.contains(value.element)) openers.set(other, opener || null);
    // 닫히면서 다른 곳(새로 연 창·입력칸)으로 초점이 옮겨 갔으면 그대로 둔다.
    if (active && active !== root.document.body && !modal?.contains(active) && visible(active)) return;
    // 키보드로 지웠으면 바로 되돌릴 수 있게 되돌리기 버튼으로 보낸다. 다시 그린 목록에서 같은 순번의 버튼은 이미 다음 항목의 것이다.
    if (byKeyboard && opener && !visible(opener.element) && bar()) { undoReturn = opener; $('undo-bar-action').focus({ preventScroll: true }); return; }
    const layer = top(), target = findOpener(opener);
    if (target && (!layer || layer.contains(target))) {
      // 입력칸으로 돌아가면 휴대폰 키보드가 다시 떠서 화면을 가린다. 입력칸은 키보드로 쓰는 중일 때만 돌려준다.
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || byKeyboard) { target.focus({ preventScroll: true }); return; }
    }
    if (layer) boxOf(layer).focus({ preventScroll: true });
  }

  // 되돌리기 막대가 사라질 때: 지운 자리의 버튼(되돌렸으면 그 항목, 아니면 다음 항목)이나 열린 창으로 보낸다.
  function leaveUndoBar() {
    const layer = top(), target = findOpener(undoReturn);
    undoReturn = null;
    if (target && (!layer || layer.contains(target))) target.focus({ preventScroll: true });
    else if (layer) boxOf(layer).focus({ preventScroll: true });
  }

  let byKeyboard = false;
  function onKeydown(event) {
    byKeyboard = true;
    if (event.key !== 'Tab' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const layer = top();
    if (!layer) return;
    const inside = tabbable(layer), extra = bar() ? tabbable(bar()) : [], ring = [...inside, ...extra];
    if (!ring.length) { event.preventDefault(); boxOf(layer).focus({ preventScroll: true }); return; }
    const active = root.document.activeElement, index = ring.indexOf(active), step = event.shiftKey ? -1 : 1;
    // 창 자체나 창 안의 글(순서에 없는 요소)에서는 브라우저가 다음 요소를 고른다. 첫 요소 앞으로 나가려 할 때만 막는다.
    if (index < 0 && layer.contains(active) && active !== boxOf(layer)) return;
    const next = index < 0 ? (event.shiftKey ? ring.length - 1 : 0) : (index + step + ring.length) % ring.length;
    // 창 안에서 바로 옆으로 가는 것은 브라우저에 맡긴다(라디오 묶음·스크롤 등).
    if (index >= 0 && index < inside.length && next < inside.length && next === index + step) return;
    event.preventDefault();
    ring[next].focus();
  }

  if (root.document?.addEventListener) {
    root.document.addEventListener('keydown', onKeydown, true);
    root.document.addEventListener('pointerdown', () => { byKeyboard = false; }, true);
  }
  T.ModalFocus = Object.freeze({ opened, closed, leaveUndoBar, top });
})(typeof window !== 'undefined' ? window : globalThis);
