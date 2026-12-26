/* 여행 엽서 만들기 창 (v2.6.6, v3.0.1에 essay-ui.js에서 나눔. SulsulTravel.PostcardUI).
 * 에세이 한 편을 엽서 그림으로 만들어 두 번 안에 보낸다(열기 → 공유). 그림은 postcard-art.js가 그린다.
 * - 지도·사진·글꼴이 온 뒤에 공유와 저장을 연다. 아이폰은 누른 바로 그때 파일이 있어야 공유 창이 열리므로 그림 파일을 미리 만들어 둔다.
 * - 지도를 끝내 받지 못하면 그 사실을 알리고 지도 없이 보낼 수 있게 연다. 다시 열면 한 번 더 받는다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-essay-postcard';
  const PHOTO_CARD_PATIENCE = 2500; // 사진 엽서는 지도가 우표에만 들어간다. 이만큼만 기다린다.
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const notify = message => root.showToast(message, 3000);

  // data는 엽서에 쓸 글과 지도, photo는 다 받은 사진, blob·file은 지금 보이는 그림의 파일
  const state = { essayId: '', sample: false, style: 'classic', data: null, photo: null, blob: null, file: null, filename: '', turn: 0, shot: null };

  function ensureModal() {
    if ($(MODAL_ID)) return;
    const stylesHtml = T.PostcardArt.STYLES.map(({ id, icon, label }) => `<button type="button" class="spirit-chip" data-on-click="essay.setPostcardStyle" data-style="${escapeHtml(id)}">${iconHtml(icon)}${escapeHtml(label)}</button>`).join('');
    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="essay.closePostcard"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="essay-postcard-title">
        <div class="sheet-sticky-header sheet-head">
          <h3 id="essay-postcard-title">여행 엽서 만들기</h3>
          <button type="button" class="sheet-x" data-on-click="essay.closePostcard" aria-label="엽서 카드 창 닫기">${iconHtml('close')}</button>
        </div>
        <div id="essay-postcard-body" class="sheet-scroll-body">
          <canvas id="essay-postcard-canvas" class="postcard-canvas" width="1080" height="1350" role="img"></canvas>
          <div class="postcard-styles" role="group" aria-label="엽서 스타일">${stylesHtml}</div>
          <p id="postcard-feedback" role="status" aria-live="polite"></p>
          <p id="postcard-private">${iconHtml('lock')} 비공개로 둔 글입니다. 본문은 보내지 않습니다.</p>
        </div>
        <div class="sheet-sticky-actions sheet-pair">
          <button type="button" id="postcard-download-btn" class="companion-button" data-on-click="essay.downloadPostcard">${iconHtml('download')}이미지 저장</button>
          <button type="button" id="postcard-share-btn" class="companion-button companion-primary" data-on-click="essay.sharePostcard">${iconHtml('share')}엽서 공유</button>
        </div>
      </section>`;
    document.body.append(modal);
  }

  const feedback = message => { $('postcard-feedback').textContent = message; };
  const openButtons = on => ['postcard-share-btn', 'postcard-download-btn'].forEach(id => { $(id).disabled = !on; });

  function essayOf({ essayId, sample }) {
    const find = essays => essays.find(essay => essay.id === essayId) || null;
    return sample ? find(T.TravelEssays.SAMPLE_PREVIEW_ESSAYS) : T.EssayStore.read(state => find(state.essays));
  }
  // 지도 경계선은 읽는 때에 있는 만큼만 담긴다. 지도를 받은 뒤에 다시 읽는다.
  const read = essay => T.TravelEssays.extractPostcardData(essay, { catalog: T.TravelPlaces.buildCatalog(T.PlaceStore.getState()) });

  function loadPhoto(source) {
    if (!source) return Promise.resolve(null);
    return new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = source;
    });
  }

  function draw() {
    const canvas = $('essay-postcard-canvas'), label = T.PostcardArt.STYLES.find(style => style.id === state.style).label;
    T.PostcardArt.paint(canvas, state.data, state);
    canvas.setAttribute('aria-label', `${label} 엽서 미리보기. ${state.data.regionName}, ${state.data.oneLine}`);
    document.querySelectorAll(`#${MODAL_ID} [data-style]`).forEach(button => button.setAttribute('aria-pressed', button.dataset.style === state.style ? 'true' : 'false'));
  }

  // 지금 그림을 파일로 만든다. 그사이 그림이 바뀌었으면 버린다.
  function snapshot() {
    const canvas = $('essay-postcard-canvas'), name = String(state.data.title).replace(/[<>:"/\\|?*\s]+/g, '_').slice(0, 32), filename = `sulsul_postcard_${name || '엽서'}.png`;
    Object.assign(state, { blob: null, file: null, filename });
    const shot = state.shot = new Promise(resolve => canvas.toBlob(blob => {
      if (blob && state.shot === shot) Object.assign(state, { blob, file: new File([blob], filename, { type: 'image/png' }) });
      resolve(state.shot === shot);
    }, 'image/png'));
    return shot;
  }

  async function prepare(essay) {
    const turn = ++state.turn, loader = T.PostcardArt.loaderOf(state.data);
    openButtons(false);
    feedback(loader && !loader.ready() && !state.data.photo ? '지도 그림을 받는 중입니다. 잠시만 기다려 주세요.' : '엽서를 그리는 중입니다.');
    draw();
    const map = loader ? loader.load().then(() => true, () => false) : Promise.resolve(true);
    const [mapReady, photo] = await Promise.all([
      state.data.photo ? Promise.race([map, new Promise(resolve => setTimeout(resolve, PHOTO_CARD_PATIENCE, false))]) : map,
      loadPhoto(state.data.photo), T.PostcardArt.loadFonts(state.data)
    ]);
    if (turn !== state.turn) return;
    Object.assign(state, { data: read(essay), photo });
    draw();
    await snapshot();
    if (turn !== state.turn) return;
    openButtons(true);
    feedback(mapReady || photo ? '엽서가 준비되었습니다. 제목·한 줄·앱 주소와 함께 보냅니다.' : '지도 그림을 받지 못해 지도 없이 만들었습니다. 엽서를 다시 열면 한 번 더 받습니다.');
  }

  function open(essayId, { sample = false } = {}) {
    const essay = essayOf({ essayId, sample });
    if (!essay) { notify('엽서로 만들 에세이를 찾지 못했습니다.'); return false; }
    ensureModal();
    Object.assign(state, { essayId, sample, data: read(essay), photo: null, blob: null, file: null });
    $('postcard-private').hidden = sample || essay.visibility !== 'private';
    prepare(essay);
    root.openModal(MODAL_ID);
    return true;
  }

  function setStyle(style) {
    if (!T.PostcardArt.STYLES.some(item => item.id === style)) return;
    state.style = style;
    draw();
    snapshot();
  }

  // ── 보내기 ──
  function saveFile() {
    const url = URL.createObjectURL(state.blob), link = document.createElement('a');
    link.href = url;
    link.download = state.filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function download() {
    if (!state.blob) await state.shot;
    if (!state.blob) { notify('엽서 그림을 준비하지 못했습니다.'); return false; }
    saveFile();
    feedback(`${state.filename} 파일을 저장했습니다.`);
    notify('엽서 그림을 저장했습니다.');
    return true;
  }

  async function share() {
    if (!state.blob) await state.shot;
    const { data, file } = state, text = `${data.title}\n“${data.oneLine}”\n${data.appUrl}`;
    if (typeof navigator.share === 'function') {
      try {
        if (file && (!navigator.canShare || navigator.canShare({ files: [file] }))) await navigator.share({ files: [file], title: data.title, text });
        else await navigator.share({ title: data.title, text, url: data.appUrl });
        feedback('여행 엽서를 공유 창으로 넘겼습니다.');
        notify('여행 엽서를 공유했습니다.');
        return true;
      } catch (error) {
        if (error?.name === 'AbortError') { feedback('공유를 취소했습니다. 다시 공유하거나 그림으로 저장할 수 있습니다.'); return false; }
      }
    }
    // 공유 창이 없는 기기에서는 그림을 저장하고 글을 복사해 둔다.
    if (!state.blob) { notify('엽서 그림을 준비하지 못했습니다.'); return false; }
    saveFile();
    const copied = await (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => true, () => false);
    feedback(copied ? '공유 창을 열 수 없어 그림을 저장하고 한 줄과 앱 주소를 복사했습니다.' : '공유 창을 열 수 없어 그림을 저장했습니다.');
    notify('엽서 그림을 저장했습니다.');
    return true;
  }

  // 닫으면 받고 있던 것을 버리고 큰 그림을 놓아준다.
  T.ModalRules.define(MODAL_ID, { onClosed: () => { state.turn++; Object.assign(state, { photo: null, blob: null, file: null, shot: null }); } });

  T.UiActions.define('essay', {
    openPostcard: el => open(el.dataset.essayId, { sample: el.dataset.sample === 'true' }),
    closePostcard: () => root.closeModal(MODAL_ID, true),
    setPostcardStyle: el => setStyle(el.dataset.style),
    sharePostcard: () => share(),
    downloadPostcard: () => download()
  });

  T.PostcardUI = Object.freeze({ state, open });
})(typeof window !== 'undefined' ? window : globalThis);
