/* 트래블 단독 무료/유료 권한 경계 순수 도메인 (v3.1.1, SulsulTravel.TravelEntitlements).
 * - 유료 여부는 서버(private.travel_entitlements RPC)가 검증한 응답만 신뢰한다.
 * - 브라우저 저장소 값이나 미검증 입력은 항상 무료 플랜(free)으로 처리한다.
 * - 추후 술술 패밀리 통합 구독(source: 'family_bundle')을 붙일 때도 동일 인터페이스를 사용한다. */
(function (root) {
  'use strict';

  const T = root.SulsulTravel = root.SulsulTravel || {};

  const TIERS = Object.freeze({
    free: Object.freeze({ id: 'free', label: '무료 플랜' }),
    travel_plus: Object.freeze({ id: 'travel_plus', label: '트래블 플러스' })
  });

  const SOURCES = Object.freeze({
    standalone: '트래블 단독',
    family_bundle: '술술 패밀리 통합',
    promo: '프로모션'
  });

  const FEATURES = Object.freeze({
    visit_map: Object.freeze({ id: 'visit_map', label: '방문 지도', tier: 'free' }),
    quick_visit: Object.freeze({ id: 'quick_visit', label: '발자국 남기기', tier: 'free' }),
    essays: Object.freeze({ id: 'essays', label: '독립 여행 에세이', tier: 'free' }),
    postcards: Object.freeze({ id: 'postcards', label: '여행 엽서 3종', tier: 'free' }),
    local_gravity_map: Object.freeze({ id: 'local_gravity_map', label: '로컬 내 중력맵', tier: 'free' }),
    lounge_read: Object.freeze({ id: 'lounge_read', label: '라운지 중력맵 탐색', tier: 'free' }),
    lounge_reactions: Object.freeze({ id: 'lounge_reactions', label: '공개 엽서 반응', tier: 'free' }),
    lounge_overlap_basic: Object.freeze({ id: 'lounge_overlap_basic', label: '중력 겹침 기본 표시', tier: 'free' }),
    archive_export_hd: Object.freeze({ id: 'archive_export_hd', label: '고화질 아카이브 출력', tier: 'travel_plus' }),
    lounge_overlap_deep: Object.freeze({ id: 'lounge_overlap_deep', label: '상세 중력 겹침 비교', tier: 'travel_plus' }),
    cloud_photo_vault: Object.freeze({ id: 'cloud_photo_vault', label: '클라우드 사진 보관함', tier: 'travel_plus' }),
    observatory_alerts: Object.freeze({ id: 'observatory_alerts', label: '여행 관측소 알림', tier: 'travel_plus' })
  });

  function resolveEntitlement(raw = null, { now = Date.now() } = {}) {
    const base = { tier: 'free', label: TIERS.free.label, verified: false, source: 'standalone', sourceLabel: SOURCES.standalone, expiresAt: '' };
    if (!raw || typeof raw !== 'object' || raw.verified !== true) return Object.freeze(base);
    if (raw.tier !== 'travel_plus') return Object.freeze({ ...base, verified: true });

    const expRaw = raw.expires_at ?? raw.expiresAt ?? '';
    const expMs = expRaw ? Date.parse(String(expRaw)) : NaN;
    if (expRaw && (!Number.isFinite(expMs) || expMs <= now)) {
      return Object.freeze({ ...base, verified: true });
    }

    const source = Object.prototype.hasOwnProperty.call(SOURCES, raw.source) ? raw.source : 'standalone';
    return Object.freeze({
      tier: 'travel_plus',
      label: TIERS.travel_plus.label,
      verified: true,
      source,
      sourceLabel: SOURCES[source],
      expiresAt: expRaw ? new Date(expMs).toISOString() : ''
    });
  }

  function canUse(entitlement, featureId) {
    const feature = FEATURES[featureId];
    if (!feature) return false;
    if (feature.tier === 'free') return true;
    const resolved = entitlement?.verified === true ? entitlement : resolveEntitlement(entitlement);
    return resolved.tier === 'travel_plus';
  }

  function listFeatures(entitlement) {
    return Object.values(FEATURES).map(feature => ({ ...feature, allowed: canUse(entitlement, feature.id) }));
  }

  const api = Object.freeze({ TIERS, SOURCES, FEATURES, resolveEntitlement, canUse, listFeatures });
  T.TravelEntitlements = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
