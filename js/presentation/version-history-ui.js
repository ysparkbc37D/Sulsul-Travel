/* 변경 이력 창 (v2.7.5, SulsulTravel.VersionHistoryUI).
 * 이력 자료(js/content/version-history.js)는 앱을 시작할 때 받지 않고 창을 처음 열 때 받는다.
 * 창은 바로 열고 자료가 오면 채운다. 받지 못하면 까닭과 다시 받기 버튼을 보인다. 글은 모두 textContent로 넣는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const MODAL_ID = 'modal-version-history', FIRST_COUNT = 20;
  const loader = T.LazyScript.create({
    templateId: 'lazy-version-history',
    code: 'VERSION_HISTORY',
    ready: () => Array.isArray(root.SulsulTravel?.VersionHistory)
  });
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // `코드`와 **굵게**만 태그로 바꾼다. 나머지는 HTML처럼 보여도 글자 그대로 둔다. 굵은 글 안에 코드가 들어 있을 수 있다.
  function appendInline(target, text) {
    for (const part of String(text).split(/(\*\*.+?\*\*)/)) {
      if (!part) continue;
      const bold = part.length > 4 && part.startsWith('**') && part.endsWith('**');
      const holder = bold ? target.appendChild(element('b')) : target;
      for (const piece of (bold ? part.slice(2, -2) : part).split(/(`[^`]+`)/)) {
        if (!piece) continue;
        if (piece.length > 2 && piece.startsWith('`') && piece.endsWith('`')) holder.append(element('code', '', piece.slice(1, -1)));
        else holder.append(piece);
      }
    }
  }

  function entryNode(entry) {
    const item = element('li', 'version-entry'), head = element('div', 'version-entry-head');
    const current = entry.version === APP_VER;
    if (current) item.classList.add('is-current');
    head.append(element('span', 'version-entry-number', `v${entry.version}`));
    if (current) head.append(element('span', 'version-entry-now', '지금 버전'));
    const time = element('time', '', entry.date);
    time.dateTime = entry.date;
    head.append(time);
    item.append(head, element('h4', '', entry.title));
    for (const paragraph of entry.body) {
      const p = element('p');
      appendInline(p, paragraph);
      item.append(p);
    }
    return item;
  }

  function renderList(container, focusFrom = -1) {
    const entries = root.SulsulTravel.VersionHistory, showAll = focusFrom >= 0;
    const list = element('ol', 'version-list');
    (showAll ? entries : entries.slice(0, FIRST_COUNT)).forEach(entry => list.append(entryNode(entry)));
    container.replaceChildren(list);
    container.setAttribute('aria-busy', 'false');
    if (!showAll && entries.length > FIRST_COUNT) {
      const more = element('button', 'companion-button version-more', `이전 기록 ${entries.length - FIRST_COUNT}개 더 보기`);
      more.type = 'button';
      more.dataset.onClick = 'versionHistory.showAll';
      container.append(more);
    }
    if (showAll) {
      // 누른 버튼이 사라지므로 이어지는 첫 기록으로 초점을 옮긴다.
      const next = list.children[focusFrom];
      if (next) { next.tabIndex = -1; next.focus({ preventScroll: true }); }
    }
  }

  function renderStatus(container, message, retry) {
    const box = element('div', 'version-status');
    box.setAttribute('role', 'status');
    box.append(element('p', '', message));
    if (retry) {
      const button = element('button', 'companion-button', '다시 받기');
      button.type = 'button';
      button.dataset.onClick = 'versionHistory.retry';
      box.append(button);
    }
    container.replaceChildren(box);
    container.setAttribute('aria-busy', String(!retry));
  }

  async function fill() {
    const container = document.getElementById('version-history-list');
    if (!container) return;
    if (!loader.ready()) renderStatus(container, '변경 이력을 받는 중입니다…', false);
    try { await loader.load(); } catch (error) {
      console.warn('[version-history]', error?.message || error);
      renderStatus(container, '변경 이력을 받지 못했습니다. 인터넷 연결을 확인해 주세요.', true);
      return;
    }
    renderList(container);
    container.scrollTop = 0;
  }

  function open(fromModalId) {
    if (fromModalId) closeModal(fromModalId, true);
    openModal(MODAL_ID);
    return fill();
  }

  T.UiActions.define('versionHistory', {
    open: el => {
      // 여행 도구 메뉴 안의 버튼이면 메뉴를 접고 연다.
      const menu = el?.closest?.('details');
      if (menu) menu.open = false;
      return open(el?.dataset?.closeModal || '');
    },
    retry: () => fill(),
    showAll: () => renderList(document.getElementById('version-history-list'), FIRST_COUNT)
  });
  T.VersionHistoryUI = Object.freeze({ open });
})(window);
