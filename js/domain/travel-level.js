/* 술술트래블 여행 레벨·경험치(XP)·칭호·업적 도메인 (v2.5.5).
 * 술술다이어리(SulsulMastery)의 1~1000+ XP 곡선·티어 칭호 구조와 술술패밀리의 컴팩트 레벨 배지 감성을
 * 여행 도메인(여정·국가/도시·체류/완료일정·기록/사진·가계부·준비물)에 맞춰 순수 함수로 구현했다.
 * - 가상 예제(trip.isSample === true)는 레벨·XP·업적 계산에서 제외한다.
 * - 입력 trips 배열과 각 여행 객체를 절대 변형하지 않는다.
 * - 브라우저(classic script IIFE)와 Node 단위 테스트(CommonJS module.exports) 모두에서 동작한다. */
(function (root) {
  'use strict';

  const EMBLEM_MAX_LEVEL = 1000;
  const MAX_LEVEL = 9999;
  const LIFETIME_XP_PER_LEVEL = 750;
  const LONG_GOAL_RATIO = 0.125;

  const baseCurve = level => Math.floor(2.5 * Math.pow(level - 1, 2.02) + 120 * (level - 1));
  const EARLY_XP = baseCurve(10);
  const EMBLEM_XP = EARLY_XP + Math.floor((baseCurve(EMBLEM_MAX_LEVEL) - EARLY_XP) * LONG_GOAL_RATIO);

  // 여행가 7단계 티어 (높은 레벨부터 탐색)
  const TIERS = Object.freeze([
    Object.freeze({ minLevel: EMBLEM_MAX_LEVEL, id: 'legend', icon: '✨', title: '전설의 방랑자', desc: '지구별을 한 권의 서사로 엮은 전설' }),
    Object.freeze({ minLevel: 700, id: 'grand', icon: '👑', title: '그랜드 보야저', desc: '수많은 대륙과 계절을 품은 대항해가' }),
    Object.freeze({ minLevel: 300, id: 'chronicler', icon: '🏔️', title: '지구별 기록가', desc: '발길 닿는 곳마다 이야기를 남기는 기록가' }),
    Object.freeze({ minLevel: 100, id: 'navigator', icon: '🌍', title: '대륙 항해사', desc: '국경과 시차를 넘나드는 숙련 여행가' }),
    Object.freeze({ minLevel: 30, id: 'collector', icon: '✈️', title: '여권 수집가', desc: '세계 곳곳의 도장을 모으는 탐험가' }),
    Object.freeze({ minLevel: 10, id: 'explorer', icon: '🧭', title: '길 위 탐험가', desc: '나만의 여행 리듬을 찾아가는 중' }),
    Object.freeze({ minLevel: 1, id: 'seed', icon: '🌱', title: '여행 입문자', desc: '첫 여정의 설렘을 준비하는 시작점' })
  ]);

  // 항목별 XP 가중치 (예정 여행은 가볍게 40 XP만 주고, 다녀온 여행·발자국·에세이에 무게를 둔다)
  const XP_WEIGHTS = Object.freeze({
    trip: 80,
    plannedTrip: 40,
    completedTrip: 120,
    country: 150,
    city: 60,
    day: 25,
    completedSpot: 15,
    record: 40,
    photo: 20,
    finance: 10,
    financeCapPerTrip: 30,
    checklist: 5,
    checklistCapPerTrip: 20,
    footprintRegion: 40,
    footprintVisit: 20,
    essay: 50
  });

  function requiredXP(level) {
    const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(level) || 1)));
    if (lv >= EMBLEM_MAX_LEVEL) {
      return EMBLEM_XP + (lv - EMBLEM_MAX_LEVEL) * LIFETIME_XP_PER_LEVEL;
    }
    const base = baseCurve(lv);
    return lv <= 10 ? base : EARLY_XP + Math.floor((base - EARLY_XP) * LONG_GOAL_RATIO);
  }

  function tierForLevel(level) {
    return TIERS.find(t => level >= t.minLevel) || TIERS[TIERS.length - 1];
  }

  function nextTierForLevel(level) {
    const ascending = [...TIERS].reverse();
    return ascending.find(t => t.minLevel > level) || null;
  }

  function levelForXP(totalXP) {
    const safeXP = Math.max(0, Math.floor(Number(totalXP) || 0));
    let lo = 1, hi = MAX_LEVEL;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (requiredXP(mid) <= safeXP) lo = mid;
      else hi = mid - 1;
    }
    const start = requiredXP(lo);
    const next = lo < MAX_LEVEL ? requiredXP(lo + 1) : null;
    const span = next === null ? 0 : Math.max(1, next - start);
    const within = Math.max(0, safeXP - start);
    const remaining = next === null ? 0 : Math.max(0, next - safeXP);
    const progress = next === null ? 100 : Math.min(100, Math.round((within / span) * 1000) / 10);
    const tier = tierForLevel(lo);
    const nextTier = nextTierForLevel(lo);
    return {
      level: lo,
      totalXP: safeXP,
      start,
      next,
      within,
      remaining,
      progress,
      title: tier.title,
      icon: tier.icon,
      tierId: tier.id,
      tierDesc: tier.desc,
      nextTier
    };
  }

  function fallbackRecordSummary(trip) {
    const journals = Object.values(trip?.journals || {}).filter(j => j && (String(j.text || '').trim() || (j.photos || []).length));
    const activities = Object.values(trip?.activityRecords || {}).filter(a => a && (String(a.text || '').trim() || (a.photos || []).length));
    const moments = (trip?.momentEntries || []).filter(m => m && (String(m.text || '').trim() || (m.photos || []).length));
    const all = [...journals, ...activities, ...moments];
    const photoCount = all.reduce((sum, item) => sum + ((item.photos || []).filter(Boolean).length || (item.mediaIds || []).filter(Boolean).length), 0);
    return { count: all.length, photoCount };
  }

  function fallbackTripStage(trip) {
    if (trip?.stage) return trip.stage;
    if (trip?.endDate && typeof trip.endDate === 'string') {
      const today = new Date().toISOString().slice(0, 10);
      if (trip.endDate < today) return 'completed';
    }
    return 'planned';
  }

  function tripDaysCount(trip) {
    if (Array.isArray(trip?.days) && trip.days.length > 0) return trip.days.length;
    const dur = Number(trip?.durationDays);
    return Number.isFinite(dur) && dur > 0 ? Math.floor(dur) : 0;
  }

  function evaluateAchievements(stats) {
    const defs = [
      { id: 'first_trip', icon: '🎫', name: '첫 여정의 시작', desc: '내 여행 1개 이상 만들기', unlocked: stats.tripCount >= 1 },
      { id: 'first_footprint', icon: '📍', name: '첫 발자국', desc: '방문 지도에 첫 발자국 남기기', unlocked: (stats.footprintRegionCount || 0) >= 1 },
      { id: 'completed_trip', icon: '🏁', name: '첫 완주', desc: '여행 1개 이상 완주하기', unlocked: stats.completedTripCount >= 1 },
      { id: 'world_3', icon: '🌏', name: '3개국 탐험가', desc: '서로 다른 3개국 이상 방문·계획', unlocked: stats.countryCount >= 3 },
      { id: 'world_10', icon: '🗺️', name: '10개국 노마드', desc: '서로 다른 10개국 이상 방문·계획', unlocked: stats.countryCount >= 10 },
      { id: 'chronicler_10', icon: '📖', name: '이야기 기록가', desc: '여행 기록 10편 이상 남기기', unlocked: stats.recordCount >= 10 },
      { id: 'photographer_20', icon: '📸', name: '순간 포착가', desc: '여행 사진 20장 이상 보관하기', unlocked: stats.photoCount >= 20 },
      { id: 'budget_pro', icon: '💳', name: '알뜰 정산왕', desc: '지출·환전 20건 이상 기록하기', unlocked: stats.financeRawCount >= 20 },
      { id: 'long_voyage', icon: '🧳', name: '장기 여행자', desc: '단일 7일+ 또는 누적 30일+ 여정', unlocked: stats.maxSingleTripDays >= 7 || stats.totalDays >= 30 }
    ];
    return defs;
  }

  // 전체 여행 목록에서 레벨·XP·세부 내역·업적을 순수 계산한다(가상 예제 제외).
  function calculate(trips, options = {}) {
    const list = Array.isArray(trips) ? trips : [];
    const realTrips = list.filter(t => t && !t.isSample);
    const sampleExcludedCount = list.length - realTrips.length;

    const recordSummaryFn = typeof options.recordSummary === 'function'
      ? options.recordSummary
      : (trip => root.SulsulTravel?.TravelRecords?.summary ? root.SulsulTravel.TravelRecords.summary(trip) : fallbackRecordSummary(trip));
    const stageFn = typeof options.resolveStage === 'function'
      ? options.resolveStage
      : (trip => root.SulsulTravel?.TripAdapter?.resolveTripStage ? root.SulsulTravel.TripAdapter.resolveTripStage(trip) : fallbackTripStage(trip));

    const countriesSet = new Set();
    const citiesSet = new Set();
    const activeCountriesSet = new Set();
    const activeCitiesSet = new Set();
    let plannedTripCount = 0;
    let activeTripCount = 0;
    let completedTripCount = 0;
    let totalDays = 0;
    let activeDays = 0;
    let maxSingleTripDays = 0;
    let completedSpots = 0;
    let recordCount = 0;
    let photoCount = 0;
    let financeCountCapped = 0;
    let financeRawCount = 0;
    let checklistCheckedCapped = 0;
    let checklistRawCount = 0;

    // 나라 이름은 도시로 세지 않는다. 도시를 정하지 않은 날에는 나라 이름이 적혀 있다.
    const isCountry = name => root.SulsulTravel?.PlaceCoords?.isCountry(name) === true;
    realTrips.forEach(trip => {
      const stage = stageFn(trip);
      const isPlanned = stage === 'planned' || stage === 'bucketlist';
      if (isPlanned) plannedTripCount++;
      else activeTripCount++;
      if (stage === 'completed') completedTripCount++;

      (Array.isArray(trip.countries) ? trip.countries : []).forEach(c => {
        const clean = String(c || '').trim();
        if (clean) {
          countriesSet.add(clean);
          if (!isPlanned) activeCountriesSet.add(clean);
        }
      });
      (Array.isArray(trip.cities) ? trip.cities : []).forEach(ct => {
        const clean = String(ct || '').trim();
        if (clean && !isCountry(clean)) {
          citiesSet.add(clean);
          if (!isPlanned) activeCitiesSet.add(clean);
        }
      });

      const days = tripDaysCount(trip);
      totalDays += days;
      if (!isPlanned) activeDays += days;
      if (days > maxSingleTripDays) maxSingleTripDays = days;

      (Array.isArray(trip.days) ? trip.days : []).forEach(day => {
        if (day?.city) {
          const clean = String(day.city).trim();
          if (clean && !isCountry(clean)) {
            citiesSet.add(clean);
            if (!isPlanned) activeCitiesSet.add(clean);
          }
        }
        (Array.isArray(day?.spots) ? day.spots : []).forEach(spot => {
          if (spot && spot.completed && !spot.removed && !spot.cancelled) completedSpots++;
        });
      });

      const rec = recordSummaryFn(trip) || { count: 0, photoCount: 0 };
      recordCount += Math.max(0, Number(rec.count) || 0);
      photoCount += Math.max(0, Number(rec.photoCount) || 0);

      const fin = (Array.isArray(trip.expenses) ? trip.expenses.length : 0) + (Array.isArray(trip.exchanges) ? trip.exchanges.length : 0);
      financeRawCount += fin;
      financeCountCapped += Math.min(fin, XP_WEIGHTS.financeCapPerTrip);

      const chk = (Array.isArray(trip.checklist) ? trip.checklist : []).filter(item => item && item.checked).length;
      checklistRawCount += chk;
      checklistCheckedCapped += Math.min(chk, XP_WEIGHTS.checklistCapPerTrip);
    });

    // 방문 지도의 수동 발자국 및 에세이 XP(예시 제외)
    const manualVisits = Array.isArray(options.placeState?.visits)
      ? options.placeState.visits.filter(v => v && v.isSample !== true && v.regionId)
      : [];
    const footprintRegionCount = new Set(manualVisits.map(v => v.regionId)).size;
    const footprintVisitCount = manualVisits.length;
    const essayCount = Array.isArray(options.essayState?.essays)
      ? options.essayState.essays.filter(e => e && e.isSample !== true).length
      : 0;

    const tripXP = activeTripCount * XP_WEIGHTS.trip + plannedTripCount * XP_WEIGHTS.plannedTrip + completedTripCount * XP_WEIGHTS.completedTrip;
    const destXP = activeCountriesSet.size * XP_WEIGHTS.country + activeCitiesSet.size * XP_WEIGHTS.city;
    const daysXP = activeDays * XP_WEIGHTS.day + completedSpots * XP_WEIGHTS.completedSpot;
    const recordsXP = recordCount * XP_WEIGHTS.record + photoCount * XP_WEIGHTS.photo;
    const financeXP = financeCountCapped * XP_WEIGHTS.finance;
    const packingXP = checklistCheckedCapped * XP_WEIGHTS.checklist;
    const archiveXP = footprintRegionCount * XP_WEIGHTS.footprintRegion + footprintVisitCount * XP_WEIGHTS.footprintVisit + essayCount * XP_WEIGHTS.essay;

    const totalXP = tripXP + destXP + daysXP + recordsXP + financeXP + packingXP + archiveXP;
    const lv = levelForXP(totalXP);

    const stats = {
      tripCount: realTrips.length,
      plannedTripCount,
      completedTripCount,
      sampleExcludedCount,
      countryCount: countriesSet.size,
      cityCount: citiesSet.size,
      totalDays,
      maxSingleTripDays,
      completedSpots,
      recordCount,
      photoCount,
      financeRawCount,
      checklistRawCount,
      footprintRegionCount,
      footprintVisitCount,
      essayCount
    };

    const breakdown = [
      { id: 'trips', icon: '✈️', label: '여정 개척', detail: `여행 ${stats.tripCount}개 · 완주 ${stats.completedTripCount}개`, xp: tripXP },
      { id: 'footprints', icon: '📍', label: '발자국 · 에세이', detail: `발자국 ${stats.footprintRegionCount}곳 (${stats.footprintVisitCount}건) · 에세이 ${stats.essayCount}편`, xp: archiveXP },
      { id: 'destinations', icon: '🌎', label: '세계 탐험', detail: `국가 ${activeCountriesSet.size}개 · 도시 ${activeCitiesSet.size}곳`, xp: destXP },
      { id: 'days', icon: '📅', label: '여정 체류', detail: `${activeDays}일 · 완료 일정 ${stats.completedSpots}개`, xp: daysXP },
      { id: 'records', icon: '📖', label: '여행 기록', detail: `기록 ${stats.recordCount}편 · 사진 ${stats.photoCount}장`, xp: recordsXP },
      { id: 'finances', icon: '💳', label: '가계부 정산', detail: `지출·환전 ${stats.financeRawCount}건`, xp: financeXP },
      { id: 'packing', icon: '🧳', label: '준비물 완료', detail: `체크 완료 ${stats.checklistRawCount}개`, xp: packingXP }
    ];

    const achievements = evaluateAchievements(stats);
    const unlockedCount = achievements.filter(a => a.unlocked).length;

    return {
      ...lv,
      stats,
      breakdown,
      achievements,
      unlockedCount,
      totalAchievements: achievements.length
    };
  }

  const api = Object.freeze({
    EMBLEM_MAX_LEVEL,
    MAX_LEVEL,
    TIERS,
    XP_WEIGHTS,
    requiredXP,
    levelForXP,
    tierForLevel,
    calculate
  });

  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.TravelLevel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
