/* 여행 지역 객체 · 10초 방문 기록 · 찜 · 완료 여행 도출 · 중복 통합 통계 순수 도메인 (v2.6.4, 확장 1단계).
 * 계층: 국가(country) > 도시/시·도(city) > 지역/시·군·구/장소(district).
 * - 기존 여행(State.trips)과 독립적으로 존재하며, 완료된 비예시 여행에서 읽기 전용으로 방문 지역을 도출한다.
 * - 예시 데이터(isSample: true)는 지도 채우기 · 개수 · 태그 분포 · 끌림 상위 지역에서 항상 제외한다.
 * - 브라우저(classic script IIFE)와 Node 단위 테스트(CommonJS module.exports) 모두에서 동작한다. */
(function (root) {
  'use strict';

  const PLACE_TAGS = Object.freeze([
    Object.freeze({ id: '바다', icon: '🌊', label: '바다' }),
    Object.freeze({ id: '산', icon: '⛰️', label: '산' }),
    Object.freeze({ id: '도시', icon: '🏙️', label: '도시' }),
    Object.freeze({ id: '음식', icon: '🍽️', label: '음식' }),
    Object.freeze({ id: '온천', icon: '♨️', label: '온천' }),
    Object.freeze({ id: '섬', icon: '🏝️', label: '섬' }),
    Object.freeze({ id: '역사', icon: '🏛️', label: '역사' }),
    Object.freeze({ id: '자연', icon: '🌲', label: '자연' }),
    Object.freeze({ id: '골목', icon: '🏘️', label: '골목' }),
    Object.freeze({ id: '야경', icon: '🌃', label: '야경' }),
    Object.freeze({ id: '힐링', icon: '🧘', label: '힐링' }),
    Object.freeze({ id: '카페', icon: '☕', label: '카페' })
  ]);

  const PLACE_TAG_MAP = new Map(PLACE_TAGS.map(t => [t.id, t]));
  const COMPANION_OPTIONS = Object.freeze(['혼자', '연인', '가족', '친구', '동료', '기타']);
  const MOOD_OPTIONS = Object.freeze(['설렘', '평온', '감동', '신남', '힐링', '아쉬움']);
  const FEATURED_DOMESTIC_IDS = Object.freeze([
    { name: '제주시', sidoId: 'kr-39' },
    { name: '강릉시', sidoId: 'kr-32' },
    { name: '경주시', sidoId: 'kr-37' },
    { name: '여수시', sidoId: 'kr-36' },
    { name: '속초시', sidoId: 'kr-32' },
    { name: '해운대구', sidoId: 'kr-21' },
    { name: '강남구', sidoId: 'kr-11' },
    { name: '종로구', sidoId: 'kr-11' }
  ]);
  const FEATURED_OVERSEAS_HINTS = Object.freeze([
    { code: 'JP', name: '도쿄' },
    { code: 'JP', name: '오사카' },
    { code: 'TW', name: '타이베이' },
    { code: 'TH', name: '방콕' },
    { code: 'FR', name: '파리' },
    { code: 'GB', name: '런던' },
    { code: 'US', name: '뉴욕' },
    { code: 'US', name: '로스앤젤레스' }
  ]);
  const CITY_ALIASES = Object.freeze({
    la: Object.freeze(['로스앤젤레스']),
    'l.a.': Object.freeze(['로스앤젤레스']),
    엘에이: Object.freeze(['로스앤젤레스']),
    'los angeles': Object.freeze(['로스앤젤레스']),
    ny: Object.freeze(['뉴욕']),
    nyc: Object.freeze(['뉴욕']),
    'new york': Object.freeze(['뉴욕']),
    sf: Object.freeze(['샌프란시스코']),
    'san francisco': Object.freeze(['샌프란시스코']),
    lv: Object.freeze(['라스베이거스', '라스베가스']),
    dc: Object.freeze(['워싱턴DC']),
    hk: Object.freeze(['홍콩']),
    bkk: Object.freeze(['방콕']),
    tyo: Object.freeze(['도쿄']),
    osa: Object.freeze(['오사카']),
    par: Object.freeze(['파리']),
    lon: Object.freeze(['런던']),
    rom: Object.freeze(['로마']),
    bcn: Object.freeze(['바르셀로나'])
  });

  // 세계 지도(world-map.js)에 그려지지만 CountryCatalog(여행 도구·SOS·통화·시차 기준 140개국)에 없는 58개국·지역.
  // CountryCatalog의 SOS/통화/시차 불변식은 그대로 두고 방문 지도 카탈로그에만 합쳐 지구본 전 지역을 기록 가능하게 한다.
  const EXTRA_WORLD_COUNTRIES = Object.freeze([
    Object.freeze({ code: 'AF', name: '아프가니스탄', flag: '🇦🇫', region: 'south_central_asia', aliases: Object.freeze(['Afghanistan', '카불', 'Kabul']) }),
    Object.freeze({ code: 'AO', name: '앙골라', flag: '🇦🇴', region: 'mideast_africa', aliases: Object.freeze(['Angola', '루안다', 'Luanda']) }),
    Object.freeze({ code: 'BF', name: '부르키나파소', flag: '🇧🇫', region: 'mideast_africa', aliases: Object.freeze(['Burkina Faso', '와가두구']) }),
    Object.freeze({ code: 'BI', name: '부룬디', flag: '🇧🇮', region: 'mideast_africa', aliases: Object.freeze(['Burundi', '기테가', '부줌부라']) }),
    Object.freeze({ code: 'BJ', name: '베냉', flag: '🇧🇯', region: 'mideast_africa', aliases: Object.freeze(['Benin', '코토누', '포르토노보']) }),
    Object.freeze({ code: 'BY', name: '벨라루스', flag: '🇧🇾', region: 'europe', aliases: Object.freeze(['Belarus', '민스크', 'Minsk']) }),
    Object.freeze({ code: 'CD', name: '콩고민주공화국', flag: '🇨🇩', region: 'mideast_africa', aliases: Object.freeze(['콩고 민주 공화국', 'DR 콩고', 'DRC', 'Democratic Republic of the Congo', '킨샤사']) }),
    Object.freeze({ code: 'CF', name: '중앙아프리카공화국', flag: '🇨🇫', region: 'mideast_africa', aliases: Object.freeze(['중앙아프리카 공화국', 'Central African Republic', '방기']) }),
    Object.freeze({ code: 'CG', name: '콩고공화국', flag: '🇨🇬', region: 'mideast_africa', aliases: Object.freeze(['콩고 공화국', 'Republic of the Congo', '브라자빌']) }),
    Object.freeze({ code: 'CI', name: '코트디부아르', flag: '🇨🇮', region: 'mideast_africa', aliases: Object.freeze(['Cote dIvoire', 'Ivory Coast', '아이보리코스트', '아비장']) }),
    Object.freeze({ code: 'CM', name: '카메룬', flag: '🇨🇲', region: 'mideast_africa', aliases: Object.freeze(['Cameroon', '야운데', '두알라']) }),
    Object.freeze({ code: 'CV', name: '카보베르데', flag: '🇨🇻', region: 'mideast_africa', aliases: Object.freeze(['Cabo Verde', 'Cape Verde', '프라이아']) }),
    Object.freeze({ code: 'DJ', name: '지부티', flag: '🇩🇯', region: 'mideast_africa', aliases: Object.freeze(['Djibouti']) }),
    Object.freeze({ code: 'EH', name: '서사하라', flag: '🇪🇭', region: 'mideast_africa', aliases: Object.freeze(['Western Sahara', '엘아이운']) }),
    Object.freeze({ code: 'ER', name: '에리트레아', flag: '🇪🇷', region: 'mideast_africa', aliases: Object.freeze(['Eritrea', '아스마라']) }),
    Object.freeze({ code: 'FK', name: '포클랜드 제도', flag: '🇫🇰', region: 'americas', aliases: Object.freeze(['포클랜드', 'Falkland Islands', '스탠리']) }),
    Object.freeze({ code: 'GA', name: '가봉', flag: '🇬🇦', region: 'mideast_africa', aliases: Object.freeze(['Gabon', '리브르빌']) }),
    Object.freeze({ code: 'GF', name: '프랑스령 기아나', flag: '🇬🇫', region: 'americas', aliases: Object.freeze(['French Guiana', '카옌']) }),
    Object.freeze({ code: 'GL', name: '그린란드', flag: '🇬🇱', region: 'americas', aliases: Object.freeze(['Greenland', '누크', 'Nuuk', '일루리사트']) }),
    Object.freeze({ code: 'GM', name: '감비아', flag: '🇬🇲', region: 'mideast_africa', aliases: Object.freeze(['Gambia', '반줄']) }),
    Object.freeze({ code: 'GN', name: '기니', flag: '🇬🇳', region: 'mideast_africa', aliases: Object.freeze(['Guinea', '코나크리']) }),
    Object.freeze({ code: 'GQ', name: '적도기니', flag: '🇬🇶', region: 'mideast_africa', aliases: Object.freeze(['적도 기니', 'Equatorial Guinea', '말라보']) }),
    Object.freeze({ code: 'GW', name: '기니비사우', flag: '🇬🇼', region: 'mideast_africa', aliases: Object.freeze(['Guinea-Bissau', '비사우']) }),
    Object.freeze({ code: 'GY', name: '가이아나', flag: '🇬🇾', region: 'americas', aliases: Object.freeze(['Guyana', '조지타운']) }),
    Object.freeze({ code: 'HT', name: '아이티', flag: '🇭🇹', region: 'americas', aliases: Object.freeze(['Haiti', '포르토프랭스']) }),
    Object.freeze({ code: 'IQ', name: '이라크', flag: '🇮🇶', region: 'mideast_africa', aliases: Object.freeze(['Iraq', '바그다드', 'Baghdad', '에르빌']) }),
    Object.freeze({ code: 'IR', name: '이란', flag: '🇮🇷', region: 'mideast_africa', aliases: Object.freeze(['Iran', '테헤란', 'Tehran', '이스파한', '시라즈']) }),
    Object.freeze({ code: 'KP', name: '북한', flag: '🇰🇵', region: 'east_asia', aliases: Object.freeze(['조선민주주의인민공화국', 'North Korea', '평양', '백두산', '금강산']) }),
    Object.freeze({ code: 'LR', name: '라이베리아', flag: '🇱🇷', region: 'mideast_africa', aliases: Object.freeze(['Liberia', '몬로비아']) }),
    Object.freeze({ code: 'LS', name: '레소토', flag: '🇱🇸', region: 'mideast_africa', aliases: Object.freeze(['Lesotho', '마세루']) }),
    Object.freeze({ code: 'LY', name: '리비아', flag: '🇱🇾', region: 'mideast_africa', aliases: Object.freeze(['Libya', '트리폴리', 'Tripoli', '벵가지']) }),
    Object.freeze({ code: 'MD', name: '몰도바', flag: '🇲🇩', region: 'europe', aliases: Object.freeze(['Moldova', '키시너우']) }),
    Object.freeze({ code: 'ML', name: '말리', flag: '🇲🇱', region: 'mideast_africa', aliases: Object.freeze(['Mali', '바마코', '팀북투']) }),
    Object.freeze({ code: 'MR', name: '모리타니', flag: '🇲🇷', region: 'mideast_africa', aliases: Object.freeze(['모리타니아', 'Mauritania', '누악쇼트']) }),
    Object.freeze({ code: 'MW', name: '말라위', flag: '🇲🇼', region: 'mideast_africa', aliases: Object.freeze(['Malawi', '릴롱궤']) }),
    Object.freeze({ code: 'MZ', name: '모잠비크', flag: '🇲🇿', region: 'mideast_africa', aliases: Object.freeze(['Mozambique', '마푸투']) }),
    Object.freeze({ code: 'NE', name: '니제르', flag: '🇳🇪', region: 'mideast_africa', aliases: Object.freeze(['Niger', '니아메']) }),
    Object.freeze({ code: 'NG', name: '나이지리아', flag: '🇳🇬', region: 'mideast_africa', aliases: Object.freeze(['Nigeria', '라고스', 'Lagos', '아부자']) }),
    Object.freeze({ code: 'PS', name: '팔레스타인', flag: '🇵🇸', region: 'mideast_africa', aliases: Object.freeze(['Palestine', '베들레헴', '라말라']) }),
    Object.freeze({ code: 'RE', name: '레위니옹', flag: '🇷🇪', region: 'mideast_africa', aliases: Object.freeze(['Reunion', 'Réunion', '생드니']) }),
    Object.freeze({ code: 'RU', name: '러시아', flag: '🇷🇺', region: 'europe', aliases: Object.freeze(['Russia', '모스크바', 'Moscow', '상트페테르부르크', '블라디보스토크', '이르쿠츠크', '바이칼']) }),
    Object.freeze({ code: 'SB', name: '솔로몬 제도', flag: '🇸🇧', region: 'oceania', aliases: Object.freeze(['솔로몬제도', 'Solomon Islands', '호니아라']) }),
    Object.freeze({ code: 'SD', name: '수단', flag: '🇸🇩', region: 'mideast_africa', aliases: Object.freeze(['Sudan', '하르툼']) }),
    Object.freeze({ code: 'SL', name: '시에라리온', flag: '🇸🇱', region: 'mideast_africa', aliases: Object.freeze(['Sierra Leone', '프리타운']) }),
    Object.freeze({ code: 'SO', name: '소말리아', flag: '🇸🇴', region: 'mideast_africa', aliases: Object.freeze(['Somalia', '모가디슈']) }),
    Object.freeze({ code: 'SR', name: '수리남', flag: '🇸🇷', region: 'americas', aliases: Object.freeze(['Suriname', '파라마리보']) }),
    Object.freeze({ code: 'SS', name: '남수단', flag: '🇸🇸', region: 'mideast_africa', aliases: Object.freeze(['South Sudan', '주바']) }),
    Object.freeze({ code: 'SY', name: '시리아', flag: '🇸🇾', region: 'mideast_africa', aliases: Object.freeze(['Syria', '다마스쿠스', '알레포']) }),
    Object.freeze({ code: 'SZ', name: '에스와티니', flag: '🇸🇿', region: 'mideast_africa', aliases: Object.freeze(['스와질란드', 'Eswatini', 'Swaziland', '음바바네']) }),
    Object.freeze({ code: 'TD', name: '차드', flag: '🇹🇩', region: 'mideast_africa', aliases: Object.freeze(['Chad', '은자메나']) }),
    Object.freeze({ code: 'TG', name: '토고', flag: '🇹🇬', region: 'mideast_africa', aliases: Object.freeze(['Togo', '로메']) }),
    Object.freeze({ code: 'TM', name: '투르크메니스탄', flag: '🇹🇲', region: 'south_central_asia', aliases: Object.freeze(['Turkmenistan', '아시가바트']) }),
    Object.freeze({ code: 'TO', name: '통가', flag: '🇹🇴', region: 'oceania', aliases: Object.freeze(['Tonga', '누쿠알로파']) }),
    Object.freeze({ code: 'TT', name: '트리니다드토바고', flag: '🇹🇹', region: 'americas', aliases: Object.freeze(['트리니다드 토바고', 'Trinidad and Tobago', '포트오브스페인']) }),
    Object.freeze({ code: 'UA', name: '우크라이나', flag: '🇺🇦', region: 'europe', aliases: Object.freeze(['Ukraine', '키이우', '키예프', 'Kyiv', '르비우', '오데사']) }),
    Object.freeze({ code: 'VE', name: '베네수엘라', flag: '🇻🇪', region: 'americas', aliases: Object.freeze(['Venezuela', '카라카스', 'Caracas', '엔젤폭포']) }),
    Object.freeze({ code: 'XK', name: '코소보', flag: '🇽🇰', region: 'europe', aliases: Object.freeze(['Kosovo', '프리슈티나']) }),
    Object.freeze({ code: 'YE', name: '예멘', flag: '🇾🇪', region: 'mideast_africa', aliases: Object.freeze(['Yemen', '사나', '소코트라']) })
  ]);

  const SAMPLE_PREVIEW_VISITS = Object.freeze([
    Object.freeze({
      id: 'sample-visit-gangneung',
      regionId: 'kr-32-01',
      regionName: '강릉시',
      date: '2026-08-15',
      oneLine: '[예시] 경포 해변 새벽 산책과 진한 커피 한 잔',
      companion: '혼자',
      mood: '평온',
      tags: Object.freeze(['바다', '카페', '음식']),
      signals: Object.freeze({ revisit: true, recommend: true }),
      source: 'sample',
      isSample: true
    }),
    Object.freeze({
      id: 'sample-visit-jeju',
      regionId: 'kr-39-02',
      regionName: '제주시',
      date: '2026-05-03',
      oneLine: '[예시] 애월 해안도로 노을과 고기국수',
      companion: '친구',
      mood: '힐링',
      tags: Object.freeze(['바다', '섬', '음식']),
      signals: Object.freeze({ revisit: true, recommend: false }),
      source: 'sample',
      isSample: true
    })
  ]);

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const UNSAFE_ID_RE = /[\s'"<>`\\;&]/;
  const SAFE_PHOTO_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
  const koreaMapData = () => root.SulsulTravel?.KoreaMapData || (typeof require === 'function' ? require('./korea-map-data.js') : null);
  const worldSubregionsData = () => root.SulsulTravel?.WorldSubregionsData || (typeof require === 'function' ? (() => { try { return require('./world-subregions-data.js'); } catch (_) { return null; } })() : null);
  const countryCatalog = () => root.SulsulTravel?.CountryCatalog || (typeof require === 'function' ? require('./country-catalog.js') : null);
  const tripAdapter = () => root.SulsulTravel?.TripAdapter || (typeof require === 'function' ? require('./trip-adapter.js') : null);

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function cleanText(value, maxLen = 200) {
    return String(value == null ? '' : value).trim().slice(0, maxLen);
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

  function utf8Hex(str) {
    const enc = encodeURIComponent(String(str || ''));
    let out = '';
    for (let i = 0; i < enc.length; i++) {
      if (enc[i] === '%' && i + 2 < enc.length) {
        out += enc.slice(i + 1, i + 3).toLowerCase();
        i += 2;
      } else {
        out += enc.charCodeAt(i).toString(16).padStart(2, '0');
      }
    }
    return out;
  }

  function toAsciiSlug(raw) {
    const norm = cleanText(raw, 80).toLowerCase();
    if (/^[a-z0-9-]+$/.test(norm)) return norm;
    return `u${utf8Hex(norm)}`;
  }

  function makeSafeId(prefix, raw) {
    const p = cleanText(prefix, 20).replace(/[^a-zA-Z0-9:_-]/g, '') || 'id';
    const body = raw ? toAsciiSlug(raw) : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    return `${p}-${body}`;
  }

  function isSafeId(id) {
    return typeof id === 'string' && id.length > 0 && id.length <= 160 && !UNSAFE_ID_RE.test(id);
  }

  function normalizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    const seen = new Set();
    const list = [];
    for (const raw of tags) {
      const t = cleanText(raw, 24).replace(/^#/, '');
      if (t && !seen.has(t)) {
        seen.add(t);
        list.push(t);
      }
    }
    return list;
  }

  function normalizeCoords(coords) {
    if (!coords || typeof coords !== 'object' || Array.isArray(coords)) return null;
    const lat = Number(coords.lat);
    const lng = Number(coords.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat: Math.round(lat * 100000) / 100000, lng: Math.round(lng * 100000) / 100000 };
  }

  const LOCATION_SOURCES = new Set(['gps', 'google_maps', 'map', 'manual']);
  const normalizeVisitDatePrecision = raw => raw === 'month' ? 'month' : 'day';
  const normalizeLocationSource = raw => LOCATION_SOURCES.has(raw) ? raw : 'manual';

  function formatVisitDate(visit) {
    const raw = typeof visit === 'string' ? visit : visit?.date;
    const precision = typeof visit === 'object' ? visit?.datePrecision : 'day';
    const text = cleanText(raw, 20);
    if (precision === 'month' && /^\d{4}-\d{2}/.test(text)) {
      const [y, m] = text.split('-');
      return `${y}년 ${Number(m)}월`;
    }
    return text || '날짜 미기재';
  }

  function emptyState() {
    return {
      schemaVersion: 1,
      customRegions: [],
      regionMeta: {},
      visits: [],
      wishlist: [],
      updatedAt: ''
    };
  }

  function assertSafeObject(obj, label) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    for (const key of Object.keys(obj)) {
      if (FORBIDDEN_KEYS.has(key)) throw new Error(`지원하지 않는 ${label} 필드입니다.`);
    }
  }

  function normalizePlaceState(raw) {
    if (raw == null) return emptyState();
    if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('지역 기록 데이터 형식을 확인해 주세요.');
    assertSafeObject(raw, '지역 기록');
    if (raw.schemaVersion != null && raw.schemaVersion !== 1) {
      throw new Error('지원하지 않는 지역 기록 백업 버전입니다.');
    }

    const customRegions = [];
    const seenCustom = new Set();
    for (const r of Array.isArray(raw.customRegions) ? raw.customRegions : []) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
      assertSafeObject(r, '사용자 지역');
      const name = cleanText(r.name, 60);
      const id = isSafeId(r.id) ? r.id : makeSafeId('custom', name);
      if (!name || seenCustom.has(id)) continue;
      seenCustom.add(id);
      const level = ['country', 'city', 'district'].includes(r.level) ? r.level : 'district';
      const parentId = isSafeId(r.parentId) ? r.parentId : 'country:KR';
      customRegions.push({
        id,
        name,
        parentId,
        level,
        countryCode: cleanText(r.countryCode, 8).toUpperCase() || 'KR',
        countryName: cleanText(r.countryName, 60) || '대한민국',
        sidoId: isSafeId(r.sidoId) ? r.sidoId : (parentId.startsWith('kr-') ? parentId.slice(0, 5) : null),
        coords: normalizeCoords(r.coords),
        tags: normalizeTags(r.tags),
        isCustom: true,
        isSample: Boolean(r.isSample)
      });
    }

    const regionMeta = {};
    if (raw.regionMeta && typeof raw.regionMeta === 'object' && !Array.isArray(raw.regionMeta)) {
      assertSafeObject(raw.regionMeta, '지역 메타');
      for (const [regionId, meta] of Object.entries(raw.regionMeta)) {
        if (FORBIDDEN_KEYS.has(regionId)) throw new Error('지원하지 않는 지역 메타 필드입니다.');
        if (!isSafeId(regionId) || !meta || typeof meta !== 'object' || Array.isArray(meta)) continue;
        assertSafeObject(meta, '지역 메타 항목');
        const tags = normalizeTags(meta.tags);
        const coords = normalizeCoords(meta.coords);
        const hasTagsOverride = Array.isArray(meta.tags);
        if (hasTagsOverride || coords) {
          regionMeta[regionId] = {
            ...(hasTagsOverride ? { tags } : {}),
            ...(coords ? { coords } : {})
          };
        }
      }
    }

    const visits = [];
    const seenVisits = new Set();
    for (const v of Array.isArray(raw.visits) ? raw.visits : []) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      assertSafeObject(v, '방문 기록');
      const regionId = cleanText(v.regionId, 160);
      if (!isSafeId(regionId)) continue;
      const id = isSafeId(v.id) ? v.id : makeSafeId('visit');
      if (seenVisits.has(id)) continue;
      seenVisits.add(id);
      const photo = typeof v.photo === 'string' && SAFE_PHOTO_RE.test(v.photo) ? v.photo : '';
      const rawSignals = (v.signals && typeof v.signals === 'object' && !Array.isArray(v.signals)) ? v.signals : {};
      visits.push({
        id,
        regionId,
        date: normalizeDateKey(v.date),
        datePrecision: normalizeVisitDatePrecision(v.datePrecision),
        oneLine: cleanText(v.oneLine, 240),
        spotName: cleanText(v.spotName, 80),
        coords: normalizeCoords(v.coords),
        locationSource: normalizeLocationSource(v.locationSource),
        photo,
        companion: cleanText(v.companion, 24),
        mood: cleanText(v.mood, 24),
        signals: {
          revisit: Boolean(rawSignals.revisit),
          recommend: Boolean(rawSignals.recommend)
        },
        tripId: isSafeId(v.tripId) ? v.tripId : '',
        source: 'manual',
        isSample: Boolean(v.isSample),
        createdAt: cleanText(v.createdAt, 40) || new Date().toISOString(),
        updatedAt: cleanText(v.updatedAt, 40) || new Date().toISOString()
      });
    }

    const wishlist = [];
    const seenWish = new Set();
    for (const w of Array.isArray(raw.wishlist) ? raw.wishlist : []) {
      if (!w || typeof w !== 'object' || Array.isArray(w)) continue;
      assertSafeObject(w, '찜 지역');
      const regionId = cleanText(w.regionId, 160);
      if (!isSafeId(regionId) || seenWish.has(regionId)) continue;
      seenWish.add(regionId);
      wishlist.push({
        regionId,
        reason: cleanText(w.reason, 160),
        isSample: Boolean(w.isSample),
        createdAt: cleanText(w.createdAt, 40) || new Date().toISOString()
      });
    }

    return {
      schemaVersion: 1,
      customRegions,
      regionMeta,
      visits,
      wishlist,
      updatedAt: cleanText(raw.updatedAt, 40)
    };
  }

  function buildCatalog(placeState = null) {
    const state = placeState && placeState.schemaVersion === 1 ? placeState : normalizePlaceState(placeState);
    const mapData = koreaMapData();
    const cat = countryCatalog();
    const countries = cat?.COUNTRY_DATABASE || [];
    const byId = new Map();
    const all = [];
    const sidoById = new Map();
    const sigunguById = new Map();

    const register = region => {
      const meta = state.regionMeta[region.id];
      const merged = meta
        ? {
            ...region,
            tags: Array.isArray(meta.tags) ? [...meta.tags] : [...(region.tags || [])],
            coords: meta.coords || region.coords || null
          }
        : { ...region, tags: [...(region.tags || [])] };
      byId.set(merged.id, merged);
      all.push(merged);
      return merged;
    };

    // 1. 국가 레벨 (CountryCatalog)
    for (const c of countries) {
      const code = String(c.code || '').toUpperCase();
      if (!code) continue;
      const countryId = `country:${code}`;
      register({
        id: countryId,
        name: c.name,
        parentId: null,
        level: 'country',
        countryCode: code,
        countryName: c.name,
        flag: c.flag || '🌎',
        macroRegion: c.region || 'other',
        aliases: [...(c.aliases || [])],
        coords: null,
        tags: [],
        pathLabel: c.name,
        isCustom: false,
        isSample: false
      });

      // 해외 대표 도시 및 세부 행정구역(도도부현·주·레지옹) 레벨
      if (code !== 'KR') {
        const ws = worldSubregionsData();
        for (const sub of ws?.subregionsOfCountry?.(code) || []) {
          if (byId.has(sub.id)) continue;
          register({
            id: sub.id,
            name: sub.name,
            shortName: sub.shortName,
            parentId: countryId,
            level: 'district',
            countryCode: code,
            countryName: c.name,
            flag: c.flag || '🌎',
            macroRegion: c.region || 'other',
            subregionId: sub.id,
            aliases: [...(sub.aliases || [])],
            coords: { lat: sub.lat, lng: sub.lng },
            tags: [],
            pathLabel: `${c.name} > ${sub.name}`,
            isSubregion: true,
            isCustom: false,
            isSample: false
          });
        }
        for (const cityName of c.popularCities || []) {
          const cid = `intl:${code}:${toAsciiSlug(cityName)}`;
          if (byId.has(cid)) continue;
          const subregionId = ws?.subregionForCity?.(code, cityName) || null;
          const sub = subregionId ? ws?.subregionOf?.(subregionId) : null;
          register({
            id: cid,
            name: cityName,
            parentId: countryId,
            level: 'city',
            countryCode: code,
            countryName: c.name,
            flag: c.flag || '🌎',
            macroRegion: c.region || 'other',
            subregionId,
            aliases: [],
            coords: null,
            tags: [],
            pathLabel: sub ? `${c.name} > ${sub.name} > ${cityName}` : `${c.name} > ${cityName}`,
            isCustom: false,
            isSample: false
          });
        }
      }
    }

    // 1-2. 세계 지도 전용 추가 국가·지역 (CountryCatalog 미등록 58개국)
    for (const c of EXTRA_WORLD_COUNTRIES) {
      const code = String(c.code || '').toUpperCase();
      if (!code) continue;
      const countryId = `country:${code}`;
      if (byId.has(countryId)) continue;
      register({
        id: countryId,
        name: c.name,
        parentId: null,
        level: 'country',
        countryCode: code,
        countryName: c.name,
        flag: c.flag || '🌎',
        macroRegion: c.region || 'other',
        aliases: [...(c.aliases || [])],
        coords: null,
        tags: [],
        pathLabel: c.name,
        isCustom: false,
        isSample: false
      });
    }

    // 2. 국내 17개 시·도 (city) & 250개 시·군·구 (district)
    if (mapData) {
      for (const s of mapData.sidos || []) {
        const reg = register({
          id: s.id,
          name: s.name,
          rawName: s.rawName,
          shortName: s.shortName,
          parentId: 'country:KR',
          level: 'city',
          countryCode: 'KR',
          countryName: '대한민국',
          flag: '🇰🇷',
          sidoId: s.id,
          aliases: [...(s.aliases || []), s.rawName],
          coords: null,
          tags: [],
          pathLabel: `대한민국 > ${s.name}`,
          isCustom: false,
          isSample: false
        });
        sidoById.set(reg.id, reg);
      }

      for (const g of mapData.sigungus || []) {
        const reg = register({
          id: g.id,
          name: g.name,
          rawName: g.rawName,
          shortName: g.shortName,
          parentId: g.sidoId,
          level: 'district',
          countryCode: 'KR',
          countryName: '대한민국',
          flag: '🇰🇷',
          sidoId: g.sidoId,
          sidoName: g.sidoName,
          sidoShortName: g.sidoShortName,
          aliases: g.rawName !== g.name ? [g.rawName, g.shortName] : [g.shortName],
          coords: null,
          tags: [...(g.defaultTags || [])],
          pathLabel: `대한민국 > ${g.sidoName} > ${g.name}`,
          isCustom: false,
          isSample: false
        });
        sigunguById.set(reg.id, reg);
      }
    }

    // 3. 사용자 추가 지역
    for (const cr of state.customRegions || []) {
      const parent = byId.get(cr.parentId);
      const pathLabel = parent ? `${parent.pathLabel} > ${cr.name}` : `${cr.countryName || '대한민국'} > ${cr.name}`;
      register({
        ...cr,
        flag: parent?.flag || (cr.countryCode === 'KR' ? '🇰🇷' : '🌎'),
        aliases: [],
        pathLabel
      });
    }

    return { byId, all, sidoById, sigunguById };
  }

  function getRegionById(regionId, placeState = null, catalog = null) {
    if (!regionId) return null;
    const cat = catalog || buildCatalog(placeState);
    return cat.byId.get(regionId) || null;
  }

  function matchKoreaRegion(rawInput, catalog = null) {
    const text = cleanText(rawInput, 80);
    if (!text) return null;
    const cat = catalog || buildCatalog();
    const mapData = koreaMapData();
    if (!mapData) return null;

    const clean = text.replace(/\s+/g, ' ').trim();
    const low = clean.toLowerCase();

    // 1. 직접 ID 입력
    if (cat.byId.has(clean)) return cat.byId.get(clean);

    // 2. 시·도 + 시·군·구 복합 표기 (예: '강원 고성', '서울 중구', '부산 해운대', '경기 수원시 팔달구')
    for (const s of mapData.sidos || []) {
      const tokens = [s.name, s.rawName, s.shortName, ...(s.aliases || [])];
      for (const tok of tokens) {
        if (clean.startsWith(`${tok} `) || clean.startsWith(`${tok}>`)) {
          const rest = clean.slice(tok.length).replace(/^[\s>·]+/, '').trim();
          if (rest) {
            const matchedSub = matchSigunguWithinSido(rest, s.id, cat);
            if (matchedSub) return matchedSub;
          }
        }
      }
    }

    // 3. 전국 250개 시·군·구 정확 일치 또는 유일한 일반구('시 구'의 뒷부분 예: '분당구', '완산구') 일치
    for (const g of mapData.sigungus || []) {
      if (g.name === clean || g.rawName === clean) {
        return cat.byId.get(g.id);
      }
    }
    const guMatches = [];
    for (const g of mapData.sigungus || []) {
      if (!g.rawName.includes(' ')) continue;
      const parts = g.rawName.split(/\s+/);
      const gu = parts[parts.length - 1];
      const guBase = gu.length > 2 ? gu.replace(/구$/, '') : gu;
      if (gu === clean || guBase === clean) guMatches.push(g);
    }
    if (guMatches.length === 1) return cat.byId.get(guMatches[0].id);

    // 4. 접미사(시·군·구) 제외 유일 일치 (동명이구인 고성·중구·서구·남구·동구·북구·강서는 제외)
    const stripped = clean.replace(/[시군구]$/, '');
    if (stripped.length >= 2) {
      const exactStripped = [];
      for (const g of mapData.sigungus || []) {
        if (g.rawName.includes(' ')) continue;
        const gBase = g.rawName.length > 2 ? g.rawName.replace(/[시군구]$/, '') : g.rawName;
        if (gBase === stripped || g.rawName === `${clean}시` || g.rawName === `${clean}군`) {
          exactStripped.push(g);
        }
      }
      if (exactStripped.length === 1) return cat.byId.get(exactStripped[0].id);
    }

    // 4-2. 일반구로 나뉜 대도시명('전주', '수원', '창원', '청주' 등) -> 소속 시·도로 안전 매핑
    const splitCitySidoIds = new Set();
    for (const g of mapData.sigungus || []) {
      if (!g.rawName.includes(' ')) continue;
      const city = g.rawName.split(/\s+/)[0];
      const cityBase = city.length > 2 ? city.replace(/시$/, '') : city;
      if (city === clean || cityBase === stripped) splitCitySidoIds.add(g.sidoId);
    }
    if (splitCitySidoIds.size === 1) {
      const [onlySidoId] = splitCitySidoIds;
      return cat.byId.get(onlySidoId);
    }

    // 5. 세종 특별 호환
    if (low === '세종' || low === '세종시' || low === '세종특별자치시') {
      return cat.byId.get('kr-29-01') || cat.byId.get('kr-29');
    }

    // 6. 시·도 명칭 / 별칭 일치 (예: '서울', '부산', '제주', '강원', '경기도')
    for (const s of mapData.sidos || []) {
      const candidates = [s.name, s.rawName, s.shortName, ...(s.aliases || [])];
      if (candidates.some(c => c.toLowerCase() === low)) {
        return cat.byId.get(s.id);
      }
    }

    return null;
  }

  function matchSigunguWithinSido(query, sidoId, catalog) {
    const q = cleanText(query, 60);
    if (!q) return null;
    const candidates = catalog.all.filter(r => r.level === 'district' && r.sidoId === sidoId);
    let hit = candidates.find(r => r.name === q || r.rawName === q || r.shortName === q);
    if (hit) return hit;
    const qBase = q.length > 2 ? q.replace(/[시군구]$/, '') : q;
    const partials = candidates.filter(r => {
      const rBase = (r.rawName || r.name).replace(/[시군구]$/, '');
      return rBase === qBase || r.name.includes(q);
    });
    return partials.length === 1 ? partials[0] : null;
  }

  function searchRegions(query, { placeState = null, level = 'all', countryCode = 'all', limit = 30 } = {}, catalog = null) {
    const cat = catalog || buildCatalog(placeState);
    const q = cleanText(query, 80).toLowerCase();
    const shortLatin = /^[a-z]{1,2}$/.test(q);
    const wordRe = shortLatin ? new RegExp(`(?:^|[^a-z])${q}(?:$|[^a-z])`, 'i') : null;
    const cityAliasTargets = q && Object.prototype.hasOwnProperty.call(CITY_ALIASES, q) ? new Set(CITY_ALIASES[q]) : null;
    const list = [];

    for (const r of cat.all) {
      if (level !== 'all' && r.level !== level) continue;
      if (countryCode !== 'all' && r.countryCode !== countryCode) continue;
      let score = 0;
      if (!q) {
        score = r.isCustom ? 3 : (r.countryCode === 'KR' && r.level === 'district' ? 2 : 1);
      } else {
        const nameLow = r.name.toLowerCase();
        const rawLow = String(r.rawName || '').toLowerCase();
        const shortLow = String(r.shortName || '').toLowerCase();
        const pathLow = String(r.pathLabel || '').toLowerCase();
        const aliasHit = (r.aliases || []).some(a => {
          const al = String(a).toLowerCase();
          return wordRe ? wordRe.test(al) : al.includes(q);
        });
        if (cityAliasTargets && r.level === 'city' && cityAliasTargets.has(r.name)) score = 105;
        else if (nameLow === q || rawLow === q) score = 100;
        else if (shortLow === q) score = 92;
        else if (nameLow.startsWith(q) || rawLow.startsWith(q) || shortLow.startsWith(q)) score = 70;
        else if ((!shortLatin && (nameLow.includes(q) || rawLow.includes(q))) || aliasHit) score = 50;
        else if (!shortLatin && pathLow.includes(q)) score = 20;
        else continue;
        if (r.countryCode === 'KR') score += 5;
        if (r.level === 'district') score += 4;
      }
      list.push({ region: r, score });
    }

    list.sort((a, b) => b.score - a.score || a.region.name.localeCompare(b.region.name, 'ko'));
    return list.slice(0, limit).map(item => item.region);
  }

  function getFeaturedDomesticRegions(placeState = null, catalog = null) {
    const cat = catalog || buildCatalog(placeState);
    const out = [];
    for (const hint of FEATURED_DOMESTIC_IDS) {
      const hit = cat.all.find(r => r.level === 'district' && r.sidoId === hint.sidoId && r.name === hint.name);
      if (hit) out.push(hit);
    }
    return out;
  }

  function getFeaturedOverseasRegions(placeState = null, catalog = null) {
    const cat = catalog || buildCatalog(placeState);
    const out = [];
    for (const hint of FEATURED_OVERSEAS_HINTS) {
      const hit = cat.all.find(r => r.level === 'city' && r.countryCode === hint.code && r.name === hint.name);
      if (hit) out.push(hit);
    }
    return out;
  }

  function inferSidoId(cleanName, cat) {
    const mapData = koreaMapData();
    if (!mapData || !cleanName) return null;
    for (const s of mapData.sidos || []) {
      const tokens = [s.name, s.rawName, s.shortName, ...(s.aliases || [])].filter(Boolean);
      if (tokens.some(tok => cleanName === tok || cleanName.startsWith(`${tok} `) || cleanName.startsWith(`${tok}>`) || cleanName.startsWith(`${tok}·`))) {
        return s.id;
      }
    }
    const direct = matchKoreaRegion(cleanName, cat);
    if (direct?.sidoId) return direct.sidoId;
    for (const part of cleanName.split(/[\s>·]+/).filter(Boolean)) {
      const hit = matchKoreaRegion(part, cat);
      if (hit?.sidoId) return hit.sidoId;
    }
    return null;
  }

  function createCustomRegion(state, { name, parentId = 'country:KR', tags = [], coords = null }) {
    const next = normalizePlaceState(state);
    const cleanName = cleanText(name, 60);
    if (!cleanName) throw new Error('지역 이름을 입력해 주세요.');
    const cat = buildCatalog(next);
    const parent = cat.byId.get(parentId) || cat.byId.get('country:KR');
    const resolvedParentId = parent ? parent.id : 'country:KR';
    const countryCode = parent?.countryCode || 'KR';
    const countryName = parent?.countryName || '대한민국';
    const sidoId = parent?.sidoId || (resolvedParentId.startsWith('kr-') ? resolvedParentId.slice(0, 5) : (countryCode === 'KR' && resolvedParentId === 'country:KR' ? inferSidoId(cleanName, cat) : null));

    // 같은 부모 아래 동일 이름 지역이 이미 있으면 재사용
    const existing = cat.all.find(r =>
      (r.parentId === resolvedParentId || r.countryCode === countryCode) &&
      r.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      if (tags.length) {
        const prevTags = existing.tags || [];
        next.regionMeta[existing.id] = {
          ...(next.regionMeta[existing.id] || {}),
          tags: normalizeTags([...prevTags, ...tags])
        };
      }
      return { state: next, region: getRegionById(existing.id, next) };
    }

    const region = {
      id: makeSafeId('custom', `${countryCode}-${cleanName}-${Date.now().toString(36)}`),
      name: cleanName,
      parentId: resolvedParentId,
      level: parent?.level === 'country' && countryCode !== 'KR' ? 'city' : 'district',
      countryCode,
      countryName,
      sidoId,
      coords: normalizeCoords(coords),
      tags: normalizeTags(tags),
      isCustom: true,
      isSample: false
    };
    next.customRegions.push(region);
    next.updatedAt = new Date().toISOString();
    return { state: next, region: getRegionById(region.id, next) };
  }

  function setRegionTags(state, regionId, tags) {
    const next = normalizePlaceState(state);
    if (!isSafeId(regionId)) throw new Error('유효한 지역을 선택해 주세요.');
    next.regionMeta[regionId] = {
      ...(next.regionMeta[regionId] || {}),
      tags: normalizeTags(tags)
    };
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function toggleRegionTag(state, regionId, tagId) {
    const cat = buildCatalog(state);
    const region = cat.byId.get(regionId);
    const current = region ? [...(region.tags || [])] : normalizeTags(state?.regionMeta?.[regionId]?.tags || []);
    const idx = current.indexOf(tagId);
    if (idx >= 0) current.splice(idx, 1);
    else current.push(tagId);
    return setRegionTags(state, regionId, current);
  }

  function createVisit(state, input = {}) {
    const next = normalizePlaceState(state);
    const regionId = cleanText(input.regionId, 160);
    if (!isSafeId(regionId)) throw new Error('방문한 지역을 선택해 주세요.');
    const now = new Date().toISOString();
    const photo = typeof input.photo === 'string' && SAFE_PHOTO_RE.test(input.photo) ? input.photo : '';
    const visit = {
      id: makeSafeId('visit'),
      regionId,
      date: normalizeDateKey(input.date),
      datePrecision: normalizeVisitDatePrecision(input.datePrecision),
      oneLine: cleanText(input.oneLine, 240),
      spotName: cleanText(input.spotName, 80),
      coords: normalizeCoords(input.coords),
      locationSource: normalizeLocationSource(input.locationSource),
      photo,
      companion: cleanText(input.companion, 24),
      mood: cleanText(input.mood, 24),
      signals: {
        revisit: Boolean(input.revisit ?? input.signals?.revisit),
        recommend: Boolean(input.recommend ?? input.signals?.recommend)
      },
      tripId: isSafeId(input.tripId) ? input.tripId : '',
      source: 'manual',
      isSample: false,
      createdAt: now,
      updatedAt: now
    };
    next.visits.push(visit);

    if (Array.isArray(input.tags)) {
      next.regionMeta[regionId] = {
        ...(next.regionMeta[regionId] || {}),
        tags: normalizeTags(input.tags)
      };
    }
    if (input.wishlist === true && !next.wishlist.some(w => w.regionId === regionId && !w.isSample)) {
      next.wishlist.push({
        regionId,
        reason: cleanText(input.wishlistReason, 160),
        isSample: false,
        createdAt: now
      });
    }
    next.updatedAt = now;
    return { state: next, visit };
  }

  function updateVisit(state, visitId, patch = {}) {
    const next = normalizePlaceState(state);
    const idx = next.visits.findIndex(v => v.id === visitId);
    if (idx < 0) throw new Error('수정할 방문 기록을 찾지 못했습니다.');
    const prev = next.visits[idx];
    const signals = patch.signals || {};
    next.visits[idx] = {
      ...prev,
      ...(patch.date !== undefined ? { date: normalizeDateKey(patch.date) } : {}),
      ...(patch.datePrecision !== undefined ? { datePrecision: normalizeVisitDatePrecision(patch.datePrecision) } : {}),
      ...(patch.oneLine !== undefined ? { oneLine: cleanText(patch.oneLine, 240) } : {}),
      ...(patch.spotName !== undefined ? { spotName: cleanText(patch.spotName, 80) } : {}),
      ...(patch.coords !== undefined ? { coords: normalizeCoords(patch.coords) } : {}),
      ...(patch.locationSource !== undefined ? { locationSource: normalizeLocationSource(patch.locationSource) } : {}),
      ...(patch.photo !== undefined ? { photo: typeof patch.photo === 'string' && SAFE_PHOTO_RE.test(patch.photo) ? patch.photo : '' } : {}),
      ...(patch.companion !== undefined ? { companion: cleanText(patch.companion, 24) } : {}),
      ...(patch.mood !== undefined ? { mood: cleanText(patch.mood, 24) } : {}),
      ...(patch.tripId !== undefined ? { tripId: isSafeId(patch.tripId) ? patch.tripId : '' } : {}),
      signals: {
        revisit: patch.revisit !== undefined ? Boolean(patch.revisit) : (signals.revisit !== undefined ? Boolean(signals.revisit) : prev.signals.revisit),
        recommend: patch.recommend !== undefined ? Boolean(patch.recommend) : (signals.recommend !== undefined ? Boolean(signals.recommend) : prev.signals.recommend)
      },
      updatedAt: new Date().toISOString()
    };
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function deleteVisit(state, visitId) {
    const next = normalizePlaceState(state);
    next.visits = next.visits.filter(v => v.id !== visitId);
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function toggleWishlist(state, regionId, { reason = '', desired = null } = {}) {
    const next = normalizePlaceState(state);
    if (!isSafeId(regionId)) throw new Error('유효한 지역을 선택해 주세요.');
    const existingIdx = next.wishlist.findIndex(w => w.regionId === regionId && !w.isSample);
    const shouldAdd = desired === null ? existingIdx < 0 : Boolean(desired);
    if (shouldAdd && existingIdx < 0) {
      next.wishlist.push({
        regionId,
        reason: cleanText(reason, 160),
        isSample: false,
        createdAt: new Date().toISOString()
      });
    } else if (!shouldAdd && existingIdx >= 0) {
      next.wishlist.splice(existingIdx, 1);
    } else if (shouldAdd && existingIdx >= 0 && reason !== undefined) {
      next.wishlist[existingIdx].reason = cleanText(reason, 160);
    }
    next.updatedAt = new Date().toISOString();
    return { state: next, wishlisted: shouldAdd };
  }

  function setWishlistReason(state, regionId, reason) {
    const next = normalizePlaceState(state);
    if (!isSafeId(regionId)) throw new Error('유효한 지역을 선택해 주세요.');
    const item = next.wishlist.find(w => w.regionId === regionId && !w.isSample);
    if (item) {
      item.reason = cleanText(reason, 160);
    } else {
      next.wishlist.push({
        regionId,
        reason: cleanText(reason, 160),
        isSample: false,
        createdAt: new Date().toISOString()
      });
    }
    next.updatedAt = new Date().toISOString();
    return next;
  }

  // 기존 완료 여행에서 방문 지역 자동 도출 (원본 여행 배열·객체 무수정)
  function deriveVisitsFromTrips(trips = [], placeState = null, catalog = null) {
    const cat = catalog || buildCatalog(placeState);
    const countryCat = countryCatalog();
    const adapter = tripAdapter();
    const derived = [];
    const list = Array.isArray(trips) ? trips : [];

    for (const trip of list) {
      if (!trip || typeof trip !== 'object') continue;
      if (trip.isSample === true || trip.legacyExampleRetired === true) continue;
      const stage = adapter?.resolveTripStage ? adapter.resolveTripStage(trip) : (trip.status || 'planned');
      if (stage !== 'completed') continue;

      const tripId = isSafeId(trip.id) ? trip.id : '';
      if (!tripId) continue;

      const matchedRegions = new Map();
      const rawCities = [];
      for (const c of Array.isArray(trip.cities) ? trip.cities : []) {
        if (typeof c === 'string' && c.trim()) rawCities.push(c.trim());
      }
      for (const d of Array.isArray(trip.days) ? trip.days : []) {
        if (d && typeof d.city === 'string' && d.city.trim()) rawCities.push(d.city.trim());
      }

      const rawCountries = [];
      for (const c of Array.isArray(trip.countries) ? trip.countries : []) {
        if (typeof c === 'string' && c.trim()) rawCountries.push(c.trim());
      }
      if (!rawCountries.length && typeof trip.country === 'string' && trip.country.trim()) {
        rawCountries.push(trip.country.trim());
      }

      const resolvedCountryCodesWithCities = new Set();
      const ownCountries = rawCountries.map(name => countryCat?.resolveCanonicalCountry?.(name)?.country).filter(Boolean);

      // 1) 도시명 우선 매칭 (국내 시군구/시도 또는 해외 도시)
      for (const rawCity of rawCities) {
        const krHit = matchKoreaRegion(rawCity, cat);
        if (krHit) {
          matchedRegions.set(krHit.id, krHit);
          resolvedCountryCodesWithCities.add('KR');
          continue;
        }
        // 사하라·이과수처럼 여러 나라에 있는 이름은 이 여행의 나라로 읽는다. v3.0.1까지는 모로코 사하라가 튀니지에 다녀온 것으로 남았다.
        const canonical = countryCat?.resolvePlace?.(rawCity, ownCountries);
        if (canonical && canonical.country?.code) {
          const code = String(canonical.country.code).toUpperCase();
          if (code === 'KR') {
            const krSub = canonical.extractedCity ? matchKoreaRegion(canonical.extractedCity, cat) : null;
            if (krSub) {
              matchedRegions.set(krSub.id, krSub);
              resolvedCountryCodesWithCities.add('KR');
            }
            continue;
          }
          const cityLabel = canonical.extractedCity || rawCity;
          const intlId = `intl:${code}:${toAsciiSlug(cityLabel)}`;
          const known = cat.byId.get(intlId) || {
            id: intlId,
            name: cityLabel,
            parentId: `country:${code}`,
            level: 'city',
            countryCode: code,
            countryName: canonical.country.name,
            flag: canonical.country.flag || '🌎',
            pathLabel: `${canonical.country.name} > ${cityLabel}`,
            tags: [],
            isVirtualDerived: true
          };
          matchedRegions.set(known.id, known);
          resolvedCountryCodesWithCities.add(code);
          continue;
        }

        // 여행의 대표 국가가 비한국 단일 국가면 그 국가의 도시로 도출
        const firstNonKr = ownCountries.find(ci => ci.code && ci.code !== 'KR');
        if (firstNonKr) {
          const code = String(firstNonKr.code).toUpperCase();
          const intlId = `intl:${code}:${toAsciiSlug(rawCity)}`;
          const known = cat.byId.get(intlId) || {
            id: intlId,
            name: rawCity,
            parentId: `country:${code}`,
            level: 'city',
            countryCode: code,
            countryName: firstNonKr.name,
            flag: firstNonKr.flag || '🌎',
            pathLabel: `${firstNonKr.name} > ${rawCity}`,
            tags: [],
            isVirtualDerived: true
          };
          matchedRegions.set(known.id, known);
          resolvedCountryCodesWithCities.add(code);
        }
      }

      // 2) 하위 도시가 도출되지 않은 국가만 국가 레벨로 도출
      for (const rawCountry of rawCountries) {
        const krDirect = matchKoreaRegion(rawCountry, cat);
        if (krDirect && krDirect.level !== 'country') {
          matchedRegions.set(krDirect.id, krDirect);
          resolvedCountryCodesWithCities.add('KR');
          continue;
        }
        const canonical = countryCat?.resolveCanonicalCountry?.(rawCountry);
        if (canonical && canonical.country?.code) {
          const code = String(canonical.country.code).toUpperCase();
          if (canonical.extractedCity) {
            if (code === 'KR') {
              const krSub = matchKoreaRegion(canonical.extractedCity, cat);
              if (krSub) {
                matchedRegions.set(krSub.id, krSub);
                resolvedCountryCodesWithCities.add('KR');
                continue;
              }
            } else {
              const intlId = `intl:${code}:${toAsciiSlug(canonical.extractedCity)}`;
              const known = cat.byId.get(intlId) || {
                id: intlId,
                name: canonical.extractedCity,
                parentId: `country:${code}`,
                level: 'city',
                countryCode: code,
                countryName: canonical.country.name,
                flag: canonical.country.flag || '🌎',
                pathLabel: `${canonical.country.name} > ${canonical.extractedCity}`,
                tags: [],
                isVirtualDerived: true
              };
              matchedRegions.set(known.id, known);
              resolvedCountryCodesWithCities.add(code);
              continue;
            }
          }
          if (!resolvedCountryCodesWithCities.has(code)) {
            const countryReg = cat.byId.get(`country:${code}`);
            if (countryReg) matchedRegions.set(countryReg.id, countryReg);
          }
        } else {
          const lowRaw = rawCountry.toLowerCase();
          const extraCountry = cat.all.find(r =>
            r.level === 'country' &&
            !resolvedCountryCodesWithCities.has(r.countryCode) &&
            (r.name.toLowerCase() === lowRaw || (r.aliases || []).some(a => String(a).toLowerCase() === lowRaw))
          );
          if (extraCountry) matchedRegions.set(extraCountry.id, extraCountry);
        }
      }

      const startDate = cleanText(trip.startDate, 20);
      const endDate = cleanText(trip.endDate, 20);
      const displayDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
        ? startDate
        : (/^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : '');

      for (const region of matchedRegions.values()) {
        derived.push({
          id: `derived:${tripId}:${region.id}`,
          regionId: region.id,
          regionName: region.name,
          date: displayDate,
          endDate: /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : displayDate,
          oneLine: cleanText(trip.title, 120) || '완료한 여행',
          photo: '',
          companion: '',
          mood: '',
          signals: { revisit: false, recommend: false },
          tripId,
          tripTitle: cleanText(trip.title, 120),
          source: 'derived',
          isSample: false,
          virtualRegion: region.isVirtualDerived ? region : null
        });
      }
    }

    return derived;
  }

  function isAncestorRegion(ancestorId, childId, catalog) {
    let cur = catalog.byId.get(childId);
    let guard = 0;
    while (cur && cur.parentId && guard++ < 5) {
      if (cur.parentId === ancestorId) return true;
      cur = catalog.byId.get(cur.parentId);
    }
    return false;
  }

  function isDateInRange(dateStr, startStr, endStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{4}-\d{2}-\d{2}$/.test(startStr)) return false;
    const end = /^\d{4}-\d{2}-\d{2}$/.test(endStr) && endStr >= startStr ? endStr : startStr;
    return dateStr >= startStr && dateStr <= end;
  }

  function resolveTimelineAndStats(placeState = null, trips = [], { includeDerived = true } = {}) {
    const state = normalizePlaceState(placeState);
    const cat = buildCatalog(state);
    const mapData = koreaMapData();

    // 예시 항목 분리 카운트 (절대 통계/지도에 섞지 않음)
    const sampleVisits = state.visits.filter(v => v.isSample === true);
    const sampleWishes = state.wishlist.filter(w => w.isSample === true);
    const sampleRegions = state.customRegions.filter(r => r.isSample === true);
    const sampleExcludedCount = sampleVisits.length + sampleWishes.length + sampleRegions.length;

    const manualVisits = state.visits
      .filter(v => v.isSample !== true)
      .filter(v => {
        const reg = cat.byId.get(v.regionId);
        return !reg || reg.isSample !== true;
      });

    const activeWishlist = state.wishlist
      .filter(w => w.isSample !== true)
      .filter(w => {
        const reg = cat.byId.get(w.regionId);
        return !reg || reg.isSample !== true;
      });

    const rawDerived = includeDerived ? deriveVisitsFromTrips(trips, state, cat) : [];
    const activeDerived = [];
    let dedupedDerivedCount = 0;

    for (const d of rawDerived) {
      if (d.virtualRegion && !cat.byId.has(d.regionId)) {
        cat.byId.set(d.regionId, d.virtualRegion);
        cat.all.push(d.virtualRegion);
      }
      const duplicatesManual = manualVisits.some(m => {
        if (m.regionId === d.regionId) {
          if (m.tripId && d.tripId && m.tripId === d.tripId) return true;
          if (d.date && isDateInRange(m.date, d.date, d.endDate)) return true;
        }
        if (m.tripId && d.tripId && m.tripId === d.tripId && isAncestorRegion(d.regionId, m.regionId, cat)) {
          return true;
        }
        return false;
      });
      if (duplicatesManual) {
        dedupedDerivedCount++;
      } else {
        activeDerived.push(d);
      }
    }

    const combinedVisits = [...manualVisits, ...activeDerived];
    const regionStates = new Map();

    const ensureRegionState = regionId => {
      if (!regionStates.has(regionId)) {
        const reg = cat.byId.get(regionId);
        regionStates.set(regionId, {
          regionId,
          region: reg || null,
          visited: false,
          manualCount: 0,
          derivedCount: 0,
          visitCount: 0,
          wishlisted: false,
          wishlistReason: '',
          revisit: false,
          recommend: false,
          tags: reg ? [...(reg.tags || [])] : [],
          latestDate: '',
          visits: []
        });
      }
      return regionStates.get(regionId);
    };

    for (const v of combinedVisits) {
      const entry = ensureRegionState(v.regionId);
      entry.visited = true;
      entry.visitCount++;
      if (v.source === 'manual') entry.manualCount++;
      else entry.derivedCount++;
      if (v.signals?.revisit) entry.revisit = true;
      if (v.signals?.recommend) entry.recommend = true;
      if (v.date && (!entry.latestDate || v.date > entry.latestDate)) entry.latestDate = v.date;
      entry.visits.push(v);
    }

    for (const w of activeWishlist) {
      const entry = ensureRegionState(w.regionId);
      entry.wishlisted = true;
      entry.wishlistReason = w.reason || '';
    }

    for (const entry of regionStates.values()) {
      entry.visits.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    }

    // 해외 주요국 세부 행정구역(도도부현·주·레지옹)별 상태 및 진행 현황
    const ws = worldSubregionsData();
    const subregionStates = new Map();
    const ensureSub = id => {
      if (!subregionStates.has(id)) {
        subregionStates.set(id, { visited: false, wishlisted: false, visitCount: 0, revisit: false, recommend: false, directVisited: false, cityVisitedCount: 0 });
      }
      return subregionStates.get(id);
    };
    for (const entry of regionStates.values()) {
      const reg = entry.region;
      if (!reg || reg.countryCode === 'KR' || !(entry.visited || entry.wishlisted)) continue;
      const subId = reg.subregionId || (reg.isSubregion ? reg.id : ws?.subregionForCity?.(reg.countryCode, reg.name));
      if (!subId) continue;
      const st = ensureSub(subId);
      if (entry.visited) {
        st.visited = true;
        st.visitCount += entry.visitCount;
        if (reg.isSubregion) st.directVisited = true;
        else st.cityVisitedCount++;
      }
      if (entry.wishlisted) st.wishlisted = true;
      if (entry.revisit) st.revisit = true;
      if (entry.recommend) st.recommend = true;
    }
    const countrySubregionProgress = new Map();
    for (const c of ws?.countries || []) {
      let visitedCount = 0;
      for (const sid of c.subregionIds) if (subregionStates.get(sid)?.visited) visitedCount++;
      countrySubregionProgress.set(c.code, { code: c.code, unitLabel: c.unitLabel, visitedCount, totalCount: c.subregionIds.length });
    }

    // 통계 지표 계산 (모두 비예시 · 통합 기준)
    const visitedRegions = [...regionStates.values()].filter(e => e.visited);
    const domesticSigunguVisited = visitedRegions.filter(e => e.region?.countryCode === 'KR' && e.region?.level === 'district' && !e.region?.isCustom).length;
    const domesticCustomVisited = visitedRegions.filter(e => e.region?.countryCode === 'KR' && e.region?.isCustom).length;
    const domesticSidoOnlyVisited = visitedRegions.filter(e => e.region?.countryCode === 'KR' && e.region?.level === 'city').length;
    const overseasRegions = visitedRegions.filter(e => e.region && e.region.countryCode !== 'KR').length;

    // 17개 시·도별 진행 현황
    const sidoProgress = [];
    let domesticSidoVisited = 0;
    for (const s of mapData?.sidos || []) {
      const sidoState = regionStates.get(s.id);
      const hasSidoDirectVisit = Boolean(sidoState?.visited);
      const hasSidoWishlist = Boolean(sidoState?.wishlisted);
      let visitedSigunguCount = 0;
      let wishlistSigunguCount = 0;
      for (const gid of s.sigunguIds) {
        const gs = regionStates.get(gid);
        if (gs?.visited) visitedSigunguCount++;
        else if (gs?.wishlisted) wishlistSigunguCount++;
      }
      // 해당 시·도 하위 사용자 커스텀 방문 확인
      let customChildVisited = 0;
      for (const entry of visitedRegions) {
        if (entry.region?.isCustom && entry.region?.sidoId === s.id) customChildVisited++;
      }
      const isVisited = visitedSigunguCount > 0 || hasSidoDirectVisit || customChildVisited > 0;
      if (isVisited) domesticSidoVisited++;
      const status = isVisited ? 'visited' : ((wishlistSigunguCount > 0 || hasSidoWishlist) ? 'wishlist' : 'none');
      sidoProgress.push({
        sidoId: s.id,
        name: s.name,
        shortName: s.shortName,
        visitedSigunguCount,
        totalSigunguCount: s.sigunguIds.length,
        hasSidoDirectVisit,
        customChildVisited,
        wishlistCount: wishlistSigunguCount + (hasSidoWishlist ? 1 : 0),
        status
      });
    }

    // 종류 태그 분포 (방문한 비예시 지역 기준)
    const tagCounts = new Map();
    for (const entry of visitedRegions) {
      for (const tagId of entry.tags || []) {
        tagCounts.set(tagId, (tagCounts.get(tagId) || 0) + 1);
      }
    }
    const tagDistribution = [...tagCounts.entries()]
      .map(([id, count]) => {
        const info = PLACE_TAG_MAP.get(id);
        return { id, icon: info?.icon || '🏷️', label: info?.label || id, count };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'));

    // 끌림 신호 상위 지역 (점수 대신 끌림 신호 이유 중심 노출)
    const topAttractionRegions = [...regionStates.values()]
      .filter(e => e.revisit || e.recommend || e.wishlisted || e.visitCount >= 2)
      .map(e => {
        const strength = (e.revisit ? 3 : 0) + (e.recommend ? 2 : 0) + (e.wishlisted ? 2 : 0) + Math.min(3, e.visitCount);
        return {
          regionId: e.regionId,
          name: e.region?.name || e.regionId,
          pathLabel: e.region?.pathLabel || e.region?.name || e.regionId,
          flag: e.region?.flag || '📍',
          revisit: e.revisit,
          recommend: e.recommend,
          wishlisted: e.wishlisted,
          wishlistReason: e.wishlistReason,
          visited: e.visited,
          visitCount: e.visitCount,
          tags: e.tags || [],
          strength
        };
      })
      .sort((a, b) => b.strength - a.strength || b.visitCount - a.visitCount || a.name.localeCompare(b.name, 'ko'))
      .slice(0, 8);

    const basisLabel = includeDerived
      ? '예시 제외 · 완료 여행 도출 포함 · 수동 기록 우선 중복 통합'
      : '예시 제외 · 직접 기록한 방문만 집계';

    return {
      catalog: cat,
      visits: combinedVisits,
      manualVisits,
      derivedVisits: activeDerived,
      wishlist: activeWishlist,
      regionStates,
      subregionStates,
      countrySubregionProgress,
      sidoProgress,
      tagDistribution,
      topAttractionRegions,
      basis: {
        excludeSample: true,
        includeDerived,
        label: basisLabel
      },
      counts: {
        totalRegions: visitedRegions.length,
        domesticSigunguVisited,
        domesticSigunguTotal: mapData?.meta?.sigunguCount || 250,
        domesticSidoVisited,
        domesticSidoTotal: mapData?.meta?.sidoCount || 17,
        domesticSidoOnlyVisited,
        domesticCustomVisited,
        overseasRegions,
        totalVisits: combinedVisits.length,
        manualVisits: manualVisits.length,
        derivedVisits: activeDerived.length,
        dedupedDerivedCount,
        wishlistCount: activeWishlist.length,
        sampleExcludedCount
      }
    };
  }

  function getRegionVisits(regionId, placeState = null, trips = [], options = {}) {
    const timeline = resolveTimelineAndStats(placeState, trips, options);
    return timeline.regionStates.get(regionId)?.visits || [];
  }

  /* 그 지역으로 여행을 만들 때 쓸 나라 코드와 도시 이름(v2.8.6). 나라 전체면 도시는 빈 글이다.
   * 국내는 '강원특별자치도 > 강릉시'를 '강릉'으로, 이름만으로 알 수 없는 구는 '서울 종로구'처럼 적는다. */
  function destinationOf(region) {
    const country = String(region?.countryCode || '').toUpperCase(), name = cleanText(region?.name, 60);
    if (!country || region.level === 'country') return { country, city: '' };
    if (region.isSubregion) return { country, city: cleanText(region.shortName, 60) || name };
    if (country !== 'KR' || region.isCustom) return { country, city: name };
    const short = cleanText(region.shortName, 60) || name;
    return { country, city: region.level === 'district' && name.endsWith('구') && !name.includes(' ') ? [region.sidoShortName, name].filter(Boolean).join(' ') : short };
  }

  const api = Object.freeze({
    PLACE_TAGS,
    COMPANION_OPTIONS,
    MOOD_OPTIONS,
    SAMPLE_PREVIEW_VISITS,
    EXTRA_WORLD_COUNTRIES,
    emptyState,
    normalizePlaceState,
    buildCatalog,
    getRegionById,
    matchKoreaRegion,
    searchRegions,
    getFeaturedDomesticRegions,
    getFeaturedOverseasRegions,
    createCustomRegion,
    destinationOf,
    setRegionTags,
    toggleRegionTag,
    createVisit,
    updateVisit,
    deleteVisit,
    toggleWishlist,
    setWishlistReason,
    deriveVisitsFromTrips,
    resolveTimelineAndStats,
    getRegionVisits,
    formatVisitDate,
    localDateKey,
    makeSafeId
  });

  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.TravelPlaces = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
