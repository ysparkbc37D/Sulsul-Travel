/* 로컬 '내 중력맵' · 확장 4~5단계 '라운지 놀이터' 시각화 창 (v3.1.0~v3.1.2, SulsulTravel.GravityMapUI).
 * - '내 중력맵' 탭: 계정·서버 없이 내 기록만으로 행성과 궤도를 그린다(네트워크 0).
 * - '라운지' 탭: 공개 동의한 여행자의 행성·공개 엽서 피드·반응·댓글·지역 모닥불·신고·차단·여행 관측소를 제공한다.
 * - 서버 미연결 시에도 [예시] 라운지 미리보기로 궤도와 놀이터를 체험할 수 있다.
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
  const notify = message => { if (typeof root.showToast === 'function') root.showToast(message, 3000); };

  const SCOPES = Object.freeze([
    Object.freeze({ id: 'all', label: '전체' }),
    Object.freeze({ id: 'domestic', label: '국내' }),
    Object.freeze({ id: 'overseas', label: '해외' }),
    Object.freeze({ id: 'wishlist', label: '찜' })
  ]);

  const ui = {
    mode: 'local', // 'local' | 'lounge'
    scope: 'all',
    selectedRegionId: '',
    samplePreview: false,
    loungeSamplePreview: false,
    loungeLoading: false,
    loungeError: '',
    loungePlanets: [],
    loungeTotalProfiles: 0,
    loungeDetails: {},
    loungeCommentsByEssay: {},
    loungeOpenCommentEssayId: '',
    loungeCommentDraft: '',
    loungeCampfireByRegion: {},
    loungeCampfireDraft: '',
    loungeObservatory: [],
    loungeObservatoryKind: 'all',
    loungeReportTarget: null, // { targetType, targetId, label }
    loungeReportReason: 'spam',
    loungeReportDetail: '',
    loungeDraftName: '',
    loungeDraftPublic: false,
    loungeDraftVisited: true,
    loungeDraftWishlist: true,
    loungeBusy: false,
    loungeNotice: '',
    loungePublishedIds: {},
    entitlement: null
  };

  let loungeServiceInstance = null;
  function getLoungeService() {
    if (loungeServiceInstance) return loungeServiceInstance;
    const Svc = ns().LoungeService?.SupabaseLoungeService;
    if (Svc) loungeServiceInstance = new Svc();
    return loungeServiceInstance;
  }

  function recordTelemetry(eventName) {
    const tel = ns().UsageTelemetry;
    if (!tel?.recordEvent) return;
    const svc = getLoungeService();
    tel.recordEvent(eventName, {
      sender: svc?.configured?.() ? name => { void svc.sendUsageEvent(name).catch(() => {}); } : null
    });
  }

  const currentTrips = () => typeof State !== 'undefined' && Array.isArray(State.trips) ? State.trips : (Array.isArray(ns().State?.trips) ? ns().State.trips : []);
  const currentPlaceState = () => ns().PlaceStore?.getState?.() || ns().TravelPlaces?.emptyState?.() || { schemaVersion: 1, customRegions: [], regionMeta: {}, visits: [], wishlist: [] };
  const currentEssayState = () => ns().EssayStore?.getState?.() || null;
  const blockedIdsOf = () => getLoungeService()?.getBlockedIds?.() || [];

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

  function buildLoungeModel() {
    const lounge = ns().TravelLounge;
    if (!lounge?.buildLoungeGravityModel) return null;
    const svc = getLoungeService();
    const connected = Boolean(svc?.configured?.());
    if (!connected && !ui.loungeSamplePreview) return { connected: false, model: null };
    if (ui.loungeSamplePreview && !connected) {
      return {
        connected: false,
        model: lounge.buildLoungeGravityModel(lounge.SAMPLE_LOUNGE_DATA.planets, {
          scope: ui.scope,
          limit: 14,
          isSamplePreview: true,
          totalPublicProfiles: 0
        })
      };
    }
    return {
      connected: true,
      model: lounge.buildLoungeGravityModel(ui.loungePlanets, {
        scope: ui.scope,
        limit: 14,
        isSamplePreview: false,
        totalPublicProfiles: ui.loungeTotalProfiles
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
            <h3 id="gravity-map-modal-title">중력맵</h3>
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

  function modeTabsHtml() {
    return `<div id="gm-mode-group" class="spirit-seg gm-modes" role="group" aria-label="중력맵 보기 전환">
      <button type="button" id="gm-mode-local" data-on-click="gravityMap.setMode" data-mode="local" aria-pressed="${pressedHtml(ui.mode === 'local')}">${iconHtml('orbit')}내 중력맵</button>
      <button type="button" id="gm-mode-lounge" data-on-click="gravityMap.setMode" data-mode="lounge" aria-pressed="${pressedHtml(ui.mode === 'lounge')}">${iconHtml('people')}라운지</button>
    </div>`;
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
      const coreText = model.mode === 'lounge'
        ? String(p.travelerCount || p.visitCount || 0)
        : (p.visited ? String(p.visitCount) : '찜');
      return `<g class="gm-planet${selected ? ' is-selected' : ''}${p.isSample ? ' is-sample' : ''}" data-tone="${escapeHtml(p.tone)}" data-region-id="${escapeHtml(p.regionId)}" data-on-click="gravityMap.selectPlanet" role="button" tabindex="0" aria-label="${escapeHtml(aria)}" aria-pressed="${pressedHtml(selected)}">
        ${selected ? `<circle class="gm-planet-halo" cx="${Number(px)}" cy="${Number(py)}" r="${Number(pr + 6)}"></circle>` : ''}
        <circle class="gm-planet-body" cx="${Number(px)}" cy="${Number(py)}" r="${Number(pr)}"></circle>
        ${p.essayCount > 0 ? `<circle class="gm-planet-dot" cx="${Number(dotX)}" cy="${Number(dotY)}" r="4"></circle>` : ''}
        <text class="gm-planet-core" x="${Number(px)}" y="${Number(py)}">${escapeHtml(coreText)}</text>
        <text class="gm-planet-label" x="${Number(px)}" y="${Number(labelY)}">${escapeHtml(p.shortName)}</text>
      </g>`;
    }).join('');

    return `<div class="gm-stage" role="group" aria-label="${escapeHtml(model.mode === 'lounge' ? '공개 라운지 중력맵 궤도도' : '내 여행 중력맵 궤도도')}">
      <svg id="gm-orbit-svg" class="gm-svg" viewBox="0 0 ${Number(size)} ${Number(size)}" role="img" aria-label="중심을 기준으로 끌림이 강한 지역 행성이 가까이 배치된 중력맵">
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

  function reportFormHtml() {
    const target = ui.loungeReportTarget;
    if (!target) return '';
    const reasons = ns().TravelPlayground?.REPORT_REASONS || [];
    const optionsHtml = reasons.map(r => `<option value="${escapeHtml(r.id)}"${ui.loungeReportReason === r.id ? ' selected' : ''}>${escapeHtml(r.label)}</option>`).join('');
    return `<div id="gm-report-box" class="gm-report-box" role="region" aria-label="신고 작성">
      <h5>${iconHtml('alert')}신고하기 · ${escapeHtml(target.label || '선택 항목')}</h5>
      <select id="gm-report-reason" class="ui-field" data-on-change="gravityMap.setReportReason" aria-label="신고 사유">${optionsHtml}</select>
      <input id="gm-report-detail" type="text" class="ui-field" maxlength="200" data-on-input="gravityMap.reportDetailInput" value="${escapeHtml(ui.loungeReportDetail)}" placeholder="상세 사유 (선택, 200자 이하)">
      <div class="gm-detail-actions">
        <button type="button" class="ui-btn" data-on-click="gravityMap.cancelReport">취소</button>
        <button type="button" id="gm-report-submit-btn" class="ui-btn" data-on-click="gravityMap.submitReport"${ui.loungeBusy ? ' disabled' : ''}>신고 접수</button>
      </div>
    </div>`;
  }

  function observatoryHtml(regionId, connected) {
    const pg = ns().TravelPlayground;
    if (!pg) return '';
    const sourceItems = connected ? ui.loungeObservatory : (pg.SAMPLE_PLAYGROUND_DATA?.observatoryItems || []);
    const items = pg.filterObservatory(sourceItems, { regionId, kind: ui.loungeObservatoryKind });
    const chipsHtml = pg.OBSERVATORY_KINDS.map(k => `<button type="button" class="spirit-chip" data-on-click="gravityMap.setObservatoryKind" data-kind="${escapeHtml(k.id)}" aria-pressed="${pressedHtml(ui.loungeObservatoryKind === k.id)}">${escapeHtml(k.label)}</button>`).join('');
    const rowsHtml = items.length
      ? items.map(item => `<article class="gm-obs-card">
          <div class="gm-obs-head"><span class="ui-mark">${escapeHtml(pg.kindLabelOf(item.kind))}</span><strong>${escapeHtml(item.title)}</strong></div>
          <p>${escapeHtml(item.summary)}</p>
          ${item.source_label ? `<small>${escapeHtml(item.source_label)}</small>` : ''}
        </article>`).join('')
      : '<p class="ui-none">조건에 맞는 관측소 소식이 없습니다.</p>';
    return `<section id="gm-observatory-section" class="ui-part">
      <h4>${iconHtml('sun')}여행 관측소</h4>
      <div class="ui-scroller" role="group" aria-label="관측소 분류">${chipsHtml}</div>
      <div class="gm-obs-list">${rowsHtml}</div>
    </section>`;
  }

  function loungeSelectedCardHtml(planet, connected) {
    if (!planet) {
      return '<div id="gm-selected-card" class="gm-detail gm-detail-empty"><p class="ui-none">행성을 누르면 공개 엽서와 모닥불, 궤도 위 사람들이 여기에 보입니다.</p></div>';
    }
    const lounge = ns().TravelLounge;
    const pg = ns().TravelPlayground;
    const blocked = blockedIdsOf();
    const detail = planet.isSample
      ? (lounge?.SAMPLE_LOUNGE_DATA?.detailsByRegion?.[planet.regionId] || { essays: [], travelers: [] })
      : (ui.loungeDetails[planet.regionId] || { essays: [], travelers: [] });

    const essays = pg ? pg.filterBlocked(detail.essays, blocked) : (detail.essays || []);
    const travelers = pg ? pg.filterBlocked(detail.travelers, blocked) : (detail.travelers || []);
    const reactions = lounge?.REACTION_KINDS || [];

    const essaysHtml = essays.length
      ? essays.map(essay => {
          const mine = Array.isArray(essay.my_reactions) ? essay.my_reactions : [];
          const commentsOpen = ui.loungeOpenCommentEssayId === essay.id;
          const rawComments = planet.isSample
            ? (pg?.SAMPLE_PLAYGROUND_DATA?.commentsByEssay?.[essay.id] || [])
            : (ui.loungeCommentsByEssay[essay.id] || []);
          const comments = pg ? pg.filterBlocked(rawComments, blocked) : rawComments;
          const reactionHtml = connected && !essay.isSample
            ? reactions.map(r => `<button type="button" class="ui-btn gm-reaction-btn" data-on-click="gravityMap.toggleReaction" data-essay-id="${escapeHtml(essay.id)}" data-kind="${escapeHtml(r.id)}" aria-pressed="${pressedHtml(mine.includes(r.id))}">${iconHtml(r.icon)}${escapeHtml(r.label)}</button>`).join('')
            : '';
          const commentBtnHtml = `<button type="button" class="ui-btn gm-reaction-btn" data-on-click="gravityMap.toggleComments" data-essay-id="${escapeHtml(essay.id)}" aria-pressed="${pressedHtml(commentsOpen)}">${iconHtml('bubble')}댓글 ${Number(comments.length)}</button>`;
          const safetyHtml = essay.user_id ? `<button type="button" class="ui-btn gm-reaction-btn" data-on-click="gravityMap.openReport" data-target-type="essay" data-target-id="${escapeHtml(essay.id)}" data-label="${escapeHtml(essay.title)}">${iconHtml('alert')}신고</button><button type="button" class="ui-btn gm-reaction-btn" data-on-click="gravityMap.blockUser" data-user-id="${escapeHtml(essay.user_id)}">${iconHtml('shield')}차단</button>` : '';
          const commentsBoxHtml = commentsOpen
            ? `<div class="gm-comments-box">
                ${comments.length ? comments.map(c => `<div class="gm-comment-row"><span class="ui-row-main"><strong>${escapeHtml(c.author_name || '여행자')}</strong><small>${escapeHtml(c.body)}</small></span>${c.user_id ? `<button type="button" class="ui-btn gm-mini-btn" data-on-click="gravityMap.blockUser" data-user-id="${escapeHtml(c.user_id)}">차단</button>` : ''}</div>`).join('') : '<p class="ui-none">아직 댓글이 없습니다.</p>'}
                ${connected && !essay.isSample ? `<div class="gm-compose-row"><input id="gm-comment-input" type="text" class="ui-field" maxlength="300" data-on-input="gravityMap.commentInput" value="${escapeHtml(ui.loungeCommentDraft)}" placeholder="따뜻한 한 줄 댓글 남기기"><button type="button" id="gm-comment-submit-btn" class="ui-btn" data-on-click="gravityMap.submitComment" data-essay-id="${escapeHtml(essay.id)}"${ui.loungeBusy ? ' disabled' : ''}>등록</button></div>` : '<p class="ui-note">예시 미리보기 중에는 댓글을 저장하지 않습니다.</p>'}
              </div>`
            : '';
          return `<article class="gm-postcard-item">
            <div class="gm-postcard-head"><strong>${escapeHtml(essay.title)}</strong><small>${escapeHtml(essay.author_name || '여행자')}${essay.essay_date ? ` · ${escapeHtml(essay.essay_date)}` : ''}</small></div>
            ${essay.one_line ? `<p class="gm-postcard-oneline">“${escapeHtml(essay.one_line)}”</p>` : ''}
            <p class="gm-postcard-excerpt">${escapeHtml(essay.excerpt)}</p>
            <div class="gm-postcard-meta"><span>반응 ${Number(essay.reaction_count || 0)}</span></div>
            <div class="gm-reaction-row">${reactionHtml}${commentBtnHtml}${safetyHtml}</div>
            ${commentsBoxHtml}
          </article>`;
        }).join('')
      : '<p class="ui-none">아직 이 행성에 올라온 공개 엽서가 없습니다.</p>';

    const rawCampfire = planet.isSample
      ? (pg?.SAMPLE_PLAYGROUND_DATA?.campfireByRegion?.[planet.regionId] || [])
      : (ui.loungeCampfireByRegion[planet.regionId] || []);
    const campfire = pg ? pg.filterBlocked(rawCampfire, blocked) : rawCampfire;
    const campfireRowsHtml = campfire.length
      ? campfire.map(m => `<div class="gm-campfire-row">
          <span class="ui-row-main"><strong>${escapeHtml(m.author_name || '여행자')}</strong><small>${escapeHtml(m.body)}</small></span>
          <div class="gm-campfire-actions">
            <button type="button" class="ui-btn gm-mini-btn" data-on-click="gravityMap.openReport" data-target-type="campfire" data-target-id="${escapeHtml(m.id)}" data-label="모닥불 글">신고</button>
            ${m.user_id ? `<button type="button" class="ui-btn gm-mini-btn" data-on-click="gravityMap.blockUser" data-user-id="${escapeHtml(m.user_id)}">차단</button>` : ''}
          </div>
        </div>`).join('')
      : '<p class="ui-none">첫 모닥불 인사를 남겨 보세요.</p>';
    const campfireComposeHtml = connected && !planet.isSample
      ? `<div class="gm-compose-row"><input id="gm-campfire-input" type="text" class="ui-field" maxlength="300" data-on-input="gravityMap.campfireInput" value="${escapeHtml(ui.loungeCampfireDraft)}" placeholder="이 지역에 대한 가벼운 한 줄 (300자)"><button type="button" id="gm-campfire-submit-btn" class="ui-btn" data-on-click="gravityMap.submitCampfire" data-region-id="${escapeHtml(planet.regionId)}"${ui.loungeBusy ? ' disabled' : ''}>남기기</button></div>`
      : `<div class="gm-compose-row"><input id="gm-campfire-input" type="text" class="ui-field" maxlength="300" data-on-input="gravityMap.campfireInput" value="${escapeHtml(ui.loungeCampfireDraft)}" placeholder="예시 모드: 입력만 체험할 수 있습니다"></div>`;

    const travelersHtml = travelers.length
      ? `<div class="gm-travelers-list">${travelers.map(t => `<div class="gm-traveler-row">
          <div class="gm-traveler-main"><strong>${escapeHtml(t.display_name || '여행자')}</strong>${t.taste_line ? `<small>${escapeHtml(t.taste_line)}</small>` : ''}</div>
          <div class="gm-traveler-side">
            <span class="ui-mark gm-overlap-badge">${escapeHtml(lounge.formatOverlapLine(t.overlap_count))}</span>
            ${t.user_id ? `<button type="button" class="ui-btn gm-mini-btn" data-on-click="gravityMap.blockUser" data-user-id="${escapeHtml(t.user_id)}">차단</button>` : ''}
          </div>
        </div>`).join('')}</div>`
      : '<p class="ui-none">아직 공개 동의한 궤도 위 여행자가 없습니다.</p>';

    return `<section id="gm-selected-card" class="gm-detail" aria-live="polite">
      <div class="gm-detail-head">
        <div>
          <h4>${emblemHtml(planet.flag, 'globe')} ${escapeHtml(planet.name)}</h4>
          <p class="gm-detail-path">${escapeHtml(planet.pathLabel || planet.name)}</p>
        </div>
        ${planet.isSample ? '<span class="vm-sample-pill">예시</span>' : ''}
      </div>
      <p class="gm-detail-reason">${iconHtml('spark')}<span>${escapeHtml(planet.reasonLine)}</span></p>
      ${reportFormHtml()}
      <div class="gm-detail-essays"><h5>공개 엽서 (${Number(essays.length)}편)</h5>${essaysHtml}</div>
      <div id="gm-campfire-section" class="gm-detail-essays"><h5>${iconHtml('fire')}지역 모닥불 (${Number(campfire.length)}건)</h5>${campfireRowsHtml}${campfireComposeHtml}</div>
      <div class="gm-detail-essays"><h5>궤도 위 사람들 (${Number(travelers.length)}명)</h5>${travelersHtml}</div>
      ${observatoryHtml(planet.regionId, connected && !planet.isSample)}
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

  function loungePublishPanelHtml() {
    const entDomain = ns().TravelEntitlements;
    const ent = ui.entitlement || entDomain?.resolveEntitlement?.(null) || { tier: 'free', label: '무료 플랜', sourceLabel: '트래블 단독' };
    const publicEssays = (currentEssayState()?.essays || []).filter(e => e && e.isSample !== true && e.visibility === 'public' && e.regionId);
    const essaysRowsHtml = publicEssays.length
      ? publicEssays.map(e => {
          const published = Boolean(ui.loungePublishedIds[e.id]);
          return `<div class="gm-publish-row">
            <span class="ui-row-main"><strong>${escapeHtml(e.title || '무제 에세이')}</strong><small>${escapeHtml(e.oneLine || e.date || '')}</small></span>
            <button type="button" class="ui-btn" data-on-click="gravityMap.togglePublishEssay" data-publish-state="${published ? 'published' : 'draft'}" data-essay-id="${escapeHtml(e.id)}"${ui.loungeBusy ? ' disabled' : ''}>${published ? '내리기' : '올리기'}</button>
          </div>`;
        }).join('')
      : '<p class="ui-none">공개용으로 표시된 지역 연결 에세이가 없습니다. 비공개·지인용 글은 절대 표시되지 않습니다.</p>';

    const blockedIds = blockedIdsOf();
    const blockedHtml = blockedIds.length
      ? `<div id="gm-blocked-list" class="gm-detail-essays"><h5>차단한 사용자 (${Number(blockedIds.length)}명)</h5>${blockedIds.map(id => `<div class="gm-publish-row"><span class="ui-row-main"><strong>${escapeHtml(id.slice(0, 12))}</strong></span><button type="button" class="ui-btn gm-mini-btn" data-on-click="gravityMap.unblockUser" data-user-id="${escapeHtml(id)}">차단 해제</button></div>`).join('')}</div>`
      : '';

    return `<details id="gm-lounge-settings" class="ui-more gm-lounge-settings">
      <summary>${iconHtml('sliders')}내 공개 설정 · 공개용 에세이 게시</summary>
      <div class="ui-stack gm-lounge-form">
        <div class="ui-line gm-entitlement-bar"><span class="ui-mark">${iconHtml('shield')}${escapeHtml(ent.label)}</span><small class="ui-note">${escapeHtml(ent.sourceLabel)} · 서버 판정 기준</small></div>
        <label class="gm-field-label" for="gm-lounge-name">공개 닉네임</label>
        <input id="gm-lounge-name" type="text" class="ui-field" maxlength="24" data-on-input="gravityMap.loungeNameInput" value="${escapeHtml(ui.loungeDraftName)}" placeholder="예: 새벽산책자 (실명·이메일 비공개)">
        <label class="gm-check-row"><input id="gm-lounge-public-chk" type="checkbox" data-on-change="gravityMap.loungePublicToggle"${ui.loungeDraftPublic ? ' checked' : ''}><span>내 공개 프로필과 선택한 신호를 라운지에 공개합니다</span></label>
        <div class="gm-check-pair">
          <label class="gm-check-row"><input id="gm-lounge-visited-chk" type="checkbox" data-on-change="gravityMap.loungeVisitedToggle"${ui.loungeDraftVisited ? ' checked' : ''}><span>방문 지역</span></label>
          <label class="gm-check-row"><input id="gm-lounge-wish-chk" type="checkbox" data-on-change="gravityMap.loungeWishlistToggle"${ui.loungeDraftWishlist ? ' checked' : ''}><span>찜 지역</span></label>
        </div>
        <p class="ui-note">좌표·집 근처·커스텀 장소·비공개 일기·지출·사진은 서버에 보내지 않습니다.</p>
        <button type="button" id="gm-lounge-sync-btn" class="companion-button" data-on-click="gravityMap.syncLoungeProfile"${ui.loungeBusy ? ' disabled' : ''}>${iconHtml('cloud')}공개 설정·신호 동기화</button>
        ${ui.loungeNotice ? `<p class="ui-note" role="status">${escapeHtml(ui.loungeNotice)}</p>` : ''}
        <div class="gm-detail-essays"><h5>공개용 에세이 (${Number(publicEssays.length)}편)</h5>${essaysRowsHtml}</div>
        ${blockedHtml}
      </div>
    </details>`;
  }

  function renderLocal(body) {
    const built = buildModel();
    if (!built) return;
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
      body.innerHTML = `${modeTabsHtml()}
        ${tasteHtml}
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

    body.innerHTML = `${modeTabsHtml()}
      ${tasteHtml}
      <div class="spirit-seg gm-scopes" role="group" aria-label="중력맵 범위 필터">${scopeBtnsHtml}</div>
      ${sampleToggleHtml}
      ${stageOrEmptyHtml}
      ${selectedCardHtml(selected)}
      ${listHtml(model)}
      <p id="gm-basis-note" class="ui-note">${escapeHtml(model.basisLabel)}</p>`;
  }

  function renderLounge(body) {
    const built = buildLoungeModel();
    if (!built) return;
    const { connected, model } = built;

    if (!connected && !ui.loungeSamplePreview) {
      body.innerHTML = `${modeTabsHtml()}
        <section class="gm-empty">
          <span class="gm-empty-icon">${iconHtml('people')}</span>
          <h4>라운지 서버가 연결되지 않았습니다</h4>
          <p>설정 → 동행·백업에서 Supabase 주소와 공개 키를 연결하면 공개 동의한 여행자들의 중력맵과 엽서를 함께 볼 수 있습니다.</p>
          <div class="gm-empty-actions gm-detail-actions">
            <button type="button" id="gm-lounge-server-btn" class="ui-btn" data-on-click="settings.openFromModal" data-close-modal="modal-gravity-map" data-tab="data">${iconHtml('sliders')}서버 설정 열기</button>
            <button type="button" id="gm-lounge-sample-toggle" class="ui-btn" data-on-click="gravityMap.toggleLoungeSample" aria-pressed="false">${iconHtml('eye')}예시 라운지 미리보기</button>
          </div>
        </section>
        ${observatoryHtml('', false)}
        ${loungePublishPanelHtml()}
        <p id="gm-basis-note" class="ui-note">서버 미연결 · 네트워크 요청 없음 · 비공개 기록은 기기 안에만 남습니다.</p>`;
      return;
    }

    if (ui.selectedRegionId && !model.allRanked.some(item => item.regionId === ui.selectedRegionId)) {
      ui.selectedRegionId = '';
    }
    if (!ui.selectedRegionId && model.planets.length) {
      ui.selectedRegionId = model.planets[0].regionId;
    }
    const selected = model.allRanked.find(item => item.regionId === ui.selectedRegionId) || null;
    const scopeBtnsHtml = SCOPES.map(s => `<button type="button" data-on-click="gravityMap.setScope" data-scope="${escapeHtml(s.id)}" aria-pressed="${pressedHtml(ui.scope === s.id)}">${escapeHtml(s.label)} <b>${Number(model.isSamplePreview && s.id === 'all' ? 0 : model.counts[s.id])}</b></button>`).join('');
    const legendHtml = `<div class="gm-legend" aria-label="라운지 행성 표시 기준">
      <span><i data-tone="strong"></i>에세이·재방문</span>
      <span><i data-tone="visited"></i>방문</span>
      <span><i data-tone="wishlist"></i>찜 포함</span>
      <small>가까울수록 질량 큼</small>
    </div>`;

    const barHtml = connected
      ? `<div class="gm-sample-bar"><button type="button" id="gm-lounge-refresh-btn" class="ui-btn" data-on-click="gravityMap.refreshLounge"${ui.loungeLoading ? ' disabled' : ''}>${iconHtml('repeat')}${ui.loungeLoading ? '불러오는 중' : '새로고침'}</button></div>`
      : `<div class="gm-sample-bar"><button type="button" id="gm-lounge-sample-toggle" class="ui-btn" data-on-click="gravityMap.toggleLoungeSample" aria-pressed="true">${iconHtml('hide')}예시 라운지 끄기</button></div>`;

    const errHtml = ui.loungeError ? `<p class="ui-note gm-error-note" role="status">${escapeHtml(ui.loungeError)}</p>` : '';
    const stageOrEmptyHtml = model.planets.length
      ? `${orbitSvgHtml(model)}${legendHtml}`
      : `<div class="gm-empty gm-empty-compact"><p>${ui.loungeLoading ? '라운지 행성을 불러오는 중입니다.' : '아직 공개된 라운지 행성이 없습니다.'}</p></div>`;

    body.innerHTML = `${modeTabsHtml()}
      <div class="spirit-seg gm-scopes" role="group" aria-label="라운지 범위 필터">${scopeBtnsHtml}</div>
      ${barHtml}
      ${errHtml}
      ${stageOrEmptyHtml}
      ${loungeSelectedCardHtml(selected, connected)}
      ${listHtml(model)}
      ${loungePublishPanelHtml()}
      <p id="gm-basis-note" class="ui-note">${escapeHtml(model.basisLabel)}</p>`;
  }

  function render() {
    ensureModal();
    const body = $('gravity-map-modal-body');
    if (!body) return;
    if (ui.mode === 'lounge') renderLounge(body);
    else renderLocal(body);
  }

  function syncDraftFromPrefs() {
    const prefs = getLoungeService()?.getPrefs?.();
    if (!prefs) return;
    ui.loungeDraftName = prefs.displayName || '';
    ui.loungeDraftPublic = Boolean(prefs.isPublic);
    ui.loungeDraftVisited = prefs.shareVisited !== false;
    ui.loungeDraftWishlist = prefs.shareWishlist !== false;
  }

  async function loadRegionDetail(regionId) {
    const svc = getLoungeService();
    if (!svc?.configured?.() || !regionId || ui.loungeSamplePreview) return false;
    try {
      const [detail, campfire, observatory] = await Promise.all([
        svc.fetchRegionDetail(regionId),
        svc.listCampfire?.(regionId, 30)?.catch?.(() => []) || Promise.resolve([]),
        svc.listObservatory?.({ regionId, kind: ui.loungeObservatoryKind })?.catch?.(() => []) || Promise.resolve([])
      ]);
      ui.loungeDetails[regionId] = detail || { essays: [], travelers: [] };
      ui.loungeCampfireByRegion[regionId] = Array.isArray(campfire) ? campfire : [];
      if (Array.isArray(observatory)) ui.loungeObservatory = observatory;
      return true;
    } catch (_) {
      return false;
    }
  }

  async function refreshLounge() {
    const svc = getLoungeService();
    if (!svc?.configured?.() || ui.loungeLoading) return false;
    ui.loungeLoading = true;
    ui.loungeError = '';
    render();
    try {
      const [mapRes, entRes] = await Promise.all([
        svc.fetchGravityMap({ scope: 'all', limit: 40 }),
        svc.fetchMyEntitlement()
      ]);
      ui.loungePlanets = Array.isArray(mapRes?.planets) ? mapRes.planets : [];
      ui.loungeTotalProfiles = Number(mapRes?.total_public_profiles) || 0;
      ui.entitlement = entRes;
      if (!ui.selectedRegionId && ui.loungePlanets.length) ui.selectedRegionId = ui.loungePlanets[0].region_id;
      if (ui.selectedRegionId) await loadRegionDetail(ui.selectedRegionId);
      return true;
    } catch (error) {
      ui.loungeError = error?.message || '라운지 정보를 불러오지 못했습니다.';
      return false;
    } finally {
      ui.loungeLoading = false;
      render();
    }
  }

  async function syncLoungeProfile() {
    const svc = getLoungeService();
    if (!svc?.configured?.()) { notify('먼저 설정에서 Supabase 서버를 연결해 주세요.'); return false; }
    if (ui.loungeBusy) return false;
    ui.loungeBusy = true;
    ui.loungeNotice = '';
    render();
    try {
      const places = ns().TravelPlaces;
      const timeline = places.resolveTimelineAndStats(currentPlaceState(), currentTrips(), { includeDerived: true });
      const taste = ns().TravelGravity?.buildTasteProfile?.(timeline, currentEssayState())?.line || '';
      await svc.saveProfile({ displayName: ui.loungeDraftName, tasteLine: taste, isPublic: ui.loungeDraftPublic });
      svc.savePrefs({ displayName: ui.loungeDraftName, isPublic: ui.loungeDraftPublic, shareVisited: ui.loungeDraftVisited, shareWishlist: ui.loungeDraftWishlist });
      const synced = ui.loungeDraftPublic
        ? await svc.syncPublicSignals(timeline, { includeVisited: ui.loungeDraftVisited, includeWishlist: ui.loungeDraftWishlist })
        : { synced: 0 };
      ui.loungeNotice = ui.loungeDraftPublic ? `공개 프로필 저장 · 지역 ${Number(synced?.synced || 0)}곳 동기화 완료` : '비공개 상태로 저장했습니다.';
      await refreshLounge();
      return true;
    } catch (error) {
      ui.loungeNotice = error?.message || '공개 설정을 저장하지 못했습니다.';
      return false;
    } finally {
      ui.loungeBusy = false;
      render();
    }
  }

  async function publishEssay(essayId) {
    const svc = getLoungeService();
    if (!svc?.configured?.() || ui.loungeBusy) return false;
    const essay = (currentEssayState()?.essays || []).find(item => item.id === essayId);
    const region = essay ? ns().TravelPlaces?.getRegionById?.(essay.regionId, currentPlaceState()) : null;
    ui.loungeBusy = true;
    try {
      await svc.publishPublicEssay(essay, region);
      ui.loungePublishedIds[essayId] = true;
      ui.loungeNotice = '공개 에세이를 라운지 엽서로 올렸습니다.';
      if (essay?.regionId) await loadRegionDetail(essay.regionId);
      notify(ui.loungeNotice);
      return true;
    } catch (error) {
      ui.loungeNotice = error?.message || '에세이를 올리지 못했습니다.';
      notify(ui.loungeNotice);
      return false;
    } finally {
      ui.loungeBusy = false;
      render();
    }
  }

  async function unpublishEssay(essayId) {
    const svc = getLoungeService();
    if (!svc?.configured?.() || ui.loungeBusy) return false;
    ui.loungeBusy = true;
    try {
      await svc.unpublishEssay(essayId);
      delete ui.loungePublishedIds[essayId];
      ui.loungeNotice = '라운지에서 공개 엽서를 내렸습니다.';
      notify(ui.loungeNotice);
      return true;
    } catch (error) {
      ui.loungeNotice = error?.message || '에세이를 내리지 못했습니다.';
      notify(ui.loungeNotice);
      return false;
    } finally {
      ui.loungeBusy = false;
      render();
    }
  }

  async function toggleReaction(essayId, kind) {
    const svc = getLoungeService();
    if (!svc?.configured?.() || !essayId || !kind) return false;
    try {
      await svc.toggleReaction(essayId, kind);
      if (ui.selectedRegionId) await loadRegionDetail(ui.selectedRegionId);
      render();
      return true;
    } catch (error) {
      notify(error?.message || '반응을 남기지 못했습니다.');
      return false;
    }
  }

  async function toggleComments(essayId) {
    if (!essayId) return;
    if (ui.loungeOpenCommentEssayId === essayId) {
      ui.loungeOpenCommentEssayId = '';
      render();
      return;
    }
    ui.loungeOpenCommentEssayId = essayId;
    ui.loungeCommentDraft = '';
    const svc = getLoungeService();
    if (svc?.configured?.() && !ui.loungeSamplePreview && svc.listComments) {
      try {
        const list = await svc.listComments(essayId);
        ui.loungeCommentsByEssay[essayId] = Array.isArray(list) ? list : [];
      } catch (_) {}
    }
    render();
  }

  async function submitComment(essayId) {
    const svc = getLoungeService();
    if (!svc?.configured?.() || !svc.addComment || ui.loungeBusy) return false;
    ui.loungeBusy = true;
    try {
      await svc.addComment(essayId, ui.loungeCommentDraft);
      ui.loungeCommentDraft = '';
      const list = await svc.listComments(essayId);
      ui.loungeCommentsByEssay[essayId] = Array.isArray(list) ? list : [];
      notify('댓글을 남겼습니다.');
      return true;
    } catch (error) {
      notify(error?.message || '댓글을 남기지 못했습니다.');
      return false;
    } finally {
      ui.loungeBusy = false;
      render();
    }
  }

  async function submitCampfire(regionId) {
    const svc = getLoungeService();
    if (!svc?.configured?.() || !svc.postCampfire || ui.loungeBusy) return false;
    ui.loungeBusy = true;
    try {
      await svc.postCampfire(regionId, ui.loungeCampfireDraft);
      ui.loungeCampfireDraft = '';
      const list = await svc.listCampfire(regionId, 30);
      ui.loungeCampfireByRegion[regionId] = Array.isArray(list) ? list : [];
      notify('모닥불에 한 줄을 남겼습니다.');
      return true;
    } catch (error) {
      notify(error?.message || '모닥불 글을 남기지 못했습니다.');
      return false;
    } finally {
      ui.loungeBusy = false;
      render();
    }
  }

  async function blockUser(userId) {
    const svc = getLoungeService();
    if (!svc?.blockUser || !userId) return false;
    try {
      await svc.blockUser(userId);
      notify('해당 사용자를 차단했습니다. 목록에서 숨겨집니다.');
      render();
      return true;
    } catch (error) {
      notify(error?.message || '차단하지 못했습니다.');
      return false;
    }
  }

  async function unblockUser(userId) {
    const svc = getLoungeService();
    if (!svc?.unblockUser || !userId) return false;
    try {
      await svc.unblockUser(userId);
      notify('차단을 해제했습니다.');
      render();
      return true;
    } catch (error) {
      notify(error?.message || '차단을 해제하지 못했습니다.');
      return false;
    }
  }

  async function submitReport() {
    const target = ui.loungeReportTarget;
    const svc = getLoungeService();
    if (!target || !svc?.configured?.() || !svc.reportContent || ui.loungeBusy) {
      if (!svc?.configured?.()) notify('신고 접수는 라운지 서버 연결 후 가능합니다.');
      return false;
    }
    ui.loungeBusy = true;
    try {
      await svc.reportContent({
        targetType: target.targetType,
        targetId: target.targetId,
        reason: ui.loungeReportReason,
        detail: ui.loungeReportDetail
      });
      ui.loungeReportTarget = null;
      ui.loungeReportDetail = '';
      notify('신고를 접수했습니다. 검토 후 조치합니다.');
      return true;
    } catch (error) {
      notify(error?.message || '신고를 접수하지 못했습니다.');
      return false;
    } finally {
      ui.loungeBusy = false;
      render();
    }
  }

  function open(options = {}) {
    if (options.mode === 'lounge' || options.mode === 'local') ui.mode = options.mode;
    if (options.scope && SCOPES.some(s => s.id === options.scope)) ui.scope = options.scope;
    if (options.regionId) ui.selectedRegionId = options.regionId;
    if (typeof options.samplePreview === 'boolean') ui.samplePreview = options.samplePreview;
    syncDraftFromPrefs();
    render();
    root.openModal(MODAL_ID);
    const body = $('gravity-map-modal-body');
    if (body) body.scrollTop = 0;
    recordTelemetry('gravity_map_opened');
    if (ui.mode === 'lounge') {
      recordTelemetry('lounge_opened');
      if (getLoungeService()?.configured?.()) refreshLounge();
    }
  }

  function close() {
    root.closeModal(MODAL_ID, true);
    return true;
  }

  const isOpen = () => $(MODAL_ID)?.classList.contains('sheet-closed') === false;

  T.ModalRules.define(MODAL_ID, { closeWith: () => close() });

  T.UiActions.define('gravityMap', {
    open: el => open({ regionId: el?.dataset?.regionId || '', mode: el?.dataset?.mode || 'local' }),
    close: () => close(),
    setMode: el => {
      const next = el.dataset.mode === 'lounge' ? 'lounge' : 'local';
      if (ui.mode === next) return;
      ui.mode = next;
      ui.selectedRegionId = '';
      ui.loungeReportTarget = null;
      syncDraftFromPrefs();
      render();
      if (next === 'lounge') {
        recordTelemetry('lounge_opened');
        if (getLoungeService()?.configured?.()) refreshLounge();
      }
    },
    setScope: el => { ui.scope = el.dataset.scope || 'all'; ui.selectedRegionId = ''; render(); },
    toggleSample: () => { ui.samplePreview = !ui.samplePreview; ui.selectedRegionId = ''; render(); },
    toggleLoungeSample: () => { ui.loungeSamplePreview = !ui.loungeSamplePreview; ui.selectedRegionId = ''; render(); },
    refreshLounge: () => refreshLounge(),
    loungeNameInput: el => { ui.loungeDraftName = String(el.value || '').slice(0, 24); },
    loungePublicToggle: el => { ui.loungeDraftPublic = Boolean(el.checked); },
    loungeVisitedToggle: el => { ui.loungeDraftVisited = Boolean(el.checked); },
    loungeWishlistToggle: el => { ui.loungeDraftWishlist = Boolean(el.checked); },
    syncLoungeProfile: () => syncLoungeProfile(),
    togglePublishEssay: el => (el.dataset.publishState === 'published' ? unpublishEssay : publishEssay)(el.dataset.essayId || ''),
    toggleReaction: el => toggleReaction(el.dataset.essayId || '', el.dataset.kind || ''),
    toggleComments: el => toggleComments(el.dataset.essayId || ''),
    commentInput: el => { ui.loungeCommentDraft = String(el.value || '').slice(0, 300); },
    submitComment: el => submitComment(el.dataset.essayId || ''),
    campfireInput: el => { ui.loungeCampfireDraft = String(el.value || '').slice(0, 300); },
    submitCampfire: el => submitCampfire(el.dataset.regionId || ''),
    blockUser: el => blockUser(el.dataset.userId || ''),
    unblockUser: el => unblockUser(el.dataset.userId || ''),
    openReport: el => {
      ui.loungeReportTarget = { targetType: el.dataset.targetType || 'essay', targetId: el.dataset.targetId || '', label: el.dataset.label || '' };
      ui.loungeReportReason = 'spam';
      ui.loungeReportDetail = '';
      render();
    },
    setReportReason: el => { ui.loungeReportReason = el.value || 'spam'; },
    reportDetailInput: el => { ui.loungeReportDetail = String(el.value || '').slice(0, 200); },
    submitReport: () => submitReport(),
    cancelReport: () => { ui.loungeReportTarget = null; ui.loungeReportDetail = ''; render(); },
    setObservatoryKind: el => { ui.loungeObservatoryKind = el.dataset.kind || 'all'; render(); },
    selectPlanet: el => {
      const id = el.dataset.regionId || '';
      if (!id) return;
      ui.selectedRegionId = id;
      ui.loungeReportTarget = null;
      if (ui.mode === 'lounge' && getLoungeService()?.configured?.() && !ui.loungeDetails[id]) {
        render();
        loadRegionDetail(id).then(() => render());
      } else {
        render();
      }
      $(MODAL_ID)?.querySelector('#gm-selected-card')?.scrollIntoView?.({ block: 'nearest' });
    },
    openVisitMap: () => { close(); ns().VisitMapUI?.open?.(); },
    openQuick: () => { close(); ns().QuickVisitUI?.open?.(); },
    openQuickForRegion: el => { close(); ns().QuickVisitUI?.open?.({ regionId: el.dataset.regionId || '' }); },
    openRegion: el => { close(); ns().VisitMapUI?.open?.({ regionId: el.dataset.regionId || '' }); },
    openEssay: el => { close(); ns().EssayUI?.open?.({ essayId: el.dataset.essayId || '' }); },
    writeEssay: el => { close(); ns().EssayEditorUI?.open?.({ regionId: el.dataset.regionId || '' }); }
  });

  T.GravityMapUI = Object.freeze({
    ui,
    isOpen,
    open,
    close,
    render,
    buildModel,
    buildLoungeModel,
    setLoungeService: svc => { loungeServiceInstance = svc || null; }
  });
})(typeof window !== 'undefined' ? window : globalThis);
