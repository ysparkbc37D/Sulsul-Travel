/* AI 여행 비서 챗봇 모달 (v2.2.7, 계획 4단계 18차).
 * index.html의 #modal-ai-chat 제어와 sendAiChatMessage(약 130줄)을 옮겼다.
 * 무엇을 보낼지는 domain/chat-prompt.js가 정한다(v2.9.9: 이 여행의 날짜·일정과 앞서 나눈 말을 함께 보낸다).
 * 셸 함수(getActiveTrip·callGeminiApiWithFallback·escapeHtml)는 부를 때 찾는다.
 * 모든 동작은 data-on-click="aiChat.*"로 잇고, 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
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
    box.innerHTML = items.map(text => `<button type="button" class="ui-btn" data-on-click="aiChat.ask" data-question="${escapeHtml(text)}">${escapeHtml(text)}</button>`).join('');
    box.hidden = !items.length;
  }

  function syncWelcome() {
    const el = $('ai-chat-welcome-msg');
    if (el) el.textContent = buildWelcomeText();
  }

  // 대화 한 줄. 내 말은 오른쪽에 둔다.
  const lineHtml = (contentHtml, mine) => `<div class="chat-line${mine ? ' is-me' : ''}"><div class="chat-bubble">${contentHtml}</div></div>`;

  function buildErrorHtml(err) {
    const code = err?.code || err?.message;
    const [icon, title, text, tip, button] = code === 'GEMINI_KEY_MISSING'
      ? ['key', 'Gemini API 키가 필요합니다', '설정에서 본인의 Google Gemini API 키를 등록하면 물어볼 수 있습니다.', '일정 고치기, 환율 계산, 예약 글 읽기, 퀵 캡슐 기록은 키가 없어도 됩니다.', 'API 키 등록하기']
      : code === 'INVALID_API_KEY'
        ? ['alert', '등록한 API 키가 맞지 않습니다', 'Google AI Studio에서 받은 키(AIzaSy…)를 다시 확인해 주세요.', '', '키 다시 적기']
        : code === 'QUOTA_EXCEEDED'
          ? ['clock', '오늘 쓸 수 있는 만큼 다 썼습니다', 'Gemini API의 무료 한도를 넘었습니다. 잠시 후 다시 물어봐 주세요.', '저장된 일정·환율·SOS·기사님 카드는 그대로 쓸 수 있습니다.', '']
          : ['signal', '답을 받지 못했습니다', err?.userMessage || '인터넷 연결이 불안정합니다. 잠시 후 다시 물어봐 주세요.', '저장된 일정·환율·SOS·기사님 카드는 인터넷이 없어도 열립니다.', 'API 키 확인하기'];
    const tipHtml = tip ? `<p class="ui-note">${escapeHtml(tip)}</p>` : '';
    const buttonHtml = button ? `<button type="button" class="ui-btn" data-on-click="settings.openFromModal" data-close-modal="modal-ai-chat" data-tab="ai">${iconHtml('sliders')} ${escapeHtml(button)}</button>` : '';
    return `<strong class="chat-fail">${iconHtml(icon)} ${escapeHtml(title)}</strong><p>${escapeHtml(text)}</p>${tipHtml}${buttonHtml}`;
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

    container.insertAdjacentHTML('beforeend', lineHtml(escapeHtml(text), true));
    input.value = '';
    container.scrollTop = container.scrollHeight;

    loadingSeq += 1;
    const loadingId = `ai-chat-thinking-${Number(loadingSeq)}`;
    container.insertAdjacentHTML('beforeend', `<div id="${escapeHtml(loadingId)}" class="chat-line"><div class="chat-bubble is-waiting"><span class="icon-brass is-spinning">${iconHtml('spinner')}</span> 답을 생각하고 있어요…</div></div>`);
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
      container.insertAdjacentHTML('beforeend', lineHtml(reply.split('\n').map(line => escapeHtml(line)).join('<br>'), false));
      container.scrollTop = container.scrollHeight;
      return true;
    } catch (err) {
      if (loaderElem) loaderElem.remove();
      if (askedTripId !== chatTripId) return false;
      if (!input.value) input.value = text; // 다시 적지 않게 질문을 돌려준다(v2.9.9). 그새 새로 적은 글은 건드리지 않는다.
      container.insertAdjacentHTML('beforeend', lineHtml(buildErrorHtml(err), false));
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
