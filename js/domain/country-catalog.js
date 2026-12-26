/* 공용 국가·도시 지식 카탈로그 및 목적지 정규화 도메인 (v2.5.1, 계획 5단계 2차).
 * index.html에 있던 TRAVEL_CONCEPTS·COUNTRY_DATABASE(140+국가)·resolveCanonicalCountry·
 * resolveCountryInfo·getCountryFlag·getCountryCurrency·normalizeTripDestinations(약 318줄)를
 * 공용 도메인 모듈(SulsulTravel.CountryCatalog)로 분리했다.
 * - COUNTRY_DATABASE 배열은 여행 생성 화면(create-trip-ui.js)의 사용자 정의 국가 추가(push)를
 *   지원하기 위해 확장 가능하게 유지하고, TRAVEL_CONCEPTS와 API 객체는 Object.freeze로 고정한다.
 * - 복합 지명 분리 시 국가명에 정규식 특수문자(괄호·+ 등)가 들어 있어도 안전하게 이스케이프한다.
 * - 브라우저(classic script IIFE)와 Node 단위 테스트(CommonJS module.exports) 모두에서 동작한다. */
(function (root) {
  'use strict';

  const TRAVEL_CONCEPTS = Object.freeze([
    Object.freeze({ id: '배낭', icon: 'backpack', label: '배낭여행' }),
    Object.freeze({ id: '럭셔리', icon: 'crown', label: '럭셔리' }),
    Object.freeze({ id: '가족', icon: 'people', label: '가족여행' }),
    Object.freeze({ id: '맛집', icon: 'food', label: '맛집/미식' }),
    Object.freeze({ id: '가성비', icon: 'purse', label: '가성비' }),
    Object.freeze({ id: '자연', icon: 'mountain', label: '대자연/트레킹' }),
    Object.freeze({ id: '문화', icon: 'temple', label: '역사/문화' }),
    Object.freeze({ id: '힐링', icon: 'leaf', label: '힐링/휴양' })
  ]);

  // 전 세계 주요 여행지 국가·국기·통화·도시 마스터 데이터베이스 (ISO 4217 & ISO 3166 기반, 140개국+)
  const COUNTRY_DATABASE = [
    // 1. 동아시아 (east_asia)
    { name: '대한민국', code: 'KR', flag: '🇰🇷', currency: 'KRW', currName: '원', symbol: '₩', region: 'east_asia', popularCities: ['서울', '제주', '부산', '강릉', '경주', '여수', '전주', '속초', '대구', '춘천', '양양', '통영', '거제', '남해', '포항', '울릉도', '목포', '순천', '군산'], aliases: ['한국', '남한', '코리아', 'korea'] },
    { name: '일본', code: 'JP', flag: '🇯🇵', currency: 'JPY', currName: '엔', symbol: '¥', region: 'east_asia', popularCities: ['도쿄', '오사카', '교토', '후쿠오카', '삿포로', '오키나와', '나고야', '유후인', '나라', '고베', '벳푸', '하코네', '다카마쓰', '마쓰야마', '히로시마', '가고시마', '구마모토', '나가사키', '오타루', '하코다테', '시즈오카', '요코하마', '가나자와', '대마도'], aliases: ['japan', 'tokyo', 'osaka', '일본국', 'nippon'] },
    { name: '대만', code: 'TW', flag: '🇹🇼', currency: 'TWD', currName: '신 타이완 달러', symbol: 'NT$', region: 'east_asia', popularCities: ['타이베이', '가오슝', '타이난', '화롄', '지우펀', '타이중', '예류', '스펀', '단수이', '컨딩', '이란'], aliases: ['타이완', 'taiwan', 'taipei'] },
    { name: '홍콩', code: 'HK', flag: '🇭🇰', currency: 'HKD', currName: '홍콩 달러', symbol: 'HK$', region: 'east_asia', popularCities: ['침사추이', '센트럴', '몽콕', '빅토리아 피크', '디즈니랜드'], aliases: ['hong kong'] },
    { name: '마카오', code: 'MO', flag: '🇲🇴', currency: 'MOP', currName: '파타카', symbol: 'MOP$', region: 'east_asia', popularCities: ['마카오반도', '코타이', '타이파', '콜로안'], aliases: ['macau'] },
    { name: '중국', code: 'CN', flag: '🇨🇳', currency: 'CNY', currName: '위안', symbol: '¥', region: 'east_asia', popularCities: ['상하이', '베이징', '쿤밍', '리장', '따리', '다리', '샹그릴라', '샹그리아', '호도협', '석림', '칭다오', '청도', '칭따오', '연태', '옌타이', '청두', '장가계', '시안', '광저우', '항저우', '쑤저우', '구채구', '샤먼', '하문', '하이난', '삼아', '싼야', '충칭', '천진', '황산', '계림', '백두산'], aliases: ['china', '운남', '윈난', '운남성', '중국본토', '중화인민공화국'] },
    { name: '몽골', code: 'MN', flag: '🇲🇳', currency: 'MNT', currName: '투그릭', symbol: '₮', region: 'east_asia', popularCities: ['울란바토르', '테를지', '고비사막', '홉스골', '차강소브라가'], aliases: ['mongolia', 'mongol'] },

    // 2. 동남아시아 (southeast_asia)
    { name: '태국', code: 'TH', flag: '🇹🇭', currency: 'THB', currName: '바트', symbol: '฿', region: 'southeast_asia', popularCities: ['방콕', '치앙마이', '푸켓', '파타야', '끄라비', '코사무이', '후아힌', '치앙라이', '파이', '아유타야'], aliases: ['thailand', 'bangkok'] },
    { name: '베트남', code: 'VN', flag: '🇻🇳', currency: 'VND', currName: '동', symbol: '₫', region: 'southeast_asia', popularCities: ['다낭', '하노이', '호치민', '나트랑', '푸꾸옥', '호이안', '사파', '달랏', '무이네', '하롱베이', '닌빈'], aliases: ['vietnam'] },
    { name: '싱가포르', code: 'SG', flag: '🇸🇬', currency: 'SGD', currName: '싱가포르 달러', symbol: 'S$', region: 'southeast_asia', popularCities: ['마리나베이', '센토사', '오차드', '차이나타운', '클락키'], aliases: ['singapore', '싱가폴'] },
    { name: '인도네시아', code: 'ID', flag: '🇮🇩', currency: 'IDR', currName: '루피아', symbol: 'Rp', region: 'southeast_asia', popularCities: ['발리', '자카르타', '롬복', '우붓', '족자카르타', '스미냑'], aliases: ['indonesia', 'bali'] },
    { name: '필리핀', code: 'PH', flag: '🇵🇭', currency: 'PHP', currName: '페소', symbol: '₱', region: 'southeast_asia', popularCities: ['세부', '보라카이', '마닐라', '보홀', '팔라완', '엘니도'], aliases: ['philippines', 'cebu'] },
    { name: '말레이시아', code: 'MY', flag: '🇲🇾', currency: 'MYR', currName: '링깃', symbol: 'RM', region: 'southeast_asia', popularCities: ['쿠알라룸푸르', '코타키나발루', '페낭', '랑카위', '말라카'], aliases: ['malaysia'] },
    { name: '라오스', code: 'LA', flag: '🇱🇦', currency: 'LAK', currName: '킵', symbol: '₭', region: 'southeast_asia', popularCities: ['루앙프라방', '방비엥', '비엔티안', '팍세'], aliases: ['laos'] },
    { name: '캄보디아', code: 'KH', flag: '🇰🇭', currency: 'KHR', currName: '리엘', symbol: '៛', region: 'southeast_asia', popularCities: ['씨엠립', '프놈펜', '앙코르와트', '시아누크빌'], aliases: ['cambodia'] },
    { name: '미얀마', code: 'MM', flag: '🇲🇲', currency: 'MMK', currName: '짯', symbol: 'K', region: 'southeast_asia', popularCities: ['양곤', '바간', '만달레이', '인레호수', '네피도'], aliases: ['myanmar', 'burma', 'yangon', 'bagan'] },
    { name: '브루나이', code: 'BN', flag: '🇧🇳', currency: 'BND', currName: '브루나이 달러', symbol: 'B$', region: 'southeast_asia', popularCities: ['반다르스리브가완', '템부롱', '투퉁'], aliases: ['brunei', 'bandar seri begawan'] },
    { name: '동티모르', code: 'TL', flag: '🇹🇱', currency: 'USD', currName: '달러', symbol: '$', region: 'southeast_asia', popularCities: ['딜리', '바우카우', '아타우로섬'], aliases: ['timor-leste', 'east timor', 'dili'] },

    // 3. 남·중앙아시아 & 코카서스 (south_central_asia)
    { name: '인도', code: 'IN', flag: '🇮🇳', currency: 'INR', currName: '루피', symbol: '₹', region: 'south_central_asia', popularCities: ['델리', '뉴델리', '자이푸르', '아그라', '바라나시', '뭄바이', '고아', '레', '라다크', '우다이푸르', '콜카타', '벵갈루루'], aliases: ['india', 'delhi', 'jaipur', 'agra', 'varanasi'] },
    { name: '네팔', code: 'NP', flag: '🇳🇵', currency: 'NPR', currName: '루피', symbol: 'Rs', region: 'south_central_asia', popularCities: ['카트만두', '포카라', '안나푸르나', '룸비니', '치트완', '에베레스트', '파탄', '박타푸르'], aliases: ['nepal', 'kathmandu', 'pokhara', 'himalaya'] },
    { name: '몰디브', code: 'MV', flag: '🇲🇻', currency: 'MVR', currName: '루피야', symbol: 'Rf', region: 'south_central_asia', popularCities: ['말레', '마아푸시', '후룰말레', '아리아톨', '바아톨'], aliases: ['maldives', 'male', 'hulhumale'] },
    { name: '스리랑카', code: 'LK', flag: '🇱🇰', currency: 'LKR', currName: '루피', symbol: 'Rs', region: 'south_central_asia', popularCities: ['콜롬보', '캔디', '시기리야', '갈레', '엘라', '누와라엘리야', '네곰보'], aliases: ['sri lanka', 'colombo', 'kandy', 'sigiriya'] },
    { name: '부탄', code: 'BT', flag: '🇧🇹', currency: 'BTN', currName: '눌트럼', symbol: 'Nu', region: 'south_central_asia', popularCities: ['팀부', '파로', '푸나카', '트롱사'], aliases: ['bhutan', 'thimphu', 'paro'] },
    { name: '우즈베키스탄', code: 'UZ', flag: '🇺🇿', currency: 'UZS', currName: '숨', symbol: "so'm", region: 'south_central_asia', popularCities: ['타슈켄트', '사마르칸트', '부하라', '히바', '샤흐리삽스'], aliases: ['uzbekistan', 'tashkent', 'samarkand', 'bukhara'] },
    { name: '카자흐스탄', code: 'KZ', flag: '🇰🇿', currency: 'KZT', currName: '텡게', symbol: '₸', region: 'south_central_asia', popularCities: ['알마티', '아스타나', '침불락', '차른캐니언', '콜사이호수'], aliases: ['kazakhstan', 'almaty', 'astana'] },
    { name: '키르기스스탄', code: 'KG', flag: '🇰🇬', currency: 'KGS', currName: '솜', symbol: 'сом', region: 'south_central_asia', popularCities: ['비슈케크', '이식쿨', '카라콜', '송쿨', '알라아르차'], aliases: ['kyrgyzstan', 'bishkek', 'issyk-kul'] },
    { name: '타지키스탄', code: 'TJ', flag: '🇹🇯', currency: 'TJS', currName: '소모니', symbol: 'смн', region: 'south_central_asia', popularCities: ['두샨베', '파미르', '호로그', '이스칸데르쿨'], aliases: ['tajikistan', 'dushanbe', 'pamir'] },
    { name: '방글라데시', code: 'BD', flag: '🇧🇩', currency: 'BDT', currName: '타카', symbol: 'Tk', region: 'south_central_asia', popularCities: ['다카', '치타공', '콕스바자르', '실렛'], aliases: ['bangladesh', 'dhaka'] },
    { name: '파키스탄', code: 'PK', flag: '🇵🇰', currency: 'PKR', currName: '루피', symbol: 'Rs', region: 'south_central_asia', popularCities: ['이슬라마바드', '라호르', '훈자', '카라치', '스카르두', '길기트'], aliases: ['pakistan', 'hunza', 'lahore'] },
    { name: '조지아', code: 'GE', flag: '🇬🇪', currency: 'GEL', currName: '라리', symbol: '₾', region: 'south_central_asia', popularCities: ['트빌리시', '카즈베기', '바투미', '시그나기', '메스티아', '쿠타이시'], aliases: ['georgia', 'tbilisi', 'kazbegi', '그루지야'] },
    { name: '아르메니아', code: 'AM', flag: '🇦🇲', currency: 'AMD', currName: '드람', symbol: '֏', region: 'south_central_asia', popularCities: ['예레반', '세반', '가르니', '딜리잔', '타테브'], aliases: ['armenia', 'yerevan'] },
    { name: '아제르바이잔', code: 'AZ', flag: '🇦🇿', currency: 'AZN', currName: '마나트', symbol: '₼', region: 'south_central_asia', popularCities: ['바쿠', '셰키', '고부스탄', '가발라'], aliases: ['azerbaijan', 'baku'] },

    // 4. 유럽 (europe)
    { name: '스페인', code: 'ES', flag: '🇪🇸', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['바르셀로나', '마드리드', '세비야', '그라나다', '론다', '톨레도', '톨레토', '발렌시아', '말라가', '산세바스티안', '이비자', '마요르카', '세고비아', '코르도바', '산티아고데콤포스텔라'], aliases: ['spain', 'barcelona', 'madrid', 'toledo'] },
    { name: '포르투갈', code: 'PT', flag: '🇵🇹', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['리스본', '포르투', '신트라', '라고스', '카스카이스', '코임브라'], aliases: ['portugal', 'lisbon', 'porto'] },
    { name: '프랑스', code: 'FR', flag: '🇫🇷', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['파리', '니스', '리옹', '마르세유', '스트라스부르', '보르도', '몽생미셸', '아비뇽', '칸', '에즈'], aliases: ['france', 'paris'] },
    { name: '이탈리아', code: 'IT', flag: '🇮🇹', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['로마', '피렌체', '베네치아', '밀라노', '나폴리', '아말피', '포지타노', '베로나', '친퀘테레', '베니스', '피사', '시칠리아'], aliases: ['italy', 'rome', '이태리', 'italia'] },
    { name: '스위스', code: 'CH', flag: '🇨🇭', currency: 'CHF', currName: '프랑', symbol: 'CHF', region: 'europe', popularCities: ['인터라켄', '취리히', '루체른', '그린델발트', '체르마트', '제네바', '베른', '몽트뢰', '라우터브루넨'], aliases: ['switzerland', 'swiss'] },
    { name: '영국', code: 'GB', flag: '🇬🇧', currency: 'GBP', currName: '파운드', symbol: '£', region: 'europe', popularCities: ['런던', '에든버러', '옥스퍼드', '캠브리지', '맨체스터', '리버풀', '바스'], aliases: ['uk', 'london', 'england', 'britain'] },
    { name: '독일', code: 'DE', flag: '🇩🇪', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['베를린', '뮌헨', '프랑크푸르트', '쾰른', '함부르크', '로텐부르크', '드레스덴'], aliases: ['germany'] },
    { name: '오스트리아', code: 'AT', flag: '🇦🇹', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['비엔나', '잘츠부르크', '할슈타트', '인스부르크', '그라츠'], aliases: ['austria', 'vienna'] },
    { name: '체코', code: 'CZ', flag: '🇨🇿', currency: 'CZK', currName: '코루나', symbol: 'Kč', region: 'europe', popularCities: ['프라하', '체스키크룸로프', '브르노', '카를로비바리', '플젠'], aliases: ['czech', 'prague'] },
    { name: '헝가리', code: 'HU', flag: '🇭🇺', currency: 'HUF', currName: '포린트', symbol: 'Ft', region: 'europe', popularCities: ['부다페스트', '에스테르곰', '센텐드레', '에게르'], aliases: ['hungary', 'budapest'] },
    { name: '크로아티아', code: 'HR', flag: '🇭🇷', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['두브로브니크', '자그레브', '스플리트', '플리트비체', '자다르', '로비니'], aliases: ['croatia'] },
    { name: '그리스', code: 'GR', flag: '🇬🇷', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['아테네', '산토리니', '미코노스', '자킨토스', '크레타', '메테오라'], aliases: ['greece', 'athens'] },
    { name: '네덜란드', code: 'NL', flag: '🇳🇱', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['암스테르담', '로테르담', '헤이그', '위트레흐트', '잔세스칸스'], aliases: ['netherlands', 'amsterdam'] },
    { name: '벨기에', code: 'BE', flag: '🇧🇪', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['브뤼셀', '브뤼허', '겐트', '안트베르펜'], aliases: ['belgium'] },
    { name: '폴란드', code: 'PL', flag: '🇵🇱', currency: 'PLN', currName: '즈워티', symbol: 'zł', region: 'europe', popularCities: ['바르샤바', '크라쿠프', '그단스크', '브로츠와프'], aliases: ['poland'] },
    { name: '노르웨이', code: 'NO', flag: '🇳🇴', currency: 'NOK', currName: '크로네', symbol: 'kr', region: 'europe', popularCities: ['오슬로', '베르겐', '트롬쇠', '스타방에르', '플롬'], aliases: ['norway'] },
    { name: '스웨덴', code: 'SE', flag: '🇸🇪', currency: 'SEK', currName: '크로나', symbol: 'kr', region: 'europe', popularCities: ['스톡홀름', '예테보리', '말뫼', '웁살라'], aliases: ['sweden'] },
    { name: '덴마크', code: 'DK', flag: '🇩🇰', currency: 'DKK', currName: '크로네', symbol: 'kr', region: 'europe', popularCities: ['코펜하겐', '오르후스', '오덴세'], aliases: ['denmark'] },
    { name: '핀란드', code: 'FI', flag: '🇫🇮', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['헬싱키', '로바니에미', '탐페레', '투르쿠'], aliases: ['finland'] },
    { name: '아이슬란드', code: 'IS', flag: '🇮🇸', currency: 'ISK', currName: '크로나', symbol: 'kr', region: 'europe', popularCities: ['레이캬비크', '비크', '골든서클', '아쿠레이리', '스카프타펠'], aliases: ['iceland'] },
    { name: '튀르키예', code: 'TR', flag: '🇹🇷', currency: 'TRY', currName: '리라', symbol: '₺', region: 'europe', popularCities: ['이스탄불', '카파도키아', '안탈리아', '파묵칼레', '이즈미르', '보드룸'], aliases: ['터키', 'turkey', 'istanbul'] },
    { name: '아일랜드', code: 'IE', flag: '🇮🇪', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['더블린', '골웨이', '코크', '모허절벽'], aliases: ['ireland'] },
    { name: '슬로베니아', code: 'SI', flag: '🇸🇮', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['류블랴나', '블레드', '피란', '포스토이나', '보힌'], aliases: ['slovenia', 'ljubljana', 'bled'] },
    { name: '슬로바키아', code: 'SK', flag: '🇸🇰', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['브라티슬라바', '타트라', '코시체', '보이니체'], aliases: ['slovakia', 'bratislava', 'tatra'] },
    { name: '루마니아', code: 'RO', flag: '🇷🇴', currency: 'RON', currName: '레우', symbol: 'lei', region: 'europe', popularCities: ['부쿠레슈티', '브라쇼브', '시비우', '클루지나포카', '시기쇼아라', '브란성'], aliases: ['romania', 'bucharest', 'brasov'] },
    { name: '불가리아', code: 'BG', flag: '🇧🇬', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['소피아', '플로브디프', '바르나', '벨리코투르노보', '릴라'], aliases: ['bulgaria', 'sofia', 'plovdiv'] },
    { name: '세르비아', code: 'RS', flag: '🇷🇸', currency: 'RSD', currName: '디나르', symbol: 'din', region: 'europe', popularCities: ['베오그라드', '노비사드', '니시', '수보티차'], aliases: ['serbia', 'belgrade'] },
    { name: '보스니아 헤르체고비나', code: 'BA', flag: '🇧🇦', currency: 'BAM', currName: '마르카', symbol: 'KM', region: 'europe', popularCities: ['사라예보', '모스타르', '블라가이', '야이체'], aliases: ['bosnia', 'sarajevo', 'mostar', '보스니아'] },
    { name: '몬테네그로', code: 'ME', flag: '🇲🇪', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['코토르', '부드바', '포드고리차', '페라스트', '두르미토르'], aliases: ['montenegro', 'kotor', 'budva'] },
    { name: '북마케도니아', code: 'MK', flag: '🇲🇰', currency: 'MKD', currName: '디나르', symbol: 'ден', region: 'europe', popularCities: ['스코페', '오흐리드', '비톨라'], aliases: ['macedonia', 'north macedonia', 'skopje', 'ohrid', '마케도니아'] },
    { name: '알바니아', code: 'AL', flag: '🇦🇱', currency: 'ALL', currName: '레크', symbol: 'Lek', region: 'europe', popularCities: ['티라나', '사란더', '블로러', '베라트', '슈코더르'], aliases: ['albania', 'tirana', 'saranda'] },
    { name: '에스토니아', code: 'EE', flag: '🇪🇪', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['탈린', '타르투', '패르누', '사레마섬'], aliases: ['estonia', 'tallinn'] },
    { name: '라트비아', code: 'LV', flag: '🇱🇻', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['리가', '유르말라', '시굴다', '룬달레'], aliases: ['latvia', 'riga'] },
    { name: '리투아니아', code: 'LT', flag: '🇱🇹', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['빌뉴스', '카우나스', '트라카이', '클라이페다'], aliases: ['lithuania', 'vilnius'] },
    { name: '룩셈부르크', code: 'LU', flag: '🇱🇺', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['룩셈부르크시티', '비안덴', '에히터나흐'], aliases: ['luxembourg'] },
    { name: '몰타', code: 'MT', flag: '🇲🇹', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['발레타', '슬리에마', '고조', '임디나', '세인트줄리언스'], aliases: ['malta', 'valletta', 'gozo'] },
    { name: '키프로스', code: 'CY', flag: '🇨🇾', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['니코시아', '파포스', '리마솔', '아야나파', '라르나카'], aliases: ['cyprus', 'nicosia', 'paphos'] },
    { name: '모나코', code: 'MC', flag: '🇲🇨', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['몬테카를로', '모나코빌', '라콩다민'], aliases: ['monaco', 'monte carlo'] },
    { name: '안도라', code: 'AD', flag: '🇦🇩', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['안도라라베야', '에스칼데스', '엔캄프'], aliases: ['andorra'] },
    { name: '산마리노', code: 'SM', flag: '🇸🇲', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['산마리노시티', '보르고마조레'], aliases: ['san marino'] },
    { name: '바티칸', code: 'VA', flag: '🇻🇦', currency: 'EUR', currName: '유로', symbol: '€', region: 'europe', popularCities: ['바티칸시국', '성베드로대성당'], aliases: ['vatican', 'vatican city'] },
    { name: '리히텐슈타인', code: 'LI', flag: '🇱🇮', currency: 'CHF', currName: '프랑', symbol: 'CHF', region: 'europe', popularCities: ['파두츠', '샨', '발체르스'], aliases: ['liechtenstein', 'vaduz'] },

    // 5. 미주 (americas)
    { name: '미국', code: 'US', flag: '🇺🇸', currency: 'USD', currName: '달러', symbol: '$', region: 'americas', popularCities: ['뉴욕', '로스앤젤레스', '샌프란시스코', '라스베이거스', '라스베가스', '하와이', '시애틀', '시카고', '올랜도', '보스턴', '워싱턴DC', '샌디에이고', '마이애미', '포틀랜드'], aliases: ['usa', 'america', 'new york', 'la', 'united states', '미합중국'] },
    { name: '캐나다', code: 'CA', flag: '🇨🇦', currency: 'CAD', currName: '캐나다 달러', symbol: 'C$', region: 'americas', popularCities: ['밴쿠버', '토론토', '몬트리올', '퀘벡', '밴프', '오타와', '캘거리'], aliases: ['canada'] },
    { name: '멕시코', code: 'MX', flag: '🇲🇽', currency: 'MXN', currName: '페소', symbol: '$', region: 'americas', popularCities: ['칸쿤', '멕시코시티', '과달라하라', '플라야델카르멘', '오아하카', '툴룸'], aliases: ['mexico', 'cancun'] },
    { name: '페루', code: 'PE', flag: '🇵🇪', currency: 'PEN', currName: '솔', symbol: 'S/.', region: 'americas', popularCities: ['리마', '쿠스코', '마추픽추', '푸노', '아레키파', '이카'], aliases: ['peru', 'cusco'] },
    { name: '볼리비아', code: 'BO', flag: '🇧🇴', currency: 'BOB', currName: '볼리비아노', symbol: 'Bs', region: 'americas', popularCities: ['우유니', '라파스', '수크레', '코차밤바'], aliases: ['bolivia', 'uyuni'] },
    { name: '아르헨티나', code: 'AR', flag: '🇦🇷', currency: 'ARS', currName: '페소', symbol: '$', region: 'americas', popularCities: ['부에노스아이레스', '이과수', '바릴로체', '엘칼라파테', '우수아이아', '멘도사'], aliases: ['argentina'] },
    { name: '브라질', code: 'BR', flag: '🇧🇷', currency: 'BRL', currName: '헤알', symbol: 'R$', region: 'americas', popularCities: ['리우데자네이루', '상파울루', '이과수', '사우바도르', '브라질리아'], aliases: ['brazil', 'rio'] },
    { name: '칠레', code: 'CL', flag: '🇨🇱', currency: 'CLP', currName: '페소', symbol: '$', region: 'americas', popularCities: ['산티아고', '발파라이소', '아타카마', '토레스델파이네', '푸에르토몬트'], aliases: ['chile'] },
    { name: '콜롬비아', code: 'CO', flag: '🇨🇴', currency: 'COP', currName: '페소', symbol: '$', region: 'americas', popularCities: ['보고타', '메데인', '카르타헤나', '칼리'], aliases: ['colombia'] },
    { name: '쿠바', code: 'CU', flag: '🇨🇺', currency: 'CUP', currName: '페소', symbol: '₱', region: 'americas', popularCities: ['아바나', '바라데로', '트리니다드', '비냘레스'], aliases: ['cuba', 'havana'] },
    { name: '에콰도르', code: 'EC', flag: '🇪🇨', currency: 'USD', currName: '달러', symbol: '$', region: 'americas', popularCities: ['키토', '갈라파고스', '과야킬', '쿠엥카', '바뇨스', '오타발로'], aliases: ['ecuador', 'galapagos', 'quito', 'cuenca'] },
    { name: '우루과이', code: 'UY', flag: '🇺🇾', currency: 'UYU', currName: '페소', symbol: '$', region: 'americas', popularCities: ['몬테비데오', '푼타델에스테', '콜로니아', '카보폴로니오'], aliases: ['uruguay', 'montevideo', 'punta del este'] },
    { name: '파라과이', code: 'PY', flag: '🇵🇾', currency: 'PYG', currName: '과라니', symbol: '₲', region: 'americas', popularCities: ['아순시온', '시우다드델에스테', '엔카르나시온'], aliases: ['paraguay', 'asuncion'] },
    { name: '코스타리카', code: 'CR', flag: '🇨🇷', currency: 'CRC', currName: '콜론', symbol: '₡', region: 'americas', popularCities: ['산호세', '아레날', '몬테베르데', '마누엘안토니오', '타마린도'], aliases: ['costa rica', 'san jose'] },
    { name: '파나마', code: 'PA', flag: '🇵🇦', currency: 'USD', currName: '달러', symbol: '$', region: 'americas', popularCities: ['파나마시티', '보카스델토로', '산블라스', '보케테'], aliases: ['panama', 'panama city'] },
    { name: '과테말라', code: 'GT', flag: '🇬🇹', currency: 'GTQ', currName: '케찰', symbol: 'Q', region: 'americas', popularCities: ['안티구아', '아티틀란', '티칼', '과테말라시티', '세묵참페이'], aliases: ['guatemala', 'antigua', 'tikal'] },
    { name: '벨리즈', code: 'BZ', flag: '🇧🇿', currency: 'BZD', currName: '벨리즈 달러', symbol: 'BZ$', region: 'americas', popularCities: ['벨리즈시티', '산페드로', '카요', '키코커', '블루홀'], aliases: ['belize', 'caye caulker'] },
    { name: '온두라스', code: 'HN', flag: '🇭🇳', currency: 'HNL', currName: '렘피라', symbol: 'L', region: 'americas', popularCities: ['테구시갈파', '로아탄', '코판유적', '산페드로술라'], aliases: ['honduras', 'roatan', 'copan'] },
    { name: '엘살바도르', code: 'SV', flag: '🇸🇻', currency: 'USD', currName: '달러', symbol: '$', region: 'americas', popularCities: ['산살바도르', '산타아나', '엘툰코', '수치토토'], aliases: ['el salvador', 'san salvador'] },
    { name: '니카라과', code: 'NI', flag: '🇳🇮', currency: 'NIO', currName: '코르도바', symbol: 'C$', region: 'americas', popularCities: ['마나과', '그라나다', '레온', '산후안델수르', '오메테페'], aliases: ['nicaragua', 'granada'] },
    { name: '자메이카', code: 'JM', flag: '🇯🇲', currency: 'JMD', currName: '자메이카 달러', symbol: 'J$', region: 'americas', popularCities: ['킹스턴', '몬테고베이', '네그릴', '오초리오스'], aliases: ['jamaica', 'kingston', 'montego bay'] },
    { name: '도미니카공화국', code: 'DO', flag: '🇩🇴', currency: 'DOP', currName: '도미니카 페소', symbol: 'RD$', region: 'americas', popularCities: ['산토도밍고', '푼타카나', '푸에르토플라타', '사마나'], aliases: ['dominican republic', 'punta cana'] },
    { name: '바하마', code: 'BS', flag: '🇧🇸', currency: 'BSD', currName: '바하마 달러', symbol: 'B$', region: 'americas', popularCities: ['나소', '파라다이스섬', '엑수마', '그랜드바하마'], aliases: ['bahamas', 'nassau'] },
    { name: '푸에르토리코', code: 'PR', flag: '🇵🇷', currency: 'USD', currName: '달러', symbol: '$', region: 'americas', popularCities: ['산후안', '폰세', '비에케스', '쿨레브라', '엘융케'], aliases: ['puerto rico', 'san juan'] },
    { name: '아루바', code: 'AW', flag: '🇦🇼', currency: 'AWG', currName: '플로린', symbol: 'Afl.', region: 'americas', popularCities: ['오라녜스타트', '이글비치', '팜비치'], aliases: ['aruba', 'oranjestad'] },
    { name: '퀴라소', code: 'CW', flag: '🇨🇼', currency: 'XCG', currName: '카리브 길더', symbol: 'Cg', region: 'americas', popularCities: ['빌렘스타트', '웨스트푼트'], aliases: ['curacao', 'willemstad'] },

    // 6. 대양주 (oceania)
    { name: '호주', code: 'AU', flag: '🇦🇺', currency: 'AUD', currName: '호주 달러', symbol: 'A$', region: 'oceania', popularCities: ['시드니', '멜버른', '브리즈번', '골드코스트', '케언즈', '퍼스', '울루루'], aliases: ['australia', 'sydney'] },
    { name: '뉴질랜드', code: 'NZ', flag: '🇳🇿', currency: 'NZD', currName: '뉴질랜드 달러', symbol: 'NZ$', region: 'oceania', popularCities: ['오클랜드', '퀸스타운', '크라이스트처치', '로토루아', '테카포', '와나카'], aliases: ['new zealand'] },
    { name: '괌', code: 'GU', flag: '🇬🇺', currency: 'USD', currName: '달러', symbol: '$', region: 'oceania', popularCities: ['투몬', '하갓냐', '타무닝'], aliases: ['guam'] },
    { name: '사이판', code: 'MP', flag: '🇲🇵', currency: 'USD', currName: '달러', symbol: '$', region: 'oceania', popularCities: ['가라판', '마나가하섬', '산안토니오'], aliases: ['saipan'] },
    { name: '피지', code: 'FJ', flag: '🇫🇯', currency: 'FJD', currName: '피지 달러', symbol: 'FJ$', region: 'oceania', popularCities: ['난디', '수바', '데나라우'], aliases: ['fiji'] },
    { name: '팔라우', code: 'PW', flag: '🇵🇼', currency: 'USD', currName: '달러', symbol: '$', region: 'oceania', popularCities: ['코롤', '펠렐리우', '바벨다오브', '락아일랜드'], aliases: ['palau', 'koror'] },
    { name: '뉴칼레도니아', code: 'NC', flag: '🇳🇨', currency: 'XPF', currName: 'CFP 프랑', symbol: 'CFP', region: 'oceania', popularCities: ['누메아', '일데팽', '아메데등대'], aliases: ['new caledonia', 'noumea'] },
    { name: '프렌치 폴리네시아', code: 'PF', flag: '🇵🇫', currency: 'XPF', currName: 'CFP 프랑', symbol: 'CFP', region: 'oceania', popularCities: ['파페에테', '보라보라', '무레아', '타히티', '랑기로아'], aliases: ['tahiti', 'bora bora', 'french polynesia', '타히티', '보라보라'] },
    { name: '바누아투', code: 'VU', flag: '🇻🇺', currency: 'VUV', currName: '바투', symbol: 'VT', region: 'oceania', popularCities: ['포트빌라', '탄나', '에스피리투산토'], aliases: ['vanuatu', 'port vila'] },
    { name: '사모아', code: 'WS', flag: '🇼🇸', currency: 'WST', currName: '탈라', symbol: 'WS$', region: 'oceania', popularCities: ['아피아', '우폴루', '사바이'], aliases: ['samoa', 'apia'] },
    { name: '쿡 제도', code: 'CK', flag: '🇨🇰', currency: 'NZD', currName: '뉴질랜드 달러', symbol: 'NZ$', region: 'oceania', popularCities: ['라로통가', '아이투타키'], aliases: ['cook islands', 'rarotonga'] },
    { name: '파푸아뉴기니', code: 'PG', flag: '🇵🇬', currency: 'PGK', currName: '키나', symbol: 'K', region: 'oceania', popularCities: ['포트모르즈비', '마당', '고로카'], aliases: ['papua new guinea', 'port moresby'] },

    // 7. 중동 & 아프리카 (mideast_africa)
    { name: '사우디아라비아', code: 'SA', flag: '🇸🇦', currency: 'SAR', currName: '사우디 리얄', symbol: 'SR', region: 'mideast_africa', popularCities: ['리야드', '제다', '알울라', '메카', '메디나', '담맘'], aliases: ['saudi arabia', 'saudi', 'riyadh', 'jeddah', 'alula'] },
    { name: '아랍에미리트', code: 'AE', flag: '🇦🇪', currency: 'AED', currName: '디르함', symbol: 'AED', region: 'mideast_africa', popularCities: ['두바이', '아부다비', '샤르자'], aliases: ['uae', 'dubai'] },
    { name: '카타르', code: 'QA', flag: '🇶🇦', currency: 'QAR', currName: '리얄', symbol: 'QR', region: 'mideast_africa', popularCities: ['도하', '루사일'], aliases: ['qatar', 'doha'] },
    { name: '오만', code: 'OM', flag: '🇴🇲', currency: 'OMR', currName: '오만 리얄', symbol: 'RO', region: 'mideast_africa', popularCities: ['무스카트', '살랄라', '니즈와', '와히바사막', '수르'], aliases: ['oman', 'muscat', 'salalah'] },
    { name: '요르단', code: 'JO', flag: '🇯🇴', currency: 'JOD', currName: '요르단 디나르', symbol: 'JD', region: 'mideast_africa', popularCities: ['암만', '페트라', '와디럼', '사해', '아카바', '제라시'], aliases: ['jordan', 'petra', 'amman', 'wadi rum'] },
    { name: '이스라엘', code: 'IL', flag: '🇮🇱', currency: 'ILS', currName: '신 셰켈', symbol: '₪', region: 'mideast_africa', popularCities: ['텔아비브', '예루살렘', '사해', '하이파', '나사렛', '에일라트'], aliases: ['israel', 'jerusalem', 'tel aviv'] },
    { name: '바레인', code: 'BH', flag: '🇧🇭', currency: 'BHD', currName: '바레인 디나르', symbol: 'BD', region: 'mideast_africa', popularCities: ['마나마', '무하라크', '리파'], aliases: ['bahrain', 'manama'] },
    { name: '쿠웨이트', code: 'KW', flag: '🇰🇼', currency: 'KWD', currName: '쿠웨이트 디나르', symbol: 'KD', region: 'mideast_africa', popularCities: ['쿠웨이트시티', '살미야'], aliases: ['kuwait', 'kuwait city'] },
    { name: '레바논', code: 'LB', flag: '🇱🇧', currency: 'USD', currName: '달러', symbol: '$', region: 'mideast_africa', popularCities: ['베이루트', '비블로스', '바알베크', '트리폴리'], aliases: ['lebanon', 'beirut'] },
    { name: '이집트', code: 'EG', flag: '🇪🇬', currency: 'EGP', currName: '이집트 파운드', symbol: 'E£', region: 'mideast_africa', popularCities: ['카이로', '룩소르', '아스완', '후르가다', '알렉산드리아', '다합'], aliases: ['egypt', 'cairo'] },
    { name: '모로코', code: 'MA', flag: '🇲🇦', currency: 'MAD', currName: '디르함', symbol: 'DH', region: 'mideast_africa', popularCities: ['마라케시', '카사블랑카', '페스', '셰프샤우엔', '탕헤르'], aliases: ['morocco'] },
    { name: '튀니지', code: 'TN', flag: '🇹🇳', currency: 'TND', currName: '튀니지 디나르', symbol: 'DT', region: 'mideast_africa', popularCities: ['튀니스', '시디부사이드', '카르타고', '함마메트', '사하라', '수스'], aliases: ['tunisia', 'tunis', 'sidi bou said'] },
    { name: '알제리', code: 'DZ', flag: '🇩🇿', currency: 'DZD', currName: '알제리 디나르', symbol: 'DA', region: 'mideast_africa', popularCities: ['알제', '오랑', '콘스탄틴', '팀가드'], aliases: ['algeria', 'algiers'] },
    { name: '남아프리카공화국', code: 'ZA', flag: '🇿🇦', currency: 'ZAR', currName: '랜드', symbol: 'R', region: 'mideast_africa', popularCities: ['케이프타운', '요하네스버그', '더반', '크루거국립공원'], aliases: ['south africa'] },
    { name: '나미비아', code: 'NA', flag: '🇳🇦', currency: 'NAD', currName: '나미비아 달러', symbol: 'N$', region: 'mideast_africa', popularCities: ['빈트후크', '소서스블레이', '스와코프문트', '에토샤', '데드블레이', '왈비스베이'], aliases: ['namibia', 'sossusvlei', 'windhoek'] },
    { name: '보츠와나', code: 'BW', flag: '🇧🇼', currency: 'BWP', currName: '풀라', symbol: 'P', region: 'mideast_africa', popularCities: ['가보로네', '오카방고', '초베', '마운', '카사네'], aliases: ['botswana', 'okavango', 'chobe'] },
    { name: '짐바브웨', code: 'ZW', flag: '🇿🇼', currency: 'USD', currName: '달러', symbol: '$', region: 'mideast_africa', popularCities: ['빅토리아폴스', '하라레', '불라와요', '마토보'], aliases: ['zimbabwe', 'victoria falls', 'harare'] },
    { name: '잠비아', code: 'ZM', flag: '🇿🇲', currency: 'ZMW', currName: '콰차', symbol: 'ZK', region: 'mideast_africa', popularCities: ['리빙스턴', '루사카', '빅토리아폭포', '사우스루앙과'], aliases: ['zambia', 'livingstone', 'lusaka'] },
    { name: '케냐', code: 'KE', flag: '🇰🇪', currency: 'KES', currName: '실링', symbol: 'KSh', region: 'mideast_africa', popularCities: ['나이로비', '마사이마라', '몸바사'], aliases: ['kenya'] },
    { name: '탄자니아', code: 'TZ', flag: '🇹🇿', currency: 'TZS', currName: '실링', symbol: 'TSh', region: 'mideast_africa', popularCities: ['잔지바르', '세렝게티', '킬리만자로', '아루샤'], aliases: ['tanzania'] },
    { name: '모리셔스', code: 'MU', flag: '🇲🇺', currency: 'MUR', currName: '모리셔스 루피', symbol: 'Rs', region: 'mideast_africa', popularCities: ['포트루이스', '그랑베', '르몬', '샤마렐', '벨마르', '플릭앤플락'], aliases: ['mauritius', 'port louis'] },
    { name: '세이셸', code: 'SC', flag: '🇸🇨', currency: 'SCR', currName: '세이셸 루피', symbol: 'SR', region: 'mideast_africa', popularCities: ['빅토리아', '프랄린', '라디그', '마헤섬'], aliases: ['seychelles', 'mahe', 'praslin', 'la digue'] },
    { name: '마다가스카르', code: 'MG', flag: '🇲🇬', currency: 'MGA', currName: '아리아리', symbol: 'Ar', region: 'mideast_africa', popularCities: ['안타나나리보', '무룬다바', '노시베', '바오밥거리', '안다시베'], aliases: ['madagascar', 'morondava'] },
    { name: '에티오피아', code: 'ET', flag: '🇪🇹', currency: 'ETB', currName: '비르', symbol: 'Br', region: 'mideast_africa', popularCities: ['아디스아바바', '랄리벨라', '곤다르', '시미엔', '악숨'], aliases: ['ethiopia', 'addis ababa', 'lalibela'] },
    { name: '르완다', code: 'RW', flag: '🇷🇼', currency: 'RWF', currName: '르완다 프랑', symbol: 'FRw', region: 'mideast_africa', popularCities: ['키갈리', '화산국립공원', '키부호수', '뉴웅궤'], aliases: ['rwanda', 'kigali'] },
    { name: '가나', code: 'GH', flag: '🇬🇭', currency: 'GHS', currName: '세디', symbol: 'GH₵', region: 'mideast_africa', popularCities: ['아크라', '케이프코스트', '쿠마시', '엘미나'], aliases: ['ghana', 'accra'] },
    { name: '세네갈', code: 'SN', flag: '🇸🇳', currency: 'XOF', currName: 'CFA 프랑', symbol: 'CFA', region: 'mideast_africa', popularCities: ['다카르', '생루이', '고레섬', '살룸삼각주'], aliases: ['senegal', 'dakar'] },
    { name: '우간다', code: 'UG', flag: '🇺🇬', currency: 'UGX', currName: '실링', symbol: 'USh', region: 'mideast_africa', popularCities: ['캄팔라', '엔테베', '브윈디', '진자', '퀸엘리자베스'], aliases: ['uganda', 'kampala', 'entebbe'] }
  ];

  // 같은 도시의 다른 표기. 찾을 때와 옛 자료를 읽을 때 대표 이름으로 바꾼다(v2.8.8).
  const CITY_ALIASES = Object.freeze({ 타이페이: '타이베이', 타이뻬이: '타이베이', 냐짱: '나트랑', 나짱: '나트랑', 사이공: '호치민', 호찌민: '호치민', 푸껫: '푸켓', 엘에이: '로스앤젤레스', LA: '로스앤젤레스', 샌프란: '샌프란시스코', 동경: '도쿄', 삿뽀로: '삿포로', 쓰시마: '대마도', '산티아고 순례길': '산티아고데콤포스텔라', 산티아고순례길: '산티아고데콤포스텔라', '산티아고 데 콤포스텔라': '산티아고데콤포스텔라', 쿠마모토: '구마모토', 오키나와현: '오키나와', 제주도: '제주', 장백산: '백두산', 바르샐로나: '바르셀로나', 피렌체시: '피렌체' });

  const escapeRegex = text => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // 목록에 없는 나라. 이름 안에 다른 나라의 도시가 들어 있어도(아프가니스탄 속 '니스') 그 나라로 읽지 않는다. 긴급번호·통화·지도가 모두 이 답을 쓴다(v3.0.1).
  // '이란'은 대만의 도시 이름이기도 하지만 나라로 읽는다. 대만 여행 안에서는 resolvePlace가 도시로 읽는다(v3.0.2).
  const UNLISTED = new Set(('가봉 가이아나 감비아 그레나다 기니 기니비사우 나우루 나이지리아 남수단 니제르 도미니카연방 라이베리아 러시아 레소토 리비아 마셜제도 말라위 말리 모리타니 '
    + '모잠비크 몰도바 미크로네시아 바베이도스 베냉 베네수엘라 벨라루스 보스니아헤르체고비나 부룬디 부르키나파소 북한 상투메프린시페 세인트루시아 세인트빈센트그레나딘 세인트키츠네비스 '
    + '소말리아 솔로몬제도 수단 수리남 시리아 시에라리온 아이티 아프가니스탄 앙골라 앤티가바부다 에리트레아 에스와티니 예멘 우크라이나 이라크 이란 적도기니 중앙아프리카공화국 지부티 차드 카메룬 '
    + '카보베르데 코모로 코트디부아르 콩고공화국 콩고민주공화국 키리바시 토고 통가 투르크메니스탄 투발루 트리니다드토바고 팔레스타인 코소보 서사하라').split(' '));
  const isUnlisted = name => UNLISTED.has(String(name || '').replace(/\s+/g, ''));

  /* ── 글에서 나라와 도시 찾기(v3.0.2) ──
   * 이 답으로 긴급번호·통화·방문 지도가 정해지므로 확실하지 않은 이름은 찾은 것으로 치지 않는다.
   * v3.0.1까지는 '리마인드 웨딩'이 페루로, '우리 나라 한바퀴'가 일본으로, '다카마츠'가 방글라데시로 읽혔다.
   *   - 나라 이름과 세 글자 이상의 도시는 글 어디에 있어도 찾는다('가족오사카여행').
   *   - 두 글자 이름과 좌표 표(place-coords)에만 있는 이름은 낱말의 처음에서만 찾는다. 뒤에 조사나 여행을 뜻하는 말이 붙는 것까지만 맞다고 본다.
   *     JOINED는 다른 말과 자주 붙여 쓰는 이름이라 무엇이 붙어도 찾는다('전주한옥마을').
   *   - EVERYDAY는 보통말이기도 한 이름이다. 첫 낱말이고 바로 뒤에 여행을 뜻하는 말이 올 때만 찾는다('나라 여행'). 표에만 있는 두 글자 이름도 그렇다.
   *     국내 이름은 첫 낱말이 아니어도 된다('부모님과 안동 여행').
   *   - SHARED는 여러 나라에 있는 이름이다. 이것만으로는 나라를 정하지 않는다. 표에서 두 나라에 있는 이름도 그렇다.
   *   - EXACT는 그 이름만 적었을 때만 찾는다. */
  const JOINED = new Set(('서울 제주 부산 강릉 경주 여수 전주 속초 대구 춘천 양양 통영 거제 남해 포항 목포 순천 군산 도쿄 교토 고베 벳푸 화롄 예류 쿤밍 리장 방콕 푸켓 푸껫 다낭 달랏 '
    + '발리 롬복 우붓 세부 보홀 페낭 파리 니스 리옹 로마 런던 뮌헨 쾰른 뉴욕 퀘벡 밴프 칸쿤 규슈 큐슈').split(' '));
  const SHARED = new Set('천진 사하라 디즈니랜드 센트럴 차이나타운 블루홀 팜비치 메디나 산호세 산페드로 산안토니오 트리폴리 플로레스 산타크루스 메리다'.split(' '));
  const EXACT = new Set('다리 마당 삼아 지난 본 기자 대리 성도 소주 코치 리즈 바리 자이 신주 오시 릴 툰 짱구'.split(' '));
  const TRAVEL = '여행|투어|일주|관광|자유|배낭|신혼|허니문|가족|효도|우정|출장|휴가|방학|한\\s?달|당일|주말|근교|시내|공항|트레킹|서핑|골프|\\d';
  const follows = (extra = '') => new RegExp(`^\\s*(?:${TRAVEL}${extra && `|${extra}`})`), TRAVEL_NEXT = follows();
  const EVERYDAY = new Map([['나라', follows('공원|사슴')], ['칸', follows('국제|영화')], ...'가나 오만 피지 아일랜드 파이 캔디 고아 레 파탄 피란 고조 키토 제다 메카 암만 동경 스피츠 블루마운틴 브레멘 이발로'.split(' ').map(name => [name, TRAVEL_NEXT])]);
  const TAIL = /^(?:[시도군구역항섬성현]|의|에|로|와|과|랑|는|은|을|를)$/;
  const CALLED = new Set('한국 타이완 싱가폴 그루지야 이태리 터키 보스니아 마케도니아'.split(' ')); // 글에서도 나라로 읽는 다른 이름
  // 지명이 들어 있지만 지명이 아닌 말. 찾기 전에 지운다. '동양의 나폴리 통영'의 나폴리도 그렇다.
  const NOT_PLACE = new RegExp([
    `(?:${COUNTRY_DATABASE.map(country => escapeRegex(country.name)).sort((a, b) => b.length - a.length).join('|')})(?:(?:어(?!디)|식|풍|집|인|제|군|산)(?!\\p{L})|어(?:회화|연수|공부|수업|학원|캠프)|식당|인(?:가옥|마을|거리)|마을|쌀국수|마사지|텐트)`,
    '(?:한국|동양|아시아|동유럽|북유럽|남미|중동|아프리카)의\\s?\\p{L}+',
    '대만족|호주머니|그리스도|부탄\\s?가스|페루(?:자|지노)|영국사|독일\\s마을|쁘띠\\s?프랑스|조지아\\s?(?:주|애틀랜타)|인도어|터키(?:석|블루|행진곡|\\s?아이스크림)|홍콩(?:반점|야자|할매)',
    `발리(?:우드|볼|슛)|파리(?:바게|크라상|채|지옥|\\s?(?:잡|날리))|로마(?:네|자|숫자)|세부(?!\\s*(?:$|[^\\p{L}\\s]|(?:에|에서|로|까지|와|랑|의)(?!\\p{L})|${TRAVEL}|막탄|보홀|오슬롭|모알보알|시티|호핑|리조트|다이빙|필리핀))|런던\\s?베이글|하와이안\\s?(?:피자|셔츠|버거)`,
    '(?:아야|하기아)\\s?소피아|베니스\\s?비치|나폴리\\s?(?:피자|맛피아)|카이로프랙틱|하이파이브|엘에이\\s?갈비'
  ].join('|'), 'gu');
  const LEAVING = /^(?:[시역항]?\s*(?:출발|에서|[→➔➜~>–-])|발(?!\p{L}))/u; // '부산 출발 오사카'의 부산은 떠나는 곳이다

  const plain = text => String(text || '').trim().toLowerCase();

  /* 지명 사전. 나라 목록의 도시에 다른 표기와 좌표 표의 지명을 더한다. 나라가 더해지거나 좌표 표가 실리면 다시 만든다.
   *   places: 지명 → 그 지명이 있는 나라와 대표 이름, rows: 글에서 찾을 이름과 찾는 법 */
  let book = null;
  function gazetteer() {
    const table = root.SulsulTravel?.PlaceCoords, key = `${COUNTRY_DATABASE.length} ${COUNTRY_DATABASE[COUNTRY_DATABASE.length - 1].code} ${!!table}`;
    if (book?.key === key) return book;
    const places = new Map(), rows = [];
    // listed: 나라 목록에 있는 이름, wide: 낱말 가운데서도 찾는 이름. 다른 표기는 '간사이공항' 속의 '사이공' 때문에 뺀다.
    const add = (country, name, city, listed, wide = false) => {
      const word = plain(name), same = places.get(word) || [];
      if (word !== plain(country.name) && !same.some(row => row.country === country)) places.set(word, [...same, { country, word, city, listed, wide }]);
    };
    for (const country of COUNTRY_DATABASE) {
      const cities = country.popularCities || [], aliases = country.aliases || [];
      cities.forEach(city => add(country, city, city, true, city.length > 2));
      Object.keys(CITY_ALIASES).forEach(name => { if (cities.includes(CITY_ALIASES[name])) add(country, name, CITY_ALIASES[name], true, name.includes(' ')); });
      (table?.spellings(country.code) || []).forEach(names => names.forEach(name => add(country, name, names[0], false)));
      [country.name, ...aliases.filter(name => CALLED.has(name))].map(plain).forEach(word => {
        const sure = !EVERYDAY.has(word);
        rows.push({ country, word, city: '', sure, anywhere: sure && word !== '인도' });
      });
    }
    places.forEach((same, word) => {
      if (EXACT.has(word)) return;
      const shared = SHARED.has(word) || same.length > 1 || isUnlisted(word);
      same.forEach(row => {
        const everyday = EVERYDAY.has(word) || (!row.listed && word.length < 3 && !JOINED.has(word));
        rows.push({ ...row, shared, sure: !everyday && !shared, anywhere: row.wide && !everyday });
      });
    });
    return book = { key, places, rows };
  }
  const placesNamed = name => gazetteer().places.get(plain(name)) || [];
  const hasPlace = (country, name) => !!country && placesNamed(name).some(row => row.country === country);

  // 글에 적힌 나라와 도시. { country, named: 글에 적힌 나라 이름, all: 글에 적힌 나라마다 { country, cities } } 모르면 null이다.
  function readText(query) {
    const text = query.toLowerCase().replace(NOT_PLACE, word => ' '.repeat(word.length)), words = [...text.matchAll(/\p{L}+/gu)];
    const fits = (word, rest) => !rest || TAIL.test(rest) || (EVERYDAY.get(word) || TRAVEL_NEXT).test(rest) || (JOINED.has(word) && rest.length > 1);
    const found = gazetteer().rows.flatMap(row => {
      const at = row.anywhere ? text.indexOf(row.word) : words.find(({ 0: word }) => word.startsWith(row.word) && fits(row.word, word.slice(row.word.length)))?.index ?? -1;
      return at < 0 ? [] : [{ ...row, at, end: at + row.word.length }];
    });
    // 긴 이름 속의 짧은 이름은 버린다. '가나자와'는 가나가 아니다.
    const hits = found.filter(hit => !found.some(other => other.word.length > hit.word.length && other.at <= hit.at && other.end >= hit.end)).sort((a, b) => a.at - b.at);
    const goes = hit => (EVERYDAY.get(hit.word) || TRAVEL_NEXT).test(text.slice(hit.end)), abroad = hit => hit.country.code !== 'KR';
    const alone = hit => !hit.shared && goes(hit) && (!abroad(hit) || !/\p{L}/u.test(text.slice(0, hit.at)));
    const sure = hits.filter(hit => hit.sure), names = sure.filter(hit => !hit.city), cities = sure.filter(hit => hit.city);
    const leaving = hit => !abroad(hit) && LEAVING.test(text.slice(hit.end)) && sure.some(abroad);
    const first = names.find(abroad) || cities.find(hit => !leaving(hit)) || cities[0] || names[0] || hits.find(alone);
    if (!first) return null;
    // 목록에 없는 나라가 함께 적혀 있으면 도시만 보고 나라를 정하지 않는다('리비아 트리폴리', '이란 이스파한').
    if (first.city && abroad(first) && words.some(({ 0: word }) => UNLISTED.has(word) && !hasPlace(first.country, word))) return null;
    const beside = hit => hits.some(other => other !== hit && other.country === hit.country && !/[\p{L}\d]/u.test(text.slice(Math.min(hit.end, other.end), Math.max(hit.at, other.at))));
    const citiesOf = country => [...new Set(hits.filter(hit => hit.country === country && hit.city && (hit.sure || hit.shared || goes(hit) || beside(hit))).map(hit => hit.city))];
    const countries = [...new Set([first, ...(abroad(first) ? sure.filter(abroad) : [])].map(hit => hit.country))];
    return { country: first.country, named: first.city ? '' : first.word, all: countries.map(country => ({ country, cities: citiesOf(country) })) };
  }

  // 표준 국가 변환 엔진 (도시/별칭/복합지명 -> 표준 국가 + 소속 도시 분리)
  // extractedCity는 '스페인 남부'의 '남부'처럼 나라 이름을 뺀 나머지 글일 수 있다. all은 글에 적힌 나라마다 { country, cities }이고, cities에는 아는 도시만 담는다.
  const answer = (country, city = null, all = [{ country, cities: city ? [city] : [] }]) => ({ country, canonicalName: country.name, extractedCity: city, all });
  function resolveCanonicalCountry(query) {
    if (!query || typeof query !== 'string') return null;
    const q = plain(query), is = value => plain(value) === q;
    if (!q || isUnlisted(q)) return null;

    // 1. 나라 이름, 별칭, 통화·나라 코드 (예: '중국', '한국', 'korea', 'CNY', 'CN')
    const country = COUNTRY_DATABASE.find(c => is(c.name));
    if (country) return answer(country);
    const called = COUNTRY_DATABASE.find(c => (c.aliases || []).some(is));
    if (called) return answer(called, /운남|윈난|하와이|시칠리아/.test(q) ? query.trim() : null);
    const coded = COUNTRY_DATABASE.find(c => is(c.currency) || is(c.code));
    if (coded) return answer(coded);

    // 2. 지명 하나만 적은 글. 여러 나라에 있는 이름이면 모른다고 답한다.
    const same = placesNamed(q);
    if (same.length) return same.length > 1 || SHARED.has(q) ? null : answer(same[0].country, same[0].city);

    // 3. 글 속의 이름 (예: '스페인 바르셀로나', '파리 근교', '인천 → 방콕')
    const found = readText(query);
    if (!found) return null;
    const rest = found.named ? query.replace(new RegExp(escapeRegex(found.named), 'gi'), '').replace(/[()[\]·,\/]/g, ' ').trim() : found.all[0].cities[0];
    return answer(found.country, rest || null, found.all);
  }

  /* 여행 안에서 지명을 읽는다. own은 그 여행의 나라들이다. 이과수·이란처럼 다른 나라에도 있는 이름은 여행의 나라를 적힌 순서로 먼저 본다.
   * 여행의 나라 둘 이상에 있는 이름(브라질·아르헨티나 여행의 이과수)이면 shared가 참이다. 긴급번호처럼 틀리면 안 되는 답은 이것을 보고 묻는다. */
  function resolvePlace(name, own = []) {
    const rows = placesNamed(name), mine = own.map(item => rows.find(({ country }) => country.code === item?.code)).filter(Boolean);
    return mine.length ? { ...answer(mine[0].country, mine[0].city), shared: mine.length > 1 } : resolveCanonicalCountry(name);
  }

  function resolveCountryInfo(query) {
    if (!query || typeof query !== 'string') return null;
    const canonical = resolveCanonicalCountry(query);
    if (canonical && canonical.country) return canonical.country;
    return null;
  }

  function getCountryFlag(query) {
    const info = resolveCountryInfo(query);
    return info ? info.flag : '🌎';
  }

  function getCountryCurrency(query) {
    const info = resolveCountryInfo(query);
    return info?.currency || 'KRW';
  }

  // 도시 이름으로 찾는다. [{city, country, exact}] 딱 맞는 것, 앞이 같은 것, 가운데 든 것 순이다. 다른 표기로 찾아도 대표 이름을 돌려준다.
  function searchCities(query, limit = 8) {
    const tight = value => String(value || '').toLowerCase().replace(/\s+/g, ''), words = tight(query);
    if (!words) return [];
    const hits = [], add = ({ city, country, listed }, name) => {
      const at = tight(name).indexOf(words);
      if (at < 0) return;
      const rank = tight(name) === words ? 0 : at === 0 ? 1 : 2, same = hits.find(hit => hit.city === city && hit.country === country);
      if (same) same.rank = Math.min(same.rank, rank); else hits.push({ city, country, listed, rank });
    };
    gazetteer().places.forEach((same, name) => same.forEach(row => add(row, name)));
    return hits.sort((a, b) => a.rank - b.rank || b.listed - a.listed).slice(0, limit).map(({ city, country, rank }) => ({ city, country, exact: rank === 0 }));
  }

  // 목록에 없는 나라를 이번에 여는 동안만 더한다. 통화는 모르므로 비워 둔다. v2.8.7까지는 달러로 정했다.
  function customCountry(name) {
    const country = { name, code: 'CUST_' + Math.random().toString(36).substring(2, 7).toUpperCase(), flag: '🌐', currency: '', currName: '', symbol: '', region: 'all', popularCities: [name], aliases: [name.toLowerCase()] };
    COUNTRY_DATABASE.push(country);
    return country;
  }

  function cleanCityName(rawCity, normalizer) {
    if (typeof normalizer === 'function') return normalizer(rawCity);
    if (root.SulsulTravel?.TripAdapter?.normalizeCityName) {
      return root.SulsulTravel.TripAdapter.normalizeCityName(rawCity);
    }
    return String(rawCity || '').trim();
  }

  /* v2.8.8까지 페루·칠레·아르헨티나 여행을 만들면, 고른 도시 대신 여행지 안내에 있는 도시 아홉 곳이 적혔다. 띄어 쓴 이름은 '엘'·'토레스'로 잘렸다.
   * 아홉 곳이 모두 든 여행만 고친다. 잘린 이름을 되돌리고, 그 여행의 나라에 있는 도시와 일정에 적힌 도시만 남긴다. */
  const GUIDE_CITIES = ['부에노스아이레스', '엘', '토레스', '산티아고', '아레키파', '쿠스코', '마추픽추', '리마', '밴쿠버'];
  const CUT_NAMES = { 엘: ['엘칼라파테', '엘찰텐'], 토레스: ['토레스델파이네'] };
  function tidyCities(trip, names) {
    const places = root.SulsulTravel?.PlaceCoords;
    if (!places) return names;
    if (!GUIDE_CITIES.every(name => names.includes(name))) return places.citiesOnly(names);
    const codes = COUNTRY_DATABASE.filter(country => trip.countries.includes(country.name)).map(country => country.code);
    const planned = new Set((trip.days || []).flatMap(day => [day?.city, day?.subCity]).filter(Boolean));
    const kept = names.flatMap(name => !GUIDE_CITIES.includes(name) || (planned.has(name) && !CUT_NAMES[name]) ? [name] : (CUT_NAMES[name] || [name]).filter(city => codes.includes(places.locate(city, trip.countries)?.code)));
    return places.citiesOnly([...new Set(kept)]);
  }

  // 여행 데이터 자동 자가 치유 (부팅 정규화): 국가 및 도시 표준 분리·정규화
  function normalizeTripDestinations(trip, options = {}) {
    if (!trip || typeof trip !== 'object') return false;
    let changed = false;
    const clean = raw => cleanCityName(raw, options.normalizeCityName);

    if (!Array.isArray(trip.countries)) trip.countries = [];
    if (!Array.isArray(trip.cities)) trip.cities = [];

    const initialCountriesStr = JSON.stringify(trip.countries);
    const initialCitiesStr = JSON.stringify(trip.cities);

    const countriesSet = new Set();
    const citiesSet = new Set();

    // 기존 cities 보존 및 정제
    (trip.cities || []).forEach(ct => {
      const cleaned = clean(ct);
      if (cleaned) citiesSet.add(cleaned);
    });

    // 기존 countries 분석 및 정규화 (도시/복합지명 분리)
    (trip.countries || []).forEach(raw => {
      if (!raw || typeof raw !== 'string') return;
      const resolved = resolveCanonicalCountry(raw);
      if (resolved && resolved.canonicalName) {
        countriesSet.add(resolved.canonicalName);
        if (resolved.extractedCity) {
          const cleanedCity = clean(resolved.extractedCity);
          if (cleanedCity) citiesSet.add(cleanedCity);
        }
      } else {
        const cleaned = raw.trim();
        if (cleaned) countriesSet.add(cleaned);
      }
    });

    // days 내 도시 정보 보강
    (trip.days || []).forEach(d => {
      if (d?.city) {
        const cleaned = clean(d.city);
        if (cleaned) citiesSet.add(cleaned);
      }
    });

    // 만약 countries가 비어있고 cities가 있다면 도시로 국가 역추적
    if (countriesSet.size === 0 && citiesSet.size > 0) {
      citiesSet.forEach(ct => {
        const res = resolveCanonicalCountry(ct);
        if (res && res.canonicalName) countriesSet.add(res.canonicalName);
      });
    }

    // 만약 여전히 countries가 비어있다면 title에서 국가/도시 감지
    if (countriesSet.size === 0 && trip.title) {
      const res = resolveCanonicalCountry(trip.title);
      // 적힌 나라를 모두 담고, 도시는 그 나라에 있는 이름만 담는다. v3.0.1까지는 나라 이름을 뺀 나머지 글을 담아 '일본 여행'에 '여행'이라는 도시가 생겼다.
      (res?.all || []).forEach(({ country, cities }) => { countriesSet.add(country.name); cities.map(clean).filter(Boolean).forEach(city => citiesSet.add(city)); });
    }

    // 국가 목록에 도시명이 중복 포함되어 있으면 제거. '이란'처럼 나라이기도 한 이름은 그 도시가 있는 나라가 함께 있을 때만 도시로 본다(v3.0.2).
    const finalCountries = [];
    countriesSet.forEach(c => {
      const isActuallyCity = isUnlisted(c) ? placesNamed(c).some(row => countriesSet.has(row.country.name)) : citiesSet.has(c) || placesNamed(c).length > 0;
      if (isActuallyCity && countriesSet.size > 1) {
        citiesSet.add(c);
      } else {
        finalCountries.push(c);
      }
    });

    trip.countries = finalCountries.length > 0 ? finalCountries : Array.from(countriesSet);
    trip.cities = tidyCities(trip, Array.from(citiesSet));

    if (JSON.stringify(trip.countries) !== initialCountriesStr || JSON.stringify(trip.cities) !== initialCitiesStr) {
      changed = true;
    }
    return changed;
  }

  const api = Object.freeze({
    TRAVEL_CONCEPTS,
    COUNTRY_DATABASE,
    CITY_ALIASES,
    searchCities,
    customCountry,
    resolveCanonicalCountry,
    resolvePlace,
    hasPlace,
    isUnlisted,
    resolveCountryInfo,
    getCountryFlag,
    getCountryCurrency,
    cleanCityName,
    normalizeTripDestinations
  });

  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.CountryCatalog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
