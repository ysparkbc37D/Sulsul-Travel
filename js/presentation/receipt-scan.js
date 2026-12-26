/* 영수증 사진 판독 (v2.3.5, 계획 4단계 화면 분리 26차).
 * index.html 인라인 스크립트의 [16] 영수증 사진·Vision OCR(triggerReceiptScan·handleReceiptScan·callGeminiVisionApiWithFallback)과
 * AI 초안 생성·적용 안의 영수증 분기를 SulsulTravel.ReceiptScan 하나로 묶었다.
 * 사진 준비와 폼 상태는 SulsulTravel.ExpenseEditor, 판독 요청과 검토는 AI 초안 작업(startAiDraftJob)이 맡는다.
 * Gemini 호출은 글 초안과 같은 callGeminiApiWithFallback에 사진(image)을 실어 보낸다. 예전에는 사진 전용 호출이 따로 있어
 * 잘못된 키(400)·사용 한도(429)를 구분하지 못하고 모델 셋을 모두 부른 뒤 일반 실패 문구만 보였다(v2.3.4에서 재현, 실록 140호).
 * 셸 함수(State·getActiveTrip·openModal·showToast·startAiDraftJob·callGeminiApiWithFallback·parseJsonBlock)는 부를 때 찾는다.
 * 검사가 startAiDraftJob을 바꿔 외부 호출을 막으므로 여기서 붙잡아 두지 않는다. 동작은 expenses-tab.js의 expenses.receipt*가 잇는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MAX_PHOTOS = 8;

  const PROMPT = `당신은 세계 최고 수준의 글로벌 여행 영수증 및 티켓 정밀 OCR & 한국어 번역 전문가입니다.
제공된 영수증/티켓 사진에서 다음 정보를 정밀 판독하고, 외국어(일본어, 베트남어, 태국어, 중국어, 영어, 스페인어, 프랑스어, 이탈리아어, 독일어 등)로 된 상호명과 구매 품목 내역을 한국인 여행자가 직관적으로 이해할 수 있는 자연스러운 한국어로 번역하여 오직 순수 JSON 규격으로만 출력하세요:
{
  "merchant": "상호명/방문장소명 (외국어일 경우 원어와 친절한 한글 번역 병기, 예: '이치란 라멘 (Ichiran)', '콩카페 (Cộng Cà Phê)', '스타벅스 시부야점 (Starbucks)', '빅씨 마트 (Big C)')",
  "itemSummary": "결제 품목 및 사용 내역의 친절한 한글 번역 요약 (예: '돈코츠 라멘 2그릇 + 반숙란 2개', '코코넛 스무디 커피 2잔 + 크루아상', '사그라다 파밀리아 성인 입장권 2매', '생수 및 망고 간식')",
  "currency": "영수증에 명시된 통화 코드 (ISO 4217 대문자 3자리, 예: THB, VND, JPY, EUR, USD, KRW, TWD, HKD, GBP, CHF 등 전 세계 통화)",
  "amount": 총 결제 금액 (숫자만, 소수점 포함 가능, 쉼표 제외),
  "category": "food" (식비/카페) 또는 "flight" (항공/교통) 또는 "lodging" (숙박) 또는 "tour" (관광/투어/입장권) 또는 "shopping" (쇼핑/마트) 또는 "etc" (기타),
  "date": "YYYY-MM-DD" (영수증에 명시된 경우만, 없으면 빈 문자열)
}
반드시 JSON 문자열 외에 아무런 마크다운이나 텍스트를 출력하지 마세요.`;

  // 입력창 안의 '앨범' 입력을 연다. 입력창이 닫혀 있으면 handleFile이 새 지출 입력을 연다.
  function trigger() {
    const input = $('exp-receipt-file') || $('exp-tab-receipt-file');
    if (input) input.click();
  }

  function setPreparing(form, preparing) {
    form.photosLoading = preparing;
    $('exp-form-submit-btn').disabled = preparing;
  }

  // 고른 사진을 지출 입력창 사진에 더하고 판독 초안 작업을 시작한다. 사진을 붙이면 true를 돌려준다.
  async function handleFile(event) {
    const editor = T.ExpenseEditor, form = editor.state;
    const file = event.target?.files?.[0];
    if (!file) return;
    if (event.target) event.target.value = '';
    if (form.saving || form.photosLoading) { showToast('사진 준비 또는 저장을 마친 뒤 다시 선택해 주세요.'); return false; }

    if (event.target?.id?.startsWith('exp-tab-') || !form.sessionId) editor.openAdd();
    else openModal('modal-expense');
    const session = form.sessionId, loader = $('receipt-scan-loading');
    loader?.classList.remove('hidden');
    setPreparing(form, true);
    editor.feedback('영수증 사진을 준비하고 있습니다…');
    try {
      if (form.photos.length >= MAX_PHOTOS) throw new Error(`사진은 최대 ${MAX_PHOTOS}장까지 첨부할 수 있습니다.`);
      const photo = await editor.compressPhoto(file, { preset: 'document' });
      if (form.sessionId !== session) return false;
      form.photos.push(photo);
      form.primaryPhotoIndex = form.photos.length - 1;
      editor.setMode('detailed');
      editor.renderPhotos();
      setPreparing(form, false);
      editor.feedback('영수증 사진이 준비됐습니다. 자동 입력을 기다리거나 직접 입력해 저장할 수 있습니다.');
      try {
        const trip = getActiveTrip();
        if (!trip) throw new Error('TRIP_NOT_FOUND');
        await startAiDraftJob({
          id: `receipt:${trip.id}:${trip.revision}:${Date.now()}`,
          tripId: trip.id,
          targetId: 'expense-form',
          kind: 'receipt',
          baseRevision: trip.revision || 0,
          input: { prompt: PROMPT, base64: photo, mimeType: /^data:([^;]+);/.exec(photo)?.[1] || 'image/jpeg', expenseSession: session, expenseSnapshot: editor.snapshot() }
        });
      } catch (error) {
        console.warn('[영수증 판독] 초안 작업 실패:', error?.message);
        showToast('영수증을 읽지 못했습니다. 입력값은 바꾸지 않았으며 직접 입력할 수 있습니다.', { mark: 'alert', ms: 5000 });
      }
      return true;
    } catch (error) {
      if (form.sessionId === session) editor.feedback(error.message || '영수증 사진을 준비하지 못했습니다. JPEG/PNG로 다시 선택해 주세요.');
      return false;
    } finally {
      if (form.sessionId === session) { setPreparing(form, false); loader?.classList.add('hidden'); }
    }
  }

  // 판독 분류(food·flight …)를 지출 입력창의 분류 키로 바꾼다. 입력창 채우기와 검토 화면이 같이 쓴다.
  function categoryKey(raw) {
    const category = raw || 'meal';
    return category === 'food' ? 'meal' : category === 'flight' ? 'transport' : category;
  }

  // 검토 화면의 '제안' 칸 글자. 입력창에 실제로 들어갈 값(품목, 분류는 한글 이름)을 보인다(v2.3.6).
  function reviewText(receipt) {
    const key = categoryKey(receipt.category);
    const label = (T.ExpenseAnalytics?.CATEGORIES || []).find(cat => cat.key === key)?.label || key;
    return [receipt.merchant, receipt.itemSummary ? `품목: ${receipt.itemSummary}` : '', `${receipt.amount} ${receipt.currency}`, `분류: ${label}`, receipt.date ? `날짜: ${receipt.date}` : '']
      .filter(Boolean).join('\n');
  }

  // AI 초안 작업의 생성 단계(generateAiDraftPayload)가 부른다.
  async function readDraft(job, { signal } = {}) {
    const raw = await callGeminiApiWithFallback(job.input.prompt, {
      signal, image: { base64: job.input.base64, mimeType: job.input.mimeType }
    });
    return { receipt: parseJsonBlock(raw, '{', '}'), source: 'gemini-vision' };
  }

  // 검토에서 승인한 판독값을 지금 열린 지출 입력창에 채운다. 저장은 사용자가 입력창에서 한다.
  // 입력창 세션·내용·여행 수정 번호 중 하나라도 바뀌었으면 'conflict'다.
  function applyDraft(job) {
    const editor = T.ExpenseEditor;
    if (job.input.expenseSession && job.input.expenseSession !== editor.state.sessionId) return 'conflict';
    if (job.input.expenseSnapshot && job.input.expenseSnapshot !== editor.snapshot()) return 'conflict';
    const trip = State.trips.find(item => item.id === job.tripId);
    if (!trip || trip.id !== State.activeTripId || trip.revision !== job.baseRevision) return 'conflict';
    const receipt = job.draft.receipt;
    const titleEl = $('exp-form-title'), currEl = $('exp-form-curr'), amountEl = $('exp-form-amount'), dateEl = $('exp-form-date'), memoEl = $('exp-form-memo');

    // 한글로 옮긴 상호명과 품목을 채운다.
    if (titleEl) {
      if (receipt.merchant && receipt.itemSummary) titleEl.value = `${receipt.merchant} · ${receipt.itemSummary}`;
      else if (receipt.merchant) titleEl.value = receipt.merchant;
      else if (receipt.itemSummary) titleEl.value = receipt.itemSummary;
    }
    if (memoEl && receipt.itemSummary) memoEl.value = `[품목 내역] ${receipt.itemSummary}`;
    // 영수증 통화가 이 여행의 통화 목록에 없어도 칩과 숨은 select에 더해 고른다.
    // (예전에는 없는 함수를 확인한 뒤 숨은 select 값만 바꿔, 목록에 없는 통화는 빈 값이 되어 환율 1로 저장될 수 있었다.)
    if (currEl && receipt.currency) editor.selectCurrency(receipt.currency.toUpperCase());
    if (amountEl && receipt.amount) amountEl.value = receipt.amount;
    if (dateEl && receipt.date) dateEl.value = receipt.date;

    editor.selectCategory(categoryKey(receipt.category));
    editor.updateKrwPreview();
    editor.updatePaymentSources();

    [titleEl, currEl, amountEl, dateEl, memoEl].forEach(el => {
      if (!el) return;
      el.classList.add('ring-2', 'ring-emerald-400');
      setTimeout(() => el.classList.remove('ring-2', 'ring-emerald-400'), 2500);
    });
    showToast(`영수증 스캔 완료: ${receipt.merchant || '지출'} (한글 번역 적용됨)`, { mark: 'receipt' });
    return 'applied';
  }

  T.ReceiptScan = Object.freeze({ PROMPT, trigger, handleFile, readDraft, applyDraft, categoryKey, reviewText });
})(typeof window !== 'undefined' ? window : globalThis);
