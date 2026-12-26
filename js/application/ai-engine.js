/* AI 다중 모델 호출·초안 생성·검증·적용 엔진 (v2.3.7, 계획 4단계 화면 분리 28차).
 * index.html 인라인 스크립트 [12]의 엔진 구역(callGeminiApiWithFallback·getAiOrchestrator·
 * parseJsonBlock·normalizeAiDraftDays·createSmartLocalItinerary·generateAiDraftPayload·
 * validateAiDraftPayload·plainAiValue·mergeItineraryProposal·applyAiDraftPayload, 약 450줄)을
 * SulsulTravel.AiEngine 하나로 모았다.
 * - HTTP 200 응답의 candidates/parts가 비어 있을 때 TypeError가 나던 문제를 안전 조회와 '빈 AI 응답' 폴백으로 고쳤다.
 * - orchestration.mjs 동적 import 주소를 SulsulTravel.version 기반으로 만들고, 일시 실패 시 Promise 캐시를 비워 재시도를 허용한다.
 * - 셸 함수(State·cleanApiKey·getActiveTrip·isStorageWriteFailure·saveJournalOverflowEntry·
 *   TripRepository·CURRENCY_INFO·applyMomentAiDraft·applyActivityAiDraft)와 테스트가 바꿔 끼우는 전역 입구
 *   (callGeminiApiWithFallback·generateAiDraftPayload·validateAiDraftPayload·applyAiDraftPayload)는 부를 때 찾는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};

  // 비용 효율이 높은 후보부터 차례로 시도하며, 모델 비가용·일시 한도 응답은 다음 후보로 넘깁니다.
  const AI_MODELS = Object.freeze(['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash']);

  let orchestratorPromise = null;

  async function callGemini(prompt, options = {}) {
    const rawKey = State.geminiKey || localStorage.getItem('st_gemini_key');
    const key = cleanApiKey(rawKey);
    if (!key) {
      const err = new Error('GEMINI_KEY_MISSING');
      err.code = 'GEMINI_KEY_MISSING';
      err.userMessage = 'Gemini API 키가 등록되지 않았습니다.';
      throw err;
    }

    const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 12000;
    let lastError = null;
    let quotaFailureCount = 0;
    for (const model of AI_MODELS) {
      let timeoutId = null;
      let upstreamAbort = null;
      const controller = new AbortController();
      try {
        if (options.signal?.aborted) {
          const cancelled = new Error('CANCELLED');
          cancelled.code = 'CANCELLED';
          throw cancelled;
        }
        upstreamAbort = () => controller.abort(options.signal.reason);
        options.signal?.addEventListener('abort', upstreamAbort, { once: true });
        // Sulsul-Diary 실록 4.3.9/50호: 작업별 적응형 타임아웃(일반 12s, 일정생성 30s)
        timeoutId = setTimeout(() => controller.abort(new Error('TIMEOUT')), timeoutMs);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        // 사진(영수증 판독)은 같은 호출에 inline_data로 싣는다. 키·한도·시간 초과 판정을 글과 함께 쓴다(v2.3.5).
        const parts = [{ text: prompt }];
        if (options.image?.base64) {
          parts.push({
            inline_data: {
              mime_type: options.image.mimeType || 'image/jpeg',
              data: String(options.image.base64).replace(/^data:[^;]+;base64,/, '')
            }
          });
        }
        const reqBody = { contents: [{ parts }] };
        if (options.jsonMode) {
          reqBody.generationConfig = { response_mime_type: 'application/json' };
        }
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(reqBody),
          signal: controller.signal
        });
        // 본문을 다 받을 때까지 제한 시간을 유지한다(v2.7.7). 머리말만 오고 끊기면 끝없이 기다렸다.
        if (res.ok) {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (typeof text === 'string' && text.length > 0) {
            State.aiFallbackActive = (model !== AI_MODELS[0]);
            T.SettingsUI.updateAiStatusIndicator();
            T.SettingsUI.updateAiChatStatusBadge();
            return text;
          }
          console.warn(`[AI] Model ${model} returned empty content`);
          lastError = { status: 200, message: '빈 AI 응답', model };
        } else {
          let errBody = null;
          try { errBody = await res.json(); } catch (error) { if (controller.signal.aborted) throw error; }
          const errMsg = errBody?.error?.message || res.statusText || `HTTP ${res.status}`;
          console.warn(`[AI] Model ${model} returned HTTP ${res.status}:`, errMsg);
          lastError = { status: res.status, message: errMsg, model };

          if (res.status === 400 && (errMsg.includes('API key not valid') || errMsg.includes('API_KEY_INVALID'))) {
            const keyErr = new Error('INVALID_API_KEY');
            keyErr.code = 'INVALID_API_KEY';
            keyErr.userMessage = '등록된 Gemini API 키가 유효하지 않습니다. Google AI Studio에서 발급받은 정확한 키(AIzaSy...)를 확인해 주세요.';
            throw keyErr;
          }
          if (res.status === 429) {
            quotaFailureCount += 1;
            continue;
          }
        }
      } catch (e) {
        if (options.signal?.aborted || e.code === 'CANCELLED') throw e;
        if (e.code === 'INVALID_API_KEY' || e.code === 'QUOTA_EXCEEDED') throw e;
        const isTimeout = controller.signal.aborted && controller.signal.reason?.message === 'TIMEOUT';
        console.warn(`[AI] Model ${model} failed or timed out:`, isTimeout ? 'TIMEOUT' : (e.name || e));
        if (!lastError) {
          lastError = {
            status: isTimeout ? 408 : 0,
            message: isTimeout ? `타임아웃 (${Math.round(timeoutMs / 1000)}초 초과)` : (e.message || '네트워크 오류'),
            model
          };
        }
      } finally {
        clearTimeout(timeoutId);
        options.signal?.removeEventListener('abort', upstreamAbort);
      }
    }

    const allModelsRateLimited = quotaFailureCount === AI_MODELS.length;
    const finalErr = new Error(allModelsRateLimited ? 'QUOTA_EXCEEDED' : 'ALL_AI_MODELS_FAILED');
    finalErr.code = allModelsRateLimited ? 'QUOTA_EXCEEDED' : 'ALL_AI_MODELS_FAILED';
    finalErr.details = lastError;
    finalErr.userMessage = allModelsRateLimited
      ? '사용 가능한 모든 Gemini 모델의 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.'
      : lastError ? `AI 서버 오류 (${lastError.message})` : 'AI 서비스에 연결할 수 없습니다.';
    throw finalErr;
  }

  function getOrchestrator() {
    if (!orchestratorPromise) {
      const version = encodeURIComponent(T.version || '');
      const url = new URL(`./js/application/orchestration.mjs${version ? `?v=${version}` : ''}`, root.document.baseURI).href;
      orchestratorPromise = import(url).then(({ Orchestrator }) =>
        new Orchestrator({
          online: job => Boolean(job?.input?.localDraft || job?.input?.allowLocalFallback) || navigator.onLine,
          timeoutMs: 65000,
          maxAttempts: 3,
          generate: (job, opts) => generateAiDraftPayload(job, opts),
          validate: (payload, job) => validateAiDraftPayload(payload, job),
          applyDraft: job => applyAiDraftPayload(job)
        })
      ).catch(error => {
        orchestratorPromise = null;
        throw error;
      });
    }
    return orchestratorPromise;
  }

  function resetOrchestrator() {
    orchestratorPromise = null;
  }

  function parseJsonBlock(text, opening, closing) {
    if (String(text || '').length > 500000) {
      const err = new Error('INVALID_OUTPUT');
      err.code = 'INVALID_OUTPUT';
      throw err;
    }
    let cleaned = String(text || '').trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
    const start = cleaned.indexOf(opening);
    const end = cleaned.lastIndexOf(closing);
    if (start < 0 || end < start) {
      const err = new Error('INVALID_OUTPUT');
      err.code = 'INVALID_OUTPUT';
      throw err;
    }
    let jsonSlice = cleaned.slice(start, end + 1);
    jsonSlice = jsonSlice.replace(/,\s*([\]}])/g, '$1');
    try {
      return JSON.parse(jsonSlice);
    } catch (jsonErr) {
      console.warn('[AI Draft] JSON parse failed, raw snippet:', jsonSlice.slice(0, 120), jsonErr.message);
      const err = new Error('INVALID_OUTPUT');
      err.code = 'INVALID_OUTPUT';
      throw err;
    }
  }

  function normalizeDays(days, job) {
    if (!Array.isArray(days)) return days;
    // RePlan 원본의 ID·시간·메모·금액을 정규화 과정에서 바꾸지 않는다.
    if (job?.kind === 'replan') return JSON.parse(JSON.stringify(days));
    const sourceTrip = State.trips.find(trip => trip.id === job?.tripId);
    days = T.TripAdapter.normalizeTrip({
      id: job?.tripId || 'ai-draft',
      title: 'AI 검토 초안',
      startDate: job?.input?.startDate || sourceTrip?.startDate || '',
      days
    }).days;
    return days.map((day, dayIndex) => {
      const dayNum = Number(day.dayNum) || (dayIndex + 1);
      const spots = Array.isArray(day.spots) ? day.spots.map(spot => {
        let time = String(spot.time || '10:00').trim();
        const m = time.match(/^(\d{1,2}):(\d{2})$/);
        if (m) {
          const hour = String(Math.min(23, Math.max(0, Number(m[1])))).padStart(2, '0');
          const min = Number(m[2]);
          const normMin = min < 15 ? '00' : min < 45 ? '30' : '00';
          const normHour = (min >= 45 && Number(hour) < 23) ? String(Number(hour) + 1).padStart(2, '0') : hour;
          time = `${normHour}:${normMin}`;
        }
        return {
          ...spot,
          time,
          title: String(spot.title || '추천 명소').trim(),
          cat: ['tour', 'food', 'flight', 'lodging', 'shopping', 'etc'].includes(spot.cat) ? spot.cat : 'tour',
          desc: String(spot.desc || spot.memo || '').trim(),
          tip: String(spot.tip || '').trim(),
          cost: Number(spot.cost) || 0
        };
      }) : [];
      return {
        ...day,
        dayNum,
        title: String(day.title || `Day ${dayNum} 추천 코스`).trim(),
        city: String(day.city || job?.input?.defaultCity || '여행지').trim(),
        spots
      };
    });
  }

  function createLocalItinerary(trip, input = {}) {
    const durationDays = Number(input.expectedDayCount || trip?.durationDays || trip?.days?.length || 5);
    const primaryDest = (trip?.countries || [])[0] || (trip?.cities || [])[0] || trip?.destination || trip?.title || '여행지';
    const concepts = [input.userPrompt || trip?.style || '인생 여행 코스'];
    const wishlist = input.userPrompt || '';
    const arrivalTime = trip?.arrivalTime || '14:00';
    const departureTime = trip?.departureTime || '17:00';
    const fullDestContext = ((trip?.countries || []).join(', ') + ' ' + (trip?.cities || []).join(', ')).trim() || primaryDest;

    // 1. DKP Golden Itinerary Check (남미 22일 대종단 등)
    if (root.SulsulDestinationRegistry && trip) {
      const pack = root.SulsulDestinationRegistry.findPack(trip);
      if (pack && typeof pack.getGoldenItinerary === 'function') {
        const golden = pack.getGoldenItinerary(durationDays);
        if (Array.isArray(golden) && golden.length > 0) {
          return golden.map((d, i) => ({
            dayNum: i + 1,
            title: d.title || `Day ${i + 1} 추천 코스`,
            city: d.city || primaryDest,
            date: d.date || '',
            spots: (d.spots || []).map(s => ({
              time: s.time || '10:00',
              cat: ['tour', 'food', 'flight', 'lodging', 'shopping', 'etc'].includes(s.cat) ? s.cat : 'tour',
              title: s.title || '추천 명소',
              desc: s.desc || s.memo || '',
              tip: s.tip || '',
              cost: s.cost || 0
            }))
          }));
        }
      }
    }

    // 2. Built-in 30-minute timetable rule engine with multi-hub support
    const hubs = T.TripCities.legs({ countries: trip?.countries, days: trip?.days, hubs: trip?.hubAllocations?.length
      ? trip.hubAllocations : T.CreateTrip.allocateTripHubs(trip?.countries || [], trip?.cities || [], durationDays) });

    const autoDays = T.CreateTrip.generateAutoSpotsForTrip(
      primaryDest, durationDays, concepts, wishlist, arrivalTime, departureTime, fullDestContext, hubs, trip?.startDate
    );
    return autoDays.map((d, i) => ({
      dayNum: i + 1,
      title: d.title || `Day ${i + 1} 추천 코스`,
      city: d.city || primaryDest,
      subCity: d.subCity || '',
      hub: d.hub || primaryDest,
      blockPlace: d.blockPlace || primaryDest,
      date: d.date || '',
      spots: (d.spots || []).map(s => ({
        time: s.time || '10:00',
        cat: ['tour', 'food', 'flight', 'lodging', 'shopping', 'etc'].includes(s.cat) ? s.cat : 'tour',
        title: s.title || '추천 명소',
        desc: s.desc || s.memo || '',
        tip: s.tip || '',
        cost: s.cost || 0
      }))
    }));
  }

  async function generatePayload(job, { signal }) {
    if (job.kind === 'itinerary' && job.input.localDraft && Array.isArray(job.input.preparedDays)) {
      return { days: normalizeDays(job.input.preparedDays, job), source: 'local_draft' };
    }
    if (job.kind === 'itinerary' || job.kind === 'replan') {
      let raw = null;
      let source = 'gemini';
      try {
        raw = await callGeminiApiWithFallback(job.input.prompt, {
          signal,
          jsonMode: true,
          timeoutMs: 30000
        });
      } catch (apiErr) {
        if (signal?.aborted) throw apiErr;
        console.warn('[AI Draft] Gemini API call failed, activating smart local engine fallback:', apiErr.message);
        source = 'smart_local_engine';
      }

      if (source === 'gemini' && raw) {
        try {
          const parsedDays = parseJsonBlock(raw, '[', ']');
          const normDays = normalizeDays(parsedDays, job);
          return { days: normDays, source: 'gemini' };
        } catch (parseErr) {
          console.warn('[AI Draft] JSON parse failed, activating smart local engine fallback:', parseErr.message);
          source = 'smart_local_engine';
        }
      }

      // Smart Local Engine Fallback (100% Guaranteed Itinerary Creation)
      const trip = State.trips.find(item => item.id === job.tripId);
      if (job.kind === 'replan') {
        const domain = await T.ScheduleTuning.getReplanDomain();
        const proposal = domain.createReplanProposal({
          days: job.input.snapshotDays,
          targetDay: job.input.targetDayVal || 'all',
          offsetMinutes: job.input.offsetMinutes || 0,
          reason: job.input.reason || ''
        });
        return { days: proposal.proposedDays, source: 'local_time_adjustment' };
      }
      const fallbackDays = normalizeDays(createLocalItinerary(trip, job.input), job);
      return { days: fallbackDays, source: 'smart_local_engine' };
    }
    if (job.kind === 'capsule-diary') {
      try {
        const text = await callGeminiApiWithFallback(job.input.prompt, { signal });
        return { text: String(text || '').trim(), source: 'gemini' };
      } catch (error) {
        if (error?.name === 'AbortError' || signal?.aborted) throw error;
        const msg = String(error?.message || error || '');
        if (!/API|키|key|오프라인|offline|Failed to fetch|NetworkError/i.test(msg)) throw error;
        // API 키가 없거나 오프라인이면 현장 메모 원문만 정리해 로컬 초안으로 제안한다(지어내기 금지, 승인 필수).
        const lines = String(job.input?.sourceText || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const header = [job.input?.date, job.input?.city].filter(Boolean).join(' ');
        const body = lines.map(line => `• ${line}`).join('\n');
        const localText = header ? `${header} 현장 기록 요약\n\n${body}` : body;
        return { text: localText.trim(), source: 'smart_local_engine' };
      }
    }
    if (job.kind === 'essay-draft' || job.kind === 'essay-polish') {
      const localProposal = () => String(T.TravelEssays.buildLocalDraftProposal(job.input?.localContext || {}) || '').trim();
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { text: localProposal(), source: 'smart_local_engine' };
      }
      try {
        const text = await callGeminiApiWithFallback(job.input.prompt, { signal });
        return { text: String(text || '').trim(), source: 'gemini' };
      } catch (error) {
        if (error?.name === 'AbortError' || error?.code === 'CANCELLED' || signal?.aborted) throw error;
        const msg = String(error?.message || error || '');
        const code = String(error?.code || '');
        if (
          !/API|키|key|오프라인|offline|Failed to fetch|NetworkError|QUOTA|ALL_AI_MODELS/i.test(msg)
          && !['GEMINI_KEY_MISSING', 'INVALID_API_KEY', 'QUOTA_EXCEEDED', 'ALL_AI_MODELS_FAILED'].includes(code)
        ) {
          throw error;
        }
        return { text: localProposal(), source: 'smart_local_engine' };
      }
    }
    if (job.kind === 'journal' || job.kind === 'activity-journal' || job.kind === 'moment-journal') {
      const text = await callGeminiApiWithFallback(job.input.prompt, { signal });
      return { text: String(text || '').trim(), source: 'gemini' };
    }
    if (job.kind === 'receipt') return T.ReceiptScan.readDraft(job, { signal });
    throw new Error('UNSUPPORTED_AI_JOB');
  }

  function validatePayload(payload, job) {
    return T.AiDraftValidation.validate(payload, job, { currencyCodes: Object.keys(CURRENCY_INFO) });
  }

  function plainValue(value, maxLength = 1000) {
    return String(value ?? '').replace(/[<>]/g, '').slice(0, maxLength);
  }

  function mergeItinerary(trip, proposedDays, { replacePlanStructure = false } = {}) {
    if (!Array.isArray(trip.days)) trip.days = [];
    proposedDays.forEach((proposed, proposalIndex) => {
      const dayNum = Number(proposed.dayNum) || proposalIndex + 1;
      let target = trip.days.find(day => Number(day.dayNum) === dayNum);
      if (!target) {
        target = {
          dayNum,
          title: plainValue(proposed.title || `Day ${dayNum} 추천 일정`, 200),
          city: plainValue(proposed.city, 100),
          date: plainValue(proposed.date, 40),
          spots: []
        };
        trip.days.push(target);
      }
      target.title = plainValue(proposed.title || target.title || `Day ${dayNum} 추천 일정`, 200);
      // 도시를 정해 둔 날에 나라 이름만 돌아오면 정해 둔 도시를 지킨다.
      const city = plainValue(proposed.city, 100).trim(), kept = !city || (T.TripCities.isVague(city) && !T.TripCities.isVague(target.city));
      if (!kept && replacePlanStructure) T.TripCities.placeDay(target, city, trip.countries); else if (!kept) target.city = city;
      if (!Array.isArray(target.spots)) target.spots = [];
      (proposed.spots || []).forEach((spot, spotIndex) => {
        const duplicate = target.spots.some(existing =>
          existing.time === spot.time && String(existing.title).trim() === String(spot.title).trim()
        );
        if (!duplicate) {
          const cat = ['tour', 'food', 'flight', 'lodging', 'shopping', 'etc'].includes(spot.cat) ? spot.cat : 'etc';
          target.spots.push({
            id: `spot_ai_${Date.now()}_${dayNum}_${spotIndex}`,
            time: spot.time,
            cat,
            typeIcon: root.SulsulTravel.SavedMarks.forCategory(cat),
            title: plainValue(spot.title, 200),
            desc: plainValue(spot.desc, 1000),
            tip: plainValue(spot.tip, 500),
            cost: plainValue(spot.cost, 100),
            isDraft: false,
            aiGenerated: true
          });
        }
      });
      target.spots.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    });
    trip.days.sort((a, b) => Number(a.dayNum || 0) - Number(b.dayNum || 0));
    if (replacePlanStructure) {
      trip.days.forEach(day => delete day.planBlockId);
      trip.planBlockMeta = {};
      T.PlanBlocks.ensureStructure(trip);
    }
  }

  async function applyDraft(job) {
    if (!validateAiDraftPayload(job.draft, job)) throw new Error('INVALID_OUTPUT');
    if (job.kind === 'moment-journal') return applyMomentAiDraft(job);
    if (job.kind === 'capsule-diary') return T.QuickCapsule.applyDiaryDraft(job);
    if (job.kind === 'essay-draft' || job.kind === 'essay-polish') return T.EssayEditorUI.applyAiDraft(job);
    if (job.kind === 'activity-journal') return applyActivityAiDraft(job);
    if (job.kind === 'receipt') return T.ReceiptScan.applyDraft(job);
    if (job.kind === 'journal') {
      const trip = State.trips.find(item => item.id === job.tripId);
      const adapter = T.TripAdapter;
      const day = trip?.days?.[job.input.dayIndex];
      const entry = adapter.getJournalEntry(trip, job.input.dayIndex);
      if (!day || (job.input.dayId && day.id !== job.input.dayId) || (job.input.date && day.date !== job.input.date) || (entry?.text || '') !== job.input.sourceText) {
        return 'conflict';
      }
      const key = adapter.journalDraftKey(trip, job.input.dayIndex);
      const draft = State.journalTextDrafts?.[key];
      const input = getActiveTrip()?.id === trip.id && State.activeJournalDay === job.input.dayIndex ? document.getElementById('journal-text-input') : null;
      if ((draft != null && draft !== job.input.sourceText) || (input && input.value !== job.input.sourceText)) {
        return 'conflict';
      }
    }

    const mutateDraft = (trip) => {
      if (job.kind === 'itinerary') {
        mergeItinerary(trip, job.draft.days, {
          replacePlanStructure: Boolean(job.input.replacePlanStructure)
        });
        trip.planSource = 'ai';
      }
      if (job.kind === 'replan') {
        const currentDays = trip.days || [];
        trip.days = JSON.parse(JSON.stringify(job.draft.days)).map((day, dayIndex) => ({
          ...day,
          planBlockId: currentDays[dayIndex]?.planBlockId || day.planBlockId
        }));
      }
      if (job.kind === 'journal') {
        if (!trip.journals) trip.journals = {};
        const current = T.TripAdapter.getJournalEntry(trip, job.input.dayIndex) || { text: '', photos: [] };
        current.originalText = current.originalText || job.input.sourceText;
        current.text = job.draft.text;
        current.aiDraftAcceptedAt = new Date().toISOString();
        T.TripAdapter.setJournalEntry(trip, job.input.dayIndex, current);
      }
    };

    let result;
    const acceptJournalInEditor = () => {
      if (job.kind !== 'journal') return;
      const trip = State.trips.find(item => item.id === job.tripId);
      const key = T.TripAdapter.journalDraftKey(trip, job.input.dayIndex);
      delete (State.journalTextDrafts || {})[key];
      T.DraftRecovery?.sync('journal');
      if (getActiveTrip()?.id === job.tripId && State.activeJournalDay === job.input.dayIndex) {
        const input = document.getElementById('journal-text-input');
        if (input) input.value = job.draft.text;
      }
    };
    try {
      result = await TripRepository.applyDraft({
        tripId: job.tripId,
        baseRevision: job.baseRevision,
        jobId: job.id,
        mutate: mutateDraft
      });
    } catch (error) {
      if (error?.code === 'STORAGE_CONFLICT' || error?.message === 'STORAGE_CONFLICT') return 'conflict';
      // A large photo-heavy trip can exceed mobile localStorage even though
      // the AI text itself is small. Keep the approved journal in IndexedDB
      // so the user's writing is durable and can be restored on next launch.
      if (job.kind !== 'journal' || !isStorageWriteFailure(error)) throw error;
      // 보조 보관소에 쓰는 동안 다른 저장이 끼어들지 않게 저장 줄 안에서 한다.
      const kept = await TripRepository.run(async () => {
        const next = JSON.parse(JSON.stringify(State.trips));
        const fallbackTrip = next.find(item => item.id === job.tripId);
        if (!fallbackTrip || fallbackTrip.revision !== job.baseRevision) return false;
        mutateDraft(fallbackTrip);
        fallbackTrip.revision = (Number.isInteger(fallbackTrip.revision) ? fallbackTrip.revision : 0) + 1;
        fallbackTrip.updatedAt = new Date().toISOString();
        fallbackTrip.appliedAiJobIds = [...(fallbackTrip.appliedAiJobIds || []), job.id].slice(-50);
        await saveJournalOverflowEntry(fallbackTrip, job.input.dayIndex, fallbackTrip.journals[job.input.dayIndex], fallbackTrip.revision);
        State.trips = next;
        return true;
      });
      if (!kept) return 'conflict';
      acceptJournalInEditor();
      return 'applied';
    }
    if (result.status === 'applied' && result.trips) acceptJournalInEditor();
    return result.status;
  }

  T.AiEngine = Object.freeze({
    MODELS: AI_MODELS,
    callGemini,
    getOrchestrator,
    resetOrchestrator,
    parseJsonBlock,
    normalizeDays,
    createLocalItinerary,
    generatePayload,
    validatePayload,
    plainValue,
    mergeItinerary,
    applyDraft
  });
})(typeof window !== 'undefined' ? window : globalThis);
