/* 여행 끌림 신호 · 취향 프로필 한 줄 · 오늘의 끌림 추천 순수 도메인 (v3.0.8, 확장 3단계, SulsulTravel.TravelGravity).
 * - 지역별 끌림 점수 = 방문 횟수 + 또 가고 싶다 + 추천한다 + 찜 + 에세이 수의 가중합(상수 WEIGHTS로 분리).
 * - 화면에는 숫자 점수 대신 사람이 읽는 '이유 한 줄'을 보여 준다.
 * - 여행 취향 프로필 한 줄은 종류 태그 · 계절 · 동행 패턴에서 도출한다.
 * - 오늘의 끌림은 같은 날 같은 상태에서 몇 번 열어도 동일한 추천을 돌려준다(날짜 기반 결정적 해시).
 * - 예시 데이터(isSample: true)는 모든 집계와 추천에서 제외한다.
 * - 브라우저(classic script IIFE)와 Node 단위 테스트(CommonJS module.exports) 모두에서 동작한다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};
  const travelPlaces = () => root.SulsulTravel?.TravelPlaces || (typeof require === 'function' ? require('./travel-places.js') : null);

  // 지역별 끌림 점수 가중치 상수(화면 노출용이 아니라 순위 계산용).
  const WEIGHTS = Object.freeze({
    visitBase: 2,
    visitMax: 4,
    revisit: 4,
    recommend: 3,
    wishlist: 3,
    essayEach: 3,
    essayMax: 3
  });

  const SEASON_BY_MONTH = Object.freeze({
    3: '봄', 4: '봄', 5: '봄',
    6: '여름', 7: '여름', 8: '여름',
    9: '가을', 10: '가을', 11: '가을',
    12: '겨울', 1: '겨울', 2: '겨울'
  });

  const COMPANION_PHRASE = Object.freeze({
    혼자: '혼자',
    연인: '연인과',
    가족: '가족과',
    친구: '친구와',
    동료: '동료와',
    기타: '소중한 사람과'
  });

  function hasBatchim(word) {
    const text = String(word || '').trim();
    if (!text) return false;
    const code = text.charCodeAt(text.length - 1);
    if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 !== 0;
    return false;
  }

  const josaWa = word => hasBatchim(word) ? '과' : '와';

  function hashString(input) {
    const str = String(input || '');
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function countRealEssaysByRegion(essayState) {
    const counts = new Map();
    const essays = Array.isArray(essayState?.essays) ? essayState.essays : [];
    for (const essay of essays) {
      if (!essay || essay.isSample === true || !essay.regionId) continue;
      counts.set(essay.regionId, (counts.get(essay.regionId) || 0) + 1);
    }
    return counts;
  }

  function buildReasonLine({ visitCount = 0, revisit = false, recommend = false, wishlisted = false, wishlistReason = '', essayCount = 0 } = {}) {
    const visits = Math.max(0, Number(visitCount) || 0);
    const essays = Math.max(0, Number(essayCount) || 0);
    const reason = String(wishlistReason || '').trim();

    if (visits >= 2 && revisit && essays > 0) {
      return `${visits}번 다녀오고 에세이 ${essays}편을 남긴, 또 가고 싶은 곳`;
    }
    if (visits === 0 && wishlisted) {
      if (reason) return `찜 · ${reason}`;
      if (essays > 0) return `마음에 담아 둔 찜 지역 · 에세이 ${essays}편`;
      return '마음에 담아 둔 찜 지역';
    }

    const parts = [];
    if (visits >= 2) parts.push(`${visits}번 다녀온 곳`);
    else if (visits === 1) parts.push('다녀온 곳');

    if (revisit && recommend) parts.push('또 가고 싶고 추천한 곳');
    else if (revisit) parts.push('또 가고 싶은 곳');
    else if (recommend) parts.push('추천한 곳');

    if (essays > 0) parts.push(`에세이 ${essays}편`);
    if (wishlisted) parts.push(reason ? `찜(${reason})` : '찜');

    return parts.join(' · ') || '기록이 쌓인 지역';
  }

  function scoreRegion(entry = null, essayCount = 0) {
    const visitCount = Math.max(0, Number(entry?.visitCount) || 0);
    const revisit = Boolean(entry?.revisit);
    const recommend = Boolean(entry?.recommend);
    const wishlisted = Boolean(entry?.wishlisted);
    const wishlistReason = String(entry?.wishlistReason || '').trim();
    const essays = Math.max(0, Number(essayCount) || 0);

    const score = (Math.min(WEIGHTS.visitMax, visitCount) * WEIGHTS.visitBase)
      + (revisit ? WEIGHTS.revisit : 0)
      + (recommend ? WEIGHTS.recommend : 0)
      + (wishlisted ? WEIGHTS.wishlist : 0)
      + (Math.min(WEIGHTS.essayMax, essays) * WEIGHTS.essayEach);

    return {
      score,
      reasonLine: score > 0 ? buildReasonLine({ visitCount, revisit, recommend, wishlisted, wishlistReason, essayCount: essays }) : '',
      signals: { visitCount, revisit, recommend, wishlisted, essayCount: essays }
    };
  }

  function rankRegions(timeline, essayState = null, { limit = 8 } = {}) {
    if (!timeline || !(timeline.regionStates instanceof Map)) return [];
    const essayCounts = countRealEssaysByRegion(essayState);
    const allIds = new Set([...timeline.regionStates.keys(), ...essayCounts.keys()]);
    const ranked = [];

    for (const regionId of allIds) {
      const entry = timeline.regionStates.get(regionId) || null;
      const essayCount = essayCounts.get(regionId) || 0;
      const region = entry?.region || timeline.catalog?.byId?.get(regionId) || null;
      if (!region || region.isSample === true) continue;

      const { score, reasonLine, signals } = scoreRegion(entry, essayCount);
      if (score <= 0) continue;

      ranked.push({
        regionId,
        name: region.name || regionId,
        pathLabel: region.pathLabel || region.name || regionId,
        flag: region.flag || '',
        visited: Boolean(entry?.visited),
        wishlisted: Boolean(entry?.wishlisted),
        wishlistReason: entry?.wishlistReason || '',
        visitCount: signals.visitCount,
        revisit: signals.revisit,
        recommend: signals.recommend,
        essayCount: signals.essayCount,
        tags: [...(entry?.tags || region.tags || [])],
        score,
        reasonLine
      });
    }

    ranked.sort((a, b) =>
      (b.score - a.score)
      || (b.essayCount - a.essayCount)
      || (b.visitCount - a.visitCount)
      || a.name.localeCompare(b.name, 'ko')
    );

    return limit > 0 ? ranked.slice(0, limit) : ranked;
  }

  function seasonOfDate(dateStr) {
    const m = /^\d{4}-(\d{2})/.exec(String(dateStr || ''));
    if (!m) return '';
    return SEASON_BY_MONTH[Number(m[1])] || '';
  }

  function buildTasteProfile(timeline, essayState = null) {
    const empty = {
      hasData: false,
      line: '발자국이나 찜을 1곳만 남겨도 나만의 여행 취향 한 줄이 만들어집니다.',
      topTags: [],
      topSeason: '',
      topCompanion: '',
      basisLabel: '예시 제외 · 방문·찜·에세이 기준'
    };
    if (!timeline || !(timeline.regionStates instanceof Map)) return empty;

    const essayCounts = countRealEssaysByRegion(essayState);
    const tagWeights = new Map();
    const seasonCounts = new Map();
    const companionCounts = new Map();

    let visitedRegions = 0;
    let wishedRegions = 0;

    for (const [regionId, entry] of timeline.regionStates.entries()) {
      if (!entry || entry.region?.isSample === true || (!entry.visited && !entry.wishlisted)) continue;
      if (entry.visited) visitedRegions += 1;
      if (entry.wishlisted) wishedRegions += 1;

      const weight = 1
        + (entry.revisit ? 1 : 0)
        + (entry.recommend ? 1 : 0)
        + ((essayCounts.get(regionId) || 0) > 0 ? 1 : 0);

      for (const tag of entry.tags || []) {
        tagWeights.set(tag, (tagWeights.get(tag) || 0) + weight);
      }
    }

    // 에세이 자체 태그도 취향에 반영(예시 제외)
    for (const essay of Array.isArray(essayState?.essays) ? essayState.essays : []) {
      if (!essay || essay.isSample === true) continue;
      for (const tag of essay.tags || []) {
        tagWeights.set(tag, (tagWeights.get(tag) || 0) + 1);
      }
      const essaySeason = seasonOfDate(essay.date);
      if (essaySeason) seasonCounts.set(essaySeason, (seasonCounts.get(essaySeason) || 0) + 1);
    }

    // 비예시 방문 기록에서 계절 · 동행 패턴 집계
    for (const visit of Array.isArray(timeline.visits) ? timeline.visits : []) {
      if (!visit || visit.isSample === true) continue;
      const season = seasonOfDate(visit.date);
      if (season) seasonCounts.set(season, (seasonCounts.get(season) || 0) + 1);
      const comp = String(visit.companion || '').trim();
      if (comp && Object.prototype.hasOwnProperty.call(COMPANION_PHRASE, comp)) {
        companionCounts.set(comp, (companionCounts.get(comp) || 0) + 1);
      }
    }

    const totalRealEssays = [...essayCounts.values()].reduce((s, n) => s + n, 0);
    if (visitedRegions === 0 && wishedRegions === 0 && totalRealEssays === 0) return empty;

    const topTags = [...tagWeights.entries()]
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'ko'))
      .slice(0, 2)
      .map(([tag]) => tag);

    const topSeason = [...seasonCounts.entries()]
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'ko'))[0]?.[0] || '';

    const topCompanion = [...companionCounts.entries()]
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'ko'))[0]?.[0] || '';

    const compText = topCompanion ? COMPANION_PHRASE[topCompanion] : '';
    let line = '';

    if (topTags.length >= 2) {
      const pair = `${topTags[0]}${josaWa(topTags[0])} ${topTags[1]}`;
      if (topSeason && compText) line = `${pair}에 끌리고, ${topSeason}에 ${compText} 떠나는 사람`;
      else if (topSeason) line = `${pair}에 끌리고, ${topSeason}에 자주 떠나는 사람`;
      else if (compText) line = `${pair}에 끌리고, ${compText} 떠나는 사람`;
      else line = `${pair} 분위기에 끌리는 여행자`;
    } else if (topTags.length === 1) {
      if (topSeason && compText) line = `${topTags[0]}에 끌리고, ${topSeason}에 ${compText} 떠나는 사람`;
      else if (topSeason) line = `${topTags[0]}에 끌리고, ${topSeason}에 자주 떠나는 사람`;
      else if (compText) line = `${topTags[0]}에 끌리고, ${compText} 떠나는 사람`;
      else line = `${topTags[0]} 분위기에 끌리는 여행자`;
    } else if (topSeason && compText) {
      line = `${topSeason}에 ${compText} 길을 나서는 여행자`;
    } else if (topSeason) {
      line = `${topSeason} 여행의 기억이 가장 많은 여행자`;
    } else if (compText) {
      line = `${compText} 떠나는 여행을 즐기는 사람`;
    } else if (visitedRegions > 0) {
      line = `지금까지 ${visitedRegions}곳의 발자국을 모은 여행자`;
    } else if (wishedRegions > 0) {
      line = `${wishedRegions}곳의 다음 여행지를 마음에 품은 여행자`;
    } else {
      line = `여행 에세이 ${totalRealEssays}편을 남긴 기록자`;
    }

    return {
      hasData: true,
      line,
      topTags,
      topSeason,
      topCompanion,
      basisLabel: '예시 제외 · 방문·찜·에세이 기준'
    };
  }

  function recommendTodayAttraction(timeline, essayState = null, { dateKey = '' } = {}) {
    const places = travelPlaces();
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))
      ? String(dateKey)
      : (places?.localDateKey ? places.localDateKey() : new Date().toISOString().slice(0, 10));

    const catalog = timeline?.catalog || places?.buildCatalog?.();
    if (!catalog) return null;

    const regionStates = timeline?.regionStates instanceof Map ? timeline.regionStates : new Map();
    const essayCounts = countRealEssaysByRegion(essayState);
    const profile = buildTasteProfile(timeline, essayState);
    const topTagSet = new Set(profile.topTags);

    const pickByDay = (list, salt) => {
      if (!list.length) return null;
      const ordered = [...list].sort((a, b) =>
        (b.priority - a.priority)
        || (hashString(`${today}|${salt}|${b.region.id}`) - hashString(`${today}|${salt}|${a.region.id}`))
        || a.region.id.localeCompare(b.region.id)
      );
      return ordered[0];
    };

    // 1순위: 찜해 둔 미방문 지역 (취향 태그 겹침·찜 이유 우선)
    const wishCandidates = [];
    for (const entry of regionStates.values()) {
      if (!entry || !entry.wishlisted || entry.visited || !entry.region || entry.region.isSample === true) continue;
      const matched = (entry.tags || []).filter(t => topTagSet.has(t));
      const priority = matched.length * 3 + (entry.wishlistReason ? 2 : 0);
      wishCandidates.push({ region: entry.region, entry, matched, priority });
    }
    if (wishCandidates.length) {
      const picked = pickByDay(wishCandidates, 'wish');
      const reason = picked.entry.wishlistReason
        ? `찜해 둔 곳 · “${picked.entry.wishlistReason}”`
        : picked.matched.length
          ? `찜해 둔 ${picked.matched[0]} 여행지 · 다음 길로 꺼내 보기 좋아요`
          : '마음에 담아 둔 찜 지역이에요';
      return {
        dateKey: today,
        regionId: picked.region.id,
        name: picked.region.name,
        pathLabel: picked.region.pathLabel || picked.region.name,
        flag: picked.region.flag || '',
        tier: 'wishlist',
        reasonLine: reason,
        isWishlisted: true,
        isVisited: false,
        basisLabel: '예시 제외 · 오늘 날짜 기준 고정'
      };
    }

    // 2순위: 취향 태그가 맞는 미방문 국내 시·군·구 (아직 안 가본 새로운 곳 제안)
    if (topTagSet.size > 0) {
      const matchCandidates = [];
      for (const region of catalog.all) {
        if (!region || region.isSample === true || region.level !== 'district' || region.countryCode !== 'KR') continue;
        const entry = regionStates.get(region.id);
        if (entry?.visited) continue;
        const matched = (region.tags || []).filter(t => topTagSet.has(t));
        if (!matched.length) continue;
        matchCandidates.push({ region, matched, priority: matched.length });
      }
      if (matchCandidates.length) {
        const picked = pickByDay(matchCandidates, 'taste');
        const tagText = picked.matched.length >= 2
          ? `${picked.matched[0]}${josaWa(picked.matched[0])} ${picked.matched[1]}`
          : picked.matched[0];
        return {
          dateKey: today,
          regionId: picked.region.id,
          name: picked.region.name,
          pathLabel: picked.region.pathLabel || picked.region.name,
          flag: picked.region.flag || '🇰🇷',
          tier: 'taste',
          reasonLine: `평소 끌리는 ${tagText} 분위기의 아직 안 가본 곳이에요`,
          isWishlisted: false,
          isVisited: false,
          basisLabel: '예시 제외 · 오늘 날짜 기준 고정'
        };
      }
    }

    // 3순위: '또 가고 싶다' 표시한 지역
    const revisitCandidates = [];
    for (const [regionId, entry] of regionStates.entries()) {
      if (!entry || !entry.revisit || !entry.region || entry.region.isSample === true) continue;
      const essays = essayCounts.get(regionId) || 0;
      revisitCandidates.push({ region: entry.region, entry, essays, priority: essays > 0 ? 2 : 1 });
    }
    if (revisitCandidates.length) {
      const picked = pickByDay(revisitCandidates, 'revisit');
      const reason = picked.essays > 0
        ? `에세이 ${picked.essays}편을 남겼던, 다시 가고 싶은 곳이에요`
        : '또 가고 싶다고 표시해 둔 곳이에요';
      return {
        dateKey: today,
        regionId: picked.region.id,
        name: picked.region.name,
        pathLabel: picked.region.pathLabel || picked.region.name,
        flag: picked.region.flag || '',
        tier: 'revisit',
        reasonLine: reason,
        isWishlisted: Boolean(picked.entry.wishlisted),
        isVisited: Boolean(picked.entry.visited),
        basisLabel: '예시 제외 · 오늘 날짜 기준 고정'
      };
    }

    // 4순위: 첫 기록 전 기본 추천 풀 (대표 국내·해외 지역 중 날짜 고정 1곳)
    const fallbackPool = [
      ...(places?.getFeaturedDomesticRegions?.(null, catalog) || []),
      ...(places?.getFeaturedOverseasRegions?.(null, catalog) || [])
    ].filter(r => r && !regionStates.get(r.id)?.visited);
    const chosen = pickByDay(fallbackPool.map(region => ({ region, priority: 1 })), 'starter');
    if (!chosen) return null;

    return {
      dateKey: today,
      regionId: chosen.region.id,
      name: chosen.region.name,
      pathLabel: chosen.region.pathLabel || chosen.region.name,
      flag: chosen.region.flag || '',
      tier: 'starter',
      reasonLine: '첫 발자국이나 찜으로 시작하기 좋은 여행지예요',
      isWishlisted: false,
      isVisited: false,
      basisLabel: '예시 제외 · 오늘 날짜 기준 고정'
    };
  }

  const SAMPLE_GRAVITY_REGIONS = Object.freeze([
    Object.freeze({ regionId: 'kr-32-01', name: '[예시] 강릉시', pathLabel: '대한민국 · 강원특별자치도 · 강릉시', flag: '🇰🇷', isDomestic: true, visited: true, wishlisted: false, revisit: true, recommend: true, visitCount: 3, essayCount: 2, tags: Object.freeze(['바다', '카페']), score: 19, reasonLine: '[예시] 3번 다녀오고 에세이 2편을 남긴, 또 가고 싶은 곳' }),
    Object.freeze({ regionId: 'kr-39-02', name: '[예시] 제주시', pathLabel: '대한민국 · 제주특별자치도 · 제주시', flag: '🇰🇷', isDomestic: true, visited: true, wishlisted: false, revisit: true, recommend: false, visitCount: 2, essayCount: 1, tags: Object.freeze(['바다', '섬']), score: 11, reasonLine: '[예시] 2번 다녀오고 에세이 1편을 남긴, 또 가고 싶은 곳' }),
    Object.freeze({ regionId: 'city:JP:교토', name: '[예시] 교토', pathLabel: '일본 · 교토', flag: '🇯🇵', isDomestic: false, visited: true, wishlisted: false, revisit: false, recommend: true, visitCount: 1, essayCount: 1, tags: Object.freeze(['역사', '음식']), score: 8, reasonLine: '[예시] 다녀온 곳 · 추천한 곳 · 에세이 1편' }),
    Object.freeze({ regionId: 'kr-37-17', name: '[예시] 울릉군', pathLabel: '대한민국 · 경상북도 · 울릉군', flag: '🇰🇷', isDomestic: true, visited: false, wishlisted: true, revisit: false, recommend: false, visitCount: 0, essayCount: 0, tags: Object.freeze(['섬', '자연']), score: 3, reasonLine: '[예시] 찜 · 언젠가 파도 보러 가고 싶은 섬' }),
    Object.freeze({ regionId: 'city:JP:하코네', name: '[예시] 하코네', pathLabel: '일본 · 하코네', flag: '🇯🇵', isDomestic: false, visited: false, wishlisted: true, revisit: false, recommend: false, visitCount: 0, essayCount: 0, tags: Object.freeze(['온천', '산']), score: 3, reasonLine: '[예시] 찜 · 겨울 노천 온천을 담아 둔 곳' })
  ]);

  const MAP_SIZE = 360;
  const MAP_CENTER = MAP_SIZE / 2;
  const MAP_RINGS = Object.freeze([
    Object.freeze({ id: 'inner', r: 72, label: '가장 가까운 곳' }),
    Object.freeze({ id: 'middle', r: 112, label: '마음에 남은 곳' }),
    Object.freeze({ id: 'outer', r: 148, label: '닿고 싶은 곳' })
  ]);
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

  function isDomesticRegion(region, regionId) {
    if (region?.countryCode === 'KR') return true;
    return /^kr-/i.test(String(regionId || ''));
  }

  function planetTone(item) {
    if (!item.visited && item.wishlisted) return 'wishlist';
    if (item.revisit || item.essayCount > 0) return 'strong';
    return 'visited';
  }

  function shortPlanetName(name) {
    const clean = String(name || '').replace(/^\[예시\]\s*/, '').trim();
    if (clean.length <= 5) return clean;
    return `${clean.slice(0, 4)}…`;
  }

  function layoutPlanets(items, { centerX = MAP_CENTER, centerY = MAP_CENTER, minR = 66, maxR = 148 } = {}) {
    if (!items.length) return [];
    const maxScore = Math.max(...items.map(item => item.score), 1);
    const minScore = Math.min(...items.map(item => item.score), maxScore);
    const spread = Math.max(maxScore - minScore, 1);

    const nodes = items.map((item, idx) => {
      const ratio = maxScore === minScore ? (idx === 0 ? 1 : Math.max(0.25, 1 - idx * 0.14)) : (item.score - minScore) / spread;
      const radius = Math.round(16 + ratio * 12);
      const orbitRadius = Math.round(maxR - ratio * (maxR - minR));
      const jitter = ((hashString(item.regionId) % 100) / 100 - 0.5) * 0.35;
      const angle = -Math.PI / 2 + idx * GOLDEN_ANGLE + jitter;
      return {
        ...item,
        shortName: shortPlanetName(item.name),
        tone: planetTone(item),
        radius,
        orbitRadius,
        ring: ratio >= 0.66 ? 'inner' : ratio >= 0.33 ? 'middle' : 'outer',
        angle,
        x: centerX + Math.cos(angle) * orbitRadius,
        y: centerY + Math.sin(angle) * orbitRadius
      };
    });

    // 정적 반발력 완화로 행성이 서로 겹치지 않게 정리한다(중심 '나'와 테두리 안 유지).
    const safeMin = 56;
    const edgePad = 24;
    for (let step = 0; step < 36; step++) {
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let dist = Math.hypot(dx, dy);
          const need = a.radius + b.radius + 14;
          if (dist < need) {
            if (dist < 0.01) { dx = 1; dy = 0; dist = 1; }
            const push = (need - dist) * 0.5;
            const ux = dx / dist, uy = dy / dist;
            a.x -= ux * push; a.y -= uy * push;
            b.x += ux * push; b.y += uy * push;
          }
        }
      }
      for (const node of nodes) {
        const dx = node.x - centerX, dy = node.y - centerY;
        const dist = Math.hypot(dx, dy) || 1;
        const target = node.orbitRadius;
        const pulled = dist + (target - dist) * 0.14;
        const maxAllowed = MAP_CENTER - node.radius - edgePad;
        const clamped = Math.min(Math.max(pulled, safeMin + node.radius * 0.45), maxAllowed);
        node.x = centerX + (dx / dist) * clamped;
        node.y = centerY + (dy / dist) * clamped;
      }
    }

    return nodes.map(node => ({
      ...node,
      x: Math.round(node.x * 10) / 10,
      y: Math.round(node.y * 10) / 10
    }));
  }

  // 로컬 '내 중력맵' 모델(v3.1.0). 추후 4단계 공개 라운지도 동일 계약({ center, rings, planets, counts, basisLabel })을 재사용할 수 있다.
  function buildGravityMapModel(timeline, essayState = null, { scope = 'all', limit = 14, includeSample = false } = {}) {
    const validScope = ['all', 'domestic', 'overseas', 'wishlist'].includes(scope) ? scope : 'all';
    const rawRanked = rankRegions(timeline, essayState, { limit: 0 }).map(item => {
      const region = timeline?.catalog?.byId?.get?.(item.regionId) || null;
      return { ...item, isDomestic: isDomesticRegion(region, item.regionId), isSample: false };
    });

    const isSamplePreview = Boolean(includeSample && rawRanked.length === 0);
    const baseList = isSamplePreview
      ? SAMPLE_GRAVITY_REGIONS.map(item => ({ ...item, tags: [...item.tags], isSample: true }))
      : rawRanked;

    const counts = {
      all: rawRanked.length,
      domestic: rawRanked.filter(item => item.isDomestic).length,
      overseas: rawRanked.filter(item => !item.isDomestic).length,
      wishlist: rawRanked.filter(item => item.wishlisted && !item.visited).length
    };

    const filtered = baseList.filter(item => {
      if (validScope === 'domestic') return item.isDomestic;
      if (validScope === 'overseas') return !item.isDomestic;
      if (validScope === 'wishlist') return item.wishlisted && !item.visited;
      return true;
    });

    const safeLimit = Math.max(1, Math.min(24, Number(limit) || 14));
    const shownItems = filtered.slice(0, safeLimit);
    const overflow = filtered.slice(safeLimit);
    const planets = layoutPlanets(shownItems);

    return {
      scope: validScope,
      size: MAP_SIZE,
      isSamplePreview,
      center: { x: MAP_CENTER, y: MAP_CENTER, label: '나', sub: isSamplePreview ? '예시 보기' : '취향 중심' },
      rings: MAP_RINGS,
      counts: { ...counts, shown: planets.length, hidden: overflow.length },
      planets,
      overflow,
      allRanked: filtered,
      tasteProfile: buildTasteProfile(timeline, essayState),
      basisLabel: isSamplePreview
        ? '예시 미리보기 · 실제 집계(방문·찜·에세이) 0건 유지'
        : '예시 제외 · 내 기기 기록 기준 · 서버 전송 없음'
    };
  }

  function summarizeGravity(timeline, essayState = null, { dateKey = '', limit = 6 } = {}) {
    return {
      weights: WEIGHTS,
      topRegions: rankRegions(timeline, essayState, { limit }),
      tasteProfile: buildTasteProfile(timeline, essayState),
      todayAttraction: recommendTodayAttraction(timeline, essayState, { dateKey })
    };
  }

  const api = Object.freeze({
    WEIGHTS,
    SAMPLE_GRAVITY_REGIONS,
    MAP_SIZE,
    MAP_RINGS,
    scoreRegion,
    buildReasonLine,
    rankRegions,
    buildTasteProfile,
    recommendTodayAttraction,
    buildGravityMapModel,
    summarizeGravity
  });

  T.TravelGravity = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
