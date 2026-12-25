/* 항공권·숙소·교통·투어 예약 바우처 파싱 및 일정 등록 모달 UI (v2.5.9).
 * 오프라인 텍스트/이메일(.txt·.eml) 파싱을 기본 제공하며, Gemini API 키가 있으면 이미지·PDF 바우처 분석도 지원한다.
 * 모든 결과는 사용자 검토·일차 확인·선택 후 commitTripCommand 경계로만 고정(fixed: true) 일정에 추가한다.
 * 불러올 때는 UiActions.define('voucher', ...) 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const ns = () => (root.SulsulTravel = root.SulsulTravel || {});
  const iconHtml = name => ns().TravelSpirit.iconHtml(name);
  const emblemHtml = mark => ns().TravelSpirit.emblemHtml(mark, 'ticket');
  const $ = id => document.getElementById(id);
  const escapeHtml = v => (typeof root.escapeHtml === 'function' ? root.escapeHtml(v) : String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));

  const state = {
    tripId: null,
    items: [],
    applying: false,
    parsingFile: false
  };

  function ensureModal() {
    let modal = $('modal-voucher-import');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'modal-voucher-import';
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = [
      '<div class="sheet-scrim" data-on-click="voucher.close"></div>',
      '<section class="sheet-box sheet-lg w-full max-w-lg max-h-[88vh] mx-auto flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] border border-[var(--line)] shadow-2xl overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="voucher-modal-title">',
      '  <div class="sheet-handle sm:hidden shrink-0"></div>',
      '  <div class="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-[var(--line)] bg-[var(--surface2)] shrink-0">',
      '    <div class="min-w-0">',
      '      <h3 id="voucher-modal-title" class="text-sm sm:text-base font-black text-[var(--ink)] flex items-center gap-2 truncate">',
      `        <span>${iconHtml('ticket')}</span><span class="truncate">예약 바우처 일정 등록</span>`,
      '      </h3>',
      '      <p class="text-[11px] text-[var(--ink3)] mt-0.5 truncate">항공권·호텔 확인서 텍스트 또는 PDF/이미지를 분석해 고정 일정으로 추가합니다</p>',
      '    </div>',
      '    <button type="button" data-on-click="voucher.close" class="w-9 h-9 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink2)] hover:text-[var(--ink)] flex items-center justify-center shrink-0 cursor-pointer" aria-label="바우처 등록 창 닫기">',
      '      <i class="fa-solid fa-xmark"></i>',
      '    </button>',
      '  </div>',
      '  <div class="p-4 space-y-3.5 overflow-y-auto flex-1 min-h-0">',
      '    <div class="space-y-2">',
      '      <label for="voucher-input-text" class="block text-xs font-bold text-[var(--ink)]">예약 확인서 텍스트 붙여넣기 (100% 오프라인 분석)</label>',
      '      <textarea id="voucher-input-text" rows="4" placeholder="예: KE703 ICN -> NRT 2030-05-01 09:00 ~ 11:20 예약번호: ABC123&#10;&#10;신주쿠 그랜드 호텔 체크인 2030-05-01 15:00 체크아웃 2030-05-03 예약번호: HTL889" class="w-full rounded-xl border border-[var(--line)] bg-[var(--input-bg)] text-[var(--ink)] text-xs p-3 leading-relaxed resize-y focus:outline-none"></textarea>',
      '      <div class="flex items-center gap-2 flex-wrap">',
      '        <button type="button" id="btn-voucher-parse" data-on-click="voucher.parseText" class="px-3.5 py-2 rounded-xl bg-[var(--tab-active-bg)] text-[var(--tab-active-text)] text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0">',
      '          <i class="fa-solid fa-wand-magic-sparkles text-[11px]"></i> 오프라인 자동 분석',
      '        </button>',
      '        <label class="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface2)] text-[var(--ink)] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0">',
      '          <i class="fa-solid fa-file-arrow-up text-[11px]"></i> <span>파일 불러오기 (.txt·PDF·이미지)</span>',
      '          <input type="file" id="voucher-input-file" data-on-change="voucher.handleFile" accept=".txt,.eml,text/plain,application/pdf,image/*" class="hidden">',
      '        </label>',
      '      </div>',
      '    </div>',
      '    <p id="voucher-feedback" class="text-xs text-[var(--ink2)] leading-relaxed break-words"></p>',
      '    <div id="voucher-preview-list" class="space-y-2"></div>',
      '  </div>',
      '  <div class="px-4 py-3 border-t border-[var(--line)] bg-[var(--surface2)] flex items-center justify-between gap-2 flex-wrap shrink-0">',
      '    <span id="voucher-selected-summary" class="text-xs font-bold text-[var(--ink2)]">분석된 예약 0건</span>',
      '    <div class="flex items-center gap-2">',
      '      <button type="button" data-on-click="voucher.close" class="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink2)] text-xs font-bold cursor-pointer">취소</button>',
      '      <button type="button" id="btn-voucher-apply" data-on-click="voucher.apply" disabled class="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-black shadow-sm disabled:opacity-40 cursor-pointer">선택한 예약 일정에 추가</button>',
      '    </div>',
      '  </div>',
      '</section>'
    ].join('\n');
    document.body.appendChild(modal);
    return modal;
  }

  function setFeedback(msg) {
    const el = $('voucher-feedback');
    if (el) el.textContent = msg || '';
  }

  function activeTrip() {
    const t = typeof root.getActiveTrip === 'function' ? root.getActiveTrip() : null;
    if (t && (!state.tripId || t.id === state.tripId)) return t;
    return (root.State?.trips || []).find(item => item.id === state.tripId) || t;
  }

  function renderPreview() {
    const list = $('voucher-preview-list');
    const summary = $('voucher-selected-summary');
    const applyBtn = $('btn-voucher-apply');
    const trip = activeTrip();
    if (!list || !summary || !applyBtn) return;

    if (!state.items.length) {
      list.innerHTML = '';
      summary.textContent = '분석된 예약 0건';
      applyBtn.disabled = true;
      return;
    }

    const days = Array.isArray(trip?.days) ? trip.days : [];
    const dayOptionsHtml = (selectedIdx) => days.map((d, i) => {
      const dLabel = `Day ${i + 1}${d.date ? ` (${d.date})` : ''}${d.city ? ` · ${d.city}` : ''}`;
      return `<option value="${i}"${i === selectedIdx ? ' selected' : ''}>${escapeHtml(dLabel)}</option>`;
    }).join('');

    list.innerHTML = state.items.map((item, idx) => {
      const dateNote = item.date
        ? (item.matchedByDate ? `날짜 일치 (${item.date})` : `여행 기간 밖 (${item.date}) · 일차 확인 필요`)
        : '날짜 미기재 · 일차를 선택하세요';
      return [
        '<div class="rounded-xl border border-[var(--line)] bg-[var(--surface2)] p-3 space-y-2">',
        '  <div class="flex items-start gap-2.5">',
        `    <input type="checkbox" data-on-change="voucher.toggleItem" data-idx="${idx}"${item.selected ? ' checked' : ''} class="mt-1 w-4 h-4 shrink-0 cursor-pointer" aria-label="예약 항목 선택">`,
        '    <div class="min-w-0 flex-1 space-y-1">',
        '      <div class="flex items-center gap-1.5 flex-wrap">',
        `        <span class="sulsul-badge-amber text-[10px] font-black px-2 py-0.5 rounded-full">${emblemHtml(item.icon)} ${escapeHtml(item.label)}</span>`,
        `        <span class="text-[11px] font-mono font-bold text-[var(--ink2)]">${escapeHtml(item.time)}</span>`,
        '      </div>',
        `      <div class="text-xs sm:text-sm font-black text-[var(--ink)] break-words">${escapeHtml(item.title)}</div>`,
        item.memo ? `      <div class="text-[11px] text-[var(--ink2)] break-words">${escapeHtml(item.memo)}</div>` : '',
        `      <div class="text-[10px] font-semibold text-[var(--ink3)]">${escapeHtml(dateNote)}</div>`,
        '    </div>',
        '  </div>',
        days.length ? [
          '  <div class="flex items-center gap-2 pt-1 border-t border-[var(--line)]">',
          '    <label class="text-[11px] font-bold text-[var(--ink2)] shrink-0">배치 일차</label>',
          `    <select data-on-change="voucher.changeDay" data-idx="${idx}" class="flex-1 min-w-0 rounded-lg border border-[var(--line)] bg-[var(--input-bg)] text-[var(--ink)] text-xs px-2 py-1.5">`,
          dayOptionsHtml(item.dayIndex),
          '    </select>',
          '  </div>'
        ].join('') : '',
        '</div>'
      ].join('\n');
    }).join('\n');

    const selectedCount = state.items.filter(it => it.selected).length;
    summary.textContent = `분석된 예약 ${state.items.length}건 · 선택 ${selectedCount}건`;
    applyBtn.disabled = state.applying || selectedCount === 0 || !days.length;
  }

  function open() {
    const trip = typeof root.getActiveTrip === 'function' ? root.getActiveTrip() : null;
    if (!trip) {
      root.showToast?.('먼저 여행을 선택해 주세요.');
      return false;
    }
    if (typeof root.requireSharedPlanEdit === 'function' && !root.requireSharedPlanEdit(trip)) return false;
    ensureModal();
    state.tripId = trip.id;
    state.items = [];
    state.applying = false;
    const input = $('voucher-input-text');
    if (input) input.value = '';
    setFeedback('예약 확인서 이메일·문자 내용을 붙여넣거나 파일을 불러오세요. (API 키 없이 오프라인으로 분석합니다)');
    renderPreview();
    root.openModal('modal-voucher-import');
    return true;
  }

  function close() {
    if (state.applying) return false;
    state.items = [];
    root.closeModal('modal-voucher-import', true);
    return true;
  }

  function parseText() {
    const trip = activeTrip();
    if (!trip) return false;
    const raw = $('voucher-input-text')?.value || '';
    if (!raw.trim()) {
      setFeedback('분석할 예약 확인서 텍스트를 먼저 붙여넣어 주세요.');
      state.items = [];
      renderPreview();
      return false;
    }
    const parser = ns().VoucherParser;
    const parsed = parser.mapToTripDays(parser.parseText(raw), trip);
    state.items = parsed;
    if (!parsed.length) {
      setFeedback('예약 항목을 찾지 못했습니다. 항공편명·숙소명·날짜가 포함된 문구를 붙여넣어 주세요.');
    } else {
      setFeedback(`${parsed.length}건의 예약을 찾았습니다. 배치 일차를 확인한 뒤 '선택한 예약 일정에 추가'를 눌러 주세요.`);
    }
    renderPreview();
    return parsed.length > 0;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleFile(element, event) {
    const input = event?.target || element;
    const file = input?.files?.[0];
    if (!file || state.parsingFile) return false;
    const trip = activeTrip();
    if (!trip) return false;
    state.parsingFile = true;
    try {
      if (file.size > 10 * 1024 * 1024) {
        setFeedback('10MB 이하의 파일만 불러올 수 있습니다.');
        return false;
      }
      const lowerName = String(file.name || '').toLowerCase();
      if (file.type.startsWith('text/') || lowerName.endsWith('.txt') || lowerName.endsWith('.eml')) {
        const text = typeof file.text === 'function' ? await file.text() : '';
        const box = $('voucher-input-text');
        if (box) box.value = text;
        return parseText();
      }
      // 이미지 또는 PDF 바우처: Gemini API 키가 설정된 경우 멀티모달 분석 사용
      const apiKey = typeof root.cleanApiKey === 'function' ? root.cleanApiKey(localStorage.getItem('st_gemini_key') || '') : '';
      if (!apiKey || !ns().AiEngine?.callGemini) {
        setFeedback('PDF·이미지 자동 분석은 설정에서 Gemini API 키를 등록하면 사용할 수 있습니다. 키가 없을 때는 바우처 텍스트를 복사해 위 입력창에 붙여넣어 오프라인으로 분석해 주세요.');
        return false;
      }
      setFeedback('AI가 바우처 파일에서 예약 정보를 읽고 있습니다…');
      const dataUrl = await readFileAsDataUrl(file);
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      const mimeType = file.type || (lowerName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      const prompt = '첨부된 여행 예약 바우처(항공권·호텔·기차·투어)에서 예약 항목을 추출해 JSON 배열만 반환하세요. 형식: [{"kind":"flight|lodging|train|tour","title":"항목명","date":"YYYY-MM-DD","endDate":"YYYY-MM-DD","time":"HH:MM","confirmationCode":"예약번호","memo":"핵심 요약"}]. 문서에 없는 내용은 추측하지 마세요.';
      const rawReply = await ns().AiEngine.callGemini(prompt, { image: { mimeType, data: base64 } });
      const parsedJson = ns().AiEngine.parseJsonBlock(rawReply, '[', ']');
      const parser = ns().VoucherParser;
      const items = parser.mapToTripDays(parser.normalizeAiItems(parsedJson), trip);
      state.items = items;
      setFeedback(items.length ? `${items.length}건의 예약을 파일에서 추출했습니다. 내용을 확인한 뒤 일정에 추가해 주세요.` : '파일에서 예약 항목을 찾지 못했습니다. 텍스트를 직접 붙여넣어 주세요.');
      renderPreview();
      return items.length > 0;
    } catch (error) {
      setFeedback(`바우처 파일을 분석하지 못했습니다. 텍스트를 복사해 오프라인 분석을 이용해 주세요. (${error?.message || '오류'})`);
      return false;
    } finally {
      state.parsingFile = false;
      if (input) input.value = '';
    }
  }

  function toggleItem(element) {
    const idx = Number(element?.dataset?.idx);
    if (!Number.isInteger(idx) || !state.items[idx]) return;
    state.items[idx].selected = !!element.checked;
    renderPreview();
  }

  function changeDay(element) {
    const idx = Number(element?.dataset?.idx);
    const dayIdx = Number(element?.value);
    if (!Number.isInteger(idx) || !state.items[idx] || !Number.isInteger(dayIdx)) return;
    state.items[idx].dayIndex = Math.max(0, dayIdx);
    renderPreview();
  }

  async function apply() {
    if (state.applying) return false;
    const trip = activeTrip();
    if (!trip || !Array.isArray(trip.days) || !trip.days.length) return false;
    if (typeof root.requireSharedPlanEdit === 'function' && !root.requireSharedPlanEdit(trip)) return false;
    const chosen = state.items.filter(it => it.selected);
    if (!chosen.length) return false;

    const parser = ns().VoucherParser;
    const applyBtn = $('btn-voucher-apply');
    state.applying = true;
    if (applyBtn) applyBtn.disabled = true;
    try {
      const ok = await root.commitTripCommand({
        tripId: trip.id,
        expectedRevision: trip.revision,
        change: target => {
          for (const item of chosen) {
            const dayIdx = Math.min(Math.max(0, Number(item.dayIndex) || 0), target.days.length - 1);
            const day = target.days[dayIdx];
            if (!day) continue;
            day.spots = Array.isArray(day.spots) ? day.spots : [];
            day.spots.push(parser.buildSpotFromVoucher(item));
          }
        }
      });
      if (!ok) {
        setFeedback('일정에 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return false;
      }
      state.items = [];
      root.closeModal('modal-voucher-import', true);
      if (typeof root.refreshScheduleViews === 'function') root.refreshScheduleViews();
      else if (typeof root.renderActiveTripWorkspace === 'function') root.renderActiveTripWorkspace();
      root.showToast?.(`예약 바우처 ${chosen.length}건을 고정 일정으로 추가했습니다.`, 4500);
      return true;
    } finally {
      state.applying = false;
      if (applyBtn) applyBtn.disabled = state.items.filter(it => it.selected).length === 0;
    }
  }

  // 적용 단추가 '저장 중' 모습이라 알림을 따로 띄우지 않는다.
  ns().ModalRules.define('modal-voucher-import', { busy: () => state.applying });

  ns().UiActions.define('voucher', {
    open: () => open(),
    close: () => close(),
    parseText: () => parseText(),
    handleFile: (el, ev) => handleFile(el, ev),
    toggleItem: el => toggleItem(el),
    changeDay: el => changeDay(el),
    apply: () => apply()
  });

  ns().VoucherImportUI = Object.freeze({
    open,
    close,
    parseText,
    handleFile,
    apply
  });
})(typeof window !== 'undefined' ? window : globalThis);
