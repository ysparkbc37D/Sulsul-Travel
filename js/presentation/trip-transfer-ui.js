/* 여행 사본 공유 창 (v2.3.9, 계획 4단계 화면 분리 30차). 실시간 공동편집은 후속 서비스로 분리한다.
 * 예전에는 이 파일이 전역 함수 묶음이었고, 공유 창 열기·링크 복사·'이 기기에 저장'·?room= 안내는 index.html [10]·[10.5]에 있었다.
 * 둘을 SulsulTravel.TripShare 하나로 합치고 공유 창의 버튼을 share.* 동작으로 바꿨다(인라인 처리기 10곳 제거).
 * 다른 화면과 검사가 부르는 이름(downloadTravelFile·acceptTravelSnapshot·importTravelSnapshotFile·copyTravelSnapshotLink …)은
 * 아래에서 전역으로도 내보낸다. share.* 동작을 등록하므로 ui-actions.js 뒤에 불러온다.
 * v2.3.8에서 재현해 고친 것(실록 144호):
 *  - '받은 링크 다시 가져오기'는 주소에 받은 링크가 없으면 아무 반응이 없었다. v2.8.8부터 링크를 붙여 넣는 창(received-link-ui.js)이 대신한다.
 *  - 이미 가져온 링크를 다시 열면 링크가 주소에 남아 새로 고칠 때마다 같은 안내가 떴고 여행 목록에 머물렀다.
 *    이제 주소에서 링크를 지우고 이미 가져온 그 여행을 연다.
 *  - 브라우저가 클립보드 쓰기를 거절하면 링크를 받을 길이 없었다. 이제 클립보드가 없을 때처럼 링크를 직접 복사할 창을 띄운다.
 * 링크(v2.8.4, 실록 189호): 주소에 담고 꺼내는 일은 SulsulTravel.ShareLink가 한다. 창을 열거나 내용을 고를 때 링크를 미리 만들어 둔다.
 * 누른 뒤에 만들면 압축을 기다리는 사이 iOS가 복사를 거절할 수 있다. 한도를 넘으면 설명·메모·팁을 뺀 링크를 따로 권한다.
 * 링크에 담지 못할 여행이면 창을 열 때 이유를 보이고 '링크 복사'를 끈다(v3.0.3). 예전에는 눌러 본 뒤에야 알았다.
 * 메모 빼기(v2.8.8): 고르면 링크와 파일 모두 적어 둔 글(일정·거점 카드·지출의 메모)을 뺀다. 무엇을 빼는지는 ShareLink.slim이 정한다.
 * 받은 사본이 이미 가진 여행의 새 판이면 여행을 하나 더 만들지 않고 바뀐 곳을 보여 준다(v2.8.7, share-update-ui.js·domain/trip-update.js).
 * 셸 함수(State·getActiveTrip·openModal·closeModal·showToast·switchView·replaceAppUrl·commitTrip·renderActiveTripWorkspace·
 * mountTravelCollaboration·TripRepository·APP_VER)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  // 공유 창이 닫혀 있으면(설정 창의 링크 복사) 늘 일정만 보낸다. 지난번에 고른 값이나 새로고침 때 브라우저가 되살린 선택을 쓰지 않는다.
  function tripShareOptions() {
    if ($('modal-share-room')?.classList.contains('sheet-closed')) return {journals:false,finances:false};
    const journals = $('share-include-journals')?.checked ? true : $('share-include-shared')?.checked ? 'shared' : false;
    return {journals,finances:$('share-include-finances')?.checked ? true : $('share-include-split')?.checked ? 'shared' : false};
  }
  const withoutNotes = () => !$('modal-share-room')?.classList.contains('sheet-closed') && !!$('share-without-notes')?.checked;
  // 공유 표시한 순간이 몇 개인지 보인다. 하나도 없으면 고를 수 없다.
  function renderSharedCount() {
    const trip = getActiveTrip();
    const moments = T.TripTransfer.sharedMoments(trip), photos = moments.reduce((sum, entry) => sum + (entry.photos?.length || 0), 0);
    $('share-include-shared').disabled = !moments.length;
    $('share-shared-count').textContent = moments.length
      ? `순간 기록 ${moments.length}개${photos ? ` · 사진 ${photos}장` : ''}`
      : '아직 없습니다. 순간 기록에서 ‘공유 표시’를 고르면 보낼 수 있어요.';
    const split = sharedExpenseCount(trip);
    $('share-include-split').disabled = !split;
    $('share-split-count').textContent = split ? `지출 ${split}건의 이름·금액·날짜와 나눈 사람만 보냅니다. 메모와 영수증 사진, 결제 수단, 지갑은 빠집니다.` : '아직 없습니다. 지출에 낸 사람과 함께한 사람을 적으면 보낼 수 있어요.';
  }
  const sharedExpenseCount = trip => (trip?.expenses || []).filter(expense => T.ExpenseSplit.isShared(expense)).length;
  function includedText(trip, options) {
    const parts = [options.journals === true ? '모든 기록' : options.journals === 'shared' ? `공유 표시한 순간 ${T.TripTransfer.sharedMoments(trip).length}개` : '', options.finances === 'shared' ? `함께 쓴 지출 ${sharedExpenseCount(trip)}건` : options.finances ? '지출 내역' : ''].filter(Boolean);
    return parts.length ? `담은 내용: 일정, ${parts.join(', ')}. ` : '일정만 담았습니다. ';
  }
  function downloadTravelFile(content, name, type = 'application/json') {
    const blob = new Blob([content], {type});
    const href = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
  }
  function shareFeedback(message) {
    const el = $('share-feedback');
    if (el) el.textContent = message;
    showToast(message, 5000);
  }
  // 새로 여는 때마다 '보내지 않음'에서 시작한다.
  function prepareShareOptions() {
    $('share-include-none').checked = true;
    $('share-include-finances').checked = false;
    $('share-without-notes').checked = false;
    $('share-include-split').checked = false;
    renderSharedCount();
  }
  function showTravelFileAlternative(message) {
    if ($('modal-share-room').classList.contains('sheet-closed')) prepareShareOptions();
    openModal('modal-share-room');
    shareFeedback(message);
  }

  function open() {
    const trip = getActiveTrip();
    if (!trip) return;
    prepareShareOptions();
    $('share-feedback').textContent = '';
    mountTravelCollaboration();
    openModal('modal-share-room');
    prepareLink();
  }

  const NO_NOTES = '적어 둔 설명·메모·팁은 뺐습니다. ';
  const linkBase = () => `${location.origin}${location.pathname}#share=`;
  // 이 주소는 다른 사람의 기기에서 열리지 않는다.
  const localAddress = () => location.protocol === 'file:' || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname);
  // 담을 내용 자체를 열쇠로 쓴다. 여행을 고치거나 보낼 내용을 바꾸면 열쇠가 달라져 미리 만든 링크를 쓰지 않는다.
  function linkKey(trip, options, brief) {
    const { trip: body, trail } = T.TripTransfer.create(trip, options, APP_VER);
    return JSON.stringify([body, trail, options, brief]);
  }
  let readyLinks = new Map(); // 미리 만든 링크. 한도에 든 것만 둔다.

  /* 여행 사본 링크를 만든다. 결과: {url, length, fits}. 자료가 너무 커서 만들지 않았으면 length가 0이다.
   * brief는 적어 둔 메모를 모두 뺀 링크다. */
  async function buildTripShareUrl(tripId, options = {}, { brief = false } = {}) {
    const trip = State.trips.find(t => t.id === tripId);
    if (!trip) return null;
    const base = linkBase(), payload = T.TripTransfer.create(trip, options, APP_VER);
    const { packed, fits } = await T.ShareLink.pack(payload, T.TripTransfer.MAX_LINK_LENGTH - base.length, { brief });
    return { url: packed && base + packed, length: packed && base.length + packed.length, fits };
  }
  function showShortLink(link) {
    const button = $('share-short-link');
    button.hidden = !link;
    button.textContent = link ? `설명·메모·팁을 뺀 링크 복사 (${link.length.toLocaleString()}자)` : '';
  }
  async function buildReady(trip, options, brief) {
    const key = linkKey(trip, options, brief), link = await buildTripShareUrl(trip.id, options, { brief });
    if (link?.fits) readyLinks.set(key, link);
    return link;
  }
  // tooLong: 한도를 넘은 링크. 없으면 안내를 거두고 단추를 켠다. short: 메모를 뺀 링크는 보낼 수 있다.
  function showLinkLimit(tooLong, short = false) {
    const note = $('share-link-note'), limit = T.TripTransfer.MAX_LINK_LENGTH.toLocaleString();
    note.hidden = !tooLong;
    $('share-copy-link').disabled = !!tooLong;
    if (!tooLong) return;
    const why = tooLong.length ? `링크에 담기에 길어요(${tooLong.length.toLocaleString()}자, 한도 ${limit}자).` : '담을 내용이 많아 링크로는 보낼 수 없어요.';
    note.textContent = `${why} ${short ? '설명·메모·팁을 빼면 링크로 보낼 수 있고, 파일에는 모두 담깁니다.' : '파일이나 글로 보내 주세요.'}`;
  }
  let preparing = 0;
  // 링크가 한도를 넘으면 설명·메모·팁을 뺀 링크도 만들어 본다. 그 링크가 한도에 들 때만 권한다.
  async function prepareLink() {
    const trip = getActiveTrip();
    showShortLink(null);
    showLinkLimit(null);
    readyLinks = new Map();
    if (!trip || localAddress()) return;
    const turn = ++preparing, options = tripShareOptions();
    try {
      const full = await buildReady(trip, options, withoutNotes());
      const brief = full.fits || withoutNotes() ? null : await buildReady(trip, options, true);
      if (turn !== preparing || full.fits) return;
      if (brief?.fits) showShortLink(brief);
      showLinkLimit(full, !!brief?.fits);
    } catch (_) {} // 누를 때 다시 만들고 이유를 알린다
  }
  async function sendTripSnapshotFile() {
    const trip = getActiveTrip();
    if (!trip) return;
    const options = tripShareOptions(), noNotes = withoutNotes(), included = `${includedText(trip, options)}${noNotes ? NO_NOTES : ''}`;
    try {
      const payload = T.TripTransfer.create(trip, options, APP_VER), content = JSON.stringify(noNotes ? T.ShareLink.slim(payload, { brief: true }) : payload,null,2);
      if (new TextEncoder().encode(content).length > T.TripTransfer.MAX_BYTES) throw new Error('파일이 20MB를 넘습니다. 보낼 기록을 줄이거나 전체 백업을 사용해 주세요.');
      const filename = `sulsul-trip-${new Date().toISOString().slice(0,10)}.json`;
      const file = new File([content],filename,{type:'application/json'});
      if (navigator.canShare?.({files:[file]})) {
        try { await navigator.share({files:[file],title:trip.title}); shareFeedback(`${included}공유 창으로 여행 사본을 전달했습니다.`); return; }
        catch (error) { if (error.name === 'AbortError') return; }
      }
      downloadTravelFile(content,filename);
      shareFeedback(`${included}여행 파일을 내려받았습니다. 동행자는 앱의 여행 파일 가져오기로 열 수 있습니다.`);
    } catch (error) { shareFeedback(error.message); }
  }
  async function copyTravelSnapshotLink({ brief = withoutNotes() } = {}) {
    const trip = getActiveTrip(); if (!trip) return;
    if (localAddress()) {
      showTravelFileAlternative('이 주소는 내 컴퓨터에서만 열립니다. 여행 파일을 보내거나 배포된 앱에서 링크를 만들어 주세요.'); return;
    }
    const options = tripShareOptions(), included = `${includedText(trip, options)}${brief ? NO_NOTES : ''}`;
    let url;
    try {
      const link = readyLinks.get(linkKey(trip, options, brief)) || await buildTripShareUrl(trip.id, options, { brief });
      if (!link.fits) {
        showTravelFileAlternative(`${link.length ? `링크가 ${link.length.toLocaleString()}자로 길어` : '내용이 많아 링크가 너무 길어'} 복사하지 않았습니다. 여행 파일이나 글로 보내 주세요.`);
        prepareLink();
        return;
      }
      url = link.url;
    } catch (error) { shareFeedback('링크를 만들지 못했습니다. 여행 파일 보내기를 사용해 주세요.'); return; }
    if (!navigator.clipboard?.writeText) { prompt('여행 사본 링크를 복사하세요.',url); return; }
    try {
      await navigator.clipboard.writeText(url);
      shareFeedback(`${included}여행 사본 링크를 복사했습니다. 고친 뒤 다시 보내면 받는 쪽에서 바뀐 곳을 골라 반영할 수 있습니다.`);
    } catch (error) {
      // 창이 포커스를 잃었거나 권한이 막히면 쓰기가 거절된다. 링크는 이미 만들었으므로 직접 복사할 수 있게 보여 준다.
      prompt('자동 복사가 막혔습니다. 여행 사본 링크를 직접 복사하세요.',url);
      shareFeedback('자동 복사가 막혀 링크를 직접 복사할 수 있게 띄웠습니다. 고친 뒤 다시 보내면 받는 쪽에서 바뀐 곳을 골라 반영할 수 있습니다.');
    }
  }

  // 이미 가져온 사본이면 주소의 링크를 지우고 그 여행을 연다. 그대로 두면 새로 고칠 때마다 같은 안내만 반복된다.
  function openAlreadyImported(existing, fromUrl) {
    if (fromUrl) replaceAppUrl(location.pathname+location.search);
    State.activeTripId = existing.id;
    switchView('workspace');
    shareFeedback(`이미 가져온 여행 사본입니다. [${existing.title}]을 열었습니다.`);
    return false;
  }
  let acceptingSnapshot = false;

  function stripStaleMediaIds(trip) {
    const clean = entry => { if (entry && typeof entry === 'object' && 'mediaIds' in entry) delete entry.mediaIds; };
    Object.values(trip.journals || {}).forEach(clean);
    Object.values(trip.activityRecords || {}).forEach(clean);
    (trip.momentEntries || []).forEach(clean);
  }

  async function archiveIncomingPhotos(incoming) {
    let prepared = [incoming];
    try {
      if (T.expensePhotoRepository?.prepare) prepared = await T.expensePhotoRepository.prepare(prepared);
    } catch (error) { console.warn('[공유 사본 지출 사진 보관본]', error?.message || error); }
    try {
      if (T.recordMediaStore?.adopt) {
        const raw = typeof TripRepository?.readRaw === 'function' ? await TripRepository.readRaw() : null;
        const adopted = await T.recordMediaStore.adopt(prepared, { raw });
        prepared = T.recordMediaStore.applyPatches(prepared, adopted.archived).trips;
      }
    } catch (error) { console.warn('[공유 사본 기록 사진 보관본]', error?.message || error); }
    return prepared[0] || incoming;
  }

  // asNew: 같은 여행이 있어도 묻지 않고 따로 추가한다. 비교 창에서 이미 고른 뒤에만 쓴다.
  async function acceptTravelSnapshot(payload, {fromUrl = false, asNew = false} = {}) {
    if (acceptingSnapshot) return false;
    acceptingSnapshot = true;
    try {
      const transfer = T.TripTransfer;
      const parsed = transfer.parse(JSON.stringify(payload));
      const known = asNew ? null : T.TripUpdate.find(State.trips, parsed, {usable:trip => T.CollaborationUI.canEditSharedTrip(trip)});
      if (known?.how === 'seen') return openAlreadyImported(known.trip, fromUrl);
      if (known) { T.ShareUpdate.open(known.trip, parsed, {fromUrl}); return false; }
      const incoming = T.TripUpdate.accept(parsed.trip, parsed);
      // 순간 기록까지 같은 기록 모델로 센다.
      const incomingRecords = T.TravelRecords.summary(incoming);
      if (!asNew && !confirm(`공유 당시의 여행 사본을 내 기기에 추가할까요?\n\n${incoming.title}\n${incoming.days.length}일 · 기록 ${incomingRecords.count}편 · 사진 ${incomingRecords.photoCount}장 · 지출 ${(incoming.expenses || []).length}건\n\n앱 업데이트는 링크 안의 일정을 바꾸지 않습니다. 기존 여행은 유지됩니다. 동행이 고친 계획을 다시 보내면 바뀐 곳을 골라 반영할 수 있습니다.`)) return false;
      incoming.id = `trip_imp_${crypto.randomUUID()}`;
      incoming.title += ' (공유받음)';
      if (parsed.shareId) incoming.importedShareId = parsed.shareId;
      incoming.revision = 0;
      // 공유 사본은 새 여행 ID를 받으므로 송신 기기의 mediaIds를 비운 뒤 이 기기의 IDB 사진 보관소에 새 보관본으로 저장한다.
      stripStaleMediaIds(incoming);
      const readyTrip = await archiveIncomingPhotos(incoming);
      try { await TripRepository.saveAll(current => [readyTrip,...current],{bumpTripId:readyTrip.id}); }
      catch (_) { shareFeedback('저장하지 못했습니다. 기존 여행과 원본 링크는 유지됩니다. 공간 확보 후 다시 가져와 주세요.'); return false; }
      State.activeTripId = readyTrip.id;
      if (fromUrl) replaceAppUrl(location.pathname+location.search);
      T.HubView.updateFilterDropdowns(); switchView('workspace');
      closeModal('modal-share-room',true);
      if ($('modal-received-link')) closeModal('modal-received-link',true);
      showToast('여행 사본을 이 기기에 저장했습니다.'); return true;
    } finally {
      acceptingSnapshot = false;
    }
  }
  // 앱을 열 때 부른다. 주소에 받은 링크가 없으면 조용히 끝낸다. 메신저 안이면 먼저 알리고, 거기서 열겠다고 하면(here) 이어 간다.
  async function importTravelSnapshotHash({ here = false } = {}) {
    if (!location.hash.startsWith('#share=')) return;
    if (!here && T.ReceivedLink.holdInApp()) return false;
    try {
      const json = await T.ShareLink.unpack(location.hash.slice(7));
      return await acceptTravelSnapshot(T.TripTransfer.parse(json),{fromUrl:true});
    } catch (error) { shareFeedback(error.message || '공유 링크를 읽지 못했습니다. 원본 링크를 다시 확인해 주세요.'); return false; }
  }
  async function importTravelSnapshotFile(event) {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      if (file.size > T.TripTransfer.MAX_BYTES) throw new Error('20MB 이하의 여행 파일을 선택해 주세요.');
      await acceptTravelSnapshot(T.TripTransfer.parse(await file.text()));
    } catch (error) { shareFeedback(error.message || '여행 파일을 확인해 주세요.'); }
    finally { event.target.value = ''; }
  }

  async function saveToDevice() {
    const trip = getActiveTrip();
    if (!trip) return;
    if (!await commitTrip(trip.id, () => {})) return;
    alert(`[이 기기에 저장 완료]\n[${trip.title}]의 최신 일정과 기록을 현재 브라우저 저장소에 보관했습니다. 다른 기기와 실시간으로 합쳐지지는 않으므로 공유 링크 또는 JSON 백업을 함께 사용하세요.`);
    renderActiveTripWorkspace();
  }

  // ?room= 주소는 예전 실시간 방 기능의 흔적이다. 룸코드만으로는 다른 기기의 여행을 가져올 수 없으므로 안내하고 주소를 정리한다.
  function checkRoomParam() {
    const roomParam = new URLSearchParams(location.search).get('room');
    if (!roomParam) return;
    const code = roomParam.trim().toUpperCase();
    replaceAppUrl(location.pathname + location.hash);
    showToast(`룸코드 ${code}만으로는 다른 기기의 여행을 불러올 수 없습니다. 여행 사본 링크를 요청해 주세요.`, 5000);
  }

  T.TripShare = Object.freeze({ open, options: tripShareOptions, buildUrl: buildTripShareUrl, sendFile: sendTripSnapshotFile, copyLink: copyTravelSnapshotLink,
    accept: acceptTravelSnapshot, archivePhotos: archiveIncomingPhotos, importHash: importTravelSnapshotHash, importFile: importTravelSnapshotFile, saveToDevice, checkRoomParam,
    download: downloadTravelFile });
  T.UiActions.define('share', {
    open: () => open(),
    copyLink: () => copyTravelSnapshotLink(),
    copyShortLink: () => copyTravelSnapshotLink({ brief: true }),
    prepareLink: () => prepareLink(),
    sendFile: () => sendTripSnapshotFile(),
    importFile: (element, event) => importTravelSnapshotFile(event),
    saveToDevice: () => saveToDevice()
  });
  // 다른 화면 파일과 검사가 부르는 예전 이름
  Object.assign(root, { tripShareOptions, downloadTravelFile, buildTripShareUrl, sendTripSnapshotFile, copyTravelSnapshotLink,
    acceptTravelSnapshot, importTravelSnapshotHash, importTravelSnapshotFile });
})(typeof window !== 'undefined' ? window : globalThis);
