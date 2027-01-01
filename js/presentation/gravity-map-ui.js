/* 로컬 '내 중력맵' 시각화 창 (v3.1.0, SulsulTravel.GravityMapUI).
 * - 계정·서버 없이 내 기록(방문·또 가고 싶다·추천한다·찜·에세이)만으로 행성과 궤도를 그린다.
 * - 끌림이 강한 지역일수록 큰 행성이 되고 중심 '나'에 가깝게 배치된다.
 * - 추후 4단계 공개 라운지 중력맵에서도 동일 데이터 계약({ center, rings, planets, counts, basisLabel })을 재사용할 수 있다.
 * - 불러올 때는 동작과 창 규칙만 등록하고 DOM/저장소를 건드리지 않는다(UI02 준수). */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const ns = () => root.SulsulTravel || {};
  const $ = id => document.getElementById(id);
  const MODAL_ID = 'modal-gravity-map';

  const iconHtml = name => ns().TravelSpirit.iconHtml(name);
  const emblemHtml = (flag, fallback) => ns().TravelSpirit.emblemHtml(flag, fallback);
  const tagIconHtml = tag => ns().TravelSpirit.tagIconHtml(tag);
  const pressedHtml = on => on ? 'true' : 'false';

  const SCOPES = Object.freeze([
    Object.freeze({ id: 'all', label: '전체' }),
    Object.freeze({ id: 'domestic', label: '국내' }),
    Object.freeze({ id: 'overseas', label: '해외' }),
    Object.freeze({ id: 'wishlist', label: '찜' })
  ]);

  const ui = {
    scope: 'all',
    selectedRegionId: '',
    samplePreview: false
  };

  const currentTrips = () => typeof State !== 'undefined' && Array.isArray(State.trips) ? State.trips : (Array.isArray(ns().State?.trips) ? ns().State.trips : []);
  const currentPlaceState = () => ns().PlaceStore?.getState?.() || ns().TravelPlaces?.emptyState?.() || { schemaVersion: 1, customRegions: [], regionMeta: {}, visits: [], wishlist: [] };
  const currentEssayState = () => ns().EssayStore?.getState?.() || null;

  function buildModel() {
    const places = ns().TravelPlaces;
    const gravity = ns().TravelGravity;
    if (!places || !gravity?.buildGravityMapModel) return null;
    const timeline = places.resolveTimelineAndStats(currentPlaceState(), currentTrips(), { includeDerived: true });
    return {
      timeline,
      model: gravity.buildGravityMapModel(timeline, currentEssayState(), {
        scope: ui.scope,
        limit: 14,
        includeSample: ui.samplePreview
      })
    };
  }

  function ensureModal() {
    if ($(MODAL_ID)) return;
    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'sheet-container sheet-closed';
    modal.innerHTML = `<div class="sheet-scrim" data-on-click="gravityMap.close"></div>
      <section class="sheet-box sheet-scroll-layout" role="dialog" aria-modal="true" aria-labelledby="gravity-map-modal-title">
        <div class="sheet-sticky-header sheet-head">
          <div>
            <h3 id="gravity-map-modal-title">내 중력맵</h3>
            <p>마음이 끌린 지역일수록 중심에 가깝게 떠오릅니다</p>
          </div>
          <button type="button" class="sheet-x" data-on-click="gravityMap.close" aria-label="내 중력맵 창 닫기">${iconHtml('close')}</button>
        </div>
        <div id="gravity-map-modal-body" class="sheet-scroll-body ui-stack"></div>
        <div class="sheet-sticky-actions sheet-pair">
          <button type="button" id="gm-open-visit-map-btn" class="companion-button" data-on-click="gravityMap.openVisitMap">${iconHtml('map')}방문 지도</button>
          <button type="button" id="gm-open-quick-btn" class="companion-button companion-primary" data-on-click="gravityMap.openQuick">${iconHtml('pencil')}발자국 남기기</button>
        </div>
      </section>`;
    document.body.append(modal);
  }

  function orbitSvgHtml(model) {
    const size = Number(model.size) || 360;
    const cx = Number(model.center.x), cy = Number(model.center.y), centerLabel = model.center.label;
    const ringsHtml = model.rings.map(ring => `<circle class="gm-ring" data-ring="${escapeHtml(ring.id)}" cx="${Number(cx)}" cy="${Number(cy)}" r="${Number(ring.r)}"></circle>`).join('');

    const linesHtml = model.planets.map(p => {
      const selected = p.regionId === ui.selectedRegionId;
      return `<line class="gm-tether${selected ? ' is-selected' : ''}" x1="${Number(cx)}" y1="${Number(cy)}" x2="${Number(p.x)}" y2="${Number(p.y)}"></line>`;
    }).join('');

    const planetsHtml = model.planets.map(p => {
      const selected = p.regionId === ui.selectedRegionId;
      const px = Number(p.x), py = Number(p.y), pr = Number(p.radius);
      const labelY = Number((py + pr + 13 <= size - 8 ? py + pr + 13 : py - pr - 11).toFixed(1));
      const dotX = Number((px + pr * 0.68).toFixed(1)), dotY = Number((py - pr * 0.68).toFixed(1));
      const aria = `${p.name}, ${p.reasonLine}`;
      return `<g class="gm-planet${selected ? ' is-selected' : ''}${p.isSample ? ' is-sample' : ''}" data-tone="${escapeHtml(p.tone)}" data-region-id="${escapeHtml(p.regionId)}" data-on-click="gravityMap.selectPlanet" role="button" tabindex="0" aria-label="${escapeHtml(aria)}" aria-pressed="${pressedHtml(selected)}">
        ${selected ? `<circle class="gm-planet-halo" cx="${Number(px)}" cy="${Number(py)}" r="${Number(pr + 6)}"></circle>` : ''}
        <circle class="gm-planet-body" cx="${Number(px)}" cy="${Number(py)}" r="${Number(pr)}"></circle>
        ${p.essayCount > 0 ? `<circle class="gm-planet-dot" cx="${Number(dotX)}" cy="${Number(dotY)}" r="4"></circle>` : ''}
        <text class="gm-planet-core" x="${Number(px)}" y="${Number(py)}">${escapeHtml(p.visited ? String(p.visitCount) : '찜')}</text>
        <text class="gm-planet-label" x="${Number(px)}" y="${Number(labelY)}">${escapeHtml(p.shortName)}</text>
      </g>`;
    }).join('');

    return `<div class="gm-stage" role="group" aria-label="내 여행 중력맵 궤도도">
      <svg id="gm-orbit-svg" class="gm-svg" viewBox="0 0 ${Number(size)} ${Number(size)}" role="img" aria-label="나를 중심으로 끌림이 강한 지역 행성이 가까이 배치된 중력맵">
        ${ringsHtml}
        ${linesHtml}
        <g class="gm-center">
          <circle class="gm-center-halo" cx="${Number(cx)}" cy="${Number(cy)}" r="30"></circle>
          <circle class="gm-center-core" cx="${Number(cx)}" cy="${Number(cy)}" r="22"></circle>
          <text class="gm-center-label" x="${Number(cx)}" y="${Number(cy)}">${escapeHtml(centerLabel)}</text>
        </g>
        ${planetsHtml}
      </svg>
      ${model.isSamplePreview ? '<span class="gm-sample-badge">예시 미리보기 · 통계 제외</span>' : ''}
    </div>`;
  }

  function realEssaysForRegion(regionId) {
    const essays = currentEssayState()?.essays;
    if (!Array.isArray(essays) || !regionId) return [];
    return essays.filter(item => item && item.isSample !== true && item.regionId === regionId)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  function selectedCardHtml(planet) {
    if (!planet) {
      return '<div id="gm-selected-card" class="gm-detail gm-detail-empty"><p class="ui-none">행성을 누르면 끌림 이유와 연결된 에세이가 여기에 보입니다.</p></div>';
    }
    const idHtml = escapeHtml(planet.regionId);
    const chipsHtml = [
      planet.visited ? `방문 ${Number(planet.visitCount)}회` : '',
      planet.revisit ? '또 가고 싶다' : '',
      planet.recommend ? '추천한다' : '',
      planet.wishlisted ? '찜' : '',
      planet.essayCount > 0 ? `에세이 ${Number(planet.essayCount)}편` : ''
    ].filter(Boolean).map(label => `<span class="ui-mark">${escapeHtml(label)}</span>`).join('');

    const tagsHtml = (planet.tags || []).slice(0, 4).map(tagId => {
      const tagLabel = ns().TravelPlaces?.TAG_BY_ID?.[tagId]?.label || tagId;
      return `<span class="ui-mark">${tagIconHtml(tagId)}${escapeHtml(tagLabel)}</span>`;
    }).join('');

    const regionEssays = planet.isSample ? [] : realEssaysForRegion(planet.regionId);
    const essaysHtml = regionEssays.length
      ? `<div class="gm-detail-essays"><h5>이 행성의 내 에세이 (${Number(regionEssays.length)}편)</h5><div class="ui-rows">${regionEssays.slice(0, 3).map(essay => `<button type="button" class="ui-row" data-on-click="gravityMap.openEssay" data-essay-id="${escapeHtml(essay.id)}"><span class="ui-row-main"><strong>${escapeHtml(essay.title || '무제 에세이')}</strong><small>${escapeHtml([essay.date, essay.oneLine].filter(Boolean).join(' · '))}</small></span>${iconHtml('next')}</button>`).join('')}</div></div>`
      : '';

    const actionsHtml = planet.isSample
      ? `<p class="ui-note">예시 행성입니다. 내 발자국을 남기면 실제 궤도로 바뀝니다.</p>`
      : `<div class="gm-detail-actions">
          <button type="button" class="ui-btn" data-on-click="gravityMap.openRegion" data-region-id="${idHtml}">${iconHtml('map')}지도에서 보기</button>
          <button type="button" class="ui-btn" data-on-click="gravityMap.openQuickForRegion" data-region-id="${idHtml}">${iconHtml('pencil')}발자국</button>
          <button type="button" class="ui-btn" data-on-click="gravityMap.writeEssay" data-region-id="${idHtml}">${iconHtml('notebook')}에세이 쓰기</button>
        </div>`;

    return `<section id="gm-selected-card" class="gm-detail" aria-live="polite">
      <div class="gm-detail-head">
        <div>
          <h4>${emblemHtml(planet.flag, 'globe')} ${escapeHtml(planet.name)}</h4>
          <p class="gm-detail-path">${escapeHtml(planet.pathLabel || planet.name)}</p>
        </div>
        ${planet.isSample ? '<span class="vm-sample-pill">예시</span>' : ''}
      </div>
      <p class="gm-detail-reason">${iconHtml('spark')}<span>${escapeHtml(planet.reasonLine)}</span></p>
      <div class="ui-marks">${chipsHtml}${tagsHtml}</div>
      ${essaysHtml}
      ${actionsHtml}
    </section>`;
  }

  function listHtml(model) {
    if (!model.allRanked.length) return '';
    const rowsHtml = model.allRanked.map((item, idx) => {
      const selected = item.regionId === ui.selectedRegionId;
      return `<button type="button" class="ui-row gm-list-row${selected ? ' is-selected' : ''}" data-on-click="gravityMap.selectPlanet" data-region-id="${escapeHtml(item.regionId)}" aria-pressed="${pressedHtml(selected)}">
        <span class="gm-list-rank">${Number(idx + 1)}</span>
        <span class="ui-row-main"><strong>${emblemHtml(item.flag, 'globe')} ${escapeHtml(item.name)}</strong><small>${escapeHtml(item.reasonLine)}</small></span>
        ${iconHtml('next')}
      </button>`;
    }).join('');
    return `<section class="ui-part"><h4>가까운 행성 순서 (${Number(model.allRanked.length)}곳${model.counts.hidden > 0 ? ` · 궤도에 상위 ${Number(model.counts.shown)}곳 표시` : ''})</h4><div id="gm-planet-list" class="ui-rows">${rowsHtml}</div></section>`;
  }

  function render() {
    ensureModal();
    const body = $('gravity-map-modal-body');
    const built = buildModel();
    if (!body || !built) return;
    const { model } = built;

    if (ui.selectedRegionId && !model.allRanked.some(item => item.regionId === ui.selectedRegionId)) {
      ui.selectedRegionId = '';
    }
    if (!ui.selectedRegionId && model.planets.length) {
      ui.selectedRegionId = model.planets[0].regionId;
    }

    const selected = model.allRanked.find(item => item.regionId === ui.selectedRegionId) || null;
    const scopeBtnsHtml = SCOPES.map(s => `<button type="button" data-on-click="gravityMap.setScope" data-scope="${escapeHtml(s.id)}" aria-pressed="${pressedHtml(ui.scope === s.id)}">${escapeHtml(s.label)} <b>${Number(model.isSamplePreview && s.id === 'all' ? 0 : model.counts[s.id])}</b></button>`).join('');

    const tasteHtml = model.tasteProfile?.line
      ? `<p id="gm-taste-profile" class="vm-taste-box">${iconHtml('spark')}<span>${escapeHtml(model.tasteProfile.line)}</span></p>`
      : '';

    const legendHtml = `<div class="gm-legend" aria-label="행성 표시 기준">
      <span><i data-tone="strong"></i>재방문·에세이</span>
      <span><i data-tone="visited"></i>방문</span>
      <span><i data-tone="wishlist"></i>찜</span>
      <small>가까울수록 끌림 강함</small>
    </div>`;

    if (model.counts.all === 0 && !model.isSamplePreview) {
      body.innerHTML = `${tasteHtml}
        <section class="gm-empty">
          <span class="gm-empty-icon">${iconHtml('orbit')}</span>
          <h4>아직 떠오른 행성이 없습니다</h4>
          <p>발자국이나 찜을 1곳만 남겨도 나를 중심으로 첫 행성이 궤도에 놓입니다.</p>
          <div class="gm-empty-actions">
            <button type="button" id="gm-sample-toggle" class="ui-btn" data-on-click="gravityMap.toggleSample" aria-pressed="false">${iconHtml('eye')}예시 중력맵 미리보기</button>
          </div>
        </section>
        <p id="gm-basis-note" class="ui-note">${escapeHtml(model.basisLabel)}</p>`;
      return;
    }

    const sampleToggleHtml = model.counts.all === 0
      ? `<div class="gm-sample-bar"><button type="button" id="gm-sample-toggle" class="ui-btn" data-on-click="gravityMap.toggleSample" aria-pressed="true">${iconHtml('hide')}예시 미리보기 끄기</button></div>`
      : '';

    const stageOrEmptyHtml = model.planets.length
      ? `${orbitSvgHtml(model)}${legendHtml}`
      : `<div class="gm-empty gm-empty-compact"><p>선택한 조건에 해당하는 지역 행성이 없습니다.</p></div>`;

    body.innerHTML = `${tasteHtml}
      <div class="spirit-seg gm-scopes" role="group" aria-label="중력맵 범위 필터">${scopeBtnsHtml}</div>
      ${sampleToggleHtml}
      ${stageOrEmptyHtml}
      ${selectedCardHtml(selected)}
      ${listHtml(model)}
      <p id="gm-basis-note" class="ui-note">${escapeHtml(model.basisLabel)} · 4단계 공개 라운지 연결 예정</p>`;
  }

  function open(options = {}) {
    if (options.scope && SCOPES.some(s => s.id === options.scope)) ui.scope = options.scope;
    if (options.regionId) ui.selectedRegionId = options.regionId;
    if (typeof options.samplePreview === 'boolean') ui.samplePreview = options.samplePreview;
    render();
    root.openModal(MODAL_ID);
    const body = $('gravity-map-modal-body');
    if (body) body.scrollTop = 0;
  }

  function close() {
    root.closeModal(MODAL_ID, true);
    return true;
  }

  const isOpen = () => $(MODAL_ID)?.classList.contains('sheet-closed') === false;

  T.ModalRules.define(MODAL_ID, { closeWith: () => close() });

  T.UiActions.define('gravityMap', {
    open: el => open({ regionId: el?.dataset?.regionId || '' }),
    close: () => close(),
    setScope: el => {
      ui.scope = el.dataset.scope || 'all';
      ui.selectedRegionId = '';
      render();
    },
    toggleSample: () => {
      ui.samplePreview = !ui.samplePreview;
      ui.selectedRegionId = '';
      render();
    },
    selectPlanet: el => {
      const id = el.dataset.regionId || '';
      if (!id) return;
      ui.selectedRegionId = id;
      render();
      $(MODAL_ID)?.querySelector('#gm-selected-card')?.scrollIntoView?.({ block: 'nearest' });
    },
    openVisitMap: () => { close(); ns().VisitMapUI?.open?.(); },
    openQuick: () => { close(); ns().QuickVisitUI?.open?.(); },
    openQuickForRegion: el => { close(); ns().QuickVisitUI?.open?.({ regionId: el.dataset.regionId || '' }); },
    openRegion: el => { close(); ns().VisitMapUI?.open?.({ regionId: el.dataset.regionId || '' }); },
    openEssay: el => { close(); ns().EssayUI?.open?.({ essayId: el.dataset.essayId || '' }); },
    writeEssay: el => { close(); ns().EssayEditorUI?.open?.({ regionId: el.dataset.regionId || '' }); }
  });

  T.GravityMapUI = Object.freeze({ ui, isOpen, open, close, render, buildModel });
})(typeof window !== 'undefined' ? window : globalThis);
