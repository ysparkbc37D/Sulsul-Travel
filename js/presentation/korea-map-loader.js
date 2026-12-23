/* 국내 지도 경계선 늦게 받기 (v2.7.0, SulsulTravel.KoreaMapLoader).
 * 경계선(korea-map-paths.js, 약 295KB)은 방문 지도와 국내 여행 엽서에서만 쓴다. 받는 방법은 lazy-script.js가 맡는다(v2.7.5). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  T.KoreaMapLoader = T.LazyScript.create({
    templateId: 'lazy-korea-map-paths',
    code: 'KOREA_MAP',
    // main.js가 시작할 때 SulsulTravel 객체를 새로 만든다. 불러올 때의 객체를 붙잡지 않고 부를 때마다 찾는다.
    ready: () => Boolean(root.SulsulTravel?.KoreaMapPaths)
  });
})(window);
