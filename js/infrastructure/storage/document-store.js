/* 문서 하나짜리 로컬 저장소 공용 엔진 (v2.6.7, 5단계: SulsulTravel.DocumentStore).
 * 방문 지역(place-store.js)과 에세이(essay-store.js)가 같은 코드를 따로 가지고 있던 것을 한곳으로 모았다. 두 파일은 설정만 넘긴다.
 * v2.6.6에서 재현한 유실 네 가지를 여기서 막는다(실록 172호).
 * 1. 다른 탭의 기록: 메모리 사본이 아니라 저장된 문서를 읽고 고치고 쓰는 일을 IndexedDB 트랜잭션 하나로 한다.
 * 2. 저장소가 막힌 동안의 기록: localStorage에 따로 두었다가, IndexedDB가 다시 열리면 항목별로 합친다. 합친 뒤에만 임시 문서를 치운다.
 * 3. 손상된 문서: 직전 정상본(backup_before_write)으로 되돌리고, 손상 원문은 corrupt_ 기록으로 남긴다. 손상 원문이 정상본을 덮지 않는다.
 * 4. 응답 없는 저장소: 여는 데 OPEN_TIMEOUT_MS를 넘기면 실패로 본다. 앱 시작은 이 저장소를 끝까지 기다리지 않는다(js/app/main.js).
 * updater는 트랜잭션 안에서 실행되므로 동기 함수여야 한다. */
