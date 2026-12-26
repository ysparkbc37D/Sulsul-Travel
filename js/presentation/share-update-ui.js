/* 받은 계획의 새 판 반영하기 (v2.8.7, SulsulTravel.ShareUpdate). 여행 사본을 열었는데 같은 여행이 이미 있으면 trip-transfer-ui.js가 연다.
 * 무엇이 같은 여행이고 어디가 바뀌었는지는 domain/trip-update.js가 정한다. 이 창은 바뀐 곳을 보이고 고른 것만 저장한다.
 *   open(trip, payload, {fromUrl})  비교 창을 연다. 고르고 누르기 전에는 아무것도 저장하지 않는다.
 * 반영한 직후에는 통째로 되돌릴 수 있다. 그 사이 여행을 고쳤으면 되돌리지 않고 까닭을 알린다.
 * 셸 함수(State·openModal·closeModal·switchView·replaceAppUrl·commitTripsCommand·escapeHtml)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-share-update';
  const KIND = Object.freeze({ add: '추가', 'day-add': '추가', edit: '변경', day: '변경', dates: '날짜', info: '변경', block: '변경', move: '옮김', order: '순서', remove: '삭제', 'day-remove': '삭제', checklist: '추가', 'expense-add': '추가', 'expense-edit': '변경', 'expense-remove': '삭제', moments: '추가' });
  let job = null; // {tripId, revision, payload, fromUrl, result, chosen, busy}

  const currentTrip = () => State.trips.find(trip => trip.id === job?.tripId);
  const feedback = message => { const line = $('share-update-feedback'); if (line) line.textContent = message; };
  function whenText(iso) {
    const date = new Date(iso);
    return iso && Number.isFinite(date.getTime()) ? date.toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  }

  function detailHtml({ label, before, after }) {
    if (!before && !after) return `<small>${escapeHtml(label)}</small>`;
    return `<small>${escapeHtml(label)} ${before ? `<del>${escapeHtml(before)}</del> <span aria-hidden="true">→</span><span class="sr-only">에서</span> ` : ''}<ins>${escapeHtml(after)}</ins></small>`;
  }
  function rowHtml(change) {
    const removing = KIND[change.kind] === '삭제';
    return `<li><label class="share-update-row"><input type="checkbox" data-on-change="shareUpdate.toggle" data-change="${escapeHtml(change.id)}" ${job.chosen.has(change.id) ? 'checked' : ''}>
      <span><strong><b class="share-update-kind${removing ? ' is-remove' : ''}">${escapeHtml(KIND[change.kind])}</b> ${escapeHtml([change.time, change.title].filter(Boolean).join(' '))}${change.note ? ` <em>${escapeHtml(change.note)}</em>` : ''}</strong>${change.details.map(detailHtml).join('')}</span></label></li>`;
  }
  function groupsHtml(changes) {
    const groups = new Map();
    for (const change of changes) {
      if (!groups.has(change.group.key)) groups.set(change.group.key, { label: change.group.label, rows: [] });
      groups.get(change.group.key).rows.push(change);
    }
    return [...groups.values()].map(group => `<section class="share-update-group"><h4>${escapeHtml(group.label)}</h4><ul>${group.rows.map(rowHtml).join('')}</ul></section>`).join('');
  }

  function open(trip, payload, { fromUrl = false } = {}) {
    const result = T.TripUpdate.compare(trip, payload);
    job = { tripId: trip.id, revision: trip.revision ?? 0, payload, fromUrl, result, chosen: new Set(result.changes.filter(change => change.checked).map(change => change.id)), busy: false };
    let modal = $(MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
    }
    // 공유 창 위에 떠야 하므로 열 때마다 맨 뒤로 옮긴다.
    document.body.append(modal);
    const changed = result.changes.length > 0, sent = whenText(payload.exportedAt), had = whenText(result.previous), money = result.changes.some(change => change.kind === 'expense-edit');
    const whenHtml = sent ? `<p class="ui-note">받은 계획: ${escapeHtml(sent)}에 보냄${had ? ` · 지난번에 받은 판: ${escapeHtml(had)}에 보냄` : ''}</p>` : '';
    const noticesHtml = result.notices.length ? `<ul class="share-update-notices">${result.notices.map(notice => `<li>${escapeHtml(notice)}</li>`).join('')}</ul>` : '';
    const pickHtml = result.changes.length > 3 ? '<div class="ui-line"><button type="button" class="ui-btn" data-on-click="shareUpdate.all">모두 고르기</button><button type="button" class="ui-btn" data-on-click="shareUpdate.none">모두 풀기</button></div>' : '';
    const bodyHtml = changed
      ? `<p class="ui-text">같은 여행의 새 계획을 받았습니다. 체크한 곳만 내 여행에 반영하고, 고르지 않은 곳은 보낸 쪽이 다시 고칠 때까지 묻지 않습니다. 내 기록과 사진, 완료 표시, 예산은 바뀌지 않습니다.${money ? ' 내가 낸 지출의 금액이 바뀌면 지갑 잔액도 따라 바뀝니다.' : ''}</p>${whenHtml}${noticesHtml}${pickHtml}${groupsHtml(result.changes)}`
      : `<p class="ui-text">이미 가진 여행과 같은 계획입니다. 바뀐 곳이 없습니다.</p>${whenHtml}${noticesHtml}`;
    const mainHtml = changed
      ? '<button type="button" id="share-update-apply" class="companion-button companion-primary" data-on-click="shareUpdate.apply"></button>'
      : '<button type="button" id="share-update-open" class="companion-button companion-primary" data-on-click="shareUpdate.openTrip">여행 열기</button>';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="share-update-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="share-update-title">${changed ? '바뀐 계획 확인' : '바뀐 곳이 없습니다'}</h3><p>${escapeHtml(trip.title || '여행')}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="바뀐 계획 확인 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">${bodyHtml}</div>
        <div class="sheet-sticky-actions sheet-column"><p id="share-update-feedback" class="sheet-feedback" role="status" aria-live="polite"></p>${mainHtml}<button type="button" id="share-update-copy" class="companion-button" data-on-click="shareUpdate.asCopy">새 여행으로 따로 추가</button></div>
      </section>`;
    renderCount();
    openModal(MODAL_ID);
  }
  function renderCount() {
    const button = $('share-update-apply');
    if (!button) return;
    button.textContent = job.chosen.size ? `고른 ${job.chosen.size}곳 반영하기` : '반영할 곳을 골라 주세요';
    button.disabled = job.busy || !job.chosen.size;
  }
  function toggle(element) {
    if (!job || job.busy) return;
    if (element.checked) job.chosen.add(element.dataset.change); else job.chosen.delete(element.dataset.change);
    renderCount();
  }
  function pickAll(on) {
    if (!job || job.busy) return;
    job.chosen = new Set(on ? job.result.changes.map(change => change.id) : []);
    document.querySelectorAll(`#${MODAL_ID} [data-change]`).forEach(input => { input.checked = on; });
    renderCount();
  }
  function setBusy(busy) {
    job.busy = busy;
    document.querySelectorAll(`#${MODAL_ID} :is(.sheet-sticky-actions button,.sheet-scroll-body button,[data-change])`).forEach(element => { element.disabled = busy; });
    if (!busy) renderCount();
  }

  const conflict = message => Object.assign(new Error(message), { code: 'REVISION_CONFLICT' });
  // 저장 직전의 여행이 기대한 판일 때만 바꾼다.
  const replace = (tripId, revision, next, message) => current => current.map(trip => {
    if (trip.id !== tripId) return trip;
    if ((trip.revision ?? 0) !== revision) throw conflict(message);
    return { ...next, revision: trip.revision ?? 0 };
  });

  async function save(ids) {
    const trip = currentTrip();
    if (!trip || (trip.revision ?? 0) !== job.revision) { feedback('비교하는 동안 여행이 바뀌었습니다. 창을 닫고 링크나 파일을 다시 열어 주세요.'); return null; }
    let next = T.TripUpdate.apply(trip, job.payload, ids);
    if (ids.some(id => id === 'moments' || id.startsWith('expense:'))) next = await T.TripShare.archivePhotos(next);
    const saved = await commitTripsCommand(replace(trip.id, job.revision, next, '비교하는 동안 여행이 바뀌었습니다. 창을 닫고 다시 열어 주세요.'), { bumpTripId: trip.id });
    return saved ? trip : null;
  }
  async function apply() {
    if (!job || job.busy || !job.chosen.size) return false;
    const { tripId, fromUrl } = job, ids = [...job.chosen];
    setBusy(true);
    feedback('고른 곳을 저장하고 있습니다…');
    let before = null;
    try { before = await save(ids); }
    catch (error) { console.warn('[받은 계획 반영]', error); feedback('반영하지 못했습니다. 내 여행은 그대로입니다. 다시 시도해 주세요.'); }
    if (!before) { setBusy(false); if (/저장하고/.test($('share-update-feedback').textContent)) feedback('저장하지 못했습니다. 내 여행은 그대로입니다.'); return false; }
    finish(tripId, fromUrl);
    const revision = State.trips.find(trip => trip.id === tripId)?.revision ?? 0;
    T.UndoDelete.offer({ message: `바뀐 계획 ${ids.length}곳을 반영했습니다.`, restore: async () => {
      if (!await commitTripsCommand(replace(tripId, revision, before, '반영한 뒤 여행을 고쳐서 한 번에 되돌리지 못합니다.'), { bumpTripId: tripId })) return false;
      show(tripId);
      return true;
    } });
    return true;
  }
  function show(tripId) {
    State.activeTripId = tripId;
    T.HubView.updateFilterDropdowns();
    switchView('workspace');
  }
  function finish(tripId, fromUrl) {
    job.busy = false;
    if (fromUrl) replaceAppUrl(location.pathname + location.search);
    show(tripId);
    closeModal(MODAL_ID, true);
    closeModal('modal-share-room', true);
  }
  // 바뀐 곳이 없어도 받은 판을 기억해 둔다. 다음 판을 이 판과 견준다.
  async function openTrip() {
    if (!job || job.busy) return false;
    const { tripId, fromUrl, payload } = job;
    if (payload.trip?.id !== tripId) { setBusy(true); try { await save([]); } catch (error) { console.warn('[받은 계획 기억]', error); } }
    finish(tripId, fromUrl);
    return true;
  }
  async function asCopy() {
    if (!job || job.busy) return false;
    const { payload, fromUrl } = job;
    setBusy(true);
    feedback('새 여행으로 저장하고 있습니다…');
    const added = await T.TripShare.accept(payload, { fromUrl, asNew: true });
    job.busy = false;
    if (added) closeModal(MODAL_ID, true);
    else { setBusy(false); feedback('저장하지 못했습니다. 기존 여행은 그대로입니다.'); }
    return added;
  }

  T.ModalRules.define(MODAL_ID, { busy: () => !!job?.busy && '저장을 마친 뒤 닫아 주세요.' });
  T.ShareUpdate = Object.freeze({ open });
  T.UiActions.define('shareUpdate', {
    toggle: element => toggle(element),
    all: () => pickAll(true),
    none: () => pickAll(false),
    apply: () => apply(),
    openTrip: () => openTrip(),
    asCopy: () => asCopy()
  });
})(typeof window !== 'undefined' ? window : globalThis);
