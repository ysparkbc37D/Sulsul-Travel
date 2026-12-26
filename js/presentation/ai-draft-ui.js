/* AI 초안 검토·승인 화면 (v2.3.6, 계획 4단계 화면 분리 27차).
 * index.html 인라인 스크립트 [12]의 화면 쪽(검토 창 그리기·작업 시작·승인·버리기·취소, 일정 초안·여행기 다듬기 시작)을
 * SulsulTravel.AiDraft 하나로 묶었다. 초안 생성·검증·적용 엔진(callGeminiApiWithFallback·getAiOrchestrator·
 * generateAiDraftPayload·validateAiDraftPayload·applyAiDraftPayload)은 아직 셸에 있고 부를 때 찾는다.
 * 셸에는 다른 화면과 검사가 부르는 입구(startAiDraftJob·approveActiveAiDraft·rejectActiveAiDraft·cancelActiveAiJob·
 * generateAiItinerary·generateAiJournalEssay)가 한 줄씩 남는다. 검사가 startAiDraftJob을 바꿔 외부 호출을 막으므로
 * 이 파일의 시작 함수들도 전역 startAiDraftJob을 부른다.
 * 셸 함수(State·getActiveTrip·openModal·closeModal·showToast·refreshActivitySurfaces·renderActiveTripWorkspace)는 부를 때 찾는다.
 * 동작은 data-on-click="aiDraft.*"로 잇는다. 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const TEXT_KINDS = ['journal', 'activity-journal', 'moment-journal', 'capsule-diary', 'essay-draft', 'essay-polish'];
  const TITLES = {
    replan: 'AI RePlan 제안 검토', itinerary: 'AI 일정 제안 검토', 'moment-journal': 'AI 순간 기록 다듬기',
    'capsule-diary': 'AI 캡슐 일기 초안 검토', 'activity-journal': 'AI 일정 기록 다듬기', journal: 'AI 여행기 초안 검토',
    'essay-draft': 'AI 여행 에세이 초안 검토', 'essay-polish': 'AI 여행 에세이 다듬기 검토',
    receipt: '영수증 판독 결과 검토'
  };
  const FAILURES = {
    GEMINI_KEY_MISSING: 'Gemini API 키를 먼저 등록해 주세요. (설정에서 등록 가능)',
    INVALID_API_KEY: '등록한 Gemini API 키를 확인해 주세요.',
    QUOTA_EXCEEDED: 'AI 사용 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',
    INVALID_OUTPUT: 'AI 응답이 일정 수·범위·보호 조건을 충족하지 않아 원본에 적용하지 않았습니다.',
    TIMEOUT: 'AI 응답 시간이 초과됐습니다. 원본은 그대로 보관되어 있습니다.',
    ALL_AI_MODELS_FAILED: 'AI 모델 연결에 실패했습니다. 원본은 그대로 보관되어 있습니다.',
    GENERATION_FAILED: 'AI 초안 생성에 실패했습니다. 원본은 그대로 보관되어 있습니다.'
  };

  function describeItinerary(days) {
    const list = days || [];
    const count = list.reduce((sum, day) => sum + (day.spots || []).length, 0);
    return `${list.length}일 · ${count}개 일정\n` + list.slice(0, 8).map(day =>
      `Day ${day.dayNum}: ${(day.spots || []).slice(0, 3).map(spot => `${spot.time} ${spot.title}`).join(' / ')}`
    ).join('\n');
  }

  // 셸 closeModal은 동기 함수라 닫힐 때 쓸 작업 관리자를 붙잡아 둔다. 검토 창은 작업 관리자를 받은 뒤에만 열린다.
  let openedFlow = null;

  // 검토를 기다리는 작업을 검토 창에 그리고 연다. 승인 전에는 원본을 바꾸지 않는다.
  async function renderReview(jobId) {
    const flow = openedFlow = await getAiOrchestrator();
    const job = flow.get(jobId);
    if (job.state !== 'awaiting_review' || flow.reviewJobId !== jobId) return;
    State.reviewAiJobId = jobId;
    State.activeAiJobId = jobId;
    State.aiDraftKind = job.kind;
    const trip = State.trips.find(item => item.id === job.tripId);
    const title = $('ai-draft-review-title'), original = $('ai-draft-review-original'), proposal = $('ai-draft-review-proposal'), status = $('ai-draft-review-status');
    title.textContent = TITLES[job.kind] || TITLES.receipt;
    const subtitleTarget = (job.kind === 'essay-draft' || job.kind === 'essay-polish')
      ? (job.input?.regionName || trip?.title || '독립 여행 에세이')
      : (trip?.title || '여행');
    $('ai-draft-review-subtitle').textContent = `${subtitleTarget} · 승인 전에는 원본이 바뀌지 않습니다.`;
    if (job.kind === 'itinerary' || job.kind === 'replan') {
      original.textContent = describeItinerary(trip?.days || []);
      proposal.textContent = describeItinerary(job.draft.days);
      if (job.draft?.source === 'local_draft') {
        title.textContent = '로컬 일정 초안 검토';
        status.textContent = '기기에 내장된 설계 규칙으로 만든 초안입니다. 기존 일정과 기록은 유지하며 검토 후 적용한 제안만 추가합니다.';
      } else if (job.draft?.source === 'local_time_adjustment') {
        title.textContent = '기존 계획 시간 조정안 검토';
        status.textContent = 'AI 연결을 사용할 수 없어 기존 일정의 시간 조정안만 준비했습니다. 완료·고정·기록 연결 일정과 다른 구간은 보존됩니다.';
      } else if (job.draft?.source === 'smart_local_engine') {
        title.textContent = '스마트 30분 추천 일정 검토';
        status.textContent = 'AI 서버 응답 지연으로 검증된 술술 스마트 30분 추천 코스로 자동 설계되었습니다. 승인 시 일정에 즉시 반영됩니다.';
      } else {
        status.textContent = job.kind === 'replan' ? '완료·고정 일정 보존을 검증했습니다. 승인 시점에 계획 버전이 달라지면 적용하지 않습니다.' : '기존 일정은 유지하고, 같은 시간·제목이 아닌 제안만 추가합니다.';
      }
    } else if (TEXT_KINDS.includes(job.kind)) {
      original.textContent = job.input.sourceText;
      proposal.textContent = job.draft.text;
      if (job.kind === 'capsule-diary') {
        status.textContent = '승인하면 이 날의 새 순간 기록으로 저장합니다. 캡슐 메모는 그대로 남고 원문으로 함께 보관됩니다.';
      } else if (job.kind === 'essay-draft' || job.kind === 'essay-polish') {
        status.textContent = job.draft?.source === 'smart_local_engine'
          ? 'AI 키가 없거나 오프라인 상태여서 남긴 한 줄·메모 사실만 정리한 로컬 초안을 제안합니다. 지어낸 내용 없이 승인 후 에세이 편집기에 채워집니다.'
          : '원문은 따로 보존하고 검토 후 승인한 문장만 에세이 편집기에 반영합니다.';
      } else {
        status.textContent = '원문은 따로 보존하고 검토 후 승인한 문장만 기록에 적용합니다.';
      }
    } else {
      original.textContent = '현재 입력 폼은 변경되지 않았습니다.';
      // 입력창에 실제로 들어갈 값과 같은 글자로 보인다(예전에는 분류를 food·flight 그대로, 품목은 빼고 보였다).
      proposal.textContent = T.ReceiptScan.reviewText(job.draft.receipt);
      status.textContent = '판독값을 확인한 뒤 적용하세요. 적용 후에도 지출 저장 전 수정할 수 있습니다.';
    }
    $('btn-apply-ai-draft').disabled = false;
    openModal('modal-ai-draft-review');
  }

  // 초안 작업 하나를 실행한다. 다른 작업이 돌거나 검토 중이면 'busy'를 돌려준다.
  async function start(request) {
    const flow = await getAiOrchestrator();
    const ownerId = flow.activeJobId || flow.reviewJobId;
    if (ownerId && ownerId !== request.id) {
      showToast(flow.activeJobId ? 'AI가 현재 초안을 만들고 있습니다. 완료 후 다시 시도해 주세요.' : '열려 있는 AI 초안을 먼저 적용하거나 버려 주세요.', 4500);
      return { id: request.id, kind: request.kind, state: 'busy', errorCode: flow.activeJobId ? 'RUNNER_BUSY' : 'REVIEW_BUSY' };
    }
    const existing = flow.enqueue(request);
    State.runningAiJobId = existing.id;
    State.activeAiJobId = existing.id;
    try {
      let result = await flow.run(existing.id);
      while (request.kind === 'itinerary' && result.state === 'failed' && result.errorCode === 'INVALID_OUTPUT' && result.attempts < 3) {
        result = await flow.run(existing.id);
      }
      if (result.state === 'awaiting_review') await renderReview(result.id);
      else if (result.state === 'waiting_network') showToast('오프라인 상태입니다. 기록은 유지되며 연결 후 다시 생성할 수 있습니다.', 4500);
      else if (result.state === 'failed') showToast(`${FAILURES[result.errorCode] || 'AI 초안을 만들지 못했습니다. 원본은 그대로 보관되어 있습니다.'}`, { mark: 'alert', ms: 5000 });
      else if (result.state === 'cancelled') flow.forget(result.id);
      return result;
    } finally {
      if (State.runningAiJobId === existing.id) State.runningAiJobId = null;
      if (State.activeAiJobId === existing.id && State.reviewAiJobId !== existing.id) State.activeAiJobId = null;
    }
  }

  function clearJob(jobId) {
    if (State.reviewAiJobId === jobId) State.reviewAiJobId = null;
    if (State.activeAiJobId === jobId) State.activeAiJobId = null;
  }

  function appliedMessage(kind) {
    if (kind === 'replan') return 'AI RePlan을 적용했습니다. 완료·고정·기록 연결 일정은 유지됩니다.';
    if (kind === 'itinerary') return '기존 일정을 보존하고 AI 제안을 추가했습니다.';
    if (kind === 'capsule-diary') return '승인한 AI 일기를 순간 기록으로 저장했습니다. 캡슐 메모는 그대로입니다.';
    if (kind === 'essay-draft' || kind === 'essay-polish') return '승인한 문장을 에세이 본문에 채웠습니다. 저장 버튼을 누르면 기기에 보관됩니다.';
    if (TEXT_KINDS.includes(kind)) return '원문을 보존하고 여행기 초안을 적용했습니다.';
    return '판독값을 입력 폼에 적용했습니다.';
  }

  async function approve() {
    const jobId = State.reviewAiJobId || State.activeAiJobId;
    if (!jobId) return;
    const button = $('btn-apply-ai-draft');
    button.disabled = true;
    const flow = await getAiOrchestrator();
    const result = await flow.approve(jobId);
    if (result.state === 'applied') {
      flow.forget(jobId);
      clearJob(jobId);
      closeModal('modal-ai-draft-review', true);
      let refreshed = true;
      if (result.kind === 'receipt') openModal('modal-expense');
      else if (result.kind === 'essay-draft' || result.kind === 'essay-polish') refreshed = true;
      else if (TEXT_KINDS.includes(result.kind)) refreshed = refreshActivitySurfaces();
      else {
        try { renderActiveTripWorkspace(); } catch (error) { refreshed = false; console.warn('[AI 적용 후 화면 갱신]', error); }
        if (result.kind === 'replan' && State.replanReturnBlockId) {
          State.activePlanBlockId = State.replanReturnBlockId;
          State.replanReturnBlockId = null;
          T.PlanBlocks.renderDetail();
        }
      }
      if (!refreshed) { showToast('AI 제안은 저장되었습니다. 일부 화면을 갱신하지 못해 다시 열어 확인해 주세요.', 5000); return; }
      showToast(appliedMessage(result.kind), { mark: 'check' });
    } else if (result.state === 'conflict') {
      $('ai-draft-review-status').textContent = '초안 생성 후 원본이 변경되었습니다. 현재 내용을 보호하기 위해 적용을 중단했습니다. 새로 생성해 주세요.';
      showToast('원본 변경이 감지되어 AI 초안을 적용하지 않았습니다.', { mark: 'alert', ms: 4500 });
      flow.forget(jobId);
      clearJob(jobId);
    } else {
      button.disabled = false;
      if (result.errorCode === 'INVALID_OUTPUT') {
        $('ai-draft-review-status').textContent = '초안의 범위·보호 조건을 다시 확인하지 못했습니다. 원본은 변경되지 않았습니다. 초안을 버리고 다시 생성해 주세요.';
        showToast('검증 조건에 맞지 않는 AI 초안은 적용하지 않았습니다.', { mark: 'alert', ms: 4500 });
      } else showToast('저장하지 못했습니다. 초안은 검토 화면에 남아 있습니다.', { mark: 'alert', ms: 4500 });
    }
  }

  async function reject() {
    const jobId = State.reviewAiJobId || State.activeAiJobId;
    if (jobId) {
      const flow = await getAiOrchestrator();
      flow.reject(jobId);
      flow.forget(jobId);
      clearJob(jobId);
    }
    State.replanReturnBlockId = null;
    closeModal('modal-ai-draft-review', true);
    showToast('AI 초안을 버렸습니다. 원본은 변경되지 않았습니다.');
  }

  // 창이 닫힐 때 부른다(아래 ModalRules 등록). ✕·바깥 누르기·Esc·뒤로 가기 어느 길로 닫혀도
  // 검토를 기다리던 초안은 버린 것으로 처리한다. 예전에는 '초안 버리기' 버튼과 일부 뒤로 가기만 버려서,
  // ✕나 Esc로 닫으면 보이지 않는 초안이 남아 다음 AI 요청이 모두 '열려 있는 AI 초안을 먼저…'로 막혔다(v2.3.5에서 재현, 실록 141호).
  // 적용 중('applying')인 초안은 건드리지 않는다. 버린 것이 있으면 true.
  function dropClosedReview() {
    // 승인은 창을 닫은 뒤 replanReturnBlockId를 읽으므로, 실제로 버린 경우에만 지운다.
    const flow = openedFlow, jobId = State.reviewAiJobId;
    if (!flow || !jobId) return false;
    let job;
    try { job = flow.get(jobId); } catch (_) { clearJob(jobId); return false; }
    if (job.state !== 'awaiting_review') return false;
    flow.reject(jobId);
    flow.forget(jobId);
    clearJob(jobId);
    State.replanReturnBlockId = null;
    showToast('AI 초안을 버렸습니다. 원본은 변경되지 않았습니다.');
    return true;
  }

  async function cancel() {
    const flow = await getAiOrchestrator();
    const jobId = State.runningAiJobId || flow.activeJobId;
    if (!jobId) return;
    flow.cancel(jobId);
    if (State.runningAiJobId === jobId) State.runningAiJobId = null;
    if (State.activeAiJobId === jobId && State.reviewAiJobId !== jobId) State.activeAiJobId = null;
  }

  // 여행 설정·초안 편집 스튜디오(#modal-ai-trip)의 'AI 일정 만들기'.
  async function generateItinerary({ hubs: planned } = {}) {
    const trip = getActiveTrip();
    if (!trip) return;
    const userPrompt = $('ai-trip-prompt').value.trim();
    const loader = $('ai-trip-loading'), button = $('btn-generate-ai-itinerary');
    if (button?.disabled) return;
    if (button) button.disabled = true;
    loader.classList.remove('hidden');
    const home = T.TripCities.isHome(trip);
    const arrivalNote = trip.arrivalTime ? `\n첫날 ${home ? '' : '현지 '}도착 예정 시간: ${trip.arrivalTime} (${home ? '집에서 가는 시간과 숙소 체크인 고려' : '집 출발, 공항 이동/수속, 항공 이동, 호텔 체크인 고려'})` : '';
    const departureNote = trip.departureTime ? `\n마지막날 ${home ? '여행지에서 떠나는' : '현지 종료/비행 예정'} 시간: ${trip.departureTime} (${home ? '체크아웃과 집까지 가는 시간 고려' : '체크아웃, 공항 이동, 출국 수속, 귀국 비행기 고려'})` : '';
    const homeNote = home ? '\n한국 안에서 다니는 국내 여행입니다. 출국·입국 수속, 면세점, 환전, 시차 같은 해외 여행 일정은 넣지 마세요.' : '';
    const cityNote = Array.isArray(trip.cities) && trip.cities.length ? `\n우선 방문할 주요 도시/거점(입력 순서 존중): ${trip.cities.join(', ')}` : '';
    const destination = (trip.countries || []).join(', ') || (trip.cities || []).join(', ') || trip.title || '사용자 지정 여행지';
    const expectedDayCount = Number(trip.durationDays || trip.days?.length || 5);
    // 나라가 아니라 도시마다 며칠인지 알린다. 날마다의 도시를 정해 두었으면 그대로 따른다(domain/trip-cities.js).
    const hubs = planned?.length ? planned : T.TripCities.legs({ countries: trip.countries, days: trip.days, hubs: trip.hubAllocations?.length ? trip.hubAllocations : T.CreateTrip.allocateTripHubs(trip.countries || [], trip.cities || [], expectedDayCount) });
    const hubAllocationDesc = hubs.length > 1
      ? '\n거점별 체류 계획 (반드시 준수):\n' + hubs.map(h => `- Day ${h.startDayNum}~${h.endDayNum}: ${h.name} (${h.dayCount}일 체류, 세부 도시: ${h.cities.join(', ') || h.name})`).join('\n')
      : '';
    const unplaced = T.TripCities.unplaced(trip.cities, hubs.map(h => h.name)).filter(name => !T.TripCities.isVague(name));
    const unplacedNote = unplaced.length ? `\n날이 모자라 따로 날을 두지 않은 도시: ${unplaced.join(', ')} (무리하지 않고 당일에 들를 수 있을 때만 넣고, city 필드에는 쓰지 마세요)` : '';
    const hasCustomizedPlanBlocks = Object.values(trip.planBlockMeta || {}).some(meta =>
      meta && (meta.title || meta.place || meta.lodging || meta.notes || (Array.isArray(meta.priorities) && meta.priorities.length) || (meta.status && meta.status !== 'draft')));
    const replacePlanStructure = trip.planSource === 'ai_pending' || trip.planSource === 'local_draft' ||
      (trip.days || []).every(day => !(day.spots || []).length) || (!trip.planSource && !hasCustomizedPlanBlocks);
    const isLongTrip = expectedDayCount > 7;
    const spotDensityRule = isLongTrip
      ? `- 전체 ${expectedDayCount}일 일정의 안정성을 위해 각 날짜별로 4~6개의 핵심 일정(오전 대표 명소, 점심 맛집, 오후 하이라이트 투어, 저녁 식사/야경)을 구성합니다.`
      : `- 일반 여행일은 08:30~21:00 사이에 이동·식사·관광·휴식/체크인을 포함한 6~10개 일정을 만듭니다.
- 첫날과 마지막 날은 도착·출발 시간을 지키면서도 각각 4~6개 일정을 만듭니다.`;
    const prompt = `당신은 여행 일정 편집자입니다. 확정 사실을 지어내지 말고 추천 후보만 만드세요.
여행지: ${destination}
${cityNote}
기간: ${expectedDayCount}일
여행 날짜: ${trip.startDate || '미정'} ~ ${trip.endDate || '미정'} (날짜는 이 범위를 바꾸지 마세요)
테마: ${userPrompt || trip.style || trip.subtitle || '랜드마크 & 미식'}${homeNote}${arrivalNote}${departureNote}
${hubAllocationDesc}${unplacedNote}
아래 일정 밀도와 시간 규칙을 반드시 지키세요.
- 정확히 ${expectedDayCount}개의 day를 만들고 dayNum은 1부터 순서대로 사용합니다.
- 각 날짜의 city 필드는 해당 날짜가 속한 거점 명칭(${hubs.map(h => h.name).join(', ')})을 반드시 정확히 기재하세요.
- 거점이 바뀌는 첫날에는 이전 거점에서 다음 거점으로의 이동/환승(${home ? '기차, 버스, 자동차' : '페리, 대교, 고속철'} 등) 스팟을 포함하세요.
${spotDensityRule}
- 모든 일정 시간은 :00 또는 :30으로 시작하며, 항공·장거리 열차 외에는 설명 없는 3시간 이상의 공백을 만들지 않습니다.
JSON 배열만 출력하세요. 각 day는 dayNum, title, city, date, spots를 포함하고 각 spot은 time(HH:MM), cat, title, desc, tip, cost를 포함해야 합니다.`;
    try {
      const result = await startAiDraftJob({ id: `itinerary:${trip.id}:${trip.revision}:${Date.now()}`, tripId: trip.id, targetId: 'itinerary',
        kind: 'itinerary', baseRevision: trip.revision || 0, input: {
          prompt, expectedDayCount, minSpotsPerDay: isLongTrip ? 3 : 4, edgeMinSpotsPerDay: 2,
          replacePlanStructure, defaultCity: (trip.cities || [])[0] || (trip.countries || [])[0] || '여행지',
          userPrompt, hubs
        } });
      if (result.state === 'awaiting_review') closeModal('modal-ai-trip', true);
    } catch (error) {
      console.warn('[AI 초안] 일정 초안 실패:', error?.message);
      showToast('일정 초안을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.', { mark: 'alert' });
    } finally {
      loader.classList.add('hidden');
      if (button) button.disabled = false;
    }
  }

  // 여행기 탭의 'AI 윤문'. 원문을 먼저 저장한 뒤 그 원문으로 초안을 만든다.
  async function generateJournal() {
    let trip = getActiveTrip();
    const input = $('journal-text-input');
    if (!trip || !input) return;
    const currentText = input.value;
    if (!currentText.trim()) { alert('일기장에 몇 가지 단어나 문장을 먼저 적어주세요.'); return; }
    const dayIndex = State.activeJournalDay;
    if (!await T.JournalTab.saveText()) { showToast('원문을 먼저 저장하지 못해 AI 윤문을 시작하지 않았습니다.', { mark: 'alert', ms: 4500 }); return; }
    trip = State.trips.find(item => item.id === trip.id);
    const prompt = `당신은 여행 에세이 편집자입니다. 제공된 원문에 없는 방문 장소, 인물, 사건, 감정, 금액을 새로 만들지 마세요.
원문의 사실과 말투를 보존하면서 자연스러운 1인칭 한국어 여행기 1~2문단으로 다듬으세요.
원문: ${currentText}`;
    try {
      await startAiDraftJob({
        id: `journal:${trip.id}:${dayIndex}:${trip.revision}:${Date.now()}`, tripId: trip.id, targetId: `journal-day-${dayIndex}`,
        kind: 'journal', baseRevision: trip.revision || 0,
        input: { prompt, dayIndex, dayId: trip.days[dayIndex]?.id || '', date: trip.days[dayIndex]?.date || '', sourceText: currentText }
      });
    } catch (error) {
      console.warn('[AI 초안] 여행기 초안 실패:', error?.message);
      showToast('여행기 초안을 시작하지 못했습니다. 저장된 원문은 그대로입니다.', { mark: 'alert', ms: 4500 });
    }
  }

  // ✕·바깥·Esc로 닫혀도 검토 중이던 AI 초안은 버린다(남으면 다음 AI 요청이 모두 막힌다, v2.3.6).
  T.ModalRules.define('modal-ai-draft-review', { onClosed: () => dropClosedReview() });

  T.UiActions.define('aiDraft', { approve: () => approve(), reject: () => reject() });
  T.AiDraft = Object.freeze({ describeItinerary, renderReview, start, approve, reject, cancel, generateItinerary, generateJournal });
})(typeof window !== 'undefined' ? window : globalThis);
