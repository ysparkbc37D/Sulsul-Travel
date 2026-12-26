/* 세계 지도 밑그림 늦게 받기 (v3.0.1, SulsulTravel.WorldMapLoader).
 * 밑그림(world-map.js, 약 104KB)은 방문 지도의 해외 쪽에서만 쓴다. 받는 방법은 lazy-script.js가 맡는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  T.WorldMapLoader = T.LazyScript.create({
    templateId: 'lazy-world-map',
    code: 'WORLD_MAP',
    ready: () => Boolean(root.SulsulTravel?.WorldMap)
  });
})(window);
