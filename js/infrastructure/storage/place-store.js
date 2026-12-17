/* 지역 객체 · 방문 기록 · 찜 전용 독립 로컬 저장소 (v2.6.4, 확장 1단계).
 * - 기존 여행 저장소(sulsul-travel-trips-v1 / st_trips_v2)와 완전히 분리해 기존 데이터를 건드리지 않는다.
 * - IndexedDB(sulsul-travel-places-v1)를 우선 사용하고, 쓸 수 없으면 localStorage(st_places_v1)로 자동 전환한다.
 * - 저장 전 직전 정상 데이터를 backup_before_write에 먼저 보관하고, 쓰기 후 다시 읽어 대조한다.
 * - 모든 변경은 직렬 큐(tail)를 거쳐 경합 덮어쓰기를 막는다. */
(function (root) {
  'use strict';

  const DB_NAME = 'sulsul-travel-places-v1';
  const STORE_NAME = 'places';
  const DOC_KEY = 'doc';
  const BACKUP_KEY = 'backup_before_write';
  const LS_KEY = 'st_places_v1';
  const LS_BACKUP_KEY = 'st_places_v1_backup';

  const placesDomain = () => root.SulsulTravel?.TravelPlaces || (typeof require === 'function' ? require('../../domain/travel-places.js') : null);
  const clone = value => JSON.parse(JSON.stringify(value));

  let loaded = false;
  let mode = 'indexedDB';
  let tail = Promise.resolve();
  let stateCache = null;

  function ensureCache() {
    if (!stateCache) {
      const domain = placesDomain();
      stateCache = domain ? domain.emptyState() : { schemaVersion: 1, customRegions: [], regionMeta: {}, visits: [], wishlist: [], updatedAt: '' };
    }
    return stateCache;
  }

  function normalizeState(raw) {
    const domain = placesDomain();
    return domain ? domain.normalizePlaceState(raw) : raw;
  }

  function hasIndexedDb() {
    return typeof root.indexedDB !== 'undefined' && typeof root.indexedDB.open === 'function';
  }

  function openDb() {
    if (!hasIndexedDb()) return Promise.reject(new Error('INDEXEDDB_UNAVAILABLE'));
    return new Promise((resolve, reject) => {
      let req;
      try {
        req = root.indexedDB.open(DB_NAME, 1);
      } catch (error) {
        reject(error);
        return;
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('PLACE_DB_OPEN_FAILED'));
      req.onblocked = () => reject(new Error('PLACE_DB_BLOCKED'));
    });
  }

  async function idbReadRecord(key) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error('PLACE_DB_READ_FAILED'));
      });
    } finally {
      db.close();
    }
  }

  async function idbWriteWithBackup(jsonText) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const existingReq = store.get(DOC_KEY);
        existingReq.onsuccess = () => {
          try {
            if (existingReq.result?.json) {
              store.put({ key: BACKUP_KEY, json: existingReq.result.json, savedAt: new Date().toISOString() });
            }
            store.put({ key: DOC_KEY, json: jsonText, savedAt: new Date().toISOString() });
          } catch (err) {
            try { tx.abort(); } catch (_) {}
            reject(err);
          }
        };
        existingReq.onerror = () => reject(existingReq.error || new Error('PLACE_DB_SNAPSHOT_FAILED'));
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('PLACE_DB_WRITE_FAILED'));
        tx.onabort = () => reject(tx.error || new Error('PLACE_DB_WRITE_ABORTED'));
      });
      const verified = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(DOC_KEY);
        req.onsuccess = () => resolve(req.result?.json === jsonText);
        req.onerror = () => reject(req.error || new Error('PLACE_DB_VERIFY_FAILED'));
      });
      if (!verified) throw new Error('PLACE_DB_VERIFY_MISMATCH');
    } finally {
      db.close();
    }
  }

  function lsGet(key) {
    try { return root.localStorage?.getItem(key) ?? null; } catch (_) { return null; }
  }

  function lsSet(key, value) {
    if (!root.localStorage) throw new Error('LOCALSTORAGE_UNAVAILABLE');
    root.localStorage.setItem(key, value);
  }

  function lsWriteWithBackup(jsonText) {
    const existing = lsGet(LS_KEY);
    if (existing !== null) {
      try { lsSet(LS_BACKUP_KEY, existing); } catch (_) {}
    }
    lsSet(LS_KEY, jsonText);
    if (lsGet(LS_KEY) !== jsonText) throw new Error('PLACE_LS_VERIFY_MISMATCH');
  }

  function enqueue(work) {
    const job = tail.then(() => work());
    tail = job.catch(() => {});
    return job;
  }

  function preserveCorruptRaw(raw) {
    if (typeof raw !== 'string' || !raw) return;
    try { lsSet(`${LS_KEY}_corrupt_${Date.now()}`, raw); } catch (_) {}
  }

  async function load() {
    return enqueue(async () => {
      let rawJson = null;
      if (hasIndexedDb()) {
        try {
          const rec = await idbReadRecord(DOC_KEY);
          mode = 'indexedDB';
          if (rec && typeof rec.json === 'string') {
            rawJson = rec.json;
          } else {
            // 최초 실행 시 localStorage 폴백에 이미 기록이 있으면 IndexedDB로 무손실 이전
            const lsRaw = lsGet(LS_KEY);
            if (lsRaw) rawJson = lsRaw;
          }
        } catch (_) {
          mode = 'localStorage';
          rawJson = lsGet(LS_KEY);
        }
      } else {
        mode = 'localStorage';
        rawJson = lsGet(LS_KEY);
      }

      if (!rawJson) {
        stateCache = normalizeState(null);
        loaded = true;
        return clone(stateCache);
      }

      try {
        const parsed = JSON.parse(rawJson);
        stateCache = normalizeState(parsed);
      } catch (error) {
        preserveCorruptRaw(rawJson);
        console.warn('[PlaceStore] 손상된 지역 데이터를 보존하고 빈 상태로 시작합니다.', error);
        stateCache = normalizeState(null);
      }
      loaded = true;
      return clone(stateCache);
    });
  }

  async function persistNormalized(normalized) {
    const payload = { ...normalized, updatedAt: new Date().toISOString() };
    const jsonText = JSON.stringify(payload);
    if (mode === 'indexedDB' && hasIndexedDb()) {
      try {
        await idbWriteWithBackup(jsonText);
      } catch (error) {
        // IndexedDB 환경 자체가 막힌 경우에만 localStorage 폴백 시도 (QuotaExceeded 등은 그대로 실패 전파)
        if (error?.name === 'QuotaExceededError') throw error;
        try {
          lsWriteWithBackup(jsonText);
          mode = 'localStorage';
        } catch (_) {
          throw error;
        }
      }
    } else {
      lsWriteWithBackup(jsonText);
      mode = 'localStorage';
    }
    stateCache = payload;
    loaded = true;
    return clone(stateCache);
  }

  async function save(nextState) {
    return enqueue(async () => {
      const normalized = normalizeState(nextState);
      return persistNormalized(normalized);
    });
  }

  async function mutate(updater) {
    if (typeof updater !== 'function') throw new TypeError('UPDATER_REQUIRED');
    return enqueue(async () => {
      if (!loaded) {
        // 부팅 전 호출 시 기존 저장분 먼저 읽기
        let rawJson = null;
        if (hasIndexedDb()) {
          try {
            const rec = await idbReadRecord(DOC_KEY);
            if (rec?.json) rawJson = rec.json;
          } catch (_) {}
        }
        if (!rawJson) rawJson = lsGet(LS_KEY);
        if (rawJson) {
          try { stateCache = normalizeState(JSON.parse(rawJson)); } catch (_) { stateCache = normalizeState(null); }
        } else {
          stateCache = normalizeState(null);
        }
      }
      const draft = clone(ensureCache());
      const result = updater(draft);
      const next = normalizeState(result === undefined ? draft : result);
      return persistNormalized(next);
    });
  }

  async function replaceAll(importedPlaces) {
    return save(importedPlaces || null);
  }

  function getState() {
    return clone(ensureCache());
  }

  function exportData() {
    return getState();
  }

  function isLoaded() {
    return loaded;
  }

  function getMode() {
    return mode;
  }

  const api = Object.freeze({
    DB_NAME,
    LS_KEY,
    load,
    getState,
    save,
    mutate,
    replaceAll,
    exportData,
    isLoaded,
    getMode
  });

  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.PlaceStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
