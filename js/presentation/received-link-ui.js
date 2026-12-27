/* 받은 링크 열기 (v2.8.8, SulsulTravel.ReceivedLink).
 *   - 설치한 앱에는 주소창이 없어 받은 링크를 열 곳이 없었다. 링크를 붙여 넣는 창을 둔다. 여행이 없는 첫 화면에서도 연다.
 *   - 앱을 열어 둔 탭의 주소 칸에 받은 링크를 붙여 넣어도 연다(openAddress, v3.0.3). 앱을 새로 열 때와 같은 길이다.
 *   - 메신저 안에서 링크를 열면 그 메신저 안에만 저장되고, 평소 쓰는 브라우저나 설치한 앱에는 보이지 않는다. 가져오기 전에 먼저 알린다.
 * 링크를 읽고 저장하는 일은 SulsulTravel.TripShare가 한다. 셸 함수(openModal·closeModal·showToast·escapeHtml)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-received-link';

  // 메신저 글째로 붙여 넣어도 링크만 찾는다. 결과는 '#share=' 뒤의 글이고 없으면 빈 글이다.
  const packedIn = text => /#share=([A-Za-z0-9+\-$%=/._]+)/.exec(String(text || ''))?.[1] || '';
  const feedback = message => { $('received-link-feedback').textContent = message; };

  function show(titleText, lineText, bodyHtml, actionsHtml) {
    let modal = $(MODAL_ID);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = MODAL_ID;
      modal.className = 'sheet-container sheet-closed';
      document.body.append(modal);
    }
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="received-link-heading">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="received-link-heading">${escapeHtml(titleText)}</h3><p>${escapeHtml(lineText)}</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="${escapeHtml(MODAL_ID)}" aria-label="받은 링크 창 닫기">${T.TravelSpirit.iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">${bodyHtml}</div>
        <div class="sheet-sticky-actions"><p id="received-link-feedback" class="sheet-feedback" role="status" aria-live="polite"></p>${actionsHtml}</div>
      </section>`;
    openModal(MODAL_ID);
  }

  function open() {
    show('받은 링크로 열기', '동행자가 보낸 여행 링크를 붙여 넣으세요.', `<p class="ui-text">저장하기 전에 무엇이 들어 있는지 먼저 보여 줍니다.</p>
      <div class="ui-part"><label for="received-link-text">받은 링크</label>
        <textarea id="received-link-text" class="ui-field" rows="3" placeholder="https://…#share=…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea></div>
      <div class="ui-line"><button type="button" class="ui-btn" data-on-click="receivedLink.paste" ${navigator.clipboard?.readText ? '' : 'hidden'}>${T.TravelSpirit.iconHtml('clip')} 붙여넣기</button><label class="ui-btn" for="trip-share-file">${T.TravelSpirit.iconHtml('doc')} 파일로 받았으면 여행 파일 가져오기</label></div>`,
      '<button type="button" class="companion-button companion-primary" data-on-click="receivedLink.submit">여행 열기</button>');
    // 주소에 받은 링크가 남아 있으면(저장하지 않고 닫은 경우) 미리 채운다.
    if (packedIn(location.hash)) $('received-link-text').value = location.href;
  }

  async function paste() {
    try { $('received-link-text').value = await navigator.clipboard.readText(); feedback(''); }
    catch (_) { feedback('자동으로 붙여 넣지 못했습니다. 칸을 길게 눌러 붙여 넣어 주세요.'); $('received-link-text').focus(); }
  }

  let opening = false;
  async function submit() {
    if (opening) return false;
    const text = $('received-link-text').value.trim(), packed = packedIn(text);
    if (!packed) {
      feedback(!text ? '받은 링크를 먼저 붙여 넣어 주세요.' : /[#&](?:invite|room)=/.test(text) ? '함께 계획하는 초대 링크입니다. 여행 사본 링크가 아니니 브라우저에서 바로 열어 주세요.' : '여행 사본 링크가 아닙니다. 주소에 #share= 가 들어 있는지 확인해 주세요.');
      return false;
    }
    opening = true;
    try {
      const payload = T.TripTransfer.parse(await T.ShareLink.unpack(packed));
      closeModal(MODAL_ID, true);
      return await T.TripShare.accept(payload, { fromUrl: packedIn(location.hash) === packed });
    } catch (error) { feedback(error.message || '링크를 읽지 못했습니다. 원본 링크를 다시 확인해 주세요.'); return false; }
    finally { opening = false; }
  }

  // 메신저 안에서 받은 링크를 열었으면 가져오기를 멈추고 알린다. 멈췄으면 true.
  function holdInApp() {
    const app = T.SettingsUI.inApp();
    if (!app) return false;
    const kakao = /KAKAOTALK/i.test(navigator.userAgent);
    show(`${app} 안에서 열렸어요`, '저장하기 전에 확인해 주세요.', `<p class="ui-text">여기에 저장하면 <b>${escapeHtml(app)} 안에만</b> 남습니다. 평소 쓰는 브라우저나 설치한 앱에서는 보이지 않고, ${escapeHtml(app)}의 저장 자료를 지우면 함께 사라질 수 있습니다.</p>
      <p class="ui-note">설치한 앱에서 열려면 링크를 복사한 뒤, 앱의 <b>받은 링크로 열기</b>에 붙여 넣으세요. 첫 화면이나 여행의 ‘동행·백업’에 있습니다.</p>`,
      `<div class="sheet-column">${kakao ? '<button type="button" class="companion-button companion-primary" data-on-click="receivedLink.outside">기본 브라우저로 열기</button>' : ''}
      <button type="button" class="companion-button${kakao ? '' : ' companion-primary'}" data-on-click="receivedLink.copy">링크 복사</button>
      <button type="button" class="companion-button" data-on-click="receivedLink.here">여기에서 그냥 열기</button></div>`);
    return true;
  }
  const outside = () => { location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`; };
  async function copy() {
    try { await navigator.clipboard.writeText(location.href); feedback('링크를 복사했습니다. 브라우저 주소창이나 설치한 앱에 붙여 넣으세요.'); }
    catch (_) { prompt('링크를 직접 복사하세요.', location.href); }
  }
  function here() { closeModal(MODAL_ID, true); return T.TripShare.importHash({ here: true }); }

  // 주소에 함께 계획하는 초대가 있으면 공유 창의 '공동 계획 연결'을 펴서 보인다.
  function openInvite() {
    if (!T.CollaborationUI.checkInviteOnStartup()) return false;
    openShareModal();
    $('travel-collaboration').closest('details').open = true;
    return true;
  }
  // 주소에 있는 초대나 여행 사본을 연다. 둘 다 없으면 조용히 끝낸다.
  const openAddress = async () => openInvite() || T.TripShare.importHash();

  T.ReceivedLink = Object.freeze({ open, submit, holdInApp, packedIn, openInvite, openAddress });
  T.UiActions.define('receivedLink', { open: () => open(), paste: () => paste(), submit: () => submit(), outside: () => outside(), copy: () => copy(), here: () => here() });
})(window);
