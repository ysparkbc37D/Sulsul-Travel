/* 새 여행에 처음 채우는 예시 일정과 준비물 (v3.0.0, SulsulTravel.TripStarter). DOM과 저장소에 의존하지 않는다.
 * v2.9.9까지는 create-trip-ui.js가 어떤 여행이든 해외 여행으로 보고 채웠다. 강릉에 가도 인천공항 출국 수속과 면세점, 귀국 입국 심사가
 * 일정에 들어갔고 준비물 맨 위가 여권과 환전이었다. 하와이처럼 시차가 큰 곳은 첫날 순서가 뒤섞였다(실록 205호).
 *   flight(text, date)   비행 시간과 시차. 시차는 domain/trip-zone.js가 정한다
 *   days(options)        예시 일정. 하루하루는 시각 순서대로이고, 그날에 들어가지 않는 시각은 메모에 적는다
 *   checklist(trip)      준비물. 국내 여행이면 국내에 맞는 것
 *   isHome(trip)         국내 여행인가. 나라를 고르지 않았으면 제목에 적힌 국내 도시를 본다 */
(function (root) {
  'use strict';
  const T = root.SulsulTravel = root.SulsulTravel || {};
  const DAY = 1440;
  const line = value => String(value ?? '').replace(/\s+/g, ' ').trim();
  const clip = (value, limit) => { const text = line(value); return text.length > limit ? `${text.slice(0, limit - 1).trim()}…` : text; };

  // 비행 시간은 권역마다 어림한 값이다. 권역의 시간대는 나라나 도시를 못 알아봤을 때만 쓴다('미국'처럼 시간대가 여럿인 나라, 영어로 적은 도시).
  const HOME_REGION = '국내';
  const FLIGHT_REGIONS = [
    [/제주|부산|강릉|속초|경주|여수|전주|서울|인천|대구|광주|남해|통영|국내/, HOME_REGION, 'Asia/Seoul', 1, 1, ''],
    [/일본|도쿄|오사카|후쿠오카|삿포로|교토|오키나와|나고야|유후인|japan|tokyo|osaka|fukuoka|sapporo/, '일본', 'Asia/Tokyo', 2.5, 2.5, '인천 출발 ➔ 당일 낮 착륙'],
    [/대만|타이베이|가오슝|홍콩|마카오|taiwan|taipei|hong kong|몽골|울란바토르|mongolia|중국|베이징|상하이|칭다오|시안|운남|윈난|리장|china|beijing|shanghai/, '동아시아/중화권', 'Asia/Shanghai', 3.5, 3.5, '인천 출발 ➔ 당일 착륙'],
    [/베트남|다낭|나트랑|푸꾸옥|하노이|호치민|태국|방콕|푸켓|치앙마이|vietnam|danang|thailand|bangkok|singapore|싱가포르|발리|인도네시아|bali|필리핀|세부|보라카이|마닐라|말레이시아|쿠알라룸푸르|코타키나발루|philippines|cebu/, '동남아시아', 'Asia/Bangkok', 5, 5, '인천 출발 ➔ 당일 오후/저녁 착륙'],
    [/괌|사이판|guam|saipan/, '대양주(괌/사이판)', 'Pacific/Guam', 4.5, 4.5, '인천 출발 ➔ 당일 착륙'],
    [/하와이|호놀룰루|오아후|마우이|hawaii|honolulu/, '미국 하와이', 'Pacific/Honolulu', 8.5, 10.5, '날짜변경선: 현지 당일 오전 착륙 | 귀국: +1일 익일 도착', true],
    [/로스앤젤레스|la\b|lax|샌프란시스코|시애틀|라스베이거스|캘리포니아|포틀랜드|san francisco|los angeles|seattle|las vegas|미국 서부|밴쿠버|vancouver/, '미국/캐나다 서부', 'America/Los_Angeles', 11.5, 13, '날짜변경선: 현지 당일 오전 착륙 | 귀국: +1일 익일 도착', true],
    [/뉴욕|new york|nyc|워싱턴|보스턴|시카고|마이애미|토론토|몬트리올|미국 동부|미국|캐나다|usa|america/, '미국/캐나다 동부', 'America/New_York', 14.5, 15, '한국 출발 ➔ 현지 당일 착륙 | 귀국: +1일 익일 도착'],
    [/유럽|프랑스|파리|스페인|바르셀로나|마드리드|이탈리아|로마|베네치아|피렌체|영국|런던|스위스|인터라켄|취리히|독일|뮌헨|베를린|오스트리아|비엔나|빈|체코|프라하|헝가리|부다페스트|포르투갈|리스본|포르투|크로아티아|네덜란드|암스테르담|벨기에|europe|france|paris|spain|italy|rome|london|germany|swiss|prague|lisbon/, '유럽', 'Europe/Paris', 14, 12, '한국 오전 출발 ➔ 현지 당일 저녁 도착 | 귀국: +1일 익일 도착'],
    [/두바이|dubai|아랍에미리트|uae|카타르|도하|튀르키예|터키|이스탄불|turkey|istanbul/, '중동/튀르키예', 'Europe/Istanbul', 10, 9, '한국 출발 ➔ 현지 당일 도착 | 귀국: +1일 익일 도착'],
    [/호주|오스트레일리아|시드니|멜버른|브리즈번|골드코스트|뉴질랜드|오클랜드|australia|sydney|melbourne|new zealand/, '대양주(호주/뉴질랜드)', 'Australia/Sydney', 10.5, 10.5, '야간 비행 ➔ 현지 아침/낮 착륙 | 귀국: 당일/익일 도착'],
    [/남미|페루|리마|쿠스코|볼리비아|우유니|아르헨티나|부에노스아이레스|칠레|산티아고|브라질|리오|peru|lima|argentina|brazil/, '남아메리카', 'America/Lima', 24, 24, '환승 20~24h 소요 | 출국·귀국 모두 익일(+1일) 도착']
  ];
  /* 여행지 글('프랑스 파리')에서 비행 시간과 시차를 찾는다. date는 서머타임을 가릴 날짜다.
   * tzLabel: 화면과 일정 메모에 적는 시차. 여행지를 못 알아보면 known이 false이고 시차를 0으로 두되 0이라고 말하지 않는다. */
  function flight(destStr, date = '') {
    const text = String(destStr || '').toLowerCase(), zones = T.TripZone;
    const [, region = '', guess = '', out = 0, back = 0, calcDesc = '', isCrossDateLine = false] = FLIGHT_REGIONS.find(([pattern]) => pattern.test(text)) || [];
    const found = zones.ofPlaces(String(destStr || '').split(/[\s,·/&()]+/), date), zone = found || guess;
    const tzDiff = zone ? zones.gapOn(zone, date) / 60 : 0;
    // 표에 없는 여행지는 시차로 비행 시간을 어림한다. 환승이 있는 먼 곳이 많아 '대략'이라고 밝힌다.
    const rough = Math.min(24, Math.round(3 + Math.abs(tzDiff) * 1.4));
    return {
      region: region || '해외', known: !!zone, exact: !!found, tzDiff, flightHours: out || rough, returnFlightHours: back || rough,
      tzLabel: zone ? zones.gapText(tzDiff * 60) || '한국과 시차 없음' : '시차는 항공권에서 확인하세요',
      zoneLabel: !zone ? '' : found ? zones.zoneText(zone, date) : `${region} 기준 · ${zones.gapText(tzDiff * 60) || '한국과 같은 시각'}`,
      flightLabel: `비행 ${out ? '약' : '대략'} ${out || rough}시간`, calcDesc: calcDesc.replaceAll('➔', '→'), isCrossDateLine
    };
  }

  function isHome(trip) {
    const { basis } = T.TripCities.stay(trip);
    return basis === 'home' || (basis === 'unknown' && !(trip?.countries || []).some(name => !T.TripCities.isVague(name)) && flight(trip?.title).region === HOME_REGION);
  }

  // ── 시각 ──
  const minutesOf = (value, fallback) => { const match = /^(\d{2}):(\d{2})$/.exec(line(value)); return match && Number(match[1]) < 24 && Number(match[2]) < 60 ? Number(match[1]) * 60 + Number(match[2]) : fallback; };
  const clock = minutes => { const at = ((minutes % DAY) + DAY) % DAY; return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`; };
  // 하루를 넘긴 시각은 '+1일 09:00'으로 적는다. 남태평양에서 돌아오면 이틀을 넘기기도 한다.
  const stamp = minutes => `${minutes >= DAY ? `+${Math.floor(minutes / DAY)}일 ` : ''}${clock(minutes)}`;
  // 어림한 시각은 30분 단위로 둔다. 떠나는 때는 앞당기고 닿는 때는 늦춘다.
  const early = minutes => Math.floor(minutes / 30) * 30, late = minutes => Math.ceil(minutes / 30) * 30;
  // 그날 일정에 넣을 수 없는 시각을 글로 적는다: '7월 31일 21:30'. 날짜가 없으면 '전날 21:30'.
  function when(minutes, date) {
    const shift = Math.floor(minutes / DAY), on = date ? T.TripAdapter.dateForDay(date, shift) : '';
    const label = /^\d{4}-\d{2}-\d{2}$/.test(on) ? `${Number(on.slice(5, 7))}월 ${Number(on.slice(8, 10))}일` : shift < 0 ? '전날' : shift > 0 ? '다음 날' : '';
    return `${label} ${clock(minutes)}`.trim();
  }
  /* 하루의 앞부분(집 출발·수속·이륙)을 그날 안에서 시각 순서대로 놓는다. 전날이거나 도착보다 늦은 시각이 되는 단계는
   * 일정으로 넣지 않고 다음 일정의 메모에 적는다. 한국 시계와 현지 시계를 한 줄에 섞으면 순서가 뒤집힌다. */
  function fitBefore(steps, limit) {
    let first = steps.length;
    while (first > 0 && steps[first - 1].at >= 0 && steps[first - 1].at < (steps[first]?.at ?? limit)) first -= 1;
    return { kept: steps.slice(first), folded: steps.slice(0, first) };
  }

  const ISLAND = /제주|서귀포|울릉|우도|추자|백령|대청도|덕적|흑산|홍도|거문도|청산도|욕지|사량도|매물도|비금|도초/;
  const BORDERS = Object.freeze({ '홍콩>마카오': ['홍콩 ➔ 마카오 페리·대교 이동', '페리나 강주아오 대교 버스로 한 시간쯤 걸립니다. 마카오 입국 심사가 있어요.'], '마카오>중국': ['마카오 ➔ 중국 국경 이동', '공베이 같은 국경에서 출입국 심사를 받고 버스나 고속철로 갈아탑니다.'] });

  // ── 하루 가운데를 채우는 일정 ──
  function daySlots(ctx) {
    const { city, theme } = ctx;
    return [
      { at: 540, cat: 'food', title: `${city} 모닝 산책 & 아침 식사`, cost: 15000, memo: '숙소 근처에서 가볍게 시작해요.' },
      { at: 630, cat: 'tour', title: ctx.isLast ? `${city} 기념품 고르기` : `${city} 대표 명소`, cost: 25000, memo: '문 여는 시간과 쉬는 날을 확인해 주세요.', wish: true },
      { at: 750, cat: 'food', title: `${city}에서 점심`, cost: 30000, memo: '가고 싶은 식당을 적어 두세요.' },
      { at: 870, cat: 'tour', title: ctx.isLast ? `${city} 마지막 산책` : theme ? `${city} ${theme} 맞춤 스팟` : `${city} 체험·전시`, cost: 35000, memo: '예약이 필요한 곳이면 먼저 자리를 확인해 주세요.', wish: true },
      { at: 1020, cat: 'shopping', title: `${city} 카페 & 시장`, cost: 20000, memo: '걷다가 쉬어 가는 시간이에요.' },
      { at: 1140, cat: 'food', title: `${city}에서 저녁`, cost: 50000, memo: '저녁은 미리 예약하면 기다리지 않아요.' },
      { at: 1260, cat: 'tour', title: `${city} 야경 & 하루 기록`, cost: 0, memo: '오늘 찍은 사진과 한 줄을 남겨 두세요.' }
    ];
  }
  // from부터 until까지 들어가는 것만 넣는다. 가고 싶은 곳(버킷리스트)은 명소 자리에 차례로 넣는다.
  function fill(ctx, from, until) {
    for (const slot of daySlots(ctx)) {
      if (slot.at < from || slot.at + 60 > until) continue;
      const wish = slot.wish && ctx.wishes.shift();
      ctx.add(slot.at, slot.cat, wish || slot.title, wish ? `[버킷리스트] 가 보고 싶다고 적은 곳이에요. ${slot.memo}` : slot.memo, slot.cost);
      if (slot.wish) ctx.sights.push(ctx.spots.at(-1));
    }
  }
  const bagSpot = (ctx, at) => at < 900
    ? ctx.add(at, 'lodging', `${ctx.city} 숙소에 짐 맡기기`, '방은 보통 오후에 열려요. 짐을 먼저 맡길 수 있는지 물어보세요.')
    : ctx.add(at, 'lodging', `${ctx.city} 숙소 체크인`, '예약 확인서와 신분증을 꺼내기 쉬운 곳에 두세요.');
  function settle(ctx, bag, until) {
    bagSpot(ctx, bag);
    // 늦게 닿아 저녁 자리가 지났으면 바로 먹는다.
    if (bag > 1110 && bag + 60 < 1320) ctx.add(bag + 60, 'food', `${ctx.city}에서 늦은 저녁`, '늦게까지 여는 곳을 미리 찾아 두세요.', 40000);
    else fill(ctx, bag + 30, until);
  }

  // ── 첫날 ──
  function goAbroad(ctx, arrive, until) {
    const { land, city, date } = ctx, info = ctx.info, kst = arrive - info.tzDiff * 60;
    const fly = early(kst - info.flightHours * 60), check = fly - 180, leave = check - 60;
    const { kept, folded } = fitBefore([
      { at: leave, title: '집 출발 ➔ 공항 이동', memo: `[출국 준비: 한국 KST ${clock(leave)}] 여권과 E-티켓, 해외에서 쓸 카드를 챙겼는지 확인하세요.`, cost: 15000 },
      { at: check, title: '공항 도착 & 출국 수속', memo: `[공항 수속: 한국 KST ${clock(check)}] 짐 부치기, 보안 검색, 출국 심사. 환전이나 eSIM도 여기서 찾아요.`, cost: 0 },
      { at: fly, title: `비행기 탑승 & ${land}행 항공편 이륙`, memo: `[비행 이동: 한국 KST ${clock(fly)}] ${info.flightLabel}. ${info.tzLabel}`, cost: 0 }
    ], arrive);
    // 전날 떠나는 비행이나 날짜변경선을 넘는 비행은 한국 시각이 이날 순서에 들어맞지 않는다.
    const note = !folded.length ? '' : folded.length === 3 ? `한국 시각으로 ${when(leave, date)}쯤 집을 나서 ${when(fly, date)}쯤 떠나는 비행기예요.`
      : folded.length === 2 ? `한국 시각으로 ${when(leave, date)}쯤 집을 나서 ${when(check, date)}쯤 공항에 닿아요.` : `한국 시각으로 ${when(leave, date)}쯤 집을 나서요.`;
    kept.forEach((step, index) => ctx.add(step.at, 'flight', step.title, index ? step.memo : [step.memo, note].filter(Boolean).join(' '), step.cost));
    ctx.add(arrive, 'flight', `${land} 공항 도착 & 입국 수속`, [`[현지 도착: ${info.tzLabel}] 입국 심사를 받고 짐을 찾아요.`, kept.length ? '' : `${note} ${info.flightLabel}.`].filter(Boolean).join(' '), 0);
    ctx.add(late(arrive + 60), 'flight', `공항 ➔ ${city} 숙소 이동`, '공항철도·버스·택시 가운데 무엇을 탈지 미리 정해 두세요.', 20000);
    settle(ctx, late(arrive + 120), until);
  }
  function goHomeland(ctx, arrive, until, { lodging = true } = {}) {
    const { city, date } = ctx, leave = early(arrive - 180), island = ISLAND.test(city);
    const memo = `${island ? '비행기나 배' : '기차·버스·자동차'} 시각에 맞게 고쳐 주세요. 세 시간 걸린다고 어림했어요.`;
    if (leave >= 0) ctx.add(leave, 'flight', '집 출발', `[국내 이동] ${memo}`);
    ctx.add(arrive, 'flight', `${city} 도착`, leave >= 0 ? '내려서 첫 목적지까지 가는 길을 적어 두면 편해요.' : `${when(leave, date)}쯤 집을 나서요. ${memo}`);
    if (lodging) settle(ctx, late(arrive + 60), until); else fill(ctx, arrive + 30, until);
  }

  // ── 마지막 날 ──
  // 떠나기까지의 단계. move는 숙소를 나서는 때이고, 그 전까지가 그 도시에서 쓸 수 있는 시간이다.
  function leaving(ctx, depart) {
    if (ctx.home) {
      const island = ISLAND.test(ctx.city);
      return { move: early(depart - (island ? 120 : 60)), to: island ? '공항이나 선착장으로' : '역이나 터미널로', memo: '자동차로 간다면 이 일정은 지워도 돼요.', cost: 0, steps: [] };
    }
    return { move: early(depart - 210), to: '공항으로', memo: '공항까지 걸리는 시간을 넉넉히 잡으세요.', cost: 20000,
      steps: [{ at: early(depart - 150), title: '공항 도착 & 출국 수속', memo: '탑승권, 짐 부치기, 보안 검색. 세금 환급이 있으면 먼저 처리하세요.' }] };
  }
  function finish(ctx, depart, plan, title) {
    const { land, city, date, info } = ctx;
    const { kept, folded } = fitBefore([{ at: plan.move, title, memo: plan.memo, cost: plan.cost }, ...plan.steps], depart);
    const note = folded.length ? `${when(folded[0].at, date)}쯤 ${plan.to} 나서요.` : '';
    kept.forEach(step => ctx.add(step.at, 'flight', step.title, step.memo, step.cost));
    if (ctx.home) {
      ctx.add(depart, 'flight', `${city} 출발 · 집으로`, [note, '돌아가는 표의 시각에 맞게 고쳐 주세요.'].filter(Boolean).join(' '));
      ctx.add(late(depart + 180), 'etc', '집 도착 & 짐 정리', '세 시간 걸린다고 어림했어요. 사진을 백업하고 여행을 마무리하세요.');
      return;
    }
    const landing = late(depart - info.tzDiff * 60 + info.returnFlightHours * 60), door = landing + 90;
    ctx.add(depart, 'flight', `${land} 공항 출발 & 귀국 비행기 탑승`, [note, `한국까지 약 ${info.returnFlightHours}시간 걸려요.`].filter(Boolean).join(' '));
    ctx.add(landing, 'flight', '한국 공항 도착 & 입국 심사', `[입국 수속] 한국 시각 ${stamp(landing)} 도착. 시차와 비행 시간을 더한 어림이에요.`);
    ctx.add(door, 'etc', '집 도착 & 짐 정리', `[여정 마무리] 한국 시각 ${stamp(door)}. 사진을 백업하고 푹 쉬세요.`, 15000);
  }

  // ── 도시를 옮기는 날 ──
  function move(ctx, before) {
    const from = line(before.country || before.name), abroad = from !== ctx.land, key = Object.keys(BORDERS).find(pair => { const [a, b] = pair.split('>'); return abroad && from.includes(a) && ctx.land.includes(b); });
    const [title, memo] = key ? BORDERS[key] : [`${before.name} ➔ ${ctx.city} 이동`, abroad ? '나라를 넘어가는 이동이에요. 항공편·배편·기차 시각에 맞게 고쳐 주세요.' : '무엇을 타고 언제 떠나는지 적어 두세요.'];
    ctx.add(540, 'lodging', `${before.name} 숙소 체크아웃`, '두고 가는 것이 없는지 한 번 더 살펴보세요.');
    ctx.add(600, 'flight', title, memo, 30000);
  }

  // ── 하루 ──
  function oneDay(ctx, arrive, depart, plan) {
    // 해외 당일은 비행기로 오가는 하루가 아니라 그 도시에서 보내는 하루로 본다. 국내라도 머물 시간이 없으면 같다.
    if (!ctx.home || plan.move < arrive + 60) { fill(ctx, 0, DAY); return ctx.theme || '여행'; }
    goHomeland(ctx, arrive, plan.move, { lodging: false });
    finish(ctx, depart, plan, `${plan.to} 이동`);
    return '당일 여행';
  }
  function firstDay(ctx, arrive) {
    if (ctx.home) goHomeland(ctx, arrive, DAY); else goAbroad(ctx, arrive, DAY);
    return '도착 및 첫 여정';
  }
  function lastDay(ctx, depart, plan, before) {
    const room = plan.move >= 660;
    if (before && plan.move >= 780) { move(ctx, before); fill(ctx, 750, plan.move); }
    else if (room) { ctx.add(600, 'lodging', '숙소 체크아웃 & 짐 맡기기', '떠날 때까지 가볍게 다닐 수 있어요.'); fill(ctx, 630, plan.move); }
    finish(ctx, depart, plan, before ? `${plan.to} 이동` : room ? `숙소에서 짐 찾아 ${plan.to}` : `숙소 체크아웃 & ${plan.to} 이동`);
    return ctx.home ? '마무리 및 귀가' : '마무리 및 귀국';
  }
  function movingDay(ctx, before) {
    move(ctx, before);
    fill(ctx, 750, 810);
    bagSpot(ctx, 810);
    fill(ctx, 840, DAY);
    return '이동 및 탐방';
  }

  /* hubs: domain/trip-cities.js가 도시마다 나눈 구간. arrivalTime·departureTime은 여행지에서의 첫날 도착과 마지막 날 출발이다. */
  function days({ hubs = [], durationDays = 1, concepts = [], wishlist = '', arrivalTime = '14:00', departureTime = '17:00', context = '', startDate = '', now = Date.now() } = {}) {
    // 테마를 고르지 않으면 부르는 쪽이 '사용자 맞춤 여행'을 넣는다. AI 요청 글이 통째로 들어오기도 해 긴 글은 테마로 보지 않는다.
    const themes = concepts.map(line).filter(name => name && name !== '사용자 맞춤 여행' && name.length <= 20);
    const wishes = String(wishlist || '').split(/[,\n]/).map(name => clip(name, 80)).filter(Boolean), sights = [], result = [];
    const arrive = minutesOf(arrivalTime, 840), depart = minutesOf(departureTime, 1020), count = Math.max(1, Number(durationDays) || 1);
    for (let number = 1; number <= count; number++) {
      const hub = hubs.find(item => number >= item.startDayNum && number <= item.endDayNum) || hubs[0] || { name: '여행지' };
      // 도시마다 공항이 있는 것은 아니다. 비행기와 공항, 시차는 나라 이름으로 말한다.
      const city = line(hub.name), land = line(hub.country || hub.name), date = startDate ? T.TripAdapter.dateForDay(startDate, number - 1) : '';
      const home = isHome({ countries: [land], title: context }), here = flight(`${land} ${city}`, date), spots = [];
      const ctx = { city, land, home, date, wishes, sights, spots, theme: themes.length ? themes[(number - 1) % themes.length] : '', isLast: count > 1 && number === count,
        info: here.known || home ? here : flight(`${land} ${city} ${context}`, date),
        add: (at, cat, title, memo = '', cost = 0) => spots.push({ id: `spot_${now}_${number}_${spots.length}`, time: stamp(at), title, memo, cat, cost, currency: 'KRW', completed: false }) };
      const plan = leaving(ctx, depart), before = hubs.indexOf(hub) > 0 && number === hub.startDayNum ? hubs[hubs.indexOf(hub) - 1] : null;
      let label = ctx.theme || '여행';
      if (count === 1) label = oneDay(ctx, arrive, depart, plan);
      else if (number === 1) label = firstDay(ctx, arrive);
      else if (ctx.isLast) label = lastDay(ctx, depart, plan, before);
      else if (before) label = movingDay(ctx, before);
      else fill(ctx, 0, DAY);
      result.push({ dayNum: number, title: `Day ${number} ${city} ${label}`, date: `Day ${number}`, city, subCity: city, hub: land, blockPlace: city, spots });
    }
    // 자리가 모자라 넣지 못한 곳은 버리지 않고 마지막 명소의 메모에 남긴다.
    const left = wishes.length && (sights.at(-1) || result[0].spots.at(-1));
    if (left) left.memo = clip(`${left.memo} 이 밖에 가 보고 싶은 곳: ${wishes.join(', ')}`, 500);
    return result;
  }

  const HOME_LIST = [
    ['신분증 챙기기 (비행기나 배를 타면 꼭 필요)', true], ['교통편 예매 확인 (기차·버스·비행기·배)', true], ['숙소 예약 확인 및 주소 저장', true],
    ['여행지 날씨 보고 옷과 우산 챙기기', false], ['충전기와 보조배터리 준비', false], ['여행용 상비약 (소화제, 진통제, 지사제, 밴드)', false]
  ];
  const ABROAD_LIST = [
    ['여권 유효기간 6개월 이상 확인', true], ['항공권 E-티켓 및 모바일 탑승권 보관', true], ['숙소 예약 바우처 및 주소 오프라인 저장', true], ['현지 통화 환전 또는 해외 결제 카드 준비', true],
    ['해외 여행자 보험 가입', true], ['스마트폰 해외 로밍 또는 eSIM/유심 구매', false], ['여행용 상비약 (소화제, 진통제, 지사제, 밴드)', false], ['멀티 어댑터 및 보조배터리 준비', false]
  ];
  function checklist(trip) {
    const home = isHome(trip), rows = (home ? HOME_LIST : ABROAD_LIST).slice();
    if (home && [...(trip?.cities || []), trip?.title].some(name => ISLAND.test(line(name)))) rows.splice(3, 0, ['비행기나 배가 날씨로 못 뜰 때의 계획', false]);
    return rows.map(([text, urgent]) => ({ text, urgent }));
  }

  const api = Object.freeze({ flight, days, checklist, isHome });
  T.TripStarter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
