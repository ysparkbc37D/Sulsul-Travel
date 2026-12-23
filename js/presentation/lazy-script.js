/* 늦게 받는 스크립트의 공용 부품 (v2.7.5, SulsulTravel.LazyScript).
 * 앱을 시작할 때 필요 없는 큰 자료(지도 경계선, 변경 이력)를 처음 쓸 때 한 번 받는다.
 * - 주소와 무결성 해시는 index.html의 <template id="lazy-..."> 안에 있다. template 안의 스크립트는 실행되지 않고,
 *   버전 올리기와 update-asset-integrity가 다른 스크립트와 함께 고친다.
 * - 서비스 워커가 설치할 때 미리 받아 두므로 설치한 뒤에는 오프라인에서도 열린다.
 * - 실패하거나 응답이 없으면 거절하고, 다시 부르면 처음부터 다시 받는다.
 * create({ templateId, ready, code, timeoutMs }) → { ready, load }. ready()는 자료가 준비됐는지 부를 때마다 확인하는 함수다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const TIMEOUT_MS = 20000;

  function request({ templateId, ready, code, timeoutMs }) {
    return new Promise((resolve, reject) => {
      const source = document.getElementById(templateId)?.content.querySelector('script');
      if (!source) { reject(new Error(`${code}_SOURCE_MISSING`)); return; }
      const script = document.createElement('script');
      script.src = source.getAttribute('src');
      if (source.integrity) script.integrity = source.integrity;
      const timer = setTimeout(() => finish(new Error(`${code}_TIMEOUT`)), timeoutMs);
      function finish(error) {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        if (ready()) resolve(); else reject(error || new Error(`${code}_UNAVAILABLE`));
      }
      script.onload = () => finish();
      script.onerror = () => finish(new Error(`${code}_UNAVAILABLE`));
      document.head.appendChild(script);
    });
  }

  function create({ templateId, ready, code, timeoutMs = TIMEOUT_MS }) {
    if (!templateId || typeof ready !== 'function' || !code) throw new Error('LAZY_SCRIPT_OPTIONS');
    let pending = null;
    function load() {
      if (ready()) return Promise.resolve();
      pending ??= request({ templateId, ready, code, timeoutMs }).finally(() => { pending = null; });
      return pending;
    }
    return Object.freeze({ ready, load });
  }

  T.LazyScript = Object.freeze({ create });
})(window);
