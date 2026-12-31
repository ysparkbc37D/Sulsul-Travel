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
    scoreRegion,
    buildReasonLine,
    rankRegions,
    buildTasteProfile,
    recommendTodayAttraction,
    summarizeGravity
  });

  T.TravelGravity = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
