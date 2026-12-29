/* 해외 주요국 세부 행정구역 경계선 늦게 받기 (v3.0.5, SulsulTravel.WorldSubregionsLoader).
 * 경계선(world-subregions-paths.js)은 방문 지도에서 해외 나라 세부 지도를 열 때만 받는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  T.WorldSubregionsLoader = T.LazyScript.create({
    templateId: 'lazy-world-subregions',
    code: 'WORLD_SUBREGIONS',
    ready: () => Boolean(root.SulsulTravel?.WorldSubregionsPaths)
  });
})(window);