(function (root) {
  'use strict';

  const DOC_KEY = 'doc';
  const BACKUP_KEY = 'backup_before_write';
  const OPEN_TIMEOUT_MS = 4000;
  const clone = value => JSON.parse(JSON.stringify(value));

  /* options
   *   dbName·storeName·lsKey  저장 위치. lsKey는 IndexedDB를 못 쓸 때의 문서다.
   *   errorPrefix·label       오류 코드 머리말과 콘솔 이름
   *   normalize(raw)          저장 모양 검증(null이면 빈 문서). 읽을 수 없으면 던진다.
   *   lists                   합칠 목록 [[필드, 식별 필드]]
   *   maps                    합칠 객체 필드 이름 */
  function create({ dbName, storeName, lsKey, errorPrefix, label, normalize, lists = [], maps = [] }) {
    const lsBackupKey = `${lsKey}_backup`;
    // IndexedDB에 문서를 쓴 적이 있다는 표시. 이 표시가 있는데 열지 못하면 '기존 기록을 못 읽는 상태'로 알린다.
    const adoptedKey = `${lsKey}_adopted`;
    let loaded = false;
    let mode = 'indexedDB';
    let degraded = false;
    let recovered = '';
    let merged = 0;
    let tail = Promise.resolve();
    let cache = null;

    const fail = code => new Error(`${errorPrefix}_${code}`);
    const hasIndexedDb = () => typeof root.indexedDB !== 'undefined' && typeof root.indexedDB?.open === 'function';
    const lsGet = key => { try { return root.localStorage?.getItem(key) ?? null; } catch (_) { return null; } };
    const lsSet = (key, value) => { if (!root.localStorage) throw fail('LS_UNAVAILABLE'); root.localStorage.setItem(key, value); };
    const lsRemove = key => { try { root.localStorage?.removeItem(key); } catch (_) {} };
    const markAdopted = () => { try { if (lsGet(adoptedKey) !== '1') lsSet(adoptedKey, '1'); } catch (_) {} };
    const isQuota = error => error?.name === 'QuotaExceededError' || error?.code === 22;
    const quotaError = cause => Object.assign(new Error('기기 저장 공간이 부족합니다. 사진이나 오래된 자료를 정리한 뒤 다시 저장해 주세요.'), { name: 'QuotaExceededError', cause });

    function enqueue(work) {
      const job = tail.then(() => work());
      tail = job.catch(() => {});
      return job;
    }

    function openDb() {
      if (!hasIndexedDb()) return Promise.reject(fail('DB_UNAVAILABLE'));
      return new Promise((resolve, reject) => {
        let settled = false, request;
        const finish = (done, value) => { if (settled) return false; settled = true; clearTimeout(timer); done(value); return true; };
        const timer = setTimeout(() => finish(reject, fail('DB_OPEN_TIMEOUT')), OPEN_TIMEOUT_MS);
        try { request = root.indexedDB.open(dbName, 1); } catch (error) { finish(reject, error); return; }
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName, { keyPath: 'key' });
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => db.close();
          if (!finish(resolve, db)) db.close(); // 시간이 지난 뒤에 열린 연결은 남겨 두지 않는다.
        };
        request.onerror = () => finish(reject, request.error || fail('DB_OPEN_FAILED'));
        request.onblocked = () => finish(reject, fail('DB_BLOCKED'));
      });
    }

    function parse(json) {
      if (typeof json !== 'string') return null;
      try { return normalize(JSON.parse(json)); } catch (_) { return null; }
    }

    // 막힌 동안 localStorage에 남긴 문서. IndexedDB 문서보다 새것일 때만 합친다(옛 이전본은 지운 항목을 되살리므로 합치지 않는다).
    function pendingLocal(current) {
      const local = parse(lsGet(lsKey));
      if (!local) return null;
      return !current || String(local.updatedAt || '') > String(current.updatedAt || '') ? local : null;
    }

    function mergeDocuments(base, extra) {
      const next = clone(base);
      let count = 0;
      for (const [field, idField] of lists) {
        const list = Array.isArray(next[field]) ? next[field] : (next[field] = []);
        const at = new Map(list.map((item, index) => [item[idField], index]));
        for (const item of extra[field] || []) {
          if (!at.has(item[idField])) { list.push(clone(item)); count++; continue; }
          const index = at.get(item[idField]);
          if (String(item.updatedAt || '') > String(list[index].updatedAt || '')) { list[index] = clone(item); count++; }
        }
      }
      for (const field of maps) next[field] = { ...(next[field] || {}), ...clone(extra[field] || {}) };
      return { document: normalize(next), count };
    }

    // 읽기·고치기·쓰기를 트랜잭션 하나로 한다. change(현재 문서)가 null을 돌려주면 쓰지 않는다(필요한 복구·합치기는 쓴다).
    async function transact(change) {
      let db;
      // 여는 단계의 실패는 이름이 무엇이든(브라우저마다 다르다) 저장소를 못 여는 것으로 본다.
      try { db = await openDb(); } catch (error) { throw Object.assign(fail('DB_UNREADABLE'), { cause: error, storageClosed: true }); }
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          let outcome = null, failure = null;
          const abort = error => { failure = error; try { tx.abort(); } catch (_) { reject(error); } };
          const docRequest = store.get(DOC_KEY), backupRequest = store.get(BACKUP_KEY);
          backupRequest.onsuccess = () => {
            try {
              const now = new Date().toISOString();
              const rawDoc = docRequest.result?.json, stored = parse(rawDoc);
              let current = stored, recovery = '';
              if (!stored && typeof rawDoc === 'string') {
                current = parse(backupRequest.result?.json);
                recovery = current ? 'backup' : 'empty';
                store.put({ key: `corrupt_${Date.now()}`, json: rawDoc, savedAt: now });
              }
              const local = pendingLocal(current);
              let mergedCount = 0;
              if (local) {
                if (current) { const result = mergeDocuments(current, local); current = result.document; mergedCount = result.count; }
                else { current = local; if (recovery) recovery = 'backup'; }
              }
              const base = current || normalize(null);
              const next = change(clone(base));
              const mustWrite = next !== null || recovery || local;
              if (!mustWrite) { outcome = { document: base, recovery, mergedCount, wrote: false, exists: Boolean(stored) }; return; }
              const payload = { ...normalize(next === null ? base : next), updatedAt: now };
              const json = JSON.stringify(payload);
              // 직전 정상본만 보관한다. 손상 원문은 위에서 따로 남겼다.
              if (stored) store.put({ key: BACKUP_KEY, json: rawDoc, savedAt: now });
              store.put({ key: DOC_KEY, json, savedAt: now });
              const verify = store.get(DOC_KEY);
              verify.onsuccess = () => {
                if (verify.result?.json !== json) abort(fail('DB_VERIFY_MISMATCH'));
                else outcome = { document: payload, recovery, mergedCount, wrote: true };
              };
            } catch (error) { abort(error); }
          };
          tx.oncomplete = () => resolve(outcome);
          tx.onabort = () => reject(failure || tx.error || fail('DB_WRITE_ABORTED'));
          tx.onerror = () => {};
        });
      } finally { db.close(); }
    }

    function accept(outcome) {
      mode = 'indexedDB'; degraded = false; loaded = true;
      cache = outcome.document;
      if (outcome.recovery) {
        recovered = outcome.recovery;
        console.warn(`[${label}] 손상된 문서를 따로 보관하고 ${outcome.recovery === 'backup' ? '직전 정상본으로 되돌렸습니다' : '빈 상태로 시작합니다'}.`);
      }
      merged += outcome.mergedCount;
      if (outcome.wrote || outcome.exists) markAdopted();
      // 임시 문서는 IndexedDB에 확정된 뒤에만 치운다.
      if (outcome.wrote && lsGet(lsKey) !== null) {
        try { lsSet(lsBackupKey, lsGet(lsKey)); } catch (_) {}
        lsRemove(lsKey);
      }
      return clone(cache);
    }

    function readLocal() {
      const raw = lsGet(lsKey);
      const document = parse(raw) || (raw !== null ? parse(lsGet(lsBackupKey)) : null);
      if (raw !== null && !parse(raw)) {
        recovered = document ? 'backup' : 'empty';
        try { lsSet(`${lsKey}_corrupt_${Date.now()}`, raw); } catch (_) {}
      }
      return document || normalize(null);
    }

    function writeLocal(document) {
      const payload = { ...normalize(document), updatedAt: new Date().toISOString() }, json = JSON.stringify(payload);
      const existing = lsGet(lsKey);
      if (parse(existing)) { try { lsSet(lsBackupKey, existing); } catch (_) {} }
      try { lsSet(lsKey, json); } catch (error) { throw isQuota(error) ? quotaError(error) : error; }
      if (lsGet(lsKey) !== json) throw fail('LS_VERIFY_MISMATCH');
      return payload;
    }

    function useLocal() {
      // 이번 실행에서 이미 읽어 둔 문서가 있으면 그 위에 이어 쓴다. 쓰는 도중 저장소가 막혔다고 화면이 비면 안 된다.
      const keep = mode === 'indexedDB' && loaded && cache;
      mode = 'localStorage';
      degraded = hasIndexedDb() && lsGet(adoptedKey) === '1';
      if (!keep) cache = readLocal();
      loaded = true;
      return cache;
    }

    // 저장소 자체를 열지 못한 실패만 임시 보관으로 돌린다. 저장 공간 부족과 검증 실패는 부른 쪽에 알린다.
    const isOpenFailure = error => error?.storageClosed === true ||
      ['InvalidStateError', 'SecurityError', 'UnknownError', 'NotFoundError', 'TransactionInactiveError'].includes(error?.name);

    async function run(change) {
      // updater가 던진 오류(입력 확인 등)는 저장소 실패와 섞지 않는다.
      let changeError = null;
      const guarded = (document, local = false) => {
        try { const result = change(document, local); return result === undefined ? document : result; }
        catch (error) { changeError = error; throw error; }
      };
      try { return accept(await transact(guarded)); }
      catch (error) {
        if (changeError) throw changeError;
        if (isQuota(error)) throw quotaError(error);
        if (hasIndexedDb() && !isOpenFailure(error)) throw error;
        const next = guarded(clone(useLocal()), true);
        if (next !== null) cache = writeLocal(next);
        return clone(cache);
      }
    }

    const load = () => enqueue(async () => {
      try { return await run(() => null); }
      catch (error) {
        console.warn(`[${label}] 저장된 문서를 읽지 못했습니다.`, error?.message || error);
        return clone(useLocal());
      }
    });

    const mutate = updater => {
      if (typeof updater !== 'function') return Promise.reject(new TypeError('UPDATER_REQUIRED'));
      return enqueue(() => run(updater));
    };

    // 전체 교체(백업 복원). 기존 문서를 못 읽는 상태에서 바꾸면 다음 실행에서 합쳐져 교체가 아니게 되므로 거절한다.
    const save = nextState => enqueue(() => {
      const next = normalize(nextState ?? null);
      return run((document, local) => {
        if (local && degraded) throw new Error('저장소를 열지 못해 교체하지 않았습니다. 앱을 다시 연 뒤 시도해 주세요.');
        return next;
      });
    });

    const getState = () => clone(cache || (cache = normalize(null)));
    // 목록이나 찾기처럼 자주 읽는 화면이 쓴다. 사진까지 통째로 복사하지 않는다. 받은 문서를 고치거나 들고 있지 않는다.
    const read = pick => pick(cache || (cache = normalize(null)));

    return Object.freeze({
      DB_NAME: dbName,
      LS_KEY: lsKey,
      load,
      getState,
      read,
      save,
      mutate,
      replaceAll: save,
      exportData: getState,
      isLoaded: () => loaded,
      getMode: () => mode,
      // degraded: 기존 기록을 못 읽어 임시 보관 중 · recovered: 이번 실행에서 손상 복구('backup'|'empty') · merged: 합친 항목 수
      health: () => ({ mode, degraded, recovered, merged })
    });
  }

  const api = Object.freeze({ create, OPEN_TIMEOUT_MS });
  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.DocumentStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
