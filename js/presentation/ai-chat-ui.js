/* AI 여행 비서 챗봇 모달 (v2.2.7, 계획 4단계 18차).
 * index.html의 #modal-ai-chat 제어와 sendAiChatMessage(약 130줄)을 옮겼다.
 * 무엇을 보낼지는 domain/chat-prompt.js가 정한다(v2.9.9: 이 여행의 날짜·일정과 앞서 나눈 말을 함께 보낸다).
 * 셸 함수(getActiveTrip·callGeminiApiWithFallback·escapeHtml)는 부를 때 찾는다.
 * 모든 동작은 data-on-click="aiChat.*"로 잇고, 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);

  let sendingChat = false;
  let chatKeyBound = false;
  let loadingSeq = 0;
  let chatTripId = null;
  let turns = []; // 이 여행에서 주고받은 말. 창을 새로 열면 사라지고 어디에도 저장하지 않는다.

  function bindInputEnterKey() {
    if (chatKeyBound) return;
    const input = $('ai-chat-input');
    if (!input) return;
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        void sendAiChatMessage();
      }
    });
    chatKeyBound = true;
  }

  function buildWelcomeText() {
    const trip = typeof getActiveTrip === 'function' ? getActiveTrip() : null;
    const countries = Array.isArray(trip?.countries) ? trip.countries.filter(Boolean) : [];
    const cities = Array.isArray(trip?.cities) ? trip.cities.filter(Boolean) : [];
    const placeLabel = [countries.slice(0, 2).join('·'), cities.slice(0, 2).join('·')].filter(Boolean).join(' ');
    if (placeLabel) {
      return `안녕하세요! 술술 AI 여행 비서입니다. 이 여행(${placeLabel})의 날짜와 일정을 알고 있어요. 동선, 먹거리, 교통처럼 궁금한 것을 물어보세요.`;
    }
    return '안녕하세요! 술술 AI 여행 비서입니다. 이 여행의 날짜와 일정을 알고 있어요. 동선, 먹거리, 교통처럼 궁금한 것을 물어보세요.';
  }

  // 여행 도구의 'AI 비서'(v2.7.4). v1.4.2에서 머리글을 정리할 때 여는 버튼이 사라져 창만 남아 있었다.
  function openAiChat() {
    openModal('modal-ai-chat');
  }

  // 다른 여행에서 열면 앞 여행의 대화를 비운다. 답은 여행마다 다른 내용이라 섞이면 잘못 읽는다.
  function startConversationForTrip() {
    const tripId = getActiveTrip()?.id ?? null;
    if (tripId === chatTripId) return;
    if (chatTripId !== null) [...($('ai-chat-messages')?.children || [])].slice(1).forEach(node => node.remove());
    chatTripId = tripId;
    turns = [];
    renderSuggestions();
  }

  // 무엇을 물을 수 있는지 첫 질문을 보여 주고, 한 번 물으면 거둔다.
  function renderSuggestions() {
    const box = $('ai-chat-suggestions');
    if (!box) return;
    const items = turns.length ? [] : T.ChatPrompt.suggestions(getActiveTrip());
    box.innerHTML = items.map(text => `<button type="button" class="sulsul-chip" data-on-click="aiChat.ask" data-question="${escapeHtml(text)}">${escapeHtml(text)}</button>`).join('');
    box.hidden = !items.length;
  }

  function syncWelcome() {
    const el = $('ai-chat-welcome-msg');
    if (el) el.textContent = buildWelcomeText();
  }

  function buildErrorHtml(err) {
    if (err?.code === 'GEMINI_KEY_MISSING' || err?.message === 'GEMINI_KEY_MISSING') {
      return [
        '<div class="space-y-2">',
        '  <div class="font-bold text-amber-400 flex items-center gap-1.5"><i class="fa-solid fa-key"></i> Gemini API 키가 아직 설정되지 않았습니다</div>',
        `  <p class="text-slate-300 leading-relaxed">실시간 맞춤형 AI 여행 비서를 사용하시려면 상단 [설정]에서 개인 Google Gemini API 키를 등록해 주세요.</p>`,
        '  <div class="pt-1 flex items-center gap-2"><button type="button" data-on-click="settings.openFromModal" data-close-modal="modal-ai-chat" data-tab="ai" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1 transition shadow cursor-pointer"><i class="fa-solid fa-gear text-[10px]"></i> API 키 등록하러 가기</button></div>',
        `  <div class="text-[11px] text-slate-400 pt-1.5 border-t border-[#23304c]">${T.TravelSpirit.iconHtml('bulb')} <strong>키 없이도 되는 기능:</strong> 일정 수동 편집, 오프라인 환율 계산, 바우처 텍스트 파싱, 퀵 캡슐 기록은 API 키 없이 바로 사용할 수 있습니다.</div>`,
        '</div>'
      ].join('');
    }
    if (err?.code === 'INVALID_API_KEY') {
      return [
        '<div class="space-y-2">',
        '  <div class="font-bold text-rose-400 flex items-center gap-1.5"><i class="fa-solid fa-circle-exclamation"></i> 등록된 API 키 오류 (400)</div>',
        '  <p class="text-slate-300 leading-relaxed">입력하신 Gemini API 키가 올바르지 않습니다. Google AI Studio에서 발급받은 정확한 키(AIzaSy...)를 다시 확인해 주세요.</p>',
        '  <div class="pt-1 flex items-center gap-2"><button type="button" data-on-click="settings.openFromModal" data-close-modal="modal-ai-chat" data-tab="ai" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1 transition shadow cursor-pointer"><i class="fa-solid fa-pen-to-square text-[10px]"></i> 키 다시 입력하기</button></div>',
        '</div>'
      ].join('');
    }
    if (err?.code === 'QUOTA_EXCEEDED') {
      return [
        '<div class="space-y-2">',
        '  <div class="font-bold text-amber-400 flex items-center gap-1.5"><i class="fa-solid fa-hourglass-half"></i> 일일 무료 할당량 초과 (429)</div>',
        '  <p class="text-slate-300 leading-relaxed">구글 Gemini API의 무료 일일 호출 한도가 일시적으로 초과되었습니다. 잠시 후 다시 질문해 주세요.</p>',
        `  <div class="text-[11px] text-slate-400 pt-1 border-t border-[#23304c]">${T.TravelSpirit.iconHtml('bulb')} <strong>오프라인 안내:</strong> 저장된 일정·환율·긴급 SOS·기사님 카드는 네트워크와 무관하게 계속 이용할 수 있습니다.</div>`,
        '</div>'
      ].join('');
    }
    return [
      '<div class="space-y-2">',
      '  <div class="font-bold text-amber-400 flex items-center gap-1.5"><i class="fa-solid fa-wifi"></i> 일시적 연결 오류 / 오프라인 전환</div>',
      `  <p class="text-slate-300 leading-relaxed">${escapeHtml(err?.userMessage || '네트워크 연결이 불안정하여 오프라인 모드로 자동 전환되었습니다.')}</p>`,
      `  <div class="text-[11px] text-slate-400 pt-1.5 border-t border-[#23304c]">${T.TravelSpirit.iconHtml('bulb')} <strong>오프라인 안내:</strong> 저장된 일정·환율·긴급 SOS·기사님 카드는 네트워크 없이 바로 확인할 수 있습니다.</div>`,
      `  <div class="pt-1 flex items-center gap-2"><button type="button" data-on-click="settings.openFromModal" data-close-modal="modal-ai-chat" data-tab="ai" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1 transition shadow cursor-pointer">${T.TravelSpirit.iconHtml('sliders')} API 키 연결 상태 점검</button></div>`,
      '</div>'
    ].join('');
  }

  async function sendAiChatMessage() {
    if (sendingChat) return false;
    bindInputEnterKey();
    const input = $('ai-chat-input');
    const container = $('ai-chat-messages');
    const sendBtn = $('ai-chat-send-btn');
    if (!input || !container) return false;
    const text = input.value.trim();
    if (!text) return false;

    sendingChat = true;
    if (sendBtn) sendBtn.disabled = true;

    container.insertAdjacentHTML('beforeend', [
      '<div class="flex items-start justify-end gap-2">',
      `  <div class="p-3 rounded-xl bg-amber-500 text-slate-950 font-medium max-w-[85%]">${escapeHtml(text)}</div>`,
      '  <span class="w-6 h-6 rounded-full ai-chat-me font-bold flex items-center justify-center text-[10px] shrink-0">나</span>',
      '</div>'
    ].join(''));
    input.value = '';
    container.scrollTop = container.scrollHeight;

    loadingSeq += 1;
    const loadingId = `ai-chat-thinking-${Number(loadingSeq)}`;
    container.insertAdjacentHTML('beforeend', [
      `<div id="${escapeHtml(loadingId)}" class="flex items-start gap-2">`,
      '  <span class="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-bold flex items-center justify-center text-[10px] shrink-0">AI</span>',
      '  <div class="p-3 rounded-xl bg-[#141c2e] border border-[#23304c] text-slate-400 text-xs flex items-center gap-2 max-w-[85%] animate-pulse">',
      '    <i class="fa-solid fa-spinner fa-spin text-amber-400 text-xs"></i>',
      '    <span>AI 비서가 답변을 생각하고 있습니다...</span>',
      '  </div>',
      '</div>'
    ].join(''));
    const loaderElem = $(loadingId);
    const askedTripId = chatTripId;
    container.scrollTop = container.scrollHeight;

    try {
      const reply = T.ChatPrompt.plain(await callGeminiApiWithFallback(T.ChatPrompt.build({ trip: getActiveTrip(), history: turns, question: text })));
      if (!reply) throw Object.assign(new Error('EMPTY_REPLY'), { userMessage: '답이 비어 있었어요. 잠시 뒤 다시 물어봐 주세요.' });
      if (loaderElem) loaderElem.remove();
      if (askedTripId !== chatTripId) return false; // 기다리는 동안 다른 여행의 대화로 바뀌었다.

      turns.push({ role: 'me', text }, { role: 'ai', text: reply });
      renderSuggestions();
      const formattedReply = reply.split('\n').map(line => escapeHtml(line)).join('<br>');
      container.insertAdjacentHTML(
        'beforeend',
        '<div class="flex items-start gap-2">' +
          '<span class="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-bold flex items-center justify-center text-[10px] shrink-0">AI</span>' +
          '<div class="p-3 rounded-xl bg-[#141c2e] border border-[#23304c] text-slate-200 leading-relaxed max-w-[85%]">' + formattedReply + '</div>' +
        '</div>'
      );
      container.scrollTop = container.scrollHeight;
      return true;
    } catch (err) {
      if (loaderElem) loaderElem.remove();
      if (askedTripId !== chatTripId) return false;
      if (!input.value) input.value = text; // 다시 적지 않게 질문을 돌려준다(v2.9.9). 그새 새로 적은 글은 건드리지 않는다.
      const errorHtml = buildErrorHtml(err);
      container.insertAdjacentHTML(
        'beforeend',
        '<div class="flex items-start gap-2">' +
          '<span class="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-bold flex items-center justify-center text-[10px] shrink-0">AI</span>' +
          '<div class="p-3 rounded-xl bg-[#141c2e] border border-[#23304c] text-slate-200 leading-relaxed max-w-[85%]">' + errorHtml + '</div>' +
        '</div>'
      );
      container.scrollTop = container.scrollHeight;
      return false;
    } finally {
      sendingChat = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function ask(question) {
    const input = $('ai-chat-input');
    if (!input || sendingChat) return false;
    input.value = question;
    return sendAiChatMessage();
  }

  T.ModalRules.define('modal-ai-chat', {
    onOpened: () => { T.SettingsUI.updateAiChatStatusBadge(); bindInputEnterKey(); startConversationForTrip(); syncWelcome(); renderSuggestions(); }
  });

  T.UiActions.define('aiChat', {
    open: () => openAiChat(),
    ask: el => ask(el.dataset.question),
    send: () => sendAiChatMessage()
  });

  T.AiChat = Object.freeze({
    send: sendAiChatMessage
  });
})(typeof window !== 'undefined' ? window : globalThis);
