/* 현지 회화 창 (v2.9.9, SulsulTravel.PhrasebookUI). 무슨 말을 보일지와 문장은 domain/phrasebook.js가 정한다.
 * 뜻(한국어)을 먼저 보이고, 문장을 누르면 상대에게 보여 줄 만큼 크게 한다. 듣기는 기기에 든 음성을 쓰고,
 * 그 말의 음성이 없으면 없다고 알린다. 약국·병원·경찰에서 쓰는 말은 SOS 카드로 보낸다.
 * 셸 함수(getActiveTrip·openModal·closeModal·showToast·escapeHtml)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const MODAL = 'modal-phrasebook';
  const $ = id => root.document.getElementById(id);
  const view = { key: '', lang: 'en', langs: ['en'], big: '' };

  function sync() {
    const trip = getActiveTrip(), choice = T.Phrasebook.choose(trip, trip ? T.TripAdapter.resolveTodayDayIndex(trip) : 0), key = `${trip?.id || ''}:${choice.lang}`;
    // 같은 여행에서 손수 고른 말은 창을 다시 열어도 남긴다. 나라가 바뀌면 그 나라의 말로 돌아간다.
    if (view.key !== key) Object.assign(view, { key, lang: choice.lang });
    Object.assign(view, { langs: choice.langs, big: '' });
    $('phrasebook-note').textContent = choice.note;
  }

  function render() {
    const { LANGS } = T.Phrasebook, canSpeak = !!root.speechSynthesis && typeof root.SpeechSynthesisUtterance === 'function';
    const near = view.langs.includes(view.lang) ? view.langs : [view.lang, ...view.langs];
    const chipsHtml = near.map(lang => `<button type="button" data-on-click="phrasebook.pick" data-lang="${escapeHtml(lang)}" aria-pressed="${lang === view.lang ? 'true' : 'false'}" class="sulsul-chip ${lang === view.lang ? 'is-active' : ''}">${escapeHtml(LANGS[lang].label)}</button>`).join('');
    const optionsHtml = Object.keys(LANGS).filter(lang => !near.includes(lang)).map(lang => `<option value="${escapeHtml(lang)}">${escapeHtml(LANGS[lang].label)}</option>`).join('');
    $('phrasebook-langs').innerHTML = `${chipsHtml}<select data-on-change="phrasebook.pickOther" aria-label="다른 말 고르기"><option value="">다른 말</option>${optionsHtml}</select>`;
    $('phrasebook-cards').innerHTML = T.Phrasebook.cards(view.lang).map(card => {
      const big = view.big === card.id;
      const tipHtml = card.tip ? `<span class="phrase-card-tip">${escapeHtml(card.tip)}</span>` : '';
      const speakHtml = canSpeak ? `<button type="button" data-on-click="phrasebook.speak" data-id="${escapeHtml(card.id)}" aria-label="${escapeHtml(card.meaning)} 소리로 듣기"><i class="fa-solid fa-volume-high" aria-hidden="true"></i></button>` : '';
      return `<article class="phrase-card ${big ? 'is-big' : ''}">
        <button type="button" class="phrase-card-text" data-on-click="phrasebook.enlarge" data-id="${escapeHtml(card.id)}" aria-pressed="${big ? 'true' : 'false'}" title="${big ? '보통 크기로' : '크게 보여 주기'}">
          <span class="phrase-card-meaning">${escapeHtml(card.meaning)}</span>
          <strong lang="${escapeHtml(LANGS[view.lang].voice)}">${escapeHtml(card.phrase)}</strong>
          <span class="phrase-card-read">${escapeHtml(card.read)}</span>${tipHtml}
        </button>
        <div class="phrase-card-actions">${speakHtml}<button type="button" data-on-click="phrasebook.copy" data-id="${escapeHtml(card.id)}" aria-label="${escapeHtml(card.meaning)} 현지어 복사"><i class="fa-regular fa-copy" aria-hidden="true"></i></button></div>
      </article>`;
    }).join('');
  }

  function open() {
    sync();
    render();
    root.speechSynthesis?.getVoices(); // 크롬은 처음 물을 때 빈 목록을 주고 뒤에 채운다. 창을 열 때 미리 묻는다.
    openModal(MODAL);
  }
  function pick(lang) {
    if (!T.Phrasebook.has(lang)) return;
    Object.assign(view, { lang, big: '' });
    render();
    $('phrasebook-langs').querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  function enlarge(id) {
    view.big = view.big === id ? '' : id;
    render();
    const card = $('phrasebook-cards').querySelector(`[data-on-click="phrasebook.enlarge"][data-id="${id}"]`);
    card?.focus({ preventScroll: true });
    card?.closest('.phrase-card')?.scrollIntoView({ block: 'nearest' });
  }
  const cardOf = id => T.Phrasebook.cards(view.lang).find(card => card.id === id);

  const langOf = voice => String(voice.lang || '').replace('_', '-').toLowerCase();
  // 같은 말의 음성을 고른다. 기기에 든 것을 먼저 쓰고, 홍콩 음성(광둥어)으로 보통화를 읽히지 않는다.
  function voiceFor(voices, code) {
    const want = code.toLowerCase(), base = want.split('-')[0];
    const same = voices.filter(voice => langOf(voice).split('-')[0] === base && !/^zh-(?:hk|mo)|^yue/.test(langOf(voice)));
    return [...same].sort((a, b) => (langOf(b) === want) - (langOf(a) === want) || (b.localService === true) - (a.localService === true))[0] || null;
  }
  function speak(id) {
    const synth = root.speechSynthesis, card = cardOf(id);
    if (!synth || !card) return;
    const { text, voice: code } = T.Phrasebook.speech(view.lang, card.phrase), voices = synth.getVoices(), voice = voiceFor(voices, code), label = T.Phrasebook.LANGS[view.lang].label;
    if (voices.length && !voice) { showToast(`이 기기에는 ${label} 음성이 없어요. 글자를 눌러 크게 보여 주세요.`); return; }
    const line = new root.SpeechSynthesisUtterance(text);
    line.lang = code;
    line.rate = 0.85;
    if (voice) line.voice = voice;
    line.onerror = event => { if (!['canceled', 'interrupted'].includes(event?.error)) showToast('소리를 내지 못했어요. 글자를 눌러 크게 보여 주세요.'); };
    synth.cancel();
    synth.speak(line);
  }

  async function copy(id) {
    const phrase = cardOf(id)?.phrase;
    if (!phrase) return;
    try { await navigator.clipboard.writeText(phrase); showToast(`복사했어요: ${phrase}`); }
    catch (_) { showToast('복사하지 못했어요. 글자를 눌러 크게 보여 주세요.'); }
  }
  function openSos() {
    closeModal(MODAL);
    T.CompanionModals.openSos();
  }

  T.ModalRules.define(MODAL, { onClosed: () => root.speechSynthesis?.cancel() });
  T.UiActions.define('phrasebook', {
    open: () => open(),
    pick: el => pick(el.dataset.lang),
    pickOther: el => pick(el.value),
    enlarge: el => enlarge(el.dataset.id),
    speak: el => speak(el.dataset.id),
    copy: el => copy(el.dataset.id),
    openSos: () => openSos()
  });
  T.PhrasebookUI = Object.freeze({ open, pick, voiceFor });
})(typeof window !== 'undefined' ? window : globalThis);
