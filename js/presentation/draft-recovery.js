/* 앱이 꺼져도 쓰던 글 되살리기 (v2.8.2, SulsulTravel.DraftRecovery).
 * 여행 중에는 사진을 찍거나 다른 앱을 쓰는 사이 휴대폰이 앱을 끄는 일이 잦다. v2.8.1까지는 저장하지 않은 글이 메모리에만 있어 함께 사라졌다.
 *   define(kind, { modal, label, read, restore, active })
 *     modal      이 글을 쓰는 창. 창이 없는 화면(하루 회고)은 비워 둔다.
 *     read()     지금 쓰는 내용을 작은 객체로 돌려준다. 남길 글이 없으면 null. 사진은 넣지 않고 photoCount만 적는다.
 *     restore(d) 그 여행과 창을 다시 열어 내용을 채운다. 여행이나 기록이 없으면 false.
 *     active()   창이 닫혀 있어도 쓰는 중인지(지도에서 지역 고르기). 없으면 창이 열려 있을 때만이다.
 * 입력이 멈추고 0.4초 뒤와 화면이 가려질 때 이 기기(localStorage)에 적는다. 저장하거나 창을 닫으면 바로 지운다.
 * 다음에 앱을 열면 화면 아래에서 묻는다. 묻지 않고 여행에 저장하지는 않는다. 공유·백업에도 들어가지 않는다.
 * 창을 연 직후의 내용(baseline)과 같으면 적지 않는다. 고치지 않은 기록을 '쓰던 글'로 묻지 않기 위해서다.
 *   changed(kind) 창을 연 뒤 고친 것이 있는지. 닫기 전에 묻는 규칙(ModalRules의 dirty)이 같은 기준을 쓴다(v3.0.2).
 * 다른 창에서 쓰고 있는 글을 가져오지 않도록, 쓰는 동안 Web Locks로 표시를 걸어 둔다. 앱이 꺼지면 브라우저가 풀어 준다(실록 187호). */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const KEY = 'st_unsaved_drafts_v1', WAIT_MS = 400, KEEP_MS = 30 * 24 * 60 * 60 * 1000, MAX_CHARS = 200000;
  const owner = root.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  const kinds = new Map(), baselines = new Map(), opening = new Map(), written = new Map();
  const snoozed = new Set(), watched = new Set();
  let timer = null, offered = null, releaseLock = null, askNext = false;
  const $ = id => root.document.getElementById(id);
  const slotId = kind => `${kind}:${owner}`, lockName = value => `st-draft-${value}`;

  function define(kind, definition) {
    if (kinds.has(kind)) throw new Error(`DRAFT_KIND_DUPLICATE: ${kind}`);
    if (typeof definition.read !== 'function' || typeof definition.restore !== 'function' || !definition.label) throw new Error(`DRAFT_KIND: ${kind}`);
    kinds.set(kind, Object.freeze({ ...definition }));
  }

  // ---- 보관 ----
  function load() {
    try { const value = JSON.parse(root.localStorage.getItem(KEY) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
    catch (_) { return {}; }
  }
  function store(slots) {
    try { if (Object.keys(slots).length) root.localStorage.setItem(KEY, JSON.stringify(slots)); else root.localStorage.removeItem(KEY); return true; }
    catch (error) { console.warn('[쓰던 글 보관]', error?.name || error); return false; }
  }
  function removeSlot(id) { const slots = load(); if (id in slots) { delete slots[id]; store(slots); } }

  // 쓰는 동안만 잡는다. 늘 잡고 있으면 브라우저가 이 화면을 뒤로가기 보관(bfcache)에 넣지 않는다.
  function holdLock() {
    if (releaseLock || !root.navigator.locks?.request) return;
    releaseLock = () => {};
    root.navigator.locks.request(lockName(owner), () => new Promise(resolve => { releaseLock = resolve; if (!written.size) dropLock(); })).catch(() => {});
  }
  function dropLock() { const release = releaseLock; releaseLock = null; release?.(); }

  const isOpen = id => { const modal = $(id); return !!modal && !modal.classList.contains('sheet-closed'); };
  const isActive = definition => !definition.modal || isOpen(definition.modal) || !!definition.active?.();
  function readJson(kind) {
    const definition = kinds.get(kind), data = isActive(definition) ? definition.read() : null;
    return data ? JSON.stringify(data) : '';
  }

  function changed(kind) {
    let json = '';
    try { json = readJson(kind); } catch (_) { return true; }
    return Boolean(json) && json !== baselines.get(kind);
  }

  function sync(kind) {
    if (!kinds.has(kind)) return;
    let json;
    try { json = readJson(kind); } catch (error) { console.warn('[쓰던 글 읽기]', kind, error?.message || error); return; }
    if (!json || json === baselines.get(kind) || json.length > MAX_CHARS) {
      if (written.delete(kind)) removeSlot(slotId(kind));
      if (!written.size) dropLock();
      return;
    }
    if (written.get(kind) === json) return;
    const slots = load();
    slots[slotId(kind)] = { kind, owner, at: Date.now(), data: JSON.parse(json) };
    if (store(slots)) { written.set(kind, json); holdLock(); }
  }
  function flush() { if (timer) root.clearTimeout(timer); timer = null; for (const kind of kinds.keys()) sync(kind); }
  function touch() {
    if (timer) root.clearTimeout(timer);
    timer = root.setTimeout(flush, WAIT_MS);
  }

  // ---- 창을 여닫을 때(js/app/modal-control.js가 부른다) ----
  const kindOf = modalId => [...kinds].find(([, definition]) => definition.modal === modalId)?.[0];
  function opened(modalId) {
    const kind = kindOf(modalId);
    // 이미 쓰던 글이 있으면(지도에서 지역을 고르고 돌아옴) 처음 상태를 다시 잡지 않는다.
    if (!kind || written.has(kind)) return;
    const token = {};
    opening.set(kind, token);
    // 화면 파일은 창을 연 뒤에 값을 채우기도 한다. 지금 실행 중인 함수가 끝난 다음의 내용을 처음 상태로 본다.
    root.queueMicrotask(() => {
      if (opening.get(kind) !== token) return;
      opening.delete(kind);
      try { baselines.set(kind, readJson(kind)); } catch (_) { baselines.delete(kind); }
    });
  }
  function closed(modalId) {
    const kind = kindOf(modalId);
    if (!kind) return;
    opening.delete(kind); sync(kind);
    // 쓰던 글이 여러 개였으면 하나를 마친 뒤 다음 것을 묻는다.
    if (askNext && !written.has(kind)) { askNext = false; void offerSaved(); }
  }

  // ---- 다시 열었을 때 ----
  function ensureBar() {
    let element = $('draft-bar');
    if (element) return element;
    element = root.document.createElement('section');
    element.id = 'draft-bar';
    element.hidden = true;
    element.setAttribute('aria-label', '쓰던 글');
    element.innerHTML = '<div id="draft-bar-text" role="status"><strong></strong><span></span></div><div class="draft-bar-actions"><button type="button" id="draft-bar-resume" data-on-click="draftRecovery.resume">이어 쓰기</button><button type="button" id="draft-bar-discard" data-on-click="draftRecovery.discard">버리기</button><button type="button" id="draft-bar-later" data-on-click="draftRecovery.later" aria-label="나중에 묻기">✕</button></div>';
    root.document.body.append(element);
    return element;
  }
  function show(slot) {
    offered = slot;
    const element = ensureBar();
    element.hidden = !slot;
    if (!slot) return;
    const preview = String(slot.data.text || '').replace(/\s+/g, ' ').trim();
    element.querySelector('strong').textContent = `저장하지 않은 글이 남아 있습니다 · ${kinds.get(slot.kind).label}`;
    element.querySelector('#draft-bar-text span').textContent = preview.length > 40 ? `${preview.slice(0, 40)}…` : preview;
  }
  async function liveOwners() {
    try { const state = await root.navigator.locks?.query(); return new Set((state?.held || []).map(lock => lock.name)); }
    catch (_) { return new Set(); }
  }
  // 방금 꺼진 앱의 표시는 조금 늦게 풀린다. 풀릴 때까지 기다렸다가 다시 본다. 다른 창이 정말 쓰고 있으면 그 창이 끝난 뒤가 된다.
  function watch(name) {
    if (watched.has(name)) return;
    watched.add(name);
    root.navigator.locks.request(name, () => { watched.delete(name); }).then(() => offerSaved()).catch(() => {});
  }
  // 앱을 시작한 뒤 부른다. 여행을 읽지 못한 상태에서는 묻지 않고 그대로 둔다.
  async function offerSaved({ now = Date.now() } = {}) {
    if (State.storageRecovery || offered) return false;
    const live = await liveOwners(), slots = load(), waiting = [];
    let expired = false;
    for (const [id, slot] of Object.entries(slots)) {
      if (!slot?.data || now - Number(slot.at) > KEEP_MS) { delete slots[id]; expired = true; continue; }
      if (slot.owner === owner || snoozed.has(id) || !kinds.has(slot.kind)) continue;
      if (live.has(lockName(slot.owner))) watch(lockName(slot.owner)); else waiting.push({ ...slot, id });
    }
    if (expired) store(slots);
    waiting.sort((a, b) => b.at - a.at);
    show(waiting[0] || null);
    return waiting.length > 0;
  }

  function resume() {
    const slot = offered;
    if (!slot) return false;
    let restored = false;
    try { restored = kinds.get(slot.kind).restore(slot.data) !== false; }
    catch (error) { console.warn('[쓰던 글 되살리기]', slot.kind, error); }
    if (!restored) {
      root.downloadTravelFile(String(slot.data.text || ''), '쓰던-글.txt', 'text/plain;charset=utf-8');
      root.showToast('원래 여행이나 날짜를 찾지 못해 글 파일로 내려받았습니다. 확인한 뒤 버리기를 눌러 주세요.', 6000);
      return false;
    }
    // 다시 연 내용은 아직 저장 전이다. 이 창의 이름으로 새로 적은 뒤에 앞의 보관분을 지운다.
    opening.delete(slot.kind);
    baselines.delete(slot.kind);
    sync(slot.kind);
    if (written.has(slot.kind)) removeSlot(slot.id);
    show(null);
    askNext = true;
    // 이미 저장된 사진은 기록과 함께 다시 열린다. 줄었을 때만 새로 고른 사진이 사라진 것이다.
    let lostPhotos = false;
    try { lostPhotos = Number(kinds.get(slot.kind).read()?.photoCount || 0) < Number(slot.data.photoCount || 0); } catch (_) {}
    root.showToast(lostPhotos ? '쓰던 글을 다시 열었습니다. 새로 고른 사진은 보관되지 않아 다시 골라 주세요.' : '쓰던 글을 다시 열었습니다. 저장을 눌러야 보관됩니다.', 5000);
    return true;
  }
  function discard() {
    const slot = offered;
    if (!slot) return false;
    removeSlot(slot.id);
    show(null);
    T.UndoDelete.offer({
      message: '쓰던 글을 버렸습니다.',
      restore: () => { const slots = load(); slots[slot.id] = { kind: slot.kind, owner: slot.owner, at: slot.at, data: slot.data }; if (!store(slots)) return false; show(slot); return true; },
      finalize: () => { void offerSaved(); }
    });
    return true;
  }
  // 지우지 않고 다음에 앱을 열 때 다시 묻는다.
  function later() { if (offered) snoozed.add(offered.id); show(null); void offerSaved(); return true; }

  if (root.document?.addEventListener) {
    for (const name of ['input', 'change', 'click']) root.document.addEventListener(name, touch, true);
    root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') flush(); });
    root.addEventListener('pagehide', flush);
  }
  T.UiActions?.define('draftRecovery', { resume: () => resume(), discard: () => discard(), later: () => later() });
  T.DraftRecovery = Object.freeze({ define, changed, sync, flush, touch, opened, closed, offerSaved, resume, discard, later });
})(typeof window !== 'undefined' ? window : globalThis);
