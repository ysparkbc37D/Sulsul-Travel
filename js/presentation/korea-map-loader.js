/* 국내 지도 경계선 늦게 받기 (v2.7.0, SulsulTravel.KoreaMapLoader).
 * 경계선(korea-map-paths.js, 약 295KB)은 방문 지도와 국내 여행 엽서에서만 쓴다. 앱 시작 때 받지 않고 처음 열 때 한 번 받는다.
 * - 주소와 무결성 해시는 index.html의 <template id="lazy-korea-map-paths"> 안에 있다. 버전 올리기와 update-asset-integrity가 다른 스크립트와 함께 고친다.
 * - 서비스 워커가 설치할 때 미리 받아 두므로 설치한 뒤에는 오프라인에서도 열린다.
 * - 실패하거나 응답이 없으면 거절하고, 다시 부르면 처음부터 다시 받는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const TIMEOUT_MS = 20000;
  let pending = null;

  // main.js가 시작할 때 SulsulTravel 객체를 새로 만든다. 불러올 때의 객체를 붙잡지 않고 부를 때마다 찾는다.
  const ready = () => Boolean(root.SulsulTravel?.KoreaMapPaths);

  function request() {
    return new Promise((resolve, reject) => {
      const source = document.getElementById('lazy-korea-map-paths')?.content.querySelector('script');
      if (!source) { reject(new Error('KOREA_MAP_SOURCE_MISSING')); return; }
      const script = document.createElement('script');
      script.src = source.getAttribute('src');
      if (source.integrity) script.integrity = source.integrity;
      const timer = setTimeout(() => finish(new Error('KOREA_MAP_TIMEOUT')), TIMEOUT_MS);
      function finish(error) {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        if (ready()) resolve(); else reject(error || new Error('KOREA_MAP_UNAVAILABLE'));
      }
      script.onload = () => finish();
      script.onerror = () => finish(new Error('KOREA_MAP_UNAVAILABLE'));
      document.head.appendChild(script);
    });
  }

  function load() {
    if (ready()) return Promise.resolve();
    pending ??= request().finally(() => { pending = null; });
    return pending;
  }

  T.KoreaMapLoader = Object.freeze({ ready, load });
})(window);
