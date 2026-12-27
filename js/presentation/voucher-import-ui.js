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
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="shell.closeModal" data-modal="modal-voucher-import"></div>
      <section class="sheet-box sheet-scroll-layout sheet-fit" role="dialog" aria-modal="true" aria-labelledby="voucher-modal-title">
        <div class="sheet-sticky-header sheet-head"><div><h3 id="voucher-modal-title">예약 확인서로 일정 넣기</h3><p>항공권, 숙소, 기차, 투어를 고정 일정으로 넣습니다.</p></div><button type="button" class="sheet-x" data-on-click="shell.closeModal" data-modal="modal-voucher-import" aria-label="예약 확인서 창 닫기">${iconHtml('close')}</button></div>
        <div class="sheet-scroll-body ui-stack">
          <div class="ui-part">
            <label for="voucher-input-text">예약 확인서 글 <small>기기 안에서 읽습니다</small></label>
            <textarea id="voucher-input-text" class="ui-field" rows="5" placeholder="예: KE703 ICN -> NRT 2030-05-01 09:00 ~ 11:20 예약번호: ABC123&#10;&#10;신주쿠 그랜드 호텔 체크인 2030-05-01 15:00 체크아웃 2030-05-03"></textarea>
          </div>
          <div class="ui-pair">
            <button type="button" id="btn-voucher-parse" class="ui-btn" data-on-click="voucher.parseText">${iconHtml('search')} 글에서 예약 찾기</button>
            <label class="ui-btn">${iconHtml('doc')} 파일에서 읽기<input type="file" id="voucher-input-file" data-on-change="voucher.handleFile" accept=".txt,.eml,text/plain,application/pdf,image/*" class="hidden"></label>
          </div>
          <p id="voucher-feedback" class="ui-note" role="status"></p>
          <div id="voucher-preview-list" class="voucher-list"></div>
        </div>
        <div class="sheet-sticky-actions sheet-pair">
          <p id="voucher-selected-summary" class="sheet-feedback"></p>
          <button type="button" class="companion-button" data-on-click="shell.closeModal" data-modal="modal-voucher-import">취소</button>
          <button type="button" id="btn-voucher-apply" class="companion-button companion-primary" data-on-click="voucher.apply" disabled>일정에 넣기</button>
        </div>
      </section>`;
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

  // 고른 수와 넣기 단추만 고친다. 목록은 다시 그리지 않아 초점이 그대로 남는다.
  function showCount() {
    const summary = $('voucher-selected-summary'), applyBtn = $('btn-voucher-apply');
    if (!summary || !applyBtn) return;
    const count = state.items.filter(it => it.selected).length;
    summary.textContent = state.items.length ? `찾은 예약 ${state.items.length}건 중 ${count}건을 골랐습니다.` : '';
    applyBtn.disabled = state.applying || !count || !activeTrip()?.days?.length;
  }

  function renderPreview() {
    const list = $('voucher-preview-list');
    if (!list) return;
    const trip = activeTrip(), days = Array.isArray(trip?.days) ? trip.days : [];
    const dayOptionsHtml = chosen => days.map((d, i) => `<option value="${Number(i)}"${i === chosen ? ' selected' : ''}>${escapeHtml(`Day ${i + 1}${d.date ? ` (${d.date})` : ''}${d.city ? ` · ${d.city}` : ''}`)}</option>`).join('');
    const noteOf = item => item.unsure ? '날짜·시각·예약번호를 찾지 못해 골라 두지 않았습니다. 예약이 맞으면 눌러서 고르세요.'
      : !item.date ? '날짜가 적혀 있지 않습니다. 넣을 날을 골라 주세요.'
      : item.matchedByDate ? `확인서 날짜 ${item.date}` : `확인서 날짜 ${item.date}은 여행 기간 밖입니다. 넣을 날을 확인해 주세요.`;
    list.innerHTML = state.items.map((item, idx) => `<div class="ui-card">
        <label class="ui-check"><input type="checkbox" data-on-change="voucher.toggleItem" data-idx="${Number(idx)}"${item.selected ? ' checked' : ''}> <span>
          <strong>${escapeHtml(item.title)}</strong>
          <span class="ui-marks"><span class="ui-mark">${emblemHtml(item.icon)} ${escapeHtml(item.label)}</span>${item.time ? `<span class="ui-mark"><b>${escapeHtml(item.time)}</b></span>` : ''}</span>
          ${item.memo ? `<small>${escapeHtml(item.memo)}</small>` : ''}
          <small>${escapeHtml(noteOf(item))}${item.timeMissing ? escapeHtml(` 시각이 없어 ${item.time}으로 넣습니다.`) : ''}</small>
        </span></label>
        ${days.length ? `<div class="ui-line"><label for="voucher-day-${Number(idx)}">넣을 날</label><select id="voucher-day-${Number(idx)}" class="ui-field" data-on-change="voucher.changeDay" data-idx="${Number(idx)}">${dayOptionsHtml(item.dayIndex)}</select></div>` : ''}
      </div>`).join('');
    showCount();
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
    setFeedback('이메일이나 문자로 받은 내용을 그대로 붙여 넣어 주세요. PDF와 사진은 Gemini 키가 있을 때 읽습니다.');
    renderPreview();
    root.openModal('modal-voucher-import');
    return true;
  }

  function close() {
    if (state.applying) return false;
    return root.closeModal('modal-voucher-import', !hasWork());
  }

  function parseText() {
    const trip = activeTrip();
    if (!trip) return false;
    const raw = $('voucher-input-text')?.value || '';
    if (!raw.trim()) {
      setFeedback('예약 확인서 글을 먼저 붙여 넣어 주세요.');
      state.items = [];
      renderPreview();
      return false;
    }
    const parser = ns().VoucherParser;
    const parsed = parser.mapToTripDays(parser.parseText(raw), trip);
    state.items = parsed;
    if (!parsed.length) {
      setFeedback('예약을 찾지 못했습니다. 항공편이나 숙소 이름과 날짜가 들어 있는 부분을 붙여 넣어 주세요.');
    } else {
      setFeedback(parsed.some(item => item.selected) ? `예약 ${parsed.length}건을 찾았습니다. 넣을 날을 확인한 뒤 ‘일정에 넣기’를 눌러 주세요.`
        : '예약 확인서로 보이지 않습니다. 항공편이나 숙소 이름과 날짜가 들어 있는 부분을 붙여 넣어 주세요.');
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
    showCount();
  }

  function changeDay(element) {
    const idx = Number(element?.dataset?.idx);
    const dayIdx = Number(element?.value);
    if (!Number.isInteger(idx) || !state.items[idx] || !Number.isInteger(dayIdx)) return;
    state.items[idx].dayIndex = Math.max(0, dayIdx);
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

  const hasWork = () => state.items.length > 0 || Boolean($('voucher-input-text')?.value.trim());
  // 적용 단추가 '저장 중' 모습이라 알림을 따로 띄우지 않는다.
  ns().ModalRules.define('modal-voucher-import', { busy: () => state.applying, dirty: hasWork, onClosed: () => { state.items = []; } });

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
