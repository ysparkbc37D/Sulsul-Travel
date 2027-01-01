/* 확장 4단계 공개 라운지·중력맵·공개 동의 페이로드·중력 겹침 순수 도메인 (v3.1.1, SulsulTravel.TravelLounge).
 * - 비공개 일기·지출·커스텀 장소(집 근처 보호)·좌표·사진은 공개 페이로드에 절대 넣지 않는다.
 * - visibility === 'public'이며 isSample !== true인 에세이만 공개 엽서로 변환할 수 있다.
 * - 서버 미연결 상태에서도 예시 라운지 미리보기([예시] 표기, 실제 집계 제외)로 궤도와 엽서를 체험할 수 있다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};

  const REACTION_KINDS = Object.freeze([
    Object.freeze({ id: 'heart', label: '공감', icon: 'heart' }),
    Object.freeze({ id: 'revisit', label: '가고 싶다', icon: 'repeat' }),
    Object.freeze({ id: 'bookmark', label: '담아두기', icon: 'star' })
  ]);

  const MAP_SIZE = 360;
  const MAP_CENTER = MAP_SIZE / 2;
  const MAP_RINGS = Object.freeze([
    Object.freeze({ id: 'inner', r: 72, label: '가장 많이 모인 곳' }),
    Object.freeze({ id: 'middle', r: 112, label: '자주 찾는 곳' }),
    Object.freeze({ id: 'outer', r: 148, label: '떠오르는 곳' })
  ]);
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const REGION_ID_RE = /^[a-zA-Z0-9가-힣:_-]{2,80}$/;
  const UNSAFE_HTML_RE = /<\s*\/?\s*(script|style|iframe|img|svg|object|embed|link|meta|base|form|input|button)\b|\bon[a-z]+\s*=/i;

  const SAMPLE_LOUNGE_DATA = Object.freeze({
    planets: Object.freeze([
      Object.freeze({ region_id: 'kr-32-01', region_name: '[예시] 강릉시', path_label: '대한민국 · 강원특별자치도 · 강릉시', flag: '🇰🇷', is_domestic: true, traveler_count: 14, visit_sum: 21, revisit_count: 9, recommend_count: 10, wishlist_count: 5, essay_count: 6, top_tags: Object.freeze(['바다', '카페']), mass: 142, isSample: true }),
      Object.freeze({ region_id: 'kr-39-02', region_name: '[예시] 제주시', path_label: '대한민국 · 제주특별자치도 · 제주시', flag: '🇰🇷', is_domestic: true, traveler_count: 12, visit_sum: 18, revisit_count: 8, recommend_count: 7, wishlist_count: 6, essay_count: 5, top_tags: Object.freeze(['섬', '바다']), mass: 121, isSample: true }),
      Object.freeze({ region_id: 'city:JP:교토', region_name: '[예시] 교토', path_label: '일본 · 교토', flag: '🇯🇵', is_domestic: false, traveler_count: 9, visit_sum: 11, revisit_count: 6, recommend_count: 6, wishlist_count: 4, essay_count: 4, top_tags: Object.freeze(['역사', '음식']), mass: 88, isSample: true }),
      Object.freeze({ region_id: 'kr-37-17', region_name: '[예시] 울릉군', path_label: '대한민국 · 경상북도 · 울릉군', flag: '🇰🇷', is_domestic: true, traveler_count: 5, visit_sum: 3, revisit_count: 2, recommend_count: 2, wishlist_count: 8, essay_count: 2, top_tags: Object.freeze(['섬', '자연']), mass: 44, isSample: true }),
      Object.freeze({ region_id: 'city:JP:하코네', region_name: '[예시] 하코네', path_label: '일본 · 하코네', flag: '🇯🇵', is_domestic: false, traveler_count: 4, visit_sum: 2, revisit_count: 2, recommend_count: 2, wishlist_count: 6, essay_count: 1, top_tags: Object.freeze(['온천', '산']), mass: 34, isSample: true })
    ]),
    detailsByRegion: Object.freeze({
      'kr-32-01': Object.freeze({
        essays: Object.freeze([
          Object.freeze({ id: 'sample-pub-1', client_essay_id: 'sample-pub-1', author_name: '[예시] 새벽산책자', region_id: 'kr-32-01', region_name: '[예시] 강릉시', flag: '🇰🇷', title: '[예시] 안목의 이른 파도', one_line: '[예시] 커피 식기 전에 바다부터 걸었던 아침', excerpt: '[예시] 사람들이 나오기 전 수평선 쪽으로 천천히 걸으니 바람 소리가 먼저 반겨 주었다.', tags: Object.freeze(['바다', '카페']), essay_date: '2026-10-12', reaction_count: 8, my_reactions: Object.freeze([]), isSample: true }),
          Object.freeze({ id: 'sample-pub-2', client_essay_id: 'sample-pub-2', author_name: '[예시] 동해기록', region_id: 'kr-32-01', region_name: '[예시] 강릉시', flag: '🇰🇷', title: '[예시] 소나무 숲과 호수', one_line: '[예시] 일정 없는 반나절이 가장 오래 남았다', excerpt: '[예시] 경포 둘레길 벤치에서 책을 덮고 햇볕만 쬈다.', tags: Object.freeze(['바다', '힐링']), essay_date: '2026-09-03', reaction_count: 5, my_reactions: Object.freeze([]), isSample: true })
        ]),
        travelers: Object.freeze([
          Object.freeze({ user_id: 'sample-u1', display_name: '[예시] 새벽산책자', taste_line: '[예시] 바다와 카페에 끌리는 여행자', visited: true, revisit: true, wishlisted: false, overlap_count: 3 }),
          Object.freeze({ user_id: 'sample-u2', display_name: '[예시] 동해기록', taste_line: '[예시] 가을에 혼자 떠나는 사람', visited: true, revisit: false, wishlisted: true, overlap_count: 2 })
        ])
      }),
      'kr-39-02': Object.freeze({
        essays: Object.freeze([
          Object.freeze({ id: 'sample-pub-3', client_essay_id: 'sample-pub-3', author_name: '[예시] 돌담여행', region_id: 'kr-39-02', region_name: '[예시] 제주시', flag: '🇰🇷', title: '[예시] 애월의 붉은 방파제', one_line: '[예시] 노을이 내려앉을 때까지 자리를 못 떴다', excerpt: '[예시] 해가 물에 닿는 마지막 5분을 바라보며 다음 계절의 제주를 미리 찜해 두었다.', tags: Object.freeze(['섬', '바다']), essay_date: '2026-11-05', reaction_count: 11, my_reactions: Object.freeze([]), isSample: true })
        ]),
        travelers: Object.freeze([
          Object.freeze({ user_id: 'sample-u3', display_name: '[예시] 돌담여행', taste_line: '[예시] 섬과 온천에 끌리는 사람', visited: true, revisit: true, wishlisted: false, overlap_count: 4 })
        ])
      }),
      'city:JP:교토': Object.freeze({
        essays: Object.freeze([
          Object.freeze({ id: 'sample-pub-4', client_essay_id: 'sample-pub-4', author_name: '[예시] 골목걷기', region_id: 'city:JP:교토', region_name: '[예시] 교토', flag: '🇯🇵', title: '[예시] 해 질 녘 카모가와', one_line: '[예시] 강가 징검다리에서 멈춘 저녁', excerpt: '[예시] 버스를 타지 않고 한 정거장을 걸었더니 전혀 다른 풍경이 열렸다.', tags: Object.freeze(['역사', '음식']), essay_date: '2026-04-18', reaction_count: 6, my_reactions: Object.freeze([]), isSample: true })
        ]),
        travelers: Object.freeze([
          Object.freeze({ user_id: 'sample-u2', display_name: '[예시] 동해기록', taste_line: '[예시] 가을에 혼자 떠나는 사람', visited: true, revisit: true, wishlisted: false, overlap_count: 2 })
        ])
      })
    }),
    totalPublicProfiles: 0
  });

  function hashString(input) {
    const str = String(input || '');
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function cleanText(value, maxLen) {
    return String(value == null ? '' : value).replace(/\r\n/g, '\n').trim().slice(0, maxLen);
  }

  function assertNoHtml(value, label = '입력') {
    const text = String(value == null ? '' : value);
    if (UNSAFE_HTML_RE.test(text)) {
      throw new Error(`${label}에 허용되지 않는 HTML이 포함되어 있습니다.`);
    }
    return text;
  }

  function buildPublicProfilePayload({ displayName = '', tasteLine = '', isPublic = false } = {}) {
    const name = cleanText(assertNoHtml(displayName, '닉네임'), 24);
    if (!name) throw new Error('공개 닉네임을 1자 이상 입력해 주세요.');
    const taste = cleanText(assertNoHtml(tasteLine, '취향 한 줄'), 120);
    return { displayName: name, tasteLine: taste, isPublic: Boolean(isPublic) };
  }

  // 비공개·예시·커스텀(집 근처 보호) 지역과 좌표·한 줄·사진·여행ID를 전면 제외한다.
  function buildPublicSignalsPayload(timeline, { includeVisited = true, includeWishlist = true, limit = 100 } = {}) {
    if (!timeline || !(timeline.regionStates instanceof Map)) return [];
    const out = [];
    for (const [regionId, entry] of timeline.regionStates.entries()) {
      if (!entry || !REGION_ID_RE.test(String(regionId || ''))) continue;
      const region = entry.region || timeline.catalog?.byId?.get?.(regionId) || null;
      if (!region || region.isSample === true || region.isCustom === true) continue;

      const visited = Boolean(includeVisited && entry.visited);
      const wishlisted = Boolean(includeWishlist && entry.wishlisted);
      const revisit = Boolean(includeVisited && entry.revisit);
      const recommend = Boolean(includeVisited && entry.recommend);
      if (!visited && !wishlisted && !revisit && !recommend) continue;

      const regionName = cleanText(assertNoHtml(region.name || regionId, '지역 이름'), 60);
      if (!regionName) continue;

      const isDomestic = region.countryCode === 'KR' || /^kr-/i.test(String(regionId));
      const tags = (Array.isArray(entry.tags) ? entry.tags : (region.tags || []))
        .map(tag => cleanText(assertNoHtml(tag, '태그'), 20))
        .filter(Boolean)
        .slice(0, 6);

      out.push({
        regionId: String(regionId),
        regionName,
        pathLabel: cleanText(assertNoHtml(region.pathLabel || regionName, '지역 경로'), 120),
        flag: String(region.flag || '').slice(0, 12),
        isDomestic,
        tags,
        visited,
        visitCount: visited ? Math.min(99, Math.max(0, Number(entry.visitCount) || 0)) : 0,
        revisit,
        recommend,
        wishlisted,
        wishlistReason: wishlisted ? cleanText(assertNoHtml(entry.wishlistReason || '', '찜 이유'), 80) : ''
      });
      if (out.length >= Math.min(100, Math.max(1, Number(limit) || 100))) break;
    }
    return out;
  }

  // 오직 공개용(visibility === 'public')이며 예시가 아닌 에세이만 라운지 엽서로 변환한다.
  function buildPublicEssayPayload(essay, region = null) {
    if (!essay || typeof essay !== 'object') throw new Error('게시할 에세이를 찾지 못했습니다.');
    if (essay.isSample === true) throw new Error('예시 에세이는 라운지에 올릴 수 없습니다.');
    if (essay.visibility !== 'public') throw new Error('공개용으로 표시된 에세이만 라운지에 올릴 수 있습니다.');
    if (!REGION_ID_RE.test(String(essay.regionId || ''))) {
      throw new Error('라운지 엽서는 지역이 연결된 에세이만 올릴 수 있습니다.');
    }

    const clientEssayId = String(essay.id || '').trim();
    if (!/^[a-zA-Z0-9:_-]{2,120}$/.test(clientEssayId)) throw new Error('에세이 식별자를 확인해 주세요.');

    const title = cleanText(assertNoHtml(essay.title || '', '제목'), 120);
    const oneLine = cleanText(assertNoHtml(essay.oneLine || '', '한 줄'), 200);
    const excerpt = cleanText(assertNoHtml(essay.body || '', '본문'), 1200);
    if (!title || !excerpt) throw new Error('제목과 본문이 있는 에세이만 게시할 수 있습니다.');

    const rawDate = String(essay.date || '').trim();
    const essayDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
    const tags = (Array.isArray(essay.tags) ? essay.tags : [])
      .map(tag => cleanText(assertNoHtml(tag, '태그'), 20))
      .filter(Boolean)
      .slice(0, 6);

    return {
      clientEssayId,
      regionId: String(essay.regionId),
      regionName: cleanText(assertNoHtml(region?.name || essay.regionId, '지역 이름'), 60),
      flag: String(region?.flag || '').slice(0, 12),
      title,
      oneLine,
      excerpt,
      tags,
      essayDate
    };
  }

  function formatReasonLine(row) {
    if (row.isSample) {
      return `[예시] 여행자 ${Number(row.traveler_count || 0)}명 · 공개 에세이 ${Number(row.essay_count || 0)}편 · 또 가고 싶음 ${Number(row.revisit_count || 0)}`;
    }
    const parts = [];
    if (row.traveler_count > 0) parts.push(`여행자 ${Number(row.traveler_count)}명`);
    if (row.essay_count > 0) parts.push(`공개 에세이 ${Number(row.essay_count)}편`);
    if (row.revisit_count > 0) parts.push(`또 가고 싶음 ${Number(row.revisit_count)}`);
    if (!parts.length && row.wishlist_count > 0) parts.push(`찜 ${Number(row.wishlist_count)}`);
    return parts.join(' · ') || '라운지 행성';
  }

  function formatOverlapLine(count) {
    const n = Math.max(0, Math.trunc(Number(count) || 0));
    return n > 0 ? `끌리는 곳 ${n}곳 겹쳐요` : '아직 겹치는 곳이 없어요';
  }

  function shortNameOf(name) {
    const clean = String(name || '').replace(/^\[예시\]\s*/, '').trim();
    return clean.length <= 5 ? clean : `${clean.slice(0, 4)}…`;
  }

  function layoutLoungePlanets(items) {
    if (!items.length) return [];
    const maxScore = Math.max(...items.map(item => item.score), 1);
    const minScore = Math.min(...items.map(item => item.score), maxScore);
    const spread = Math.max(maxScore - minScore, 1);

    const nodes = items.map((item, idx) => {
      const ratio = maxScore === minScore ? (idx === 0 ? 1 : Math.max(0.25, 1 - idx * 0.14)) : (item.score - minScore) / spread;
      const radius = Math.round(17 + ratio * 13);
      const orbitRadius = Math.round(148 - ratio * 82);
      const jitter = ((hashString(item.regionId) % 100) / 100 - 0.5) * 0.35;
      const angle = -Math.PI / 2 + idx * GOLDEN_ANGLE + jitter;
      return {
        ...item,
        shortName: shortNameOf(item.name),
        radius,
        orbitRadius,
        ring: ratio >= 0.66 ? 'inner' : ratio >= 0.33 ? 'middle' : 'outer',
        x: MAP_CENTER + Math.cos(angle) * orbitRadius,
        y: MAP_CENTER + Math.sin(angle) * orbitRadius
      };
    });

    for (let step = 0; step < 36; step++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          let dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
          const need = a.radius + b.radius + 14;
          if (dist < need) {
            if (dist < 0.01) { dx = 1; dy = 0; dist = 1; }
            const push = (need - dist) * 0.5;
            a.x -= (dx / dist) * push; a.y -= (dy / dist) * push;
            b.x += (dx / dist) * push; b.y += (dy / dist) * push;
          }
        }
      }
      for (const node of nodes) {
        const dx = node.x - MAP_CENTER, dy = node.y - MAP_CENTER;
        const dist = Math.hypot(dx, dy) || 1;
        const pulled = dist + (node.orbitRadius - dist) * 0.14;
        const clamped = Math.min(Math.max(pulled, 56 + node.radius * 0.45), MAP_CENTER - node.radius - 24);
        node.x = MAP_CENTER + (dx / dist) * clamped;
        node.y = MAP_CENTER + (dy / dist) * clamped;
      }
    }

    return nodes.map(node => ({ ...node, x: Math.round(node.x * 10) / 10, y: Math.round(node.y * 10) / 10 }));
  }

  // 서버 집계(또는 예시 미리보기)를 GravityMapUI와 동일한 행성·궤도 모델로 변환한다.
  function buildLoungeGravityModel(rawPlanets = [], { scope = 'all', limit = 14, isSamplePreview = false, totalPublicProfiles = 0 } = {}) {
    const validScope = ['all', 'domestic', 'overseas', 'wishlist'].includes(scope) ? scope : 'all';
    const normalized = (Array.isArray(rawPlanets) ? rawPlanets : [])
      .filter(row => row && typeof row === 'object' && REGION_ID_RE.test(String(row.region_id || '')))
      .map(row => {
        const isDomestic = Boolean(row.is_domestic ?? /^kr-/i.test(String(row.region_id)));
        const essayCount = Math.max(0, Number(row.essay_count) || 0);
        const revisitCount = Math.max(0, Number(row.revisit_count) || 0);
        const wishlistCount = Math.max(0, Number(row.wishlist_count) || 0);
        const travelerCount = Math.max(0, Number(row.traveler_count) || 0);
        const visitSum = Math.max(0, Number(row.visit_sum) || 0);
        const score = Math.max(1, Number(row.mass) || (visitSum * 2 + revisitCount * 4 + essayCount * 4 + wishlistCount * 2));
        const isSample = Boolean(isSamplePreview || row.isSample);
        return {
          regionId: String(row.region_id),
          name: String(row.region_name || row.region_id),
          pathLabel: String(row.path_label || row.region_name || row.region_id),
          flag: String(row.flag || ''),
          isDomestic,
          visited: visitSum > 0 || travelerCount > 0,
          wishlisted: wishlistCount > 0,
          revisit: revisitCount > 0,
          recommend: Number(row.recommend_count) > 0,
          visitCount: travelerCount,
          essayCount,
          wishlistCount,
          travelerCount,
          tags: Array.isArray(row.top_tags) ? row.top_tags.slice(0, 4) : [],
          score,
          tone: (essayCount > 0 || revisitCount > 0) ? 'strong' : (visitSum === 0 && wishlistCount > 0) ? 'wishlist' : 'visited',
          reasonLine: formatReasonLine({ ...row, traveler_count: travelerCount, essay_count: essayCount, revisit_count: revisitCount, wishlist_count: wishlistCount, isSample }),
          isSample
        };
      })
      .sort((a, b) => (b.score - a.score) || (b.essayCount - a.essayCount) || a.name.localeCompare(b.name, 'ko'));

    const counts = {
      all: isSamplePreview ? 0 : normalized.length,
      domestic: isSamplePreview ? 0 : normalized.filter(item => item.isDomestic).length,
      overseas: isSamplePreview ? 0 : normalized.filter(item => !item.isDomestic).length,
      wishlist: isSamplePreview ? 0 : normalized.filter(item => item.wishlisted).length
    };

    const filtered = normalized.filter(item => {
      if (validScope === 'domestic') return item.isDomestic;
      if (validScope === 'overseas') return !item.isDomestic;
      if (validScope === 'wishlist') return item.wishlisted;
      return true;
    });

    const safeLimit = Math.max(1, Math.min(24, Number(limit) || 14));
    const shownItems = filtered.slice(0, safeLimit);
    const overflow = filtered.slice(safeLimit);
    const planets = layoutLoungePlanets(shownItems);

    return {
      mode: 'lounge',
      scope: validScope,
      size: MAP_SIZE,
      isSamplePreview: Boolean(isSamplePreview),
      center: { x: MAP_CENTER, y: MAP_CENTER, label: '라운지', sub: isSamplePreview ? '예시 보기' : `여행자 ${Number(totalPublicProfiles || 0)}명` },
      rings: MAP_RINGS,
      counts: { ...counts, shown: planets.length, hidden: overflow.length },
      planets,
      overflow,
      allRanked: filtered,
      tasteProfile: null,
      basisLabel: isSamplePreview
        ? '예시 라운지 미리보기 · 실제 집계·서버 전송 0건'
        : '공개 동의한 여행자 기록만 집계 · 비공개 일기·좌표 제외'
    };
  }

  const api = Object.freeze({
    REACTION_KINDS,
    MAP_SIZE,
    MAP_RINGS,
    SAMPLE_LOUNGE_DATA,
    assertNoHtml,
    buildPublicProfilePayload,
    buildPublicSignalsPayload,
    buildPublicEssayPayload,
    buildLoungeGravityModel,
    formatOverlapLine
  });

  T.TravelLounge = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
