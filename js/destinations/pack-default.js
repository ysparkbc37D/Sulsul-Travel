/* 전 세계 어디로 가든 쓰는 기본 여행지 안내. 도시의 자리는 여기 두지 않는다(domain/place-coords.js의 PlaceCoords가 정한다).
 * v2.8.8까지는 이 파일이 나라 예순한 곳과 도시 마흔다섯 곳의 좌표를 따로 들고, 모르는 도시를 나라 한가운데나 대한민국에 두었다.
 *   SulsulGeo.destinationsOf(trip, pack)  지도에 올릴 이 여행의 도시들. 자리(PlaceCoords)에 도시 안내(여행지 팩, 아래 CITY_GUIDES)를 붙인다. 안내가 없으면 비워 둔다.
 *   createDynamicPack(trip)               전용 팩이 없는 여행의 팩 */
(function() {
  'use strict';
  const T = window.SulsulTravel = window.SulsulTravel || {};

  // 도시 안내. 이름은 PlaceCoords가 아는 대표 이름이다(검사: tests/place-coords.test.mjs).
  const CITY_GUIDES = {
    // [스페인 (Spain) 주요 도시 완비]
    '마드리드': {
      country: '스페인', badge: '수도 & 왕실 문화',
      highlights: ['프라도 미술관 (세계 3대 미술관)', '마드리드 왕궁 & 사바티니 정원', '마요르 광장 & 솔 광장', '레티로 공원 & 크리스탈 궁전'],
      foods: ['산 히네스 츄러스 & 딥 초콜릿', '하몬 이베리코 데 베요타', '마드리드식 코시도(병아리콩 스튜)'],
      tips: '솔 광장 주변 소매치기 주의. 주요 미술관은 저녁 무료 입장 시간표를 확인하세요.'
    },
    '바르셀로나': {
      country: '스페인', badge: '가우디 건축의 성지',
      highlights: ['사그라다 파밀리아 성당', '구엘 공원 & 인체공학 벤치', '카사 바트요 & 카사 밀라', '보케리아 시장 & 람블라스 거리'],
      foods: ['해산물 빠에야 & 먹물 빠에야', '바르셀로네타 타파스 & 판 콘 토마테', '카탈루냐 스파클링 와인 카바(Cava)'],
      tips: '사그라다 파밀리아 및 구엘 공원은 최소 2주 전 공식 사이트 사전 예약이 필수입니다.'
    },
    '톨레도': {
      country: '스페인', badge: '유네스코 세계유산 중세 옛 수도',
      highlights: ['톨레도 대성당 (고딕 양식의 정수)', '알카사르 요새 (군사박물관)', '미라도르 델 바예 (파노라마 전경 명소)', '산토 토메 교회 (엘 그레코 걸작)'],
      foods: ['마자판 (Marzapán) 전통 아몬드 과자', '카스티야식 사슴/메추리 스튜', '만체고 치즈와 스페인 하몬'],
      tips: '중세 돌바닥과 언덕길이 많아 편안한 운동화 필수! 마드리드 아토차역에서 렌페(Renfe)로 약 30분 소요됩니다.'
    },
    '세비야': {
      country: '스페인', badge: '정열의 플라멩코 & 안달루시아',
      highlights: ['스페인 광장 (Plaza de España)', '세비야 대성당 & 히랄다 탑', '알카사르 궁전 (왕좌의 게임 촬영지)', '산타크루즈 유대인 지구'],
      foods: ['가스파초 (차가운 안달루시아 토마토 수프)', '소꼬리 찜 (Rabo de Toro)', '바삭한 오징어/대구 튀김 타파스'],
      tips: '여름철 한낮 기온이 40도에 육박하므로 시에스타(휴식) 시간을 갖고 해질녘 스페인 광장을 방문하세요.'
    },
    '그라나다': {
      country: '스페인', badge: '알함브라 궁전의 이슬람 유산',
      highlights: ['알함브라 궁전 (나스르 궁전 & 헤네랄리페)', '산 니콜라스 전망대 (알함브라 일몰 뷰)', '알바이신 지구 골목 산책', '사크로몬테 동굴 플라멩코'],
      foods: ['음료 주문 시 1잔당 1무료 타파스(그라나다 전통)', '피오노노(Pionono) 달콤한 디저트'],
      tips: '알함브라 나스르 궁전 입장권은 1~2개월 전 조기 매진되므로 반드시 사전 예약해야 합니다.'
    },
    '론다': {
      country: '스페인', badge: '절벽 협곡 위 신비의 도시',
      highlights: ['누에보 다리 (Puente Nuevo)', '론다 투우장 (스페인 최고(最古) 투우장)', '타호 협곡 전망대 (Mirador de Ronda)'],
      foods: ['안달루시아 붉은 와인', '이베리코 돼지 바비큐 스테이크'],
      tips: '누에보 다리 아래 뷰포인트로 내려가는 길은 가파르고 미끄러우니 미끄럼 방지 신발을 착용하세요.'
    },
    '발렌시아': {
      country: '스페인', badge: '원조 빠에야 & 예술과학도시',
      highlights: ['예술과 과학의 도시 (CAC)', '발렌시아 중앙시장', '투리아 정원', '말바로사 해변'],
      foods: ['원조 발렌시아식 토끼/닭고기 빠에야', '오르차타(Horchata) 시원한 음료와 파톤(Fartón)'],
      tips: '진짜 전통 빠에야는 해산물이 아닌 닭고기와 토끼고기, 콩을 넣어 만듭니다.'
    },
    '말라가': {
      country: '스페인', badge: '피카소의 고향 & 코스타 델 솔',
      highlights: ['피카소 생가 및 미술관', '알카사바 성채 & 히브랄파로 성', '말라게타 해변'],
      foods: ['에스페토 (모닥불에 구운 정어리 꼬치구이)', '말라가 달콤한 주정강화 와인'],
      tips: '해변가 노천 식당(치링기토)에서 신선한 정어리 꼬치구이를 즐겨보세요.'
    },
    '코르도바': {
      country: '스페인', badge: '메스키타 & 이슬람·가톨릭의 조화',
      highlights: ['메스키타 대성당 (850개 기둥 숲)', '유대인 지구 꽃길 (Calleja de las Flores)', '로마교'],
      foods: ['살모레호 (Salmorejo 걸쭉한 차가운 수프)', '플라멩킨 (하몬을 만 돼지고기 롤 튀김)'],
      tips: '메스키타는 아침 08:30~09:30 개방 시 무료 입장이 가능합니다.'
    },
    '산세바스티안': {
      country: '스페인', badge: '세계 미식의 수도 & 핀초스',
      highlights: ['라 콘차 해변 (조개 모양 만)', '구시가지 핀초스 바 골목', '우르굴 산 전망대'],
      foods: ['원조 바스크 치즈케이크 (La Viña)', '차콜리(Txakoli) 탄산 백포도주', '미슐랭 핀초스'],
      tips: '핀초스 바는 서서 2~3개씩 맛보고 다음 바로 이동하는 바 호핑(Bar Hopping)이 기본 매너입니다.'
    },
    '세고비아': {
      country: '스페인', badge: '로마 수도교 & 백설공주 성',
      highlights: ['로마 수도교 (Acueducto)', '세고비아 알카사르 (백설공주 성 모티브)', '세고비아 대성당'],
      foods: ['코치니요 아사도 (Cochinillo Asado 통 새끼돼지 구이)', '유디온(흰 강낭콩 스튜)'],
      tips: '마드리드 참베리/차마르틴역에서 고속열차(AVANT)로 약 28분이면 도착합니다.'
    },
    '이비자': {
      country: '스페인', badge: '환상의 지중해 섬 & 일몰',
      highlights: ['달트 빌라 유네스코 구시가지', '칼라 콤테 에메랄드 비치', '카페 델 마르 선셋'],
      foods: ['신선한 지중해 해산물 구이', '불리트 데 페이시(생선 스튜)'],
      tips: '섬 내 대중교통이 제한적이므로 스쿠터나 렌터카 이용을 권장합니다.'
    },
    '마요르카': {
      country: '스페인', badge: '지중해의 낙원 & 쇼팽의 발자취',
      highlights: ['팔마 대성당', '발데모사 쇼팽 수도원', '소예르 목조 빈티지 트램', '칼로 데스 모로 해변'],
      foods: ['엔사이마다 (Ensaimada 나선형 전통 페이스트리)', '소브라사다(스프레드 소시지)'],
      tips: '팔마에서 소예르로 향하는 100년 된 목조 클래식 열차를 꼭 탑승해 보세요.'
    },

    // [유럽 기타 주요 도시]
    '파리': { country: '프랑스', badge: '예술과 낭만의 도시', highlights: ['에펠탑', '루브르 박물관', '오르세 미술관', '몽마르트르'], foods: ['크루아상', '바게트', '뵈프 부르기뇽'], tips: '메트로 소매치기 주의' },
    '니스': { country: '프랑스', badge: '코트다쥐르 해변', highlights: ['영국인 산책로', '니스 성채', '살레야 시장'], foods: ['니스식 샐러드', '소카(병아리콩 전)'], tips: '지중해 자외선 차단제 필수' },
    '런던': { country: '영국', badge: '역사와 현대의 융합', highlights: ['빅벤', '타워브릿지', '대영박물관', '버킹엄 궁전'], foods: ['피시앤칩스', '애프터눈 티', '선데이 로스트'], tips: '오이스터 카드 또는 컨택리스 카드 필수' },
    '에든버러': { country: '영국', badge: '스코틀랜드 고성', highlights: ['에든버러 성', '로열 마일', '아서스 시트'], foods: ['하기스', '스코틀랜드 싱글몰트 위스키'], tips: '바람막이 외투 지참 권장' },
    '로마': { country: '이탈리아', badge: '영원의 도시 & 고대 제국', highlights: ['콜로세움', '바티칸 박물관', '트레비 분수', '판테온'], foods: ['정통 카르보나라', '젤라또', '로마식 피자'], tips: '바티칸 복장 규정(민소매/반바지 불가) 준수' },
    '피렌체': { country: '이탈리아', badge: '르네상스의 발상지', highlights: ['두오모 성당', '우피치 미술관', '미켈란젤로 언덕', '베키오 다리'], foods: ['티본 스테이크(Bistecca alla Fiorentina)', '곱창버거(Lampredotto)'], tips: '두오모 쿠폴라 등반 사전 예약 필수' },
    '베네치아': { country: '이탈리아', badge: '물의 도시 & 곤돌라', highlights: ['산마르코 광장', '리알토 다리', '부라노 섬 알록달록 골목'], foods: ['치케티(베네치아식 타파스)', '먹물 파스타', '스프리츠(Spritz)'], tips: '캐리어 바퀴 소음 주의 및 수상버스 바포레토 이용' },
    '밀라노': { country: '이탈리아', badge: '패션과 디자인의 중심', highlights: ['밀라노 두오모', '빅토리오 에마누엘레 2세 갤러리아', '최후의 만찬'], foods: ['샤프란 리조또(밀라노식)', '코톨레타(송아지 커틀릿)'], tips: '최후의 만찬 벽화 관람 3개월 전 사전 예약' },
    '인터라켄': { country: '스위스', badge: '알프스 융프라우의 관문', highlights: ['융프라우요흐', '하더 쿨름', '브리엔츠 호수 유람선'], foods: ['치즈 퐁뒤', '라클레트', '뢸스티'], tips: '날씨 웹캠 확인 후 산악 열차 탑승' },
    '취리히': { country: '스위스', badge: '스위스 최대 경제 문화 도시', highlights: ['취리히 호수', '반호프슈트라세', '그로스뮌스터'], foods: ['취리히식 송아지 고기 요리(Zürcher Geschnetzeltes)'], tips: '스위스 트래블 패스 활용' },
    '리스본': { country: '포르투갈', badge: '노란 28번 트램 & 에그타르트', highlights: ['제로니무스 수도원', '벨렝탑', '산타 후스타 엘리베이터', '알파마 지구'], foods: ['파스텔 데 나타(원조 에그타르트)', '바칼라우(대구 요리)', '문어 밥'], tips: '가파른 오르막이 많으므로 편한 신발과 트램 이용' },
    '포르투': { country: '포르투갈', badge: '도루 강변과 포트 와인', highlights: ['동 루이스 1세 다리', '렐루 서점', '상 벤투 기차역 아줄레주 타일'], foods: ['프란세지냐(칼로리 폭탄 샌드위치)', '포트 와인 시음'], tips: '동 루이스 다리 2층에서 일몰 감상' },
    '프라하': { country: '체코', badge: '백탑의 도시 & 보헤미아', highlights: ['카를교 일출/일몰', '프라하 성 & 성 비투스 대성당', '구시가 광장 천문시계'], foods: ['꼴레뇨(체코식 돼지무릎 구이)', '체코 필스너 우르켈 생맥주', '뜨르들로(굴뚝빵)'], tips: '환전소 바가지 주의, 카드 결제 권장' },
    '비엔나': { country: '오스트리아', badge: '음악과 황실 예술의 수도', highlights: ['쇤브룬 궁전', '벨베데레 궁전(클림트 키스)', '슈테판 대성당', '오페라 극장'], foods: ['비너 슈니첼(송아지 커틀릿)', '자허 토르테 & 아인슈페너'], tips: '클래식 음악회 티켓 사전 예매' },
    '부다페스트': { country: '헝가리', badge: '다뉴브 강의 진주 & 야경', highlights: ['국회의사당 야경(유람선)', '어부의 요새', '세체니 온천', '부다 왕궁'], foods: ['굴라쉬(소고기 파프리카 스튜)', '토카이 와인'], tips: '다뉴브강 야경 유람선 1번 데크 명당' },
    '두브로브니크': { country: '크로아티아', badge: '아드리아해의 진주 & 성벽', highlights: ['두브로브니크 성벽 투어', '스르지산 전망대 케이블카', '로브리예나츠 요새'], foods: ['해산물 리조또', '오징어 구이', '달마티아 와인'], tips: '한여름 성벽 투어는 아침 8시 시작 추천' },

    // [동아시아 & 동남아시아 주요 도시]
    '도쿄': { country: '일본', badge: '메트로폴리스 도쿄', highlights: ['시부야 스카이', '신주쿠 교엔', '아사쿠사 센소지', '긴자'], foods: ['정통 스시', '라멘', '몬자야키', '와규 야키니쿠'], tips: '스이카(Suica) 교통카드 필수' },
    '오사카': { country: '일본', badge: '미식의 천국 간사이', highlights: ['도톤보리 글리코상', '오사카성', '유니버설 스튜디오 재팬'], foods: ['타코야키', '오코노미야키', '쿠시카츠'], tips: '주유패스 활용으로 명소 무료 입장' },
    '교토': { country: '일본', badge: '천년 고도의 전통', highlights: ['후시미 이나리 신사(붉은 토리이)', '금각사', '청수사(기요미즈데라)', '아라시야마 대나무숲'], foods: ['가이세키 요리', '말차 디저트', '유두부 요리'], tips: '아침 일찍 방문해야 인파를 피할 수 있습니다.' },
    '후쿠오카': { country: '일본', badge: '하카타 미식과 쇼핑', highlights: ['오호리 공원', '캐널시티 하카타', '다자이후 텐만구'], foods: ['하카타 돈코츠 라멘', '모츠나베(곱창전골)', '명란 바게트'], tips: '시내 중심가와 공항이 지하철 10분 거리' },
    '타이베이': { country: '대만', badge: '야시장 미식의 천국', highlights: ['타이베이 101', '스린 야시장', '국립고궁박물원', '지우펀 홍등 거리'], foods: ['우육면', '샤오롱바오(딘타이펑)', '망고 빙수', '버블티'], tips: '이지카드(EasyCard) 필수' },
    '방콕': { country: '태국', badge: '천사의 도시 & 미식', highlights: ['왓 아룬(새벽 사원)', '방콕 왕궁', '아이콘시암', '짜뚜짝 주말시장'], foods: ['똠얌꿍', '팟타이', '푸팟퐁커리', '망고스티키라이스'], tips: '왕궁 입장 시 민소매 및 반바지 착용 금지' },
    '다낭': { country: '베트남', badge: '휴양과 유네스코의 조화', highlights: ['미케 비치', '바나힐 골든 브릿지', '오행산', '호이안 구시가지'], foods: ['반미 샌드위치', '쌀국수(포)', '코코넛 커피', '분짜'], tips: '그랩(Grab) 앱 활용 이동 권장' },
    '싱가포르': { country: '싱가포르', badge: '가든스 바이 더 베이', highlights: ['마리나 베이 샌즈', '가든스 바이 더 베이', '센토사 섬', '차이나타운'], foods: ['칠리 크랩', '하이난 치킨라이스', '카야 토스트', '바쿠테'], tips: '껌 반입 및 길거리 쓰레기 투기 엄격 처벌' },
    '발리': { country: '인도네시아', badge: '신들의 섬 & 힐링 휴양', highlights: ['우붓 계단식 논 테라스', '울루와투 절벽 사원', '스미냑 비치클럽', '바투르 화산'], foods: ['나시고랭', '미고랭', '바비굴링(새끼돼지 통구이)'], tips: '사원 방문 시 사롱(허리 두르는 천) 착용' },

    // [미주 및 대양주 주요 도시]
    '뉴욕': { country: '미국', badge: '세계의 중심 & 브로드웨이', highlights: ['자유의 여신상', '센트럴 파크', '타임스퀘어', '엠파이어 스테이트 빌딩'], foods: ['뉴욕 베이글 & 크림치즈', '뉴욕 피자', '쉑쉑 버거 본점'], tips: '메트로카드 또는 OMNY 비접촉 결제' },
    '로스앤젤레스': { country: '미국', badge: '할리우드 & 라라랜드', highlights: ['산타모니카 피어', '그리피스 천문대', '할리우드 명예의 거리', '게티 센터'], foods: ['인앤아웃(In-N-Out) 더블더블', '북창동 순두부 본점', '타코'], tips: 'LAX-it 구역에서 우버/리프트 탑승' },
    '시드니': { country: '호주', badge: '오페라 하우스 & 하버', highlights: ['시드니 오페라 하우스', '하버 브릿지', '본다이 비치', '블루 마운틴'], foods: ['호주 청정우 스테이크', '미트 파이', '플랫 화이트 커피'], tips: '오팔(Opal) 카드 또는 컨택리스 신용카드 결제' }
  };

  // 여행지 팩에 그 도시의 안내가 있으면 그것을, 없으면 위의 안내를 쓴다. 이름이 비슷할 뿐인 다른 도시의 안내는 쓰지 않는다.
  function guideOf(place, trip, pack) {
    const at = T.PlaceCoords.locate(place.name, trip?.countries);
    if (!at) return null;
    const own = pack?.geo?.destinations, list = Array.isArray(own) ? own : [];
    const fromPack = list.find(dest => dest?.highlights && T.PlaceCoords.locate(dest.nameKo || dest.name, [dest.country || pack.country]) === at);
    if (fromPack) return fromPack;
    const guide = Object.prototype.hasOwnProperty.call(CITY_GUIDES, at.name) ? CITY_GUIDES[at.name] : null;
    return guide && T.CountryCatalog.resolveCountryInfo(guide.country)?.code === at.code ? guide : null;
  }

  function destinationsOf(trip, pack = null) {
    return T.PlaceCoords.forTrip(trip).map(place => {
      const guide = guideOf(place, trip, pack);
      return {
        ...place, id: place.name, nameKo: place.name,
        badge: guide?.altitude || guide?.badge || '',
        highlights: guide?.highlights || [], foods: guide?.foods || [], tips: guide?.tips || '',
        // 직접 정한 자리는 그 자리로, 나머지는 나라를 붙여 찾는다. 이름만으로 찾으면 구글 지도가 한국의 같은 이름 가게를 보인다.
        googleMapsQuery: place.pinned ? `${place.lat},${place.lng}` : place.country && place.country !== place.name ? `${place.name}, ${place.country}` : place.name
      };
    });
  }

  const DefaultDestinationPack = {
    id: 'pack_generic_default',
    name: '전 세계 범용 여행 팩',

    createDynamicPack(trip) {
      const title = trip ? trip.title : '자유 여행', destinations = destinationsOf(trip), placed = destinations.filter(dest => dest.lat != null);
      const countries = Array.isArray(trip?.countries) ? trip.countries : [];
      const known = countries.map(name => T.CountryCatalog.resolveCountryInfo(name)).find(Boolean) || T.CountryCatalog.resolveCountryInfo(placed[0]?.country || title || '');
      // 여행에 원화가 아닌 통화를 정했으면 그대로, 아니면 그 나라의 통화를 쓴다.
      const currency = trip?.currency && trip.currency !== 'KRW' ? trip.currency : known?.currency || 'KRW';
      const byCity = new Map(placed.map(dest => [dest.name, dest]));

      // 주변 찾기에 쓰는 일정. 좌표를 모르는 일정은 그 도시의 자리로 보고, 도시도 모르면 뺀다.
      const knownSpots = (trip?.days || []).flatMap((day, dayIndex) => (day.spots || [])
        .filter(spot => spot.title && spot.title !== '새 일정' && !spot.skipped && !spot.cancelled && !spot.removed && !spot.deferred)
        .map((spot, index) => {
          const city = spot.city || day.city || placed[0]?.name || '현지', at = spot.lat && spot.lng ? spot : byCity.get(city) || byCity.get(day.subCity);
          return at && { id: `spot_${dayIndex}_${index}`, name: spot.title, city, lat: at.lat, lng: at.lng, cat: spot.cat || 'tour', icon: spot.typeIcon || '📍', flag: spot.typeIcon || known?.flag || '📍', desc: spot.desc || '', tip: spot.tip || '' };
        }).filter(Boolean));

      return {
        id: 'dynamic_' + (trip ? trip.id : 'unknown'),
        name: title,
        country: countries.length ? countries.join(', ') : known?.name || '글로벌 여행지',
        flag: known?.flag || trip?.coverEmoji || '✈️',
        currency,
        match: () => true,
        geo: {
          destinations, knownSpots,
          simPresets: placed.map(dest => ({ id: `preset_${dest.id}`, name: `📍 ${dest.name} 중심부`, lat: dest.lat, lng: dest.lng, tip: `${dest.name} (${dest.country}) 주요 여행 동선 거점` }))
        },
        bookings: {
          subtabTitle: '여행 필수 체크/예약',
          subtabIcon: 'fa-clipboard-check',
          headerTitle: `${title} 필수 준비 & 예약 체크리스트`,
          headerDesc: '항공권, 숙소, 현지 교통 및 필수 예약 항목을 사전에 점검하고 체크하세요.',
          items: [
            { tier: 'S', tierName: '최우선', name: '왕복 항공권 및 e-티켓 발권', target: '출국 전', deadline: '출발 1~3개월 전', desc: '영문명 스펠링 및 여권 만료일(최소 6개월 이상) 확인', tip: '모바일 탑승권 캡처 저장 권장', url: '#' },
            { tier: 'S', tierName: '필수', name: '전 일정 숙소 예약 바우처', target: '전 일정', deadline: '출발 2주 전', desc: '체크인 시간 및 주소, 현지 연락처 사전 확인', tip: '입국 심사용 바우처 오프라인 저장', url: '#' },
            { tier: 'A', tierName: '권장', name: '도시 간 이동 교통편 (고속열차/버스)', target: '이동일', deadline: '출발 1주 전', desc: '인기 노선 및 장거리 열차 사전 예매 필수', tip: '좌석 등급 및 수하물 규정 점검', url: '#' },
            { tier: 'A', tierName: '권장', name: `여행자 보험 가입 & 해외 결제 카드 (${currency})`, target: '출국 전', deadline: '출발 3일 전', desc: '트래블로그/월렛 해외 결제 수수료 면제 카드 및 비상 현금 준비', tip: '카드 분실 대비 해외 결제 원화 차단 확인', url: '#' }
          ],
          specialNotice: null
        },
        cities: { subtabTitle: '여행지 스팟 모아보기', subtabIcon: 'fa-layer-group' },
        hasGoldenCourse: false,
        goldenItinerary: []
      };
    }
  };

  window.SulsulGeo = Object.freeze({ CITY_GUIDES, destinationsOf });
  if (window.DestinationRegistry) window.DestinationRegistry.setDefaultPack(DefaultDestinationPack);
  window.DefaultDestinationPack = DefaultDestinationPack;
})();
