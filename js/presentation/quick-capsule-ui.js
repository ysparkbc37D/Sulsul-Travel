/* 현장 퀵 캡슐 (v2.2.9, 계획 4단계 20차). 순간 기록(momentEntries)의 빠른 입력 방식이다.
 * js/presentation/companion-ui.js의 퀵 캡슐 구역(#modal-quick-capsule, 약 375줄)을 옮겼다.
 * 날짜·사진·저장·AI 승인 경계는 순간 기록과 같다. 별도 컬렉션을 만들지 않는다.
 * 창 상태는 State.capsuleEditor다. 창을 닫으면(ModalRules 등록이 stopVoice({discard:true})를 부른다) 음성 인식을 즉시 끊고
 * 그 뒤에 도착한 인식 결과는 버린다. 예전에는 닫은 뒤에도 마이크가 켜진 채 숨은 입력칸에 받아 적었다.
 * 셸 함수(getActiveTrip·commitTripCommand·startAiDraftJob·openModal·showToast·escapeHtml·momentEntries·refreshMomentSurfaces)와
 * SulsulTravel 도메인 모듈은 부를 때 찾는다. 동작은 data-on-*="capsule.*"로 잇고, 불러올 때는 등록만 한다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);
  const MODAL = 'modal-quick-capsule';

  const MOODS = Object.freeze([
    { key: 'wonder', label: '감탄/경이', icon: 'spark' },
    { key: 'food', label: '꿀맛/맛집', icon: 'food' },
    { key: 'tip', label: '여행 꿀팁', icon: 'bulb' },
    { key: 'warning', label: '주의/바가지', icon: 'alert' },
    { key: 'moved', label: '감동', icon: 'heart' },
    { key: 'photo', label: '포토스팟', icon: 'camera' }
  ].map(Object.freeze));

  const moodLabel = key => MOODS.find(mood => mood.key === key)?.label || '';
  const isOpen = () => { const modal = $(MODAL); return !!modal && !modal.classList.contains('sheet-closed'); };

  function entries(trip, date) {
    return (Array.isArray(trip?.momentEntries) ? trip.momentEntries : [])
      .filter(entry => entry?.source === 'capsule' && entry.date === date)
      .sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00') || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  }
  function currentTrip() { const editor = State.capsuleEditor; return editor ? State.trips.find(trip => trip.id === editor.tripId) : null; }
  // 지금 현지 날짜가 여행 안이면 그 날, 아니면 여행 단계에 맞는 날을 고른다. 사용자가 바꿀 수 있다.
  function defaultDayIndex(trip) {
    const today = T.TripAdapter.localDateKey(new Date(), trip.timeZone);
    const exact = (trip.days || []).findIndex(day => day.date === today);
    return exact >= 0 ? exact : T.TripAdapter.resolveTodayDayIndex(trip);
  }
  function setFeedback(message) {
    if (State.capsuleEditor) State.capsuleEditor.feedback = message;
    const element = $('capsule-feedback');
    if (element) element.textContent = message;
  }

  // 음성 인식을 멈춘다. discard면 abort로 끊고 남은 결과도 버린다(창을 닫을 때). 아니면 stop으로 마지막 결과를 받는다.
  function stopVoice({ discard = false } = {}, editor = State.capsuleEditor) {
    if (!editor?.recognition) return;
    const recognition = editor.recognition;
    if (discard) editor.voiceDiscarded = true;
    try { discard ? recognition.abort() : recognition.stop(); } catch (_) {}
    editor.recognition = null; editor.recording = false;
    $('capsule-mic-btn')?.classList.remove('is-recording');
    $('capsule-mic-btn')?.setAttribute('aria-pressed', 'false');
  }

  function open(element) {
    element?.closest?.('details')?.removeAttribute('open');
    const trip = getActiveTrip();
    if (!trip?.days?.length) { showToast('먼저 여행 일정을 만들어 주세요.'); return; }
    stopVoice({ discard: true });
    State.capsuleEditor = { tripId: trip.id, dayIndex: defaultDayIndex(trip), mood: 'wonder', photo: null, busy: false, usedVoice: false, recognition: null, recording: false, voiceDiscarded: false, feedback: '' };
    render(false);
    setFeedback('');
    openModal(MODAL);
  }

  function setMood(key) {
    const editor = State.capsuleEditor;
    if (!editor || !MOODS.some(mood => mood.key === key)) return;
    editor.mood = key;
    render(true);
  }

  function selectDay(value) {
    const editor = State.capsuleEditor, trip = currentTrip(), dayIndex = Number(value);
    if (!editor || !trip?.days?.[dayIndex]) return;
    editor.dayIndex = dayIndex;
    render(true);
  }

  function toggleVoice() {
    const editor = State.capsuleEditor;
    if (!editor) return;
    const SpeechRec = root.SpeechRecognition || root.webkitSpeechRecognition;
    const status = $('capsule-mic-status'), micButton = $('capsule-mic-btn');
    if (!SpeechRec) { showToast('현재 브라우저가 음성 인식을 지원하지 않습니다. 텍스트로 직접 입력해 주세요.'); return; }
    if (editor.recording) {
      stopVoice({}, editor);
      if (status) status.textContent = '음성 인식을 멈췄어요. 내용을 확인하고 보관하세요.';
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = 'ko-KR'; recognition.continuous = true; recognition.interimResults = true;
      const before = $('capsule-text-input')?.value || '';
      editor.voiceDiscarded = false;
      // 이 인식이 아직 이 창의 것인지: 창이 열려 있고, 같은 편집이며, 닫으며 버리지 않았을 때만 결과를 쓴다.
      const live = () => State.capsuleEditor === editor && !editor.voiceDiscarded && isOpen();
      recognition.onstart = () => {
        if (!live()) return;
        editor.recording = true; micButton?.classList.add('is-recording'); micButton?.setAttribute('aria-pressed', 'true');
        if (status) status.textContent = '듣고 있어요. 여러 문장을 이어서 말씀해 주세요.';
      };
      recognition.onresult = event => {
        if (!live()) return;
        // 0번 인덱스부터 모든 결과를 합쳐 연속 발화에서 앞 문장이 잘리지 않게 한다(v2.6.0).
        const chunks = [];
        for (let i = 0; i < event.results.length; ++i) {
          const piece = String(event.results[i]?.[0]?.transcript || '').trim();
          if (piece) chunks.push(piece);
        }
        const transcript = chunks.join(' ');
        const target = $('capsule-text-input');
        // 이미 적은 메모 뒤에 이어 붙인다. 덮어쓰지 않는다.
        if (target && transcript) { target.value = before ? `${before} ${transcript}` : transcript; editor.usedVoice = true; T.DraftRecovery.touch(); }
      };
      recognition.onerror = event => {
        editor.recording = false; editor.recognition = null; micButton?.classList.remove('is-recording'); micButton?.setAttribute('aria-pressed', 'false');
        if (status && live()) status.textContent = '음성 인식을 사용할 수 없어요. 직접 입력해 주세요.';
        console.warn('SpeechRecognition error:', event?.error);
      };
      recognition.onend = () => {
        editor.recording = false; editor.recognition = null; micButton?.classList.remove('is-recording'); micButton?.setAttribute('aria-pressed', 'false');
        if (status && live()) status.textContent = '음성 인식이 끝났어요. 내용을 확인하고 보관하세요.';
      };
      editor.recognition = recognition;
      recognition.start();
    } catch (error) {
      console.warn('Failed to start speech recognition:', error);
      showToast('마이크를 시작하지 못했습니다. 권한을 확인하거나 직접 입력해 주세요.');
    }
  }

  function renderPhotoPreview() {
    const editor = State.capsuleEditor, preview = $('capsule-photo-preview');
    const save = $('capsule-save-btn');
    for (const id of ['capsule-photo-input', 'capsule-photo-pick']) if ($(id)) $(id).disabled = !!editor?.busy;
    if (save) save.disabled = !!editor?.busy;
    if (!preview) return;
    const source = editor?.photo ? T.MediaRepository.photoSource({ photos: [editor.photo.source], photoThumbnails: [editor.photo.thumbnail] }, 0, { thumbnail: true }) : '';
    preview.innerHTML = editor?.busy ? '<span class="ui-note">사진 준비 중…</span>' : source ? `
      <div class="capsule-photo"><img src="${escapeHtml(source)}" alt="첨부할 사진 미리보기"><button type="button" class="ui-icon-btn" data-on-click="capsule.removePhoto" aria-label="첨부한 사진 빼기">${iconHtml('close')}</button></div>` : '';
  }

  async function onPhotoInput(event) {
    const editor = State.capsuleEditor, file = event.target.files?.[0];
    event.target.value = '';
    if (!editor || !file || editor.busy) return;
    editor.busy = true; renderPhotoPreview();
    setFeedback('사진의 비율을 유지해 보관본과 썸네일을 준비하고 있어요…');
    try {
      // 순간 기록과 같은 압축·IndexedDB 보관 경로. 원본 data URL을 여행 문서에 넣지 않는다.
      const prepared = await T.mediaRepository.prepare(file, { tripId: editor.tripId });
      if (State.capsuleEditor !== editor) return;
      editor.photo = prepared;
      setFeedback('사진이 준비되었습니다. 보관하기를 누르면 저장됩니다.');
    } catch (error) {
      if (State.capsuleEditor === editor) setFeedback(error?.message || '사진을 준비하지 못했습니다. 다시 선택해 주세요.');
    } finally {
      editor.busy = false;
      if (State.capsuleEditor === editor) renderPhotoPreview();
    }
  }

  function removePhoto() {
    const editor = State.capsuleEditor;
    if (!editor || editor.busy) return;
    editor.photo = null;
    renderPhotoPreview();
  }

  function buildEntry(trip, editor, text) {
    const day = trip.days[editor.dayIndex];
    const local = T.TripAdapter.localDateKey(new Date(), trip.timeZone);
    const now = new Date().toISOString();
    const spotId = $('capsule-spot-select')?.value || '';
    const spotIndex = spotId ? (day.spots || []).findIndex(spot => spot.id === spotId) : -1;
    const spot = spotIndex >= 0 ? day.spots[spotIndex] : null;
    const photo = editor.photo;
    const speaker = String($('capsule-speaker-input')?.value || '').trim().slice(0, 24);
    return {
      id: `moment_${crypto.randomUUID()}`,
      source: 'capsule', capture: editor.usedVoice ? 'voice' : 'text',
      ...(speaker ? { speaker } : {}),
      date: day.date, dayIndex: editor.dayIndex,
      // 다른 날을 골랐으면 지금 시각을 그 날의 기록 시각으로 쓰지 않는다.
      time: day.date === local ? T.TripAdapter.localTimeKey(new Date(), trip.timeZone) : '',
      text, mood: editor.mood,
      photos: photo ? [photo.source] : [], photoThumbnails: photo ? [photo.thumbnail] : [], mediaIds: photo ? [photo.mediaId] : [], coverIndex: 0,
      activityLink: spot ? { dayIndex: editor.dayIndex, spotIndex, title: spot.title || '일정', date: day.date, time: spot.time || '', city: day.city || '', ...(spot.recordId ? { recordId: spot.recordId } : {}), spotId: spot.id } : null,
      visibility: 'private', createdAt: now, updatedAt: now
    };
  }

  async function save() {
    const editor = State.capsuleEditor, trip = currentTrip();
    if (!editor || editor.busy) return false;
    if (!trip?.days?.[editor.dayIndex]) { setFeedback('여행 날짜를 찾지 못했습니다. 창을 닫고 다시 열어 주세요.'); return false; }
    const textInput = $('capsule-text-input');
    const text = (textInput?.value || '').trim();
    if (!text && !editor.photo) { setFeedback('음성·메모 또는 사진을 먼저 남겨 주세요.'); return false; }
    stopVoice({}, editor);
    const entry = buildEntry(trip, editor, text);
    editor.busy = true;
    let saved;
    try {
      saved = await commitTripCommand({ tripId: trip.id, expectedRevision: trip.revision, change: copy => {
        copy.momentEntries = Array.isArray(copy.momentEntries) ? copy.momentEntries : [];
        copy.momentEntries.push(entry);
      } });
    } finally { editor.busy = false; }
    if (!saved) {
      // 실패하면 입력·사진을 그대로 두고 성공 안내를 띄우지 않는다.
      setFeedback('보관하지 못했습니다. 입력한 글과 사진은 이 창에 그대로 있어요. 저장 공간을 확인한 뒤 다시 눌러 주세요.');
      return false;
    }
    editor.photo = null; editor.usedVoice = false;
    if (textInput) textInput.value = '';
    T.DraftRecovery.sync('capsule');
    setFeedback('순간 기록으로 보관했습니다. 기록 탭과 여행 이야기에도 함께 나타납니다.');
    render(true);
    refreshMomentSurfaces();
    showToast('퀵 캡슐을 순간 기록으로 보관했습니다.');
    return true;
  }

  async function remove(entryId) {
    const editor = State.capsuleEditor, trip = currentTrip();
    if (!editor || editor.busy || !trip) return false;
    if (!momentEntries(trip).some(entry => entry.id === entryId)) return false;
    if (!confirm('이 캡슐의 글과 사진을 삭제할까요? 다른 기록은 그대로이며, 지운 직후 10초 동안 되돌릴 수 있습니다.')) return false;
    editor.busy = true;
    let saved, removed = null, at = 0;
    try {
      saved = await commitTripCommand({ tripId: trip.id, expectedRevision: trip.revision, change: copy => {
        const list = momentEntries(copy);
        at = list.findIndex(entry => entry.id === entryId); removed = list[at] || null;
        copy.momentEntries = list.filter(entry => entry.id !== entryId);
      } });
    } finally { editor.busy = false; }
    if (!saved) { setFeedback('삭제하지 못했습니다. 캡슐은 그대로 남아 있습니다.'); return false; }
    render(true);
    refreshMomentSurfaces();
    if (removed) T.TripActions.offerListItem({ tripId: trip.id, field: 'momentEntries', item: removed, index: at, message: '캡슐을 삭제했습니다.', refresh: () => { if (State.capsuleEditor) render(true); refreshMomentSurfaces(); } });
    return true;
  }

  function diarySource(capsules) {
    return capsules.map(entry => `[${[entry.time || '시각 미상', entry.speaker ? `화자:${entry.speaker}` : '', entry.activityLink?.title, moodLabel(entry.mood)].filter(Boolean).join(' · ')}] ${entry.text || '(사진만 남김)'}`).join('\n');
  }

  // AI는 캡슐 메모를 하루 기록 초안으로 엮기만 한다. 승인 전에는 아무것도 저장하지 않는다.
  async function generateDiary() {
    const editor = State.capsuleEditor, trip = currentTrip();
    if (!editor || editor.busy || !trip) return;
    const day = trip.days?.[editor.dayIndex];
    const capsules = entries(trip, day?.date);
    if (!day || !capsules.some(entry => (entry.text || '').trim())) { setFeedback('글이 있는 캡슐을 먼저 남겨 주세요. 사진만으로는 일기를 엮지 않아요.'); return; }
    const city = day.city || '여행지';
    const sourceText = diarySource(capsules);
    const prompt = `당신은 여행 에세이 편집자입니다. 아래는 여행자가 ${day.date} ${city}에서 직접 남긴 현장 메모입니다.
메모에 있는 사실과 감정만 사용해 자연스러운 1인칭 한국어 하루 기록으로 엮으세요.
메모에 없는 장소·음식·사람·시각·날씨·감각을 지어내지 마세요. 메모가 짧으면 짧게 쓰세요. 제목·머리말·설명 없이 본문만 쓰세요.

[현장 메모]
${sourceText}`;
    setFeedback('AI 제안을 준비하고 있어요. 승인하기 전에는 저장되지 않습니다…');
    const button = $('btn-ai-synthesize-diary');
    if (button) button.disabled = true;
    try {
      const result = await startAiDraftJob({ id: `capsule-diary:${trip.id}:${day.id}:${Date.now()}`, tripId: trip.id, targetId: day.id, kind: 'capsule-diary', baseRevision: trip.revision || 0,
        input: { dayId: day.id, date: day.date, dayIndex: editor.dayIndex, city, sourceText, capsuleIds: capsules.map(entry => entry.id), prompt } });
      if (State.capsuleEditor === editor) setFeedback(result?.state === 'awaiting_review' ? 'AI 제안을 비교하고 승인하면 이 날의 순간 기록으로 저장됩니다. 캡슐 원문은 그대로 남아요.' : 'AI 제안을 만들지 못했습니다. 캡슐은 그대로 있어요.');
    } catch (_) {
      if (State.capsuleEditor === editor) setFeedback('AI 연결을 확인해 주세요. 캡슐은 그대로 있어요.');
    } finally {
      const current = $('btn-ai-synthesize-diary');
      if (current) current.disabled = false;
    }
  }

  // 승인된 AI 일기를 새 순간 기록으로 저장한다. 그사이 캡슐이 바뀌었으면 적용하지 않는다.
  async function applyDiaryDraft(job) {
    const trip = State.trips.find(item => item.id === job.tripId);
    const day = trip?.days?.find(item => item.id === job.input.dayId);
    if (!trip || !day || day.date !== job.input.date) return 'conflict';
    if (diarySource(entries(trip, day.date)) !== job.input.sourceText) return 'conflict';
    const now = new Date().toISOString();
    const result = await TripRepository.applyDraft({ tripId: trip.id, baseRevision: job.baseRevision, jobId: job.id, mutate: copy => {
      copy.momentEntries = Array.isArray(copy.momentEntries) ? copy.momentEntries : [];
      copy.momentEntries.push({ id: `moment_${crypto.randomUUID()}`, source: 'capsule-diary', date: day.date, dayIndex: copy.days.findIndex(item => item.id === day.id), time: '',
        title: `${job.input.city} 하루 이야기`, originalText: job.input.sourceText, text: job.draft.text, aiDraftAcceptedAt: now, capsuleIds: job.input.capsuleIds,
        photos: [], photoThumbnails: [], mediaIds: [], coverIndex: 0, activityLink: null, visibility: 'private', createdAt: now, updatedAt: now });
    } });
    if (result.status === 'applied' && State.capsuleEditor?.tripId === trip.id) {
      setFeedback('승인한 AI 글을 순간 기록으로 저장했습니다. 원래 메모도 함께 보관됩니다.');
      render(true);
    }
    return result.status;
  }

  function capsuleItemHtml(entry) {
    const photo = T.MediaRepository.photoSource(entry, entry.coverIndex || 0, { thumbnail: true });
    const label = [entry.time || '시각 미상', entry.speaker || '', entry.activityLink?.title || '길거리', moodLabel(entry.mood)].filter(Boolean).join(' · ');
    return `<div class="capsule-list-item">
        ${photo ? `<img src="${escapeHtml(photo)}" alt="캡슐 사진">` : ''}
        <div><small>${escapeHtml(label)}</small>${entry.text ? `<p>${escapeHtml(entry.text)}</p>` : ''}</div>
        <button type="button" class="ui-icon-btn" data-on-click="capsule.remove" data-entry="${escapeHtml(entry.id)}" aria-label="${escapeHtml(label)} 캡슐 삭제">${iconHtml('trash')}</button>
      </div>`;
  }

  function render(preserveText = true) {
    const container = $('quick-capsule-content');
    const editor = State.capsuleEditor, trip = currentTrip();
    if (!container) return;
    if (!editor || !trip?.days?.length) { container.innerHTML = '<p class="ui-none">여행을 선택한 뒤 다시 열어 주세요.</p>'; return; }
    const day = trip.days[editor.dayIndex] || trip.days[0];
    const spots = (day.spots || []).filter(spot => T.LiveItinerary.active(spot));
    const existingText = preserveText ? ($('capsule-text-input')?.value || '') : '';
    const existingSpeaker = preserveText ? ($('capsule-speaker-input')?.value || '') : '';
    const selectedSpot = preserveText ? ($('capsule-spot-select')?.value || '') : '';
    const dayCapsules = entries(trip, day.date);
    const today = T.TripAdapter.localDateKey(new Date(), trip.timeZone);
    const dayOptionsHtml = trip.days.map((item, index) => `<option value="${Number(index)}" ${index === editor.dayIndex ? 'selected' : ''}>Day ${Number(index + 1)} · ${escapeHtml(item.date || '날짜 미정')}${item.city ? ` · ${escapeHtml(item.city)}` : ''}${item.date === today ? ' (오늘)' : ''}</option>`).join('');
    const spotOptionsHtml = spots.map((spot, index) => `<option value="${escapeHtml(spot.id)}" ${spot.id === selectedSpot ? 'selected' : ''}>${Number(index + 1)}. ${escapeHtml(spot.title || spot.name || '일정')}</option>`).join('');
    const moodsHtml = MOODS.map(mood => `<button type="button" class="spirit-chip" data-on-click="capsule.mood" data-mood="${escapeHtml(mood.key)}" aria-pressed="${editor.mood === mood.key ? 'true' : 'false'}">${iconHtml(mood.icon)} ${escapeHtml(mood.label)}</button>`).join('');
    const listHtml = dayCapsules.length ? `<div class="capsule-list">${dayCapsules.map(capsuleItemHtml).join('')}</div>` : '<p class="ui-none">아직 이 날의 캡슐이 없습니다. 첫 감상을 남겨 보세요.</p>';
    const diaryHtml = dayCapsules.some(entry => (entry.text || '').trim()) ? `<button type="button" class="ui-link" id="btn-ai-synthesize-diary" data-on-click="capsule.diary">${iconHtml('spark')} AI 일기 초안</button>` : '';

    container.innerHTML = `
      <div class="capsule-talk">
        <button type="button" id="capsule-mic-btn" data-on-click="capsule.voice" aria-pressed="${editor.recording ? 'true' : 'false'}" class="capsule-mic-btn ${editor.recording ? 'is-recording' : ''}" aria-label="음성으로 메모 말하기">${iconHtml('mic')}</button>
        <p id="capsule-mic-status" role="status">마이크를 누르고 말하거나 아래에 적어 주세요.</p>
      </div>
      <div class="ui-part">
        <label for="capsule-text-input">메모</label>
        <textarea id="capsule-text-input" class="ui-field" rows="3" placeholder="걷거나 구경하며 느낀 감상, 꿀팁, 가게 이름">${escapeHtml(existingText)}</textarea>
      </div>
      <div class="ui-line" role="group" aria-label="느낌">${moodsHtml}</div>
      <div class="ui-line">
        <label for="capsule-photo-input" class="ui-btn">${iconHtml('camera')} 사진 찍기</label><input type="file" id="capsule-photo-input" accept="image/*" capture="environment" data-on-change="capsule.photo" class="hidden">
        <label for="capsule-photo-pick" class="ui-btn">${iconHtml('photo')} 고르기</label><input type="file" id="capsule-photo-pick" accept="image/*" data-on-change="capsule.photo" class="hidden">
        <div id="capsule-photo-preview"></div>
      </div>
      <div class="ui-pair">
        <div class="ui-part"><label for="capsule-day-select">날짜</label><select id="capsule-day-select" class="ui-field" data-on-change="capsule.day">${dayOptionsHtml}</select></div>
        <div class="ui-part"><label for="capsule-spot-select">관련 일정 <small>선택</small></label><select id="capsule-spot-select" class="ui-field"><option value="">일정 없이 기록</option>${spotOptionsHtml}</select></div>
        <div class="ui-part"><label for="capsule-speaker-input">말한 사람 <small>선택</small></label><input type="text" id="capsule-speaker-input" class="ui-field" maxlength="24" value="${escapeHtml(existingSpeaker)}" placeholder="나 또는 동행자 이름"></div>
      </div>
      ${day.date !== today ? '<p class="ui-note">오늘이 아닌 날짜를 골랐어요. 기록 시각은 비워 두고 저장합니다.</p>' : ''}
      <div class="ui-part">
        <div class="ui-line"><h4>이 날의 캡슐 ${dayCapsules.length}개</h4>${diaryHtml}</div>
        ${listHtml}
      </div>`;
    renderPhotoPreview();
  }

  const api = Object.freeze({ MOODS, moodLabel, entries, open, setMood, selectDay, toggleVoice, stopVoice, onPhotoInput, removePhoto, save, remove, generateDiary, applyDiaryDraft, render });
  T.QuickCapsule = api;

  const draftText = () => ($('capsule-text-input')?.value || '').trim();
  // 앱이 꺼졌을 때 되살릴 글(v2.8.2)
  T.DraftRecovery.define('capsule', { modal: MODAL, label: '퀵 캡슐',
    read: () => {
      const editor = State.capsuleEditor;
      if (!editor || !draftText()) return null;
      return { tripId: editor.tripId, dayId: currentTrip()?.days?.[editor.dayIndex]?.id || '', mood: editor.mood, speaker: $('capsule-speaker-input')?.value || '', spotId: $('capsule-spot-select')?.value || '', photoCount: editor.photo ? 1 : 0, text: $('capsule-text-input').value };
    },
    restore: data => {
      const trip = State.trips.find(item => item.id === data.tripId);
      if (!trip?.days?.length) return false;
      root.openTripWorkspace(trip.id);
      open();
      const editor = State.capsuleEditor, dayIndex = trip.days.findIndex(day => day.id === data.dayId);
      if (dayIndex >= 0) editor.dayIndex = dayIndex;
      if (MOODS.some(mood => mood.key === data.mood)) editor.mood = data.mood;
      render(false);
      $('capsule-text-input').value = data.text;
      $('capsule-speaker-input').value = data.speaker;
      if ([...$('capsule-spot-select').options].some(option => option.value === data.spotId)) $('capsule-spot-select').value = data.spotId;
      return true;
    } });

  T.ModalRules.define(MODAL, {
    dirty: () => Boolean(draftText()),
    busy: () => State.capsuleEditor?.busy && '캡슐 저장을 마친 뒤 닫아 주세요.',
    onClosed: () => stopVoice({ discard: true })
  });

  T.UiActions.define('capsule', {
    open: element => api.open(element),
    mood: element => api.setMood(element.dataset.mood),
    day: element => api.selectDay(element.value),
    voice: () => api.toggleVoice(),
    photo: (element, event) => api.onPhotoInput(event),
    removePhoto: () => api.removePhoto(),
    save: () => api.save(),
    remove: element => api.remove(element.dataset.entry),
    diary: () => api.generateDiary()
  });
})(typeof window !== 'undefined' ? window : globalThis);
