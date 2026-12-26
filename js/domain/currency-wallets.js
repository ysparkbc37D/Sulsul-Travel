/* 공용 환율·다통화 지갑 계산 도메인 (v2.5.0, 계획 5단계 1차).
 * index.html [5]에 있던 CURRENCY_INFO·getCurrencyRate·getCurrencySymbol·calculateTripWallets(약 300줄)를
 * 순수 도메인 모듈(SulsulTravel.CurrencyWallets)로 분리했다.
 * - calculate()는 읽기 전용 순수 함수로 동작하며 입력 trip·expenses를 절대 변형하지 않는다
 *   (기존 셸 구현은 렌더 중 trip.activeCurrencies·exp.paymentSource·exp.walletCurr를 직접 수정했다).
 * - 아르헨티나 페소(ARS) 카드 환율 불변식(R-6)과 맞춤·실시간·기본 환율 우선순위를 단일 출처로 유지한다.
 * - 브라우저(classic script IIFE)와 Node 단위 테스트(CommonJS module.exports) 모두에서 동작한다. */
(function (root) {
  'use strict';

  const CURRENCY_INFO = Object.freeze({
    // 1. 기준 통화
    KRW: Object.freeze({ name: '대한민국 원', symbol: '₩', flag: '🇰🇷', rate: 1, step: 1000, region: 'ASIA', country: '대한민국' }),

    // 2. 주요 글로벌 기축 & 여행 통화
    USD: Object.freeze({ name: '미국 달러', symbol: '$', flag: '🇺🇸', rate: 1350, step: 1, region: 'AMERICAS', country: '미국, 하와이, 괌, 사이판' }),
    EUR: Object.freeze({ name: '유로', symbol: '€', flag: '🇪🇺', rate: 1480, step: 1, region: 'EUROPE', country: '유럽연합 (프랑스, 독일, 이탈리아, 스페인 등)' }),
    JPY: Object.freeze({ name: '일본 엔', symbol: '¥', flag: '🇯🇵', rate: 9.2, step: 100, region: 'ASIA', country: '일본' }),
    CNY: Object.freeze({ name: '중국 위안', symbol: '¥', flag: '🇨🇳', rate: 190, step: 10, region: 'ASIA', country: '중국' }),
    GBP: Object.freeze({ name: '영국 파운드', symbol: '£', flag: '🇬🇧', rate: 1750, step: 1, region: 'EUROPE', country: '영국, 잉글랜드, 스코틀랜드' }),
    CHF: Object.freeze({ name: '스위스 프랑', symbol: 'CHF', flag: '🇨🇭', rate: 1550, step: 1, region: 'EUROPE', country: '스위스, 리히텐슈타인' }),
    AUD: Object.freeze({ name: '호주 달러', symbol: 'A$', flag: '🇦🇺', rate: 900, step: 10, region: 'OCEANIA', country: '호주' }),
    CAD: Object.freeze({ name: '캐나다 달러', symbol: 'C$', flag: '🇨🇦', rate: 990, step: 10, region: 'AMERICAS', country: '캐나다' }),
    NZD: Object.freeze({ name: '뉴질랜드 달러', symbol: 'NZ$', flag: '🇳🇿', rate: 720, step: 10, region: 'OCEANIA', country: '뉴질랜드' }),
    SGD: Object.freeze({ name: '싱가포르 달러', symbol: 'S$', flag: '🇸🇬', rate: 1020, step: 10, region: 'ASIA', country: '싱가포르' }),
    HKD: Object.freeze({ name: '홍콩 달러', symbol: 'HK$', flag: '🇭🇰', rate: 172, step: 10, region: 'ASIA', country: '홍콩' }),
    TWD: Object.freeze({ name: '대만 달러', symbol: 'NT$', flag: '🇹🇼', rate: 42, step: 100, region: 'ASIA', country: '대만' }),

    // 3. 아시아 주요 여행지 통화
    THB: Object.freeze({ name: '태국 바트', symbol: '฿', flag: '🇹🇭', rate: 38, step: 100, region: 'ASIA', country: '태국 (방콕, 푸켓, 치앙마이)' }),
    VND: Object.freeze({ name: '베트남 동', symbol: '₫', flag: '🇻🇳', rate: 0.055, step: 10000, region: 'ASIA', country: '베트남 (다낭, 하노이, 나트랑, 호치민)' }),
    PHP: Object.freeze({ name: '필리핀 페소', symbol: '₱', flag: '🇵🇭', rate: 21, step: 100, region: 'ASIA', country: '필리핀 (세부, 보라카이, 마닐라)' }),
    MYR: Object.freeze({ name: '말레이시아 링깃', symbol: 'RM', flag: '🇲🇾', rate: 290, step: 10, region: 'ASIA', country: '말레이시아 (쿠알라룸푸르, 코타키나발루)' }),
    IDR: Object.freeze({ name: '인도네시아 루피아', symbol: 'Rp', flag: '🇮🇩', rate: 0.072, step: 10000, region: 'ASIA', country: '인도네시아 (발리, 자카르타)' }),
    MOP: Object.freeze({ name: '마카오 파타카', symbol: 'MOP$', flag: '🇲🇴', rate: 167, step: 10, region: 'ASIA', country: '마카오' }),
    INR: Object.freeze({ name: '인도 루피', symbol: '₹', flag: '🇮🇳', rate: 14.5, step: 100, region: 'ASIA', country: '인도' }),
    MNT: Object.freeze({ name: '몽골 투그릭', symbol: '₮', flag: '🇲🇳', rate: 0.39, step: 1000, region: 'ASIA', country: '몽골 (울란바토르)' }),
    UZS: Object.freeze({ name: '우즈베키스탄 솜', symbol: "so'm", flag: '🇺🇿', rate: 0.11, step: 10000, region: 'ASIA', country: '우즈베키스탄' }),
    KZT: Object.freeze({ name: '카자흐스탄 텡게', symbol: '₸', flag: '🇰🇿', rate: 2.8, step: 1000, region: 'ASIA', country: '카자흐스탄' }),
    NPR: Object.freeze({ name: '네팔 루피', symbol: 'Rs', flag: '🇳🇵', rate: 9, step: 100, region: 'ASIA', country: '네팔 (카트만두, 히말라야)' }),
    LKR: Object.freeze({ name: '스리랑카 루피', symbol: 'Rs', flag: '🇱🇰', rate: 4, step: 100, region: 'ASIA', country: '스리랑카' }),
    KHR: Object.freeze({ name: '캄보디아 리엘', symbol: '៛', flag: '🇰🇭', rate: 0.33, step: 1000, region: 'ASIA', country: '캄보디아 (앙코르와트)' }),
    LAK: Object.freeze({ name: '라오스 킵', symbol: '₭', flag: '🇱🇦', rate: 0.062, step: 10000, region: 'ASIA', country: '라오스' }),
    MMK: Object.freeze({ name: '미얀마 짯', symbol: 'K', flag: '🇲🇲', rate: 0.64, step: 1000, region: 'ASIA', country: '미얀마 (양곤, 바간)' }),
    BND: Object.freeze({ name: '브루나이 달러', symbol: 'B$', flag: '🇧🇳', rate: 1020, step: 10, region: 'ASIA', country: '브루나이' }),
    MVR: Object.freeze({ name: '몰디브 루피야', symbol: 'Rf', flag: '🇲🇻', rate: 87.5, step: 10, region: 'ASIA', country: '몰디브 (말레)' }),
    BTN: Object.freeze({ name: '부탄 눌트럼', symbol: 'Nu', flag: '🇧🇹', rate: 14.5, step: 100, region: 'ASIA', country: '부탄 (팀부)' }),
    KGS: Object.freeze({ name: '키르기스스탄 솜', symbol: 'сом', flag: '🇰🇬', rate: 15.5, step: 100, region: 'ASIA', country: '키르기스스탄 (비슈케크)' }),
    TJS: Object.freeze({ name: '타지키스탄 소모니', symbol: 'смн', flag: '🇹🇯', rate: 145, step: 10, region: 'ASIA', country: '타지키스탄' }),
    BDT: Object.freeze({ name: '방글라데시 타카', symbol: 'Tk', flag: '🇧🇩', rate: 11.3, step: 100, region: 'ASIA', country: '방글라데시' }),
    PKR: Object.freeze({ name: '파키스탄 루피', symbol: 'Rs', flag: '🇵🇰', rate: 4.85, step: 100, region: 'ASIA', country: '파키스탄' }),

    // 4. 유럽 및 주변 국가 통화
    CZK: Object.freeze({ name: '체코 코루나', symbol: 'Kč', flag: '🇨🇿', rate: 58, step: 10, region: 'EUROPE', country: '체코 (프라하)' }),
    HUF: Object.freeze({ name: '헝가리 포린트', symbol: 'Ft', flag: '🇭🇺', rate: 3.7, step: 100, region: 'EUROPE', country: '헝가리 (부다페스트)' }),
    PLN: Object.freeze({ name: '폴란드 즈워티', symbol: 'zł', flag: '🇵🇱', rate: 345, step: 10, region: 'EUROPE', country: '폴란드' }),
    ISK: Object.freeze({ name: '아이슬란드 크로나', symbol: 'kr', flag: '🇮🇸', rate: 9.8, step: 100, region: 'EUROPE', country: '아이슬란드' }),
    NOK: Object.freeze({ name: '노르웨이 크로네', symbol: 'kr', flag: '🇳🇴', rate: 125, step: 10, region: 'EUROPE', country: '노르웨이' }),
    SEK: Object.freeze({ name: '스웨덴 크로나', symbol: 'kr', flag: '🇸🇪', rate: 128, step: 10, region: 'EUROPE', country: '스웨덴' }),
    DKK: Object.freeze({ name: '덴마크 크로네', symbol: 'kr', flag: '🇩🇰', rate: 198, step: 10, region: 'EUROPE', country: '덴마크' }),
    TRY: Object.freeze({ name: '튀르키예 리라', symbol: '₺', flag: '🇹🇷', rate: 26, step: 10, region: 'EUROPE', country: '튀르키예 (이스탄불, 터키)' }),
    GEL: Object.freeze({ name: '조지아 라리', symbol: '₾', flag: '🇬🇪', rate: 495, step: 10, region: 'EUROPE', country: '조지아 (트빌리시)' }),
    RON: Object.freeze({ name: '루마니아 레우', symbol: 'lei', flag: '🇷🇴', rate: 295, step: 10, region: 'EUROPE', country: '루마니아' }),
    BGN: Object.freeze({ name: '불가리아 레프(옛 통화)', symbol: 'лв', flag: '🇧🇬', rate: 755, step: 10, region: 'EUROPE', country: '불가리아(2025년까지)' }),
    RSD: Object.freeze({ name: '세르비아 디나르', symbol: 'дин', flag: '🇷🇸', rate: 12.6, step: 100, region: 'EUROPE', country: '세르비아' }),
    AMD: Object.freeze({ name: '아르메니아 드람', symbol: '֏', flag: '🇦🇲', rate: 3.5, step: 100, region: 'EUROPE', country: '아르메니아 (예레반)' }),
    AZN: Object.freeze({ name: '아제르바이잔 마나트', symbol: '₼', flag: '🇦🇿', rate: 795, step: 1, region: 'EUROPE', country: '아제르바이잔 (바쿠)' }),
    BAM: Object.freeze({ name: '보스니아 마르카', symbol: 'KM', flag: '🇧🇦', rate: 755, step: 10, region: 'EUROPE', country: '보스니아 헤르체고비나 (사라예보)' }),
    MKD: Object.freeze({ name: '북마케도니아 디나르', symbol: 'ден', flag: '🇲🇰', rate: 24, step: 100, region: 'EUROPE', country: '북마케도니아' }),
    ALL: Object.freeze({ name: '알바니아 레크', symbol: 'Lek', flag: '🇦🇱', rate: 14.8, step: 100, region: 'EUROPE', country: '알바니아 (티라나)' }),

    // 5. 아메리카 및 남미 주요 여행지 통화
    PEN: Object.freeze({ name: '페루 솔', symbol: 'S/.', flag: '🇵🇪', rate: 360, step: 10, region: 'AMERICAS', country: '페루 (리마, 쿠스코, 마추픽추)' }),
    ARS: Object.freeze({ name: '아르헨티나 페소', symbol: '$', flag: '🇦🇷', rate: 0.82, step: 1000, region: 'AMERICAS', country: '아르헨티나 (부에노스아이레스)' }),
    BRL: Object.freeze({ name: '브라질 헤알', symbol: 'R$', flag: '🇧🇷', rate: 250, step: 10, region: 'AMERICAS', country: '브라질 (리우, 상파울루)' }),
    CLP: Object.freeze({ name: '칠레 페소', symbol: '$', flag: '🇨🇱', rate: 1.45, step: 1000, region: 'AMERICAS', country: '칠레 (산티아고, 파타고니아)' }),
    BOB: Object.freeze({ name: '볼리비아 볼리비아노', symbol: 'Bs', flag: '🇧🇴', rate: 115, step: 10, region: 'AMERICAS', country: '볼리비아 (우유니)' }),
    COP: Object.freeze({ name: '콜롬비아 페소', symbol: 'COL$', flag: '🇨🇴', rate: 0.39, step: 1000, region: 'AMERICAS', country: '콜롬비아 (보고타, 메데진)' }),
    MXN: Object.freeze({ name: '멕시코 페소', symbol: 'Mex$', flag: '🇲🇽', rate: 70, step: 10, region: 'AMERICAS', country: '멕시코 (칸쿤, 멕시코시티)' }),
    UYU: Object.freeze({ name: '우루과이 페소', symbol: '$U', flag: '🇺🇾', rate: 33, step: 10, region: 'AMERICAS', country: '우루과이' }),
    PYG: Object.freeze({ name: '파라과이 과라니', symbol: '₲', flag: '🇵🇾', rate: 0.22, step: 1000, region: 'AMERICAS', country: '파라과이' }),
    CRC: Object.freeze({ name: '코스타리카 콜론', symbol: '₡', flag: '🇨🇷', rate: 3, step: 1000, region: 'AMERICAS', country: '코스타리카' }),
    DOP: Object.freeze({ name: '도미니카 페소', symbol: 'RD$', flag: '🇩🇴', rate: 23, step: 10, region: 'AMERICAS', country: '도미니카 공화국' }),
    GTQ: Object.freeze({ name: '과테말라 케찰', symbol: 'Q', flag: '🇬🇹', rate: 175, step: 10, region: 'AMERICAS', country: '과테말라' }),
    JMD: Object.freeze({ name: '자메이카 달러', symbol: 'J$', flag: '🇯🇲', rate: 8.7, step: 100, region: 'AMERICAS', country: '자메이카' }),
    BZD: Object.freeze({ name: '벨리즈 달러', symbol: 'BZ$', flag: '🇧🇿', rate: 670, step: 10, region: 'AMERICAS', country: '벨리즈' }),
    HNL: Object.freeze({ name: '온두라스 렘피라', symbol: 'L', flag: '🇭🇳', rate: 54, step: 10, region: 'AMERICAS', country: '온두라스' }),
    NIO: Object.freeze({ name: '니카라과 코르도바', symbol: 'C$', flag: '🇳🇮', rate: 36.8, step: 10, region: 'AMERICAS', country: '니카라과' }),
    BSD: Object.freeze({ name: '바하마 달러', symbol: 'B$', flag: '🇧🇸', rate: 1350, step: 1, region: 'AMERICAS', country: '바하마 (나소)' }),
    AWG: Object.freeze({ name: '아루바 플로린', symbol: 'Afl.', flag: '🇦🇼', rate: 750, step: 10, region: 'AMERICAS', country: '아루바' }),
    XCG: Object.freeze({ name: '카리브 길더', symbol: 'Cg', flag: '🇨🇼', rate: 750, step: 10, region: 'AMERICAS', country: '퀴라소' }),
    ANG: Object.freeze({ name: '퀴라소 길더(옛 통화)', symbol: 'NAƒ', flag: '🇨🇼', rate: 750, step: 10, region: 'AMERICAS', country: '퀴라소(2025년 3월까지)' }),
    CUP: Object.freeze({ name: '쿠바 페소', symbol: '₱', flag: '🇨🇺', rate: 56, step: 10, region: 'AMERICAS', country: '쿠바 (아바나)' }),

    // 6. 중동 및 아프리카
    AED: Object.freeze({ name: '아랍에미리트 디르함', symbol: 'د.إ', flag: '🇦🇪', rate: 367, step: 10, region: 'MEA', country: '아랍에미리트 (두바이, 아부다비)' }),
    SAR: Object.freeze({ name: '사우디 리얄', symbol: '﷼', flag: '🇸🇦', rate: 360, step: 10, region: 'MEA', country: '사우디아라비아' }),
    QAR: Object.freeze({ name: '카타르 리얄', symbol: '﷼', flag: '🇶🇦', rate: 370, step: 10, region: 'MEA', country: '카타르 (도하)' }),
    OMR: Object.freeze({ name: '오만 리얄', symbol: '﷼', flag: '🇴🇲', rate: 3510, step: 1, region: 'MEA', country: '오만' }),
    ILS: Object.freeze({ name: '이스라엘 신 셰켈', symbol: '₪', flag: '🇮🇱', rate: 365, step: 10, region: 'MEA', country: '이스라엘' }),
    JOD: Object.freeze({ name: '요르단 디나르', symbol: 'د.ا', flag: '🇯🇴', rate: 1905, step: 1, region: 'MEA', country: '요르단 (페트라)' }),
    KWD: Object.freeze({ name: '쿠웨이트 디나르', symbol: 'د.ك', flag: '🇰🇼', rate: 4400, step: 1, region: 'MEA', country: '쿠웨이트' }),
    BHD: Object.freeze({ name: '바레인 디나르', symbol: '.د.ب', flag: '🇧🇭', rate: 3580, step: 1, region: 'MEA', country: '바레인' }),
    EGP: Object.freeze({ name: '이집트 파운드', symbol: 'E£', flag: '🇪🇬', rate: 25, step: 100, region: 'MEA', country: '이집트 (카이로, 피라미드)' }),
    ZAR: Object.freeze({ name: '남아공 랜드', symbol: 'R', flag: '🇿🇦', rate: 75, step: 10, region: 'MEA', country: '남아프리카 공화국 (케이프타운)' }),
    MAD: Object.freeze({ name: '모로코 디르함', symbol: 'DH', flag: '🇲🇦', rate: 135, step: 10, region: 'MEA', country: '모로코 (마라케시)' }),
    KES: Object.freeze({ name: '케냐 실링', symbol: 'KSh', flag: '🇰🇪', rate: 10.4, step: 100, region: 'MEA', country: '케냐 (사파리)' }),
    TZS: Object.freeze({ name: '탄자니아 실링', symbol: 'TSh', flag: '🇹🇿', rate: 0.52, step: 1000, region: 'MEA', country: '탄자니아 (세렝게티, 잔지바르)' }),
    MUR: Object.freeze({ name: '모리셔스 루피', symbol: '₨', flag: '🇲🇺', rate: 29.5, step: 100, region: 'MEA', country: '모리셔스' }),
    TND: Object.freeze({ name: '튀니지 디나르', symbol: 'DT', flag: '🇹🇳', rate: 435, step: 10, region: 'MEA', country: '튀니지' }),
    SCR: Object.freeze({ name: '세이셸 루피', symbol: 'SR', flag: '🇸🇨', rate: 98, step: 10, region: 'MEA', country: '세이셸' }),
    MGA: Object.freeze({ name: '마다가스카르 아리아리', symbol: 'Ar', flag: '🇲🇬', rate: 0.3, step: 1000, region: 'MEA', country: '마다가스카르' }),
    NAD: Object.freeze({ name: '나미비아 달러', symbol: 'N$', flag: '🇳🇦', rate: 75, step: 10, region: 'MEA', country: '나미비아' }),
    BWP: Object.freeze({ name: '보츠와나 풀라', symbol: 'P', flag: '🇧🇼', rate: 99, step: 10, region: 'MEA', country: '보츠와나' }),
    ZMW: Object.freeze({ name: '잠비아 콰차', symbol: 'ZK', flag: '🇿🇲', rate: 59, step: 10, region: 'MEA', country: '잠비아' }),
    ETB: Object.freeze({ name: '에티오피아 비르', symbol: 'Br', flag: '🇪🇹', rate: 8.3, step: 100, region: 'MEA', country: '에티오피아' }),
    RWF: Object.freeze({ name: '르완다 프랑', symbol: 'FRw', flag: '🇷🇼', rate: 1.0, step: 1000, region: 'MEA', country: '르완다' }),
    DZD: Object.freeze({ name: '알제리 디나르', symbol: 'DA', flag: '🇩🇿', rate: 10.1, step: 100, region: 'MEA', country: '알제리' }),
    GHS: Object.freeze({ name: '가나 세디', symbol: 'GH₵', flag: '🇬🇭', rate: 110, step: 10, region: 'MEA', country: '가나' }),
    XOF: Object.freeze({ name: 'CFA 프랑 (서아프리카)', symbol: 'CFA', flag: '🇸🇳', rate: 2.25, step: 1000, region: 'MEA', country: '세네갈' }),
    UGX: Object.freeze({ name: '우간다 실링', symbol: 'USh', flag: '🇺🇬', rate: 0.31, step: 1000, region: 'MEA', country: '우간다' }),

    // 7. 오세아니아 기타
    FJD: Object.freeze({ name: '피지 달러', symbol: 'FJ$', flag: '🇫🇯', rate: 600, step: 10, region: 'OCEANIA', country: '피지' }),
    XPF: Object.freeze({ name: 'CFP 프랑', symbol: 'CFP', flag: '🇵🇫', rate: 12.4, step: 100, region: 'OCEANIA', country: '타히티, 뉴칼레도니아' }),
    VUV: Object.freeze({ name: '바누아투 바투', symbol: 'VT', flag: '🇻🇺', rate: 11.2, step: 100, region: 'OCEANIA', country: '바누아투' }),
    WST: Object.freeze({ name: '사모아 탈라', symbol: 'WS$', flag: '🇼🇸', rate: 490, step: 10, region: 'OCEANIA', country: '사모아' }),
    PGK: Object.freeze({ name: '파푸아뉴기니 키나', symbol: 'K', flag: '🇵🇬', rate: 295, step: 10, region: 'OCEANIA', country: '파푸아뉴기니' })
  });

  const ZERO_DECIMAL_CURRENCIES = new Set(['KRW', 'JPY', 'VND', 'CLP']);
  // 이 앱이 금액을 보이는 소수 자리
  const decimals = curr => ZERO_DECIMAL_CURRENCIES.has(curr) ? 0 : 2;
  const finiteNumber = value => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };
  const positiveRate = value => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const cardRate = (curr, rateState) => curr === 'ARS' && rateState?.isMepEnabled ? positiveRate(rateState.customRates?.ARS_MEP) : null;

  function getRate(curr, rateState = {}) {
    if (!curr || curr === 'KRW') return 1;
    const customRates = rateState?.customRates;
    const liveRates = rateState?.liveRates;

    // 0. 아르헨티나 페소를 외국 카드로 낼 때의 환율(MEP). 스위치가 켜져 있고 사용자가 적은 값이 있을 때만 쓴다(R-6).
    // v2.9.6까지는 적은 값이 없으면 시장 환율에서 30%를 깎았다. 2023년의 격차를 굳힌 값이라 지금은 지출이 그만큼 적게 나왔다.
    // 격차는 때마다 다르므로 짐작하지 않고 시장 환율을 쓴다(v2.9.7).
    const card = cardRate(curr, rateState);
    if (card !== null) return card;

    // 1. 사용자 직접 맞춤 설정 환율 최우선
    const custom = positiveRate(customRates?.[curr]);
    if (custom !== null) return custom;

    // 2. 실시간 글로벌 API 갱신 환율
    const live = positiveRate(liveRates?.[curr]);
    if (live !== null) return live;

    // 3. 내장 기본 기준 환율
    return CURRENCY_INFO[curr]?.rate || 1;
  }

  // 적용 중인 환율이 어디서 왔는지: custom(직접 입력) · live(받아온 값) · default(내장 기본값). getRate와 같은 순서로 본다.
  function getRateSource(curr, rateState = {}) {
    if (!curr || curr === 'KRW') return 'base';
    if (cardRate(curr, rateState) !== null || positiveRate(rateState?.customRates?.[curr]) !== null) return 'custom';
    return positiveRate(rateState?.liveRates?.[curr]) !== null ? 'live' : 'default';
  }

  // 원화를 짧게 적는다. 1만 원보다 적으면 그대로 적는다("0만"으로 보이지 않게, v2.7.3).
  function formatManwon(krw) {
    const value = Math.round(finiteNumber(krw));
    return Math.abs(value) < 10000 ? value.toLocaleString() : `${Math.round(value / 10000).toLocaleString()}만`;
  }

  function getSymbol(curr) {
    if (!curr) return '₩';
    return CURRENCY_INFO[curr]?.symbol || curr;
  }

  function formatRate(rate, curr) {
    const safe = finiteNumber(rate);
    return safe.toLocaleString(undefined, {
      minimumFractionDigits: safe < 10 ? 2 : (curr === 'ARS' ? 2 : 0),
      maximumFractionDigits: safe < 0.1 ? 4 : 2 // 동·루피아처럼 작은 환율은 0.06이 아니라 0.055로 (v2.9.9)
    });
  }

  // 두 빠른 환율 계산기(가계부 지갑판·현장 도구 모달)가 공통으로 쓰는 단일 환율 변환 계산(v2.5.2, 5단계 3차).
  function convert(amount, curr, rateState = {}) {
    const code = curr || 'KRW';
    const amt = Math.max(0, finiteNumber(amount));
    const rate = getRate(code, rateState);
    const usdRate = getRate('USD', rateState);
    const krw = Math.round(amt * rate);
    const usd = code === 'USD' ? amt : (usdRate > 0 ? (amt * rate) / usdRate : 0);
    const formattedRate = formatRate(rate, code);
    const isMep = cardRate(code, rateState) !== null;
    const source = getRateSource(code, rateState);
    const rateLabel = (code === 'ARS'
      ? `1 ARS = ₩${formattedRate} (${isMep ? '카드 환율 MEP' : '시장 환율'})`
      : `1 ${code} = ₩${formattedRate}`) + (source === 'default' ? ' · 기본 환율' : '');
    return { curr: code, amount: amt, rate, usdRate, krw, usd, isMep, source, formattedRate, rateLabel };
  }

  function resolveActiveCurrencies(trip, baseCurr, options = {}) {
    if (Array.isArray(trip.activeCurrencies) && trip.activeCurrencies.length > 0) {
      const set = new Set(trip.activeCurrencies.filter(c => CURRENCY_INFO[c]));
      set.add(baseCurr);
      if (Array.isArray(trip.exchanges)) {
        trip.exchanges.forEach(x => {
          if (x?.fromCurr && CURRENCY_INFO[x.fromCurr]) set.add(x.fromCurr);
          if (x?.toCurr && CURRENCY_INFO[x.toCurr]) set.add(x.toCurr);
        });
      }
      if (Array.isArray(trip.expenses)) {
        trip.expenses.forEach(e => {
          if (e?.curr && CURRENCY_INFO[e.curr]) set.add(e.curr);
          if (e?.walletCurr && CURRENCY_INFO[e.walletCurr]) set.add(e.walletCurr);
        });
      }
      return Array.from(set);
    }

    const activeCurrenciesSet = new Set([baseCurr, 'KRW']);
    if (trip.countries?.length && typeof options.resolveCountryCurrency === 'function') {
      const countryCurr = options.resolveCountryCurrency(trip.countries[0]);
      if (countryCurr && CURRENCY_INFO[countryCurr]) activeCurrenciesSet.add(countryCurr);
    }
    if (typeof options.isSouthAmerica === 'function' && options.isSouthAmerica(trip)) activeCurrenciesSet.add('USD');
    if (typeof options.isYunnan === 'function' && options.isYunnan(trip)) activeCurrenciesSet.add('CNY');
    return Array.from(activeCurrenciesSet).filter(c => CURRENCY_INFO[c]);
  }

  // 순수 지갑 정산 계산: 입력 trip과 expenses·exchanges를 변형하지 않는다.
  function calculate(trip, options = {}) {
    if (!trip) return { wallets: {}, totalAssetKrw: 0, totalAssetBase: 0, baseCurrency: 'KRW', activeCurrencies: ['KRW'] };

    const rateState = options.rateState || {};
    const rateFn = typeof options.getRate === 'function' ? options.getRate : (curr => getRate(curr, rateState));
    const baseCurr = (trip.currency && CURRENCY_INFO[trip.currency]) ? trip.currency : 'KRW';
    const activeCurrencies = resolveActiveCurrencies(trip, baseCurr, options);

    const wallets = {};
    activeCurrencies.forEach(curr => {
      const info = CURRENCY_INFO[curr] || { name: curr, symbol: curr, flag: '🌐', rate: 1 };
      let initBal = 0;
      if (trip.initialBalances && trip.initialBalances[curr] != null) {
        initBal = finiteNumber(trip.initialBalances[curr]);
      } else if (curr === baseCurr) {
        initBal = finiteNumber(trip.budget);
      }

      wallets[curr] = {
        curr,
        name: info.name,
        symbol: info.symbol,
        flag: info.flag,
        initial: initBal,
        exchangedIn: 0,
        exchangedOut: 0,
        spent: 0,
        income: 0,
        balance: initBal,
        krwValue: 0
      };
    });

    if (Array.isArray(trip.exchanges)) {
      trip.exchanges.forEach(x => {
        if (!x) return;
        const from = x.fromCurr;
        const to = x.toCurr;
        const fromAmt = finiteNumber(x.fromAmount);
        const toAmt = finiteNumber(x.toAmount);
        if (wallets[from]) wallets[from].exchangedOut += fromAmt;
        if (wallets[to]) wallets[to].exchangedIn += toAmt;
      });
    }

    if (Array.isArray(trip.expenses)) {
      trip.expenses.forEach(exp => {
        if (!exp) return;
        const isIncome = exp.type === 'income';
        const amt = finiteNumber(exp.amount);
        const krwAmt = finiteNumber(exp.krw);
        let pSource = exp.paymentSource;
        let wCurr = exp.walletCurr;

        // 구버전 외화 수입(paymentSource·walletCurr 누락)은 원본 객체를 고치지 않고 계산 단계에서만 외화 지갑으로 해석한다.
        if (isIncome && exp.curr && exp.curr !== 'KRW' && !pSource && !wCurr) {
          pSource = 'wallet_curr';
          wCurr = exp.curr;
        }

        if (pSource === 'none') return;
        // 동행이 낸 지출은 내 지갑에서 나간 돈이 아니다(v2.8.7).
        if (root.SulsulTravel?.ExpenseSplit?.paidByOther(trip, exp)) return;

        const field = isIncome ? 'income' : 'spent';
        if (pSource === 'wallet_krw' || wCurr === 'KRW') {
          if (wallets.KRW) wallets.KRW[field] += krwAmt;
        } else if (wCurr && wallets[wCurr]) {
          wallets[wCurr][field] += amt;
        } else if (exp.curr && wallets[exp.curr]) {
          wallets[exp.curr][field] += amt;
        } else if (wallets.KRW) {
          wallets.KRW[field] += krwAmt;
        }
      });
    }

    let totalAssetKrw = 0;
    activeCurrencies.forEach(curr => {
      const w = wallets[curr];
      w.balance = w.initial + (w.income || 0) + w.exchangedIn - w.exchangedOut - w.spent;
      w.krwValue = Math.round(w.balance * finiteNumber(rateFn(curr)));
      totalAssetKrw += w.krwValue;
    });

    const baseRate = finiteNumber(rateFn(baseCurr));
    const isBaseDec = !ZERO_DECIMAL_CURRENCIES.has(baseCurr);
    let totalAssetBase = baseCurr === 'KRW' ? totalAssetKrw : (baseRate > 0 ? (totalAssetKrw / baseRate) : 0);
    totalAssetBase = isBaseDec ? Math.round(totalAssetBase * 100) / 100 : Math.round(totalAssetBase);

    return { wallets, totalAssetKrw, totalAssetBase, baseCurrency: baseCurr, activeCurrencies };
  }

  // 입력칸 예시에 쓰는 대략의 금액(v2.9.4). 원화 약 2만 원을 그 통화의 고정 환율로 바꿔 앞 두 자리만 남긴다.
  // 안내용 글이라 실시간 환율을 쓰지 않는다. 모르는 통화는 원화로 보여 준다.
  function exampleAmount(code, krw = 20000) {
    const info = CURRENCY_INFO[code];
    if (!info || code === 'KRW' || !(info.rate > 0)) return `약 ${Math.round(krw / 10000)}만 원`;
    const value = krw / info.rate, unit = Math.pow(10, Math.floor(Math.log10(value)) - 1);
    const rounded = Math.round(value / unit) * unit;
    const digits = unit < 1 ? Math.min(2, Math.round(-Math.log10(unit))) : 0;
    return `약 ${Number(rounded.toFixed(digits)).toLocaleString('en-US')} ${code}`;
  }

  // 빠른 입력에 쓰는 네 금액(v2.9.9). 원화 약 1천·1만·5만·10만 원에 가까운 1·2·5로 시작하는 수다.
  // 고정 환율을 써서 실시간 환율이 바뀌어도 단추가 달라지지 않는다.
  function quickAmounts(code) {
    const rate = CURRENCY_INFO[code]?.rate > 0 ? CURRENCY_INFO[code].rate : 1, out = [];
    for (const krw of [1000, 10000, 50000, 100000]) {
      const value = Math.max(1, krw / rate), unit = Math.pow(10, Math.floor(Math.log10(value)));
      const near = [1, 2, 5, 10].map(step => step * unit).reduce((best, next) => Math.abs(Math.log(next / value)) < Math.abs(Math.log(best / value)) ? next : best);
      const last = out[out.length - 1] || 0;
      out.push(near > last ? near : last * 2);
    }
    return out;
  }
  // 1000 → 1천, 200000 → 20만
  function shortAmount(value) {
    if (value >= 10000 && value % 10000 === 0) return `${(value / 10000).toLocaleString('en-US')}만`;
    if (value >= 1000 && value < 10000 && value % 1000 === 0) return `${value / 1000}천`;
    return Number(value).toLocaleString('en-US');
  }

  const api = Object.freeze({
    CURRENCY_INFO,
    exampleAmount,
    quickAmounts,
    shortAmount,
    getRate,
    getRateSource,
    formatManwon,
    getSymbol,
    decimals,
    formatRate,
    convert,
    calculate,
    resolveActiveCurrencies
  });

  root.SulsulTravel = root.SulsulTravel || {};
  root.SulsulTravel.CurrencyWallets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
