/* 지역 객체 · 방문 기록 · 찜 전용 독립 로컬 저장소 (v2.6.4, 확장 1단계).
 * 여행 저장소(sulsul-travel-trips-v1 / st_trips_v2)와 분리한다. 읽기·쓰기·복구 규칙은 공용 엔진 document-store.js에 있다(v2.6.7). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const engine = T.DocumentStore || (typeof require === 'function' ? require('./document-store.js') : null);
  const domain = () => root.SulsulTravel?.TravelPlaces || (typeof require === 'function' ? require('../../domain/travel-places.js') : null);

  const api = engine.create({
    dbName: 'sulsul-travel-places-v1',
    storeName: 'places',
    lsKey: 'st_places_v1',
    errorPrefix: 'PLACE',
    label: 'PlaceStore',
    normalize: raw => domain().normalizePlaceState(raw),
    lists: [['customRegions', 'id'], ['visits', 'id'], ['wishlist', 'regionId']],
    maps: ['regionMeta']
  });

  T.PlaceStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
