/* 여행 백업·불러오기 창 (v2.4.2, 계획 4단계 33차: SulsulTravel.TravelBackupUI).
 * 파일 준비·저장·검토·적용을 구분한다. 취소와 실패는 기존 여행 문서를 유지한다.
 * 창 안 버튼과 파일 선택은 data-on-click/data-on-change="travelBackup.*" 동작으로 잇는다. 그래서 ui-actions.js 뒤에 불러온다.
 * 다른 화면이 부르는 이름(prepareTravelBackup·closeTravelBackupModal·openTravelBackupFilePicker·readTravelBackupFile·
 * collectTravelBackup·previewTravelBackupText)은 전역으로 그대로 내보낸다.
 * 앱 본문 스크립트가 window.SulsulTravel을 새 객체로 다시 만들므로 다른 모듈은 부를 때마다 root.SulsulTravel에서 찾는다(실록 146호).
 * 셸의 State·TripRepository·JournalOverflowRepository·APP_VER·openModal·closeModal·switchView·acceptTravelSnapshot도 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel;
  const $ = id => document.getElementById(id);
  // 저장을 누른 직후 내려받기가 시작되기 전에 주소를 없애지 않도록, 창을 닫은 뒤 잠시 두었다가 해제한다.
  const REVOKE_DELAY_MS = 5000;
  // state는 검사와 진단용으로 읽는다(고정하지 않는다).
  const state = { token: 0, file: null, url: null, pending: null, busy: false, preparing: null, sharing: false };

  function ensureModal() {
    let modal = $('modal-travel-backup'); if (modal) return modal;
    modal = document.createElement('div'); modal.id = 'modal-travel-backup'; modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="travelBackup.close"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="backup-dialog-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="backup-dialog-title">여행 백업·불러오기</h3><p>일정·지출·글·사진을 이 기기의 파일로 보관합니다.</p></div><button type="button" class="sheet-x" data-on-click="travelBackup.close" aria-label="백업 창 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body">
          <section id="backup-create-panel" class="ui-stack"><h4>백업 파일 만들기</h4><p id="backup-file-feedback" class="ui-text" role="status" aria-live="polite">파일을 준비한 뒤 저장 버튼을 눌러 주세요.</p><p id="backup-file-summary" class="ui-note"></p>
            <p class="ui-note">API 키·인증 정보는 포함하지 않습니다. 공유 버튼을 누르면 기기의 저장·공유 대상을 직접 선택합니다.</p>
          </section>
          <section id="backup-restore-panel" class="ui-stack"><h4>백업 파일 불러오기</h4><button type="button" class="companion-button" data-on-click="travelBackup.pick">${T.TravelSpirit.iconHtml('doc')} JSON 파일 선택</button>
            <input id="backup-json-input" type="file" accept=".json,application/json,text/plain" hidden data-on-change="travelBackup.read">
            <p id="backup-restore-feedback" class="ui-text" role="status" aria-live="polite">전체 백업은 50MB 이하입니다. 먼저 내용을 확인하고 복원을 적용하세요.</p><div id="backup-restore-summary"></div>
            <p class="ui-note">복원을 적용하면 현재 여행 목록이 교체됩니다. 필요한 여행은 먼저 백업하세요. 기기의 API 키와 설정은 유지됩니다.</p>
          </section>
        </div>
        <div class="sheet-sticky-actions">
          <div id="backup-create-actions" class="sheet-column"><a id="backup-file-save" class="companion-button companion-primary" hidden data-on-click="travelBackup.downloaded">파일 저장</a><div class="sheet-row"><button id="backup-file-share" type="button" class="companion-button" hidden data-on-click="travelBackup.share">휴대폰 저장·공유</button><button id="backup-file-rebuild" type="button" class="companion-button" data-on-click="travelBackup.prepare">백업 다시 만들기</button></div></div>
          <div id="backup-restore-actions" class="sheet-column"><button id="backup-restore-apply" type="button" class="companion-button companion-primary" disabled data-on-click="travelBackup.apply">확인한 백업으로 복원</button></div>
        </div>
      </section>`;
    document.body.append(modal); return modal;
  }

  function feedback(id, message) { ensureModal(); $(id).textContent = message; }

  // 새 작업(준비·불러오기·닫기)이 시작되면 진행 중이던 백업 준비 결과는 버린다. 다시 만들기 버튼도 풀어 준다.
  function nextToken() {
    state.preparing = null; const rebuild = $('backup-file-rebuild'); if (rebuild) rebuild.disabled = false;
    return ++state.token;
  }

  // 준비한 백업 파일(사진이 많으면 수십 MB)을 창을 닫은 뒤에도 붙잡지 않는다. v2.4.1은 닫은 뒤에도 주소가 살아 있었다.
  function releaseFile() {
    const url = state.url; state.file = null; state.url = null;
    const save = $('backup-file-save'), share = $('backup-file-share');
    if (save) { save.hidden = true; save.removeAttribute('href'); }
    if (share) share.hidden = true;
    if (url) setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  }

  function close() {
    if (state.busy) { feedback('backup-restore-feedback', '복원 처리를 마치고 닫아 주세요.'); return false; }
    nextToken(); state.pending = null; releaseFile();
    $('backup-restore-apply').disabled = true;
    root.closeModal('modal-travel-backup', true); return true;
  }

  function openFilePicker() {
    ensureModal();
    if (state.busy) { feedback('backup-restore-feedback', '복원 저장을 마칠 때까지 기다려 주세요.'); return false; }
    const input = $('backup-json-input'); input.value = ''; input.click(); return true;
  }

  function downloadRequested() {
    ns().StorageHealth?.markBackup('file');
    feedback('backup-file-feedback', '파일 저장을 요청했습니다. 브라우저 다운로드 목록에서 파일을 확인해 주세요. 저장되지 않으면 휴대폰 저장·공유를 사용하세요.');
  }

  async function sharePrepared() {
    const file = state.file; if (!file || state.sharing) return false;
    // 공유 창이 떠 있는 동안 다시 누르면 같은 공유를 두 번 요청했다(v2.4.1).
    const button = $('backup-file-share'); state.sharing = true; if (button) button.disabled = true;
    try {
      // 비동기 파일 준비가 끝난 후 별도 버튼 클릭에서 공유를 요청한다.
      if (!navigator.share || !navigator.canShare?.({ files: [file] })) throw new Error('이 브라우저는 파일 공유를 지원하지 않습니다. 파일 저장을 눌러 주세요.');
      await navigator.share({ files: [file], title: '술술트래블 전체 백업' });
      ns().StorageHealth?.markBackup('share');
      feedback('backup-file-feedback', '기기의 저장·공유 창으로 백업을 전달했습니다. 선택한 위치에서 파일을 확인해 주세요.'); return true;
    } catch (error) { feedback('backup-file-feedback', error.name === 'AbortError' ? '저장·공유를 취소했습니다. 준비된 파일은 다시 저장할 수 있습니다.' : error.message || '저장·공유 창을 열지 못했습니다. 파일 저장을 사용해 주세요.'); return false; }
    finally { state.sharing = false; if (button) button.disabled = false; }
  }

  async function loadOverflow() { return typeof indexedDB === 'undefined' ? [] : JournalOverflowRepository.loadAll(); }

  async function hydratePhotos(trips) {
    const asDataUrl = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('보관 사진을 읽지 못했습니다.')); reader.readAsDataURL(blob); });
    for (const trip of trips) for (const record of ns().TravelBackup.records(trip)) {
      for (let i = 0; i < (record.mediaIds || []).length; i++) {
        if (!record.mediaIds[i] || record.photos?.[i]) continue;
        const media = await ns().mediaRepository.get(record.mediaIds[i]);
        if (!media?.original || media.tripId !== trip.id) throw new Error('보관 사진 원본을 확인하지 못했습니다. 사진을 확인한 뒤 백업을 다시 만들어 주세요.');
        record.photos = record.photos || []; record.photos[i] = await asDataUrl(media.original);
        if (media.thumbnail) { record.photoThumbnails = record.photoThumbnails || []; record.photoThumbnails[i] = await asDataUrl(media.thumbnail); }
      }
    }
    return trips;
  }

  function summaryText(trips, places, essays) {
    const s = ns().TravelBackup.summary(trips);
    const parts = [`여행 ${s.trips}개 · 일정 ${s.days}일 · 글 ${s.records}편 · 사진 ${s.photos}장 · 지출 ${s.expenses}건`];
    const pVisits = Array.isArray(places?.visits) ? places.visits.filter(v => !v?.isSample).length : 0;
    const pWish = Array.isArray(places?.wishlist) ? places.wishlist.filter(w => !w?.isSample).length : 0;
    if (pVisits > 0 || pWish > 0) parts.push(`지역 방문 ${pVisits}건 · 찜 ${pWish}곳`);
    const eCount = Array.isArray(essays?.essays) ? essays.essays.filter(e => !e?.isSample).length : 0;
    if (eCount > 0) parts.push(`에세이 ${eCount}편`);
    return parts.join(' · ');
  }

  // 방문 지역·에세이는 화면의 사본이 아니라 저장된 문서를 다시 읽는다(다른 탭의 기록 포함).
  // 기존 문서를 열지 못한 상태의 일부 기록만 담으면 복원할 때 온전한 자료를 덮으므로 그때는 담지 않는다(unreadableSides가 알린다).
  async function sideDocument(store) {
    if (!store) return null;
    const document = await store.load();
    return store.health?.().degraded ? null : document;
  }
  const sideStores = () => [['방문 기록', ns().PlaceStore], ['에세이', ns().EssayStore]];
  const unreadableSides = () => sideStores().filter(([, store]) => store?.health?.().degraded).map(([name]) => name).join('·');

  async function collect() {
    if (State.storageRecovery) throw new Error('손상된 저장 문서를 정상 여행 백업으로 내보낼 수 없습니다. 기존 JSON 백업을 불러와 복구해 주세요. 손상 원문은 기기의 복구 보관본으로 유지됩니다.');
    const snapshot = JSON.parse(JSON.stringify(State.trips)), entries = await loadOverflow();
    const trips = await hydratePhotos(ns().TravelBackup.mergeOverflow(snapshot, entries));
    const places = await sideDocument(ns().PlaceStore), essays = await sideDocument(ns().EssayStore);
    return ns().TravelBackup.create(trips, [], APP_VER, places, essays);
  }

  function prepare() {
    ensureModal().dataset.mode = 'backup'; root.openModal('modal-travel-backup');
    // 준비하는 동안 다시 부르면(다시 만들기 두 번 누름, 다른 화면의 백업 버튼) 사진을 두 번 모으지 않고 진행 중인 준비를 돌려준다(v2.4.1은 두 번 모았다).
    if (state.preparing) return state.preparing;
    const token = nextToken();
    const save = $('backup-file-save'), share = $('backup-file-share'), rebuild = $('backup-file-rebuild');
    save.hidden = true; share.hidden = true; rebuild.disabled = true;
    feedback('backup-file-feedback', '글·사진과 보조 저장 기록을 모아 백업을 준비하고 있습니다…'); $('backup-file-summary').textContent = '';
    const run = (async () => {
      try {
        const result = await collect();
        if (token !== state.token) return false;
        const stamp = new Date(), pad = n => String(n).padStart(2, '0');
        const filename = `sulsul_travel_backup_v${APP_VER}_${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}_${pad(stamp.getHours())}${pad(stamp.getMinutes())}${pad(stamp.getSeconds())}.json`;
        const file = new File([result.json], filename, { type: 'application/json' }), url = URL.createObjectURL(file);
        if (state.url) URL.revokeObjectURL(state.url);
        state.file = file; state.url = url; save.href = url; save.download = filename; save.hidden = false;
        let canShare = false; try { canShare = !!(navigator.share && navigator.canShare?.({ files: [file] })); } catch (_) {}
        share.hidden = !canShare;
        $('backup-file-summary').textContent = `${filename}\n${summaryText(result.payload.trips, result.payload.places, result.payload.essays)} · ${(file.size / 1024 / 1024).toFixed(2)}MB`;
        const missing = unreadableSides();
        feedback('backup-file-feedback', missing ? `여행 백업 파일이 준비됐습니다. ${missing} 자료는 지금 열지 못해 담지 않았습니다. 앱을 다시 연 뒤 백업을 한 번 더 만들어 주세요.` : '백업 파일이 준비됐습니다. 파일 저장을 눌러 보관하세요.'); return true;
      } catch (error) { if (token === state.token) { state.file = null; feedback('backup-file-feedback', `백업을 준비하지 못했습니다. ${error.message || '다시 시도해 주세요.'}`); } return false; }
    })();
    state.preparing = run;
    run.finally(() => { if (state.preparing === run) { state.preparing = null; rebuild.disabled = false; } });
    return run;
  }

  function readText(file) {
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('파일을 읽지 못했습니다. 기기에 저장된 JSON 파일을 다시 선택해 주세요.')); reader.readAsText(file); });
  }

  async function readFile(event) {
    const input = event?.target, file = input?.files?.[0]; if (!file) return false;
    ensureModal().dataset.mode = 'restore'; root.openModal('modal-travel-backup');
    const token = nextToken(); state.pending = null; $('backup-restore-apply').disabled = true; $('backup-restore-summary').replaceChildren();
    feedback('backup-restore-feedback', '파일을 읽고 복원할 내용을 확인하고 있습니다…');
    // 기준은 저장소가 마지막으로 본 식별값(IndexedDB면 버전, 기기 문서면 원문)이다. 다른 창의 변경은 저장할 때 거절된다.
    const baseRaw = TripRepository.token(), baseState = JSON.stringify(State.trips);
    try {
      if (file.size > ns().TravelBackup.MAX_BYTES) throw new Error('전체 백업은 50MB 이하의 JSON 파일을 선택해 주세요.');
      const text = await readText(file);
      if (token !== state.token) return false;
      let raw; try { raw = JSON.parse(text.replace(/^﻿/, '')); } catch (_) {}
      if (raw?.trip) { const applied = await root.acceptTravelSnapshot(raw); if (applied) root.closeModal('modal-travel-backup', true); else feedback('backup-restore-feedback', '여행 사본 가져오기를 취소했거나 적용하지 못했습니다. 기존 여행은 유지됩니다.'); return applied; }
      return previewText(text, { filename: file.name, baseRaw, baseState });
    } catch (error) { if (token === state.token) feedback('backup-restore-feedback', `불러오지 못했습니다. 기존 여행은 유지됩니다. ${error.message || '파일을 확인해 주세요.'}`); return false; }
    finally { if (input) input.value = ''; }
  }

  function previewText(text, { filename = '백업 파일', baseRaw = TripRepository.token(), baseState = JSON.stringify(State.trips), source = 'file' } = {}) {
    ensureModal().dataset.mode = 'restore'; root.openModal('modal-travel-backup');
    // 앞서 검토한 백업의 요약과 안내를 먼저 지운다. v2.4.1은 Gist 내용이 깨져 있으면 이전 파일의 요약과 '복원을 적용하세요'가 남았다.
    state.pending = null; $('backup-restore-apply').disabled = true;
    const summary = $('backup-restore-summary'); summary.replaceChildren();
    try {
      if (TripRepository.token() !== baseRaw || JSON.stringify(State.trips) !== baseState) throw new Error('백업을 읽는 동안 여행이 변경됐습니다. 백업을 다시 불러와 주세요.');
      const imported = ns().TravelBackup.parse(text);
      state.pending = { imported, baseRaw, baseState, filename, source };
      const count = document.createElement('p'); count.textContent = summaryText(imported.trips, imported.places, imported.essays); summary.append(count);
      for (const trip of imported.trips.slice(0, 6)) { const row = document.createElement('p'); row.textContent = `${trip.title} · ${trip.days.length}일`; summary.append(row); }
      if (imported.trips.length > 6) { const more = document.createElement('p'); more.textContent = `외 ${imported.trips.length - 6}개 여행`; summary.append(more); }
      feedback('backup-restore-feedback', `${filename}을 읽었습니다. 현재 여행 ${State.trips.length}개는 아직 바뀌지 않았습니다. 내용을 확인하고 복원을 적용하세요.`);
      $('backup-restore-apply').disabled = false; return true;
    } catch (error) { feedback('backup-restore-feedback', `불러오지 못했습니다. 기존 여행은 유지됩니다. ${error.message || '파일을 확인해 주세요.'}`); throw error; }
  }

  // 백업에 방문 기록·에세이가 들어 있으면 그 자료도 통째로 바뀐다는 것을 확인 창에서 먼저 알린다.
  function sideReplaceNotice(imported) {
    const real = list => (Array.isArray(list) ? list : []).filter(item => !item?.isSample).length;
    const parts = [];
    if (imported.places) parts.push(`방문 기록 ${real(ns().PlaceStore?.getState?.().visits)}건 → ${real(imported.places.visits)}건`);
    if (imported.essays) parts.push(`에세이 ${real(ns().EssayStore?.getState?.().essays)}편 → ${real(imported.essays.essays)}편`);
    return parts.length ? ` 따로 남긴 ${parts.join(', ')}으로 함께 바뀝니다.` : '';
  }
  // 여행은 이미 복원된 뒤다. 하나가 실패해도 나머지는 진행하고, 실패한 자료의 이름과 이유를 돌려준다.
  async function restoreSides(imported) {
    const failed = [];
    for (const [name, store, document] of [['방문 기록', ns().PlaceStore, imported.places], ['에세이', ns().EssayStore, imported.essays]]) {
      if (!document || !store?.replaceAll) continue;
      try { await store.replaceAll(document); } catch (error) { failed.push(`${name}(${error?.message || '저장 실패'})`); }
    }
    return failed;
  }

  async function applyTravelBackupRestore() {
    const pending = state.pending; if (!pending || state.busy) return false;
    const button = $('backup-restore-apply'); state.busy = true; button.disabled = true;
    let committed = false;
    try {
      const overflow = await loadOverflow();
      if (TripRepository.token() !== pending.baseRaw || JSON.stringify(State.trips) !== pending.baseState) throw new Error('검토 중 여행 내용이 변경됐습니다. 백업 파일을 다시 선택해 주세요.');
      if (!confirm(`백업의 여행 ${pending.imported.trips.length}개로 현재 여행 ${State.trips.length}개를 교체할까요?\n\n현재 여행의 글·사진·지출도 교체됩니다.${sideReplaceNotice(pending.imported)} 필요한 여행은 먼저 백업하세요. 취소하면 현재 여행이 유지됩니다.`)) { feedback('backup-restore-feedback', '복원을 취소했습니다. 기존 여행은 유지됩니다. 다시 적용하거나 다른 파일을 선택할 수 있습니다.'); return false; }
      // 손상 원문 승인은 기기 문서 저장소에서만 필요하다. IndexedDB 저장소는 손상 문서를 옮기지 않고 비워 둔 채 시작한다.
      let recoveryRaw = null;
      if (TripRepository.kind === 'localStorage' && pending.baseRaw !== null) {
        let healthy = false; try { healthy = Array.isArray(JSON.parse(pending.baseRaw)); } catch (_) {}
        if (State.storageRecovery || !healthy) {
          const key = State.storageRecovery?.backupKey || `st_trips_v2_corrupt_restore_${Date.now()}`;
          if (localStorage.getItem(key) !== pending.baseRaw) localStorage.setItem(key, pending.baseRaw);
          if (localStorage.getItem(key) !== pending.baseRaw) throw new Error('손상 원문을 보존하지 못해 복원을 중단했습니다.');
          recoveryRaw = pending.baseRaw;
        }
      }
      let replacement = pending.imported.trips.map(trip => {
        const current = State.trips.find(item => item.id === trip.id), old = overflow.filter(entry => entry.tripId === trip.id).map(entry => Number.isInteger(entry.revision) ? entry.revision : 0);
        return { ...trip, revision: Math.max(trip.revision || 0, current?.revision || 0, ...old) + 1 };
      });
      try { replacement = await ns().expensePhotoRepository.prepare(replacement); }
      catch (error) { console.warn('[복원 지출 사진 보관본]', error?.message || error); }
      // 기록 사진도 문서에 쓰기 전에 IDB에 보관하고 다시 읽어 대조한다. 사진이 많은 백업도 기기 문서 한도(약 5MB)에 걸리지 않는다.
      // 실패한 사진은 문서에 그대로 남는다(지금까지와 같음).
      try { const adopted = await ns().recordMediaStore.adopt(replacement, { raw: pending.baseRaw }); replacement = ns().recordMediaStore.applyPatches(replacement, adopted.archived).trips; }
      catch (error) { console.warn('[복원 기록 사진 보관본]', error?.message || error); }
      if (JSON.stringify(State.trips) !== pending.baseState) throw new Error('사진을 준비하는 동안 현재 여행이 변경되었습니다. 백업을 다시 검토해 주세요.');
      // 복원은 자료 전체를 바꾸므로 그 전에 지운 것은 되돌리지 않는다.
      ns().UndoDelete.dismiss();
      const next = await TripRepository.saveAll(replacement,{approvedRecoveryRaw:recoveryRaw,expectedRaw:pending.baseRaw});
      committed = true; State.activeTripId = next[0]?.id || null; State.storageRecovery = null; state.pending = null;
      const failedSides = await restoreSides(pending.imported);
      if (pending.source === 'gist') {
        try { localStorage.setItem('st_github_last_sync', `${new Date().toLocaleString('ko-KR')} (복원)`); ns().GistSync?.updateUi(); } catch (_) {}
      }
      let cleaned = true;
      try { await JournalOverflowRepository.clearAll(); } catch (_) { cleaned = false; }
      try { await ns().mediaRepository.prune(next); } catch (_) { cleaned = false; }
      ns().HubView.updateFilterDropdowns(); ns().VisitMapUI?.renderHubBanner?.(); ns().EssayUI?.refreshLinkedViews?.(); ns().LifetimeAnalytics?.render?.(); root.switchView('hub'); root.closeModal('modal-settings', true);
      $('backup-restore-summary').textContent = summaryText(next, ns().PlaceStore?.exportData?.(), ns().EssayStore?.exportData?.());
      if (failedSides.length) feedback('backup-restore-feedback', `여행은 복원했습니다. ${failedSides.join(', ')}은 복원하지 못해 기존 자료가 그대로 있습니다. 같은 파일을 다시 선택해 한 번 더 복원해 주세요.`);
      else feedback('backup-restore-feedback', cleaned ? '백업을 이 기기에 복원했습니다. 내 여행 목록에서 확인하세요.' : '백업은 복원했습니다. 이전 보조 저장소 정리는 완료하지 못했지만 이전 일기가 복원 내용을 덮어쓰지 않도록 처리했습니다.'); return true;
    } catch (error) { feedback('backup-restore-feedback', committed ? `백업 저장은 완료됐습니다. 화면 갱신을 마치지 못했습니다. 새로고침해 내 여행을 확인하세요. ${error.message || ''}` : `복원하지 못했습니다. 기존 여행은 유지됩니다. ${error.name === 'QuotaExceededError' ? '기기 저장 공간이 부족합니다. 기존 자료를 백업하고 사진·여행을 정리한 뒤 다시 시도해 주세요.' : error.message || '다시 시도해 주세요.'}`); return false; }
    finally { state.busy = false; button.disabled = !state.pending; }
  }

  T.ModalRules.define('modal-travel-backup', { closeWith: () => close() });

  T.UiActions.define('travelBackup', {
    close: () => close(),
    downloaded: () => downloadRequested(),
    share: () => sharePrepared(),
    prepare: () => prepare(),
    pick: () => openFilePicker(),
    read: (element, event) => readFile(event),
    apply: () => applyTravelBackupRestore()
  });

  T.TravelBackupUI = Object.freeze({ state, ensureModal, close, prepare, collect, readFile, previewText, apply: applyTravelBackupRestore, openFilePicker, share: sharePrepared, summaryText });
  // 예전 전역 이름. 셸(index.html의 설정 버튼·exportAllDataAsJson·importDataFromJson), 모바일 뒤로 가기, Gist 복원, 사진 최적화 창이 부른다(경계 검사 UI02가 이 대입을 읽는다).
  root.prepareTravelBackup = prepare;
  root.closeTravelBackupModal = close;
  root.openTravelBackupFilePicker = openFilePicker;
  root.readTravelBackupFile = readFile;
  root.collectTravelBackup = collect;
  root.previewTravelBackupText = previewText;
})(typeof window !== 'undefined' ? window : globalThis);
