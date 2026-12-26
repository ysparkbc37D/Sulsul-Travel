/* 인생 여행 완주 보고서 & 포토북 출력 모달 (v2.2.7, 계획 4단계 18차).
 * index.html의 #modal-pdf-report 제어와
 * openPdfReportModal·openTripPdfReport·renderPdfReport·triggerPrintReport·downloadReportAsHtml(약 195줄)을 옮겼다.
 * 셸 함수(getActiveTrip·openModal·escapeHtml)와 전역 State·APP_VER,
 * SulsulTravel.TravelStory·TravelStoryUI·MediaRepository·LifetimeAnalytics는 부를 때 찾는다.
 * 모든 동작은 data-on-click="report.*"로 잇고, 불러올 때는 등록만 하고 문서를 건드리지 않는다. */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const iconHtml = name => T.TravelSpirit.iconHtml(name);
  const $ = id => document.getElementById(id);

  function resolveBudgetKrw(trip) {
    if (T.LifetimeAnalytics && typeof T.LifetimeAnalytics.tripBudgetKrw === 'function') {
      return Math.max(0, Number(T.LifetimeAnalytics.tripBudgetKrw(trip)) || 0);
    }
    const raw = Number(trip?.budget) || 0;
    if (raw <= 0) return 0;
    const curr = String(trip?.currency || 'KRW').toUpperCase();
    if (curr === 'KRW') return Math.round(raw);
    const rate = typeof getCurrencyRate === 'function' ? Number(getCurrencyRate(curr)) : 0;
    return rate > 0 ? Math.round(raw * rate) : Math.round(raw);
  }

  function openPdfReportModal(tripId) {
    const trip = tripId ? State.trips.find(t => t.id === tripId) : getActiveTrip();
    if (!trip) {
      alert('선택된 여행 데이터가 없습니다.');
      return;
    }
    renderPdfReport(trip);
    openModal('modal-pdf-report');
  }

  function openTripPdfReport(tripId, event) {
    if (event) event.stopPropagation();
    openPdfReportModal(tripId);
  }

  function renderPdfReport(trip, selection = {}) {
    const container = $('pdf-report-content');
    if (!container || !trip) return;

    const previousSelection = State.pdfReportTripId === trip.id ? State.pdfReportSelection : null;
    const selected = { textMode: 'original', includePhotos: true, ...previousSelection, ...selection };
    const photoSource = T.MediaRepository?.photoSource;
    const storyModel = T.TravelStory.build(trip, { ...selected, photoSource, essays: T.TripEssays.list(trip.id) });
    State.pdfReportTripId = trip.id;
    State.pdfReportSelection = storyModel.selection;
    State.pdfReportManifest = storyModel.manifest;

    const expenseSummary = storyModel.expenses;
    const totalSpentKrw = Number(expenseSummary.totalSpentKrw) || 0;
    const catTotals = {
      ...expenseSummary.categoryTotals,
      food: Number(expenseSummary.categoryTotals.meal) || 0,
      flight: Number(expenseSummary.categoryTotals.transport) || 0
    };

    const budgetKrw = resolveBudgetKrw(trip);
    const remainKrw = Math.max(0, budgetKrw - totalSpentKrw);
    const diaryCount = Number(storyModel.stats.recordCount) || 0;
    const photoCount = Number(storyModel.stats.includedPhotoCount) || 0;
    const daySpan = Number(trip.durationDays) || (trip.days ? trip.days.length : 0) || 0;
    const verLabel = typeof APP_VER !== 'undefined' ? String(APP_VER) : (T.version || '');
    const storyHtml = T.TravelStory.renderHtml(storyModel, { includeCover: false });
    const won = value => `₩${(Number(value) || 0).toLocaleString()}`;
    const factHtml = (label, value) => `<div><dt>${escapeHtml(label)}</dt> <dd>${escapeHtml(value)}</dd></div>`;
    const catHtml = (icon, label, value) => `<div><dt>${iconHtml(icon)} ${escapeHtml(label)}</dt> <dd>${escapeHtml(won(value))}</dd></div>`;

    container.innerHTML = `<div class="report-cover">
        <p class="report-kind"><span>여행 보고서</span> <span>Sulsul Travel v${escapeHtml(verLabel)}</span></p>
        <div class="report-title">
          <span class="report-mark">${T.TravelSpirit.emblemHtml(trip.coverEmoji, 'globe')}</span>
          <div>
            <h1>${escapeHtml(trip.title || trip.name || '여행')}</h1>
            <p>${escapeHtml(trip.subtitle || trip.style || '인생의 가장 빛나는 순간을 기록한 여행 다이어리')}</p>
          </div>
        </div>
        <p class="report-when">
          <span>${iconHtml('calendar')} <b>${escapeHtml(trip.startDate || '날짜 미정')} ~ ${escapeHtml(trip.endDate || '날짜 미정')}</b> (${Number(daySpan)}일간)</span>
          <span>${iconHtml('globe')} <b>${escapeHtml((trip.countries || []).join(' · '))}</b></span>
        </p>
      </div>
      <section class="report-part">
        <h2>여행 통계와 예산</h2>
        <dl class="report-money">${factHtml('총 목표 예산', budgetKrw > 0 ? won(budgetKrw) : '정하지 않음')}${factHtml('총 실지출액', won(totalSpentKrw))}${factHtml('예산 잔액', budgetKrw > 0 ? won(remainKrw) : '-')}</dl>
        <h3>항목별 지출</h3>
        <dl class="report-cats">${catHtml('food', '식비', catTotals.food)}${catHtml('bed', '숙박', catTotals.lodging)}${catHtml('plane', '교통/항공', catTotals.flight)}${catHtml('ticket', '관광/투어', catTotals.tour)}${catHtml('bag', '쇼핑', catTotals.shopping)}${catHtml('box', '기타', catTotals.etc)}</dl>
      </section>
      <section class="report-part">
        <h2>날짜별 여행 이야기 (${Number(diaryCount)}편 / ${Number(photoCount)}장)</h2>
        ${storyHtml}
      </section>
      <p class="report-end">술술트래블로 남긴 여행 기록입니다.</p>`;
    // 고를 때마다 칸을 새로 그리므로 키보드로 고르던 자리를 되돌린다.
    const controls = $('pdf-story-controls'), at = [...controls.querySelectorAll('select,input,button')].indexOf(document.activeElement);
    T.TravelStoryUI.mountControls(controls, () => State.trips.find(item => item.id === State.pdfReportTripId) || trip, {
      ...storyModel.selection,
      photoSource,
      essays: item => T.TripEssays.list(item.id),
      onChange: (_model, nextSelection) => renderPdfReport(State.trips.find(item => item.id === State.pdfReportTripId) || trip, nextSelection)
    });
    if (at >= 0) controls.querySelectorAll('select,input,button')[at]?.focus({ preventScroll: true });
  }

  // 저장한 파일은 앱의 CSS 없이 혼자 열린다. 종이색 한 벌과 아이콘 크기를 함께 적는다.
  const FILE_CSS = `:root { --ink: #1f1b16; --ink2: #5a5046; --line: #e3d8c8; --mark: #8a5a24; }
body { max-width: 900px; margin: 0 auto; padding: 24px; background: #fffdf8; color: var(--ink); font: 15px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", "Malgun Gothic", sans-serif; overflow-wrap: anywhere; }
img { max-width: 100%; border-radius: 8px; }
p, dl, dt, dd { margin: 0; }
.spirit-icon { width: 1.25em; height: 1.25em; vertical-align: -.25em; fill: none; stroke: var(--mark); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.report-cover { padding-bottom: 18px; border-bottom: 2px solid var(--mark); }
.report-kind { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; color: var(--ink2); }
.report-title { display: flex; gap: 14px; margin: 14px 0; }
.report-mark { font-size: 40px; line-height: 1.2; }
.report-title h1 { margin: 0; font-size: 28px; line-height: 1.35; }
.report-when { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 14px; }
.report-part { margin-top: 28px; }
.report-part > h2 { margin: 0 0 12px; font-size: 19px; }
.report-part > h3 { margin: 18px 0 8px; font-size: 15px; }
.report-money, .report-cats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.report-money > div, .report-cats > div { padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
.report-money dt, .report-cats dt { font-size: 13px; color: var(--ink2); }
.report-money dd, .report-cats dd { font-weight: 800; }
.report-end { margin-top: 32px; padding-top: 14px; border-top: 1px solid var(--line); text-align: center; font-size: 13px; color: var(--ink2); }`;

  function triggerPrintReport() {
    window.print();
  }

  function downloadReportAsHtml() {
    const trip = State.trips.find(item => item.id === State.pdfReportTripId) || getActiveTrip();
    if (!trip) return;
    const container = $('pdf-report-content');
    if (!container) return;
    const content = container.innerHTML;
    const safeTitle = String(trip.title || trip.name || '여행').trim() || '여행';
    const fileStem = safeTitle.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');

    const fullHtml = [
      '<!DOCTYPE html>',
      '<html lang="ko">',
      '<' + 'head>',
      '  <meta charset="UTF-8">',
      `  <title>${escapeHtml(safeTitle)} - 술술트래블 완주 보고서</title>`,
      '  <style>',
      FILE_CSS,
      '  </style>',
      '</' + 'head>',
      '<' + 'body>',
      content,
      '</' + 'body>',
      '</html>'
    ].join('\n');

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = `${fileStem}_완주보고서_포토북.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  T.UiActions.define('report', {
    downloadHtml: () => downloadReportAsHtml(),
    print: () => triggerPrintReport()
  });

  T.ReportUI = Object.freeze({
    openModal: openPdfReportModal,
    openTripReport: openTripPdfReport,
    render: renderPdfReport,
    print: triggerPrintReport,
    downloadHtml: downloadReportAsHtml,
    resolveBudgetKrw
  });
})(typeof window !== 'undefined' ? window : globalThis);
