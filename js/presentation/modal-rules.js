/* 창별 규칙 등록부 (v2.7.2, SulsulTravel.ModalRules).
 * 창을 여닫는 일은 js/app/modal-control.js가 하고, 그 창만의 사정은 창을 가진 화면 파일이 여기에 등록한다.
 *   busy()                저장·적용 중이면 알릴 글을 돌려준다. 닫지 않는다. 화면 안에서 이미 알리고 있으면 true만 돌려준다.
 *   dirty()               작성 중이면 true. 닫기 전에 확인한다.
 *   closeWith()           ✕·바깥·Esc로 닫을 때 이 절차로 대신 닫는다. 강제로 닫을 때(force)는 거치지 않는다.
 *   closeAlwaysWith(force) 강제로 닫을 때도 이 절차로 닫는다.
 *   closeViewer()         창 안에 크게 연 사진이 있으면 닫고 true를 돌려준다. 뒤로가기와 Esc는 창보다 사진을 먼저 닫는다.
 *   onOpening()·onOpened()  창이 보이기 직전·직후에 할 일
 *   onClosing()·onClosed()  창이 숨겨지기 직전·직후에 할 일
 * 이름이 틀리면 규칙이 조용히 빠지므로 모르는 이름과 중복 등록은 오류로 알린다. 창이 실제로 있는지는 경계 검사 UI02가 본다.
 * 등록은 파일을 불러올 때 한다. ui-actions.js처럼 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  if (T.ModalRules) return;
  const NAMES = Object.freeze(['busy', 'dirty', 'closeWith', 'closeAlwaysWith', 'closeViewer', 'onOpening', 'onOpened', 'onClosing', 'onClosed']);
  const NONE = Object.freeze({});
  const rules = new Map();

  function define(modalId, rule) {
    if (!/^modal-[a-z0-9-]+$/.test(String(modalId || ''))) throw new Error(`MODAL_RULE_ID: ${modalId}`);
    if (rules.has(modalId)) throw new Error(`MODAL_RULE_DUPLICATE: ${modalId}`);
    for (const [name, handler] of Object.entries(rule || {})) {
      if (!NAMES.includes(name) || typeof handler !== 'function') throw new Error(`MODAL_RULE_NAME: ${modalId}.${name}`);
    }
    rules.set(modalId, Object.freeze({ ...rule }));
  }
  const get = modalId => rules.get(modalId) || NONE;
  const ids = () => [...rules.keys()].sort();
  // 입력칸 가운데 하나라도 글이 있으면 true
  const filled = (...fieldIds) => fieldIds.some(id => Boolean(root.document.getElementById(id)?.value.trim()));

  // 사진 보기(viewerId)가 열려 있으면 닫는 closeViewer 규칙을 만든다.
  const viewer = (viewerId, close) => () => {
    const element = root.document.getElementById(viewerId);
    if (!element || element.hidden) return false;
    close();
    return true;
  };

  T.ModalRules = Object.freeze({ define, get, ids, filled, viewer });
})(typeof window !== 'undefined' ? window : globalThis);
