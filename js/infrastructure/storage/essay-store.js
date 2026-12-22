/* 여행 에세이 전용 독립 로컬 저장소 (v2.6.6, 확장 2단계).
 * 여행 저장소·지역 저장소와 분리한다. 읽기·쓰기·복구 규칙은 공용 엔진 document-store.js에 있다(v2.6.7). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const engine = T.DocumentStore || (typeof require === 'function' ? require('./document-store.js') : null);
  const domain = () => root.SulsulTravel?.TravelEssays || (typeof require === 'function' ? require('../../domain/travel-essays.js') : null);

  const api = engine.create({
    dbName: 'sulsul-travel-essays-v1',
    storeName: 'essays',
    lsKey: 'st_essays_v1',
    errorPrefix: 'ESSAY',
    label: 'EssayStore',
    normalize: raw => domain().normalizeEssayState(raw),
    lists: [['essays', 'id']]
  });

  T.EssayStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
