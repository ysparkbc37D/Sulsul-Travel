/* 여행 에세이 · 누구에게 보일 글인지의 표시(비공개/지인용/공개용) · 방문 한 줄 키우기 · 엽서 데이터 · AI 보조 프롬프트 순수 도메인 (v2.6.6, 확장 2단계).
 * - 기존 비공개 일기(State.trips[].journals) 및 방문 기록과 독립된 에세이 모델을 제공한다.
 * - 기본 표시는 항상 'private'(비공개)이며, 예시 데이터(isSample: true)는 모든 개수·통계에서 제외한다.
 * - 브라우저(classic script IIFE)와 Node 단위 테스트(CommonJS module.exports) 모두에서 동작한다. */
(function (root) {
  'use strict';

  const APP_SHARE_URL = 'https://sulsul-travel.vercel.app';
  const MAX_PHOTOS = 6;
  const MAX_CAPTION_LEN = 80;
  const MAX_TITLE_LEN = 120;
  const MAX_ONE_LINE_LEN = 200;
  const MAX_BODY_LEN = 20000;

  // 분류용 표시다. 어느 쪽을 골라도 글이 공개되거나 보내지지 않는다. 이 앱에는 에세이를 여는 링크도, 공개할 곳도 없다(v2.8.3에서 이름을 바로잡음).
  // 값(link·public)은 이미 저장된 에세이 때문에 그대로 둔다.
  const VISIBILITY_NOTE = '이 표시만으로 글이 공개되거나 보내지지 않습니다. ‘글 보내기’나 엽서 카드로 직접 보낼 때만 전해집니다.';
  const VISIBILITY_MODES = Object.freeze({
    private: Object.freeze({
      id: 'private',
      icon: '🔒',
      label: '비공개',
      badge: '비공개 에세이',
      desc: '혼자 간직할 글로 표시합니다.'
    }),
    link: Object.freeze({
      id: 'link',
      icon: '🤝',
      label: '지인용',
      badge: '지인용 에세이',
      desc: '가까운 사람에게 보여 줄 글로 표시합니다.'
    }),
    public: Object.freeze({
      id: 'public',
      icon: '🌍',
      label: '공개용',
      badge: '공개용 에세이',
      desc: '누구에게 보여도 괜찮은 글로 표시합니다.'
    })
  });

  const VISIBILITY_LIST = Object.freeze([
    VISIBILITY_MODES.private,
    VISIBILITY_MODES.link,
    VISIBILITY_MODES.public
  ]);

  const SAMPLE_PREVIEW_ESSAYS = Object.freeze([
    Object.freeze({
      id: 'sample-essay-gangneung',
      regionId: 'kr-32-01',
      visitId: 'sample-visit-gangneung',
      tripId: '',
      title: '[예시] 경포의 새벽 공기를 마시며',
      oneLine: '[예시] 파도 소리만 남던 이른 아침의 해변 산책',
      body: '[예시] 아직 상점이 열리지 않은 오전 일곱 시, 모래사장에 찍힌 내 발자국 말고는 아무것도 보이지 않던 시간이었다.\n\n커피 한 잔을 손에 쥐고 멍하니 수평선을 바라보니, 다음 일정표를 채워 넣는 일보다 지금 이 온도를 오래 기억하고 싶다는 마음이 먼저 앞섰다.',
      originalBody: '',
      aiPolishedAt: '',
      photos: Object.freeze([]),
      visibility: 'public',
      tags: Object.freeze(['바다', '카페', '음식']),
      date: '2026-08-15',
      isSample: true,
      createdAt: '2026-08-15T08:00:00.000Z',
      updatedAt: '2026-08-15T08:00:00.000Z'
    }),
    Object.freeze({
      id: 'sample-essay-jeju',
      regionId: 'kr-39-02',
      visitId: 'sample-visit-jeju',
      tripId: '',
      title: '[예시] 애월 해안도로가 붉게 물드는 시간',
      oneLine: '[예시] 바닷바람 맞으며 걷다 만난 제주 노을',
      body: '[예시] 해 질 녘 방파제 끝에 걸터앉아 바람 소리를 들었다. 특별한 명소에 들어가지 않아도 그저 오래 머물 수 있는 벤치 하나면 하루가 충분하다는 걸 배웠다.',
      originalBody: '',
      aiPolishedAt: '',
      photos: Object.freeze([]),
      visibility: 'link',
      tags: Object.freeze(['바다', '섬', '힐링']),
      date: '2026-05-03',
      isSample: true,
      createdAt: '2026-05-03T18:30:00.000Z',
      updatedAt: '2026-05-03T18:30:00.000Z'
    })
  ]);

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const UNSAFE_ID_RE = /[\s'"<>`\\;&]/;
  const SAFE_PHOTO_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

  const koreaMapData = () => root.SulsulTravel?.KoreaMapData || (typeof require === 'function' ? require('./korea-map-data.js') : null);
  // 경계선은 엽서를 열 때 받는다(v2.7.0). 아직 없으면 빈 글자를 돌려주고, 화면이 받은 뒤 다시 그린다.
  const koreaMapPaths = () => root.SulsulTravel?.KoreaMapPaths || (typeof require === 'function' ? require('./korea-map-paths.js') : null);
  const mapPathOf = id => koreaMapPaths()?.[id] || '';
  const travelPlaces = () => root.SulsulTravel?.TravelPlaces || (typeof require === 'function' ? require('./travel-places.js') : null);
  const tripAdapter = () => root.SulsulTravel?.TripAdapter || (typeof require === 'function' ? require('./trip-adapter.js') : null);

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function cleanText(value, maxLen = 200) {
    return String(value == null ? '' : value).trim().slice(0, maxLen);
  }

  function cleanBodyText(value, maxLen = MAX_BODY_LEN) {
    // 본문은 문단 줄바꿈을 보존하되 앞뒤 불필요한 공백만 정리한다.
    return String(value == null ? '' : value).replace(/\r\n/g, '\n').trim().slice(0, maxLen);
  }

  function localDateKey(date = new Date()) {
    const adapter = tripAdapter();
    if (adapter && typeof adapter.localDateKey === 'function') {
      try {
        const key = adapter.localDateKey(date);
        if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return key;
      } catch (_) {}
    }
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return localDateKey(new Date());
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function normalizeDateKey(raw) {
    const text = cleanText(raw, 20);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    return localDateKey(new Date());
  }

  function isSafeId(id) {
    return typeof id === 'string' && id.length > 0 && id.length <= 160 && !UNSAFE_ID_RE.test(id);
  }

  function makeEssayId() {
    if (typeof root.crypto?.randomUUID === 'function') {
      return `essay-${root.crypto.randomUUID()}`;
    }
    return `essay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function normalizeVisibility(raw) {
    const v = String(raw || '').trim();
    return Object.prototype.hasOwnProperty.call(VISIBILITY_MODES, v) ? v : 'private';
  }

  function normalizePhotos(rawPhotos) {
    if (!Array.isArray(rawPhotos)) return [];
    const out = [];
    for (const item of rawPhotos) {
      if (typeof item === 'string' && SAFE_PHOTO_RE.test(item)) {
        out.push(item);
        if (out.length >= MAX_PHOTOS) break;
      }
    }
    return out;
  }

  function normalizePlacementValue(raw) {
    if (raw === null || raw === undefined || raw === '' || raw === 'end') return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    const int = Math.trunc(n);
    if (int === -1) return -1;
    if (int >= 0 && int <= 999) return int;
    return null;
  }

  // 구버전 에세이(필드 없음)는 첫 장을 대표 사진(-1), 나머지를 본문 아래(null)로 두어 기존 화면과 동일하게 보인다.
  function normalizePhotoPlacements(rawPlacements, photoCount) {
    const count = Math.max(0, Number(photoCount) || 0);
    if (!count) return [];
    const hasCustom = Array.isArray(rawPlacements);
    return Array.from({ length: count }, (_, i) => hasCustom ? normalizePlacementValue(rawPlacements[i]) : (i === 0 ? -1 : null));
  }

  function normalizePhotoCaptions(rawCaptions, photoCount) {
    const count = Math.max(0, Number(photoCount) || 0);
    if (!count) return [];
    return Array.from({ length: count }, (_, i) => cleanText(Array.isArray(rawCaptions) ? rawCaptions[i] : '', MAX_CAPTION_LEN));
  }

  function splitParagraphs(body) {
    const text = cleanBodyText(body, MAX_BODY_LEN);
    if (!text) return [];
    return text.split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
  }

  function composeFlow(essay) {
    const item = essay && typeof essay === 'object' ? essay : {};
    const paragraphs = splitParagraphs(item.body);
    const photos = Array.isArray(item.photos) ? item.photos : [];
    const placements = normalizePhotoPlacements(item.photoPlacements, photos.length);
    const captions = normalizePhotoCaptions(item.photoCaptions, photos.length);
    const cover = [];
    const inlineByPara = new Map();
    const trailing = [];

    for (let i = 0; i < photos.length; i++) {
      const src = photos[i];
      if (typeof src !== 'string' || !SAFE_PHOTO_RE.test(src)) continue;
      const entry = { photoIndex: i, src, caption: captions[i] || '' };
      const slot = placements[i];
      if (slot === -1) cover.push(entry);
      else if (slot !== null && slot >= 0 && slot < paragraphs.length) {
        if (!inlineByPara.has(slot)) inlineByPara.set(slot, []);
        inlineByPara.get(slot).push({ ...entry, afterParagraph: slot });
      } else trailing.push(entry);
    }

    const items = [];
    for (let p = 0; p < paragraphs.length; p++) {
      items.push({ type: 'paragraph', index: p, text: paragraphs[p] });
      const attached = inlineByPara.get(p);
      if (attached) for (const photo of attached) items.push({ type: 'photo', ...photo });
    }

    return { paragraphs, cover, items, trailing };
  }

  function normalizeTags(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    const seen = new Set();
    const out = [];
    for (const item of rawTags) {
      const t = cleanText(item, 24).replace(/^#/, '');
      if (t && !seen.has(t)) {
        seen.add(t);
        out.push(t);
      }
    }
    return out;
  }

  function assertSafeObject(obj, label) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_KEYS.has(key)) throw new Error(`지원하지 않는 ${label} 필드입니다.`);
    }
  }

  function emptyState() {
    return {
      schemaVersion: 1,
      essays: [],
      updatedAt: ''
    };
  }

  function normalizeEssayState(raw) {
    if (raw == null) return emptyState();
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('에세이 데이터 형식을 확인해 주세요.');
    }
    assertSafeObject(raw, '에세이');
    if (raw.schemaVersion != null && raw.schemaVersion !== 1) {
      throw new Error('지원하지 않는 에세이 백업 버전입니다.');
    }

    const essays = [];
    const seenIds = new Set();
    const nowIso = new Date().toISOString();

    for (const item of Array.isArray(raw.essays) ? raw.essays : []) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      assertSafeObject(item, '에세이 항목');

      const title = cleanText(item.title, MAX_TITLE_LEN);
      const body = cleanBodyText(item.body, MAX_BODY_LEN);
      if (!title && !body) continue;

      const id = isSafeId(item.id) ? item.id : makeEssayId();
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const regionId = isSafeId(item.regionId) ? item.regionId : '';
      const visitId = isSafeId(item.visitId) ? item.visitId : '';
      const tripId = isSafeId(item.tripId) ? item.tripId : '';
      const photos = normalizePhotos(item.photos);

      essays.push({
        id,
        regionId,
        visitId,
        tripId,
        title: title || cleanText(body.split('\n')[0], MAX_TITLE_LEN) || '무제 여행 에세이',
        body,
        originalBody: cleanBodyText(item.originalBody, MAX_BODY_LEN),
        aiPolishedAt: cleanText(item.aiPolishedAt, 40),
        oneLine: cleanText(item.oneLine, MAX_ONE_LINE_LEN),
        photos,
        ...(Array.isArray(item.photoPlacements) ? { photoPlacements: normalizePhotoPlacements(item.photoPlacements, photos.length) } : {}),
        ...(Array.isArray(item.photoCaptions) ? { photoCaptions: normalizePhotoCaptions(item.photoCaptions, photos.length) } : {}),
        visibility: normalizeVisibility(item.visibility),
        tags: normalizeTags(item.tags),
        date: normalizeDateKey(item.date),
        isSample: Boolean(item.isSample),
        createdAt: cleanText(item.createdAt, 40) || nowIso,
        updatedAt: cleanText(item.updatedAt, 40) || nowIso
      });
    }

    return {
      schemaVersion: 1,
      essays,
      updatedAt: cleanText(raw.updatedAt, 40)
    };
  }

  function createEssay(state, input = {}) {
    const next = normalizeEssayState(state);
    assertSafeObject(input, '에세이 입력');
    const title = cleanText(input.title, MAX_TITLE_LEN);
    const body = cleanBodyText(input.body, MAX_BODY_LEN);
    if (!title && !body) {
      throw new Error('에세이 제목이나 본문을 입력해 주세요.');
    }
    const nowIso = new Date().toISOString();
    const firstLine = cleanText((body || '').split('\n').find(l => l.trim()) || '', MAX_ONE_LINE_LEN);
    const photos = normalizePhotos(input.photos);

    const essay = {
      id: isSafeId(input.id) ? input.id : makeEssayId(),
      regionId: isSafeId(input.regionId) ? input.regionId : '',
      visitId: isSafeId(input.visitId) ? input.visitId : '',
      tripId: isSafeId(input.tripId) ? input.tripId : '',
      title: title || cleanText(firstLine, 48) || '무제 여행 에세이',
      body,
      originalBody: cleanBodyText(input.originalBody, MAX_BODY_LEN),
      aiPolishedAt: cleanText(input.aiPolishedAt, 40),
      oneLine: cleanText(input.oneLine, MAX_ONE_LINE_LEN) || firstLine || title,
      photos,
      ...(photos.length > 0 || Array.isArray(input.photoPlacements) ? { photoPlacements: normalizePhotoPlacements(input.photoPlacements, photos.length) } : {}),
      ...(photos.length > 0 || Array.isArray(input.photoCaptions) ? { photoCaptions: normalizePhotoCaptions(input.photoCaptions, photos.length) } : {}),
      visibility: normalizeVisibility(input.visibility),
      tags: normalizeTags(input.tags),
      date: normalizeDateKey(input.date),
      isSample: Boolean(input.isSample),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    next.essays.push(essay);
    next.updatedAt = nowIso;
    return { state: next, essay: clone(essay) };
  }

  function updateEssay(state, essayId, patch = {}) {
    const next = normalizeEssayState(state);
    assertSafeObject(patch, '에세이 수정');
    const idx = next.essays.findIndex(e => e.id === essayId);
    if (idx < 0) throw new Error('수정할 에세이를 찾지 못했습니다.');

    const current = next.essays[idx];
    const title = Object.prototype.hasOwnProperty.call(patch, 'title') ? cleanText(patch.title, MAX_TITLE_LEN) : current.title;
    const body = Object.prototype.hasOwnProperty.call(patch, 'body') ? cleanBodyText(patch.body, MAX_BODY_LEN) : current.body;
    if (!title && !body) {
      throw new Error('에세이 제목이나 본문을 비워 둘 수 없습니다.');
    }

    const nowIso = new Date().toISOString();
    const nextPhotos = Object.prototype.hasOwnProperty.call(patch, 'photos') ? normalizePhotos(patch.photos) : current.photos;
    const rawPlacements = Object.prototype.hasOwnProperty.call(patch, 'photoPlacements') ? patch.photoPlacements : current.photoPlacements;
    const rawCaptions = Object.prototype.hasOwnProperty.call(patch, 'photoCaptions') ? patch.photoCaptions : current.photoCaptions;
    const updated = {
      ...current,
      regionId: Object.prototype.hasOwnProperty.call(patch, 'regionId') ? (isSafeId(patch.regionId) ? patch.regionId : '') : current.regionId,
      visitId: Object.prototype.hasOwnProperty.call(patch, 'visitId') ? (isSafeId(patch.visitId) ? patch.visitId : '') : current.visitId,
      tripId: Object.prototype.hasOwnProperty.call(patch, 'tripId') ? (isSafeId(patch.tripId) ? patch.tripId : '') : current.tripId,
      title: title || cleanText(body.split('\n')[0], 48) || current.title,
      body,
      originalBody: Object.prototype.hasOwnProperty.call(patch, 'originalBody') ? cleanBodyText(patch.originalBody, MAX_BODY_LEN) : current.originalBody,
      aiPolishedAt: Object.prototype.hasOwnProperty.call(patch, 'aiPolishedAt') ? cleanText(patch.aiPolishedAt, 40) : current.aiPolishedAt,
      oneLine: Object.prototype.hasOwnProperty.call(patch, 'oneLine') ? cleanText(patch.oneLine, MAX_ONE_LINE_LEN) : current.oneLine,
      photos: nextPhotos,
      ...(nextPhotos.length > 0 || Array.isArray(rawPlacements) ? { photoPlacements: normalizePhotoPlacements(rawPlacements, nextPhotos.length) } : {}),
      ...(nextPhotos.length > 0 || Array.isArray(rawCaptions) ? { photoCaptions: normalizePhotoCaptions(rawCaptions, nextPhotos.length) } : {}),
      visibility: Object.prototype.hasOwnProperty.call(patch, 'visibility') ? normalizeVisibility(patch.visibility) : current.visibility,
      tags: Object.prototype.hasOwnProperty.call(patch, 'tags') ? normalizeTags(patch.tags) : current.tags,
      date: Object.prototype.hasOwnProperty.call(patch, 'date') ? normalizeDateKey(patch.date) : current.date,
      updatedAt: nowIso
    };

    next.essays[idx] = updated;
    next.updatedAt = nowIso;
    return { state: next, essay: clone(updated) };
  }

  function setVisibility(state, essayId, visibility) {
    return updateEssay(state, essayId, { visibility: normalizeVisibility(visibility) });
  }

  function deleteEssay(state, essayId) {
    const next = normalizeEssayState(state);
    next.essays = next.essays.filter(e => e.id !== essayId);
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function buildDraftFromVisit(visit, region = null) {
    const v = visit && typeof visit === 'object' ? visit : {};
    const regionId = isSafeId(v.regionId) ? v.regionId : (isSafeId(region?.id) ? region.id : '');
    const regionName = cleanText(region?.name || v.regionName || '', 60);
    const spotName = cleanText(v.spotName || '', 80);
    const oneLine = cleanText(v.oneLine || '', MAX_ONE_LINE_LEN);
    const photos = typeof v.photo === 'string' && SAFE_PHOTO_RE.test(v.photo) ? [v.photo] : [];
    const tags = normalizeTags([...(region?.tags || []), ...(v.tags || [])]);
    const defaultTitle = spotName
      ? (regionName && !spotName.includes(regionName) ? `${regionName} · ${spotName}에서의 기억` : `${spotName}에서의 기억`)
      : (regionName
        ? `${regionName}에서의 기억`
        : (oneLine ? cleanText(oneLine, 40) : '여행지 에세이'));

    return {
      regionId,
      visitId: isSafeId(v.id) ? v.id : '',
      tripId: isSafeId(v.tripId) ? v.tripId : '',
      date: normalizeDateKey(v.date),
      title: defaultTitle,
      oneLine,
      body: oneLine,
      originalBody: '',
      photos,
      tags,
      visibility: 'private',
      sourceContext: {
        companion: cleanText(v.companion, 24),
        mood: cleanText(v.mood, 24),
        regionName,
        spotName,
        coords: v.coords && Number.isFinite(Number(v.coords.lat)) && Number.isFinite(Number(v.coords.lng))
          ? { lat: Number(v.coords.lat), lng: Number(v.coords.lng) }
          : null,
        pathLabel: cleanText(region?.pathLabel || regionName, 120),
        sourceOneLine: oneLine
      }
    };
  }

  function buildDraftFromJournal({ trip = null, day = null, text = '', photos = [], regionId = '', oneLine = '' } = {}) {
    let resolvedRegionId = isSafeId(regionId) ? regionId : '';
    const places = travelPlaces();
    if (!resolvedRegionId && places && typeof places.buildCatalog === 'function') {
      const cat = places.buildCatalog();
      const cityName = cleanText(day?.city || '', 60);
      if (cityName && typeof places.matchKoreaRegion === 'function') {
        const krHit = places.matchKoreaRegion(cityName, cat);
        if (krHit) resolvedRegionId = krHit.id;
      }
      if (!resolvedRegionId) {
        const targets = [day?.city, ...(Array.isArray(trip?.cities) ? trip.cities : []), ...(Array.isArray(trip?.countries) ? trip.countries : [])]
          .map(x => cleanText(x, 60).toLowerCase())
          .filter(Boolean);
        for (const q of targets) {
          const hit = cat.all.find(r => r.name.toLowerCase() === q)
            || cat.all.find(r => String(r.shortName || '').toLowerCase() === q)
            || cat.all.find(r => (r.aliases || []).some(a => a.toLowerCase() === q));
          if (hit) { resolvedRegionId = hit.id; break; }
        }
      }
    }

    const cleanBody = cleanBodyText(text, MAX_BODY_LEN);
    const firstNonEmpty = cleanText(oneLine, MAX_ONE_LINE_LEN) || cleanText(cleanBody.split('\n').find(l => l.trim()) || '', MAX_ONE_LINE_LEN);
    const titleBase = cleanText(day?.title || '', MAX_TITLE_LEN)
      || (day?.city ? `${cleanText(day.city, 40)}에서 남긴 기록` : '')
      || cleanText(trip?.title || '', MAX_TITLE_LEN)
      || '여행 에세이';

    return {
      regionId: resolvedRegionId,
      visitId: '',
      tripId: isSafeId(trip?.id) ? trip.id : '',
      date: normalizeDateKey(day?.date || trip?.startDate),
      title: titleBase,
      oneLine: firstNonEmpty,
      body: cleanBody,
      originalBody: '',
      photos: normalizePhotos(photos),
      tags: [],
      visibility: 'private',
      sourceContext: {
        companion: '',
        mood: '',
        regionName: cleanText(day?.city || (trip?.countries || [])[0] || '', 60),
        pathLabel: cleanText(day?.city || trip?.title || '', 120),
        sourceOneLine: '' // 옮긴 글이 본문에 그대로 있어 따로 보이지 않는다
      }
    };
  }

  // 메신저에 보낼 글. 제목, 날짜와 지역, 본문만 담는다. 태그와 보일 사람 표시는 넣지 않는다.
  function shareText(essay, { place = '' } = {}) {
    const [year, month, day] = normalizeDateKey(essay?.date).split('-').map(Number);
    const body = cleanBodyText(essay?.body) || cleanText(essay?.oneLine, MAX_ONE_LINE_LEN);
    return [[cleanText(essay?.title, MAX_TITLE_LEN), [`${year}년 ${month}월 ${day}일`, cleanText(place, 120)].filter(Boolean).join(' · ')].filter(Boolean).join('\n'), body].filter(Boolean).join('\n\n');
  }

  function compareNewest(a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''))
      || String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
  }

  // 띄어 쓴 낱말은 모두 맞아야 한다. 홈의 찾기(RecordSearch)와 같다.
  function listEssays(state, { visibility = 'all', regionId = '', query = '', includeSample = false } = {}) {
    const norm = normalizeEssayState(state);
    const words = cleanText(query, 80).toLowerCase().split(/\s+/).filter(Boolean);
    const list = norm.essays.filter(e => {
      if (!includeSample && e.isSample === true) return false;
      if (visibility !== 'all' && e.visibility !== visibility) return false;
      if (regionId && e.regionId !== regionId) return false;
      if (words.length) {
        const hay = `${e.title}\n${e.oneLine}\n${e.body}\n${(e.tags || []).join(' ')}`.toLowerCase();
        if (!words.every(word => hay.includes(word))) return false;
      }
      return true;
    });
    return list.sort(compareNewest).map(clone);
  }

  function getEssaysByRegion(state, regionId) {
    if (!regionId) return [];
    return listEssays(state, { regionId, includeSample: false });
  }

  function findEssayByVisitId(state, visitId) {
    if (!visitId) return null;
    const norm = normalizeEssayState(state);
    const found = norm.essays.find(e => e.isSample !== true && e.visitId === visitId);
    return found ? clone(found) : null;
  }

  function summarizeEssays(state) {
    const norm = normalizeEssayState(state);
    let total = 0;
    let privateCount = 0;
    let linkCount = 0;
    let publicCount = 0;
    let sampleExcludedCount = 0;
    let photoCount = 0;
    const regionIds = new Set();

    for (const e of norm.essays) {
      if (e.isSample === true) {
        sampleExcludedCount += 1;
        continue;
      }
      total += 1;
      if (e.visibility === 'link') linkCount += 1;
      else if (e.visibility === 'public') publicCount += 1;
      else privateCount += 1;
      photoCount += (e.photos || []).length;
      if (e.regionId) regionIds.add(e.regionId);
    }

    return {
      total,
      privateCount,
      linkCount,
      publicCount,
      sampleExcludedCount,
      regionsWithEssays: regionIds.size,
      photoCount,
      basisLabel: '예시 제외 · 독립 에세이 기준'
    };
  }

  function buildAiEssayPrompt({
    regionName = '',
    pathLabel = '',
    date = '',
    oneLine = '',
    companion = '',
    mood = '',
    tags = [],
    currentBody = '',
    mode = 'expand'
  } = {}) {
    const metaLines = [
      regionName || pathLabel ? `- 지역: ${pathLabel || regionName}` : '',
      date ? `- 날짜: ${date}` : '',
      companion ? `- 동행: ${companion}` : '',
      mood ? `- 당시 기분: ${mood}` : '',
      Array.isArray(tags) && tags.length ? `- 지역 성격: ${tags.join(', ')}` : '',
      oneLine ? `- 남긴 한 줄: ${oneLine}` : '',
      currentBody ? `- 작성 중인 본문:\n${currentBody}` : ''
    ].filter(Boolean).join('\n');

    if (mode === 'polish') {
      return `당신은 여행 취향 아카이브의 한국어 에세이 편집자입니다.
제공된 원문에 없는 방문 장소, 인물, 사건, 감정, 금액, 날씨를 새로 지어내지 마세요.
원문의 사실과 말투, 고유한 느낌을 살려 자연스러운 1인칭 한국어 여행 에세이로 다듬어 주세요. 제목과 해설 없이 본문만 출력하세요.

[작성 정보 및 원문]
${metaLines}`;
    }

    return `당신은 여행 취향 아카이브의 한국어 에세이 편집자입니다.
아래 방문 한 줄과 메모에 들어 있는 사실과 인상만 바탕으로, 차분한 1인칭 한국어 에세이 2~3문단 초안을 써 주세요.
메모에 없는 장소 이름, 음식, 동행자 대화, 사건, 금액, 날씨를 절대로 지어내지 마세요. 제목과 부가 설명 없이 에세이 본문만 출력하세요.

[방문 메모]
${metaLines}`;
  }

  function buildLocalDraftProposal({
    regionName = '',
    pathLabel = '',
    date = '',
    oneLine = '',
    companion = '',
    mood = '',
    tags = [],
    currentBody = '',
    mode = 'expand'
  } = {}) {
    const cleanCurrent = cleanBodyText(currentBody, MAX_BODY_LEN);
    const cleanLine = cleanText(oneLine, MAX_ONE_LINE_LEN);
    if (mode === 'polish' && cleanCurrent) {
      return cleanCurrent
        .split(/\n{2,}/)
        .map(para => para.split('\n').map(l => l.trim()).filter(Boolean).join(' '))
        .filter(Boolean)
        .join('\n\n');
    }

    const headParts = [];
    if (date) headParts.push(date);
    if (pathLabel || regionName) headParts.push(pathLabel || regionName);
    const header = headParts.length ? `[${headParts.join(' · ')}]` : '';

    // 기록에서 옮긴 본문에는 한 줄이 이미 들어 있다. 되풀이하지 않는다.
    const core = cleanCurrent && cleanLine && !cleanCurrent.includes(cleanLine)
      ? `${cleanLine}\n\n${cleanCurrent}`
      : (cleanCurrent || cleanLine || `${regionName || '그곳'}에 머물렀던 시간을 기록으로 남긴다.`);

    const contextBits = [];
    if (companion) contextBits.push(`동행: ${companion}`);
    if (mood) contextBits.push(`기분: ${mood}`);
    if (Array.isArray(tags) && tags.length) contextBits.push(`분위기: ${tags.map(t => `#${t}`).join(' ')}`);

    return [header, core, contextBits.join(' · ')].filter(Boolean).join('\n\n');
  }

  function resolvePlaceLookup(regionId, { region = null, sido = null, sigungu = null, catalog = null, mapData = null } = {}) {
    const md = mapData || koreaMapData();
    const places = travelPlaces();
    let cat = catalog;
    if (!cat && places && typeof places.buildCatalog === 'function') {
      cat = places.buildCatalog();
    }
    const resolvedRegion = region || (regionId && cat?.byId?.get(regionId)) || null;
    let resolvedSigungu = sigungu;
    if (!resolvedSigungu && md && regionId) {
      resolvedSigungu = (md.sigungus || []).find(g => g.id === regionId) || null;
    }
    let resolvedSido = sido;
    if (!resolvedSido && md) {
      const sidoKey = resolvedSigungu?.sidoId || resolvedRegion?.sidoId || (String(regionId || '').startsWith('kr-') ? String(regionId).slice(0, 5) : '');
      if (sidoKey) resolvedSido = (md.sidos || []).find(s => s.id === sidoKey) || null;
    }
    return { mapData: md, region: resolvedRegion, sigungu: resolvedSigungu, sido: resolvedSido };
  }

  function extractPostcardData(essay, options = {}) {
    const item = essay && typeof essay === 'object' ? essay : {};
    const appUrl = cleanText(options.appUrl || APP_SHARE_URL, 160) || APP_SHARE_URL;
    const regionId = cleanText(item.regionId || '', 160);
    const { mapData: md, region, sigungu, sido } = resolvePlaceLookup(regionId, options);

    const vis = VISIBILITY_MODES[normalizeVisibility(item.visibility)];
    const firstPhoto = Array.isArray(item.photos) && typeof item.photos[0] === 'string' && SAFE_PHOTO_RE.test(item.photos[0])
      ? item.photos[0]
      : '';

    let map = {
      kind: 'overseas',
      viewBox: '',
      bgPaths: [],
      highlightPath: '',
      allHighlight: false,
      sidoName: '',
      regionLabel: region?.pathLabel || region?.name || '어딘가의 기억',
      countryCode: region?.countryCode || '',
      countryName: region?.countryName || '',
      coords: region?.coords || null
    };

    if (sigungu && md) {
      const parentSido = sido || (md.sidos || []).find(s => s.id === sigungu.sidoId);
      const siblings = (md.sigungus || []).filter(g => g.sidoId === sigungu.sidoId);
      map = {
        kind: 'domestic',
        scope: 'sigungu',
        viewBox: parentSido?.viewBox || '0 0 800 700',
        bgPaths: siblings.map(g => ({ id: g.id, name: g.name, path: mapPathOf(g.id), isTarget: g.id === sigungu.id })),
        highlightPath: mapPathOf(sigungu.id),
        allHighlight: false,
        sidoName: parentSido?.name || sigungu.sidoName || '',
        regionLabel: `${parentSido?.shortName || sigungu.sidoShortName || ''} · ${sigungu.name}`.replace(/^\s*·\s*/, '')
      };
    } else if (sido && md) {
      map = {
        kind: 'domestic',
        scope: 'sido',
        viewBox: md.meta?.nationalViewBox || '0 0 800 759',
        bgPaths: (md.sidos || []).map(s => ({ id: s.id, name: s.shortName, path: mapPathOf(s.id), isTarget: s.id === sido.id })),
        highlightPath: mapPathOf(sido.id),
        allHighlight: false,
        sidoName: sido.name,
        regionLabel: region?.isCustom ? `${sido.shortName} · ${region.name}` : sido.name
      };
    } else if ((region?.countryCode === 'KR' || regionId === 'country:KR') && md) {
      map = {
        kind: 'domestic',
        scope: 'national',
        viewBox: md.meta?.nationalViewBox || '0 0 800 759',
        bgPaths: (md.sidos || []).map(s => ({ id: s.id, name: s.shortName, path: mapPathOf(s.id), isTarget: true })),
        highlightPath: '',
        allHighlight: true,
        sidoName: '대한민국',
        regionLabel: region?.isCustom ? `대한민국 · ${region.name}` : '대한민국'
      };
    }

    return {
      essayId: item.id || '',
      regionId,
      title: cleanText(item.title, MAX_TITLE_LEN) || '무제 여행 에세이',
      oneLine: cleanText(item.oneLine, MAX_ONE_LINE_LEN)
        || cleanText(cleanBodyText(item.body, 200).split('\n').find(l => l.trim()) || '', MAX_ONE_LINE_LEN)
        || cleanText(item.title, MAX_ONE_LINE_LEN),
      date: normalizeDateKey(item.date),
      flag: region?.flag || (map.kind === 'domestic' ? '🇰🇷' : '🌎'),
      regionName: region?.name || map.regionLabel,
      pathLabel: region?.pathLabel || map.regionLabel,
      photo: firstPhoto,
      tags: normalizeTags([...(item.tags || []), ...(region?.tags || [])]).slice(0, 4),
      visibility: vis.id,
      visibilityBadge: `${vis.icon} ${vis.label}`,
      isSample: Boolean(item.isSample),
      appUrl,
      map
    };
  }

  const api = Object.freeze({
    APP_SHARE_URL,
    VISIBILITY_NOTE,
    MAX_PHOTOS,
    MAX_CAPTION_LEN,
    MAX_TITLE_LEN,
    MAX_ONE_LINE_LEN,
    MAX_BODY_LEN,
    VISIBILITY_MODES,
    VISIBILITY_LIST,
    SAMPLE_PREVIEW_ESSAYS,
    emptyState,
    normalizeEssayState,
    normalizePhotoPlacements,
    normalizePhotoCaptions,
    splitParagraphs,
    composeFlow,
    createEssay,
    updateEssay,
    setVisibility,
    deleteEssay,
    buildDraftFromVisit,
    buildDraftFromJournal,
    shareText,
    listEssays,
    getEssaysByRegion,
    findEssayByVisitId,
    summarizeEssays,
    buildAiEssayPrompt,
    buildLocalDraftProposal,
    extractPostcardData,
    localDateKey,
    normalizeVisibility
  });

  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.TravelEssays = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
