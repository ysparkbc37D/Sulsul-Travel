import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// 공용 문서 저장소(js/infrastructure/storage/document-store.js). IndexedDB 트랜잭션 동작은 tests/document-store.browser.cjs가 실제 브라우저로 본다.
const source = readFileSync(new URL('../js/infrastructure/storage/document-store.js', import.meta.url), 'utf8');
function create({ indexedDB, storage = new Map(), quota = false } = {}) {
  const context = { console: { warn() {} }, setTimeout, clearTimeout, indexedDB, localStorage: {
    getItem: key => storage.has(key) ? storage.get(key) : null,
    setItem: (key, value) => { if (quota && key === 'ls') throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); storage.set(key, String(value)); },
    removeItem: key => storage.delete(key)
  } };
  vm.runInNewContext(source, context);
  const store = context.SulsulTravel.DocumentStore.create({ dbName: 'db', storeName: 's', lsKey: 'ls', errorPrefix: 'T', label: 'T', lists: [['items', 'id']],
    normalize: raw => { if (raw && !Array.isArray(raw.items)) throw new Error('BAD'); return { items: raw?.items || [], updatedAt: raw?.updatedAt || '' }; } });
  return { store, storage };
}
const add = id => draft => { draft.items.push({ id }); return draft; };
const ids = document => [...document.items].map(item => item.id);

test('IndexedDB가 없으면 기기 문서로 읽고 쓰며 직전본을 남긴다', async () => {
  const { store, storage } = create();
  await store.load(); await store.mutate(add('a')); await store.mutate(add('b'));
  assert.deepEqual(ids(await store.load()), ['a', 'b']);
  assert.deepEqual(ids(JSON.parse(storage.get('ls_backup'))), ['a']);
  assert.equal(store.getMode(), 'localStorage');
  assert.equal(store.health().degraded, false, '처음부터 IndexedDB가 없으면 임시 보관이 아니다');
});

test('동시에 부른 저장은 줄을 서고, 받은 사본을 바꿔도 저장본은 그대로다', async () => {
  const { store } = create();
  await Promise.all(['a', 'b', 'c'].map(id => store.mutate(add(id))));
  store.getState().items.length = 0;
  assert.deepEqual(ids(store.getState()), ['a', 'b', 'c']);
});

test('updater의 오류와 저장 공간 부족은 부른 쪽에 알리고 저장본을 바꾸지 않는다', async () => {
  const { store } = create();
  await store.mutate(add('a'));
  await assert.rejects(store.mutate(() => { throw new Error('입력 확인'); }), /입력 확인/);
  await assert.rejects(store.mutate(null), /UPDATER_REQUIRED/);
  assert.deepEqual(ids(await store.load()), ['a']);
  await assert.rejects(create({ quota: true }).store.mutate(add('a')), error => error.name === 'QuotaExceededError' && /저장 공간/.test(error.message));
});

test('열리지 않는 IndexedDB: 새 기록은 임시 보관하고 전체 교체는 거절한다', async () => {
  const storage = new Map([['ls_adopted', '1']]);
  const { store } = create({ storage, indexedDB: { open() { throw new Error('BLOCKED'); } } });
  await store.load();
  assert.equal(store.health().degraded, true);
  await store.mutate(add('a'));
  assert.deepEqual(ids(JSON.parse(storage.get('ls'))), ['a']);
  await assert.rejects(store.replaceAll({ items: [] }), /다시 연 뒤/);
});

test('손상된 기기 문서는 직전본으로 되돌리고 원문을 남긴다', async () => {
  const storage = new Map([['ls', '{"items":['], ['ls_backup', '{"items":[{"id":"a"}]}']]);
  const { store } = create({ storage });
  assert.deepEqual(ids(await store.load()), ['a']);
  assert.equal(store.health().recovered, 'backup');
  assert.ok([...storage].some(([key, value]) => key.startsWith('ls_corrupt_') && value === '{"items":['));
  await store.mutate(add('b'));
  assert.deepEqual(ids(JSON.parse(storage.get('ls_backup'))), ['a'], '손상 원문이 직전본을 덮지 않는다');
});
